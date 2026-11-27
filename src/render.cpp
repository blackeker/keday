// render.cpp – Real-Time 3D WebView2 Stage Sync & Window Positioning for Keday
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

// Persistent cached 32-bit DIB buffer (avoids 60 GDI allocations/sec & enables O(1) pixel hit-testing!)
static HDC      s_hMemDC     = NULL;
static HBITMAP  s_hDib       = NULL;
static HBITMAP  s_hOldBmp    = NULL;
static UINT32*  s_pDibPixels = nullptr;
static int      s_dibW       = 0;
static int      s_dibH       = 0;

static void EnsureDibSize(int w, int h) {
    if (s_hMemDC && s_hDib && s_dibW == w && s_dibH == h) return;
    FreeRenderCache();

    HDC hScreen = GetDC(NULL);
    s_hMemDC = CreateCompatibleDC(hScreen);
    ReleaseDC(NULL, hScreen);

    BITMAPINFO bmi = {};
    bmi.bmiHeader.biSize        = sizeof(BITMAPINFOHEADER);
    bmi.bmiHeader.biWidth       = w;
    bmi.bmiHeader.biHeight      = -h; // top-down DIB
    bmi.bmiHeader.biPlanes      = 1;
    bmi.bmiHeader.biBitCount    = 32;
    bmi.bmiHeader.biCompression = BI_RGB;

    void* bits = nullptr;
    s_hDib = CreateDIBSection(NULL, &bmi, DIB_RGB_COLORS, &bits, NULL, 0);
    s_pDibPixels = static_cast<UINT32*>(bits);
    s_hOldBmp = (HBITMAP)SelectObject(s_hMemDC, s_hDib);
    s_dibW = w;
    s_dibH = h;
}

