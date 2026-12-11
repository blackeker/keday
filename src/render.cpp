// render.cpp – Real-Time 3D WebView2 Stage Sync & Window Positioning for SoraMate
#include "render.h"
#include "neko.h"
#include "features.h"
#include "stage_host.h"
#include "video_tracker.h"
#include <dwmapi.h>
#include <shellapi.h>
#include <ctime>
#include <cmath>
#include <cstring>
#include <algorithm>

#ifndef DWMWA_EXTENDED_FRAME_BOUNDS
#define DWMWA_EXTENDED_FRAME_BOUNDS 9
#endif
#ifndef DWMWA_CLOAKED
#define DWMWA_CLOAKED 14
#endif

// Persistent cached 32-bit DIB buffer (retained for legacy HitTestCachedAlpha API)
static HDC      s_hMemDC     = NULL;
static HBITMAP  s_hDib       = NULL;
static HBITMAP  s_hOldBmp    = NULL;
static UINT32*  s_pDibPixels = nullptr;
static int      s_dibW       = 0;
static int      s_dibH       = 0;

void FreeRenderCache() {
    if (s_hMemDC) {
        if (s_hOldBmp) SelectObject(s_hMemDC, s_hOldBmp);
        DeleteDC(s_hMemDC);
    }
    if (s_hDib) {
        DeleteObject(s_hDib);
    }
    s_hMemDC     = NULL;
    s_hDib       = NULL;
    s_hOldBmp    = NULL;
    s_pDibPixels = nullptr;
    s_dibW       = 0;
    s_dibH       = 0;
}

bool HitTestCachedAlpha(int clientX, int clientY) {
    if (!s_pDibPixels || clientX < 0 || clientY < 0 || clientX >= s_dibW || clientY >= s_dibH)
        return false;
    UINT32 px = s_pDibPixels[clientY * s_dibW + clientX];
    BYTE alpha = (BYTE)((px >> 24) & 0xFF);
    return alpha > 24;
}

void GetNekoMonitorBounds(int x, int y, RECT& rect) {
    POINT pt = { x, y };
    HMONITOR hMon = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi = {};
    mi.cbSize = sizeof(MONITORINFO);
    if (GetMonitorInfoW(hMon, &mi)) {
        rect = mi.rcWork;
    } else {
        rect.left   = 0;
        rect.top    = 0;
        rect.right  = GetSystemMetrics(SM_CXSCREEN);
        rect.bottom = GetSystemMetrics(SM_CYSCREEN);
    }
}

static bool IsWindowInFrontOf(HWND hUpper, HWND hLower) {
    for (HWND cur = GetWindow(hUpper, GW_HWNDNEXT); cur != NULL; cur = GetWindow(cur, GW_HWNDNEXT)) {
        if (cur == hLower) return true;
    }
    return false;
}

bool IsFullscreenWindowActive() {
    return GetVideoTrackSnapshot().isFullscreen;
}

void SpawnHearts(double /*startX*/, double /*startY*/, int count, wchar_t symbol) {
    StagePostBurst(std::wstring(1, symbol), count);
}

static std::wstring FormatOpacityLocaleSafe(int opacityPct) {
    int op = std::clamp(opacityPct, 10, 100);
    if (op >= 100) return L"1.00";
    return (op < 10 ? L"0.0" : L"0.") + std::to_wstring(op);
}

static const wchar_t* StateToWireName(NekoState st) {
    switch (st) {
    case STATE_IDLE:           return L"idle";
    case STATE_ALERT:          return L"alert";
    case STATE_SCRATCH_SELF:   return L"scratch";
    case STATE_SCRATCH_WALL_N: return L"n";
    case STATE_SCRATCH_WALL_S: return L"s";
    case STATE_SCRATCH_WALL_E: return L"climb_e";
    case STATE_SCRATCH_WALL_W: return L"climb_w";
    case STATE_CLIMB_MANTLE_E: return L"mantle_e";
    case STATE_CLIMB_MANTLE_W: return L"mantle_w";
    case STATE_TIRED:          return L"tired";
    case STATE_SLEEPING:       return L"sleep";
    case STATE_N:              return L"n";
    case STATE_NE:             return L"ne";
    case STATE_E:              return L"e";
    case STATE_SE:             return L"se";
    case STATE_S:              return L"s";
    case STATE_SW:             return L"sw";
    case STATE_W:              return L"w";
    case STATE_NW:             return L"nw";
    case STATE_EXPECT_FOOD:    return L"expect_food";
    case STATE_EATING:         return L"eating";
    case STATE_CODING:         return L"coding";
    case STATE_BOX:            return L"box";
    case STATE_DANCING:        return L"dancing";
    case STATE_AFFECTION:      return L"affection";
    default:                   return L"idle";
    }
}

