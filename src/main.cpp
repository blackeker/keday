// main.cpp – Ultra-Light Native Win32 Entry Point for Keday (60 FPS Low-RAM Engine)
#ifndef WINVER
#define WINVER 0x0600
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0600
#endif

#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <gdiplus.h>
#include "app.h"
#include "neko.h"
#include "render.h"
#include "audio.h"
#include "tray.h"
#include "features.h"
#include "settings.h"
#include "settings_window.h"
#include "stage_host.h"
#include "video_tracker.h"
#include "resources.h"
#include <ctime>
#include <cmath>
#include <algorithm>

using namespace Gdiplus;

// ── Simple Input Dialog for Rename ────────────────────────────
static HWND    g_hInputDlg     = NULL;
static HFONT   g_hInputFont    = NULL;
static wchar_t g_inputBuffer[64] = {};
static bool    g_inputOk       = false;

static LRESULT CALLBACK InputDlgProc(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
    case WM_CREATE: {
        HWND hEdit = CreateWindowExW(0, L"EDIT", g_catName.c_str(),
            WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
            20, 20, 240, 28, hWnd, (HMENU)101, NULL, NULL);
        SendMessageW(hEdit, EM_SETLIMITTEXT, 30, 0);
        SetFocus(hEdit);
        SendMessageW(hEdit, EM_SETSEL, 0, -1);

        CreateWindowExW(0, L"BUTTON", L"Tamam",
            WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
            60, 60, 90, 30, hWnd, (HMENU)IDOK, NULL, NULL);
        CreateWindowExW(0, L"BUTTON", L"\u0130ptal",
            WS_CHILD | WS_VISIBLE,
            160, 60, 90, 30, hWnd, (HMENU)IDCANCEL, NULL, NULL);

        g_hInputFont = CreateFontW(-14, 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET,
            0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
        EnumChildWindows(hWnd, [](HWND h, LPARAM lp) -> BOOL {
            SendMessageW(h, WM_SETFONT, (WPARAM)lp, TRUE); return TRUE;
        }, (LPARAM)g_hInputFont);
        break;
    }
    case WM_COMMAND:
        if (LOWORD(wParam) == IDOK) {
            HWND hEdit = GetDlgItem(hWnd, 101);
            GetWindowTextW(hEdit, g_inputBuffer, 64);
            g_inputOk = true;
            DestroyWindow(hWnd);
        } else if (LOWORD(wParam) == IDCANCEL) {
            g_inputOk = false;
            DestroyWindow(hWnd);
        }
        break;
    case WM_DESTROY:
        if (g_hInputFont) { DeleteObject(g_hInputFont); g_hInputFont = NULL; }
        g_hInputDlg = NULL;
        break;
    default:
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }
    return 0;
}