void FreeRenderCache() {
    if (s_hMemDC) {
        if (s_hOldBmp) SelectObject(s_hMemDC, s_hOldBmp);
        if (s_hDib) DeleteObject(s_hDib);
        DeleteDC(s_hMemDC);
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

void SpawnHearts(double startX, double startY, int count, wchar_t symbol) {
    StagePostBurst(std::wstring(1, symbol), count);
    for (int i = 0; i < count; ++i) {
        HeartParticle p;
        p.x      = startX + (rand() % 30 - 15);
        p.y      = startY + (rand() % 12 - 6);
        p.vx     = (rand() % 100 - 50) / 85.0;
        p.vy     = -(rand() % 100 + 60) / 55.0;
        p.life   = 14 + rand() % 8;
        p.symbol = symbol;
        g_particles.push_back(p);
    }
}

static void DrawAccessory(Graphics& g, int x, int y, int size, int type) {
    if (type <= 0) return;
    if (type == 1) {
        Pen pen(Color(255, 22, 24, 34), (REAL)std::max(1.5f, size / 48.0f));
        g.DrawRectangle(&pen, x + (int)(size*.38), y + (int)(size*.17), (int)(size*.10), (int)(size*.06));
        g.DrawRectangle(&pen, x + (int)(size*.52), y + (int)(size*.17), (int)(size*.10), (int)(size*.06));
        g.DrawLine(&pen, x + (int)(size*.48), y + (int)(size*.20), x + (int)(size*.52), y + (int)(size*.20));
    } else if (type == 2) {
        SolidBrush red(Color(255, 230, 40, 40)), white(Color(255, 248, 248, 252));
        Point pts[] = { Point(x+(int)(size*.38), y+(int)(size*.11)), Point(x+(int)(size*.62), y+(int)(size*.11)), Point(x+(int)(size*.52), y+(int)(size*.01)) };
        g.FillPolygon(&red, pts, 3);
        g.FillRectangle(&white, x+(int)(size*.35), y+(int)(size*.10), (int)(size*.30), (int)(size*.035));
        g.FillEllipse(&white, x+(int)(size*.50), y, (int)(size*.05), (int)(size*.05));
    } else if (type == 3) {
        SolidBrush red(Color(255, 220, 20, 60));
        Point l[] = { Point(x+(int)(size*.43), y+(int)(size*.29)), Point(x+(int)(size*.43), y+(int)(size*.35)), Point(x+(int)(size*.50), y+(int)(size*.32)) };
        Point r[] = { Point(x+(int)(size*.57), y+(int)(size*.29)), Point(x+(int)(size*.57), y+(int)(size*.35)), Point(x+(int)(size*.50), y+(int)(size*.32)) };
        g.FillPolygon(&red, l, 3);
        g.FillPolygon(&red, r, 3);
    } else if (type == 4) {
        SolidBrush gold(Color(255, 255, 205, 18)), gem(Color(255, 235, 35, 75));
        Point crown[] = {
            Point(x+(int)(size*.39), y+(int)(size*.09)), Point(x+(int)(size*.42), y+(int)(size*.02)),
            Point(x+(int)(size*.50), y+(int)(size*.07)), Point(x+(int)(size*.58), y+(int)(size*.02)),
            Point(x+(int)(size*.61), y+(int)(size*.09)), Point(x+(int)(size*.61), y+(int)(size*.13)),
            Point(x+(int)(size*.39), y+(int)(size*.13))
        };
        g.FillPolygon(&gold, crown, 7);
        g.FillEllipse(&gem, x+(int)(size*.48), y+(int)(size*.08), (int)(size*.04), (int)(size*.04));
    } else if (type == 5) {
        SolidBrush dark(Color(255, 38, 24, 58)), gold(Color(255, 250, 198, 52));
        Point tip[] = { Point(x+(int)(size*.38), y+(int)(size*.11)), Point(x+(int)(size*.62), y+(int)(size*.11)), Point(x+(int)(size*.50), y) };
        g.FillPolygon(&dark, tip, 3);
        g.FillRectangle(&gold, x+(int)(size*.39), y+(int)(size*.095), (int)(size*.22), (int)(size*.02));
        g.FillEllipse(&dark, x+(int)(size*.30), y+(int)(size*.10), (int)(size*.40), (int)(size*.04));
    }
}

static bool BuildThemeAttr(ImageAttributes& attr) {
    if (g_colorTheme == 1) {
        ColorMatrix m = {
            0.393f,0.349f,0.272f,0.0f,0.0f,
            0.769f,0.686f,0.534f,0.0f,0.0f,
            0.189f,0.168f,0.131f,0.0f,0.0f,
            0.0f,  0.0f,  0.0f,  1.0f,0.0f,
            0.0f,  0.0f,  0.0f,  0.0f,1.0f
        };
        attr.SetColorMatrix(&m, ColorMatrixFlagsDefault, ColorAdjustTypeBitmap);
        return true;
    }
    if (g_colorTheme == 2) {
        ColorMatrix m = {
            1.25f,0.0f,0.20f,0.0f,0.0f,
            0.0f,0.85f,0.10f,0.0f,0.0f,
            0.20f,0.0f,1.30f,0.0f,0.0f,
            0.0f,0.0f,0.0f,1.0f,0.0f,
            0.0f,0.0f,0.0f,0.0f,1.0f
        };
        attr.SetColorMatrix(&m, ColorMatrixFlagsDefault, ColorAdjustTypeBitmap);
        return true;
    }
    if (g_colorTheme == 3) {
        ColorMatrix m = {
            0.25f,0.0f,0.0f,0.0f,0.0f,
            0.0f,1.15f,0.0f,0.0f,0.0f,
            0.0f,0.2f,1.45f,0.0f,0.0f,
            0.0f,0.0f,0.0f,0.72f,0.0f,
            0.0f,0.0f,0.0f,0.0f,1.0f
        };
        attr.SetColorMatrix(&m, ColorMatrixFlagsDefault, ColorAdjustTypeBitmap);
        return true;
    }
    return false;
}

static std::wstring EscapeJsonW(const std::wstring& s) {
    std::wstring out;
    out.reserve(s.size() + 8);
    for (wchar_t c : s) {
        if (c == L'\\') out += L"\\\\";
        else if (c == L'\"') out += L"\\\"";
        else if (c == L'\n') out += L"\\n";
        else if (c == L'\r') continue;
        else out += c;
    }
    return out;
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
    if (!g_hMainWnd || !g_bVisible) return;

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
    int catSize   = g_isFighting ? std::clamp((int)(baseSize * 1.65), 300, 420) : baseSize;
    int extraSide = g_isFighting ? std::max(260, catSize) : ((g_currentState == STATE_SLEEPING) ? 148 : 105);
    int extraTop  = g_isFighting ? 155 : 148;
    int winWidth  = catSize + extraSide * 2;
    int winHeight = catSize + extraTop + 30;
    RECT wa; SystemParametersInfoW(SPI_GETWORKAREA, 0, &wa, 0);
    int rawX      = (int)std::lround(g_nekoX) - extraSide - (catSize - baseSize) / 2;
    int rawY      = (int)std::lround(g_nekoY) - extraTop - (catSize - baseSize) / 2;
    int dstX      = g_isFighting ? std::clamp(rawX, (int)wa.left, std::max((int)wa.left, (int)wa.right - winWidth)) : rawX;
    int dstY      = g_isFighting ? std::clamp(rawY, (int)wa.top, std::max((int)wa.top, (int)wa.bottom - winHeight)) : rawY;

    static int s_prevDstX = -99999, s_prevDstY = -99999, s_prevWinW = 0, s_prevWinH = 0;
    if (forceRedraw || dstX != s_prevDstX || dstY != s_prevDstY || winWidth != s_prevWinW || winHeight != s_prevWinH) {
        UINT flags = SWP_NOZORDER | SWP_NOACTIVATE;
        if (winWidth == s_prevWinW && winHeight == s_prevWinH) flags |= SWP_NOSIZE;
        if (dstX == s_prevDstX && dstY == s_prevDstY) flags |= SWP_NOMOVE;
        SetWindowPos(g_hMainWnd, NULL, dstX, dstY, winWidth, winHeight, flags);
        if (winWidth != s_prevWinW || winHeight != s_prevWinH) {
            StageResize(winWidth, winHeight);
        }
        s_prevDstX = dstX; s_prevDstY = dstY;
        s_prevWinW = winWidth; s_prevWinH = winHeight;
    }

    POINT cur;
    GetCursorPos(&cur);
    int relCurX = cur.x - dstX;
    int relCurY = cur.y - dstY;

    bool isFastRun = (std::hypot(g_smoothVelX, g_smoothVelY) >= 195.0);
    std::wstring prop = L"";
    if (g_isFeeding) {
        prop = IsHumanoidCharacter(g_settings.character) ? L"\U0001F370" : L"\U0001F41F";
    }

    const std::wstring& curBubble = GetCurrentBubbleText();
    double opacityF = g_settings.opacity / 100.0;

    std::wstring json = L"{\"type\":\"state\"";
    json += L",\"character\":\"" + EscapeJsonW(g_settings.character) + L"\"";
    json += L",\"nekoState\":\"" + std::wstring(StateToWireName(g_currentState)) + L"\"";
    json += L",\"isDragging\":" + std::wstring(g_isDragging ? L"true" : L"false");
    json += L",\"isFalling\":"  + std::wstring(g_isFalling ? L"true" : L"false");
    json += L",\"isFastRun\":"  + std::wstring(isFastRun ? L"true" : L"false");
    json += L",\"vx\":"         + std::to_wstring((int)std::lround(g_smoothVelX));
    json += L",\"vy\":"         + std::to_wstring((int)std::lround(g_smoothVelY));
    json += L",\"cursorX\":"    + std::to_wstring(relCurX);
    json += L",\"cursorY\":"    + std::to_wstring(relCurY);
    json += L",\"showShadow\":" + std::wstring(g_settings.showShadow ? L"true" : L"false");
    json += L",\"opacity\":"    + std::to_wstring(opacityF);
    json += L",\"colorTheme\":" + std::to_wstring(g_colorTheme);
    json += L",\"isDarkMode\":" + std::wstring(g_settings.isDarkMode ? L"true" : L"false");
    json += L",\"bubbleText\":\"" + EscapeJsonW(curBubble) + L"\"";
    json += L",\"prop\":\""       + EscapeJsonW(prop) + L"\"";
    json += L",\"isFighting\":"   + std::wstring(g_isFighting ? L"true" : L"false");
    json += L",\"fightOpponent\":\"" + EscapeJsonW(g_fightOpponent) + L"\"";
    json += L",\"forcedKoIdx\":"  + std::to_wstring(g_forcedKoIdx);
    json += L",\"instantKo\":"    + std::wstring(g_instantKoTest ? L"true" : L"false");
    json += L",\"foodIdx\":"      + std::to_wstring(g_currentFoodIdx);
    json += L",\"eatAnimIdx\":"   + std::to_wstring(g_currentEatAnimIdx);
    json += L",\"affectionIdx\":" + std::to_wstring(g_currentAffectionIdx);
    json += L",\"sleepIdx\":"     + std::to_wstring(g_currentSleepIdx);
    json += L",\"activeAura\":"   + std::to_wstring(g_settings.activeAura);
    json += L",\"activeGear\":"   + std::to_wstring(g_settings.activeGear);
    json += L",\"unlockedMask\":" + std::to_wstring(g_settings.unlockedItemsMask);
    json += L",\"coins\":"        + std::to_wstring(g_settings.coins);
    json += L"}";

    StagePostStateJson(json);

    // Tray tooltip – update only when text changes
    static std::wstring s_lastTip;
    std::wstring curTip = GetQuestsStatusString();
    if (curTip != s_lastTip) {
        s_lastTip = curTip;
        NOTIFYICONDATAW nid = {};
        nid.cbSize = sizeof(NOTIFYICONDATAW);
        nid.hWnd   = g_hMainWnd;
        nid.uID    = 1;
        nid.uFlags = NIF_TIP;
        wcscpy_s(nid.szTip, curTip.c_str());
        Shell_NotifyIconW(NIM_MODIFY, &nid);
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
