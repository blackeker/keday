// SoraMate v4.1 — Native Linux Host (GTK3 + WebKit2GTK + Loopback Asset Server)
// Reuses 100% of assets/stage/* and assets/ui/settings.html via a WebView2-compatible JS bridge.

#include <gtk/gtk.h>
#include <gdk/gdk.h>
#include <webkit2/webkit2.h>

#ifdef HAVE_APPINDICATOR
#include <libayatana-appindicator/app-indicator.h>
#endif

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <functional>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

namespace fs = std::filesystem;

// ── State & Config ────────────────────────────────────────────────────────────
struct LinuxConfig {
    std::string character = "rias_gremory";
    std::string language = "tr";
    std::string customTintHex = "";
    bool isDarkMode = true;
    bool alwaysOnTop = true;
    bool followMouse = true;
    bool showShadow = true;
    bool clickThrough = false;
    bool ecchiMode = false;
    bool timeLighting = true;
    bool musicMode = false;
    bool firstRunDone = true;
    int speed = 10;
    int size = 120;
    int opacity = 100;
    int volume = 50;
    int weatherMode = 0;
    int customAccMask = 0;
    int cameraPreset = 0;
    int coins = 250;
    int happiness = 90;
    int bondLevel = 1;
    int bondXp = 0;
    int unlockedItemsMask = 0;
    int activeAura = 0;
    int activeGear = 0;
    bool royalBedEnabled = true;
    int pomodoroWorkMin = 25;
    int pomodoroBreakMin = 5;
    int pomodoroSessions = 0;
    int posX = -1;
    int posY = -1;
};

struct RuntimeState {
    std::string nekoState = "idle";
    bool isDragging = false;
    bool isFalling = false;
    bool isFastRun = false;
    double vx = 0.0;
    double vy = 0.0;
    int foodIdx = 0;
    int eatAnimIdx = -1;
    int affectionIdx = 0;
    int sleepIdx = 0;
    int activeToy = 0;
    bool isFighting = false;
    std::string fightOpponent = "miku_3d";
    int forcedKoIdx = -1;
    bool instantKo = false;
    int pomodoroMode = 0; // 0=off, 1=work, 2=break
    bool pomodoroPaused = false;
    int pomodoroRemainSec = 1500;
    double actionTimer = 0.0;
    double wanderTimer = 3.5;
    double targetX = 0.0;
    double targetY = 0.0;
    double curX = 200.0;
    double curY = 200.0;
    std::string bubbleText = "";
    double bubbleTimer = 0.0;
};

static LinuxConfig g_cfg;
static RuntimeState g_rt;
static fs::path g_assetsDir;
static fs::path g_configPath;
static fs::path g_customModelsDir;
static uint16_t g_httpPort = 0;
static std::atomic<bool> g_running{true};

static GtkWidget* g_stageWin = nullptr;
static WebKitWebView* g_stageWeb = nullptr;
static GtkWidget* g_uiWin = nullptr;
static WebKitWebView* g_uiWeb = nullptr;
static bool g_stageReady = false;
static bool g_uiReady = false;

// ── Minimal Helpers ───────────────────────────────────────────────────────────
static std::string EscapeJson(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (unsigned char c : s) {
        switch (c) {
            case '"':  out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                    out += buf;
                } else {
                    out.push_back(static_cast<char>(c));
                }
        }
    }
    return out;
}

static std::string JsonGetStr(const std::string& json, const std::string& key, const std::string& def = "") {
    std::string pat = "\"" + key + "\"";
    size_t pos = json.find(pat);
    if (pos == std::string::npos) return def;
    pos = json.find(':', pos + pat.size());
    if (pos == std::string::npos) return def;
    pos = json.find_first_not_of(" \t\r\n", pos + 1);
    if (pos == std::string::npos || json[pos] != '"') return def;
    std::string res;
    for (size_t i = pos + 1; i < json.size(); ++i) {
        if (json[i] == '\\' && i + 1 < json.size()) {
            char nxt = json[++i];
            if (nxt == 'n') res.push_back('\n');
            else if (nxt == 'r') res.push_back('\r');
            else if (nxt == 't') res.push_back('\t');
            else res.push_back(nxt);
        } else if (json[i] == '"') {
            return res;
        } else {
            res.push_back(json[i]);
        }
    }
    return def;
}

static bool JsonHasKey(const std::string& json, const std::string& key) {
    return json.find("\"" + key + "\"") != std::string::npos;
}

static bool JsonGetBool(const std::string& json, const std::string& key, bool def = false) {
    std::string pat = "\"" + key + "\"";
    size_t pos = json.find(pat);
    if (pos == std::string::npos) return def;
    pos = json.find(':', pos + pat.size());
    if (pos == std::string::npos) return def;
    pos = json.find_first_not_of(" \t\r\n", pos + 1);
    if (pos == std::string::npos) return def;
    if (json.compare(pos, 4, "true") == 0) return true;
    if (json.compare(pos, 5, "false") == 0) return false;
    return def;
}

static int JsonGetInt(const std::string& json, const std::string& key, int def = 0) {
    std::string pat = "\"" + key + "\"";
    size_t pos = json.find(pat);
    if (pos == std::string::npos) return def;
    pos = json.find(':', pos + pat.size());
    if (pos == std::string::npos) return def;
    pos = json.find_first_not_of(" \t\r\n", pos + 1);
    if (pos == std::string::npos) return def;
    try {
        return std::stoi(json.substr(pos));
    } catch (...) {
        return def;
    }
}

static std::string UrlDecode(const std::string& in) {
    std::string out;
    out.reserve(in.size());
    for (size_t i = 0; i < in.size(); ++i) {
        if (in[i] == '%' && i + 2 < in.size()) {
            int v = 0;
            if (std::sscanf(in.substr(i + 1, 2).c_str(), "%x", &v) == 1) {
                out.push_back(static_cast<char>(v));
                i += 2;
                continue;
            }
        } else if (in[i] == '+') {
            out.push_back(' ');
            continue;
        }
        out.push_back(in[i]);
    }
    return out;
}

