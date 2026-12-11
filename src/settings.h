#ifndef SETTINGS_H
#define SETTINGS_H

#include <string>

// Adult-content control layer. Default OFF, fail-closed: disabled unless the
// user explicitly enabled it after confirming they are 18+.
struct NsfwSettings {
    bool enabled = false;          // master switch
    bool ageConfirmed = false;     // self-declared 18+ confirmation
    bool hideOnFocusLoss = true;    // hide when the companion loses focus
    bool hideOnSessionLock = true;  // hide on lock screen / session disconnect
    bool allowPhotoCapture = false;// NSFW photos are blocked by default
    int  intensity = 0;             // 0..2 scene intensity
    int  filterTagsMask = 0;        // content tag filter
};

struct Settings {
    int speed = 10;
    int size = 100;
    bool alwaysOnTop = true;
    bool minimizeToTray = true;
    bool autoLaunch = true;
    bool hideOnFullscreen = true;
    std::wstring character = L"maid_neko";
    std::wstring catName = L"SoraMate";
    bool showShadow = false;
    int opacity = 100;
    bool followMouse = true;
    bool isDarkMode = true;

    // Advanced features properties
    int version = 5;
    int volume = 50;
    bool clickThrough = false;
    int accessory = 0; // 0: None, 1: Glasses, 2: Santa Hat, 3: Bow Tie
    bool musicMode = false;
    int coins = 250;
    int unlockedItemsMask = 0;
    int activeAura = 0;
    int activeGear = 0;
    bool royalBedEnabled = true;
    int lastQuestDay = 0;

    // Multi-language, Weather, Atelier & Pomodoro
    std::wstring language = L"tr";
    int weatherMode = 0;         // 0=Auto(Location), 1=Off, 2=Sunny, 3=Rain, 4=Snow, 5=Sakura, 6=Storm, 7=Night
    bool timeLighting = true;    // Time-of-day dynamic 3D lighting
    int customAccMask = 0;       // Live Atelier accessory bitmask (bits 0..6)
    int outfitHue = -1;          // outfit cloth hue override (HSL 0..360, -1 = character default)
    std::wstring customTintHex = L"";
    int cameraPreset = 0;        // 0=Default, 1=Portrait, 2=Dynamic, 3=Wide
    int pomodoroWorkMin = 25;
    int pomodoroBreakMin = 5;
    int pomodoroSessions = 0;

    // v4.0 UX, Window Geometry, Hotkeys & Smart Power
    bool firstRunDone = false;
    int settingsWinW = 1080;
    int settingsWinH = 720;
    int lastPosX = -99999;
    int lastPosY = -99999;
    bool batterySaver = true;
    bool autoNightSleep = false;
    bool globalHotkeys = true;
    bool ecchiMode = false;
    bool animeOutline = false;   // original inverted-hull anime outline
    NsfwSettings nsfw;
};

std::wstring GetAppDataDir();
std::wstring GetSettingsPath();

void LoadSettings(Settings& settings);
void SaveSettings(const Settings& settings);
void SetAutoStart(bool enable);

#endif // SETTINGS_H
