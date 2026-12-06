// stage_host.cpp – Transparent Win32 WebView2 3D Stage Host for Keday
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
        std::wstring dir = std::wstring(appData) + L"\\Keday";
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

    if (json.find(L"\"type\":\"contextmenu\"") != std::wstring::npos) {
        TrayShowCatMenu(s_hHostWnd);
        return;
    }
}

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

            // Map local assets folder to https://keday.local/
            ICoreWebView2_3* pWv3 = nullptr;
            if (SUCCEEDED(s_pWebView->QueryInterface(IID_ICoreWebView2_3, (void**)&pWv3)) && pWv3) {
                std::wstring assetsDir = GetExeDir() + L"\\assets";
                pWv3->SetVirtualHostNameToFolderMapping(
                    L"keday.local",
                    assetsDir.c_str(),
                    COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
                pWv3->Release();
            }

            WebMessageHandler* msgHandler = new WebMessageHandler();
            s_pWebView->add_WebMessageReceived(msgHandler, &s_msgToken);
            msgHandler->Release();

            std::wstring url = L"https://keday.local/stage/stage.html?v=" + std::to_wstring(GetTickCount64());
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
    s_hHostWnd = hWnd;
    if (!s_hLoaderDll) {
        std::wstring dllPath = GetExeDir() + L"\\WebView2Loader.dll";
        s_hLoaderDll = LoadLibraryW(dllPath.c_str());
        if (!s_hLoaderDll) s_hLoaderDll = LoadLibraryW(L"WebView2Loader.dll");
    }
    if (!s_hLoaderDll) return false;

    auto pfnCreateEnv = reinterpret_cast<PFN_CreateCoreWebView2EnvironmentWithOptions>(
        GetProcAddress(s_hLoaderDll, "CreateCoreWebView2EnvironmentWithOptions"));
    if (!pfnCreateEnv) return false;

    wchar_t appData[MAX_PATH] = {};
    std::wstring userDataDir;
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, appData))) {
        userDataDir = std::wstring(appData) + L"\\Keday\\WebView2Stage";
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