static std::vector<uint8_t> Base64Decode(const std::string& in) {
    static const int T[256] = {
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,62,-1,-1,-1,63,52,53,54,55,56,57,58,59,60,61,-1,-1,-1,-1,-1,-1,
        -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,-1,-1,-1,-1,-1,
        -1,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,
        -1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1
    };
    std::vector<uint8_t> out;
    int val = 0, valb = -8;
    for (unsigned char c : in) {
        if (T[c] == -1) continue;
        val = (val << 6) + T[c];
        valb += 6;
        if (valb >= 0) {
            out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
            valb -= 8;
        }
    }
    return out;
}

// ── Config Load / Save ────────────────────────────────────────────────────────
static void InitPaths() {
    char exeBuf[4096] = {0};
    ssize_t n = readlink("/proc/self/exe", exeBuf, sizeof(exeBuf) - 1);
    fs::path exeDir = (n > 0) ? fs::path(exeBuf).parent_path() : fs::current_path();

    for (const auto& cand : {exeDir / "assets", fs::current_path() / "assets", exeDir.parent_path() / "assets"}) {
        if (fs::exists(cand / "stage" / "stage.html")) {
            g_assetsDir = fs::weakly_canonical(cand);
            break;
        }
    }
    if (g_assetsDir.empty()) g_assetsDir = fs::current_path() / "assets";

    const char* xdg = std::getenv("XDG_CONFIG_HOME");
    const char* home = std::getenv("HOME");
    fs::path cfgRoot = (xdg && *xdg) ? fs::path(xdg) : (fs::path(home ? home : ".") / ".config");
    fs::path appDir = cfgRoot / "SoraMate";
    std::error_code ec;
    fs::create_directories(appDir, ec);
    g_configPath = appDir / "settings.ini";
    g_customModelsDir = appDir / "custom_models";
    fs::create_directories(g_customModelsDir, ec);
}

static void LoadConfig() {
    std::ifstream in(g_configPath);
    if (!in) return;
    std::string line;
    while (std::getline(in, line)) {
        size_t eq = line.find('=');
        if (eq == std::string::npos) continue;
        std::string k = line.substr(0, eq);
        std::string v = line.substr(eq + 1);
        if (!v.empty() && v.back() == '\r') v.pop_back();
        auto toInt = [&](int d) { try { return std::stoi(v); } catch (...) { return d; } };
        if (k == "character") g_cfg.character = v;
        else if (k == "language") g_cfg.language = v;
        else if (k == "customTintHex") g_cfg.customTintHex = v;
        else if (k == "isDarkMode") g_cfg.isDarkMode = toInt(1) != 0;
        else if (k == "alwaysOnTop") g_cfg.alwaysOnTop = toInt(1) != 0;
        else if (k == "followMouse") g_cfg.followMouse = toInt(1) != 0;
        else if (k == "showShadow") g_cfg.showShadow = toInt(1) != 0;
        else if (k == "clickThrough") g_cfg.clickThrough = toInt(0) != 0;
        else if (k == "ecchiMode") g_cfg.ecchiMode = toInt(0) != 0;
        else if (k == "timeLighting") g_cfg.timeLighting = toInt(1) != 0;
        else if (k == "musicMode") g_cfg.musicMode = toInt(0) != 0;
        else if (k == "speed") g_cfg.speed = std::clamp(toInt(10), 1, 30);
        else if (k == "size") g_cfg.size = std::clamp(toInt(120), 50, 300);
        else if (k == "opacity") g_cfg.opacity = std::clamp(toInt(100), 15, 100);
        else if (k == "volume") g_cfg.volume = std::clamp(toInt(50), 0, 100);
        else if (k == "weatherMode") g_cfg.weatherMode = toInt(0);
        else if (k == "customAccMask") g_cfg.customAccMask = toInt(0);
        else if (k == "cameraPreset") g_cfg.cameraPreset = toInt(0);
        else if (k == "coins") g_cfg.coins = toInt(250);
        else if (k == "happiness") g_cfg.happiness = toInt(90);
        else if (k == "posX") g_cfg.posX = toInt(-1);
        else if (k == "posY") g_cfg.posY = toInt(-1);
    }
}

static void SaveConfig() {
    std::ofstream out(g_configPath, std::ios::trunc);
    if (!out) return;
    out << "character=" << g_cfg.character << "\n"
        << "language=" << g_cfg.language << "\n"
        << "customTintHex=" << g_cfg.customTintHex << "\n"
        << "isDarkMode=" << (g_cfg.isDarkMode ? 1 : 0) << "\n"
        << "alwaysOnTop=" << (g_cfg.alwaysOnTop ? 1 : 0) << "\n"
        << "followMouse=" << (g_cfg.followMouse ? 1 : 0) << "\n"
        << "showShadow=" << (g_cfg.showShadow ? 1 : 0) << "\n"
        << "clickThrough=" << (g_cfg.clickThrough ? 1 : 0) << "\n"
        << "ecchiMode=" << (g_cfg.ecchiMode ? 1 : 0) << "\n"
        << "timeLighting=" << (g_cfg.timeLighting ? 1 : 0) << "\n"
        << "musicMode=" << (g_cfg.musicMode ? 1 : 0) << "\n"
        << "speed=" << g_cfg.speed << "\n"
        << "size=" << g_cfg.size << "\n"
        << "opacity=" << g_cfg.opacity << "\n"
        << "volume=" << g_cfg.volume << "\n"
        << "weatherMode=" << g_cfg.weatherMode << "\n"
        << "customAccMask=" << g_cfg.customAccMask << "\n"
        << "cameraPreset=" << g_cfg.cameraPreset << "\n"
        << "coins=" << g_cfg.coins << "\n"
        << "happiness=" << g_cfg.happiness << "\n"
        << "posX=" << static_cast<int>(g_rt.curX) << "\n"
        << "posY=" << static_cast<int>(g_rt.curY) << "\n";
}

