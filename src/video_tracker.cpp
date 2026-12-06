// video_tracker.cpp – Hybrid UIAutomation DOM <video>/<div> + 160x90 Motion-Delta Tracker
#ifndef WINVER
#define WINVER 0x0601
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0601
#endif

#include "video_tracker.h"
#include "app.h"
#include "neko.h"
#include <uiautomation.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <thread>
#include <mutex>
#include <atomic>
#include <cstdint>
#include <vector>
#include <string>
#include <cmath>
#include <algorithm>

#ifndef DWMWA_EXTENDED_FRAME_BOUNDS
#define DWMWA_EXTENDED_FRAME_BOUNDS 9
#endif
#ifndef DWMWA_CLOAKED
#define DWMWA_CLOAKED 14
#endif

struct PetOverlayState {
    HWND mainWnd = NULL;
    int  catSize = BASE_CAT_SIZE;
    RECT wndRect = { 0, 0, 0, 0 };
};

static std::mutex             s_snapMtx;
static VideoTrackSnapshot     s_snap;
static std::mutex             s_overlayMtx;
static PetOverlayState        s_overlay;
static std::atomic<bool>      s_stopWorker{false};
static std::thread            s_workerThread;

static PetOverlayState ReadOverlayState() {
    std::lock_guard<std::mutex> lk(s_overlayMtx);
    return s_overlay;
}

static std::wstring ToLowerStr(std::wstring s) {
    if (!s.empty()) CharLowerBuffW(&s[0], (DWORD)s.size());
    return s;
}

static std::wstring GetExeLower(HWND hwnd) {
    DWORD pid = 0;
    GetWindowThreadProcessId(hwnd, &pid);
    if (!pid) return L"";
    HANDLE hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!hProc) return L"";
    wchar_t buf[MAX_PATH] = {};
    DWORD sz = MAX_PATH;
    std::wstring out;
    if (QueryFullProcessImageNameW(hProc, 0, buf, &sz) && sz > 0) {
        std::wstring full(buf, sz);
        size_t pos = full.find_last_of(L"\\/");
        out = ToLowerStr(pos != std::wstring::npos ? full.substr(pos + 1) : full);
    }
    CloseHandle(hProc);
    return out;
}

static bool IsIgnoredShellOrCloaked(HWND hwnd, HWND mainWnd) {
    if (!hwnd || hwnd == mainWnd || !IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;
    DWORD cloaked = 0;
    if (SUCCEEDED(DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &cloaked, sizeof(cloaked))) && cloaked != 0)
        return true;
    wchar_t clsBuf[256] = {};
    GetClassNameW(hwnd, clsBuf, 256);
    std::wstring cls(clsBuf);
    return (cls == L"Progman" || cls == L"WorkerW" || cls == L"Shell_TrayWnd" ||
            cls == L"Shell_SecondaryTrayWnd" || cls == L"SoraMateSettingsWndClass" ||
            cls == L"SoraMateModernSettingsClass" || cls == L"SoraMateMainWindowClass" ||
            cls == L"KedaySettingsWndClass" || cls == L"KedayModernSettingsClass" ||
            cls == L"KedayMainWindowClass");
}

enum VideoWndKind {
    VWND_NONE = 0,
    VWND_PIP_OR_PLAYER, // Whole client area is the video
    VWND_BROWSER        // Video lives inside a specific DOM <div> / <video> sub-rect!
};

