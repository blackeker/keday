// neko.cpp – Smooth 60 FPS physics, AI state machine, and behavior logic
#include "neko.h"
#include "render.h"
#include "audio.h"
#include "features.h"
#include "stage_host.h"
#include "video_tracker.h"
#include <dwmapi.h>
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include <cmath>
#include <algorithm>
#include <string>
#include <random>

static std::mt19937& GetRNG() {
    static std::mt19937 rng(std::random_device{}());
    return rng;
}

#ifndef __IAudioMeterInformation_INTERFACE_DEFINED__
#define __IAudioMeterInformation_INTERFACE_DEFINED__
DEFINE_GUID(IID_IAudioMeterInformation,
    0xC02216C6, 0x8C67, 0x4B5B, 0x9D,0x00,0xD0,0x08,0xE7,0x3E,0x00,0x64);
interface DECLSPEC_UUID("C02216C6-8C67-4B5B-9D00-D008E73E0064")
IAudioMeterInformation : public IUnknown {
public:
    virtual HRESULT STDMETHODCALLTYPE GetPeakValue(float* pfPeak) = 0;
    virtual HRESULT STDMETHODCALLTYPE GetMeteringChannelCount(UINT*) = 0;
    virtual HRESULT STDMETHODCALLTYPE GetChannelsPeakValues(UINT32, float*) = 0;
    virtual HRESULT STDMETHODCALLTYPE QueryHardwareSupport(DWORD*) = 0;
};
#ifdef __CRT_UUID_DECL
__CRT_UUID_DECL(IAudioMeterInformation,
    0xC02216C6,0x8C67,0x4B5B,0x9D,0x00,0xD0,0x08,0xE7,0x3E,0x00,0x64)
#endif
#endif

static const double GRAVITY_PX_S2 = 1450.0;
static const double BOUNCE        = -0.35;

static bool IsDesktopClass(HWND hwnd) {
    wchar_t cls[256];
    GetClassNameW(hwnd, cls, 256);
    std::wstring s(cls);
    return s == L"Progman" || s == L"WorkerW" || s == L"Shell_TrayWnd" || s == L"Shell_SecondaryTrayWnd";
}

#ifndef DWMWA_EXTENDED_FRAME_BOUNDS
#define DWMWA_EXTENDED_FRAME_BOUNDS 9
#endif
#ifndef DWMWA_CLOAKED
#define DWMWA_CLOAKED 14
#endif

// Cached visible desktop window borders (refreshed every 120ms so EnumWindows has 0 per-frame cost!)
static const std::vector<RECT>& GetCachedDesktopWindowRects() {
    static std::vector<RECT> s_rects;
    static ULONGLONG s_lastScanMs = 0;
    ULONGLONG nowMs = GetTickCount64();
    if (nowMs - s_lastScanMs < 120) return s_rects;
    s_lastScanMs = nowMs;
    s_rects.clear();

    EnumWindows([](HWND hwnd, LPARAM lp) -> BOOL {
        auto* out = reinterpret_cast<std::vector<RECT>*>(lp);
        if (out->size() >= 8) return FALSE;
        if (!IsWindowVisible(hwnd) || IsIconic(hwnd) || hwnd == g_hMainWnd) return TRUE;
        DWORD cloaked = 0;
        if (SUCCEEDED(DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &cloaked, sizeof(cloaked))) && cloaked != 0)
            return TRUE;
        LONG_PTR ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        if ((ex & WS_EX_TOOLWINDOW) && !(ex & WS_EX_APPWINDOW)) return TRUE;
        if (IsDesktopClass(hwnd)) return TRUE;

        RECT rc = {};
        if (FAILED(DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &rc, sizeof(rc)))) {
            if (!GetWindowRect(hwnd, &rc)) return TRUE;
        }
        int w = rc.right - rc.left;
        int h = rc.bottom - rc.top;
        if (w < 180 || h < 140) return TRUE;

        RECT wa = {};
        GetNekoMonitorBounds((rc.left + rc.right) / 2, (rc.top + rc.bottom) / 2, wa);
        // Skip maximized windows that cover the entire work area (no side edges or top ledge to climb!)
        if (rc.left <= wa.left + 8 && rc.right >= wa.right - 8 && rc.top <= wa.top + 8) return TRUE;

        out->push_back(rc);
        return TRUE;
    }, reinterpret_cast<LPARAM>(&s_rects));

    return s_rects;
}

bool IsStandingOnWindowLedge(int x, int y, int catSize, int& outLedgeY) {
    VideoTrackSnapshot vs = GetVideoTrackSnapshot();
    if (vs.hasVideo && vs.hasPerimeter) {
        int cx = x + catSize / 2;
        if (cx >= vs.videoRect.left - 8 && cx <= vs.videoRect.right + 8) {
            int catBottom = y + catSize;
            if (std::abs(catBottom - vs.videoRect.top) <= 6) {
                outLedgeY = vs.videoRect.top;
                return true;
            }
        }
    }

    int cx = x + catSize / 2;
    int catBottom = y + catSize;
    for (const RECT& rc : GetCachedDesktopWindowRects()) {
        if (cx >= rc.left - 6 && cx <= rc.right + 6 && std::abs(catBottom - rc.top) <= 6) {
            outLedgeY = rc.top;
            return true;
        }
    }
    return false;
}