// ── Embedded Loopback Static Asset HTTP Server ────────────────────────────────
static std::string MimeTypeFor(const fs::path& p) {
    std::string ext = p.extension().string();
    std::transform(ext.begin(), ext.end(), ext.begin(), ::tolower);
    if (ext == ".html") return "text/html; charset=utf-8";
    if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
    if (ext == ".css") return "text/css; charset=utf-8";
    if (ext == ".json") return "application/json; charset=utf-8";
    if (ext == ".svg") return "image/svg+xml";
    if (ext == ".png") return "image/png";
    if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
    if (ext == ".ico") return "image/x-icon";
    if (ext == ".vrm" || ext == ".vrma" || ext == ".glb" || ext == ".fbx") return "application/octet-stream";
    return "application/octet-stream";
}

static void HandleHttpClient(int fd) {
    char buf[8192];
    ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
    if (n <= 0) { close(fd); return; }
    buf[n] = '\0';

    std::istringstream iss(buf);
    std::string method, rawPath;
    iss >> method >> rawPath;
    size_t qPos = rawPath.find('?');
    if (qPos != std::string::npos) rawPath = rawPath.substr(0, qPos);
    std::string rel = UrlDecode(rawPath);
    if (rel.empty() || rel == "/") rel = "/stage/stage.html";
    if (rel.front() == '/') rel.erase(rel.begin());

    fs::path target;
    if (rel.rfind("custom/", 0) == 0) {
        target = g_customModelsDir / fs::path(rel.substr(7)).filename();
    } else {
        target = g_assetsDir / rel;
    }

    std::error_code ec;
    fs::path canonTarget = fs::weakly_canonical(target, ec);
    fs::path canonRoot = (rel.rfind("custom/", 0) == 0) ? fs::weakly_canonical(g_customModelsDir, ec) : g_assetsDir;
    bool safe = !ec && canonTarget.string().rfind(canonRoot.string(), 0) == 0 && fs::is_regular_file(canonTarget, ec);

    if (!safe) {
        const char* r404 = "HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\nConnection: close\r\n\r\nNot Found";
        send(fd, r404, std::strlen(r404), 0);
        close(fd);
        return;
    }

    std::ifstream f(canonTarget, std::ios::binary | std::ios::ate);
    if (!f) { close(fd); return; }
    std::streamsize sz = f.tellg();
    f.seekg(0, std::ios::beg);
    std::vector<char> data(static_cast<size_t>(sz));
    if (sz > 0) f.read(data.data(), sz);

    std::ostringstream hdr;
    hdr << "HTTP/1.1 200 OK\r\n"
        << "Content-Type: " << MimeTypeFor(canonTarget) << "\r\n"
        << "Content-Length: " << sz << "\r\n"
        << "Access-Control-Allow-Origin: *\r\n"
        << "Cache-Control: no-store\r\n"
        << "Connection: close\r\n\r\n";
    std::string hStr = hdr.str();
    send(fd, hStr.data(), hStr.size(), 0);
    size_t sent = 0;
    while (sent < data.size()) {
        ssize_t w = send(fd, data.data() + sent, data.size() - sent, 0);
        if (w <= 0) break;
        sent += static_cast<size_t>(w);
    }
    close(fd);
}

static bool StartHttpServer() {
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv < 0) return false;
    int yes = 1;
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = 0; // ephemeral free port
    if (bind(srv, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0 || listen(srv, 32) < 0) {
        close(srv);
        return false;
    }
    socklen_t len = sizeof(addr);
    getsockname(srv, reinterpret_cast<sockaddr*>(&addr), &len);
    g_httpPort = ntohs(addr.sin_port);

    std::thread([srv]() {
        while (g_running.load()) {
            int cli = accept(srv, nullptr, nullptr);
            if (cli >= 0) {
                std::thread(HandleHttpClient, cli).detach();
            }
        }
        close(srv);
    }).detach();
    return true;
}

// ── WebView2 <-> WebKitGTK JS Compatibility Bridge ────────────────────────────
static void PostToWebView(WebKitWebView* web, const std::string& jsonPayload) {
    if (!web) return;
    std::string js = "window.__soramateDispatch && window.__soramateDispatch(" + jsonPayload + ");";
    webkit_web_view_evaluate_javascript(web, js.c_str(), static_cast<gssize>(js.size()), nullptr, nullptr, nullptr, nullptr, nullptr);
}

static WebKitUserContentManager* CreateBridgedContentManager(const char* handlerName, GCallback cb) {
    WebKitUserContentManager* mgr = webkit_user_content_manager_new();
    std::string shim = R"JS(
      (function() {
        const listeners = [];
        window.__soramateDispatch = function(data) {
          const ev = { data };
          for (const fn of listeners) {
            try { fn(ev); } catch (e) { console.error(e); }
          }
        };
        window.chrome = window.chrome || {};
        window.chrome.webview = {
          postMessage(msg) {
            try {
              const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers['__HANDLER__'];
              if (h) h.postMessage(typeof msg === 'string' ? msg : JSON.stringify(msg));
            } catch (e) { console.error(e); }
          },
          addEventListener(type, fn) {
            if (type === 'message' && typeof fn === 'function') listeners.push(fn);
          }
        };
      })();
    )JS";
    size_t pos = shim.find("__HANDLER__");
    if (pos != std::string::npos) shim.replace(pos, 11, handlerName);

    WebKitUserScript* script = webkit_user_script_new(
        shim.c_str(),
        WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES,
        WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START,
        nullptr, nullptr
    );
    webkit_user_content_manager_add_script(mgr, script);
    webkit_user_script_unref(script);

    g_signal_connect(mgr, std::string("script-message-received::").append(handlerName).c_str(), cb, nullptr);
    webkit_user_content_manager_register_script_message_handler(mgr, handlerName);
    return mgr;
}

