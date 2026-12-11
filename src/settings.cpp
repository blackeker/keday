#include "settings.h"
#include "app.h"
#include <shlobj.h>
#include <shlwapi.h>

static void MigrateLegacyKedayDataIfNeeded(const std::wstring& newDir) {
    static bool s_checked = false;
    if (s_checked) return;
    s_checked = true;

    std::wstring newSettings = newDir + L"\\settings.ini";
    if (GetFileAttributesW(newSettings.c_str()) != INVALID_FILE_ATTRIBUTES) {
        return; // Already initialized under SoraMate
    }

    wchar_t basePath[MAX_PATH] = {};
    if (FAILED(SHGetFolderPathW(NULL, CSIDL_APPDATA, NULL, 0, basePath))) return;
    std::wstring oldDir = std::wstring(basePath) + L"\\Keday";
    std::wstring oldSettings = oldDir + L"\\settings.ini";
    if (GetFileAttributesW(oldSettings.c_str()) == INVALID_FILE_ATTRIBUTES) {
        return; // Fresh install — no legacy Keday data to migrate
    }

    // One-time lossless migration from legacy %APPDATA%\Keday -> %APPDATA%\SoraMate
    CopyFileW(oldSettings.c_str(), newSettings.c_str(), TRUE);
    std::wstring oldBonds = oldDir + L"\\bonds.ini";
    std::wstring newBonds = newDir + L"\\bonds.ini";
    if (GetFileAttributesW(oldBonds.c_str()) != INVALID_FILE_ATTRIBUTES) {
        CopyFileW(oldBonds.c_str(), newBonds.c_str(), TRUE);
    }
    // Preserve existing user's setup without forcing first-run onboarding wizard
    WritePrivateProfileStringW(L"Settings", L"firstRunDone", L"1", newSettings.c_str());
}

std::wstring GetAppDataDir() {
    // Resolved once per process: this is hit on every settings/bond read/write,
    // and the path cannot change during a session.
    static const std::wstring s_appDataDir = []() -> std::wstring {
        wchar_t path[MAX_PATH] = {};
        if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_APPDATA, NULL, 0, path))) {
            PathAppendW(path, L"SoraMate");
            CreateDirectoryW(path, NULL);
            std::wstring dir(path);
            MigrateLegacyKedayDataIfNeeded(dir);
            return dir;
        }
        return GetExeDir();
    }();
    return s_appDataDir;
}

std::wstring GetSettingsPath() {
    return GetAppDataDir() + L"\\settings.ini";
}