static VideoWndKind ClassifyVideoWindow(HWND hwnd, HWND mainWnd, bool audioActive, bool isForeground) {
    if (IsIgnoredShellOrCloaked(hwnd, mainWnd)) return VWND_NONE;

    RECT rc = {};
    if (!GetWindowRect(hwnd, &rc)) return VWND_NONE;
    if ((rc.right - rc.left) < 160 || (rc.bottom - rc.top) < 100) return VWND_NONE;

    wchar_t titleBuf[512] = {};
    int tLen = GetWindowTextW(hwnd, titleBuf, 512);
    std::wstring title = ToLowerStr(std::wstring(titleBuf, tLen > 0 ? tLen : 0));
    std::wstring exe   = GetExeLower(hwnd);

    // 1. Floating Picture-in-Picture windows -> whole window is the video
    static const wchar_t* kPipHints[] = {
        L"picture-in-picture", L"picture in picture", L"resim i\u00e7inde resim",
        L"mini oynat\u0131c\u0131", L"video popout"
    };
    for (const wchar_t* kw : kPipHints) {
        if (title.find(kw) != std::wstring::npos) return VWND_PIP_OR_PLAYER;
    }

    // 2. Dedicated desktop media players -> whole client rect is the video
    static const wchar_t* kPlayers[] = {
        L"vlc.exe", L"mpv.exe", L"potplayer.exe", L"potplayermini64.exe", L"potplayermini.exe",
        L"mpc-hc.exe", L"mpc-hc64.exe", L"mpc-be.exe", L"mpc-be64.exe", L"wmplayer.exe",
        L"video.ui.exe", L"microsoft.media.player.exe", L"stremio.exe", L"kodi.exe",
        L"plex.exe", L"gom.exe", L"gom64.exe", L"kmplayer.exe", L"smplayer.exe"
    };
    for (const wchar_t* p : kPlayers) {
        if (exe == p) return VWND_PIP_OR_PLAYER;
    }

    // 3. Browsers -> detect inner <video> / #movie_player <div>!
    static const wchar_t* kBrowsers[] = {
        L"vivaldi.exe", L"chrome.exe", L"msedge.exe", L"firefox.exe", L"brave.exe",
        L"opera.exe", L"arc.exe", L"zen.exe", L"waterfox.exe", L"floorp.exe", L"thorium.exe"
    };
    bool isBrowser = false;
    for (const wchar_t* b : kBrowsers) {
        if (exe == b) { isBrowser = true; break; }
    }
    if (isBrowser) {
        static const wchar_t* kSites[] = {
            L"youtube", L"twitch", L"netflix", L"kick", L"disney+", L"prime video",
            L"crunchyroll", L"blutv", L"exxen", L"gain", L"tabii", L"mubi",
            L"bilibili", L"vimeo", L"dailymotion", L"film izle", L"dizi izle", L"anime izle"
        };
        for (const wchar_t* s : kSites) {
            if (title.find(s) != std::wstring::npos) return VWND_BROWSER;
        }
        if (audioActive && isForeground) return VWND_BROWSER;
    }

    if ((exe == L"discord.exe" || exe == L"telegram.exe") && isForeground && audioActive) {
        return VWND_BROWSER;
    }

    return VWND_NONE;
}

// Find Chromium's exact webpage viewport child HWND (excludes tabs, address bar, Vivaldi sidebars!)
static RECT GetWebViewportScreenRect(HWND hBrowserWnd) {
    struct ChildSearch { HWND best; int64_t bestArea; } cs = { NULL, 0 };
    EnumChildWindows(hBrowserWnd, [](HWND hChild, LPARAM lp) -> BOOL {
        if (!IsWindowVisible(hChild)) return TRUE;
        wchar_t cls[128] = {};
        GetClassNameW(hChild, cls, 128);
        if (wcscmp(cls, L"Chrome_RenderWidgetHostHWND") == 0) {
            RECT r = {};
            if (GetWindowRect(hChild, &r)) {
                int64_t w = static_cast<int64_t>(r.right) - static_cast<int64_t>(r.left);
                int64_t h = static_cast<int64_t>(r.bottom) - static_cast<int64_t>(r.top);
                int64_t area = (w > 0 && h > 0) ? (w * h) : 0;
                auto* s = reinterpret_cast<ChildSearch*>(lp);
                if (area > s->bestArea) {
                    s->bestArea = area;
                    s->best = hChild;
                }
            }
        }
        return TRUE;
    }, reinterpret_cast<LPARAM>(&cs));

    RECT rc = {};
    if (cs.best && GetWindowRect(cs.best, &rc)) return rc;

    if (FAILED(DwmGetWindowAttribute(hBrowserWnd, DWMWA_EXTENDED_FRAME_BOUNDS, &rc, sizeof(rc)))) {
        GetWindowRect(hBrowserWnd, &rc);
    }
    // Fallback for non-Chromium browsers (e.g. Firefox): trim top browser toolbar (~88px)
    if (rc.bottom - rc.top > 240) rc.top += 88;
    return rc;
}

