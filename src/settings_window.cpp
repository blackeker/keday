// settings_window.cpp – Modern WebView2 Settings Studio UI for Keday
#include "settings_window.h"
#include "app.h"
#include "features.h"
#include "webview2/WebView2.h"
#include <shlobj.h>
#include <shlwapi.h>
#include <commdlg.h>
#include <atomic>
#include <string>

typedef HRESULT (STDAPICALLTYPE *PFN_CreateCoreWebView2EnvironmentWithOptions)(
    PCWSTR browserExecutableFolder,
    PCWSTR userDataFolder,
    ICoreWebView2EnvironmentOptions* environmentOptions,
    ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler* environmentCreatedHandler);

static HWND                     g_hSettingsWnd = NULL;
static HWND                     g_hMainParent  = NULL;
static Settings*                g_pSettings    = nullptr;
static Settings                 g_backupSettings;
static void                     (*g_onChanged)() = nullptr;
static bool                     g_classRegistered = false;

static HMODULE                  s_hLoader      = NULL;
static ICoreWebView2Controller* s_pCtrl        = nullptr;
static ICoreWebView2*           s_pWv          = nullptr;
static EventRegistrationToken   s_tok          = {};

static std::wstring JsonEscape(const std::wstring& s) {
    std::wstring out;
    for (wchar_t c : s) {
        if (c == L'\\') out += L"\\\\";
        else if (c == L'\"') out += L"\\\"";
        else out += c;
    }
    return out;
}

static std::wstring ExtractStrField(const std::wstring& json, const std::wstring& key) {
    std::wstring pat = L"\"" + key + L"\":\"";
    size_t p = json.find(pat);
    if (p == std::wstring::npos) return L"";
    p += pat.size();
    std::wstring val;
    while (p < json.size() && json[p] != L'\"') {
        if (json[p] == L'\\' && p + 1 < json.size()) { val += json[p + 1]; p += 2; continue; }
        val += json[p++];
    }
    return val;
}

static int ExtractIntField(const std::wstring& json, const std::wstring& key, int defVal) {
    std::wstring pat = L"\"" + key + L"\":";
    size_t p = json.find(pat);
    if (p == std::wstring::npos) return defVal;
    p += pat.size();
    if (json.compare(p, 4, L"true") == 0) return 1;
    if (json.compare(p, 5, L"false") == 0) return 0;
    return _wtoi(json.c_str() + p);
}

static void SendInitJson() {
    if (!s_pWv || !g_pSettings) return;
    std::wstring j = L"{\"type\":\"init\"";
    j += L",\"character\":\"" + JsonEscape(g_pSettings->character) + L"\"";
    j += L",\"speed\":" + std::to_wstring(g_pSettings->speed);
    j += L",\"size\":" + std::to_wstring(g_pSettings->size);
    j += L",\"opacity\":" + std::to_wstring(g_pSettings->opacity);
    j += L",\"volume\":" + std::to_wstring(g_pSettings->volume);
    j += L",\"alwaysOnTop\":" + std::wstring(g_pSettings->alwaysOnTop ? L"true" : L"false");
    j += L",\"followMouse\":" + std::wstring(g_pSettings->followMouse ? L"true" : L"false");
    j += L",\"showShadow\":" + std::wstring(g_pSettings->showShadow ? L"true" : L"false");
    j += L",\"isDarkMode\":" + std::wstring(g_pSettings->isDarkMode ? L"true" : L"false");
    j += L",\"clickThrough\":" + std::wstring(g_pSettings->clickThrough ? L"true" : L"false");
    j += L",\"minimizeToTray\":" + std::wstring(g_pSettings->minimizeToTray ? L"true" : L"false");
    j += L",\"autoLaunch\":" + std::wstring(g_pSettings->autoLaunch ? L"true" : L"false");
    j += L",\"hideOnFullscreen\":" + std::wstring(g_pSettings->hideOnFullscreen ? L"true" : L"false");
    j += L",\"musicMode\":" + std::wstring(g_pSettings->musicMode ? L"true" : L"false");
    j += L",\"coins\":" + std::to_wstring(g_pSettings->coins);
    j += L",\"unlockedItemsMask\":" + std::to_wstring(g_pSettings->unlockedItemsMask);
    j += L",\"activeAura\":" + std::to_wstring(g_pSettings->activeAura);
    j += L",\"activeGear\":" + std::to_wstring(g_pSettings->activeGear);
    j += L",\"quests\":[";
    for (size_t i = 0; i < g_quests.size(); ++i) {
        if (i > 0) j += L",";
        const auto& q = g_quests[i];
        j += L"{\"id\":\"" + JsonEscape(q.id) + L"\",\"title\":\"" + JsonEscape(q.title) +
             L"\",\"desc\":\"" + JsonEscape(q.desc) + L"\",\"progress\":" + std::to_wstring(q.progress) +
             L",\"target\":" + std::to_wstring(q.target) + L",\"reward\":" + std::to_wstring(q.rewardCoins) +
             L",\"done\":" + std::wstring(q.completed ? L"true" : L"false") + L"}";
    }
    j += L"],\"achievements\":[";
    for (size_t i = 0; i < g_achievements.size(); ++i) {
        if (i > 0) j += L",";
        const auto& a = g_achievements[i];
        j += L"{\"id\":\"" + JsonEscape(a.id) + L"\",\"title\":\"" + JsonEscape(a.title) +
             L"\",\"desc\":\"" + JsonEscape(a.desc) + L"\",\"reward\":" + std::to_wstring(a.rewardCoins) +
             L",\"unlocked\":" + std::wstring(a.unlocked ? L"true" : L"false") + L"}";
    }
    j += L"]";
    j += L"}";
    s_pWv->PostWebMessageAsJson(j.c_str());
}