static void BroadcastStageState() {
    if (!g_stageReady || !g_stageWeb) return;
    int winW = 300, winH = 264;
    if (g_stageWin) gtk_window_get_size(GTK_WINDOW(g_stageWin), &winW, &winH);

    int cx = -1, cy = -1;
    if (g_cfg.followMouse && g_stageWin) {
        GdkDisplay* disp = gdk_display_get_default();
        GdkSeat* seat = disp ? gdk_display_get_default_seat(disp) : nullptr;
        GdkDevice* ptr = seat ? gdk_seat_get_pointer(seat) : nullptr;
        GdkWindow* gwin = gtk_widget_get_window(g_stageWin);
        if (ptr && gwin) {
            int gx = 0, gy = 0, wx = 0, wy = 0;
            gdk_device_get_position(ptr, nullptr, &gx, &gy);
            gdk_window_get_origin(gwin, &wx, &wy);
            cx = gx - wx;
            cy = gy - wy;
        }
    }

    std::ostringstream js;
    js << "{\"type\":\"state\""
       << ",\"character\":\"" << EscapeJson(g_cfg.character) << "\""
       << ",\"nekoState\":\"" << EscapeJson(g_rt.nekoState) << "\""
       << ",\"isDragging\":" << (g_rt.isDragging ? "true" : "false")
       << ",\"isFalling\":" << (g_rt.isFalling ? "true" : "false")
       << ",\"isFastRun\":" << (g_rt.isFastRun ? "true" : "false")
       << ",\"vx\":" << g_rt.vx
       << ",\"vy\":" << g_rt.vy
       << ",\"cursorX\":" << cx
       << ",\"cursorY\":" << cy
       << ",\"winW\":" << winW
       << ",\"winH\":" << winH
       << ",\"showShadow\":" << (g_cfg.showShadow ? "true" : "false")
       << ",\"opacity\":" << (g_cfg.opacity / 100.0)
       << ",\"isDarkMode\":" << (g_cfg.isDarkMode ? "true" : "false")
       << ",\"ecchiMode\":" << (g_cfg.ecchiMode ? "true" : "false")
       << ",\"bubbleText\":\"" << EscapeJson(g_rt.bubbleTimer > 0 ? g_rt.bubbleText : "") << "\""
       << ",\"foodIdx\":" << g_rt.foodIdx
       << ",\"eatAnimIdx\":" << g_rt.eatAnimIdx
       << ",\"affectionIdx\":" << g_rt.affectionIdx
       << ",\"sleepIdx\":" << g_rt.sleepIdx
       << ",\"happiness\":" << g_cfg.happiness
       << ",\"volume\":" << g_cfg.volume
       << ",\"language\":\"" << EscapeJson(g_cfg.language) << "\""
       << ",\"activeToy\":" << g_rt.activeToy
       << ",\"pomodoroMode\":" << g_rt.pomodoroMode
       << ",\"pomodoroPaused\":" << (g_rt.pomodoroPaused ? "true" : "false")
       << ",\"pomodoroRemainSec\":" << g_rt.pomodoroRemainSec
       << ",\"weatherMode\":" << g_cfg.weatherMode
       << ",\"timeLighting\":" << (g_cfg.timeLighting ? "true" : "false")
       << ",\"customAccMask\":" << g_cfg.customAccMask
       << ",\"customTintHex\":\"" << EscapeJson(g_cfg.customTintHex) << "\""
       << ",\"cameraPreset\":" << g_cfg.cameraPreset
       << ",\"bondLevel\":" << g_cfg.bondLevel
       << ",\"musicMode\":" << (g_cfg.musicMode ? "true" : "false")
       << ",\"isFighting\":" << (g_rt.isFighting ? "true" : "false")
       << ",\"fightOpponent\":\"" << EscapeJson(g_rt.fightOpponent) << "\""
       << ",\"forcedKoIdx\":" << g_rt.forcedKoIdx
       << ",\"instantKo\":" << (g_rt.instantKo ? "true" : "false")
       << "}";
    PostToWebView(g_stageWeb, js.str());
}

static void SendUiInit() {
    if (!g_uiReady || !g_uiWeb) return;
    std::ostringstream js;
    js << "{\"type\":\"init\""
       << ",\"character\":\"" << EscapeJson(g_cfg.character) << "\""
       << ",\"language\":\"" << EscapeJson(g_cfg.language) << "\""
       << ",\"isDarkMode\":" << (g_cfg.isDarkMode ? "true" : "false")
       << ",\"alwaysOnTop\":" << (g_cfg.alwaysOnTop ? "true" : "false")
       << ",\"followMouse\":" << (g_cfg.followMouse ? "true" : "false")
       << ",\"showShadow\":" << (g_cfg.showShadow ? "true" : "false")
       << ",\"clickThrough\":" << (g_cfg.clickThrough ? "true" : "false")
       << ",\"ecchiMode\":" << (g_cfg.ecchiMode ? "true" : "false")
       << ",\"timeLighting\":" << (g_cfg.timeLighting ? "true" : "false")
       << ",\"musicMode\":" << (g_cfg.musicMode ? "true" : "false")
       << ",\"firstRunDone\":" << (g_cfg.firstRunDone ? "true" : "false")
       << ",\"speed\":" << g_cfg.speed
       << ",\"size\":" << g_cfg.size
       << ",\"opacity\":" << g_cfg.opacity
       << ",\"volume\":" << g_cfg.volume
       << ",\"weatherMode\":" << g_cfg.weatherMode
       << ",\"customAccMask\":" << g_cfg.customAccMask
       << ",\"customTintHex\":\"" << EscapeJson(g_cfg.customTintHex) << "\""
       << ",\"cameraPreset\":" << g_cfg.cameraPreset
       << ",\"coins\":" << g_cfg.coins
       << ",\"happiness\":" << g_cfg.happiness
       << ",\"bondLevel\":" << g_cfg.bondLevel
       << ",\"bondXp\":" << g_cfg.bondXp
       << ",\"unlockedItemsMask\":" << g_cfg.unlockedItemsMask
       << ",\"activeAura\":" << g_cfg.activeAura
       << ",\"activeGear\":" << g_cfg.activeGear
       << ",\"royalBedEnabled\":" << (g_cfg.royalBedEnabled ? "true" : "false")
       << ",\"pomodoroWorkMin\":" << g_cfg.pomodoroWorkMin
       << ",\"pomodoroBreakMin\":" << g_cfg.pomodoroBreakMin
       << ",\"pomodoroMode\":" << g_rt.pomodoroMode
       << ",\"pomodoroPaused\":" << (g_rt.pomodoroPaused ? "true" : "false")
       << ",\"pomodoroRemainSec\":" << g_rt.pomodoroRemainSec
       << ",\"pomodoroSessions\":" << g_cfg.pomodoroSessions
       << ",\"quests\":[],\"achievements\":[]"
       << "}";
    PostToWebView(g_uiWeb, js.str());
}