void UpdateNekoWindow(bool forceRedraw) {
    if (!g_hMainWnd) return;
    // Panic hide is a latch: nothing may re-show the window until the user asks.
    if (g_nsfwHidden) {
        if (IsWindowVisible(g_hMainWnd)) ShowWindow(g_hMainWnd, SW_HIDE);
        return;
    }
    if (!g_bVisible) return;

    VideoTrackSnapshot vs = GetVideoTrackSnapshot();

    // 1. Hide completely during true fullscreen video / game
    if (g_settings.hideOnFullscreen && vs.isFullscreen && !g_isDragging) {
        if (IsWindowVisible(g_hMainWnd)) ShowWindow(g_hMainWnd, SW_HIDE);
        return;
    } else if (!IsWindowVisible(g_hMainWnd)) {
        ShowWindow(g_hMainWnd, SW_SHOWNOACTIVATE);
    }

    // 2. Smart Video Z-Order:
    //    - When the <video> <div> has perimeter room (YouTube, Twitch, Kick, PiP, half-screen VLC):
    //      STAY ON TOP (HWND_TOPMOST) while neko.cpp walks/sits/climbs strictly AROUND the <video> <div>!
    //    - Only if a video fills 95%+ of the screen with ZERO perimeter room, tuck behind it!
    if (!g_isDragging && !g_isFighting) {
        bool isCurrentlyTopmost = (GetWindowLongPtrW(g_hMainWnd, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0;
        if (vs.hasVideo && !vs.hasPerimeter && vs.videoHwnd && IsWindow(vs.videoHwnd)) {
            if (isCurrentlyTopmost || IsWindowInFrontOf(g_hMainWnd, vs.videoHwnd)) {
                SetWindowPos(g_hMainWnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                SetWindowPos(g_hMainWnd, vs.videoHwnd, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
        } else if (g_settings.alwaysOnTop && !isCurrentlyTopmost) {
            SetWindowPos(g_hMainWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    }

    int baseSize  = BASE_CAT_SIZE * g_settings.size / 100;
    int catSize   = g_isFighting ? std::clamp((int)(baseSize * 1.52), 270, 380) : baseSize;
    int extraSide = g_isFighting ? std::max(230, catSize) : 128;
    int extraTop  = g_isFighting ? 165 : 184;
    int winWidth  = catSize + extraSide * 2;
    int winHeight = catSize + extraTop + 34;
    RECT wa;
    GetNekoMonitorBounds((int)(g_nekoX + baseSize * 0.5), (int)(g_nekoY + baseSize * 0.5), wa);
    int rawX      = (int)std::lround(g_nekoX) - extraSide - (catSize - baseSize) / 2;
    int rawY      = (int)std::lround(g_nekoY) - extraTop - (catSize - baseSize) / 2;
    int dstX      = g_isFighting ? std::clamp(rawX, (int)wa.left - 40, std::max((int)wa.left - 40, (int)wa.right - winWidth + 40)) : rawX;
    int dstY      = g_isFighting ? std::clamp(rawY, (int)wa.top - 30, std::max((int)wa.top - 30, (int)wa.bottom - winHeight + 30)) : rawY;

    RECT curWndRect = { dstX, dstY, dstX + winWidth, dstY + winHeight };
    UpdateVideoTrackerOverlay(g_hMainWnd, baseSize, curWndRect);

    static int s_prevDstX = -99999, s_prevDstY = -99999, s_prevWinW = 0, s_prevWinH = 0;
    bool posChanged  = (dstX != s_prevDstX || dstY != s_prevDstY);
    bool sizeChanged = (winWidth != s_prevWinW || winHeight != s_prevWinH);
    if (posChanged || sizeChanged) {
        UINT flags = SWP_NOZORDER | SWP_NOACTIVATE;
        if (!sizeChanged) flags |= SWP_NOSIZE;
        if (!posChanged)  flags |= SWP_NOMOVE;
        SetWindowPos(g_hMainWnd, NULL, dstX, dstY, winWidth, winHeight, flags);
        if (sizeChanged) {
            StageResize(winWidth, winHeight);
        }
        s_prevDstX = dstX; s_prevDstY = dstY;
        s_prevWinW = winWidth; s_prevWinH = winHeight;
    }

    POINT cur;
    GetCursorPos(&cur);
    int relCurX = cur.x - dstX;
    int relCurY = cur.y - dstY;

    static NekoState s_prevPostState = STATE_IDLE;
    static std::wstring s_lastSentJson;
    static LARGE_INTEGER s_qpcFreq = {}, s_lastPostQpc = {};
    if (s_qpcFreq.QuadPart == 0) QueryPerformanceFrequency(&s_qpcFreq);
    LARGE_INTEGER nowQpc = {};
    QueryPerformanceCounter(&nowQpc);
    double msSincePost = (s_lastPostQpc.QuadPart > 0)
        ? ((double)(nowQpc.QuadPart - s_lastPostQpc.QuadPart) * 1000.0 / (double)s_qpcFreq.QuadPart)
        : 999.0;

    if (forceRedraw || g_currentState != s_prevPostState || msSincePost >= 16.0) {
        s_prevPostState = g_currentState;
        s_lastPostQpc   = nowQpc;

        static bool s_isFastRun = false;
        double curSpeed = std::hypot(g_smoothVelX, g_smoothVelY);
        if (!s_isFastRun && curSpeed >= 210.0) s_isFastRun = true;
        else if (s_isFastRun && curSpeed <= 165.0) s_isFastRun = false;
        bool isFastRun = s_isFastRun;
        const std::wstring& activeChar = (g_isFighting && !g_fightHeroOverride.empty())
            ? g_fightHeroOverride
            : g_settings.character;

        const std::wstring& curBubble = GetCurrentBubbleText();
        int climbMilli = (int)std::lround(g_climbPhase * 1000.0);

        std::wstring json;
        json.reserve(512);
        json += L"{\"type\":\"state\"";
        json += L",\"character\":\"" + JsonEscapeW(activeChar) + L"\"";
        json += L",\"nekoState\":\"" + std::wstring(StateToWireName(g_currentState)) + L"\"";
        json += L",\"isDragging\":" + std::wstring(g_isDragging ? L"true" : L"false");
        json += L",\"isFalling\":"  + std::wstring(g_isFalling ? L"true" : L"false");
        json += L",\"isFastRun\":"  + std::wstring(isFastRun ? L"true" : L"false");
        json += L",\"vx\":"         + std::to_wstring((int)std::lround(g_smoothVelX));
        json += L",\"vy\":"         + std::to_wstring((int)std::lround(g_smoothVelY));
        json += L",\"climbM\":"     + std::to_wstring(climbMilli);
        json += L",\"cursorX\":"    + std::to_wstring(relCurX);
        json += L",\"cursorY\":"    + std::to_wstring(relCurY);
        // Physical window size: lets the stage convert DPI-aware cursor pixels
        // into CSS pixels (winW / window.innerWidth == scale factor).
        json += L",\"winW\":"       + std::to_wstring(winWidth);
        json += L",\"winH\":"       + std::to_wstring(winHeight);
        json += L",\"showShadow\":" + std::wstring(g_settings.showShadow ? L"true" : L"false");
        json += L",\"opacity\":"    + FormatOpacityLocaleSafe(g_settings.opacity);
        json += L",\"volume\":"     + std::to_wstring(std::clamp(g_settings.volume, 0, 100));
        json += L",\"colorTheme\":" + std::to_wstring(g_colorTheme);
        json += L",\"isDarkMode\":" + std::wstring(g_settings.isDarkMode ? L"true" : L"false");
        json += L",\"bubbleText\":\"" + JsonEscapeW(curBubble) + L"\"";
        json += L",\"isFighting\":"   + std::wstring(g_isFighting ? L"true" : L"false");
        json += L",\"fightOpponent\":\"" + JsonEscapeW(g_fightOpponent) + L"\"";
        json += L",\"forcedKoIdx\":"  + std::to_wstring(g_forcedKoIdx);
        json += L",\"instantKo\":"    + std::wstring(g_instantKoTest ? L"true" : L"false");
        json += L",\"foodIdx\":"      + std::to_wstring(g_currentFoodIdx);
        json += L",\"eatAnimIdx\":"   + std::to_wstring(g_currentEatAnimIdx);
        json += L",\"affectionIdx\":" + std::to_wstring(g_currentAffectionIdx);
        json += L",\"sleepIdx\":"     + std::to_wstring(g_currentSleepIdx);
        json += L",\"isBedWaking\":"  + std::wstring(g_isBedWaking ? L"true" : L"false");
        json += L",\"happiness\":"    + std::to_wstring(std::clamp(g_happinessLevel, 0, 100));
        json += L",\"activeAura\":"   + std::to_wstring(g_settings.activeAura);
        json += L",\"activeGear\":"   + std::to_wstring(g_settings.activeGear);
        json += L",\"royalBedEnabled\":" + std::wstring(g_settings.royalBedEnabled ? L"true" : L"false");
        json += L",\"unlockedMask\":" + std::to_wstring(g_settings.unlockedItemsMask);
        json += L",\"language\":\"" + JsonEscapeW(g_settings.language) + L"\"";
        json += L",\"activeToy\":" + std::to_wstring(g_activeToyType);
        json += L",\"pomodoroMode\":" + std::to_wstring(g_pomodoroMode);
        json += L",\"pomodoroPaused\":" + std::wstring(g_pomodoroPaused ? L"true" : L"false");
        json += L",\"pomodoroRemainSec\":" + std::to_wstring(g_pomodoroRemainSec);
        json += L",\"weatherMode\":" + std::to_wstring(g_settings.weatherMode);
        json += L",\"timeLighting\":" + std::wstring(g_settings.timeLighting ? L"true" : L"false");
        json += L",\"customAccMask\":" + std::to_wstring(g_settings.customAccMask);
        json += L",\"outfitHue\":" + std::to_wstring(g_settings.outfitHue);
        json += L",\"customTintHex\":\"" + JsonEscapeW(g_settings.customTintHex) + L"\"";
        json += L",\"cameraPreset\":" + std::to_wstring(g_settings.cameraPreset);
        json += L",\"bondLevel\":" + std::to_wstring(GetCharacterBondLevel(g_settings.character));
        json += L",\"musicMode\":" + std::wstring(g_settings.musicMode ? L"true" : L"false");
        json += L",\"audioPeak\":" + std::to_wstring(std::clamp((int)std::lround(g_audioPeak * 100.0f), 0, 100));
        json += L",\"batterySaverActive\":" + std::wstring((g_settings.batterySaver && g_onBatteryPower) ? L"true" : L"false");
        json += L",\"ecchiMode\":" + std::wstring(g_settings.ecchiMode ? L"true" : L"false");
        json += L",\"animeOutline\":" + std::wstring(g_settings.animeOutline ? L"true" : L"false");
        json += L",\"nsfw\":{\"enabled\":" + std::wstring(g_settings.nsfw.enabled ? L"true" : L"false")
              + L",\"hidden\":" + std::wstring(g_nsfwHidden ? L"true" : L"false")
              + L",\"ageConfirmed\":" + std::wstring(g_settings.nsfw.ageConfirmed ? L"true" : L"false")
              + L",\"intensity\":" + std::to_wstring(g_settings.nsfw.intensity) + L"}";
        json += L"}";

        if (forceRedraw || json != s_lastSentJson) {
            s_lastSentJson = json;
            StagePostStateJson(json);
        }
    }

    // Tray tooltip – throttled check (2 Hz) & safe truncation
    static ULONGLONG s_lastTipCheck = 0;
    ULONGLONG nowTick = GetTickCount64();
    if (forceRedraw || nowTick - s_lastTipCheck >= 500) {
        s_lastTipCheck = nowTick;
        static std::wstring s_lastTip;
        std::wstring curTip = GetQuestsStatusString();
        if (curTip != s_lastTip) {
            s_lastTip = curTip;
            NOTIFYICONDATAW nid = {};
            nid.cbSize = sizeof(NOTIFYICONDATAW);
            nid.hWnd   = g_hMainWnd;
            nid.uID    = 1;
            nid.uFlags = NIF_TIP;
            wcsncpy_s(nid.szTip, _countof(nid.szTip), curTip.c_str(), _TRUNCATE);
            Shell_NotifyIconW(NIM_MODIFY, &nid);
        }
    }
}

void ApplyWindowSettings() {
    if (!g_hMainWnd) return;

    g_lastLoadedChar = g_settings.character;

    HWND insertAfter = g_settings.alwaysOnTop ? HWND_TOPMOST : HWND_NOTOPMOST;
    SetWindowPos(g_hMainWnd, insertAfter, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);

    SetTimer(g_hMainWnd, 1, 16, NULL);
    UpdateNekoWindow(true);
}
