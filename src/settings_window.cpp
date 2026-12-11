// settings_window.cpp – Modern WebView2 Settings Studio UI for SoraMate
#include "settings_window.h"
#include "app.h"
#include "features.h"
#include "stage_host.h"
#include "resources.h"
#include "webview2/WebView2.h"
#include <dwmapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <commdlg.h>
#include <atomic>
#include <algorithm>
#include <string>

#ifndef WM_DPICHANGED
#define WM_DPICHANGED 0x02E0
#endif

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
static std::wstring             g_initialTab = L"";

static HMODULE                  s_hLoader      = NULL;
static ICoreWebView2Controller* s_pCtrl        = nullptr;
static ICoreWebView2*           s_pWv          = nullptr;
static EventRegistrationToken   s_tok          = {};

static void RestoreBackupPreservingProgress() {
    if (!g_pSettings) return;
    int  keepCoins    = g_pSettings->coins;
    int  keepMask     = g_pSettings->unlockedItemsMask;
    int  keepAura     = g_pSettings->activeAura;
    int  keepGear     = g_pSettings->activeGear;
    bool keepRoyalBed = g_pSettings->royalBedEnabled;
    int  keepDay      = g_pSettings->lastQuestDay;
    int  keepPomo     = g_pSettings->pomodoroSessions;
    *g_pSettings = g_backupSettings;
    g_pSettings->coins             = keepCoins;
    g_pSettings->unlockedItemsMask = keepMask;
    g_pSettings->activeAura        = keepAura;
    g_pSettings->activeGear        = keepGear;
    g_pSettings->royalBedEnabled   = keepRoyalBed;
    g_pSettings->lastQuestDay      = keepDay;
    g_pSettings->pomodoroSessions  = keepPomo;
    LoadLanguagePack(g_pSettings->language);
    SaveSettings(*g_pSettings);
    if (g_onChanged) g_onChanged();
}

static void ShowWebViewInitError(HWND hOwner) {
    std::wstring msg = Tr(L"dlg.webviewErrMsg",
        L"Ayarlar aray\u00fcz\u00fc a\u00e7\u0131lamad\u0131.\n\n"
        L"WebView2Loader.dll dosyas\u0131n\u0131n uygulama klas\u00f6r\u00fcnde bulundu\u011fundan ve "
        L"Microsoft Edge WebView2 Runtime'\u0131n kurulu oldu\u011fundan emin olun.");
    std::wstring title = Tr(L"dlg.webviewErrTitle", L"SoraMate - Aray\u00fcz Hatas\u0131");
    MessageBoxW(hOwner, msg.c_str(), title.c_str(), MB_OK | MB_ICONWARNING);
}

static std::wstring ReadTextFileW(const std::wstring& path) {
    HANDLE hFile = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                               NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) return L"";
    LARGE_INTEGER sz = {};
    if (!GetFileSizeEx(hFile, &sz) || sz.QuadPart <= 0 || sz.QuadPart > 4 * 1024 * 1024) {
        CloseHandle(hFile);
        return L"";
    }
    std::string raw((size_t)sz.QuadPart, '\0');
    DWORD rd = 0;
    BOOL ok = ReadFile(hFile, &raw[0], (DWORD)sz.QuadPart, &rd, NULL);
    CloseHandle(hFile);
    if (!ok || rd == 0) return L"";
    raw.resize(rd);
    // Support UTF-16 LE BOM (Windows WritePrivateProfileStringW sometimes writes UTF-16) or UTF-8
    if (raw.size() >= 2 && (unsigned char)raw[0] == 0xFF && (unsigned char)raw[1] == 0xFE) {
        size_t wchars = (raw.size() - 2) / 2;
        std::wstring w(wchars, L'\0');
        memcpy(&w[0], raw.data() + 2, wchars * 2);
        return w;
    }
    int wlen = MultiByteToWideChar(CP_UTF8, 0, raw.data(), (int)raw.size(), NULL, 0);
    if (wlen <= 0) return L"";
    std::wstring out((size_t)wlen, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, raw.data(), (int)raw.size(), &out[0], wlen);
    return out;
}