void LoadSettings(Settings& settings) {
    std::wstring path = GetSettingsPath();
    bool fileExists = (GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES);

    settings.version = GetPrivateProfileIntW(L"Settings", L"version", 0, path.c_str());
    settings.speed = GetPrivateProfileIntW(L"Settings", L"speed", 10, path.c_str());
    settings.size = GetPrivateProfileIntW(L"Settings", L"size", 100, path.c_str());
    settings.alwaysOnTop = GetPrivateProfileIntW(L"Settings", L"alwaysOnTop", 1, path.c_str()) != 0;
    settings.minimizeToTray = GetPrivateProfileIntW(L"Settings", L"minimizeToTray", 1, path.c_str()) != 0;
    settings.autoLaunch = GetPrivateProfileIntW(L"Settings", L"autoLaunch", 1, path.c_str()) != 0;
    settings.hideOnFullscreen = GetPrivateProfileIntW(L"Settings", L"hideOnFullscreen", 1, path.c_str()) != 0;

    wchar_t buf[256] = {};
    GetPrivateProfileStringW(L"Settings", L"character", L"maid_neko", buf, 256, path.c_str());
    settings.character = buf;

    bool validChar = (settings.character.rfind(L"shimeji:", 0) == 0) ||
                     (settings.character.rfind(L"vrm:", 0) == 0) ||
                     (FindCharacterInfo(settings.character) != nullptr);
    if (!validChar) settings.character = L"maid_neko";

    GetPrivateProfileStringW(L"Settings", L"catName", L"SoraMate", buf, 256, path.c_str());
    settings.catName = buf;
    if (settings.catName.empty() || settings.catName == L"Keday") settings.catName = L"SoraMate";

    settings.showShadow = GetPrivateProfileIntW(L"Settings", L"showShadow", 0, path.c_str()) != 0;
    settings.opacity = GetPrivateProfileIntW(L"Settings", L"opacity", 100, path.c_str());
    settings.followMouse = GetPrivateProfileIntW(L"Settings", L"followMouse", 1, path.c_str()) != 0;
    settings.isDarkMode = GetPrivateProfileIntW(L"Settings", L"isDarkMode", 1, path.c_str()) != 0;

    settings.volume = GetPrivateProfileIntW(L"Settings", L"volume", 50, path.c_str());
    settings.clickThrough = GetPrivateProfileIntW(L"Settings", L"clickThrough", 0, path.c_str()) != 0;
    settings.accessory = GetPrivateProfileIntW(L"Settings", L"accessory", 0, path.c_str());
    settings.musicMode = GetPrivateProfileIntW(L"Settings", L"musicMode", 0, path.c_str()) != 0;
    settings.coins = GetPrivateProfileIntW(L"Settings", L"coins", 250, path.c_str());
    settings.unlockedItemsMask = GetPrivateProfileIntW(L"Settings", L"unlockedItemsMask", 0, path.c_str());
    settings.activeAura = GetPrivateProfileIntW(L"Settings", L"activeAura", 0, path.c_str());
    settings.activeGear = GetPrivateProfileIntW(L"Settings", L"activeGear", 0, path.c_str());
    settings.royalBedEnabled = GetPrivateProfileIntW(L"Settings", L"royalBedEnabled", 1, path.c_str()) != 0;
    settings.lastQuestDay = GetPrivateProfileIntW(L"Settings", L"lastQuestDay", 0, path.c_str());

    GetPrivateProfileStringW(L"Settings", L"language", L"tr", buf, 64, path.c_str());
    settings.language = buf;
    if (settings.language.empty()) settings.language = L"tr";
    settings.weatherMode = GetPrivateProfileIntW(L"Settings", L"weatherMode", 0, path.c_str());
    settings.timeLighting = GetPrivateProfileIntW(L"Settings", L"timeLighting", 1, path.c_str()) != 0;
    settings.customAccMask = GetPrivateProfileIntW(L"Settings", L"customAccMask", 0, path.c_str());
    settings.outfitHue = (int)GetPrivateProfileIntW(L"Settings", L"outfitHue", (DWORD)-1, path.c_str());
    if (settings.outfitHue != -1 && (settings.outfitHue < 0 || settings.outfitHue > 360)) settings.outfitHue = -1;
    GetPrivateProfileStringW(L"Settings", L"customTintHex", L"", buf, 32, path.c_str());
    settings.customTintHex = buf;
    settings.cameraPreset = GetPrivateProfileIntW(L"Settings", L"cameraPreset", 0, path.c_str());
    settings.pomodoroWorkMin = GetPrivateProfileIntW(L"Settings", L"pomodoroWorkMin", 25, path.c_str());
    settings.pomodoroBreakMin = GetPrivateProfileIntW(L"Settings", L"pomodoroBreakMin", 5, path.c_str());
    settings.pomodoroSessions = GetPrivateProfileIntW(L"Settings", L"pomodoroSessions", 0, path.c_str());

    // First-run wizard only shows on genuine brand-new installs (no prior settings.ini)
    int defFirstRun = (fileExists && settings.version >= 3) ? 1 : 0;
    settings.firstRunDone = GetPrivateProfileIntW(L"Settings", L"firstRunDone", defFirstRun, path.c_str()) != 0;
    settings.settingsWinW = GetPrivateProfileIntW(L"Settings", L"settingsWinW", 1080, path.c_str());
    settings.settingsWinH = GetPrivateProfileIntW(L"Settings", L"settingsWinH", 720, path.c_str());
    settings.lastPosX = (int)GetPrivateProfileIntW(L"Settings", L"lastPosX", -99999, path.c_str());
    settings.lastPosY = (int)GetPrivateProfileIntW(L"Settings", L"lastPosY", -99999, path.c_str());
    settings.batterySaver = GetPrivateProfileIntW(L"Settings", L"batterySaver", 1, path.c_str()) != 0;
    settings.autoNightSleep = GetPrivateProfileIntW(L"Settings", L"autoNightSleep", 0, path.c_str()) != 0;
    settings.globalHotkeys = GetPrivateProfileIntW(L"Settings", L"globalHotkeys", 1, path.c_str()) != 0;
    settings.ecchiMode = GetPrivateProfileIntW(L"Settings", L"ecchiMode", 0, path.c_str()) != 0;
    settings.animeOutline = GetPrivateProfileIntW(L"Settings", L"animeOutline", 0, path.c_str()) != 0;

    // ── Adult-content control layer (default OFF, fail-closed) ──
    settings.nsfw.enabled = GetPrivateProfileIntW(L"Nsfw", L"enabled", 0, path.c_str()) != 0;
    settings.nsfw.ageConfirmed = GetPrivateProfileIntW(L"Nsfw", L"ageConfirmed", 0, path.c_str()) != 0;
    settings.nsfw.hideOnFocusLoss = GetPrivateProfileIntW(L"Nsfw", L"hideOnFocusLoss", 1, path.c_str()) != 0;
    settings.nsfw.hideOnSessionLock = GetPrivateProfileIntW(L"Nsfw", L"hideOnSessionLock", 1, path.c_str()) != 0;
    settings.nsfw.allowPhotoCapture = GetPrivateProfileIntW(L"Nsfw", L"allowPhotoCapture", 0, path.c_str()) != 0;
    settings.nsfw.intensity = (int)GetPrivateProfileIntW(L"Nsfw", L"intensity", 0, path.c_str());
    settings.nsfw.filterTagsMask = (int)GetPrivateProfileIntW(L"Nsfw", L"filterTagsMask", 0, path.c_str());
    if (!settings.nsfw.ageConfirmed) settings.nsfw.enabled = false; // fail closed

    if (settings.version < 4) {
        if (settings.coins <= 0) settings.coins = 250;
        settings.version = 4;
        SaveSettings(settings);
    }
    if (settings.version < 5) {
        settings.version = 5;
        SaveSettings(settings);
    }

    // Validate and clamp settings values
    if (settings.speed < 1) settings.speed = 1;
    if (settings.speed > 30) settings.speed = 30;
    if (settings.size < 50) settings.size = 50;
    if (settings.size > 300) settings.size = 300;
    if (settings.opacity < 10) settings.opacity = 10;
    if (settings.opacity > 100) settings.opacity = 100;
    if (settings.volume < 0) settings.volume = 0;
    if (settings.volume > 100) settings.volume = 100;
    if (settings.accessory < 0) settings.accessory = 0;
    if (settings.accessory > 5) settings.accessory = 5;
    if (settings.coins < 0) settings.coins = 0;
    if (settings.activeAura < 0 || settings.activeAura > 5) settings.activeAura = 0;
    if (settings.activeGear < 0 || settings.activeGear > 2) settings.activeGear = 0;
    if (settings.weatherMode < 0 || settings.weatherMode > 7) settings.weatherMode = 0;
    if (settings.customAccMask < 0) settings.customAccMask = 0;
    if (settings.cameraPreset < 0 || settings.cameraPreset > 3) settings.cameraPreset = 0;
    if (settings.pomodoroWorkMin < 1 || settings.pomodoroWorkMin > 120) settings.pomodoroWorkMin = 25;
    if (settings.pomodoroBreakMin < 1 || settings.pomodoroBreakMin > 60) settings.pomodoroBreakMin = 5;
    if (settings.pomodoroSessions < 0) settings.pomodoroSessions = 0;
    if (settings.settingsWinW < 760) settings.settingsWinW = 760;
    if (settings.settingsWinW > 2400) settings.settingsWinW = 2400;
    if (settings.settingsWinH < 520) settings.settingsWinH = 520;
    if (settings.settingsWinH > 1600) settings.settingsWinH = 1600;
    if (settings.nsfw.intensity < 0 || settings.nsfw.intensity > 2) settings.nsfw.intensity = 0;
    if (settings.nsfw.filterTagsMask < 0) settings.nsfw.filterTagsMask = 0;
}

