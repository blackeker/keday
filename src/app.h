// app.h – Shared global application state for Keday (60 FPS Low-RAM Atlas Engine)
#ifndef APP_H
#define APP_H

#ifndef WINVER
#define WINVER 0x0601
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0601
#endif

#include <windows.h>
#include <gdiplus.h>
#include <string>
#include <vector>
#include <atomic>
#include "settings.h"

// ── Constants & Menu IDs ─────────────────────────────────────
#define BASE_CAT_SIZE         112
#define ATLAS_CELL            144
#define ATLAS_COLS            12
#define ATLAS_ROWS            9

#define WM_TRAY_ICON          (WM_USER + 1)
#define IDM_SETTINGS          2001
#define IDM_EXIT              2002
#define IDM_TOGGLE_VISIBLE    2003
#define IDM_PET               2004
#define IDM_FEED              2005
#define IDM_FIGHT             2006
#define IDM_SLEEP_BED         2007
#define IDM_OPEN_MARKET       2008
#define IDM_OPEN_QUESTS       2009
#define IDM_WAKE_BED          2010
#define IDM_OPEN_FOCUS        2011
#define IDM_OPEN_ATELIER      2012
#define IDM_OPEN_EDITOR       2013
#define IDM_POMO_TOGGLE       2014
#define IDM_POMO_RESET        2015
#define IDM_LANG_TR           2016
#define IDM_LANG_EN           2017
#define IDM_WEATHER_BASE      2020
#define IDM_WEATHER_COUNT     8
#define IDM_FOOD_BASE         2100
#define IDM_FOOD_COUNT        24
#define IDM_AFFECTION_BASE    2200
#define IDM_AFFECTION_COUNT   12
#define IDM_SLEEP_BASE        2250
#define IDM_SLEEP_COUNT       8
#define WM_FEED_CUSTOM        (WM_USER + 20)
#define WM_FIGHT_CUSTOM       (WM_USER + 21)
#define WM_LIFE_ACTION        (WM_USER + 22)
#define WM_RELOAD_DATA        (WM_USER + 23)
#define IDM_THEME_NORMAL      3001
#define IDM_THEME_SEPIA       3002
#define IDM_THEME_NEON        3003
#define IDM_THEME_HOLOGRAM    3004
#define IDM_TOY_YARN          3005
#define IDM_TOY_LASER         3006
#define IDM_TOY_MOUSE         3007
#define IDM_TOY_WATER         3008
#define IDM_RENAME            3009
#define IDM_TOY_CLEAR         3010

// ── Neko States ─────────────────────────────────────────────
enum NekoState {
    STATE_IDLE,
    STATE_ALERT,
    STATE_SCRATCH_SELF,
    STATE_SCRATCH_WALL_N,
    STATE_SCRATCH_WALL_S,
    STATE_SCRATCH_WALL_E,
    STATE_SCRATCH_WALL_W,
    STATE_CLIMB_MANTLE_E,
    STATE_CLIMB_MANTLE_W,
    STATE_TIRED,
    STATE_SLEEPING,
    STATE_N,
    STATE_NE,
    STATE_E,
    STATE_SE,
    STATE_S,
    STATE_SW,
    STATE_W,
    STATE_NW,
    STATE_EXPECT_FOOD,
    STATE_EATING,
    STATE_CODING,
    STATE_BOX,
    STATE_DANCING,
    STATE_AFFECTION
};

struct AtlasQuery {
    int  row;
    int  startCol;
    int  count;
    bool mirrorX;
};

struct HeartParticle {
    double x, y;
    double vx, vy;
    int life;
    wchar_t symbol = L'\x2665';
};

// ── Application globals (defined in app.cpp) ─────────────────
extern HINSTANCE    g_hInstance;
extern HWND         g_hMainWnd;
extern Settings     g_settings;
extern bool         g_bVisible;

// Single-Atlas Sprite Cache (~7.9 MB raw for active character ONLY!)
extern Gdiplus::Bitmap* g_pAtlasBmp;
extern int          g_atlasCellW;
extern int          g_atlasCellH;
extern std::wstring g_lastLoadedChar;

// Neko position & state
extern double       g_nekoX;
extern double       g_nekoY;
extern NekoState    g_currentState;
extern int          g_currentFrameIndex;
extern int          g_idleTicks;