static std::wstring BstrToLower(BSTR b) {
    if (!b) return L"";
    std::wstring s(b, SysStringLen(b));
    if (b) SysFreeString(b);
    return ToLowerStr(s);
}

// Engine A: Query Windows UIAutomation at sample points inside the webpage to find exact <video>/#movie_player <div>!
static bool FindDomVideoRectUIA(IUIAutomation* pUia, IUIAutomationTreeWalker* pWalker, const RECT& rcWeb, const RECT& rcStage, RECT& outRect) {
    if (!pUia || !pWalker) return false;
    int webW = rcWeb.right - rcWeb.left;
    int webH = rcWeb.bottom - rcWeb.top;
    if (webW < 240 || webH < 150) return false;

    // Sample points covering YouTube Default (left-center), Theatre (top-center), Centered, & Shorts/Side players
    const double sampleUV[6][2] = {
        { 0.34, 0.36 }, { 0.50, 0.36 }, { 0.34, 0.54 },
        { 0.50, 0.54 }, { 0.25, 0.28 }, { 0.66, 0.38 }
    };

    int bestScore = 0;
    RECT bestRect = { 0, 0, 0, 0 };

    for (int i = 0; i < 6; ++i) {
        POINT pt = {
            rcWeb.left + (LONG)(webW * sampleUV[i][0]),
            rcWeb.top  + (LONG)(webH * sampleUV[i][1])
        };
        if (PtInRect(&rcStage, pt)) {
            LONG rightShift = rcStage.right + 16L;
            LONG leftShift  = rcStage.left - 16L;
            if (rightShift < rcWeb.right - 20L) pt.x = rightShift;
            else if (leftShift > rcWeb.left + 20L) pt.x = leftShift;
            else continue;
        }

        IUIAutomationElement* cur = nullptr;
        if (FAILED(pUia->ElementFromPoint(pt, &cur)) || !cur) continue;

        for (int depth = 0; depth < 9 && cur != nullptr; ++depth) {
            RECT r = {};
            if (SUCCEEDED(cur->get_CurrentBoundingRectangle(&r))) {
                // Clip element rect to visible web viewport
                RECT clipped = {
                    std::max(r.left,   rcWeb.left),
                    std::max(r.top,    rcWeb.top),
                    std::min(r.right,  rcWeb.right),
                    std::min(r.bottom, rcWeb.bottom)
                };
                int w = clipped.right - clipped.left;
                int h = clipped.bottom - clipped.top;

                if (w >= 240 && h >= 140) {
                    bool coversWholePage = (w >= (int)(webW * 0.96) && h >= (int)(webH * 0.92));
                    BSTR bId = nullptr, bCls = nullptr, bName = nullptr, bType = nullptr;
                    cur->get_CurrentAutomationId(&bId);
                    cur->get_CurrentClassName(&bCls);
                    cur->get_CurrentName(&bName);
                    cur->get_CurrentLocalizedControlType(&bType);

                    std::wstring idStr   = BstrToLower(bId);
                    std::wstring clsStr  = BstrToLower(bCls);
                    std::wstring nameStr = BstrToLower(bName);
                    std::wstring typeStr = BstrToLower(bType);

                    int score = 0;
                    if (idStr == L"movie_player" || idStr == L"ytd-player" || idStr == L"player" ||
                        idStr == L"video-player" || idStr == L"player-container" || idStr == L"player-theater-container") {
                        score += 140;
                    }
                    if (clsStr.find(L"html5-video") != std::wstring::npos ||
                        clsStr.find(L"video-stream") != std::wstring::npos ||
                        clsStr.find(L"video-player") != std::wstring::npos ||
                        clsStr.find(L"video-js") != std::wstring::npos ||
                        clsStr.find(L"plyr") != std::wstring::npos ||
                        clsStr.find(L"jwplayer") != std::wstring::npos) {
                        score += 135;
                    }
                    if (typeStr == L"video" || typeStr == L"video oynat\u0131c\u0131") {
                        score += 130;
                    }
                    if (nameStr.find(L"youtube video") != std::wstring::npos ||
                        nameStr.find(L"video player") != std::wstring::npos ||
                        nameStr.find(L"video oynat\u0131c\u0131") != std::wstring::npos) {
                        score += 120;
                    }

                    double aspect = (double)w / (double)std::max(1, h);
                    if (!coversWholePage && aspect >= 1.50 && aspect <= 2.45 && w >= 320 && h >= 180) {
                        score += 35; // Standard 16:9 / 21:9 / Theatre video container aspect!
                    } else if (!coversWholePage && aspect >= 0.52 && aspect <= 0.62 && h >= 320) {
                        score += 30; // Vertical 9:16 Shorts / Reels player!
                    }

                    if (score >= 100 && score > bestScore) {
                        bestScore = score;
                        bestRect  = clipped;
                    }
                }
            }

            IUIAutomationElement* parent = nullptr;
            if (FAILED(pWalker->GetParentElement(cur, &parent))) parent = nullptr;
            cur->Release();
            cur = parent;
        }
        if (cur) cur->Release();
        if (bestScore >= 135) break;
    }

    if (bestScore >= 100) {
        outRect = bestRect;
        return true;
    }
    return false;
}