void NotifySettingsWindowRefresh() {
    if (g_hSettingsWnd && s_pWv && g_pSettings) {
        SendInitJson();
    }
}

static void HandleUiMessage(const std::wstring& json) {
    std::wstring type = ExtractStrField(json, L"type");
    if (type == L"uiReady") {
        SendInitJson();
        return;
    }
    if (type == L"set" && g_pSettings) {
        std::wstring key = ExtractStrField(json, L"key");
        if (key == L"character") {
            std::wstring nextChar = ExtractStrField(json, L"value");
            if (nextChar != g_pSettings->character) {
                g_pSettings->character = nextChar;
                ProgressQuest(L"char_swap_3");
                UnlockAchievement(L"char_explorer");
            }
        }
        else if (key == L"speed") g_pSettings->speed = ExtractIntField(json, L"value", g_pSettings->speed);
        else if (key == L"size") g_pSettings->size = ExtractIntField(json, L"value", g_pSettings->size);
        else if (key == L"opacity") g_pSettings->opacity = ExtractIntField(json, L"value", g_pSettings->opacity);
        else if (key == L"volume") g_pSettings->volume = ExtractIntField(json, L"value", g_pSettings->volume);
        else if (key == L"alwaysOnTop") g_pSettings->alwaysOnTop = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"followMouse") g_pSettings->followMouse = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"showShadow") g_pSettings->showShadow = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"isDarkMode") g_pSettings->isDarkMode = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"clickThrough") g_pSettings->clickThrough = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"minimizeToTray") g_pSettings->minimizeToTray = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"autoLaunch") g_pSettings->autoLaunch = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"hideOnFullscreen") g_pSettings->hideOnFullscreen = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"musicMode") g_pSettings->musicMode = ExtractIntField(json, L"value", 0) != 0;
        if (g_onChanged) g_onChanged();
        return;
    }
    if (type == L"importVrm" && g_pSettings) {
        wchar_t fileBuf[MAX_PATH] = {};
        OPENFILENAMEW ofn = {};
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_hSettingsWnd;
        ofn.lpstrFilter = L"3D Avatar Dosyalar\u0131 (*.vrm;*.glb)\0*.vrm;*.glb\0T\u00fcm Dosyalar (*.*)\0*.*\0";
        ofn.lpstrFile = fileBuf;
        ofn.nMaxFile = MAX_PATH;
        ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        ofn.lpstrTitle = L"\u00d6zel 3D Model (.vrm veya .glb) Se\u00e7";
        if (GetOpenFileNameW(&ofn)) {
            std::wstring srcPath(fileBuf);
            std::wstring customRoot = GetExeDir() + L"\\assets\\custom";
            CreateDirectoryW(customRoot.c_str(), NULL);
            const wchar_t* fnPtr = PathFindFileNameW(srcPath.c_str());
            std::wstring fn = (fnPtr && wcslen(fnPtr) > 0) ? fnPtr : L"custom.vrm";
            CopyFileW(srcPath.c_str(), (customRoot + L"\\" + fn).c_str(), FALSE);
            g_pSettings->character = L"vrm:" + fn;
            SendInitJson();
            if (g_onChanged) g_onChanged();
        }
        return;
    }
    if (type == L"lifeAction" && g_hMainParent) {
        int kind = ExtractIntField(json, L"kind", 1);
        int val  = ExtractIntField(json, L"val", 0);
        PostMessageW(g_hMainParent, WM_LIFE_ACTION, (WPARAM)kind, (LPARAM)val);
        return;
    }
    if (type == L"fightCustom" && g_hMainParent) {
        int koIdx = ExtractIntField(json, L"koIdx", -1);
        int instantKo = ExtractIntField(json, L"instantKo", 0);
        PostMessageW(g_hMainParent, WM_FIGHT_CUSTOM, (WPARAM)koIdx, (LPARAM)instantKo);
        return;
    }
    if (type == L"feedCustom" && g_hMainParent) {
        int foodIdx = ExtractIntField(json, L"foodIdx", 0);
        int animIdx = ExtractIntField(json, L"animIdx", -1);
        PostMessageW(g_hMainParent, WM_FEED_CUSTOM, (WPARAM)foodIdx, (LPARAM)animIdx);
        return;
    }
    if (type == L"action" && g_hMainParent) {
        std::wstring act = ExtractStrField(json, L"name");
        if (act == L"pet") PostMessageW(g_hMainParent, WM_COMMAND, IDM_PET, 0);
        else if (act == L"feed") PostMessageW(g_hMainParent, WM_COMMAND, IDM_FEED, 0);
        else if (act == L"fight") PostMessageW(g_hMainParent, WM_COMMAND, IDM_FIGHT, 0);
        else if (act == L"theme0") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_NORMAL, 0);
        else if (act == L"theme2") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_NEON, 0);
        else if (act == L"theme3") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_HOLOGRAM, 0);
        return;
    }
    if (type == L"ok") {
        if (g_pSettings) {
            SaveSettings(*g_pSettings);
            SetAutoStart(g_pSettings->autoLaunch);
            if (g_onChanged) g_onChanged();
        }
        CloseSettingsWindow();
        return;
    }
    if (type == L"cancel") {
        if (g_pSettings) {
            int keepCoins = g_pSettings->coins;
            int keepMask  = g_pSettings->unlockedItemsMask;
            int keepDay   = g_pSettings->lastQuestDay;
            *g_pSettings = g_backupSettings;
            g_pSettings->coins = keepCoins;
            g_pSettings->unlockedItemsMask = keepMask;
            g_pSettings->lastQuestDay = keepDay;
            SaveSettings(*g_pSettings);
            if (g_onChanged) g_onChanged();
        }
        CloseSettingsWindow();
        return;
    }
}