// 60 FPS Physics & Smooth Motion
extern bool         g_isDragging;
extern POINT        g_dragStartMousePos;
extern POINT        g_dragStartWndPos;
extern POINT        g_lastMousePos;
extern bool         g_isFalling;
extern double       g_velocityX;
extern double       g_velocityY;
extern double       g_animTimeSec;
extern double       g_walkPhase;
extern double       g_climbPhase;
extern double       g_smoothVelX;
extern double       g_smoothVelY;
extern double       g_bounceEnergy;

// Particles, Feeding, Wandering, Happiness
extern std::vector<HeartParticle> g_particles;
extern bool         g_isFeeding;
extern double       g_fishX;
extern double       g_fishY;
extern int          g_feedTicks;
extern bool         g_isWanderActive;
extern double       g_wanderTargetX;
extern double       g_wanderTargetY;
extern int          g_happinessLevel;
extern std::atomic<bool> g_soundPlaying;
extern bool         g_isFighting;
extern int          g_fightTicks;
extern std::wstring g_fightOpponent;
extern std::wstring g_fightHeroOverride;
extern bool         g_debugMode;
extern int          g_currentFoodIdx;
extern int          g_currentEatAnimIdx;
extern int          g_forcedKoIdx;
extern bool         g_instantKoTest;
extern int          g_currentAffectionIdx;
extern int          g_currentSleepIdx;
extern int          g_affectionTicks;
extern int          g_sleepTicks;
extern bool         g_isBedWaking;
extern int          g_activeToyType;     // 0=none, 1=yarn, 2=laser, 3=mouse, 4=water
extern int          g_activeToyTicks;
extern int          g_pomodoroMode;      // 0=off, 1=work, 2=break
extern bool         g_pomodoroPaused;
extern int          g_pomodoroRemainSec;

void ReloadDataCatalogs();
void LoadLanguagePack(const std::wstring& langCode);
std::wstring Tr(const wchar_t* key, const wchar_t* fallback);
std::wstring TrFmt(const wchar_t* key, const wchar_t* fallback, const std::wstring& p1Key, const std::wstring& p1Val,
                   const std::wstring& p2Key = L"", const std::wstring& p2Val = L"",
                   const std::wstring& p3Key = L"", const std::wstring& p3Val = L"");

int GetFoodCount();
int GetFoodPrice(int foodIdx);
std::wstring GetFoodName(int foodIdx);

int GetMarketItemCount();
int GetMarketItemPrice(int itemIdx);
int GetMarketItemBit(int itemIdx);
std::wstring GetMarketItemSlot(int itemIdx);
int GetMarketItemVal(int itemIdx);

int GetAffectionCount();
std::wstring GetAffectionLabel(int idx);

int GetSleepCount();
std::wstring GetSleepLabel(int idx);

// ── Character Categories & Species ───────────────────────────
enum CharCategory {
    CAT_ALL = 0,
    CAT_POPULAR_ANIME,
    CAT_NEKO_GIRLS,
    CAT_SCHOOL_CASUAL,
    CAT_PETS_ANIMALS
};

enum CharSpecies {
    SPECIES_ANIME_HUMAN,
    SPECIES_NEKO_GIRL,
    SPECIES_CAT,
    SPECIES_FOX,
    SPECIES_OWL,
    SPECIES_CYBER
};

struct CharacterInfo {
    const wchar_t* id;
    const wchar_t* label;
    const wchar_t* subLabel;
    CharCategory    category;
    CharSpecies     species;
};

const CharacterInfo* GetAllCharacters(size_t* outCount);
const CharacterInfo* FindCharacterInfo(const std::wstring& id);
bool IsHumanoidCharacter(const std::wstring& id);
bool IsPureCatCharacter(const std::wstring& id);

// ── Shared helper functions ───────────────────────────────────
Gdiplus::Bitmap* LoadPngUnlocked(const std::wstring& path);
AtlasQuery   GetAtlasAnimation(NekoState state, bool isDragging, bool isFalling, bool isFastRun = false);
void         LoadCharacterSprite(const std::wstring& characterName);
void         FreeCharacterSprite();
std::wstring GetExeDir();
std::wstring JsonEscapeW(const std::wstring& s);
void         ApplyWindowSettings();

#endif // APP_H