static void ApplyWindowProperties() {
    if (!g_stageWin) return;
    int sz = std::max(150, static_cast<int>(std::round(250.0 * g_cfg.size / 100.0)));
    int h = std::max(132, static_cast<int>(std::round(220.0 * g_cfg.size / 100.0)));
    gtk_window_resize(GTK_WINDOW(g_stageWin), sz, h);
    gtk_window_set_keep_above(GTK_WINDOW(g_stageWin), g_cfg.alwaysOnTop ? TRUE : FALSE);

    GdkWindow* gwin = gtk_widget_get_window(g_stageWin);
    if (gwin) {
        if (g_cfg.clickThrough) {
            cairo_region_t* empty = cairo_region_create();
            gdk_window_input_shape_combine_region(gwin, empty, 0, 0);
            cairo_region_destroy(empty);
        } else {
            gdk_window_input_shape_combine_region(gwin, nullptr, 0, 0);
        }
    }
}

static void OpenSettingsStudio() {
    if (g_uiWin) {
        gtk_window_present(GTK_WINDOW(g_uiWin));
        SendUiInit();
        return;
    }

    g_uiWin = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(g_uiWin), "SoraMate — 3D Studio");
    gtk_window_set_default_size(GTK_WINDOW(g_uiWin), 1120, 740);
    g_signal_connect(g_uiWin, "destroy", G_CALLBACK(+[](GtkWidget*, gpointer) {
        g_uiWin = nullptr;
        g_uiWeb = nullptr;
        g_uiReady = false;
    }), nullptr);

    WebKitUserContentManager* mgr = CreateBridgedContentManager("soramateUi", G_CALLBACK(+[](WebKitUserContentManager*, WebKitJavascriptResult* res, gpointer) {
        JSCValue* val = webkit_javascript_result_get_js_value(res);
        if (!val || !jsc_value_is_string(val)) return;
        char* raw = jsc_value_to_string(val);
        std::string msg(raw ? raw : "");
        g_free(raw);

        std::string type = JsonGetStr(msg, "type");
        if (type == "uiReady") {
            g_uiReady = true;
            SendUiInit();
        } else if (type == "set") {
            std::string key = JsonGetStr(msg, "key");
            if (key == "character") g_cfg.character = JsonGetStr(msg, "value", g_cfg.character);
            else if (key == "language") g_cfg.language = JsonGetStr(msg, "value", g_cfg.language);
            else if (key == "customTintHex") g_cfg.customTintHex = JsonGetStr(msg, "value", "");
            else if (key == "isDarkMode") g_cfg.isDarkMode = JsonGetBool(msg, "value", g_cfg.isDarkMode);
            else if (key == "alwaysOnTop") g_cfg.alwaysOnTop = JsonGetBool(msg, "value", g_cfg.alwaysOnTop);
            else if (key == "followMouse") g_cfg.followMouse = JsonGetBool(msg, "value", g_cfg.followMouse);
            else if (key == "showShadow") g_cfg.showShadow = JsonGetBool(msg, "value", g_cfg.showShadow);
            else if (key == "clickThrough") g_cfg.clickThrough = JsonGetBool(msg, "value", g_cfg.clickThrough);
            else if (key == "ecchiMode") g_cfg.ecchiMode = JsonGetBool(msg, "value", g_cfg.ecchiMode);
            else if (key == "timeLighting") g_cfg.timeLighting = JsonGetBool(msg, "value", g_cfg.timeLighting);
            else if (key == "musicMode") g_cfg.musicMode = JsonGetBool(msg, "value", g_cfg.musicMode);
            else if (key == "speed") g_cfg.speed = JsonGetInt(msg, "value", g_cfg.speed);
            else if (key == "size") g_cfg.size = JsonGetInt(msg, "value", g_cfg.size);
            else if (key == "opacity") g_cfg.opacity = JsonGetInt(msg, "value", g_cfg.opacity);
            else if (key == "volume") g_cfg.volume = JsonGetInt(msg, "value", g_cfg.volume);
            else if (key == "weatherMode") g_cfg.weatherMode = JsonGetInt(msg, "value", g_cfg.weatherMode);
            else if (key == "customAccMask") g_cfg.customAccMask = JsonGetInt(msg, "value", g_cfg.customAccMask);
            else if (key == "cameraPreset") g_cfg.cameraPreset = JsonGetInt(msg, "value", g_cfg.cameraPreset);
            else if (key == "pomodoroWorkMin") g_cfg.pomodoroWorkMin = JsonGetInt(msg, "value", g_cfg.pomodoroWorkMin);
            else if (key == "pomodoroBreakMin") g_cfg.pomodoroBreakMin = JsonGetInt(msg, "value", g_cfg.pomodoroBreakMin);
            SaveConfig();
            ApplyWindowProperties();
            BroadcastStageState();
        } else if (type == "action") {
            std::string act = JsonGetStr(msg, "name");
            if (act == "pet") {
                g_cfg.coins += 5;
                g_cfg.happiness = std::min(100, g_cfg.happiness + 4);
                g_rt.nekoState = "scratch";
                g_rt.actionTimer = 2.6;
                PostToWebView(g_stageWeb, "{\"type\":\"burst\",\"symbol\":\"heart_spark\",\"count\":6}");
                SendUiInit();
            } else if (act == "fight") {
                g_rt.isFighting = !g_rt.isFighting;
                g_rt.instantKo = false;
                g_rt.forcedKoIdx = -1;
            } else if (act == "feed") {
                g_rt.nekoState = "eating";
                g_rt.actionTimer = 4.6;
            }
            BroadcastStageState();
        } else if (type == "feedCustom") {
            g_rt.foodIdx = JsonGetInt(msg, "foodIdx", 0);
            g_rt.eatAnimIdx = JsonGetInt(msg, "animIdx", -1);
            g_rt.nekoState = "eating";
            g_rt.actionTimer = 4.8;
            BroadcastStageState();
        } else if (type == "lifeAction") {
            int kind = JsonGetInt(msg, "kind", 0);
            int val = JsonGetInt(msg, "val", 0);
            if (kind == 1) { g_rt.affectionIdx = val; g_rt.nekoState = "affection"; g_rt.actionTimer = 4.8; }
            else if (kind == 2 || kind == 5) { g_rt.sleepIdx = (kind == 5 ? -1 : val); g_rt.nekoState = "sleep"; g_rt.actionTimer = 9999.0; }
            else if (kind == 4) { g_rt.nekoState = "idle"; g_rt.actionTimer = 0.0; }
            else if (kind == 3) { g_rt.activeToy = val; }
            BroadcastStageState();
        } else if (type == "fightCustom") {
            g_rt.forcedKoIdx = JsonGetInt(msg, "koIdx", -1);
            g_rt.instantKo = JsonGetInt(msg, "instantKo", 0) != 0;
            g_rt.isFighting = true;
            BroadcastStageState();
        } else if (type == "pomodoro") {
            std::string cmd = JsonGetStr(msg, "cmd");
            if (cmd == "start") { g_rt.pomodoroMode = 1; g_rt.pomodoroPaused = false; g_rt.pomodoroRemainSec = g_cfg.pomodoroWorkMin * 60; g_rt.nekoState = "coding"; g_rt.actionTimer = 9999.0; }
            else if (cmd == "pause") { g_rt.pomodoroPaused = !g_rt.pomodoroPaused; }
            else if (cmd == "reset") { g_rt.pomodoroMode = 0; g_rt.pomodoroPaused = false; g_rt.pomodoroRemainSec = g_cfg.pomodoroWorkMin * 60; g_rt.nekoState = "idle"; g_rt.actionTimer = 0.0; }
            else if (cmd == "skip") { g_rt.pomodoroMode = (g_rt.pomodoroMode == 1 ? 2 : 1); g_rt.pomodoroRemainSec = (g_rt.pomodoroMode == 2 ? g_cfg.pomodoroBreakMin : g_cfg.pomodoroWorkMin) * 60; }
            SendUiInit();
            BroadcastStageState();
        } else if (type == "capturePhoto") {
            PostToWebView(g_stageWeb, "{\"type\":\"capturePhoto\"}");
        } else if (type == "importVrm") {
            GtkWidget* dlg = gtk_file_chooser_dialog_new(
                "Select VRM / GLB Model", GTK_WINDOW(g_uiWin), GTK_FILE_CHOOSER_ACTION_OPEN,
                "_Cancel", GTK_RESPONSE_CANCEL, "_Open", GTK_RESPONSE_ACCEPT, nullptr);
            if (gtk_dialog_run(GTK_DIALOG(dlg)) == GTK_RESPONSE_ACCEPT) {
                char* fn = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dlg));
                if (fn) {
                    fs::path src(fn);
                    fs::path dst = g_customModelsDir / src.filename();
                    std::error_code ec;
                    fs::copy_file(src, dst, fs::copy_options::overwrite_existing, ec);
                    if (!ec) {
                        g_cfg.character = "vrm:" + src.filename().string();
                        SaveConfig();
                        SendUiInit();
                        BroadcastStageState();
                    }
                    g_free(fn);
                }
            }
            gtk_widget_destroy(dlg);
        } else if (type == "ok" || type == "cancel") {
            SaveConfig();
            gtk_widget_destroy(g_uiWin);
        }
    }));

    g_uiWeb = WEBKIT_WEB_VIEW(webkit_web_view_new_with_user_content_manager(mgr));
    WebKitSettings* ws = webkit_web_view_get_settings(g_uiWeb);
    webkit_settings_set_enable_webgl(ws, TRUE);
    webkit_settings_set_hardware_acceleration_policy(ws, WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS);

    gtk_container_add(GTK_CONTAINER(g_uiWin), GTK_WIDGET(g_uiWeb));
    std::string url = "http://127.0.0.1:" + std::to_string(g_httpPort) + "/ui/settings.html";
    webkit_web_view_load_uri(g_uiWeb, url.c_str());
    gtk_widget_show_all(g_uiWin);
}