bool IsSpanningWindowLedge(int x, int y, double stepY, int catSize, int& outLedgeY) {
    VideoTrackSnapshot vs = GetVideoTrackSnapshot();
    if (vs.hasVideo && vs.hasPerimeter) {
        int cx = x + catSize / 2;
        if (cx >= vs.videoRect.left - 8 && cx <= vs.videoRect.right + 8) {
            double prevBottom = y + catSize - stepY;
            double currBottom = y + catSize;
            if (prevBottom <= vs.videoRect.top + 6 && currBottom >= vs.videoRect.top - 8) {
                outLedgeY = vs.videoRect.top;
                return true;
            }
        }
    }

    int cx = x + catSize / 2;
    double prevBottom = y + catSize - stepY;
    double currBottom = y + catSize;
    for (const RECT& rc : GetCachedDesktopWindowRects()) {
        if (cx >= rc.left - 6 && cx <= rc.right + 6) {
            if (prevBottom <= rc.top + 6 && currBottom >= rc.top - 8) {
                outLedgeY = rc.top;
                return true;
            }
        }
    }
    return false;
}

// Detects if character is alongside the left or right vertical border of a <video> <div> or any visible window!
static bool IsNearWindowSideEdge(double x, double y, int catSize, int& outSide, int& outEdgeX, int& outWinTop) {
    VideoTrackSnapshot vs = GetVideoTrackSnapshot();
    if (vs.hasVideo && vs.hasPerimeter) {
        const RECT& vr = vs.videoRect;
        double cy = y + catSize * 0.65;
        if (cy >= vr.top + 8 && cy <= vr.bottom + 24) {
            if (std::abs((x + catSize) - vr.left) < 22.0) {
                outSide   = -1;
                outEdgeX  = vr.left - catSize - 2;
                outWinTop = vr.top;
                return true;
            }
            if (std::abs(x - vr.right) < 22.0) {
                outSide   = 1;
                outEdgeX  = vr.right + 2;
                outWinTop = vr.top;
                return true;
            }
        }
    }

    double cy = y + catSize * 0.65;
    double cx = x + catSize * 0.5;
    for (const RECT& rc : GetCachedDesktopWindowRects()) {
        if (rc.top < 24) continue; // Need room above window top to vault onto it!
        if (cy >= rc.top + 8 && cy <= rc.bottom + 14) {
            if (std::abs(cx - rc.left) < 26.0) {
                outSide   = -1; // Climbing LEFT edge of window (window is to our right / East)
                outEdgeX  = rc.left - (catSize * 62) / 100;
                outWinTop = rc.top;
                return true;
            }
            if (std::abs(cx - rc.right) < 26.0) {
                outSide   = 1;  // Climbing RIGHT edge of window (window is to our left / West)
                outEdgeX  = rc.right - (catSize * 38) / 100;
                outWinTop = rc.top;
                return true;
            }
        }
    }
    return false;
}

// Keep top-left (nx, ny) strictly OUTSIDE the <video> <div> with head/bubble clearance!
static void ClampOutsideVideoDiv(double& nx, double& ny, double& vx, double& vy, int catSize, const RECT& vr, const RECT& rw) {
    const int headPad = 34; // Keeps head + floating speech bubble below vr.bottom too!
    const int sidePad = 4;

    double forbidLeft   = (double)(vr.left   - catSize - sidePad);
    double forbidRight  = (double)(vr.right  + sidePad);
    double forbidTop    = (double)(vr.top    - catSize);
    double forbidBottom = (double)(vr.bottom + headPad);

    if (nx <= forbidLeft || nx >= forbidRight || ny <= forbidTop || ny >= forbidBottom) {
        return; // Already cleanly outside the <video> <div>!
    }

    bool canTop    = (forbidTop    >= rw.top - 28);
    bool canBottom = (forbidBottom <= rw.bottom - catSize + 12);
    bool canLeft   = (forbidLeft   >= rw.left - 16);
    bool canRight  = (forbidRight  <= rw.right - catSize + 16);

    double bestDist = 1e9;
    int bestSide = -1; // 0=Top, 1=Right, 2=Bottom, 3=Left

    if (canTop)    { double d = std::abs(ny - forbidTop);    if (d < bestDist) { bestDist = d; bestSide = 0; } }
    if (canRight)  { double d = std::abs(forbidRight - nx);  if (d < bestDist) { bestDist = d; bestSide = 1; } }
    if (canBottom) { double d = std::abs(forbidBottom - ny); if (d < bestDist) { bestDist = d; bestSide = 2; } }
    if (canLeft)   { double d = std::abs(nx - forbidLeft);   if (d < bestDist) { bestDist = d; bestSide = 3; } }

    if (bestSide == 0)      { ny = forbidTop;    if (vy > 0) vy = 0; }
    else if (bestSide == 1) { nx = forbidRight;  if (vx < 0) vx = 0; }
    else if (bestSide == 2) { ny = forbidBottom; if (vy < 0) vy = 0; }
    else if (bestSide == 3) { nx = forbidLeft;   if (vx > 0) vx = 0; }
}