static std::wstring ExtractStrField(const std::wstring& json, const std::wstring& key) {
    std::wstring pat = L"\"" + key + L"\":\"";
    size_t p = json.find(pat);
    if (p == std::wstring::npos) return L"";
    p += pat.size();
    std::wstring val;
    while (p < json.size() && json[p] != L'\"') {
        if (json[p] == L'\\' && p + 1 < json.size()) {
            wchar_t n = json[p + 1];
            if (n == L'n') { val += L'\n'; p += 2; continue; }
            if (n == L'r') { val += L'\r'; p += 2; continue; }
            if (n == L't') { val += L'\t'; p += 2; continue; }
            if (n == L'u' && p + 5 < json.size()) {
                unsigned int cp = 0;
                bool ok = true;
                for (int k = 0; k < 4; ++k) {
                    wchar_t h = json[p + 2 + k];
                    cp <<= 4;
                    if (h >= L'0' && h <= L'9') cp |= (unsigned int)(h - L'0');
                    else if (h >= L'a' && h <= L'f') cp |= (unsigned int)(h - L'a' + 10);
                    else if (h >= L'A' && h <= L'F') cp |= (unsigned int)(h - L'A' + 10);
                    else { ok = false; break; }
                }
                if (ok) { val += (wchar_t)cp; p += 6; continue; }
            }
            val += n; p += 2; continue;
        }
        val += json[p++];
    }
    return val;
}