void SaveSettings(const Settings& settings) {
    std::wstring path = GetSettingsPath();
    WritePrivateProfileStringW(L"Settings", L"version", std::to_wstring(settings.version).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"speed", std::to_wstring(settings.speed).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"size", std::to_wstring(settings.size).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"alwaysOnTop", std::to_wstring(settings.alwaysOnTop ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"minimizeToTray", std::to_wstring(settings.minimizeToTray ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"autoLaunch", std::to_wstring(settings.autoLaunch ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"hideOnFullscreen", std::to_wstring(settings.hideOnFullscreen ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"character", settings.character.c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"catName", settings.catName.c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"showShadow", std::to_wstring(settings.showShadow ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"opacity", std::to_wstring(settings.opacity).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"followMouse", std::to_wstring(settings.followMouse ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"isDarkMode", std::to_wstring(settings.isDarkMode ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"volume", std::to_wstring(settings.volume).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"clickThrough", std::to_wstring(settings.clickThrough ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"accessory", std::to_wstring(settings.accessory).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"musicMode", std::to_wstring(settings.musicMode ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"coins", std::to_wstring(settings.coins).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"unlockedItemsMask", std::to_wstring(settings.unlockedItemsMask).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"activeAura", std::to_wstring(settings.activeAura).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"activeGear", std::to_wstring(settings.activeGear).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"royalBedEnabled", std::to_wstring(settings.royalBedEnabled ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"lastQuestDay", std::to_wstring(settings.lastQuestDay).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"language", settings.language.c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"weatherMode", std::to_wstring(settings.weatherMode).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"timeLighting", std::to_wstring(settings.timeLighting ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"customAccMask", std::to_wstring(settings.customAccMask).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"outfitHue", std::to_wstring(settings.outfitHue).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"customTintHex", settings.customTintHex.c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"cameraPreset", std::to_wstring(settings.cameraPreset).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"pomodoroWorkMin", std::to_wstring(settings.pomodoroWorkMin).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"pomodoroBreakMin", std::to_wstring(settings.pomodoroBreakMin).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"pomodoroSessions", std::to_wstring(settings.pomodoroSessions).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"firstRunDone", std::to_wstring(settings.firstRunDone ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"settingsWinW", std::to_wstring(settings.settingsWinW).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"settingsWinH", std::to_wstring(settings.settingsWinH).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"lastPosX", std::to_wstring(settings.lastPosX).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"lastPosY", std::to_wstring(settings.lastPosY).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"batterySaver", std::to_wstring(settings.batterySaver ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"autoNightSleep", std::to_wstring(settings.autoNightSleep ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"globalHotkeys", std::to_wstring(settings.globalHotkeys ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"ecchiMode", std::to_wstring(settings.ecchiMode ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Settings", L"animeOutline", std::to_wstring(settings.animeOutline ? 1 : 0).c_str(), path.c_str());
    // ── Adult-content control layer ──
    WritePrivateProfileStringW(L"Nsfw", L"enabled", std::to_wstring(settings.nsfw.enabled ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"ageConfirmed", std::to_wstring(settings.nsfw.ageConfirmed ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"hideOnFocusLoss", std::to_wstring(settings.nsfw.hideOnFocusLoss ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"hideOnSessionLock", std::to_wstring(settings.nsfw.hideOnSessionLock ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"allowPhotoCapture", std::to_wstring(settings.nsfw.allowPhotoCapture ? 1 : 0).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"intensity", std::to_wstring(settings.nsfw.intensity).c_str(), path.c_str());
    WritePrivateProfileStringW(L"Nsfw", L"filterTagsMask", std::to_wstring(settings.nsfw.filterTagsMask).c_str(), path.c_str());
}

void SetAutoStart(bool enable) {
    HKEY hKey;
    LONG lResult = RegOpenKeyExW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Run", 0, KEY_WRITE, &hKey);
    if (lResult == ERROR_SUCCESS) {
        // Always clean up legacy Keday Run key if present
        RegDeleteValueW(hKey, L"Keday");
        if (enable) {
            wchar_t exePath[MAX_PATH] = {};
            GetModuleFileNameW(NULL, exePath, MAX_PATH);
            std::wstring val = L"\"" + std::wstring(exePath) + L"\"";
            RegSetValueExW(hKey, L"SoraMate", 0, REG_SZ, (const BYTE*)val.c_str(), (DWORD)((val.length() + 1) * sizeof(wchar_t)));
        } else {
            RegDeleteValueW(hKey, L"SoraMate");
        }
        RegCloseKey(hKey);
    }
}
