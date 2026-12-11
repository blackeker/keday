// stage_host.cpp – Transparent Win32 WebView2 3D Stage Host for SoraMate
#include "stage_host.h"
#include "app.h"
#include "neko.h"
#include "render.h"
#include "audio.h"
#include "tray.h"
#include "features.h"
#include "video_tracker.h"
#include "webview2/WebView2.h"
#include <shlobj.h>
#include <shlwapi.h>
#include <atomic>
#include <cmath>
#include <vector>

typedef HRESULT (STDAPICALLTYPE *PFN_CreateCoreWebView2EnvironmentWithOptions)(
    PCWSTR browserExecutableFolder,
    PCWSTR userDataFolder,
    ICoreWebView2EnvironmentOptions* environmentOptions,
    ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler* environmentCreatedHandler);

static HMODULE                   s_hLoaderDll   = NULL;
static HWND                      s_hHostWnd     = NULL;
static ICoreWebView2Controller*  s_pController  = nullptr;
static ICoreWebView2*            s_pWebView     = nullptr;
static bool                      s_stageReady   = false;
static bool                      s_hoverOver    = false;
static EventRegistrationToken    s_msgToken     = {};
static EventRegistrationToken    s_failToken    = {};
static int                       s_recoverCount = 0;

static std::vector<BYTE> DecodeBase64W(const std::wstring& b64) {
    static const int8_t kDec[128] = {
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,62,-1,-1,-1,63,
        52,53,54,55,56,57,58,59,60,61,-1,-1,-1,-1,-1,-1,
        -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10,11,12,13,14,
        15,16,17,18,19,20,21,22,23,24,25,-1,-1,-1,-1,-1,
        -1,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,
        41,42,43,44,45,46,47,48,49,50,51,-1,-1,-1,-1,-1
    };
    std::vector<BYTE> out;
    out.reserve((b64.size() * 3) / 4);
    int val = 0, valb = -8;
    for (wchar_t wc : b64) {
        if (wc > 127) continue;
        if (wc == L'=') break;
        int8_t d = kDec[(int)wc];
        if (d < 0) continue;
        val = (val << 6) + d;
        valb += 6;
        if (valb >= 0) {
            out.push_back((BYTE)((val >> valb) & 0xFF));
            valb -= 8;
        }
    }
    return out;
}

static void SavePhotoSnapshotFromJson(const std::wstring& json) {
    const std::wstring pat = L"\"data\":\"";
    size_t p = json.find(pat);
    if (p == std::wstring::npos) return;
    p += pat.size();
    size_t end = json.find(L'"', p);
    if (end == std::wstring::npos || end <= p) return;
    std::wstring raw = json.substr(p, end - p);
    size_t comma = raw.find(L',');
    if (comma != std::wstring::npos) raw = raw.substr(comma + 1);
    std::vector<BYTE> bytes = DecodeBase64W(raw);
    if (bytes.size() < 64) return;

    wchar_t desk[MAX_PATH] = {};
    std::wstring outDir;
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_DESKTOPDIRECTORY, NULL, 0, desk))) {
        outDir = std::wstring(desk) + L"\\SoraMate_Photos";
    } else {
        outDir = GetExeDir() + L"\\Photos";
    }
    CreateDirectoryW(outDir.c_str(), NULL);

    SYSTEMTIME st = {};
    GetLocalTime(&st);
    wchar_t fname[96] = {};
    swprintf_s(fname, L"SoraMate_%04u%02u%02u_%02u%02u%02u.png",
               st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond);
    std::wstring fullPath = outDir + L"\\" + fname;

    HANDLE h = CreateFileW(fullPath.c_str(), GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h != INVALID_HANDLE_VALUE) {
        DWORD wr = 0;
        BOOL ok = WriteFile(h, bytes.data(), (DWORD)bytes.size(), &wr, NULL);
        CloseHandle(h);
        if (ok && wr == (DWORD)bytes.size()) {
            SetCustomBubble(TrFmt(L"bubble.photoSaved", L"3D foto\u011fraf kaydedildi! ({file}) :sparkle:", L"file", fname), 42);
            StagePostBurst(L"sparkle", 8);
            PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
            UpdateNekoWindow(true);
        }
    }
}