static void ShowRenameDialog(HINSTANCE hInst) {
    if (g_hInputDlg) { SetForegroundWindow(g_hInputDlg); return; }

    WNDCLASSW wc = {};
    wc.lpfnWndProc   = InputDlgProc;
    wc.hInstance     = hInst;
    wc.lpszClassName = L"KedayInputClass";
    wc.hCursor       = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
    RegisterClassW(&wc);

    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    int w = 300, h = 130;

    g_inputOk = false;
    g_hInputDlg = CreateWindowExW(WS_EX_TOPMOST, L"KedayInputClass",
        L"Karakter \u0130smi De\u011fi\u015ftir",
        WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU,
        (sw - w) / 2, (sh - h) / 2, w, h,
        NULL, NULL, hInst, NULL);
    ShowWindow(g_hInputDlg, SW_SHOW);
    UpdateWindow(g_hInputDlg);

    MSG msg;
    while (g_hInputDlg && GetMessageW(&msg, NULL, 0, 0)) {
        if (!IsDialogMessageW(g_hInputDlg, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }

    if (g_inputOk && wcslen(g_inputBuffer) > 0) {
        g_catName = g_inputBuffer;
    }
}

// ── WndProc ───────────────────────────────────────────────────
LRESULT CALLBACK WndProc(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {

    // ── O(1) Pixel-perfect hit testing via cached ARGB DIB ────
    case WM_NCHITTEST: {
        if (g_settings.clickThrough && !(GetAsyncKeyState(VK_CONTROL) & 0x8000))
            return HTTRANSPARENT;

        POINT ptClient = { GET_X_LPARAM(lParam), GET_Y_LPARAM(lParam) };
        ScreenToClient(hWnd, &ptClient);
        return HitTestCachedAlpha(ptClient.x, ptClient.y) ? HTCLIENT : HTTRANSPARENT;
    }

    // ── Forward mousewheel to window underneath ───────────────
    case WM_MOUSEWHEEL: {
        POINT pt = { GET_X_LPARAM(lParam), GET_Y_LPARAM(lParam) };
        EnableWindow(hWnd, FALSE);
        HWND under = WindowFromPoint(pt);
        EnableWindow(hWnd, TRUE);
        if (under && under != hWnd) PostMessageW(under, WM_MOUSEWHEEL, wParam, lParam);
        break;
    }

    // ── Double-click: mega happiness burst ───────────────────
    case WM_LBUTTONDBLCLK: {
        g_happinessLevel    = std::min(100, g_happinessLevel + 15);
        g_bounceEnergy      = 1.0;
        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
        int sz = BASE_CAT_SIZE * g_settings.size / 100;
        SpawnHearts(sz / 2.0, 20.0, 10);
        g_currentState      = STATE_ALERT;
        g_currentFrameIndex = 0;
        g_idleTicks         = 0;
        UpdateNekoWindow(true);
        break;
    }

    // ── Left button down: start drag ─────────────────────────
    case WM_LBUTTONDOWN: {
        OnMouseClick(GET_X_LPARAM(lParam), GET_Y_LPARAM(lParam));
        g_isDragging      = true;
        g_isFalling       = false;
        g_velocityX       = 0.0;
        g_velocityY       = 0.0;
        g_bounceEnergy    = 0.55;
        SetCapture(hWnd);
        GetCursorPos(&g_dragStartMousePos);
        g_lastMousePos    = g_dragStartMousePos;
        g_dragStartWndPos = { (LONG)std::lround(g_nekoX), (LONG)std::lround(g_nekoY) };
        g_currentState      = STATE_ALERT;
        g_currentFrameIndex = 0;
        UpdateNekoWindow(true);
        break;
    }

    // ── Mouse move: update drag position ─────────────────────
    case WM_MOUSEMOVE: {
        if (g_isDragging) {
            POINT cur; GetCursorPos(&cur);
            g_nekoX = g_dragStartWndPos.x + (cur.x - g_dragStartMousePos.x);
            g_nekoY = g_dragStartWndPos.y + (cur.y - g_dragStartMousePos.y);
            UpdateNekoWindow(true);
        }
        break;
    }

    // ── Left button up: release drag, apply throw velocity ───
    case WM_LBUTTONUP: {
        if (g_isDragging) {
            g_isDragging = false;
            ReleaseCapture();
            g_isFalling = true;
            if (std::abs(g_velocityX) < 35.0 && std::abs(g_velocityY) < 35.0) {
                g_velocityX = 0.0;
                g_velocityY = 40.0;
            }
        }
        break;
    }

    // ── Right-click on character: compact menu ────────────────
    case WM_RBUTTONUP:
        TrayShowCatMenu(hWnd);
        break;

    // ── 60 FPS Timer tick ─────────────────────────────────────
    case WM_TIMER:
        if (g_isDragging) {
            if (GetAsyncKeyState(VK_LBUTTON) & 0x8000) {
                POINT cur; GetCursorPos(&cur);
                g_velocityX = (cur.x - g_lastMousePos.x) * 60.0;
                g_velocityY = (cur.y - g_lastMousePos.y) * 60.0;
                g_lastMousePos = cur;
                g_nekoX = g_dragStartWndPos.x + (cur.x - g_dragStartMousePos.x);
                g_nekoY = g_dragStartWndPos.y + (cur.y - g_dragStartMousePos.y);
                UpdateNekoWindow(true);
                break;
            } else {
                g_isDragging = false;
                g_isFalling  = true;
                if (std::abs(g_velocityX) < 35.0 && std::abs(g_velocityY) < 35.0) {
                    g_velocityX = 0.0;
                    g_velocityY = 40.0;
                }
            }
        }
        if (UpdateNekoLogic() || StageIsReady()) UpdateNekoWindow(false);
        break;

    case WM_SIZE:
        StageResize(LOWORD(lParam), HIWORD(lParam));
        break;

    case WM_ERASEBKGND:
        return 1;

    // ── Tray icon messages ────────────────────────────────────
    case WM_TRAY_ICON:
        if (lParam == WM_RBUTTONUP)      TrayShowMenu(hWnd);
        else if (lParam == WM_LBUTTONUP) PostMessageW(hWnd, WM_COMMAND, IDM_SETTINGS, 0);
        break;

    // ── Command dispatch ──────────────────────────────────────
    case WM_COMMAND:
        switch (LOWORD(wParam)) {
        case IDM_SETTINGS:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            });
            break;

        case IDM_TOGGLE_VISIBLE:
            g_bVisible = !g_bVisible;
            if (g_bVisible) { ShowWindow(hWnd, SW_SHOWNOACTIVATE); UpdateNekoWindow(true); }
            else              ShowWindow(hWnd, SW_HIDE);
            break;

        case IDM_PET: {
            static ULONGLONG s_lastPatCoin = 0;
            ULONGLONG nowT = GetTickCount64();
            if (nowT - s_lastPatCoin >= 1800) {
                s_lastPatCoin = nowT;
                g_settings.coins += 5;
                SaveSettings(g_settings);
                NotifySettingsWindowRefresh();
            }
            PlayPurrAsync();
            g_currentAffectionIdx = rand() % IDM_AFFECTION_COUNT;
            g_isFighting          = false;
            g_isFeeding           = false;
            g_isDragging          = false;
            g_isFalling           = false;
            g_isWanderActive      = false;
            g_currentState        = STATE_AFFECTION;
            g_affectionTicks      = 65;
            g_happinessLevel      = (std::min)(100, g_happinessLevel + 8);
            g_bounceEnergy        = 0.85;
            int sz                = BASE_CAT_SIZE * g_settings.size / 100;
            SpawnHearts(sz / 2.0, 20.0, 7);
            ProgressQuest(L"pat_5");
            ProgressQuest(L"pat_20");
            ProgressQuest(L"affection_3");
            UnlockAchievement(L"first_pat");
            UnlockAchievement(L"sweetheart");
            UpdateNekoWindow(true);
            break;
        }
        case IDM_SLEEP_BED: {
            g_currentSleepIdx = rand() % IDM_SLEEP_COUNT;
            g_isFighting      = false;
            g_isFeeding       = false;
            g_isDragging      = false;
            g_isFalling       = false;
            g_isWanderActive  = false;
            g_currentState    = STATE_SLEEPING;
            g_sleepTicks      = 135;
            g_happinessLevel  = (std::min)(100, g_happinessLevel + 6);
            ProgressQuest(L"sleep_bed");
            UnlockAchievement(L"sleepy_princess");
            UpdateNekoWindow(true);
            break;
        }
        case IDM_FEED: {
            int pickIdx = rand() % IDM_FOOD_COUNT;
            PostMessageW(hWnd, WM_FEED_CUSTOM, (WPARAM)pickIdx, (LPARAM)-1);
            break;
        }
        case IDM_FIGHT: {
            size_t cnt = 0;
            const CharacterInfo* all = GetAllCharacters(&cnt);
            std::vector<int> hum;
            for (size_t k = 0; k < cnt; ++k) {
                if (IsHumanoidCharacter(all[k].id)) hum.push_back((int)k);
            }
            if (hum.size() >= 2) {
                int r1 = rand() % (int)hum.size();
                int r2 = rand() % (int)hum.size();
                if (r2 == r1) r2 = (r1 + 1) % (int)hum.size();
                g_settings.character = all[hum[r1]].id;
                g_fightOpponent      = all[hum[r2]].id;
                g_forcedKoIdx        = -1;
                g_instantKoTest      = false;
                g_isFighting         = true;
                g_fightTicks         = 1320; // ~22 seconds 3D mocap arena duel!
                g_isDragging         = false;
                g_isFalling          = false;
                g_isWanderActive     = false;
                g_currentState       = STATE_IDLE;
                ProgressQuest(L"fight_1");
                ProgressQuest(L"fight_3");
                UnlockAchievement(L"first_ko");
                UpdateNekoWindow(true);
            }
            break;
        }
        case IDM_THEME_NORMAL:   g_colorTheme = 0; ProgressQuest(L"theme_change"); UpdateNekoWindow(true); break;
        case IDM_THEME_SEPIA:    g_colorTheme = 1; ProgressQuest(L"theme_change"); UpdateNekoWindow(true); break;
        case IDM_THEME_NEON:     g_colorTheme = 2; ProgressQuest(L"theme_change"); UpdateNekoWindow(true); break;
        case IDM_THEME_HOLOGRAM: g_colorTheme = 3; ProgressQuest(L"theme_change"); UpdateNekoWindow(true); break;

        case IDM_TOY_YARN:  SpawnToy(TOY_BALL_OF_YARN, (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_LASER: SpawnToy(TOY_LASER_DOT,    (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_MOUSE: SpawnToy(TOY_MOUSE_TOY,    (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_WATER: SpawnToy(TOY_WATER_BOWL,   (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;

        case IDM_RENAME:
            ShowRenameDialog(g_hInstance);
            UpdateNekoWindow(true);
            break;
        case IDM_EXIT:
            CloseSettingsWindow();
            DestroyWindow(hWnd);
            break;
        default: {
            WORD cmdId = LOWORD(wParam);
            if (cmdId >= IDM_FOOD_BASE && cmdId < IDM_FOOD_BASE + IDM_FOOD_COUNT) {
                PostMessageW(hWnd, WM_FEED_CUSTOM, (WPARAM)(cmdId - IDM_FOOD_BASE), (LPARAM)-1);
            } else if (cmdId >= IDM_AFFECTION_BASE && cmdId < IDM_AFFECTION_BASE + IDM_AFFECTION_COUNT) {
                PostMessageW(hWnd, WM_LIFE_ACTION, 1, (LPARAM)(cmdId - IDM_AFFECTION_BASE));
            } else if (cmdId >= IDM_SLEEP_BASE && cmdId < IDM_SLEEP_BASE + IDM_SLEEP_COUNT) {
                PostMessageW(hWnd, WM_LIFE_ACTION, 2, (LPARAM)(cmdId - IDM_SLEEP_BASE));
            }
            break;
        }
        }
        break;

    case WM_FEED_CUSTOM: {
        int fIdx = ((int)wParam % IDM_FOOD_COUNT + IDM_FOOD_COUNT) % IDM_FOOD_COUNT;
        int aIdx = (int)lParam;
        int price = GetFoodPrice(fIdx);
        if (g_settings.coins < price) {
            SetCustomBubble(L"Alt\u0131n yetmedi (" + std::to_wstring(price) + L" \U0001FA99)! Beni sev (+5 \U0001FA99) veya g\u00f6rev yap! \U0001F495", 42);
            PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;
        }
        g_settings.coins -= price;
        SaveSettings(g_settings);
        g_currentFoodIdx    = fIdx;
        g_currentEatAnimIdx = aIdx;
        g_isFeeding         = false;
        g_isFighting        = false;
        g_isDragging        = false;
        g_isFalling         = false;
        g_isWanderActive    = false;
        g_currentState      = STATE_EATING;
        g_currentFrameIndex = 0;
        g_feedTicks         = 95;
        g_happinessLevel    = (std::min)(100, g_happinessLevel + 12);
        g_bounceEnergy      = 0.75;
        int sz              = BASE_CAT_SIZE * g_settings.size / 100;
        SpawnHearts(sz / 2.0, 20.0, 6);
        ProgressQuest(L"shop_buy_1");
        ProgressQuest(L"feed_3");
        ProgressQuest(L"feed_10");
        UnlockAchievement(L"first_feast");
        NotifySettingsWindowRefresh();
        UpdateNekoWindow(true);
        break;
    }

    case WM_LIFE_ACTION: {
        int kind = (int)wParam;
        int val  = (int)lParam;
        if (kind == 1) {
            // Play specific 3D Affection animation (0..11) + +5 Coins!
            static ULONGLONG s_lastAffCoin = 0;
            ULONGLONG nowT = GetTickCount64();
            if (nowT - s_lastAffCoin >= 1800) {
                s_lastAffCoin = nowT;
                g_settings.coins += 5;
                SaveSettings(g_settings);
            }
            PlayPurrAsync();
            g_currentAffectionIdx = ((val % IDM_AFFECTION_COUNT) + IDM_AFFECTION_COUNT) % IDM_AFFECTION_COUNT;
            g_isFighting          = false;
            g_isFeeding           = false;
            g_isDragging          = false;
            g_isFalling           = false;
            g_isWanderActive      = false;
            g_currentState        = STATE_AFFECTION;
            g_affectionTicks      = 68;
            g_happinessLevel      = (std::min)(100, g_happinessLevel + 10);
            int sz = BASE_CAT_SIZE * g_settings.size / 100;
            SpawnHearts(sz / 2.0, 20.0, 7);
            ProgressQuest(L"pat_5");
            ProgressQuest(L"pat_20");
            ProgressQuest(L"affection_3");
            UnlockAchievement(L"first_pat");
            UnlockAchievement(L"sweetheart");
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
        } else if (kind == 2) {
            // Play specific 3D Bed Sleep animation (0..7)!
            g_currentSleepIdx = ((val % IDM_SLEEP_COUNT) + IDM_SLEEP_COUNT) % IDM_SLEEP_COUNT;
            g_isFighting      = false;
            g_isFeeding       = false;
            g_isDragging      = false;
            g_isFalling       = false;
            g_isWanderActive  = false;
            g_currentState    = STATE_SLEEPING;
            g_sleepTicks      = 140;
            g_happinessLevel  = (std::min)(100, g_happinessLevel + 8);
            ProgressQuest(L"sleep_bed");
            UnlockAchievement(L"sleepy_princess");
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
        } else if (kind == 3) {
            // Buy / Toggle Permanent Market Luxury Item (0..7)
            int bit = GetMarketItemBit(val);
            int price = GetMarketItemPrice(val);
            if (bit != 0) {
                if ((g_settings.unlockedItemsMask & bit) == 0) {
                    if (g_settings.coins < price) {
                        SetCustomBubble(L"Bu e\u015fya i\u00e7in " + std::to_wstring(price) + L" \U0001FA99 laz\u0131m! G\u00f6rev yap\u0131p biriktirelim~ \u2728", 42);
                        NotifySettingsWindowRefresh();
                        UpdateNekoWindow(true);
                        break;
                    }
                    g_settings.coins -= price;
                    g_settings.unlockedItemsMask |= bit;
                    ProgressQuest(L"shop_buy_1");
                    UnlockAchievement(L"shop_collector");
                    StagePostBurst(L"\u2728", 8);
                }
                // Auto-equip / toggle the bought item!
                if (val >= 0 && val <= 4) {
                    int auraVal = val + 1;
                    g_settings.activeAura = (g_settings.activeAura == auraVal) ? 0 : auraVal;
                } else if (val == 5 || val == 6) {
                    int gearVal = (val == 5) ? 1 : 2;
                    g_settings.activeGear = (g_settings.activeGear == gearVal) ? 0 : gearVal;
                }
                SaveSettings(g_settings);
                NotifySettingsWindowRefresh();
                UpdateNekoWindow(true);
            }
        }
        break;
    }

    case WM_FIGHT_CUSTOM: {
        int koIdx = (int)wParam;
        bool instantKo = (lParam != 0);
        size_t cnt = 0;
        const CharacterInfo* all = GetAllCharacters(&cnt);
        std::vector<int> hum;
        for (size_t k = 0; k < cnt; ++k) {
            if (IsHumanoidCharacter(all[k].id) && all[k].id != g_settings.character) {
                hum.push_back((int)k);
            }
        }
        if (!IsHumanoidCharacter(g_settings.character) && !hum.empty()) {
            g_settings.character = all[hum[0]].id;
        }
        if (!hum.empty()) {
            g_fightOpponent  = all[hum[rand() % (int)hum.size()]].id;
            g_forcedKoIdx    = koIdx;
            g_instantKoTest  = instantKo;
            g_isFighting     = false;
            UpdateNekoWindow(true);
            g_isFighting     = true;
            g_fightTicks     = instantKo ? 520 : 1320;
            g_isDragging     = false;
            g_isFalling      = false;
            g_isWanderActive = false;
            g_currentState   = STATE_IDLE;
            ProgressQuest(L"fight_1");
            ProgressQuest(L"fight_3");
            UnlockAchievement(L"first_ko");
            UpdateNekoWindow(true);
        }
        break;
    }

    case WM_CREATE: {
        MARGINS m = { -1, -1, -1, -1 };
        DwmExtendFrameIntoClientArea(hWnd, &m);
        TrayCreate(hWnd, g_hInstance);
        StageInit(hWnd);
        break;
    }

    case WM_DESTROY:
        ShutdownVideoTracker();
        StageShutdown();
        CloseSettingsWindow();
        TrayDestroy(hWnd);
        CleanupFeatures();
        ShutdownAudio();
        FreeRenderCache();
        FreeCharacterSprite();
        PostQuitMessage(0);
        break;

    default:
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }
    return 0;
}

// ── WinMain ───────────────────────────────────────────────────
int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE, LPSTR, int) {
    g_hInstance = hInstance;
    srand((unsigned int)time(NULL));

    HRESULT hrCo = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);

    HANDLE hMutex = CreateMutexW(NULL, TRUE, L"KedaySingleInstanceMutex");
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        if (SUCCEEDED(hrCo)) CoUninitialize();
        return 0;
    }

    LoadSettings(g_settings);
    InitFeatures();
    InitVideoTracker();

    GdiplusStartupInput gsi;
    ULONG_PTR           gdiplusToken;
    GdiplusStartup(&gdiplusToken, &gsi, NULL);

    WNDCLASSW wc     = {};
    wc.style         = CS_DBLCLKS;
    wc.lpfnWndProc   = WndProc;
    wc.hInstance     = hInstance;
    wc.lpszClassName = L"KedayMainWindowClass";
    wc.hCursor       = LoadCursor(NULL, IDC_ARROW);
    RegisterClassW(&wc);

    DWORD exStyle = WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT;
    int sz   = BASE_CAT_SIZE * g_settings.size / 100;
    int winW = sz + 180;
    int winH = sz + 140;

    g_hMainWnd = CreateWindowExW(exStyle, L"KedayMainWindowClass", L"Keday",
                                 WS_POPUP,
                                 (int)g_nekoX - 90, (int)g_nekoY - 110,
                                 winW, winH,
                                 NULL, NULL, hInstance, NULL);
    if (!g_hMainWnd) {
        GdiplusShutdown(gdiplusToken);
        ReleaseMutex(hMutex); CloseHandle(hMutex);
        if (SUCCEEDED(hrCo)) CoUninitialize();
        return 0;
    }

    ApplyWindowSettings();
    ShowWindow(g_hMainWnd, SW_SHOWNOACTIVATE);
    UpdateWindow(g_hMainWnd);

    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0)) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    FreeRenderCache();
    FreeCharacterSprite();
    CloseSettingsWindow();
    GdiplusShutdown(gdiplusToken);
    ReleaseMutex(hMutex);
    CloseHandle(hMutex);
    if (SUCCEEDED(hrCo)) CoUninitialize();

    return (int)msg.wParam;
}