class SettingsMsgHandler : public ICoreWebView2WebMessageReceivedEventHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~SettingsMsgHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2WebMessageReceivedEventHandler) {
            *ppv = static_cast<ICoreWebView2WebMessageReceivedEventHandler*>(this); AddRef(); return S_OK;
        }
        *ppv = nullptr; return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override { ULONG r = --m_ref; if (!r) delete this; return r; }
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) override {
        LPWSTR raw = nullptr;
        if (args && SUCCEEDED(args->get_WebMessageAsJson(&raw)) && raw) {
            HandleUiMessage(raw);
            CoTaskMemFree(raw);
        }
        return S_OK;
    }
};

class SettingsCtrlHandler : public ICoreWebView2CreateCoreWebView2ControllerCompletedHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~SettingsCtrlHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler) {
            *ppv = static_cast<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler*>(this); AddRef(); return S_OK;
        }
        *ppv = nullptr; return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override { ULONG r = --m_ref; if (!r) delete this; return r; }
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT res, ICoreWebView2Controller* ctrl) override {
        if (FAILED(res) || !ctrl || !g_hSettingsWnd) return S_OK;
        s_pCtrl = ctrl; s_pCtrl->AddRef();
        s_pCtrl->get_CoreWebView2(&s_pWv);
        RECT rc; GetClientRect(g_hSettingsWnd, &rc);
        s_pCtrl->put_Bounds(rc);
        s_pCtrl->put_IsVisible(TRUE);
        if (s_pWv) {
            ICoreWebView2_3* pWv3 = nullptr;
            if (SUCCEEDED(s_pWv->QueryInterface(IID_ICoreWebView2_3, (void**)&pWv3)) && pWv3) {
                std::wstring assetsDir = GetExeDir() + L"\\assets";
                pWv3->SetVirtualHostNameToFolderMapping(L"keday.local", assetsDir.c_str(), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
                pWv3->Release();
            }
            SettingsMsgHandler* mh = new SettingsMsgHandler();
            s_pWv->add_WebMessageReceived(mh, &s_tok);
            mh->Release();
            std::wstring url = L"https://keday.local/ui/settings.html?v=" + std::to_wstring(GetTickCount64());
            s_pWv->Navigate(url.c_str());
        }
        return S_OK;
    }
};