static void ShowContextMenu(int /*sx*/, int /*sy*/) {
    GtkWidget* menu = gtk_menu_new();
    auto addItem = [&](const char* label, std::function<void()> cb) {
        GtkWidget* item = gtk_menu_item_new_with_label(label);
        auto* fnPtr = new std::function<void()>(std::move(cb));
        g_signal_connect_data(
            item, "activate",
            G_CALLBACK(+[](GtkMenuItem*, gpointer d) { (*static_cast<std::function<void()>*>(d))(); }),
            fnPtr,
            +[](gpointer d, GClosure*) { delete static_cast<std::function<void()>*>(d); },
            static_cast<GConnectFlags>(0)
        );
        gtk_menu_shell_append(GTK_MENU_SHELL(menu), item);
    };

    addItem(g_cfg.language == "tr" ? "Stüdyo & Ayarlar" : "Open Studio & Settings", []() { OpenSettingsStudio(); });
    addItem(g_cfg.language == "tr" ? "Yemek Yedir" : "Feed Snack", []() { g_rt.nekoState = "eating"; g_rt.actionTimer = 4.6; BroadcastStageState(); });
    addItem(g_cfg.language == "tr" ? "Yatakta Uyut" : "Sleep in Bed", []() { g_rt.nekoState = "sleep"; g_rt.actionTimer = 9999.0; BroadcastStageState(); });
    addItem(g_cfg.ecchiMode
        ? (g_cfg.language == "tr" ? "Ecchi Modu: AÇIK" : "Ecchi Mode: ON")
        : (g_cfg.language == "tr" ? "Ecchi Modu: KAPALI" : "Ecchi Mode: OFF"),
        []() { g_cfg.ecchiMode = !g_cfg.ecchiMode; SaveConfig(); BroadcastStageState(); });
    addItem(g_cfg.language == "tr" ? "3D Şeffaf Fotoğraf Çek" : "Take Transparent 3D Photo", []() { PostToWebView(g_stageWeb, "{\"type\":\"capturePhoto\"}"); });
    addItem(g_cfg.language == "tr" ? "Çıkış" : "Quit", []() { SaveConfig(); g_running = false; gtk_main_quit(); });

    gtk_widget_show_all(menu);
    gtk_menu_popup_at_pointer(GTK_MENU(menu), nullptr);
}