// Pick a lively roam target RIGHT ALONG the perimeter of the active <video> <div>!
static void PickVideoPerimeterTarget(double& outX, double& outY, int catSize, const RECT& vr, const RECT& rw) {
    const int headPad = 36;
    double topY    = (double)(vr.top - catSize);
    double bottomY = (double)(vr.bottom + headPad);
    double leftX   = (double)(vr.left - catSize - 6);
    double rightX  = (double)(vr.right + 6);

    struct SideChoice { int kind; };
    std::vector<int> validSides;
    if (topY >= rw.top - 24)                  validSides.push_back(0); // Walk along TOP frame of video!
    if (rightX <= rw.right - catSize + 12)    validSides.push_back(1); // Walk/climb in RIGHT sidebar beside video!
    if (bottomY <= rw.bottom - catSize + 8)   validSides.push_back(2); // Walk below video (title/comments area)!
    if (leftX >= rw.left - 12)                validSides.push_back(3); // Walk in LEFT margin beside video!

    if (validSides.empty()) {
        outX = (double)rw.left + 20;
        outY = (double)(rw.bottom - catSize);
        return;
    }

    int side = validSides[std::uniform_int_distribution<int>(0, (int)validSides.size() - 1)(GetRNG())];
    int spanX = std::max(1, (int)(vr.right - vr.left - catSize));
    int spanY = std::max(1, (int)(vr.bottom - vr.top - catSize));
    double minX = (double)rw.left;
    double maxX = std::max(minX, (double)(rw.right - catSize));
    double minY = (double)rw.top;
    double maxY = std::max(minY, (double)(rw.bottom - catSize));

    if (side == 0) {
        outX = std::clamp((double)(vr.left + std::uniform_int_distribution<int>(0, spanX)(GetRNG())), minX, maxX);
        outY = topY;
    } else if (side == 1) {
        int extraW = std::max(1, (int)(rw.right - catSize - rightX));
        outX = rightX + std::uniform_int_distribution<int>(0, std::min(extraW, 140))(GetRNG());
        outY = std::clamp((double)(vr.top + std::uniform_int_distribution<int>(0, spanY)(GetRNG())), minY, maxY);
    } else if (side == 2) {
        outX = std::clamp((double)(vr.left + std::uniform_int_distribution<int>(0, spanX)(GetRNG())), minX, maxX);
        outY = std::min(maxY, bottomY + std::uniform_int_distribution<int>(0, 45)(GetRNG()));
    } else {
        int extraW = std::max(1, (int)(leftX - rw.left));
        outX = leftX - std::uniform_int_distribution<int>(0, std::min(extraW, 140))(GetRNG());
        outY = std::clamp((double)(vr.top + std::uniform_int_distribution<int>(0, spanY)(GetRNG())), minY, maxY);
    }
}

namespace {
struct ThreadAudioMeter {
    IMMDeviceEnumerator*    pEnum   = nullptr;
    IMMDevice*              pDevice = nullptr;
    IAudioMeterInformation* pMeter  = nullptr;

    void Release() {
        if (pMeter)  { pMeter->Release();  pMeter  = nullptr; }
        if (pDevice) { pDevice->Release(); pDevice = nullptr; }
        if (pEnum)   { pEnum->Release();   pEnum   = nullptr; }
    }
    ~ThreadAudioMeter() { Release(); }
};
thread_local ThreadAudioMeter tl_audioMeter;
} // namespace

void ReleaseThreadAudioMeter() {
    tl_audioMeter.Release();
}

float GetSystemAudioPeakVolume() {
    if (!tl_audioMeter.pEnum) {
        HRESULT hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), NULL,
                                      CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), (void**)&tl_audioMeter.pEnum);
        if (FAILED(hr)) { tl_audioMeter.pEnum = nullptr; return 0.0f; }
    }
    if (!tl_audioMeter.pDevice) {
        HRESULT hr = tl_audioMeter.pEnum->GetDefaultAudioEndpoint(eRender, eMultimedia, &tl_audioMeter.pDevice);
        if (FAILED(hr)) { tl_audioMeter.pDevice = nullptr; return 0.0f; }
    }
    if (!tl_audioMeter.pMeter) {
        HRESULT hr = tl_audioMeter.pDevice->Activate(__uuidof(IAudioMeterInformation),
                                                     CLSCTX_ALL, NULL, (void**)&tl_audioMeter.pMeter);
        if (FAILED(hr)) { tl_audioMeter.pMeter = nullptr; return 0.0f; }
    }

    float peak = 0.0f;
    HRESULT hr = tl_audioMeter.pMeter->GetPeakValue(&peak);
    if (FAILED(hr)) {
        if (tl_audioMeter.pMeter)  { tl_audioMeter.pMeter->Release();  tl_audioMeter.pMeter  = nullptr; }
        if (tl_audioMeter.pDevice) { tl_audioMeter.pDevice->Release(); tl_audioMeter.pDevice = nullptr; }
        return 0.0f;
    }
    return peak;
}