static void UpdateWindowClickThrough() {
    if (!s_hHostWnd) return;
    bool passThrough = true;
    if (g_isDragging) {
        passThrough = false;
    } else {
        // Never intercept mouse clicks inside an active <video> <div>!
        VideoTrackSnapshot vs = GetVideoTrackSnapshot();
        POINT cur = {};
        GetCursorPos(&cur);
        if (vs.hasVideo && PtInRect(&vs.videoRect, cur)) {
            passThrough = true;
        } else if (!g_settings.clickThrough || (GetAsyncKeyState(VK_CONTROL) & 0x8000)) {
            passThrough = !s_hoverOver;
        }
    }
    LONG_PTR ex = GetWindowLongPtrW(s_hHostWnd, GWL_EXSTYLE);
    bool currentlyTransparent = (ex & WS_EX_TRANSPARENT) != 0;
    if (passThrough != currentlyTransparent) {
        if (passThrough) ex |= WS_EX_TRANSPARENT;
        else             ex &= ~WS_EX_TRANSPARENT;
        SetWindowLongPtrW(s_hHostWnd, GWL_EXSTYLE, ex);
    }
}

static void WriteDebugLog(const std::wstring& line) {
    if (!g_debugMode) return;
    wchar_t appData[MAX_PATH] = {};
    std::wstring p;
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, appData))) {
        std::wstring dir = std::wstring(appData) + L"\\SoraMate";
        CreateDirectoryW(dir.c_str(), NULL);
        p = dir + L"\\stage_debug.log";
    } else {
        p = GetExeDir() + L"\\stage_debug.log";
    }
    HANDLE h = CreateFileW(p.c_str(), FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h != INVALID_HANDLE_VALUE) {
        LARGE_INTEGER fsz = {};
        if (GetFileSizeEx(h, &fsz) && fsz.QuadPart > 256 * 1024) {
            CloseHandle(h);
            h = CreateFileW(p.c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
            if (h == INVALID_HANDLE_VALUE) return;
        }
        int len = WideCharToMultiByte(CP_UTF8, 0, line.c_str(), (int)line.size(), NULL, 0, NULL, NULL);
        if (len > 0) {
            std::string utf8(len, '\0');
            WideCharToMultiByte(CP_UTF8, 0, line.c_str(), (int)line.size(), &utf8[0], len, NULL, NULL);
            utf8 += "\r\n";
            DWORD wr = 0;
            WriteFile(h, utf8.data(), (DWORD)utf8.size(), &wr, NULL);
        }
        CloseHandle(h);
    }
}