// ── 60 Hz Physics & Companion AI Tick ─────────────────────────────────────────
static gboolean OnTick16ms(gpointer) {
    static int tickCount = 0;
    tickCount++;
    const double dt = 0.016;

    if (g_rt.bubbleTimer > 0.0) g_rt.bubbleTimer = std::max(0.0, g_rt.bubbleTimer - dt);
    if (g_rt.actionTimer > 0.0 && g_rt.nekoState != "sleep") {
        g_rt.actionTimer -= dt;
        if (g_rt.actionTimer <= 0.0) {
            g_rt.nekoState = "idle";
            g_rt.isFighting = false;
        }
    }

    // Pomodoro 1s countdown every 62 ticks (~1 sec)
    if (g_rt.pomodoroMode > 0 && !g_rt.pomodoroPaused && (tickCount % 62 == 0)) {
        if (g_rt.pomodoroRemainSec > 0) g_rt.pomodoroRemainSec--;
        if (g_rt.pomodoroRemainSec <= 0) {
            if (g_rt.pomodoroMode == 1) {
                g_cfg.pomodoroSessions++;
                g_cfg.coins += 40;
                g_rt.pomodoroMode = 2;
                g_rt.pomodoroRemainSec = g_cfg.pomodoroBreakMin * 60;
            } else {
                g_rt.pomodoroMode = 1;
                g_rt.pomodoroRemainSec = g_cfg.pomodoroWorkMin * 60;
            }
            SaveConfig();
            SendUiInit();
        }
    }

    // Gentle desktop wandering when idle
    if (!g_rt.isDragging && !g_rt.isFighting && g_rt.actionTimer <= 0.0 && g_stageWin) {
        g_rt.wanderTimer -= dt;
        if (g_rt.wanderTimer <= 0.0) {
            GdkDisplay* disp = gdk_display_get_default();
            GdkMonitor* mon = disp ? gdk_display_get_primary_monitor(disp) : nullptr;
            GdkRectangle wa{0, 0, 1920, 1080};
            if (mon) gdk_monitor_get_workarea(mon, &wa);

            int ww = 280, wh = 240;
            gtk_window_get_size(GTK_WINDOW(g_stageWin), &ww, &wh);
            if (g_rt.nekoState == "idle") {
                g_rt.targetX = wa.x + 40 + (std::rand() % std::max(100, wa.width - ww - 80));
                g_rt.targetY = wa.y + wa.height - wh - 12;
                g_rt.nekoState = "walk";
                g_rt.wanderTimer = 4.0 + (std::rand() % 4);
            } else {
                g_rt.nekoState = "idle";
                g_rt.vx = 0; g_rt.vy = 0;
                g_rt.wanderTimer = 6.0 + (std::rand() % 8);
            }
        }
        if (g_rt.nekoState == "walk" || g_rt.nekoState == "e" || g_rt.nekoState == "w") {
            double dx = g_rt.targetX - g_rt.curX;
            double dy = g_rt.targetY - g_rt.curY;
            double dist = std::hypot(dx, dy);
            if (dist < 6.0) {
                g_rt.nekoState = "idle";
                g_rt.vx = 0; g_rt.vy = 0;
            } else {
                double spd = 55.0 * (g_cfg.speed / 10.0);
                g_rt.vx = (dx / dist) * spd;
                g_rt.vy = (dy / dist) * spd;
                g_rt.curX += g_rt.vx * dt;
                g_rt.curY += g_rt.vy * dt;
                g_rt.nekoState = (g_rt.vx >= 0) ? "e" : "w";
                gtk_window_move(GTK_WINDOW(g_stageWin), static_cast<int>(g_rt.curX), static_cast<int>(g_rt.curY));
            }
        }
    }

    BroadcastStageState();
    return G_SOURCE_CONTINUE;
}