static bool WriteUtf8FileW(const std::wstring& path, const std::wstring& content) {
    int utf8Len = WideCharToMultiByte(CP_UTF8, 0, content.data(), (int)content.size(), NULL, 0, NULL, NULL);
    if (utf8Len < 0) return false;
    std::string utf8((size_t)utf8Len, '\0');
    if (utf8Len > 0) {
        WideCharToMultiByte(CP_UTF8, 0, content.data(), (int)content.size(), &utf8[0], utf8Len, NULL, NULL);
    }
    HANDLE hFile = CreateFileW(path.c_str(), GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) return false;
    DWORD written = 0;
    BOOL ok = (utf8.empty() || WriteFile(hFile, utf8.data(), (DWORD)utf8.size(), &written, NULL));
    CloseHandle(hFile);
    return ok != FALSE && written == (DWORD)utf8.size();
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
    j += L",\"character\":\"" + JsonEscapeW(g_pSettings->character) + L"\"";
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
    j += L",\"happiness\":" + std::to_wstring(g_happinessLevel);
    if (!g_initialTab.empty()) {
        j += L",\"openTab\":\"" + JsonEscapeW(g_initialTab) + L"\"";
        g_initialTab.clear();
    }
    j += L",\"unlockedItemsMask\":" + std::to_wstring(g_pSettings->unlockedItemsMask);
    j += L",\"activeAura\":" + std::to_wstring(g_pSettings->activeAura);
    j += L",\"activeGear\":" + std::to_wstring(g_pSettings->activeGear);
    j += L",\"royalBedEnabled\":" + std::wstring(g_pSettings->royalBedEnabled ? L"true" : L"false");
    j += L",\"language\":\"" + JsonEscapeW(g_pSettings->language) + L"\"";
    j += L",\"weatherMode\":" + std::to_wstring(g_pSettings->weatherMode);
    j += L",\"timeLighting\":" + std::wstring(g_pSettings->timeLighting ? L"true" : L"false");
    j += L",\"customAccMask\":" + std::to_wstring(g_pSettings->customAccMask);
    j += L",\"outfitHue\":" + std::to_wstring(g_pSettings->outfitHue);
    j += L",\"customTintHex\":\"" + JsonEscapeW(g_pSettings->customTintHex) + L"\"";
    j += L",\"cameraPreset\":" + std::to_wstring(g_pSettings->cameraPreset);
    j += L",\"pomodoroWorkMin\":" + std::to_wstring(g_pSettings->pomodoroWorkMin);
    j += L",\"pomodoroBreakMin\":" + std::to_wstring(g_pSettings->pomodoroBreakMin);
    j += L",\"pomodoroSessions\":" + std::to_wstring(g_pSettings->pomodoroSessions);
    j += L",\"pomodoroMode\":" + std::to_wstring(g_pomodoroMode);
    j += L",\"pomodoroPaused\":" + std::wstring(g_pomodoroPaused ? L"true" : L"false");
    j += L",\"pomodoroRemainSec\":" + std::to_wstring(g_pomodoroRemainSec);
    j += L",\"activeToy\":" + std::to_wstring(g_activeToyType);
    j += L",\"catName\":\"" + JsonEscapeW(g_pSettings->catName) + L"\"";
    j += L",\"firstRunDone\":" + std::wstring(g_pSettings->firstRunDone ? L"true" : L"false");
    j += L",\"batterySaver\":" + std::wstring(g_pSettings->batterySaver ? L"true" : L"false");
    j += L",\"autoNightSleep\":" + std::wstring(g_pSettings->autoNightSleep ? L"true" : L"false");
    j += L",\"globalHotkeys\":" + std::wstring(g_pSettings->globalHotkeys ? L"true" : L"false");
    j += L",\"ecchiMode\":" + std::wstring(g_pSettings->ecchiMode ? L"true" : L"false");
    j += L",\"nsfwEnabled\":" + std::wstring(g_pSettings->nsfw.enabled ? L"true" : L"false");
    j += L",\"nsfwAgeConfirmed\":" + std::wstring(g_pSettings->nsfw.ageConfirmed ? L"true" : L"false");
    j += L",\"nsfwHideOnFocusLoss\":" + std::wstring(g_pSettings->nsfw.hideOnFocusLoss ? L"true" : L"false");
    j += L",\"nsfwHideOnSessionLock\":" + std::wstring(g_pSettings->nsfw.hideOnSessionLock ? L"true" : L"false");
    j += L",\"nsfwAllowPhoto\":" + std::wstring(g_pSettings->nsfw.allowPhotoCapture ? L"true" : L"false");
    j += L",\"nsfwIntensity\":" + std::to_wstring(g_pSettings->nsfw.intensity);
    j += L",\"animeOutline\":" + std::wstring(g_pSettings->animeOutline ? L"true" : L"false");
    j += L",\"onBatteryPower\":" + std::wstring(g_onBatteryPower ? L"true" : L"false");
    int bondXp = GetCharacterBondXp(g_pSettings->character);
    int bondLv = GetCharacterBondLevel(g_pSettings->character);
    j += L",\"bondXp\":" + std::to_wstring(bondXp);
    j += L",\"bondLevel\":" + std::to_wstring(bondLv);
    j += L",\"bondFloorXp\":" + std::to_wstring(GetBondCurrentLevelFloorXp(bondLv));
    j += L",\"bondNextXp\":" + std::to_wstring(GetBondNextLevelXp(bondLv));
    j += L",\"bondRank\":\"" + JsonEscapeW(GetBondRankTitle(bondLv)) + L"\"";
    j += L",\"quests\":[";
    for (size_t i = 0; i < g_quests.size(); ++i) {
        if (i > 0) j += L",";
        const auto& q = g_quests[i];
        std::wstring qTitle = Tr((L"quest." + q.id + L".title").c_str(), q.title.c_str());
        std::wstring qDesc  = Tr((L"quest." + q.id + L".desc").c_str(), q.desc.c_str());
        j += L"{\"id\":\"" + JsonEscapeW(q.id) + L"\",\"title\":\"" + JsonEscapeW(qTitle) +
             L"\",\"desc\":\"" + JsonEscapeW(qDesc) + L"\",\"progress\":" + std::to_wstring(q.progress) +
             L",\"target\":" + std::to_wstring(q.target) + L",\"reward\":" + std::to_wstring(q.rewardCoins) +
             L",\"done\":" + std::wstring(q.completed ? L"true" : L"false") + L"}";
    }
    j += L"],\"achievements\":[";
    for (size_t i = 0; i < g_achievements.size(); ++i) {
        if (i > 0) j += L",";
        const auto& a = g_achievements[i];
        std::wstring aTitle = Tr((L"ach." + a.id + L".title").c_str(), a.title.c_str());
        std::wstring aDesc  = Tr((L"ach." + a.id + L".desc").c_str(), a.desc.c_str());
        j += L"{\"id\":\"" + JsonEscapeW(a.id) + L"\",\"title\":\"" + JsonEscapeW(aTitle) +
             L"\",\"desc\":\"" + JsonEscapeW(aDesc) + L"\",\"reward\":" + std::to_wstring(a.rewardCoins) +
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
        else if (key == L"speed") g_pSettings->speed = std::clamp(ExtractIntField(json, L"value", g_pSettings->speed), 1, 30);
        else if (key == L"size") g_pSettings->size = std::clamp(ExtractIntField(json, L"value", g_pSettings->size), 50, 300);
        else if (key == L"opacity") g_pSettings->opacity = std::clamp(ExtractIntField(json, L"value", g_pSettings->opacity), 10, 100);
        else if (key == L"volume") g_pSettings->volume = std::clamp(ExtractIntField(json, L"value", g_pSettings->volume), 0, 100);
        else if (key == L"alwaysOnTop") g_pSettings->alwaysOnTop = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"followMouse") g_pSettings->followMouse = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"showShadow") g_pSettings->showShadow = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"isDarkMode") g_pSettings->isDarkMode = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"clickThrough") g_pSettings->clickThrough = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"minimizeToTray") g_pSettings->minimizeToTray = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"autoLaunch") g_pSettings->autoLaunch = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"hideOnFullscreen") g_pSettings->hideOnFullscreen = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"musicMode") g_pSettings->musicMode = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"language") {
            std::wstring lang = ExtractStrField(json, L"value");
            if (!lang.empty()) {
                g_pSettings->language = lang;
                LoadLanguagePack(lang);
                ReloadQuotesForLanguage(lang);
                SaveSettings(*g_pSettings);
            }
        }
        else if (key == L"weatherMode") g_pSettings->weatherMode = std::clamp(ExtractIntField(json, L"value", 0), 0, 7);
        else if (key == L"timeLighting") g_pSettings->timeLighting = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"customAccMask") g_pSettings->customAccMask = std::max(0, ExtractIntField(json, L"value", 0));
        else if (key == L"outfitHue") {
            int hue = ExtractIntField(json, L"value", -1);
            g_pSettings->outfitHue = (hue == -1 || (hue >= 0 && hue <= 360)) ? hue : g_pSettings->outfitHue;
        }
        else if (key == L"customTintHex") g_pSettings->customTintHex = ExtractStrField(json, L"value");
        else if (key == L"cameraPreset") g_pSettings->cameraPreset = std::clamp(ExtractIntField(json, L"value", 0), 0, 3);
        else if (key == L"pomodoroWorkMin") {
            g_pSettings->pomodoroWorkMin = std::clamp(ExtractIntField(json, L"value", 25), 1, 120);
            if (g_pomodoroMode == 0) g_pomodoroRemainSec = g_pSettings->pomodoroWorkMin * 60;
        }
        else if (key == L"pomodoroBreakMin") {
            g_pSettings->pomodoroBreakMin = std::clamp(ExtractIntField(json, L"value", 5), 1, 60);
        }
        else if (key == L"batterySaver") g_pSettings->batterySaver = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"autoNightSleep") g_pSettings->autoNightSleep = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"globalHotkeys") {
            g_pSettings->globalHotkeys = ExtractIntField(json, L"value", 1) != 0;
            if (g_hMainParent) SyncGlobalHotkeys(g_hMainParent);
        }
        else if (key == L"ecchiMode") g_pSettings->ecchiMode = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"animeOutline") g_pSettings->animeOutline = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"nsfw.enabled") {
            bool want = ExtractIntField(json, L"value", 0) != 0;
            // Fail closed: enabling without the 18+ confirmation is ignored.
            g_pSettings->nsfw.enabled = want && g_pSettings->nsfw.ageConfirmed;
        }
        else if (key == L"nsfw.ageConfirmed") {
            g_pSettings->nsfw.ageConfirmed = ExtractIntField(json, L"value", 0) != 0;
            if (!g_pSettings->nsfw.ageConfirmed) g_pSettings->nsfw.enabled = false;
        }
        else if (key == L"nsfw.hideOnFocusLoss") g_pSettings->nsfw.hideOnFocusLoss = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"nsfw.hideOnSessionLock") g_pSettings->nsfw.hideOnSessionLock = ExtractIntField(json, L"value", 1) != 0;
        else if (key == L"nsfw.allowPhotoCapture") g_pSettings->nsfw.allowPhotoCapture = ExtractIntField(json, L"value", 0) != 0;
        else if (key == L"firstRunDone") g_pSettings->firstRunDone = ExtractIntField(json, L"value", 1) != 0;
        if (key == L"language" && g_hSettingsWnd) {
            std::wstring winTitle = Tr(L"app.windowTitle", L"SoraMate \u2014 3D Masa\u00fcst\u00fc Arkada\u015f\u0131m");
            SetWindowTextW(g_hSettingsWnd, winTitle.c_str());
        }
        if (key == L"character" || key == L"language" || key.rfind(L"nsfw.", 0) == 0) SendInitJson();
        if (g_onChanged) g_onChanged();
        return;
    }
    if (type == L"completeOnboarding" && g_pSettings) {
        g_pSettings->firstRunDone = true;
        SaveSettings(*g_pSettings);
        SetAutoStart(g_pSettings->autoLaunch);
        SendInitJson();
        if (g_onChanged) g_onChanged();
        return;
    }
    if (type == L"capturePhoto" && g_hMainParent) {
        PostMessageW(g_hMainParent, WM_COMMAND, IDM_PHOTO_SNAP, 0);
        return;
    }
    if (type == L"centerStage" && g_hMainParent) {
        PostMessageW(g_hMainParent, WM_COMMAND, IDM_CENTER_STAGE, 0);
        return;
    }
    if (type == L"exportBackup" && g_pSettings) {
        FlushPersistence();
        SaveSettings(*g_pSettings);
        wchar_t fileBuf[MAX_PATH] = L"SoraMate_Backup.json";
        OPENFILENAMEW ofn = {};
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_hSettingsWnd;
        ofn.lpstrFilter = L"SoraMate Backup (*.json)\0*.json\0All Files (*.*)\0*.*\0";
        ofn.lpstrFile = fileBuf;
        ofn.nMaxFile = MAX_PATH;
        ofn.lpstrDefExt = L"json";
        ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        std::wstring dlgT = Tr(L"dlg.exportBackupTitle", L"SoraMate Profil Yede\u011fini Kaydet");
        ofn.lpstrTitle = dlgT.c_str();
        bool ok = false;
        if (GetSaveFileNameW(&ofn)) {
            std::wstring setIni = ReadTextFileW(GetSettingsPath());
            std::wstring bndIni = ReadTextFileW(GetAppDataDir() + L"\\bonds.ini");
            std::wstring payload = L"{\n  \"app\": \"SoraMate\",\n  \"version\": 4,\n  \"settingsIni\": \"" +
                JsonEscapeW(setIni) + L"\",\n  \"bondsIni\": \"" + JsonEscapeW(bndIni) + L"\"\n}\n";
            ok = WriteUtf8FileW(fileBuf, payload);
        }
        if (s_pWv) {
            std::wstring ack = L"{\"type\":\"backupDone\",\"action\":\"export\",\"ok\":" + std::wstring(ok ? L"true" : L"false") + L"}";
            s_pWv->PostWebMessageAsJson(ack.c_str());
        }
        return;
    }
    if (type == L"importBackup" && g_pSettings) {
        wchar_t fileBuf[MAX_PATH] = {};
        OPENFILENAMEW ofn = {};
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_hSettingsWnd;
        ofn.lpstrFilter = L"SoraMate Backup (*.json)\0*.json\0All Files (*.*)\0*.*\0";
        ofn.lpstrFile = fileBuf;
        ofn.nMaxFile = MAX_PATH;
        ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        std::wstring dlgT = Tr(L"dlg.importBackupTitle", L"SoraMate Profil Yede\u011fini Geri Y\u00fckle");
        ofn.lpstrTitle = dlgT.c_str();
        bool ok = false;
        if (GetOpenFileNameW(&ofn)) {
            std::wstring raw = ReadTextFileW(fileBuf);
            std::wstring setIni = ExtractStrField(raw, L"settingsIni");
            std::wstring bndIni = ExtractStrField(raw, L"bondsIni");
            if (!setIni.empty()) {
                ok = WriteUtf8FileW(GetSettingsPath(), setIni);
                if (!bndIni.empty()) {
                    WriteUtf8FileW(GetAppDataDir() + L"\\bonds.ini", bndIni);
                }
                if (ok) {
                    LoadSettings(*g_pSettings);
                    g_catName = g_pSettings->catName;
                    g_backupSettings = *g_pSettings;
                    LoadLanguagePack(g_pSettings->language);
                    ReloadQuotesForLanguage(g_pSettings->language);
                    ReloadQuestsFromDisk();
                    ReloadBondsCache();
                    if (g_hMainParent) SyncGlobalHotkeys(g_hMainParent);
                    SendInitJson();
                    if (g_onChanged) g_onChanged();
                }
            }
        }
        if (s_pWv) {
            std::wstring ack = L"{\"type\":\"backupDone\",\"action\":\"import\",\"ok\":" + std::wstring(ok ? L"true" : L"false") + L"}";
            s_pWv->PostWebMessageAsJson(ack.c_str());
        }
        return;
    }
    if (type == L"pomodoro" && g_pSettings) {
        std::wstring cmd = ExtractStrField(json, L"cmd");
        if (cmd == L"start") {
            if (g_pomodoroMode == 0) {
                g_pomodoroMode = 1;
                g_pomodoroRemainSec = (std::max)(1, g_pSettings->pomodoroWorkMin) * 60;
                SetCustomBubble(Tr(L"bubble.pomoWorkStart", L"Odaklanma modu ba\u015flad\u0131! Ben de masamda seninle \u00e7al\u0131\u015f\u0131yorum~ :timer:"), 40);
            }
            g_pomodoroPaused = false;
        } else if (cmd == L"pause") {
            g_pomodoroPaused = !g_pomodoroPaused;
        } else if (cmd == L"reset") {
            g_pomodoroMode = 0;
            g_pomodoroPaused = false;
            g_pomodoroRemainSec = (std::max)(1, g_pSettings->pomodoroWorkMin) * 60;
        } else if (cmd == L"skip") {
            if (g_pomodoroMode == 1) {
                g_pomodoroMode = 2;
                g_pomodoroRemainSec = (std::max)(1, g_pSettings->pomodoroBreakMin) * 60;
            } else {
                g_pomodoroMode = 1;
                g_pomodoroRemainSec = (std::max)(1, g_pSettings->pomodoroWorkMin) * 60;
            }
            g_pomodoroPaused = false;
        }
        SendInitJson();
        if (g_onChanged) g_onChanged();
        return;
    }
    if (type == L"toy" && g_hMainParent) {
        int toyId = ExtractIntField(json, L"id", 0);
        if (toyId == 1) PostMessageW(g_hMainParent, WM_COMMAND, IDM_TOY_YARN, 0);
        else if (toyId == 2) PostMessageW(g_hMainParent, WM_COMMAND, IDM_TOY_LASER, 0);
        else if (toyId == 3) PostMessageW(g_hMainParent, WM_COMMAND, IDM_TOY_MOUSE, 0);
        else if (toyId == 4) PostMessageW(g_hMainParent, WM_COMMAND, IDM_TOY_WATER, 0);
        else PostMessageW(g_hMainParent, WM_COMMAND, IDM_TOY_CLEAR, 0);
        return;
    }
    if (type == L"refreshWeather") {
        StagePostStateJson(L"{\"type\":\"refreshWeather\"}");
        return;
    }
    if (type == L"saveDataJson") {
        std::wstring file = ExtractStrField(json, L"file");
        std::wstring content = ExtractStrField(json, L"content");
        bool allowed = (file == L"foods.json" || file == L"market.json" || file == L"life_animations.json" ||
                        file == L"quotes_tr.json" || file == L"quotes_en.json");
        bool ok = false;
        if (allowed && !content.empty()) {
            std::wstring dataDir = GetExeDir() + L"\\assets\\data";
            CreateDirectoryW(dataDir.c_str(), NULL);
            ok = WriteUtf8FileW(dataDir + L"\\" + file, content);
            if (ok && g_hMainParent) {
                PostMessageW(g_hMainParent, WM_RELOAD_DATA, 0, 0);
            }
        }
        if (s_pWv) {
            std::wstring ack = L"{\"type\":\"dataSaved\",\"file\":\"" + JsonEscapeW(file) +
                               L"\",\"ok\":" + std::wstring(ok ? L"true" : L"false") + L"}";
            s_pWv->PostWebMessageAsJson(ack.c_str());
        }
        return;
    }
    if (type == L"importAsset") {
        std::wstring kind = ExtractStrField(json, L"kind"); // "foodModel" or "motionClip"
        wchar_t fileBuf[MAX_PATH] = {};
        OPENFILENAMEW ofn = {};
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_hSettingsWnd;
        ofn.lpstrFilter = (kind == L"motionClip")
            ? L"Motion Clips (*.fbx;*.glb;*.vrma;*.bvh)\0*.fbx;*.glb;*.vrma;*.bvh\0All Files (*.*)\0*.*\0"
            : L"3D Food Models (*.glb;*.gltf;*.fbx)\0*.glb;*.gltf;*.fbx\0All Files (*.*)\0*.*\0";
        ofn.lpstrFile = fileBuf;
        ofn.nMaxFile = MAX_PATH;
        ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        ofn.lpstrTitle = (kind == L"motionClip") ? L"Mixamo / FBX / GLB / VRMA / BVH Motion" : L"Sketchfab / CGTrader 3D Model";
        if (GetOpenFileNameW(&ofn)) {
            std::wstring srcPath(fileBuf);
            std::wstring subDir = (kind == L"motionClip") ? L"custom_motions" : L"custom_foods";
            std::wstring dstDir = GetExeDir() + L"\\assets\\" + subDir;
            CreateDirectoryW(dstDir.c_str(), NULL);
            const wchar_t* fnPtr = PathFindFileNameW(srcPath.c_str());
            std::wstring fn = (fnPtr && wcslen(fnPtr) > 0) ? fnPtr : L"asset.glb";
            if (CopyFileW(srcPath.c_str(), (dstDir + L"\\" + fn).c_str(), FALSE) && s_pWv) {
                std::wstring url = L"/" + subDir + L"/" + fn;
                std::wstring msg = L"{\"type\":\"assetImported\",\"kind\":\"" + JsonEscapeW(kind) +
                                   L"\",\"url\":\"" + JsonEscapeW(url) +
                                   L"\",\"fileName\":\"" + JsonEscapeW(fn) + L"\"}";
                s_pWv->PostWebMessageAsJson(msg.c_str());
            }
        }
        return;
    }
    if (type == L"importVrm" && g_pSettings) {
        wchar_t fileBuf[MAX_PATH] = {};
        OPENFILENAMEW ofn = {};
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_hSettingsWnd;
        ofn.lpstrFilter = L"3D Avatar (*.vrm;*.glb)\0*.vrm;*.glb\0All Files (*.*)\0*.*\0";
        ofn.lpstrFile = fileBuf;
        ofn.nMaxFile = MAX_PATH;
        ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        std::wstring vrmDlgTitle = Tr(L"dlg.importVrmTitle", L"\u00d6zel 3D Model (.vrm veya .glb) Se\u00e7");
        ofn.lpstrTitle = vrmDlgTitle.c_str();
        if (GetOpenFileNameW(&ofn)) {
            std::wstring srcPath(fileBuf);
            std::wstring customRoot = GetExeDir() + L"\\assets\\custom";
            CreateDirectoryW(customRoot.c_str(), NULL);
            const wchar_t* fnPtr = PathFindFileNameW(srcPath.c_str());
            std::wstring fn = (fnPtr && wcslen(fnPtr) > 0) ? fnPtr : L"custom.vrm";
            std::wstring dstPath = customRoot + L"\\" + fn;
            if (!CopyFileW(srcPath.c_str(), dstPath.c_str(), FALSE)) {
                std::wstring errMsg = Tr(L"dlg.importErrMsg", L"\u00d6zel 3D model dosyas\u0131 kopyalanamad\u0131. Dosya izinlerini veya disk alan\u0131n\u0131 kontrol edin.");
                std::wstring errTitle = Tr(L"dlg.importErrTitle", L"SoraMate - \u0130\u00e7e Aktarma Hatas\u0131");
                MessageBoxW(g_hSettingsWnd, errMsg.c_str(), errTitle.c_str(), MB_OK | MB_ICONERROR);
                return;
            }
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
        else if (act == L"theme1") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_SEPIA, 0);
        else if (act == L"theme2") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_NEON, 0);
        else if (act == L"theme3") PostMessageW(g_hMainParent, WM_COMMAND, IDM_THEME_HOLOGRAM, 0);
        else if (act == L"panicHide") PostMessageW(g_hMainParent, WM_COMMAND, IDM_NSFW_PANIC_HIDE, 0);
        else if (act == L"showCompanion") PostMessageW(g_hMainParent, WM_COMMAND, IDM_NSFW_SHOW, 0);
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
        RestoreBackupPreservingProgress();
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
        if (FAILED(res) || !ctrl || !g_hSettingsWnd) {
            if (ctrl && !g_hSettingsWnd) ctrl->Close();
            else if (g_hSettingsWnd) ShowWebViewInitError(g_hSettingsWnd);
            return S_OK;
        }
        s_pCtrl = ctrl; s_pCtrl->AddRef();
        s_pCtrl->get_CoreWebView2(&s_pWv);
        RECT rc; GetClientRect(g_hSettingsWnd, &rc);
        s_pCtrl->put_Bounds(rc);
        s_pCtrl->put_IsVisible(TRUE);
        if (s_pWv) {
            ICoreWebView2Settings* pSet = nullptr;
            if (SUCCEEDED(s_pWv->get_Settings(&pSet)) && pSet) {
                pSet->put_AreDefaultContextMenusEnabled(FALSE);
                pSet->put_AreDevToolsEnabled(FALSE);
                pSet->put_IsStatusBarEnabled(FALSE);
                pSet->put_IsZoomControlEnabled(FALSE);
                pSet->Release();
            }
            ICoreWebView2_3* pWv3 = nullptr;
            if (SUCCEEDED(s_pWv->QueryInterface(IID_ICoreWebView2_3, (void**)&pWv3)) && pWv3) {
                std::wstring assetsDir = GetExeDir() + L"\\assets";
                pWv3->SetVirtualHostNameToFolderMapping(L"soramate.local", assetsDir.c_str(), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
                pWv3->Release();
            }
            SettingsMsgHandler* mh = new SettingsMsgHandler();
            s_pWv->add_WebMessageReceived(mh, &s_tok);
            mh->Release();
            std::wstring url = L"https://soramate.local/ui/settings.html?v=" + std::to_wstring(GetTickCount64());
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
        if (FAILED(res) || !env || !g_hSettingsWnd) {
            if (FAILED(res) && g_hSettingsWnd) ShowWebViewInitError(g_hSettingsWnd);
            return S_OK;
        }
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
    case WM_DPICHANGED: {
        const RECT* prcNew = reinterpret_cast<const RECT*>(lParam);
        if (prcNew) {
            SetWindowPos(hWnd, NULL, prcNew->left, prcNew->top,
                         prcNew->right - prcNew->left, prcNew->bottom - prcNew->top,
                         SWP_NOZORDER | SWP_NOACTIVATE);
        }
        break;
    }
    case WM_CLOSE:
        RestoreBackupPreservingProgress();
        DestroyWindow(hWnd);
        break;
    case WM_DESTROY: {
        RECT wr = {};
        if (g_pSettings && !IsIconic(hWnd) && !IsZoomed(hWnd) && GetWindowRect(hWnd, &wr)) {
            int rw = wr.right - wr.left;
            int rh = wr.bottom - wr.top;
            if (rw >= 760 && rh >= 520) {
                g_pSettings->settingsWinW = rw;
                g_pSettings->settingsWinH = rh;
                SaveSettings(*g_pSettings);
            }
        }
        if (s_pWv) { s_pWv->remove_WebMessageReceived(s_tok); s_pWv->Release(); s_pWv = nullptr; }
        if (s_pCtrl) { s_pCtrl->Close(); s_pCtrl->Release(); s_pCtrl = nullptr; }
        g_hSettingsWnd = NULL;
        break;
    }
    default:
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }
    return 0;
}