static void HandleStageMessage(const std::wstring& json) {
    if (json.find(L"\"type\":\"log\"") != std::wstring::npos) {
        WriteDebugLog(json);
        return;
    }
    if (json.find(L"\"type\":\"ready\"") != std::wstring::npos) {
        WriteDebugLog(L"[C++] Stage READY received");
        s_stageReady = true;
        s_recoverCount = 0; // a successful load restores the ProcessFailed recovery budget
        UpdateNekoWindow(true);
        return;
    }

    if (json.find(L"\"type\":\"hover\"") != std::wstring::npos) {
        s_hoverOver = (json.find(L"\"over\":true") != std::wstring::npos);
        UpdateWindowClickThrough();
        return;
    }

    if (json.find(L"\"type\":\"pointerdown\"") != std::wstring::npos) {
        POINT cur;
        GetCursorPos(&cur);
        POINT ptClient = cur;
        ScreenToClient(s_hHostWnd, &ptClient);
        OnMouseClick(ptClient.x, ptClient.y);

        g_isDragging        = true;
        g_isFalling         = false;
        g_velocityX         = 0.0;
        g_velocityY         = 0.0;
        g_bounceEnergy      = 0.55;
        g_dragStartMousePos = cur;
        g_lastMousePos      = cur;
        g_dragStartWndPos   = { (LONG)std::lround(g_nekoX), (LONG)std::lround(g_nekoY) };
        if (g_currentState != STATE_SLEEPING) {
            g_currentState      = STATE_ALERT;
            g_currentFrameIndex = 0;
        }
        UpdateWindowClickThrough();
        UpdateNekoWindow(true);
        return;
    }

    if (json.find(L"\"type\":\"dblclick\"") != std::wstring::npos) {
        if (g_currentState == STATE_SLEEPING) {
            PostMessageW(s_hHostWnd, WM_COMMAND, IDM_WAKE_BED, 0);
        } else {
            PostMessageW(s_hHostWnd, WM_COMMAND, IDM_PET, 0);
        }
        return;
    }

    if (json.find(L"\"type\":\"fightReady\"") != std::wstring::npos) {
        if (g_isFighting) {
            g_fightTicks = g_instantKoTest ? 900 : 2100;
        }
        return;
    }

    if (json.find(L"\"type\":\"fightDone\"") != std::wstring::npos) {
        if (g_isFighting) {
            g_isFighting        = false;
            g_fightTicks        = 0;
            g_fightOpponent     = L"";
            g_fightHeroOverride = L"";
            g_instantKoTest     = false;
            g_idleTicks         = 0;
            g_currentState      = STATE_IDLE;
            UpdateNekoWindow(true);
        }
        return;
    }

    if (json.find(L"\"type\":\"wakeBed\"") != std::wstring::npos) {
        PostMessageW(s_hHostWnd, WM_COMMAND, IDM_WAKE_BED, 0);
        return;
    }

    if (json.find(L"\"type\":\"photoData\"") != std::wstring::npos) {
        SavePhotoSnapshotFromJson(json);
        return;
    }

    if (json.find(L"\"type\":\"contextmenu\"") != std::wstring::npos) {
        TrayShowCatMenu(s_hHostWnd);
        return;
    }
}

class ProcessFailedHandler : public ICoreWebView2ProcessFailedEventHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~ProcessFailedHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2ProcessFailedEventHandler) {
            *ppv = static_cast<ICoreWebView2ProcessFailedEventHandler*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = --m_ref;
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2* sender, ICoreWebView2ProcessFailedEventArgs*) override {
        WriteDebugLog(L"[C++] WebView2 ProcessFailed detected -> auto-recovering 3D stage");
        s_stageReady = false;
        if (sender && s_recoverCount < 5) {
            ++s_recoverCount;
            std::wstring url = L"https://soramate.local/stage/stage.html?v=" + std::to_wstring(GetTickCount64());
            sender->Navigate(url.c_str());
        }
        return S_OK;
    }
};

// ── Lightweight MinGW-compatible COM Handlers ───────────────────
class WebMessageHandler : public ICoreWebView2WebMessageReceivedEventHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~WebMessageHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2WebMessageReceivedEventHandler) {
            *ppv = static_cast<ICoreWebView2WebMessageReceivedEventHandler*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = --m_ref;
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) override {
        if (!args) return S_OK;
        LPWSTR raw = nullptr;
        if (SUCCEEDED(args->get_WebMessageAsJson(&raw)) && raw) {
            HandleStageMessage(raw);
            CoTaskMemFree(raw);
        }
        return S_OK;
    }
};