int main(int argc, char** argv) {
    std::srand(static_cast<unsigned>(std::time(nullptr)));
    gtk_init(&argc, &argv);

    InitPaths();
    LoadConfig();
    if (!StartHttpServer()) {
        std::fprintf(stderr, "[SoraMate] Failed to bind loopback HTTP server\n");
        return 1;
    }

    // Create transparent RGBA frameless GTK3 stage window
    g_stageWin = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(g_stageWin), "SoraMate Stage");
    gtk_window_set_decorated(GTK_WINDOW(g_stageWin), FALSE);
    gtk_window_set_skip_taskbar_hint(GTK_WINDOW(g_stageWin), TRUE);
    gtk_window_set_skip_pager_hint(GTK_WINDOW(g_stageWin), TRUE);
    gtk_widget_set_app_paintable(g_stageWin, TRUE);

    GdkScreen* screen = gtk_widget_get_screen(g_stageWin);
    GdkVisual* rgba = gdk_screen_get_rgba_visual(screen);
    if (rgba) gtk_widget_set_visual(g_stageWin, rgba);

    WebKitUserContentManager* stageMgr = CreateBridgedContentManager("soramateStage", G_CALLBACK(+[](WebKitUserContentManager*, WebKitJavascriptResult* res, gpointer) {
        JSCValue* val = webkit_javascript_result_get_js_value(res);
        if (!val || !jsc_value_is_string(val)) return;
        char* raw = jsc_value_to_string(val);
        std::string msg(raw ? raw : "");
        g_free(raw);

        std::string type = JsonGetStr(msg, "type");
        if (type == "ready") {
            g_stageReady = true;
            BroadcastStageState();
        } else if (type == "pointerdown" && g_stageWin) {
            int sx = JsonGetInt(msg, "screenX", 0);
            int sy = JsonGetInt(msg, "screenY", 0);
            gtk_window_begin_move_drag(GTK_WINDOW(g_stageWin), 1, sx, sy, GDK_CURRENT_TIME);
        } else if (type == "dblclick") {
            g_cfg.coins += 5;
            g_rt.nekoState = "scratch";
            g_rt.actionTimer = 2.6;
            PostToWebView(g_stageWeb, "{\"type\":\"burst\",\"symbol\":\"heart_spark\",\"count\":6}");
        } else if (type == "contextmenu") {
            ShowContextMenu(JsonGetInt(msg, "screenX", 0), JsonGetInt(msg, "screenY", 0));
        } else if (type == "wakeBed") {
            g_rt.nekoState = "idle";
            g_rt.actionTimer = 0.0;
            BroadcastStageState();
        } else if (type == "photoData") {
            std::string dataUrl = JsonGetStr(msg, "data");
            size_t comma = dataUrl.find("base64,");
            if (comma != std::string::npos) {
                std::vector<uint8_t> bytes = Base64Decode(dataUrl.substr(comma + 7));
                const char* home = std::getenv("HOME");
                fs::path dir = fs::path(home ? home : ".") / "Desktop" / "SoraMate_Photos";
                std::error_code ec;
                fs::create_directories(dir, ec);
                char fname[64];
                std::time_t now = std::time(nullptr);
                std::snprintf(fname, sizeof(fname), "SoraMate_%lld.png", static_cast<long long>(now));
                std::ofstream f(dir / fname, std::ios::binary);
                f.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
            }
        }
    }));

    g_stageWeb = WEBKIT_WEB_VIEW(webkit_web_view_new_with_user_content_manager(stageMgr));
    GdkRGBA transparent{0.0, 0.0, 0.0, 0.0};
    webkit_web_view_set_background_color(g_stageWeb, &transparent);

    WebKitSettings* ws = webkit_web_view_get_settings(g_stageWeb);
    webkit_settings_set_enable_webgl(ws, TRUE);
    webkit_settings_set_hardware_acceleration_policy(ws, WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS);

    gtk_container_add(GTK_CONTAINER(g_stageWin), GTK_WIDGET(g_stageWeb));
    ApplyWindowProperties();

    if (g_cfg.posX >= 0 && g_cfg.posY >= 0) {
        g_rt.curX = g_cfg.posX;
        g_rt.curY = g_cfg.posY;
    } else {
        GdkDisplay* disp = gdk_display_get_default();
        GdkMonitor* mon = disp ? gdk_display_get_primary_monitor(disp) : nullptr;
        if (mon) {
            GdkRectangle wa{};
            gdk_monitor_get_workarea(mon, &wa);
            g_rt.curX = wa.x + wa.width - 340;
            g_rt.curY = wa.y + wa.height - 290;
        }
    }
    gtk_window_move(GTK_WINDOW(g_stageWin), static_cast<int>(g_rt.curX), static_cast<int>(g_rt.curY));

#ifdef HAVE_APPINDICATOR
    AppIndicator* ind = app_indicator_new("soramate-tray", "applications-games", APP_INDICATOR_CATEGORY_APPLICATION_STATUS);
    app_indicator_set_status(ind, APP_INDICATOR_STATUS_ACTIVE);
    GtkWidget* trayMenu = gtk_menu_new();
    GtkWidget* miStudio = gtk_menu_item_new_with_label("Open Studio");
    g_signal_connect(miStudio, "activate", G_CALLBACK(+[](GtkMenuItem*, gpointer) { OpenSettingsStudio(); }), nullptr);
    GtkWidget* miQuit = gtk_menu_item_new_with_label("Quit SoraMate");
    g_signal_connect(miQuit, "activate", G_CALLBACK(+[](GtkMenuItem*, gpointer) { SaveConfig(); g_running = false; gtk_main_quit(); }), nullptr);
    gtk_menu_shell_append(GTK_MENU_SHELL(trayMenu), miStudio);
    gtk_menu_shell_append(GTK_MENU_SHELL(trayMenu), miQuit);
    gtk_widget_show_all(trayMenu);
    app_indicator_set_menu(ind, GTK_MENU(trayMenu));
#endif

    g_signal_connect(g_stageWin, "destroy", G_CALLBACK(+[](GtkWidget*, gpointer) {
        SaveConfig();
        g_running = false;
        gtk_main_quit();
    }), nullptr);

    std::string stageUrl = "http://127.0.0.1:" + std::to_string(g_httpPort) + "/stage/stage.html";
    webkit_web_view_load_uri(g_stageWeb, stageUrl.c_str());
    gtk_widget_show_all(g_stageWin);

    g_timeout_add(16, OnTick16ms, nullptr);
    gtk_main();
    return 0;
}