// Engine B: 160x90 Downsampled Temporal Motion-Delta Detector (works on ANY site even without UIA!)
class MotionDeltaTracker {
    static constexpr int GW = 160;
    static constexpr int GH = 90;
    HDC                  m_memDC = NULL;
    HBITMAP              m_dib   = NULL;
    HBITMAP              m_old   = NULL;
    UINT32*              m_px    = nullptr;
    std::vector<UINT32>  m_prev;
    std::vector<float>   m_heat;
    HWND                 m_lastHwnd = NULL;
    RECT                 m_lastWeb  = { 0, 0, 0, 0 };

public:
    MotionDeltaTracker(const MotionDeltaTracker&) = delete;
    MotionDeltaTracker& operator=(const MotionDeltaTracker&) = delete;
    MotionDeltaTracker(MotionDeltaTracker&&) = delete;
    MotionDeltaTracker& operator=(MotionDeltaTracker&&) = delete;

    MotionDeltaTracker() : m_prev(GW * GH, 0), m_heat(GW * GH, 0.0f) {
        HDC scr = GetDC(NULL);
        if (scr) {
            m_memDC = CreateCompatibleDC(scr);
            ReleaseDC(NULL, scr);
        }

        BITMAPINFO bmi = {};
        bmi.bmiHeader.biSize        = sizeof(BITMAPINFOHEADER);
        bmi.bmiHeader.biWidth       = GW;
        bmi.bmiHeader.biHeight      = -GH;
        bmi.bmiHeader.biPlanes      = 1;
        bmi.bmiHeader.biBitCount    = 32;
        bmi.bmiHeader.biCompression = BI_RGB;
        void* bits = nullptr;
        m_dib = CreateDIBSection(NULL, &bmi, DIB_RGB_COLORS, &bits, NULL, 0);
        m_px  = static_cast<UINT32*>(bits);
        if (m_memDC && m_dib) {
            m_old = (HBITMAP)SelectObject(m_memDC, m_dib);
            SetStretchBltMode(m_memDC, COLORONCOLOR);
        }
    }

    ~MotionDeltaTracker() {
        if (m_memDC) {
            if (m_old) SelectObject(m_memDC, m_old);
            DeleteDC(m_memDC);
            m_memDC = NULL;
        }
        if (m_dib) {
            DeleteObject(m_dib);
            m_dib = NULL;
        }
    }

    void Reset() {
        std::fill(m_heat.begin(), m_heat.end(), 0.0f);
        m_lastHwnd = NULL;
    }