bool UpdateNekoLogic() {
    // ── True Sub-Microsecond QPC Delta-Time (60-120+ FPS Smooth!) ──
    static LARGE_INTEGER s_qpcFreq = {}, s_lastQpc = {};
    static double    s_logicTickAccum = 0.0;
    static double    s_frameStepAccum = 0.0;

    if (s_qpcFreq.QuadPart == 0) QueryPerformanceFrequency(&s_qpcFreq);
    LARGE_INTEGER nowQpc = {};
    QueryPerformanceCounter(&nowQpc);

    double dtSec = 0.008;
    if (s_lastQpc.QuadPart > 0) {
        dtSec = (double)(nowQpc.QuadPart - s_lastQpc.QuadPart) / (double)s_qpcFreq.QuadPart;
        if (dtSec > 0.05) dtSec = 0.05;
        if (dtSec < 0.001) dtSec = 0.001;
    }
    s_lastQpc = nowQpc;
    ULONGLONG currentTime = GetTickCount64();

    g_animTimeSec += dtSec;
    if (g_bounceEnergy > 0.001) {
        g_bounceEnergy *= std::exp(-5.0 * dtSec);
    } else {
        g_bounceEnergy = 0.0;
    }

    // 10 Hz sub-tick counter for AI state timers (idleTicks, feedTicks)
    bool logicSubTick = false;
    s_logicTickAccum += dtSec;
    if (s_logicTickAccum >= 0.10) {
        s_logicTickAccum -= 0.10;
        logicSubTick = true;
    }

    int catSize = BASE_CAT_SIZE * g_settings.size / 100;

    // ── Legacy click-through fallback (only when 3D WebView2 stage is not active) ──
    if (g_hMainWnd && !StageIsReady()) {
        LONG_PTR exStyle = GetWindowLongPtrW(g_hMainWnd, GWL_EXSTYLE);
        LONG_PTR ns      = exStyle;
        if (g_settings.clickThrough) {
            if (GetAsyncKeyState(VK_CONTROL) & 0x8000)
                ns &= ~WS_EX_TRANSPARENT;
            else
                ns |=  WS_EX_TRANSPARENT;
        } else {
            ns &= ~WS_EX_TRANSPARENT;
        }
        if (ns != exStyle) {
            SetWindowLongPtrW(g_hMainWnd, GWL_EXSTYLE, ns);
            SetWindowPos(g_hMainWnd, NULL, 0, 0, 0, 0,
                         SWP_NOMOVE|SWP_NOSIZE|SWP_NOZORDER|SWP_NOACTIVATE|SWP_FRAMECHANGED);
        }
    }

    // ── Typing speed & CODING trigger (edge-detected, throttled to 10 Hz) ────
    static ULONGLONG s_lastKeyCheck = 0;
    static ULONGLONG s_lastTypeTime = 0;
    static bool s_prevKeyDown[256]  = {};
    static int s_codingKeyAccum = 0;
    static int s_codingTicks = 0;
    if (currentTime - s_lastKeyCheck > 95) {
        s_lastKeyCheck = currentTime;
        int newPresses = 0;
        for (int k = 0x30; k <= 0x5A; ++k) {
            bool down = (GetAsyncKeyState(k) & 0x8000) != 0;
            if (down && !s_prevKeyDown[k]) newPresses++;
            s_prevKeyDown[k] = down;
        }
        const int extraKeys[3] = { VK_SPACE, VK_BACK, VK_RETURN };
        for (int k : extraKeys) {
            bool down = (GetAsyncKeyState(k) & 0x8000) != 0;
            if (down && !s_prevKeyDown[k]) newPresses++;
            s_prevKeyDown[k] = down;
        }
        if (newPresses > 0) {
            s_lastTypeTime = currentTime;
            for (int p = 0; p < std::min(newPresses, 4); ++p) AddKeyPress();
            s_codingKeyAccum += newPresses;
        }
        s_codingTicks++;
        if (s_codingTicks >= 15) {
            if (s_codingKeyAccum >= 6 && g_currentState != STATE_CODING &&
                g_currentState != STATE_EATING && g_currentState != STATE_AFFECTION &&
                g_currentState != STATE_SLEEPING &&
                !g_isDragging && !g_isFalling) {
                g_currentState      = STATE_CODING;
                g_currentFrameIndex = 0;
                g_idleTicks         = 0;
                g_happinessLevel    = std::min(100, g_happinessLevel + 2);
                ProgressQuest(L"wpm_100");
            }
            s_codingKeyAccum = 0;
            s_codingTicks = 0;
        }
        if (g_currentState == STATE_CODING && s_lastTypeTime > 0 && (currentTime - s_lastTypeTime) > 4000) {
            g_currentState = STATE_IDLE;
            g_idleTicks    = 0;
        }
    }

    // ── 3D Arena Fight Mode Pause + Live Desktop Key Controls (J/K/L/U) ──
    if (g_isFighting) {
        static bool s_prevFightKeys[4] = { false, false, false, false };
        static double s_fightTickAccum = 0.0;
        const int vks[4] = { 'J', 'K', 'L', 'U' };
        const wchar_t* cmds[4] = { L"jab", L"kick", L"guard", L"ult" };
        bool modHeld = (GetAsyncKeyState(VK_CONTROL) & 0x8000) || (GetAsyncKeyState(VK_MENU) & 0x8000);
        if (!modHeld) {
            for (int i = 0; i < 4; ++i) {
                bool down = (GetAsyncKeyState(vks[i]) & 0x8000) != 0;
                if (down && !s_prevFightKeys[i]) {
                    StagePostStateJson(std::wstring(L"{\"type\":\"fightInput\",\"cmd\":\"") + cmds[i] + L"\"}");
                }
                s_prevFightKeys[i] = down;
            }
        }
        s_fightTickAccum += dtSec * 60.0;
        int dec = (int)s_fightTickAccum;
        if (dec > 0) {
            s_fightTickAccum -= dec;
            g_fightTicks -= dec;
        }
        if (g_fightTicks <= 0) {
            g_isFighting        = false;
            g_fightOpponent     = L"";
            g_fightHeroOverride = L"";
            g_instantKoTest     = false;
            g_idleTicks         = 0;
            s_fightTickAccum    = 0.0;
        }
        return true;
    }

    // ── WASAPI Real-Time Music Beat Sync (15 Hz smooth) ──────
    static ULONGLONG s_lastAudioPoll = 0;
    static int s_musicActiveTicks = 0;
    if (g_settings.musicMode && !g_soundPlaying.load(std::memory_order_relaxed)) {
        if (currentTime - s_lastAudioPoll >= 65) {
            s_lastAudioPoll = currentTime;
            float rawPeak = GetSystemAudioPeakVolume();
            g_audioPeak = g_audioPeak * 0.45f + rawPeak * 0.55f;
            if (g_audioPeak > 0.045f) {
                s_musicActiveTicks = std::min(30, s_musicActiveTicks + 2);
                if (s_musicActiveTicks >= 6 && g_pomodoroMode != 1 &&
                    g_currentState == STATE_IDLE && !g_isDragging && !g_isFalling && !g_isWanderActive) {
                    g_currentState = STATE_DANCING;
                    g_idleTicks = 0;
                }
            } else {
                s_musicActiveTicks = std::max(0, s_musicActiveTicks - 1);
                if (s_musicActiveTicks == 0 && g_currentState == STATE_DANCING) {
                    g_currentState = STATE_IDLE;
                }
            }
        }
    } else {
        g_audioPeak *= (float)std::exp(-8.0 * dtSec);
        if (g_audioPeak < 0.005f) g_audioPeak = 0.0f;
        if (g_currentState == STATE_DANCING && !g_settings.musicMode) {
            g_currentState = STATE_IDLE;
        }
    }

    // ── Features (throttled; background clipboard polling disabled for privacy) ──
    if (logicSubTick && g_currentState != STATE_SLEEPING) {
        UpdateFeatures(g_nekoX, g_nekoY, catSize);
        CheckBreakReminder(g_hMainWnd);
    }

    // ── Particles update (60 FPS smooth) ──────────────────────
    for (auto it = g_particles.begin(); it != g_particles.end(); ) {
        it->x += it->vx * (dtSec * 60.0);
        it->y += it->vy * (dtSec * 60.0);
        it->vy -= 0.04 * (dtSec * 60.0);
        if (logicSubTick) it->life--;
        if (it->life <= 0) it = g_particles.erase(it);
        else ++it;
    }

    // ── Feeding animation (60 FPS smooth) ─────────────────────
    if (g_isFeeding) {
        g_fishY += 95.0 * dtSec;
        int fishTargetY = catSize / 2;
        if (g_fishY >= fishTargetY) {
            g_isFeeding = false;
            g_fishY     = 0;
            g_currentState      = STATE_EATING;
            g_currentFrameIndex = 0;
            g_feedTicks         = 90;
            g_happinessLevel    = std::min(100, g_happinessLevel + 10);
            g_bounceEnergy      = 0.85;
            SpawnHearts((double)(catSize / 2), 20.0, 5);
            ProgressQuest(L"feed_3");
        }
    }

    if (logicSubTick && g_feedTicks > 0) {
        g_feedTicks--;
        if (g_feedTicks == 0 && g_currentState == STATE_EATING) {
            g_currentState      = STATE_IDLE;
            g_currentFrameIndex = 0;
        }
    }

    if (logicSubTick && g_affectionTicks > 0) {
        g_affectionTicks--;
        if (g_affectionTicks == 0 && g_currentState == STATE_AFFECTION) {
            g_currentState      = STATE_IDLE;
            g_currentFrameIndex = 0;
        }
    }

    if (logicSubTick && g_sleepTicks > 0) {
        g_sleepTicks--;
        if (g_sleepTicks == 0 && g_currentState == STATE_SLEEPING) {
            g_isBedWaking       = false;
            g_currentState      = STATE_IDLE;
            g_currentFrameIndex = 0;
        }
    }

    if (((g_currentState == STATE_EATING && g_feedTicks > 0) ||
         (g_currentState == STATE_AFFECTION && g_affectionTicks > 0) ||
         (g_currentState == STATE_SLEEPING && g_sleepTicks != 0)) && !g_isDragging) {
        g_smoothVelX *= std::exp(-12.0 * dtSec);
        g_smoothVelY *= std::exp(-12.0 * dtSec);
        return true;
    }

    // ── Dragging physics (60 FPS) ─────────────────────────────
    if (g_isDragging) {
        POINT cur;
        GetCursorPos(&cur);
        double instVx = (cur.x - g_lastMousePos.x) / std::max(dtSec, 0.008);
        double instVy = (cur.y - g_lastMousePos.y) / std::max(dtSec, 0.008);
        g_velocityX = g_velocityX * 0.6 + instVx * 0.4;
        g_velocityY = g_velocityY * 0.6 + instVy * 0.4;
        g_smoothVelX = g_velocityX * 0.05;
        g_smoothVelY = g_velocityY * 0.05;
        g_lastMousePos = cur;

        s_frameStepAccum += dtSec;
        if (s_frameStepAccum >= 0.11) {
            s_frameStepAccum = 0.0;
            g_currentFrameIndex = (g_currentFrameIndex + 1) % 6;
        }
        return true;
    }

    // ── Falling & Throw Physics (60 FPS smooth pixels/sec) ────
    if (g_isFalling) {
        g_velocityY += GRAVITY_PX_S2 * dtSec;
        double stepX = g_velocityX * dtSec;
        double stepY = g_velocityY * dtSec;

        int  ledgeY = 0;
        double nextX = g_nekoX + stepX;
        double nextY = g_nekoY + stepY;
        bool hitLedge = (g_velocityY > 0) &&
                        IsSpanningWindowLedge((int)nextX, (int)nextY, stepY, catSize, ledgeY);
        RECT rWork;
        GetNekoMonitorBounds((int)(nextX + catSize * 0.5), (int)(nextY + catSize * 0.5), rWork);
        int floorY = rWork.bottom - catSize;

        g_nekoX = nextX;
        g_nekoY = nextY;

        if (g_nekoX < rWork.left) {
            g_nekoX = rWork.left;
            g_velocityX = -g_velocityX * 0.5;
        }
        if (g_nekoX > rWork.right - catSize) {
            g_nekoX = rWork.right - catSize;
            g_velocityX = -g_velocityX * 0.5;
        }

        if (hitLedge) {
            g_nekoY     = ledgeY - catSize;
            g_velocityY = g_velocityY * BOUNCE;
            g_velocityX *= 0.72;
            g_bounceEnergy = std::min(1.0, std::abs(g_velocityY) / 450.0);
            if (std::abs(g_velocityY) < 95.0) {
                g_isFalling = false;
                g_velocityX = 0;
                g_velocityY = 0;
            }
        } else if (g_nekoY >= floorY) {
            g_nekoY     = floorY;
            g_velocityY = g_velocityY * BOUNCE;
            g_velocityX *= 0.75;
            g_bounceEnergy = std::min(1.0, std::abs(g_velocityY) / 450.0);
            if (std::abs(g_velocityY) < 95.0) {
                g_isFalling = false;
                g_velocityX = 0;
                g_velocityY = 0;
            }
        }

        g_smoothVelX = g_velocityX;
        g_smoothVelY = g_velocityY;
        g_currentState = g_isFalling ? STATE_ALERT : STATE_IDLE;
        return true;
    }

    // ── Screen bounds & surface check ─────────────────────────
    RECT rWork;
    GetNekoMonitorBounds((int)(g_nekoX + catSize * 0.5), (int)(g_nekoY + catSize * 0.5), rWork);
    int screenLeft   = rWork.left;
    int screenTop    = rWork.top;
    int screenRight  = rWork.right;
    int screenBottom = rWork.bottom;

    // ── 4-Phase Parkour Window Climb & Top-Ledge Mantle Vault ──
    static double s_mantleStartX = 0.0, s_mantleStartY = 0.0;
    static double s_mantleEndX   = 0.0, s_mantleEndY   = 0.0;
    if (g_currentState == STATE_CLIMB_MANTLE_E || g_currentState == STATE_CLIMB_MANTLE_W) {
        g_climbPhase += dtSec / 0.56; // Smooth 0.56s top-corner parkour vault!
        double u = std::min(1.0, g_climbPhase);
        double smoothU = u * u * (3.0 - 2.0 * u);
        double arcLift = std::sin(u * 3.14159265) * 18.0; // Hop arc over the corner!
        g_nekoX = s_mantleStartX + (s_mantleEndX - s_mantleStartX) * smoothU;
        g_nekoY = s_mantleStartY + (s_mantleEndY - s_mantleStartY) * smoothU - arcLift;
        g_smoothVelX = 0.0;
        g_smoothVelY = 0.0;
        if (u >= 1.0) {
            g_nekoX          = s_mantleEndX;
            g_nekoY          = s_mantleEndY;
            g_climbPhase     = 0.0;
            g_bounceEnergy   = 0.45;
            g_currentState   = STATE_IDLE;
            g_isWanderActive = false;
            g_idleTicks      = 0;
        }
        return true;
    }

    if (g_currentState == STATE_SCRATCH_WALL_E || g_currentState == STATE_SCRATCH_WALL_W) {
        int climbSide = 0, edgeX = 0, winTop = 0;
        if (IsNearWindowSideEdge(g_nekoX, g_nekoY, catSize, climbSide, edgeX, winTop)) {
            g_nekoX += (edgeX - g_nekoX) * std::min(1.0, dtSec * 16.0);
            g_climbPhase += dtSec * (3.6 + g_settings.speed * 0.08);
            // Natural hand-over-hand pull-up surge rhythm instead of robotic constant speed!
            double s = std::sin(g_climbPhase * 2.0);
            double pullSurge = 0.44 + 0.86 * (s * s);
            double climbSpd = (82.0 + g_settings.speed * 3.4) * pullSurge;
            g_nekoY -= climbSpd * dtSec;
            g_smoothVelX = 0.0;
            g_smoothVelY = -climbSpd;
            if (g_nekoY <= winTop - (catSize * 46) / 100) {
                // Reached top window corner -> launch Ledge-Grab & Mantle Vault!
                s_mantleStartX = g_nekoX;
                s_mantleStartY = g_nekoY;
                s_mantleEndX   = edgeX + ((climbSide < 0) ? 28.0 : -28.0);
                s_mantleEndY   = (double)(winTop - catSize);
                g_climbPhase   = 0.0;
                g_currentState = (climbSide < 0) ? STATE_CLIMB_MANTLE_E : STATE_CLIMB_MANTLE_W;
            }
            return true;
        } else {
            g_climbPhase   = 0.0;
            g_currentState = STATE_IDLE;
        }
    }

    int  ledgeY2 = 0;
    bool onLedge = IsStandingOnWindowLedge((int)g_nekoX, (int)g_nekoY, catSize, ledgeY2);
    bool onFloor = (g_nekoY >= screenBottom - catSize - 3);

    POINT mousePos = {};
    GetCursorPos(&mousePos);

    // Trigger window-edge climbing when wandering OR moving upward alongside any window border!
    {
        bool cursorAbove = g_settings.followMouse && (mousePos.y < (int)g_nekoY - 20);
        if (g_isWanderActive || cursorAbove) {
            int climbSide = 0, edgeX = 0, winTop = 0;
            if (IsNearWindowSideEdge(g_nekoX, g_nekoY, catSize, climbSide, edgeX, winTop) &&
                g_nekoY > winTop - catSize + 24) {
                if (cursorAbove || (logicSubTick && std::uniform_int_distribution<int>(0, 1)(GetRNG()) == 0)) {
                    g_climbPhase     = 0.0;
                    g_currentState   = (climbSide < 0) ? STATE_SCRATCH_WALL_E : STATE_SCRATCH_WALL_W;
                    g_isWanderActive = false;
                    g_idleTicks      = 0;
                    return true;
                }
            }
        }
    }

    if (!g_settings.followMouse && !g_isWanderActive && !onLedge && !onFloor) {
        g_isFalling = true;
        g_velocityX = 0.0;
        g_velocityY = 20.0;
        return true;
    }

    // ── Smooth 60 FPS Pursuit / Autonomous Roaming ─────────────
    static POINT s_prevMouse = { -1, -1 };
    static int   s_mouseStillTicks = 0;
    if (logicSubTick) {
        if (std::abs(mousePos.x - s_prevMouse.x) > 8 || std::abs(mousePos.y - s_prevMouse.y) > 8) {
            s_prevMouse = mousePos;
            s_mouseStillTicks = 0;
            if (g_settings.followMouse) g_isWanderActive = false; // Resume following when user moves mouse
        } else {
            s_mouseStillTicks++;
        }
    }

    double nekoCenterX = g_nekoX + catSize * 0.5;
    double nekoCenterY = g_nekoY + catSize * 0.5;

    VideoTrackSnapshot vidSnap = GetVideoTrackSnapshot();
    bool guardVideoDiv = (vidSnap.hasVideo && vidSnap.hasPerimeter);
    if (guardVideoDiv) {
        ClampOutsideVideoDiv(g_nekoX, g_nekoY, g_smoothVelX, g_smoothVelY, catSize, vidSnap.videoRect, rWork);
        nekoCenterX = g_nekoX + catSize * 0.5;
        nekoCenterY = g_nekoY + catSize * 0.5;
    }

    // Anchor companion calmly at their 3D Study Desk during Pomodoro Work Focus!
    if (g_pomodoroMode == 1 && !g_isDragging && !g_isFalling) {
        g_isWanderActive = false;
        g_smoothVelX *= std::exp(-12.0 * dtSec);
        g_smoothVelY *= std::exp(-12.0 * dtSec);
        if (g_currentState >= STATE_N && g_currentState <= STATE_NW) {
            g_currentState = STATE_IDLE;
        }
        return true;
    }

    bool shouldFollow = g_settings.followMouse;
    bool mouseIsIdle = (!shouldFollow || s_mouseStillTicks > 45);
    if (mouseIsIdle) {
        if (!g_isWanderActive && logicSubTick) {
            // Calm Steam-grade autonomous strolling: wait ~30-35s before gently walking to a new spot!
            int minWaitTicks = guardVideoDiv ? 180 : 280;
            if (g_idleTicks > minWaitTicks && std::uniform_int_distribution<int>(0, 24)(GetRNG()) == 0) {
                g_isWanderActive = true;
                g_currentState = STATE_IDLE;
                if (guardVideoDiv) {
                    PickVideoPerimeterTarget(g_wanderTargetX, g_wanderTargetY, catSize, vidSnap.videoRect, rWork);
                } else {
                    int rangeX = std::max(1, screenRight - screenLeft - catSize);
                    g_wanderTargetX = screenLeft + std::uniform_int_distribution<int>(0, rangeX - 1)(GetRNG());
                    g_wanderTargetY = onLedge ? (double)(ledgeY2 - catSize) : (double)(screenBottom - catSize);
                }
            }
        }
        if (g_isWanderActive) shouldFollow = true;
        else if (s_mouseStillTicks > 45) shouldFollow = false;
    }

    // Stop comfortably slightly beside cursor so we don't block what the user clicks!
    double targetTopLeftX = g_isWanderActive ? g_wanderTargetX : ((double)mousePos.x + 28.0 - catSize * 0.5);
    double targetTopLeftY = g_isWanderActive ? g_wanderTargetY : ((double)mousePos.y + 18.0 - catSize * 0.5);
    if (shouldFollow && guardVideoDiv) {
        double dummyVx = 0, dummyVy = 0;
        ClampOutsideVideoDiv(targetTopLeftX, targetTopLeftY, dummyVx, dummyVy, catSize, vidSnap.videoRect, rWork);

        // Corner-routing: if walking to target would cut through the <video> <div>, route via nearest outer corner!
        double midX = (g_nekoX + targetTopLeftX) * 0.5;
        double midY = (g_nekoY + targetTopLeftY) * 0.5;
        if (midX > vidSnap.videoRect.left - catSize && midX < vidSnap.videoRect.right &&
            midY > vidSnap.videoRect.top  - catSize && midY < vidSnap.videoRect.bottom + 32) {
            double cRight = (double)(vidSnap.videoRect.right + 8);
            double cLeft  = (double)(vidSnap.videoRect.left - catSize - 8);
            double cTop   = (double)(vidSnap.videoRect.top - catSize);
            double cBot   = (double)(vidSnap.videoRect.bottom + 36);
            bool goRight  = (cRight <= rWork.right - catSize + 12) &&
                            (std::abs(g_nekoX - cRight) <= std::abs(g_nekoX - cLeft) || cLeft < rWork.left - 12);
            bool goTop    = (cTop >= rWork.top - 24) &&
                            (std::abs(g_nekoY - cTop) <= std::abs(g_nekoY - cBot) || cBot > rWork.bottom - catSize + 8);
            targetTopLeftX = goRight ? cRight : cLeft;
            targetTopLeftY = goTop   ? cTop   : cBot;
        }
    }
    double targetX = shouldFollow ? (targetTopLeftX + catSize * 0.5) : nekoCenterX;
    double targetY = shouldFollow ? (targetTopLeftY + catSize * 0.5) : nekoCenterY;

    double dx       = targetX - nekoCenterX;
    double dy       = targetY - nekoCenterY;
    double distance = std::sqrt(dx * dx + dy * dy);

    if (g_isWanderActive && distance < 14.0) {
        g_isWanderActive = false;
        g_idleTicks      = 0;
        shouldFollow     = false;
    }

    if (!shouldFollow || distance < 16.0) {
        // Smooth velocity deceleration to rest
        g_smoothVelX *= std::exp(-12.0 * dtSec);
        g_smoothVelY *= std::exp(-12.0 * dtSec);

        if (g_currentState >= STATE_N && g_currentState <= STATE_NW) {
            g_currentState      = STATE_IDLE;
            g_currentFrameIndex = 0;
        }

        if (logicSubTick) {
            g_idleTicks++;
            if (g_idleTicks > 950) {
                // After resting peacefully for ~40s, wake up and take a calm stroll!
                g_idleTicks = 0;
                g_currentState = STATE_IDLE;
                g_isWanderActive = true;
                if (guardVideoDiv) {
                    PickVideoPerimeterTarget(g_wanderTargetX, g_wanderTargetY, catSize, vidSnap.videoRect, rWork);
                } else {
                    int rangeX = std::max(1, screenRight - screenLeft - catSize);
                    g_wanderTargetX = screenLeft + std::uniform_int_distribution<int>(0, rangeX - 1)(GetRNG());
                    g_wanderTargetY = (double)(screenBottom - catSize);
                }
            } else if (g_idleTicks > 550 && g_currentState == STATE_IDLE) {
                // After ~55s of quiet standing, sit down peacefully on cushion (never random coding/dancing!)
                bool isHuman = IsHumanoidCharacter(g_settings.character);
                g_currentState = isHuman ? STATE_TIRED : STATE_BOX;
                g_currentFrameIndex = 0;
            }
        }
    } else {
        g_idleTicks = 0;

        // Relaxed stroll speed when wandering on her own; smooth S-curve arrival ramp within 105px!
        double maxSpeedPxSec = (55.0 + g_settings.speed * 17.0) * (g_isWanderActive ? 0.52 : 1.0);
        double uArr          = std::clamp(distance / 105.0, 0.0, 1.0);
        double arriveFactor  = uArr * uArr * (3.0 - 2.0 * uArr);
        double desiredSpeed  = maxSpeedPxSec * std::max(0.18, arriveFactor);
        double desVx         = (dx / distance) * desiredSpeed;
        double desVy         = (dy / distance) * desiredSpeed;

        double smoothRate = 1.0 - std::exp(-11.0 * dtSec);
        g_smoothVelX += (desVx - g_smoothVelX) * smoothRate;
        g_smoothVelY += (desVy - g_smoothVelY) * smoothRate;

        g_nekoX += g_smoothVelX * dtSec;
        g_nekoY += g_smoothVelY * dtSec;
        if (guardVideoDiv) {
            ClampOutsideVideoDiv(g_nekoX, g_nekoY, g_smoothVelX, g_smoothVelY, catSize, vidSnap.videoRect, rWork);
        }
        g_walkPhase += std::hypot(g_smoothVelX, g_smoothVelY) * dtSec * 0.048;

        double angle = std::atan2(g_smoothVelY, g_smoothVelX) * 180.0 / 3.14159265;
        NekoState next = STATE_E;
        if      (angle >= -22.5  && angle <  22.5)  next = STATE_E;
        else if (angle >=  22.5  && angle <  67.5)  next = STATE_SE;
        else if (angle >=  67.5  && angle < 112.5)  next = STATE_S;
        else if (angle >= 112.5  && angle < 157.5)  next = STATE_SW;
        else if (angle >= 157.5  || angle < -157.5) next = STATE_W;
        else if (angle >= -157.5 && angle < -112.5) next = STATE_NW;
        else if (angle >= -112.5 && angle <  -67.5) next = STATE_N;
        else if (angle >=  -67.5 && angle <  -22.5) next = STATE_NE;
        g_currentState = next;

        if (g_nekoX < screenLeft)              g_nekoX = screenLeft;
        if (g_nekoY < screenTop)               g_nekoY = screenTop;
        if (g_nekoX > screenRight  - catSize)  g_nekoX = screenRight  - catSize;
        if (g_nekoY > screenBottom - catSize)  g_nekoY = screenBottom - catSize;
    }

    // ── Zzz particles while sleeping ──────────────────────────
    if (logicSubTick && g_currentState == STATE_SLEEPING &&
        std::uniform_int_distribution<int>(0, 14)(GetRNG()) == 0) {
        SpawnHearts(catSize / 2.0, 20.0, 1, L'Z');
    }

    // ── Happiness decay ───────────────────────────────────────
    if (logicSubTick) {
        static int s_happTimer = 0;
        if (++s_happTimer >= 300) {
            g_happinessLevel = std::max(0, g_happinessLevel - 1);
            s_happTimer = 0;
        }
    }

    // ── Lightweight frame counter (for smooth state animation rhythm) ──
    bool isRunning = (g_currentState >= STATE_N && g_currentState <= STATE_NW);
    double smoothSpeed = std::hypot(g_smoothVelX, g_smoothVelY);
    double speedRatio = isRunning ? std::clamp(smoothSpeed / 260.0, 0.55, 1.85) : 1.0;
    double framePeriod = isRunning ? (0.055 / speedRatio) :
                         (g_isDragging ? 0.11 :
                         (g_currentState == STATE_IDLE ? 0.18 : 0.14));

    s_frameStepAccum += dtSec;
    if (s_frameStepAccum >= framePeriod) {
        s_frameStepAccum -= framePeriod;
        if (s_frameStepAccum > framePeriod) s_frameStepAccum = 0.0;
        g_currentFrameIndex = (g_currentFrameIndex + 1) % 12;
    }

    return true;
}