class SettingsEnvHandler : public ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler {
    std::atomic<ULONG> m_ref{1};
public:
    virtual ~SettingsEnvHandler() = default;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler) {
            *ppv = static_cast<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*>(this); AddRef(); return S_OK;
        }
        *ppv = nullptr; return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++m_ref; }
    ULONG STDMETHODCALLTYPE Release() override { ULONG r = --m_ref; if (!r) delete this; return r; }
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT res, ICoreWebView2Environment* env) override {
        if (FAILED(res) || !env || !g_hSettingsWnd) return S_OK;
        SettingsCtrlHandler* ch = new SettingsCtrlHandler();
        env->CreateCoreWebView2Controller(g_hSettingsWnd, ch);
        ch->Release();
        return S_OK;
    }
};

static LRESULT CALLBACK SettingsWndProc(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
    case WM_SIZE:
        if (s_pCtrl) {
            RECT rc = { 0, 0, LOWORD(lParam), HIWORD(lParam) };
            s_pCtrl->put_Bounds(rc);
        }
        break;
    case WM_CLOSE:
        if (g_pSettings) {
            *g_pSettings = g_backupSettings;
            if (g_onChanged) g_onChanged();
        }
        DestroyWindow(hWnd);
        break;
    case WM_DESTROY:
        if (s_pWv) { s_pWv->remove_WebMessageReceived(s_tok); s_pWv->Release(); s_pWv = nullptr; }
        if (s_pCtrl) { s_pCtrl->Close(); s_pCtrl->Release(); s_pCtrl = nullptr; }
        g_hSettingsWnd = NULL;
        break;
    default:
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }
    return 0;
}

void OpenSettingsWindow(HINSTANCE hInstance, HWND hParent, Settings& currentSettings, void (*onSettingsChanged)()) {
    if (g_hSettingsWnd && IsWindow(g_hSettingsWnd)) {
        SetForegroundWindow(g_hSettingsWnd);
        return;
    }
    g_hMainParent = hParent;
    g_pSettings = &currentSettings;
    g_backupSettings = currentSettings;
    g_onChanged = onSettingsChanged;

    if (!g_classRegistered) {
        WNDCLASSW wc = {};
        wc.lpfnWndProc = SettingsWndProc;
        wc.hInstance = hInstance;
        wc.lpszClassName = L"KedayModernSettingsClass";
        wc.hCursor = LoadCursor(NULL, IDC_ARROW);
        wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
        RegisterClassW(&wc);
        g_classRegistered = true;
    }

    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    int w = 820, h = 640;
    g_hSettingsWnd = CreateWindowExW(
        WS_EX_TOPMOST, L"KedayModernSettingsClass", L"Keday 3D St\u00fcdyo Ayarlar\u0131",
        WS_OVERLAPPEDWINDOW | WS_VISIBLE,
        (sw - w) / 2, (sh - h) / 2, w, h,
        NULL, NULL, hInstance, NULL);

    if (!s_hLoader) {
        std::wstring dll = GetExeDir() + L"\\WebView2Loader.dll";
        s_hLoader = LoadLibraryW(dll.c_str());
        if (!s_hLoader) s_hLoader = LoadLibraryW(L"WebView2Loader.dll");
    }
    if (s_hLoader) {
        auto pfn = reinterpret_cast<PFN_CreateCoreWebView2EnvironmentWithOptions>(
            GetProcAddress(s_hLoader, "CreateCoreWebView2EnvironmentWithOptions"));
        if (pfn) {
            wchar_t appData[MAX_PATH] = {};
            std::wstring ud = SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, appData))
                ? (std::wstring(appData) + L"\\Keday\\WebView2")
                : (GetExeDir() + L"\\WebView2Data");
            SettingsEnvHandler* eh = new SettingsEnvHandler();
            pfn(nullptr, ud.c_str(), nullptr, eh);
            eh->Release();
        }
    }
}

bool IsSettingsWindowOpen() {
    return g_hSettingsWnd && IsWindow(g_hSettingsWnd);
}

void CloseSettingsWindow() {
    if (g_hSettingsWnd && IsWindow(g_hSettingsWnd)) {
        DestroyWindow(g_hSettingsWnd);
    }
    g_hSettingsWnd = NULL;
}