class ControllerCompletedHandler : public ICoreWebView2CreateCoreWebView2ControllerCompletedHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~ControllerCompletedHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler) {
            *ppv = static_cast<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = --m_ref;
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT result, ICoreWebView2Controller* controller) override {
        if (FAILED(result) || !controller) return S_OK;
        if (!s_hHostWnd || !IsWindow(s_hHostWnd)) {
            controller->Close();
            return S_OK;
        }
        s_pController = controller;
        s_pController->AddRef();
        s_pController->get_CoreWebView2(&s_pWebView);

        // Transparent background!
        ICoreWebView2Controller2* pCtrl2 = nullptr;
        if (SUCCEEDED(s_pController->QueryInterface(IID_ICoreWebView2Controller2, (void**)&pCtrl2)) && pCtrl2) {
            COREWEBVIEW2_COLOR transparent = { 0, 0, 0, 0 };
            pCtrl2->put_DefaultBackgroundColor(transparent);
            pCtrl2->Release();
        }

        if (s_hHostWnd) {
            RECT rc;
            GetClientRect(s_hHostWnd, &rc);
            s_pController->put_Bounds(rc);
            s_pController->put_IsVisible(TRUE);
        }

        if (s_pWebView) {
            ICoreWebView2Settings* pSettings = nullptr;
            if (SUCCEEDED(s_pWebView->get_Settings(&pSettings)) && pSettings) {
                pSettings->put_AreDefaultContextMenusEnabled(FALSE);
                pSettings->put_AreDevToolsEnabled(FALSE);
                pSettings->put_IsStatusBarEnabled(FALSE);
                pSettings->put_IsZoomControlEnabled(FALSE);
                pSettings->Release();
            }

            // Map local assets folder to https://soramate.local/
            ICoreWebView2_3* pWv3 = nullptr;
            if (SUCCEEDED(s_pWebView->QueryInterface(IID_ICoreWebView2_3, (void**)&pWv3)) && pWv3) {
                std::wstring assetsDir = GetExeDir() + L"\\assets";
                pWv3->SetVirtualHostNameToFolderMapping(
                    L"soramate.local",
                    assetsDir.c_str(),
                    COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
                pWv3->Release();
            }

            WebMessageHandler* msgHandler = new WebMessageHandler();
            s_pWebView->add_WebMessageReceived(msgHandler, &s_msgToken);
            msgHandler->Release();

            ProcessFailedHandler* failHandler = new ProcessFailedHandler();
            s_pWebView->add_ProcessFailed(failHandler, &s_failToken);
            failHandler->Release();

            s_recoverCount = 0;
            std::wstring url = L"https://soramate.local/stage/stage.html?v=" + std::to_wstring(GetTickCount64());
            WriteDebugLog(L"[C++] Navigating stage to: " + url);
            s_pWebView->Navigate(url.c_str());
        }
        return S_OK;
    }
};

class EnvironmentCompletedHandler : public ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~EnvironmentCompletedHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler) {
            *ppv = static_cast<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = --m_ref;
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT result, ICoreWebView2Environment* env) override {
        if (FAILED(result) || !env || !s_hHostWnd) return S_OK;
        ControllerCompletedHandler* ctrlHandler = new ControllerCompletedHandler();
        env->CreateCoreWebView2Controller(s_hHostWnd, ctrlHandler);
        ctrlHandler->Release();
        return S_OK;
    }
};