    bool Sample(HWND hwnd, const RECT& rcWeb, const RECT& kMask, RECT& outVideoRect) {
        if (!m_memDC || !m_px) return false;
        int webW = rcWeb.right - rcWeb.left;
        int webH = rcWeb.bottom - rcWeb.top;
        if (webW < 220 || webH < 140) return false;

        bool sameViewport = (hwnd == m_lastHwnd &&
                             std::abs(rcWeb.left - m_lastWeb.left) < 8 &&
                             std::abs(rcWeb.top  - m_lastWeb.top)  < 8 &&
                             std::abs(rcWeb.right - m_lastWeb.right) < 8 &&
                             std::abs(rcWeb.bottom - m_lastWeb.bottom) < 8);

        HDC scr = GetDC(NULL);
        if (!scr) return false;
        BOOL ok = StretchBlt(m_memDC, 0, 0, GW, GH, scr, rcWeb.left, rcWeb.top, webW, webH, SRCCOPY);
        ReleaseDC(NULL, scr);
        if (!ok) return false;

        if (!sameViewport) {
            std::copy(m_px, m_px + GW * GH, m_prev.begin());
            std::fill(m_heat.begin(), m_heat.end(), 0.0f);
            m_lastHwnd = hwnd;
            m_lastWeb  = rcWeb;
            return false;
        }

        for (int gy = 0; gy < GH; ++gy) {
            int sy = rcWeb.top + (gy * webH) / GH;
            for (int gx = 0; gx < GW; ++gx) {
                int sx = rcWeb.left + (gx * webW) / GW;
                int idx = gy * GW + gx;
                m_heat[idx] *= 0.86f;

                POINT p = { sx, sy };
                if (PtInRect(&kMask, p)) {
                    m_prev[idx] = m_px[idx];
                    continue;
                }

                UINT32 c1 = m_px[idx];
                UINT32 c0 = m_prev[idx];
                m_prev[idx] = c1;

                int dr = std::abs((int)((c1 >> 16) & 0xFF) - (int)((c0 >> 16) & 0xFF));
                int dg = std::abs((int)((c1 >>  8) & 0xFF) - (int)((c0 >>  8) & 0xFF));
                int db = std::abs((int)( c1        & 0xFF) - (int)( c0        & 0xFF));
                if (dr + dg + db > 24) {
                    m_heat[idx] = std::min(1.0f, m_heat[idx] + 0.48f);
                }
            }
        }

        // Extract bounding box of rows & columns with sustained motion
        int minY = GH, maxY = -1;
        for (int gy = 0; gy < GH; ++gy) {
            int activeInRow = 0;
            for (int gx = 0; gx < GW; ++gx) {
                if (m_heat[gy * GW + gx] > 0.28f) activeInRow++;
            }
            if (activeInRow >= 5) {
                if (gy < minY) minY = gy;
                if (gy > maxY) maxY = gy;
            }
        }
        if (maxY - minY < 10) return false;

        int minX = GW, maxX = -1;
        for (int gx = 0; gx < GW; ++gx) {
            int activeInCol = 0;
            for (int gy = minY; gy <= maxY; ++gy) {
                if (m_heat[gy * GW + gx] > 0.28f) activeInCol++;
            }
            if (activeInCol >= 4) {
                if (gx < minX) minX = gx;
                if (gx > maxX) maxX = gx;
            }
        }
        if (maxX - minX < 14) return false;

        RECT vr = {
            rcWeb.left + (minX * webW) / GW,
            rcWeb.top  + (minY * webH) / GH,
            rcWeb.left + ((maxX + 1) * webW) / GW,
            rcWeb.top  + ((maxY + 1) * webH) / GH
        };
        if ((vr.right - vr.left) < 220 || (vr.bottom - vr.top) < 130) return false;
        outVideoRect = vr;
        return true;
    }
};