void OpenSettingsWindow(HINSTANCE hInstance, HWND hParent, Settings& currentSettings, void (*onSettingsChanged)(), const wchar_t* initialTab) {
    if (initialTab && wcslen(initialTab) > 0) {
        g_initialTab = initialTab;
    }
    if (g_hSettingsWnd && IsWindow(g_hSettingsWnd)) {
        SetForegroundWindow(g_hSettingsWnd);
        if (s_pWv && !g_initialTab.empty()) SendInitJson();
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
        wc.lpszClassName = L"SoraMateModernSettingsClass";
        wc.hCursor = LoadCursor(NULL, IDC_ARROW);
        wc.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON));
        wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
        RegisterClassW(&wc);
        g_classRegistered = true;
    }

    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    int prefW = std::clamp(currentSettings.settingsWinW, 760, 2400);
    int prefH = std::clamp(currentSettings.settingsWinH, 520, 1600);
    int w = (std::min)(prefW, sw - 48);
    int h = (std::min)(prefH, sh - 48);
    std::wstring winTitle = Tr(L"app.windowTitle", L"SoraMate \u2014 3D Masa\u00fcst\u00fc Arkada\u015f\u0131m");
    g_hSettingsWnd = CreateWindowExW(
        0, L"SoraMateModernSettingsClass", winTitle.c_str(),
        WS_OVERLAPPEDWINDOW | WS_VISIBLE,
        (sw - w) / 2, (sh - h) / 2, w, h,
        NULL, NULL, hInstance, NULL);

    if (g_hSettingsWnd) {
        BOOL useDark = TRUE;
        DwmSetWindowAttribute(g_hSettingsWnd, 20 /* DWMWA_USE_IMMERSIVE_DARK_MODE */, &useDark, sizeof(useDark));
    }

    if (!s_hLoader) {
        std::wstring dll = GetExeDir() + L"\\WebView2Loader.dll";
        s_hLoader = LoadLibraryW(dll.c_str());
        if (!s_hLoader) s_hLoader = LoadLibraryW(L"WebView2Loader.dll");
    }
    if (s_hLoader) {
        auto pfn = reinterpret_cast<PFN_CreateCoreWebView2EnvironmentWithOptions>(
            reinterpret_cast<void*>(GetProcAddress(s_hLoader, "CreateCoreWebView2EnvironmentWithOptions")));
        if (pfn) {
            wchar_t appData[MAX_PATH] = {};
            std::wstring ud = SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, appData))
                ? (std::wstring(appData) + L"\\SoraMate\\WebView2")
                : (GetExeDir() + L"\\WebView2Data");
            SettingsEnvHandler* eh = new SettingsEnvHandler();
            HRESULT hr = pfn(nullptr, ud.c_str(), nullptr, eh);
            eh->Release();
            if (FAILED(hr) && g_hSettingsWnd) ShowWebViewInitError(g_hSettingsWnd);
        } else if (g_hSettingsWnd) {
            ShowWebViewInitError(g_hSettingsWnd);
        }
    } else if (g_hSettingsWnd) {
        ShowWebViewInitError(g_hSettingsWnd);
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