class HighFpsEnvOptions : public ICoreWebView2EnvironmentOptions {
    std::atomic<ULONG> m_ref{1};
    static LPWSTR AllocComStr(const wchar_t* src) {
        if (!src) return nullptr;
        size_t bytes = (wcslen(src) + 1) * sizeof(wchar_t);
        LPWSTR buf = static_cast<LPWSTR>(CoTaskMemAlloc(bytes));
        if (buf) memcpy(buf, src, bytes);
        return buf;
    }
public:
    virtual ~HighFpsEnvOptions() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2EnvironmentOptions) {
            *ppv = static_cast<ICoreWebView2EnvironmentOptions*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG r = --m_ref;
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE get_AdditionalBrowserArguments(LPWSTR* value) override {
        if (!value) return E_POINTER;
        *value = AllocComStr(
            L"--disable-renderer-backgrounding "
            L"--disable-background-timer-throttling "
            L"--disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling"
        );
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE put_AdditionalBrowserArguments(LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE get_Language(LPWSTR* value) override {
        if (!value) return E_POINTER;
        *value = nullptr;
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE put_Language(LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE get_TargetCompatibleBrowserVersion(LPWSTR* value) override {
        if (!value) return E_POINTER;
        *value = AllocComStr(L"86.0.616.0");
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE put_TargetCompatibleBrowserVersion(LPCWSTR) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE get_AllowSingleSignOnUsingOSPrimaryAccount(BOOL* allow) override {
        if (allow) *allow = FALSE;
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE put_AllowSingleSignOnUsingOSPrimaryAccount(BOOL) override { return S_OK; }
};

bool StageInit(HWND hWnd) {
    WriteDebugLog(L"[C++] StageInit starting");
    s_hHostWnd = hWnd;
    if (!s_hLoaderDll) {
        std::wstring dllPath = GetExeDir() + L"\\WebView2Loader.dll";
        s_hLoaderDll = LoadLibraryW(dllPath.c_str());
        if (!s_hLoaderDll) s_hLoaderDll = LoadLibraryW(L"WebView2Loader.dll");
    }
    if (!s_hLoaderDll) return false;

    auto pfnCreateEnv = reinterpret_cast<PFN_CreateCoreWebView2EnvironmentWithOptions>(
        reinterpret_cast<void*>(GetProcAddress(s_hLoaderDll, "CreateCoreWebView2EnvironmentWithOptions")));
    if (!pfnCreateEnv) return false;

    wchar_t appData[MAX_PATH] = {};
    std::wstring userDataDir;
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, appData))) {
        userDataDir = std::wstring(appData) + L"\\SoraMate\\WebView2Stage";
    } else {
        userDataDir = GetExeDir() + L"\\WebView2StageData";
    }

    HighFpsEnvOptions* envOpts = new HighFpsEnvOptions();
    EnvironmentCompletedHandler* envHandler = new EnvironmentCompletedHandler();
    HRESULT hr = pfnCreateEnv(nullptr, userDataDir.c_str(), envOpts, envHandler);
    envHandler->Release();
    envOpts->Release();
    return SUCCEEDED(hr);
}

void StageResize(int width, int height) {
    if (!s_pController) return;
    RECT rc = { 0, 0, width, height };
    s_pController->put_Bounds(rc);
}

void StageShutdown() {
    s_hHostWnd = NULL;
    s_stageReady = false;
    if (s_pWebView) {
        s_pWebView->remove_WebMessageReceived(s_msgToken);
        s_pWebView->remove_ProcessFailed(s_failToken);
        s_pWebView->Release();
        s_pWebView = nullptr;
    }
    if (s_pController) {
        s_pController->Close();
        s_pController->Release();
        s_pController = nullptr;
    }
}

bool StageIsReady() { return s_stageReady; }
bool StageIsCursorOverCharacter() { return s_hoverOver; }

void StagePostStateJson(const std::wstring& json) {
    UpdateWindowClickThrough();
    if (!s_stageReady || !s_pWebView) return;
    s_pWebView->PostWebMessageAsJson(json.c_str());
}

void StagePostBurst(const std::wstring& symbol, int count) {
    if (!s_stageReady || !s_pWebView) return;
    std::wstring json = L"{\"type\":\"burst\",\"symbol\":\"" + JsonEscapeW(symbol) + L"\",\"count\":" + std::to_wstring(count) + L"}";
    s_pWebView->PostWebMessageAsJson(json.c_str());
}

void StagePostCommand(const std::wstring& cmdType) {
    if (!s_stageReady || !s_pWebView) return;
    std::wstring json = L"{\"type\":\"" + JsonEscapeW(cmdType) + L"\"}";
    s_pWebView->PostWebMessageAsJson(json.c_str());
}