static bool CheckPerimeterRoom(const RECT& vr, int catSz) {
    POINT center = { (vr.left + vr.right) / 2, (vr.top + vr.bottom) / 2 };
    HMONITOR hMon = MonitorFromPoint(center, MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi = {};
    mi.cbSize = sizeof(MONITORINFO);
    RECT rw = { 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
    if (GetMonitorInfoW(hMon, &mi)) rw = mi.rcWork;

    bool roomTop    = (vr.top - rw.top) >= (catSz - 24);
    bool roomBottom = (rw.bottom - vr.bottom) >= (catSz + 24);
    bool roomLeft   = (vr.left - rw.left) >= (catSz + 8);
    bool roomRight  = (rw.right - vr.right) >= (catSz + 8);
    return (roomTop || roomBottom || roomLeft || roomRight);
}

static void VideoTrackerThreadMain() {
    HRESULT hrCo = CoInitializeEx(NULL, COINIT_MULTITHREADED);

    IUIAutomation* pUia = nullptr;
    IUIAutomationTreeWalker* pWalker = nullptr;
    CoCreateInstance(CLSID_CUIAutomation, nullptr, CLSCTX_INPROC_SERVER, IID_IUIAutomation, (void**)&pUia);
    if (pUia) pUia->get_ControlViewWalker(&pWalker);

    MotionDeltaTracker motionTracker;
    ULONGLONG lastAudioSeen = 0;
    RECT smoothedRect = { 0, 0, 0, 0 };
    bool hasSmoothed  = false;

    while (!s_stopWorker.load(std::memory_order_relaxed)) {
        ULONGLONG now = GetTickCount64();
        PetOverlayState ov = ReadOverlayState();

        if (!g_soundPlaying.load(std::memory_order_relaxed)) {
            float peak = GetSystemAudioPeakVolume();
            if (peak > 0.006f) lastAudioSeen = now;
        }
        bool audioActive = (lastAudioSeen > 0 && (now - lastAudioSeen) < 4200);

        bool isFs = false;
        QUERY_USER_NOTIFICATION_STATE qns = QUNS_ACCEPTS_NOTIFICATIONS;
        if (SUCCEEDED(SHQueryUserNotificationState(&qns))) {
            if (qns == QUNS_RUNNING_D3D_FULL_SCREEN || qns == QUNS_PRESENTATION_MODE) isFs = true;
        }

        HWND fg = GetForegroundWindow();
        HWND targetWnd = NULL;
        VideoWndKind targetKind = VWND_NONE;
        bool targetIsForeground = false;

        if (fg && !IsIgnoredShellOrCloaked(fg, ov.mainWnd)) {
            targetKind = ClassifyVideoWindow(fg, ov.mainWnd, audioActive, true);
            RECT rcFg = {};
            if (FAILED(DwmGetWindowAttribute(fg, DWMWA_EXTENDED_FRAME_BOUNDS, &rcFg, sizeof(rcFg)))) {
                GetWindowRect(fg, &rcFg);
            }
            HMONITOR hMon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
            MONITORINFO mi = {};
            mi.cbSize = sizeof(MONITORINFO);
            if (GetMonitorInfoW(hMon, &mi)) {
                bool coversMonitor = (rcFg.left <= mi.rcMonitor.left + 2 &&
                                      rcFg.top  <= mi.rcMonitor.top  + 2 &&
                                      rcFg.right  >= mi.rcMonitor.right  - 2 &&
                                      rcFg.bottom >= mi.rcMonitor.bottom - 2);
                bool hasTaskbar = (mi.rcWork.left != mi.rcMonitor.left ||
                                   mi.rcWork.top  != mi.rcMonitor.top  ||
                                   mi.rcWork.right  != mi.rcMonitor.right ||
                                   mi.rcWork.bottom != mi.rcMonitor.bottom);
                if (coversMonitor) {
                    LONG st = GetWindowLongW(fg, GWL_STYLE);
                    if (hasTaskbar || !(st & WS_CAPTION) || targetKind != VWND_NONE) {
                        isFs = true;
                    }
                }
            }
            if (targetKind != VWND_NONE) {
                targetWnd = fg;
                targetIsForeground = true;
            }
        }

        if (!targetWnd && !isFs) {
            // Only look for visible floating PiP / dedicated media players when foreground isn't a browser video
            struct EnumData { HWND mainWnd; HWND fg; bool audio; HWND wnd; VideoWndKind kind; } ed = { ov.mainWnd, fg, audioActive, NULL, VWND_NONE };
            EnumWindows([](HWND h, LPARAM lp) -> BOOL {
                auto* d = reinterpret_cast<EnumData*>(lp);
                VideoWndKind k = ClassifyVideoWindow(h, d->mainWnd, d->audio, h == d->fg);
                if (k == VWND_PIP_OR_PLAYER) {
                    d->wnd = h;
                    d->kind = k;
                    return FALSE;
                }
                return TRUE;
            }, reinterpret_cast<LPARAM>(&ed));
            targetWnd  = ed.wnd;
            targetKind = ed.kind;
        }

        VideoTrackSnapshot nextSnap;
        nextSnap.isFullscreen = isFs;
        nextSnap.videoHwnd    = targetWnd;

        if (!isFs && targetWnd && IsWindow(targetWnd)) {
            RECT rawVideo = { 0, 0, 0, 0 };
            bool gotRect  = false;

            if (targetKind == VWND_PIP_OR_PLAYER) {
                RECT cl = {};
                if (GetClientRect(targetWnd, &cl)) {
                    POINT tl = { cl.left, cl.top }, br = { cl.right, cl.bottom };
                    ClientToScreen(targetWnd, &tl);
                    ClientToScreen(targetWnd, &br);
                    rawVideo = { tl.x, tl.y, br.x, br.y };
                    gotRect  = (rawVideo.right - rawVideo.left > 120 && rawVideo.bottom - rawVideo.top > 80);
                }
                motionTracker.Reset();
            } else if (targetKind == VWND_BROWSER && targetIsForeground) {
                RECT rcWeb = GetWebViewportScreenRect(targetWnd);
                // 1. Try pixel-exact UIAutomation <video> / #movie_player <div> bounds!
                if (FindDomVideoRectUIA(pUia, pWalker, rcWeb, ov.wndRect, rawVideo)) {
                    gotRect = true;
                    motionTracker.Reset();
                } else {
                    // 2. Fallback to 160x90 real-time moving video pixel bounds ONLY if UIA didn't find it!
                    RECT motionRect = {};
                    if (motionTracker.Sample(targetWnd, rcWeb, ov.wndRect, motionRect)) {
                        rawVideo = motionRect;
                        gotRect  = true;
                    }
                }
            }

            if (gotRect) {
                if (!hasSmoothed ||
                    std::abs(rawVideo.left - smoothedRect.left) > 36 ||
                    std::abs(rawVideo.top  - smoothedRect.top)  > 36 ||
                    std::abs(rawVideo.right - smoothedRect.right) > 36 ||
                    std::abs(rawVideo.bottom - smoothedRect.bottom) > 36) {
                    smoothedRect = rawVideo;
                    hasSmoothed  = true;
                } else {
                    smoothedRect.left   = (smoothedRect.left   * 2 + rawVideo.left)   / 3;
                    smoothedRect.top    = (smoothedRect.top    * 2 + rawVideo.top)    / 3;
                    smoothedRect.right  = (smoothedRect.right  * 2 + rawVideo.right)  / 3;
                    smoothedRect.bottom = (smoothedRect.bottom * 2 + rawVideo.bottom) / 3;
                }
                nextSnap.hasVideo     = true;
                nextSnap.videoRect    = smoothedRect;
                nextSnap.hasPerimeter = CheckPerimeterRoom(smoothedRect, ov.catSize);
            } else {
                hasSmoothed = false;
            }
        } else {
            hasSmoothed = false;
            motionTracker.Reset();
        }

        {
            std::lock_guard<std::mutex> lk(s_snapMtx);
            s_snap = nextSnap;
        }

        for (int w = 0; w < 6 && !s_stopWorker.load(std::memory_order_relaxed); ++w) {
            Sleep(50);
        }
    }

    ReleaseThreadAudioMeter();
    if (pWalker) pWalker->Release();
    if (pUia) pUia->Release();
    if (SUCCEEDED(hrCo)) CoUninitialize();
}

void UpdateVideoTrackerOverlay(HWND mainWnd, int catSize, const RECT& windowRect) {
    std::lock_guard<std::mutex> lk(s_overlayMtx);
    s_overlay.mainWnd = mainWnd;
    s_overlay.catSize = std::max(32, catSize);
    s_overlay.wndRect = windowRect;
}

void InitVideoTracker() {
    if (s_workerThread.joinable()) return;
    s_stopWorker.store(false, std::memory_order_release);
    s_workerThread = std::thread(VideoTrackerThreadMain);
}

void ShutdownVideoTracker() {
    s_stopWorker.store(true, std::memory_order_release);
    if (s_workerThread.joinable()) s_workerThread.join();
}

VideoTrackSnapshot GetVideoTrackSnapshot() {
    std::lock_guard<std::mutex> lk(s_snapMtx);
    return s_snap;
}
