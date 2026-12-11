// main.cpp – Ultra-Light Native Win32 Entry Point for SoraMate (60 FPS 3D Companion Engine)
#ifndef WINVER
#define WINVER 0x0601
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0601
#endif

#include <windows.h>
#include <windowsx.h>
#include <mmsystem.h>
#include <dwmapi.h>
#include <gdiplus.h>
#include <wtsapi32.h>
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

        std::wstring okTxt = Tr(L"dlg.ok", L"Tamam");
        std::wstring cancelTxt = Tr(L"dlg.cancel", L"\u0130ptal");
        CreateWindowExW(0, L"BUTTON", okTxt.c_str(),
            WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
            60, 60, 90, 30, hWnd, (HMENU)IDOK, NULL, NULL);
        CreateWindowExW(0, L"BUTTON", cancelTxt.c_str(),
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
    wc.lpszClassName = L"SoraMateInputClass";
    wc.hCursor       = LoadCursor(NULL, IDC_ARROW);
    wc.hIcon         = LoadIconW(hInst, MAKEINTRESOURCEW(IDI_APP_ICON));
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
    RegisterClassW(&wc);

    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    int w = 300, h = 130;

    g_inputOk = false;
    std::wstring dlgTitle = Tr(L"dlg.renameTitle", L"Karakter \u0130smi De\u011fi\u015ftir");
    g_hInputDlg = CreateWindowExW(WS_EX_TOPMOST, L"SoraMateInputClass",
        dlgTitle.c_str(),
        WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU,
        (sw - w) / 2, (sh - h) / 2, w, h,
        NULL, NULL, hInst, NULL);
    ShowWindow(g_hInputDlg, SW_SHOW);
    UpdateWindow(g_hInputDlg);

    MSG msg;
    BOOL gm = 0;
    while (g_hInputDlg && (gm = GetMessageW(&msg, NULL, 0, 0)) > 0) {
        if (!IsDialogMessageW(g_hInputDlg, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    if (gm == 0) {
        PostQuitMessage((int)msg.wParam);
    }

    if (g_inputOk && wcslen(g_inputBuffer) > 0) {
        g_catName = g_inputBuffer;
        g_settings.catName = g_catName;
        SaveSettings(g_settings);
        NotifySettingsWindowRefresh();
    }
}

static void ClampCompanionToVisibleMonitor(bool recenter) {
    int sz = BASE_CAT_SIZE * g_settings.size / 100;
    RECT wa = {};
    if (recenter) {
        POINT primary = { 0, 0 };
        HMONITOR hMon = MonitorFromPoint(primary, MONITOR_DEFAULTTOPRIMARY);
        MONITORINFO mi = {};
        mi.cbSize = sizeof(MONITORINFO);
        if (GetMonitorInfoW(hMon, &mi)) wa = mi.rcWork;
        else wa = { 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
        g_nekoX = (double)(wa.left + (wa.right - wa.left - sz) / 2);
        g_nekoY = (double)(wa.bottom - sz - 8);
    } else {
        GetNekoMonitorBounds((int)(g_nekoX + sz * 0.5), (int)(g_nekoY + sz * 0.5), wa);
        double minX = (double)wa.left;
        double maxX = (std::max)(minX, (double)(wa.right - sz));
        double minY = (double)wa.top;
        double maxY = (std::max)(minY, (double)(wa.bottom - sz));
        g_nekoX = std::clamp(g_nekoX, minX, maxX);
        g_nekoY = std::clamp(g_nekoY, minY, maxY);
    }
}

static void PersistCompanionPosition() {
    g_settings.lastPosX = (int)std::lround(g_nekoX);
    g_settings.lastPosY = (int)std::lround(g_nekoY);
    SaveSettings(g_settings);
}

void SyncGlobalHotkeys(HWND hWnd) {
    if (!hWnd) return;
    UnregisterHotKey(hWnd, HOTKEY_TOGGLE_VIS);
    UnregisterHotKey(hWnd, HOTKEY_TOGGLE_POMO);
    UnregisterHotKey(hWnd, HOTKEY_TOGGLE_CLICK);
    UnregisterHotKey(hWnd, HOTKEY_NSFW_PANIC);
    if (g_settings.globalHotkeys) {
        RegisterHotKey(hWnd, HOTKEY_TOGGLE_VIS,   MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 'H');
        RegisterHotKey(hWnd, HOTKEY_TOGGLE_POMO,  MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 'P');
        RegisterHotKey(hWnd, HOTKEY_TOGGLE_CLICK, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 'T');
        // Panic hide is always available while global hotkeys are enabled.
        RegisterHotKey(hWnd, HOTKEY_NSFW_PANIC,   MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 'X');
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
            POINT cur; GetCursorPos(&cur);
            double dragDist = std::hypot((double)(cur.x - g_dragStartMousePos.x), (double)(cur.y - g_dragStartMousePos.y));
            if (g_currentState != STATE_SLEEPING && dragDist > 8.0) {
                g_isFalling = true;
                if (std::abs(g_velocityX) < 35.0 && std::abs(g_velocityY) < 35.0) {
                    g_velocityX = 0.0;
                    g_velocityY = 40.0;
                }
            }
            PersistCompanionPosition();
        }
        break;
    }

    // ── Right-click on character: compact menu ────────────────
    case WM_RBUTTONUP:
        TrayShowCatMenu(hWnd);
        break;

    // ── 60 FPS Timer tick & First-run Onboarding Timer ───────
    case WM_TIMER: {
        if (wParam == 77) {
            KillTimer(hWnd, 77);
            if (!g_settings.firstRunDone) {
                PostMessageW(hWnd, WM_COMMAND, IDM_SETTINGS, 0);
            }
            break;
        }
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
                POINT cur; GetCursorPos(&cur);
                double dragDist = std::hypot((double)(cur.x - g_dragStartMousePos.x), (double)(cur.y - g_dragStartMousePos.y));
                if (g_currentState != STATE_SLEEPING && dragDist > 8.0) {
                    g_isFalling = true;
                    if (std::abs(g_velocityX) < 35.0 && std::abs(g_velocityY) < 35.0) {
                        g_velocityX = 0.0;
                        g_velocityY = 40.0;
                    }
                } else if (g_currentState == STATE_ALERT) {
                    g_currentState = STATE_IDLE;
                }
                PersistCompanionPosition();
            }
        }
        // Active 3D Toy expiration & Pomodoro 1-second studio timer
        if (g_activeToyType != 0 && g_activeToyTicks > 0) {
            if (--g_activeToyTicks <= 0) {
                g_activeToyType = 0;
            }
        }
        // Wall-clock Pomodoro: WM_TIMER can starve while a menu/dialog is open or while
        // the system sleeps, so count real elapsed seconds instead of timer ticks.
        static ULONGLONG s_lastPomoTickMs = 0;
        ULONGLONG nowPomoMs = GetTickCount64();
        if (g_pomodoroMode != 0 && !g_pomodoroPaused) {
            if (s_lastPomoTickMs == 0) s_lastPomoTickMs = nowPomoMs;
            ULONGLONG elapsedPomoMs = nowPomoMs - s_lastPomoTickMs;
            if (elapsedPomoMs >= 1000) {
                int elapsedSec = (int)(elapsedPomoMs / 1000ULL);
                s_lastPomoTickMs += (ULONGLONG)elapsedSec * 1000ULL;
                g_pomodoroRemainSec -= elapsedSec;
                if (g_pomodoroRemainSec <= 0) {
                    if (g_pomodoroMode == 1) {
                        // Work session finished -> reward & switch to break!
                        g_settings.coins += 40;
                        g_settings.pomodoroSessions++;
                        SaveSettings(g_settings);
                        AddCharacterBondXp(g_settings.character, 35);
                        g_pomodoroMode = 2;
                        g_pomodoroRemainSec = (std::max)(1, g_settings.pomodoroBreakMin) * 60;
                        SetCustomBubble(Tr(L"bubble.pomoWorkDone", L"Harikas\u0131n! Odaklanma bitti (+40 :coin:, +35 XP)! Mola zaman\u0131~ :sparkle:"), 55);
                        StagePostBurst(L"sparkle", 8);
                        StagePostBurst(L"coin", 6);
                        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
                    } else {
                        g_pomodoroMode = 0;
                        g_pomodoroRemainSec = (std::max)(1, g_settings.pomodoroWorkMin) * 60;
                        SetCustomBubble(Tr(L"bubble.pomoBreakDone", L"Mola bitti! Yeni odaklanma turuna haz\u0131r m\u0131s\u0131n? :flame:"), 45);
                        StagePostBurst(L"heart_spark", 6);
                    }
                }
                NotifySettingsWindowRefresh();
                UpdateNekoWindow(true);
            }
        } else {
            s_lastPomoTickMs = nowPomoMs;
        }
        if (UpdateNekoLogic() || StageIsReady()) UpdateNekoWindow(false);
        break;
    }

    case WM_SIZE:
        StageResize(LOWORD(lParam), HIWORD(lParam));
        break;

    case WM_ERASEBKGND:
        return 1;

    case WM_MEASUREITEM:
        if (TrayHandleMeasureItem(reinterpret_cast<MEASUREITEMSTRUCT*>(lParam))) return TRUE;
        break;

    case WM_DRAWITEM:
        if (TrayHandleDrawItem(reinterpret_cast<const DRAWITEMSTRUCT*>(lParam))) return TRUE;
        break;

    case WM_HOTKEY:
        if (wParam == HOTKEY_TOGGLE_VIS) {
            PostMessageW(hWnd, WM_COMMAND, IDM_TOGGLE_VISIBLE, 0);
        } else if (wParam == HOTKEY_TOGGLE_POMO) {
            PostMessageW(hWnd, WM_COMMAND, IDM_POMO_TOGGLE, 0);
        } else if (wParam == HOTKEY_TOGGLE_CLICK) {
            g_settings.clickThrough = !g_settings.clickThrough;
            SaveSettings(g_settings);
            SetCustomBubble(g_settings.clickThrough
                ? Tr(L"bubble.clickThroughOn",  L"T\u0131klama ge\u00e7irgenli\u011fi A\u00c7IK (CTRL ile tutabilirsin) :ghost:")
                : Tr(L"bubble.clickThroughOff", L"T\u0131klama ge\u00e7irgenli\u011fi KAPALI :sparkle:"), 32);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
        } else if (wParam == HOTKEY_NSFW_PANIC) {
            PostMessageW(hWnd, WM_COMMAND, IDM_NSFW_PANIC_HIDE, 0);
        }
        break;

    case WM_DISPLAYCHANGE:
        ClampCompanionToVisibleMonitor(false);
        UpdateNekoWindow(true);
        break;

    // Lock screen / logoff / remote disconnect: never leave adult content on screen.
    case WM_WTSSESSION_CHANGE:
        if ((wParam == WTS_SESSION_LOCK || wParam == WTS_SESSION_LOGOFF ||
             wParam == WTS_CONSOLE_DISCONNECT || wParam == WTS_REMOTE_DISCONNECT) &&
            g_settings.nsfw.enabled && g_settings.nsfw.hideOnSessionLock) {
            g_nsfwHidden = true;
            SetCustomBubble(L"", 0);
            ShowWindow(hWnd, SW_HIDE);
        }
        break;

    // Flush progress before the machine sleeps (settings.ini is cached by Windows).
    case WM_POWERBROADCAST:
        if (wParam == PBT_APMSUSPEND) {
            PersistCompanionPosition();
            FlushPersistence();
        }
        break;

    case WM_ENDSESSION:
        if (wParam) {
            PersistCompanionPosition();
            FlushPersistence();
        }
        break;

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

        case IDM_OPEN_MARKET:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            }, L"market");
            break;

        case IDM_OPEN_QUESTS:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            }, L"quests");
            break;

        case IDM_OPEN_FOCUS:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            }, L"focus");
            break;

        case IDM_OPEN_ATELIER:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            }, L"atelier");
            break;

        case IDM_OPEN_EDITOR:
            OpenSettingsWindow(g_hInstance, hWnd, g_settings, []() {
                ApplyWindowSettings();
            }, L"editor");
            break;

        case IDM_POMO_TOGGLE:
            if (g_pomodoroMode == 0) {
                g_pomodoroMode = 1;
                g_pomodoroPaused = false;
                g_pomodoroRemainSec = (std::max)(1, g_settings.pomodoroWorkMin) * 60;
                SetCustomBubble(Tr(L"bubble.pomoWorkStart", L"Odaklanma modu ba\u015flad\u0131! Ben de masamda seninle \u00e7al\u0131\u015f\u0131yorum~ :timer:"), 40);
            } else {
                g_pomodoroPaused = !g_pomodoroPaused;
            }
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;

        case IDM_POMO_RESET:
            g_pomodoroMode = 0;
            g_pomodoroPaused = false;
            g_pomodoroRemainSec = (std::max)(1, g_settings.pomodoroWorkMin) * 60;
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;

        case IDM_LANG_TR:
        case IDM_LANG_EN:
            g_settings.language = (LOWORD(wParam) == IDM_LANG_EN) ? L"en" : L"tr";
            LoadLanguagePack(g_settings.language);
            ReloadQuotesForLanguage(g_settings.language);
            SaveSettings(g_settings);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;

        case IDM_CENTER_STAGE:
            g_isDragging = false;
            g_isFalling = false;
            g_isWanderActive = false;
            g_velocityX = 0.0;
            g_velocityY = 0.0;
            ClampCompanionToVisibleMonitor(true);
            g_bounceEnergy = 0.8;
            if (!g_bVisible) {
                g_bVisible = true;
                ShowWindow(hWnd, SW_SHOWNOACTIVATE);
            }
            StagePostBurst(L"sparkle", 6);
            PersistCompanionPosition();
            UpdateNekoWindow(true);
            break;

        case IDM_PHOTO_SNAP:
            StagePostCommand(L"capturePhoto");
            break;

        case IDM_TOGGLE_ECCHI:
            g_settings.ecchiMode = !g_settings.ecchiMode;
            SaveSettings(g_settings);
            if (g_settings.ecchiMode) {
                SetCustomBubble(Tr(L"ecchi.toastOn", L"Ecchi / Fl\u00f6rt\u00f6z Anime Modu A\u00c7ILDI! :blush: :heart_spark:"), 38);
                StagePostBurst(L"blush", 5);
                StagePostBurst(L"heart_spark", 6);
            } else {
                SetCustomBubble(Tr(L"ecchi.toastOff", L"Ecchi / Fl\u00f6rt\u00f6z Mod kapat\u0131ld\u0131."), 26);
            }
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;

        case IDM_TOGGLE_VISIBLE:
            g_bVisible = !g_bVisible;
            if (g_bVisible) { ShowWindow(hWnd, SW_SHOWNOACTIVATE); UpdateNekoWindow(true); }
            else              ShowWindow(hWnd, SW_HIDE);
            break;

        case IDM_NSFW_PANIC_HIDE:
            // Instant, one-way hide. It is never restored automatically: only the
            // explicit "show" command brings the companion back.
            g_nsfwHidden = true;
            SetCustomBubble(L"", 0);
            ShowWindow(hWnd, SW_HIDE);
            break;

        case IDM_NSFW_SHOW:
            g_nsfwHidden = false;
            g_bVisible   = true;
            ShowWindow(hWnd, SW_SHOWNOACTIVATE);
            UpdateNekoWindow(true);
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
            int affCnt = (std::max)(1, GetAffectionCount());
            g_currentAffectionIdx = rand() % affCnt;
            g_isFighting          = false;
            g_isFeeding           = false;
            g_isDragging          = false;
            g_isFalling           = false;
            g_isWanderActive      = false;
            g_isBedWaking         = false;
            g_sleepTicks          = 0;
            g_currentState        = STATE_AFFECTION;
            g_affectionTicks      = 62;
            g_happinessLevel      = (std::min)(100, g_happinessLevel + 8);
            g_bounceEnergy        = 0.85;
            int sz                = BASE_CAT_SIZE * g_settings.size / 100;
            SpawnHearts(sz / 2.0, 20.0, 6);
            ProgressQuest(L"pat_5");
            ProgressQuest(L"pat_20");
            ProgressQuest(L"affection_3");
            UnlockAchievement(L"first_pat");
            UnlockAchievement(L"sweetheart");
            AddCharacterBondXp(g_settings.character, 8);
            UpdateNekoWindow(true);
            break;
        }
        case IDM_SLEEP_BED: {
            g_currentSleepIdx = -1; // Auto mood & time-of-day aware bed pose!
            g_isFighting      = false;
            g_isFeeding       = false;
            g_isDragging      = false;
            g_isFalling       = false;
            g_isWanderActive  = false;
            g_isBedWaking     = false;
            g_activeToyType   = 0;
            g_currentState    = STATE_SLEEPING;
            g_sleepTicks      = -1; // Persistent bed sleep until explicitly woken!
            g_happinessLevel  = (std::min)(100, g_happinessLevel + 6);
            ProgressQuest(L"sleep_bed");
            UnlockAchievement(L"sleepy_princess");
            AddCharacterBondXp(g_settings.character, 10);
            UpdateNekoWindow(true);
            break;
        }
        case IDM_WAKE_BED: {
            if (g_currentState == STATE_SLEEPING && !g_isBedWaking) {
                g_isBedWaking = true;
                g_sleepTicks  = 15; // 1.5s sit-up, stretch & get-out-of-bed animation!
                SetCustomBubble(Tr(L"bubble.wakeUp", L"G\u00fcnayd\u0131\u0131\u0131n~! Harika dinlendim! :sun: :sparkle:"), 26);
                UpdateNekoWindow(true);
            }
            break;
        }
        case IDM_FEED: {
            int foodCnt = (std::max)(1, GetFoodCount());
            int pickIdx = rand() % foodCnt;
            PostMessageW(hWnd, WM_FEED_CUSTOM, (WPARAM)pickIdx, (LPARAM)-1);
            break;
        }
        case IDM_FIGHT: {
            size_t cnt = 0;
            const CharacterInfo* all = GetAllCharacters(&cnt);
            std::vector<int> hum;
            for (size_t k = 0; k < cnt; ++k) {
                if (IsHumanoidCharacter(all[k].id) && all[k].id != g_settings.character) {
                    hum.push_back((int)k);
                }
            }
            g_fightHeroOverride.clear();
            if (!IsHumanoidCharacter(g_settings.character) && !hum.empty()) {
                g_fightHeroOverride = all[hum[0]].id;
            }
            if (!hum.empty()) {
                std::wstring heroId = g_fightHeroOverride.empty() ? g_settings.character : g_fightHeroOverride;
                std::vector<int> oppPool;
                for (int idx : hum) {
                    if (all[idx].id != heroId) oppPool.push_back(idx);
                }
                if (oppPool.empty()) oppPool = hum;
                g_fightOpponent      = all[oppPool[rand() % (int)oppPool.size()]].id;
                g_forcedKoIdx        = -1;
                g_instantKoTest      = false;
                g_isFighting         = true;
                g_fightTicks         = 2100; // Generous 35s safety cap (JS ends cleanly right after K.O. via fightDone!)
                g_isDragging         = false;
                g_isFalling          = false;
                g_isWanderActive     = false;
                g_isBedWaking        = false;
                g_sleepTicks         = 0;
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

        case IDM_TOY_YARN:  g_activeToyType = 1; g_activeToyTicks = 1200; g_isBedWaking = false; g_sleepTicks = 0; g_currentState = STATE_IDLE; AddCharacterBondXp(g_settings.character, 6); SpawnToy(TOY_BALL_OF_YARN, (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_LASER: g_activeToyType = 2; g_activeToyTicks = 1200; g_isBedWaking = false; g_sleepTicks = 0; g_currentState = STATE_IDLE; AddCharacterBondXp(g_settings.character, 6); SpawnToy(TOY_LASER_DOT,    (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_MOUSE: g_activeToyType = 3; g_activeToyTicks = 1200; g_isBedWaking = false; g_sleepTicks = 0; g_currentState = STATE_IDLE; AddCharacterBondXp(g_settings.character, 6); SpawnToy(TOY_MOUSE_TOY,    (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_WATER: g_activeToyType = 4; g_activeToyTicks = 1000; g_isBedWaking = false; g_sleepTicks = 0; g_currentState = STATE_IDLE; g_happinessLevel = (std::min)(100, g_happinessLevel + 6); AddCharacterBondXp(g_settings.character, 6); SpawnToy(TOY_WATER_BOWL,   (int)g_nekoX + 80, (int)g_nekoY + 50); UpdateNekoWindow(true); break;
        case IDM_TOY_CLEAR: g_activeToyType = 0; g_activeToyTicks = 0; UpdateNekoWindow(true); break;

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
            int foodCnt = (std::min)(GetFoodCount(), 100);
            int affCnt  = (std::min)(GetAffectionCount(), 50);
            int slpCnt  = (std::min)(GetSleepCount(), 50);
            if (cmdId >= IDM_FOOD_BASE && cmdId < IDM_FOOD_BASE + foodCnt) {
                PostMessageW(hWnd, WM_FEED_CUSTOM, (WPARAM)(cmdId - IDM_FOOD_BASE), (LPARAM)-1);
            } else if (cmdId >= IDM_AFFECTION_BASE && cmdId < IDM_AFFECTION_BASE + affCnt) {
                PostMessageW(hWnd, WM_LIFE_ACTION, 1, (LPARAM)(cmdId - IDM_AFFECTION_BASE));
            } else if (cmdId >= IDM_SLEEP_BASE && cmdId < IDM_SLEEP_BASE + slpCnt) {
                PostMessageW(hWnd, WM_LIFE_ACTION, 2, (LPARAM)(cmdId - IDM_SLEEP_BASE));
            } else if (cmdId >= IDM_WEATHER_BASE && cmdId < IDM_WEATHER_BASE + IDM_WEATHER_COUNT) {
                g_settings.weatherMode = cmdId - IDM_WEATHER_BASE;
                SaveSettings(g_settings);
                NotifySettingsWindowRefresh();
                UpdateNekoWindow(true);
            }
            break;
        }
        }
        break;

    case WM_FEED_CUSTOM: {
        int foodCnt = (std::max)(1, GetFoodCount());
        int fIdx = ((int)wParam % foodCnt + foodCnt) % foodCnt;
        int aIdx = (int)lParam;
        int price = GetFoodPrice(fIdx);
        if (g_settings.coins < price) {
            SetCustomBubble(TrFmt(L"bubble.notEnoughFoodCoins", L"Alt\u0131n yetmedi ({price} :coin:)! Beni sev (+5 :coin:) veya g\u00f6rev yap! :heart_spark:", L"price", std::to_wstring(price)), 42);
            PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
            break;
        }
        g_settings.coins -= price;
        SaveSettings(g_settings);
        g_currentFoodIdx    = fIdx;
        g_currentEatAnimIdx = aIdx;
        g_activeToyType     = 0;
        g_isFeeding         = false;
        g_isFighting        = false;
        g_isDragging        = false;
        g_isFalling         = false;
        g_isWanderActive    = false;
        g_isBedWaking       = false;
        g_sleepTicks        = 0;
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
        AddCharacterBondXp(g_settings.character, 15);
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
            int affCnt = (std::max)(1, GetAffectionCount());
            g_currentAffectionIdx = ((val % affCnt) + affCnt) % affCnt;
            g_isFighting          = false;
            g_isFeeding           = false;
            g_isDragging          = false;
            g_isFalling           = false;
            g_isWanderActive      = false;
            g_isBedWaking         = false;
            g_sleepTicks          = 0;
            g_currentState        = STATE_AFFECTION;
            g_affectionTicks      = 62;
            g_happinessLevel      = (std::min)(100, g_happinessLevel + 10);
            int sz = BASE_CAT_SIZE * g_settings.size / 100;
            SpawnHearts(sz / 2.0, 20.0, 6);
            ProgressQuest(L"pat_5");
            ProgressQuest(L"pat_20");
            ProgressQuest(L"affection_3");
            UnlockAchievement(L"first_pat");
            UnlockAchievement(L"sweetheart");
            AddCharacterBondXp(g_settings.character, 8);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
        } else if (kind == 2) {
            // Play specific 3D Bed Sleep animation — stays in bed until woken!
            int slpCnt = (std::max)(1, GetSleepCount());
            g_currentSleepIdx = ((val % slpCnt) + slpCnt) % slpCnt;
            g_activeToyType   = 0;
            g_isFighting      = false;
            g_isFeeding       = false;
            g_isDragging      = false;
            g_isFalling       = false;
            g_isWanderActive  = false;
            g_isBedWaking     = false;
            g_currentState    = STATE_SLEEPING;
            g_sleepTicks      = -1;
            g_happinessLevel  = (std::min)(100, g_happinessLevel + 8);
            ProgressQuest(L"sleep_bed");
            UnlockAchievement(L"sleepy_princess");
            AddCharacterBondXp(g_settings.character, 10);
            NotifySettingsWindowRefresh();
            UpdateNekoWindow(true);
        } else if (kind == 4) {
            // Wake up gracefully from 3D Bed!
            PostMessageW(hWnd, WM_COMMAND, IDM_WAKE_BED, 0);
        } else if (kind == 5) {
            // Auto mood & time-of-day aware bed sleep!
            PostMessageW(hWnd, WM_COMMAND, IDM_SLEEP_BED, 0);
        } else if (kind == 3) {
            // Buy / Toggle Permanent Market Luxury Item (dynamic from assets/data/market.json!)
            int bit = GetMarketItemBit(val);
            int price = GetMarketItemPrice(val);
            if (bit != 0) {
                bool wasUnlocked = (g_settings.unlockedItemsMask & bit) != 0;
                if (!wasUnlocked) {
                    if (g_settings.coins < price) {
                        SetCustomBubble(TrFmt(L"bubble.notEnoughItemCoins", L"Bu e\u015fya i\u00e7in {price} :coin: laz\u0131m! G\u00f6rev yap\u0131p biriktirelim~ :sparkle:", L"price", std::to_wstring(price)), 42);
                        NotifySettingsWindowRefresh();
                        UpdateNekoWindow(true);
                        break;
                    }
                    g_settings.coins -= price;
                    g_settings.unlockedItemsMask |= bit;
                    ProgressQuest(L"shop_buy_1");
                    UnlockAchievement(L"shop_collector");
                    StagePostBurst(L"sparkle", 8);
                }
                // Auto-equip / toggle the bought item using JSON slot & val!
                std::wstring slot = GetMarketItemSlot(val);
                int slotVal = GetMarketItemVal(val);
                if (slot == L"aura") {
                    g_settings.activeAura = (!wasUnlocked) ? slotVal : ((g_settings.activeAura == slotVal) ? 0 : slotVal);
                } else if (slot == L"gear") {
                    g_settings.activeGear = (!wasUnlocked) ? slotVal : ((g_settings.activeGear == slotVal) ? 0 : slotVal);
                } else if (slot == L"bed") {
                    g_settings.royalBedEnabled = (!wasUnlocked) ? true : !g_settings.royalBedEnabled;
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
        g_fightHeroOverride.clear();
        if (!IsHumanoidCharacter(g_settings.character) && !hum.empty()) {
            g_fightHeroOverride = all[hum[0]].id;
        }
        if (!hum.empty()) {
            std::wstring heroId = g_fightHeroOverride.empty() ? g_settings.character : g_fightHeroOverride;
            std::vector<int> oppPool;
            for (int idx : hum) {
                if (all[idx].id != heroId) oppPool.push_back(idx);
            }
            if (oppPool.empty()) oppPool = hum;
            g_fightOpponent  = all[oppPool[rand() % (int)oppPool.size()]].id;
            g_forcedKoIdx    = koIdx;
            g_instantKoTest  = instantKo;
            g_isFighting     = true;
            g_fightTicks     = instantKo ? 900 : 2100; // Generous safety cap; JS posts fightDone when K.O. finishes
            g_isDragging     = false;
            g_isFalling      = false;
            g_isWanderActive = false;
            g_isBedWaking    = false;
            g_sleepTicks     = 0;
            g_currentState   = STATE_IDLE;
            ProgressQuest(L"fight_1");
            ProgressQuest(L"fight_3");
            UnlockAchievement(L"first_ko");
            AddCharacterBondXp(g_settings.character, 20);
            UpdateNekoWindow(true);
        }
        break;
    }

    case WM_RELOAD_DATA: {
        ReloadDataCatalogs();
        ReloadQuotesForLanguage(g_settings.language);
        StagePostStateJson(L"{\"type\":\"reloadData\"}");
        NotifySettingsWindowRefresh();
        UpdateNekoWindow(true);
        break;
    }

    case WM_CREATE: {
        MARGINS m = { -1, -1, -1, -1 };
        DwmExtendFrameIntoClientArea(hWnd, &m);
        TrayCreate(hWnd, g_hInstance);
        StageInit(hWnd);
        SyncGlobalHotkeys(hWnd);
        WTSRegisterSessionNotification(hWnd, NOTIFY_FOR_THIS_SESSION);
        if (!g_settings.firstRunDone) {
            SetTimer(hWnd, 77, 1300, NULL);
        }
        break;
    }

    case WM_DESTROY:
        PersistCompanionPosition();
        WTSUnRegisterSessionNotification(hWnd);
        UnregisterHotKey(hWnd, HOTKEY_TOGGLE_VIS);
        UnregisterHotKey(hWnd, HOTKEY_TOGGLE_POMO);
        UnregisterHotKey(hWnd, HOTKEY_TOGGLE_CLICK);
        UnregisterHotKey(hWnd, HOTKEY_NSFW_PANIC);
        ShutdownVideoTracker();
        StageShutdown();
        CloseSettingsWindow();
        TrayDestroy(hWnd);
        CleanupFeatures();
        ShutdownAudio();
        FreeRenderCache();
        PostQuitMessage(0);
        break;

    default:
        return DefWindowProcW(hWnd, msg, wParam, lParam);
    }
    return 0;
}

// ── WinMain ───────────────────────────────────────────────────
int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE, LPSTR lpCmdLine, int) {
    g_hInstance = hInstance;
    if (lpCmdLine && strstr(lpCmdLine, "--debug") != nullptr) {
        g_debugMode = true;
    }
    srand((unsigned int)time(NULL));
    timeBeginPeriod(1);

    HRESULT hrCo = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);

    HANDLE hMutex = CreateMutexW(NULL, TRUE, L"SoraMateSingleInstanceMutex");
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        if (hMutex) CloseHandle(hMutex);
        if (SUCCEEDED(hrCo)) CoUninitialize();
        timeEndPeriod(1);
        return 0;
    }

    LoadSettings(g_settings);
    g_catName = g_settings.catName;
    LoadLanguagePack(g_settings.language);
    g_pomodoroRemainSec = (std::max)(1, g_settings.pomodoroWorkMin) * 60;
    InitFeatures();

    if (g_settings.lastPosX != -99999 && g_settings.lastPosY != -99999) {
        g_nekoX = (double)g_settings.lastPosX;
        g_nekoY = (double)g_settings.lastPosY;
        ClampCompanionToVisibleMonitor(false);
    } else {
        ClampCompanionToVisibleMonitor(true);
    }

    GdiplusStartupInput gsi;
    ULONG_PTR           gdiplusToken;
    GdiplusStartup(&gdiplusToken, &gsi, NULL);

    WNDCLASSW wc     = {};
    wc.style         = CS_DBLCLKS;
    wc.lpfnWndProc   = WndProc;
    wc.hInstance     = hInstance;
    wc.lpszClassName = L"SoraMateMainWindowClass";
    wc.hCursor       = LoadCursor(NULL, IDC_ARROW);
    wc.hIcon         = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON));
    RegisterClassW(&wc);

    DWORD exStyle = WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT;
    int sz   = BASE_CAT_SIZE * g_settings.size / 100;
    int winW = sz + 180;
    int winH = sz + 140;

    g_hMainWnd = CreateWindowExW(exStyle, L"SoraMateMainWindowClass", L"SoraMate",
                                 WS_POPUP,
                                 (int)g_nekoX - 90, (int)g_nekoY - 110,
                                 winW, winH,
                                 NULL, NULL, hInstance, NULL);
    if (!g_hMainWnd) {
        CleanupFeatures();
        GdiplusShutdown(gdiplusToken);
        ReleaseMutex(hMutex); CloseHandle(hMutex);
        ReleaseThreadAudioMeter();
        if (SUCCEEDED(hrCo)) CoUninitialize();
        timeEndPeriod(1);
        return 0;
    }

    RECT initRc = { (int)g_nekoX - 90, (int)g_nekoY - 110, (int)g_nekoX - 90 + winW, (int)g_nekoY - 110 + winH };
    UpdateVideoTrackerOverlay(g_hMainWnd, sz, initRc);
    InitVideoTracker();

    ApplyWindowSettings();
    ShowWindow(g_hMainWnd, SW_SHOWNOACTIVATE);
    UpdateWindow(g_hMainWnd);

    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0)) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    FreeRenderCache();
    CloseSettingsWindow();
    GdiplusShutdown(gdiplusToken);
    ReleaseMutex(hMutex);
    CloseHandle(hMutex);
    ReleaseThreadAudioMeter();
    if (SUCCEEDED(hrCo)) CoUninitialize();
    timeEndPeriod(1);

    return (int)msg.wParam;
}
