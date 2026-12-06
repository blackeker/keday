// features.cpp – Speech bubbles, toys, quests, achievements, events
// Bug fixes vs previous version:
//   - s_keyPressCount only lives here (not also in main/neko)
//   - ProcessClipboard is no-op safe to call when clipboard is locked
//   - Toy spawn is clamped to monitor work area
//   - PlayMeowSound removed (use audio.h PlayMeowAsync everywhere)
//   - g_catName rename uses real InputBox-style dialog
#include "features.h"
#include "app.h"
#include "settings.h"
#include "settings_window.h"
#include "stage_host.h"
#include "audio.h"
#include <algorithm>
#include <ctime>
#include <cmath>
#include <random>
#include <unordered_map>
#include <shlobj.h>
#include <shlwapi.h>

using namespace Gdiplus;

// ── Modern random number generator ───────────────────────────
static std::mt19937& GetFeatureRNG() {
    static std::mt19937 rng(std::random_device{}());
    return rng;
}

// ── Global state ──────────────────────────────────────────────
std::wstring             g_catName         = L"Keday";
std::vector<Achievement> g_achievements;
std::vector<DailyQuest>  g_quests;
std::vector<Toy>         g_toys;
bool                     g_hologramMode    = false;
int                      g_colorTheme      = 0;
int                      g_typingSpeed     = 0;
std::wstring             g_lastClipboardText = L"";

// ── Internal state ────────────────────────────────────────────
static std::vector<std::wstring> s_quotes;
static std::vector<std::wstring> s_generalAnimeQuotes;
static std::vector<std::wstring> s_generalNekoQuotes;
static std::vector<std::wstring> s_generalPetQuotes;
static std::vector<std::wstring> s_lowBatteryQuotes;
static std::vector<std::wstring> s_highRamQuotes;
static std::unordered_map<std::wstring, std::vector<std::wstring>> s_charQuotes;
static std::wstring              s_bubbleText     = L"";
static int                       s_bubbleLife     = 0;
static int                       s_keyPressCount  = 0;  // single source of truth
static ULONGLONG                 s_lastWpmCheck   = 0;
static ULONGLONG                 s_lastEventCheck = 0;
static ULONGLONG                 s_lastFlushTime  = 0;
static bool                      s_questsDirty    = false;
static bool                      s_settingsDirty  = false;
static std::wstring              s_currentGift    = L"";
static bool                      s_isHideSeek     = false;
static int                       s_hideSeekTicks  = 0;
static bool                      s_hiccupsActive  = false;
static int                       s_hiccupTicks    = 0;
static bool                      s_sleepwalking   = false;

// ── Fallback quotes ───────────────────────────────────────────
static const wchar_t* s_fallback[] = {
    L"Miyav! \u00c7ok h\u0131zl\u0131 \u00e7al\u0131\u015f\u0131yorsun! \u26a1",
    L"Bana biraz bal\u0131k verir misin? \U0001F41F",
    L"Uykum geldi... Zzz...",
    L"Clipboard'da ne kopyalad\u0131n \u00f6yle? \U0001F440",
    L"Biraz dinlensen mi? \u00c7ok oturdun.",
    L"RAM'ler leziz g\u00f6r\u00fcn\u00fcyor! \U0001F60B",
    L"Miyav! Fareyi kovalamak \u00e7ok e\u011flenceli!",
    L"Beni sevmeyi unutma! \u2665",
    L"\u015eapkam yak\u0131\u015fm\u0131\u015f m\u0131?",
    L"H\u0131\u00e7k\u0131r\u0131k tuttu! *h\u0131p* \U0001F97A",
    L"Klavyene bak\u0131yorum... Neler yaz\u0131yorsun? \U0001F914",
    L"Sessizlik huzur verir. \U0001F3B5 ...veya miyav?",
    L"Bu kadar \u00e7al\u0131\u015fmak sa\u011fl\u0131kl\u0131 m\u0131? \U0001F9D0",
    L"\u0130kindi \u00e7ay\u0131 zaman\u0131! \u2615",
    L"Pencereye bakt\u0131m, ku\u015f g\u00f6rd\u00fcm. \U0001F426",
    L"Sana sar\u0131lmak istiyorum. \U0001F90D",
};

static const wchar_t* s_animeQuotesFallback[] = {
    L"\u00c7ok h\u0131zl\u0131 \u00e7al\u0131\u015f\u0131yorsun, harikas\u0131n! \u2728",
    L"Biraz dinlenip kahve i\u00e7elim mi? \u2615",
    L"Yazd\u0131\u011f\u0131n kodlar \u00e7ok temiz g\u00f6r\u00fcn\u00fcyor!",
    L"M\u00fczik a\u00e7\u0131p ritim tutal\u0131m m\u0131? \U0001F3B5",
    L"G\u00f6zlerini ekrandan biraz dinlendir. \U0001F496",
    L"Seninle \u00e7al\u0131\u015fmak g\u00fcn\u00fcm\u00fc ne\u015felendiriyor!",
    L"B\u00fcy\u00fcl\u00fc ve harika bir g\u00fcn olsun! \U0001F31F",
    L"Sana destek olmak i\u00e7in buraday\u0131m! \U0001F338",
    L"Vay can\u0131na, bu proje m\u00fckemmel ilerliyor!",
    L"Biraz esneme hareketi yapal\u0131m m\u0131? \u2728",
    L"Harika bir odak yakalad\u0131n, tebrikler!",
    L"Bug'lar\u0131 hemen \u00e7\u00f6zece\u011fine inan\u0131yorum! \U0001F4BB"
};

static void AppendUtf8CodePoint(std::string& out, unsigned int cp) {
    if (cp <= 0x7Fu) {
        out += static_cast<char>(cp);
    } else if (cp <= 0x7FFu) {
        out += static_cast<char>(0xC0u | (cp >> 6));
        out += static_cast<char>(0x80u | (cp & 0x3Fu));
    } else if (cp <= 0xFFFFu) {
        out += static_cast<char>(0xE0u | (cp >> 12));
        out += static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu));
        out += static_cast<char>(0x80u | (cp & 0x3Fu));
    } else if (cp <= 0x10FFFFu) {
        out += static_cast<char>(0xF0u | (cp >> 18));
        out += static_cast<char>(0x80u | ((cp >> 12) & 0x3Fu));
        out += static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu));
        out += static_cast<char>(0x80u | (cp & 0x3Fu));
    }
}

static bool ParseHex4(const std::string& s, size_t pos, unsigned int& outVal) {
    if (pos + 4 > s.size()) return false;
    unsigned int val = 0;
    for (size_t k = 0; k < 4; ++k) {
        char c = s[pos + k];
        val <<= 4;
        if (c >= '0' && c <= '9') val |= static_cast<unsigned int>(c - '0');
        else if (c >= 'a' && c <= 'f') val |= static_cast<unsigned int>(c - 'a' + 10);
        else if (c >= 'A' && c <= 'F') val |= static_cast<unsigned int>(c - 'A' + 10);
        else return false;
    }
    outVal = val;
    return true;
}

// ── Localized Per-Character JSON Quotes Loader ────────────────
static bool LoadQuotesFromPath(const std::wstring& jsonPath) {
    HANDLE hFile = CreateFileW(jsonPath.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                               NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) return false;
    DWORD fileSz = GetFileSize(hFile, NULL);
    if (fileSz == 0 || fileSz == INVALID_FILE_SIZE || fileSz > 6u * 1024u * 1024u) {
        CloseHandle(hFile);
        return false;
    }
    std::string content(fileSz, '\0');
    DWORD bytesRead = 0;
    BOOL ok = ReadFile(hFile, &content[0], fileSz, &bytesRead, NULL);
    CloseHandle(hFile);
    if (!ok || bytesRead == 0) return false;
    content.resize(bytesRead);

    auto utf8ToWide = [](const std::string& s) -> std::wstring {
        if (s.empty()) return L"";
        int n = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), NULL, 0);
        if (n <= 0) return L"";
        std::wstring w((size_t)n, L'\0');
        MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), &w[0], n);
        return w;
    };

    int braceDepth = 0;
    int arrayDepth = 0;
    bool inCharactersObj = false;
    std::string currentTopKey;
    std::wstring currentCharKey;
    size_t i = 0;

    while (i < content.size()) {
        char ch = content[i];
        if (ch == ' ' || ch == '\t' || ch == '\n' || ch == '\r' || ch == ',') { i++; continue; }

        if (ch == '"') {
            i++;
            std::string str;
            while (i < content.size() && content[i] != '"') {
                if (content[i] == '\\' && i + 1 < content.size()) {
                    char next = content[i + 1];
                    if (next == '"' || next == '\\' || next == '/') { str += next; i += 2; continue; }
                    if (next == 'n') { str += '\n'; i += 2; continue; }
                    if (next == 'r') { str += '\r'; i += 2; continue; }
                    if (next == 't') { str += '\t'; i += 2; continue; }
                    if (next == 'u') {
                        unsigned int cp = 0;
                        if (ParseHex4(content, i + 2, cp)) {
                            i += 6;
                            if (cp >= 0xD800u && cp <= 0xDBFFu && i + 6 <= content.size() &&
                                content[i] == '\\' && content[i + 1] == 'u') {
                                unsigned int lo = 0;
                                if (ParseHex4(content, i + 2, lo) && lo >= 0xDC00u && lo <= 0xDFFFu) {
                                    cp = 0x10000u + (((cp - 0xD800u) << 10) | (lo - 0xDC00u));
                                    i += 6;
                                }
                            }
                            AppendUtf8CodePoint(str, cp);
                            continue;
                        }
                    }
                    str += next; i += 2; continue;
                }
                str += content[i++];
            }
            if (i < content.size()) i++;

            size_t j = i;
            while (j < content.size() && (content[j] == ' ' || content[j] == '\t' || content[j] == '\n' || content[j] == '\r')) j++;
            if (j < content.size() && content[j] == ':') {
                if (braceDepth == 1) {
                    currentTopKey = str;
                    inCharactersObj = (str == "characters");
                } else if (braceDepth == 2 && inCharactersObj) {
                    currentCharKey = utf8ToWide(str);
                }
                i = j + 1;
            } else if (arrayDepth == 1 && !str.empty()) {
                std::wstring w = utf8ToWide(str);
                if (!w.empty()) {
                    if (inCharactersObj && braceDepth == 2 && !currentCharKey.empty()) {
                        s_charQuotes[currentCharKey].push_back(w);
                    } else if (braceDepth == 1) {
                        if (currentTopKey == "general_anime") s_generalAnimeQuotes.push_back(w);
                        else if (currentTopKey == "general_neko") s_generalNekoQuotes.push_back(w);
                        else if (currentTopKey == "general_pet" || currentTopKey == "quotes") s_generalPetQuotes.push_back(w);
                        else if (currentTopKey == "low_battery" || currentTopKey == "low_battery_quotes") s_lowBatteryQuotes.push_back(w);
                        else if (currentTopKey == "high_ram" || currentTopKey == "high_ram_quotes") s_highRamQuotes.push_back(w);
                    }
                }
            }
            continue;
        }
        if (ch == '{') { braceDepth++; i++; continue; }
        if (ch == '}') {
            if (braceDepth == 2 && inCharactersObj) { inCharactersObj = false; currentCharKey.clear(); }
            if (braceDepth > 0) braceDepth--;
            i++; continue;
        }
        if (ch == '[') { arrayDepth++; i++; continue; }
        if (ch == ']') { if (arrayDepth > 0) arrayDepth--; i++; continue; }
        i++;
    }
    return !s_charQuotes.empty() || !s_generalAnimeQuotes.empty() || !s_generalPetQuotes.empty();
}

void ReloadQuotesForLanguage(const std::wstring& langCode) {
    s_quotes.clear();
    s_generalAnimeQuotes.clear();
    s_generalNekoQuotes.clear();
    s_generalPetQuotes.clear();
    s_lowBatteryQuotes.clear();
    s_highRamQuotes.clear();
    s_charQuotes.clear();

    std::wstring safe;
    for (wchar_t c : langCode) {
        if ((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') || c == L'_' || c == L'-') {
            safe.push_back((c >= L'A' && c <= L'Z') ? (wchar_t)(c - L'A' + L'a') : c);
        }
    }
    if (safe.empty()) safe = L"tr";

    const std::wstring exeDir = GetExeDir();
    bool loaded = LoadQuotesFromPath(exeDir + L"\\assets\\data\\quotes_" + safe + L".json");
    if (!loaded && safe != L"tr") {
        loaded = LoadQuotesFromPath(exeDir + L"\\assets\\data\\quotes_tr.json");
    }
    if (!loaded) {
        LoadQuotesFromPath(exeDir + L"\\assets\\quotes.json");
    }

    s_quotes = !s_generalPetQuotes.empty() ? s_generalPetQuotes : s_generalAnimeQuotes;
    if (s_quotes.empty())
        for (const auto* q : s_fallback) s_quotes.push_back(q);
    if (s_generalAnimeQuotes.empty())
        for (const auto* q : s_animeQuotesFallback) s_generalAnimeQuotes.push_back(q);
    if (s_lowBatteryQuotes.empty())
        s_lowBatteryQuotes.push_back(L"Batarya \u00e7ok azald\u0131! :lightning:");
    if (s_highRamQuotes.empty())
        s_highRamQuotes.push_back(L"RAM dolmak \u00fczere! :flame:");
}

static void LoadQuotesJSON() {
    ReloadQuotesForLanguage(g_settings.language);
}

static int GetTodayYYYYMMDD() {
    SYSTEMTIME st = {};
    GetLocalTime(&st);
    return (int)st.wYear * 10000 + (int)st.wMonth * 100 + (int)st.wDay;
}

static void SaveQuestPersistence() {
    std::wstring path = GetSettingsPath();
    for (const auto& q : g_quests) {
        WritePrivateProfileStringW(L"DailyQuests", (q.id + L"_p").c_str(), std::to_wstring(q.progress).c_str(), path.c_str());
        WritePrivateProfileStringW(L"DailyQuests", (q.id + L"_c").c_str(), q.completed ? L"1" : L"0", path.c_str());
    }
    for (const auto& a : g_achievements) {
        WritePrivateProfileStringW(L"Achievements", a.id.c_str(), a.unlocked ? L"1" : L"0", path.c_str());
    }
    s_questsDirty = false;
}

void FlushPersistence() {
    if (s_settingsDirty) {
        SaveSettings(g_settings);
        s_settingsDirty = false;
    }
    if (s_questsDirty) {
        SaveQuestPersistence();
    }
    s_lastFlushTime = GetTickCount64();
}

void CheckDailyQuestReset() {
    int today = GetTodayYYYYMMDD();
    if (g_settings.lastQuestDay != today) {
        g_settings.lastQuestDay = today;
        for (auto& q : g_quests) {
            q.progress  = 0;
            q.completed = false;
        }
        SaveSettings(g_settings);
        SaveQuestPersistence();
    }
}

void SetCustomBubble(const std::wstring& text, int lifeTicks) {
    s_bubbleText = text;
    s_bubbleLife = lifeTicks;
}

// ── Init ──────────────────────────────────────────────────────
void InitFeatures() {
    LoadQuotesJSON();

    g_achievements = {
        { L"first_pat",       L"\u0130lk Dokunu\u015f",      L"Karakterini ilk defa sevdin.",                  50,  false },
        { L"first_feast",     L"Gurme Dostu",                L"Marketten ilk yeme\u011fi sat\u0131n ald\u0131n.", 60,  false },
        { L"first_ko",        L"Arena \u015eampiyonu",       L"\u0130lk 3D nakavt d\u00fcellosunu ba\u015flatt\u0131n.", 80, false },
        { L"shop_collector",  L"L\u00fcks Koleksiyoncu",     L"Marketten kal\u0131c\u0131 bir aura/e\u015fya a\u00e7t\u0131n.", 120, false },
        { L"char_explorer",   L"Boyut Gezgini",              L"Farkl\u0131 bir karaktere d\u00f6n\u00fc\u015f\u00fcm yapt\u0131n.", 60, false },
        { L"sweetheart",      L"Kalp H\u0131rs\u0131z\u0131", L"\u00d6zel sevgi animasyonlar\u0131n\u0131 ke\u015ffettin.", 90, false },
        { L"sleepy_princess", L"Uyuyan Prenses",             L"Karakterini 3D yata\u011f\u0131nda uyuttun.",   75,  false },
        { L"toy_master",      L"Oyuncak Ustas\u0131",        L"Ayn\u0131 anda 5 oyuncak b\u0131rakt\u0131n.",  100, false },
        { L"fast_typer",      L"Klavye Efsanesi",            L"Dakikada 150 tu\u015f h\u0131z\u0131na ula\u015ft\u0131n.", 150, false },
        { L"rich_waifu",      L"Alt\u0131n Hazine",          L"C\u00fczdanda 1000 Alt\u0131n biriktirdin.",    200, false }
    };

    g_quests = {
        { L"feed_3",       L"Gurme Kahvalt\u0131",     L"3 kez yemek/ikram yedir",              0, 3,    65,  false },
        { L"feed_10",      L"Ziyafet Ustas\u0131",     L"G\u00fcn i\u00e7inde 10 kez yemek ver",0, 10,   150, false },
        { L"pat_5",        L"Tatl\u0131 Dokunu\u015f",  L"Karakterini 5 kez sev",                0, 5,    50,  false },
        { L"pat_20",       L"Sonsuz \u015eefkat",      L"Karakterini 20 kez sev",               0, 20,   130, false },
        { L"affection_3",  L"Kalp \u00c7arp\u0131nt\u0131s\u0131", L"3 kez \u00f6zel sevgi animasyonu oynat", 0, 3, 85, false },
        { L"sleep_bed",    L"Tatl\u0131 R\u00fcyalar", L"Karakterini 3D yata\u011f\u0131nda uyut", 0, 1, 55,  false },
        { L"char_swap_3",  L"B\u00fcy\u00fcl\u00fc D\u00f6n\u00fc\u015f\u00fcm", L"3 kez karakter de\u011fi\u015ftir", 0, 3, 65, false },
        { L"fight_1",      L"Arena Is\u0131nmas\u0131",L"1 kez 3D d\u00f6v\u00fc\u015f ba\u015flat", 0, 1, 70, false },
        { L"fight_3",      L"Arena Gladyat\u00f6r\u00fc", L"3 kez 3D d\u00f6v\u00fc\u015f yap", 0, 3,    160, false },
        { L"shop_buy_1",   L"Al\u0131\u015fveri\u015f Keyfi", L"Marketten yemek veya e\u015fya al", 0, 1, 50, false },
        { L"wpm_100",      L"Kodlama Arkada\u015f\u0131", L"Yaz\u0131 yazarak kodlama modunu a\u00e7", 0, 1, 75, false },
        { L"keys_500",     L"\u00dcretken G\u00fcn",   L"Klavyede 500 tu\u015fa bas",           0, 500,  95,  false },
        { L"keys_2000",    L"Kod Maratonu",            L"Klavyede 2000 tu\u015fa bas",          0, 2000, 180, false },
        { L"play_yarn",    L"Oyun Zaman\u0131",        L"\u0130p yuma\u011f\u0131 b\u0131rak",  0, 1,    45,  false },
        { L"toy_5",        L"Oyun Park\u0131",         L"Toplam 5 oyuncak b\u0131rak",          0, 5,    90,  false },
        { L"theme_change", L"Atmosfer Ustas\u0131",    L"I\u015f\u0131k/renk temas\u0131n\u0131 de\u011fi\u015ftir", 0, 1, 45, false },
        { L"mood_happy",   L"Tam Mutluluk",            L"Mutlulu\u011fu %95 \u00fcst\u00fcne \u00e7\u0131kar", 0, 1, 85, false },
        { L"night_owl",    L"Gece Ku\u015fu",          L"Gece 00:00\u201306:00 aras\u0131 \u00e7al\u0131\u015f", 0, 1, 110, false }
    };

    std::wstring path = GetSettingsPath();
    int today = GetTodayYYYYMMDD();
    if (g_settings.lastQuestDay == today) {
        for (auto& q : g_quests) {
            q.progress  = GetPrivateProfileIntW(L"DailyQuests", (q.id + L"_p").c_str(), 0, path.c_str());
            q.completed = GetPrivateProfileIntW(L"DailyQuests", (q.id + L"_c").c_str(), 0, path.c_str()) != 0;
        }
    } else {
        g_settings.lastQuestDay = today;
        SaveSettings(g_settings);
        SaveQuestPersistence();
    }
    for (auto& a : g_achievements) {
        a.unlocked = GetPrivateProfileIntW(L"Achievements", a.id.c_str(), 0, path.c_str()) != 0;
    }

    s_lastWpmCheck   = GetTickCount64();
    s_lastEventCheck = GetTickCount64();
}

void CleanupFeatures() {
    FlushPersistence();
    g_toys.clear();
    g_quests.clear();
    g_achievements.clear();
}

// ── Key tracking (called from neko.cpp AddKeyPress) ───────────
void AddKeyPress() {
    s_keyPressCount++;
    ProgressQuest(L"keys_500", 1);
    ProgressQuest(L"keys_2000", 1);
}

// ── Break reminder ────────────────────────────────────────────
void CheckBreakReminder(HWND /*hWnd*/) {
    static ULONGLONG s_last = 0;
    if (s_last == 0) s_last = GetTickCount64();
    if (GetTickCount64() - s_last > 45u * 60u * 1000u) {
        s_last = GetTickCount64();
        s_bubbleText = L"45 dakikad\u0131r \u00e7al\u0131\u015f\u0131yorsun! Mola ver. \u2615";
        s_bubbleLife = 80;
        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
    }
}

// ── Toy spawner ───────────────────────────────────────────────
void SpawnToy(ToyType type, int x, int y) {
    // Clamp to monitor work area so toy is always visible
    POINT pt = { x, y };
    HMONITOR hMon = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi = { sizeof(MONITORINFO) };
    RECT rc = { 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
    if (GetMonitorInfoW(hMon, &mi)) rc = mi.rcWork;
    const int sz = 24;
    x = std::max((int)rc.left, std::min(x, (int)rc.right  - sz));
    y = std::max((int)rc.top,  std::min(y, (int)rc.bottom - sz));

    if (g_toys.size() >= 12) {
        g_toys.erase(g_toys.begin());
    }
    Toy toy = { type, x, y, sz, true, false };
    g_toys.push_back(toy);

    if (type == TOY_BALL_OF_YARN) ProgressQuest(L"play_yarn");

    int toyCount = (int)std::count_if(g_toys.begin(), g_toys.end(),
                                      [](const Toy& t){ return t.active; });
    if (toyCount >= 5) {
        UnlockAchievement(L"toy_master");
    }
    ProgressQuest(L"toy_5", 1);
}

void UnlockAchievement(const std::wstring& achId) {
    for (auto& a : g_achievements) {
        if (a.id == achId && !a.unlocked) {
            a.unlocked = true;
            g_settings.coins += a.rewardCoins;
            s_settingsDirty = true;
            s_questsDirty   = true;
            std::wstring locTitle = Tr((L"ach." + a.id + L".title").c_str(), a.title.c_str());
            s_bubbleText = TrFmt(L"bubble.achUnlocked", L":trophy: Ba\u015far\u0131m: {title} (+{coins} :coin:)",
                                 L"title", locTitle, L"coins", std::to_wstring(a.rewardCoins));
            s_bubbleLife = 45;
            StagePostBurst(L"coin", 6);
            NotifySettingsWindowRefresh();
        }
    }
}

// ── Quest progression ─────────────────────────────────────────
void ProgressQuest(const std::wstring& id, int amount) {
    if (amount <= 0) return;
    CheckDailyQuestReset();
    bool changed = false;
    bool completedNow = false;
    for (auto& q : g_quests) {
        if (q.id == id && !q.completed) {
            q.progress += amount;
            changed = true;
            if (q.progress >= q.target) {
                q.progress  = q.target;
                q.completed = true;
                completedNow = true;
                g_settings.coins += q.rewardCoins;
                s_settingsDirty = true;
                std::wstring locTitle = Tr((L"quest." + q.id + L".title").c_str(), q.title.c_str());
                s_bubbleText = TrFmt(L"bubble.questDone", L":pompom: G\u00f6rev: {title} (+{coins} :coin:)",
                                     L"title", locTitle, L"coins", std::to_wstring(q.rewardCoins));
                s_bubbleLife = 50;
                StagePostBurst(L"coin", 6);
                PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
                if (g_settings.coins >= 1000) UnlockAchievement(L"rich_waifu");
            }
        }
    }
    if (changed) {
        s_questsDirty = true;
        if (completedNow || (id != L"keys_500" && id != L"keys_2000") || (s_keyPressCount % 25 == 0)) {
            NotifySettingsWindowRefresh();
        }
        if (completedNow) {
            FlushPersistence();
        }
    }
}

// ── Mouse click handler ───────────────────────────────────────
void OnMouseClick(int /*clickX*/, int /*clickY*/) {
    bool isHuman = IsHumanoidCharacter(g_settings.character);

    // Gift pickup (non-blocking: never open modal MessageBox inside WebView2/mouse callbacks!)
    if (!s_currentGift.empty()) {
        std::wstring gift = std::move(s_currentGift);
        s_currentGift.clear();
        s_bubbleText  = isHuman
            ? (L":gift: Sana hediyem: " + gift + L" Be\u011fendin mi? :heart:")
            : (L":gift: Hediye: " + gift + L" Miyav! :heart:");
        s_bubbleLife  = 28;
        StagePostBurst(L"gift", 8);
        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
        return;
    }

    // Localized per-character dialogue loaded from assets/data/quotes_<lang>.json!
    auto itChar = s_charQuotes.find(g_settings.character);
    if (itChar != s_charQuotes.end() && !itChar->second.empty()) {
        const auto& pool = itChar->second;
        s_bubbleText = pool[std::uniform_int_distribution<int>(0, (int)pool.size() - 1)(GetFeatureRNG())];
    } else {
        const CharacterInfo* ci = FindCharacterInfo(g_settings.character);
        const std::vector<std::wstring>* fallbackPool = &s_generalAnimeQuotes;
        if (!isHuman && !s_generalPetQuotes.empty()) fallbackPool = &s_generalPetQuotes;
        else if (ci && ci->species == SPECIES_NEKO_GIRL && !s_generalNekoQuotes.empty()) fallbackPool = &s_generalNekoQuotes;
        if (fallbackPool && !fallbackPool->empty()) {
            s_bubbleText = (*fallbackPool)[std::uniform_int_distribution<int>(0, (int)fallbackPool->size() - 1)(GetFeatureRNG())];
        } else {
            s_bubbleText = s_quotes[std::uniform_int_distribution<int>(0, (int)s_quotes.size() - 1)(GetFeatureRNG())];
        }
    }
    s_bubbleLife = 18;
    PlayCharacterSoundAsync(g_settings.character, g_settings.volume);

    ProgressQuest(L"pat_5");
    ProgressQuest(L"pat_20");
    UnlockAchievement(L"first_pat");
    AddCharacterBondXp(g_settings.character, 4);
}

// ── Clipboard watcher (disabled by default for privacy & zero lock contention) ──
void ProcessClipboard() {
    // Intentionally disabled: background OpenClipboard polling causes lock contention
    // in other apps and risks retaining sensitive clipboard data (passwords/2FA).
}

// ── Random events ─────────────────────────────────────────────
void TriggerRandomEvent() {
    bool isEn = (g_settings.language == L"en");
    int roll = std::uniform_int_distribution<int>(0, 4)(GetFeatureRNG());
    if (roll == 0) {
        s_hiccupsActive = true;
        s_hiccupTicks   = 20;
        s_bubbleText    = isEn ? L"Got the hiccups! *hic* :blush:" : L"H\u0131\u00e7k\u0131r\u0131k tuttu! *h\u0131p* :blush:";
        s_bubbleLife    = 30;
    } else if (roll == 1) {
        s_sleepwalking  = true;
        s_bubbleText    = isEn ? L"Zzz... (Sleepwalking mode) :zzz:" : L"Zzz... (Uyurgezer mod) :zzz:";
        s_bubbleLife    = 40;
    } else if (roll == 2) {
        s_currentGift   = isEn ? L"A lovely blossom! :sakura:" : L"G\u00fczel bir \u00e7i\u00e7ek! :sakura:";
        s_bubbleText    = isEn ? L"I have a gift for you! Click me! :gift:" : L"Sana hediyem var! T\u0131kla! :gift:";
        s_bubbleLife    = 999999;
    } else if (roll == 3) {
        s_isHideSeek    = true;
        s_hideSeekTicks = 40;
        s_bubbleText    = isEn ? L"Let's play hide and seek! :sparkle:" : L"Saklamba\u00e7 oynayal\u0131m! :sparkle:";
        s_bubbleLife    = 35;
    } else {
        auto itChar = s_charQuotes.find(g_settings.character);
        if (itChar != s_charQuotes.end() && !itChar->second.empty()) {
            const auto& pool = itChar->second;
            s_bubbleText = pool[std::uniform_int_distribution<int>(0, (int)pool.size() - 1)(GetFeatureRNG())];
        } else {
            s_bubbleText = isEn ? L"Sending you good vibes! :heart_spark:" : L"Sana harika bir enerji g\u00f6nderiyorum! :heart_spark:";
        }
        s_bubbleLife = 25;
    }
}

// ── Main feature update (called every logic tick) ─────────────
void UpdateFeatures(double /*catX*/, double /*catY*/, int /*catSize*/) {
    // Speech bubble countdown
    if (s_bubbleLife > 0) {
        s_bubbleLife--;
        if (s_bubbleLife == 0) s_bubbleText = L"";
    }

    ULONGLONG now = GetTickCount64();

    // WPM tracker (every 10s)
    if (now - s_lastWpmCheck > 10000) {
        g_typingSpeed    = s_keyPressCount * 6;
        s_keyPressCount  = 0;
        s_lastWpmCheck   = now;

        if (g_typingSpeed >= 100) ProgressQuest(L"wpm_100");
        if (g_typingSpeed >= 150) UnlockAchievement(L"fast_typer");
    }

    // Debounced persistence flush (at most every 5 seconds for incremental quest progress)
    if ((s_questsDirty || s_settingsDirty) && (now - s_lastFlushTime >= 5000)) {
        FlushPersistence();
    }

    // System checks + lively periodic speech bubbles (every 10s)
    if (now - s_lastEventCheck > 10000) {
        s_lastEventCheck = now;

        if (g_happinessLevel >= 95) ProgressQuest(L"mood_happy");
        if (g_settings.coins >= 1000) UnlockAchievement(L"rich_waifu");

        // Battery
        SYSTEM_POWER_STATUS pwr;
        if (GetSystemPowerStatus(&pwr)) {
            if (pwr.BatteryLifePercent < 20 && pwr.BatteryLifePercent != 255 &&
                !(pwr.ACLineStatus & 1) && s_bubbleLife == 0 && !s_lowBatteryQuotes.empty()) {
                s_bubbleText = s_lowBatteryQuotes[std::uniform_int_distribution<int>(0, (int)s_lowBatteryQuotes.size() - 1)(GetFeatureRNG())];
                s_bubbleLife = 14;
            }
        }

        // RAM
        MEMORYSTATUSEX mem; mem.dwLength = sizeof(mem);
        if (GlobalMemoryStatusEx(&mem) && mem.dwMemoryLoad > 85 && s_bubbleLife == 0 && !s_highRamQuotes.empty()) {
            s_bubbleText = s_highRamQuotes[std::uniform_int_distribution<int>(0, (int)s_highRamQuotes.size() - 1)(GetFeatureRNG())];
            s_bubbleLife = 14;
        }

        // Night owl quest
        SYSTEMTIME lt; GetLocalTime(&lt);
        if (lt.wHour >= 0 && lt.wHour < 6) ProgressQuest(L"night_owl");

        // Lively random quote/event (65% chance when no bubble active)
        if (s_bubbleLife == 0 && std::uniform_int_distribution<int>(0, 99)(GetFeatureRNG()) < 65) {
            if (IsHumanoidCharacter(g_settings.character)) {
                int idx = std::uniform_int_distribution<int>(0, (int)(sizeof(s_animeQuotesFallback)/sizeof(s_animeQuotesFallback[0])) - 1)(GetFeatureRNG());
                s_bubbleText = s_animeQuotesFallback[idx];
                s_bubbleLife = 13;
            } else {
                TriggerRandomEvent();
            }
        }
    }
}

// ── Toy drawing ───────────────────────────────────────────────
static void DrawToyIcon(Graphics& g, ToyType type, int x, int y, int sz) {
    Pen black(Color(255,0,0,0), 1.5f);

    switch (type) {
    case TOY_BALL_OF_YARN: {
        SolidBrush red(Color(255,220,50,50));
        g.FillEllipse(&red,   x, y, sz, sz);
        g.DrawEllipse(&black, x, y, sz, sz);
        g.DrawArc(&black, Rect(x+2,  y+2,  sz-4, sz-4), 45, 180);
        g.DrawArc(&black, Rect(x+4,  y+4,  sz-8, sz-8), 135, 180);
        break;
    }
    case TOY_LASER_DOT: {
        SolidBrush glow(Color(120,255,100,100)), red(Color(255,255,0,0));
        g.FillEllipse(&glow, x-4, y-4, sz+8, sz+8);
        g.FillEllipse(&red,  x,   y,   sz,   sz);
        break;
    }
    case TOY_WATER_BOWL: {
        SolidBrush gray(Color(255,200,200,205)), blue(Color(255,80,160,240));
        g.FillEllipse(&gray, x,   y+4, sz,   sz-4);
        g.FillEllipse(&blue, x+2, y+6, sz-4, sz-8);
        g.DrawEllipse(&black,x,   y+4, sz,   sz-4);
        break;
    }
    case TOY_MOUSE_TOY: {
        SolidBrush gray(Color(255,140,140,140));
        g.FillEllipse(&gray, x+4, y+6, sz-8, sz-12);
        g.DrawLine(&black, x+sz-4, y+10, x+sz+4, y+14); // tail
        g.FillEllipse(&gray, x+2, y+4, 4, 4); // ear
        g.FillEllipse(&gray, x+8, y+4, 4, 4);
        break;
    }
    case TOY_FEATHER: {
        SolidBrush purple(Color(255,180,80,220));
        Pen stem(Color(255,120,60,30), 1.5f);
        g.DrawLine(&stem, x+sz/2, y+sz, x+sz/2, y);
        for (int i = 0; i < 5; ++i) {
            g.DrawLine(&black,
                x+sz/2, y+4+i*4,
                x+sz/2 + (i%2==0?6:-6), y+2+i*4);
        }
        break;
    }
    case TOY_BOUNCY_BALL: {
        SolidBrush ball(Color(255,60,200,100));
        g.FillEllipse(&ball, x, y, sz, sz);
        SolidBrush shine(Color(100,255,255,255));
        g.FillEllipse(&shine, x+3, y+3, sz/3, sz/3);
        break;
    }
    case TOY_CATNIP: {
        SolidBrush green(Color(255,60,180,80));
        g.FillEllipse(&green, x,     y+sz/3, sz,     2*sz/3);
        g.FillEllipse(&green, x+sz/4, y,     sz/2,   sz/2);
        break;
    }
    case TOY_FOOD_BOWL: {
        SolidBrush gray(Color(255,200,200,200)), brown(Color(255,160,100,40));
        g.FillEllipse(&gray,  x,   y+4, sz,   sz-4);
        g.FillEllipse(&brown, x+2, y+6, sz-4, sz-8);
        g.DrawEllipse(&black, x,   y+4, sz,   sz-4);
        break;
    }
    default: {
        SolidBrush box(Color(255,180,120,60));
        g.FillRectangle(&box,  x, y+4, sz, sz-8);
        g.DrawRectangle(&black,x, y+4, sz, sz-8);
        break;
    }
    }
}

// ── DrawFeatures (called from render.cpp) ─────────────────────
void DrawFeatures(Graphics& g, int catX, int catY, int catSize) {
    // 1. Speech bubble
    if (!s_bubbleText.empty()) {
        Font    font(L"Segoe UI", 9, FontStyleRegular);
        SolidBrush bg(Color(240,255,255,255)), fg(Color(255,20,20,20));
        Pen     border(Color(255,180,180,190), 1.0f);

        StringFormat fmt;
        fmt.SetAlignment(StringAlignmentCenter);
        fmt.SetLineAlignment(StringAlignmentCenter);
        fmt.SetFormatFlags(StringFormatFlagsLineLimit);
        fmt.SetTrimming(StringTrimmingWord);

        RectF layout(0.f, 0.f, 220.f, 120.f);
        RectF bbox;
        g.MeasureString(s_bubbleText.c_str(), -1, &font, layout, &fmt, &bbox);

        float bw = std::max(bbox.Width  + 24.f, 130.f);
        float bh = std::max(bbox.Height + 16.f,  40.f);

        float bx = catX + catSize / 2.0f - bw / 2.0f;
        float by = (float)(catY - bh - 14);

        // Keep bubble on screen (horizontal clamp)
        bx = std::max(2.f, bx);

        RectF br(bx, by, bw, bh);
        g.FillRectangle(&bg, br);
        g.DrawRectangle(&border, br);

        // Tail triangle
        PointF tail[] = {
            PointF(catX + catSize/2.0f - 6.f, (float)(catY - 14)),
            PointF(catX + catSize/2.0f + 6.f, (float)(catY - 14)),
            PointF(catX + catSize/2.0f,        (float)(catY - 4))
        };
        g.FillPolygon(&bg, tail, 3);
        g.DrawLine(&border, tail[0], tail[2]);
        g.DrawLine(&border, tail[1], tail[2]);

        RectF tr(bx+8.f, by+6.f, bw-16.f, bh-12.f);
        g.DrawString(s_bubbleText.c_str(), -1, &font, tr, &fmt, &fg);
    }

    // 2. Cat name tag (subtle, small, below cat)
    if (g_catName != L"Keday" && !g_catName.empty()) {
        Font tagFont(L"Segoe UI", 7, FontStyleRegular);
        SolidBrush tagFg(Color(200, 80, 80, 80));
        g.DrawString(g_catName.c_str(), -1, &tagFont,
                     PointF((float)(catX + catSize/2 - 20), (float)(catY + catSize + 2)),
                     &tagFg);
    }

    // 3. Active toys (convert screen coordinates to local window DC space)
    int winLeft = (int)g_nekoX - catX;
    int winTop  = (int)g_nekoY - catY;
    for (const auto& toy : g_toys) {
        if (toy.active) {
            DrawToyIcon(g, toy.type, toy.x - winLeft, toy.y - winTop, toy.size);
        }
    }
}

// ── Quest status string (for tray tooltip) ────────────────────
std::wstring GetQuestsStatusString() {
    int done = 0;
    for (const auto& q : g_quests) if (q.completed) done++;
    return TrFmt(L"tray.tooltipQuests", L"Keday \u2013 G\u00f6revler: {done}/{total} Tamamland\u0131",
                 L"done", std::to_wstring(done), L"total", std::to_wstring(g_quests.size()));
}

const std::wstring& GetCurrentBubbleText() {
    return s_bubbleText;
}

// ── Character Bond Level & XP System (%APPDATA%\Keday\bonds.ini) ──
namespace {
std::unordered_map<std::wstring, int> s_bondXpCache;

std::wstring GetBondsPath() {
    wchar_t path[MAX_PATH];
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_APPDATA, NULL, 0, path))) {
        PathAppendW(path, L"Keday");
        CreateDirectoryW(path, NULL);
        PathAppendW(path, L"bonds.ini");
        return path;
    }
    return L"bonds.ini";
}

std::wstring SanitizeBondKey(const std::wstring& id) {
    std::wstring out;
    out.reserve(id.size());
    for (wchar_t c : id) {
        if ((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') || c == L'_' || c == L'-') {
            out.push_back(c);
        } else {
            out.push_back(L'_');
        }
    }
    return out.empty() ? L"default" : out;
}
} // namespace

int GetCharacterBondXp(const std::wstring& charId) {
    std::wstring key = SanitizeBondKey(charId);
    auto it = s_bondXpCache.find(key);
    if (it != s_bondXpCache.end()) return it->second;
    int xp = GetPrivateProfileIntW(L"BondXP", key.c_str(), 0, GetBondsPath().c_str());
    if (xp < 0) xp = 0;
    s_bondXpCache[key] = xp;
    return xp;
}

int GetCharacterBondLevel(const std::wstring& charId) {
    int xp = GetCharacterBondXp(charId);
    int lv = 1 + (int)std::floor(std::sqrt((double)xp / 25.0));
    return std::clamp(lv, 1, 20);
}

int GetBondCurrentLevelFloorXp(int level) {
    int lv = std::clamp(level, 1, 20);
    return (lv - 1) * (lv - 1) * 25;
}

int GetBondNextLevelXp(int level) {
    int lv = std::clamp(level, 1, 20);
    if (lv >= 20) return 19 * 19 * 25;
    return lv * lv * 25;
}

std::wstring GetBondRankTitle(int level) {
    if (level >= 20) return Tr(L"bond.rank7", L"Ebedi Efsane");
    if (level >= 15) return Tr(L"bond.rank6", L"Kraliyet Ba\u011f\u0131");
    if (level >= 10) return Tr(L"bond.rank5", L"Ruh \u0130kizi");
    if (level >= 6)  return Tr(L"bond.rank4", L"G\u00fcvenilir Yolda\u015f");
    if (level >= 3)  return Tr(L"bond.rank3", L"Yak\u0131n Arkada\u015f");
    if (level >= 2)  return Tr(L"bond.rank2", L"S\u0131cak Dost");
    return Tr(L"bond.rank1", L"Yeni Tan\u0131\u015f\u0131k");
}

void AddCharacterBondXp(const std::wstring& charId, int deltaXp) {
    if (deltaXp <= 0) return;
    std::wstring key = SanitizeBondKey(charId);
    int oldXp = GetCharacterBondXp(charId);
    int oldLv = GetCharacterBondLevel(charId);
    int newXp = (std::min)(999999, oldXp + deltaXp);
    s_bondXpCache[key] = newXp;
    WritePrivateProfileStringW(L"BondXP", key.c_str(), std::to_wstring(newXp).c_str(), GetBondsPath().c_str());

    int newLv = GetCharacterBondLevel(charId);
    if (newLv > oldLv) {
        int bonusCoins = newLv * 15;
        g_settings.coins += bonusCoins;
        SaveSettings(g_settings);
        s_bubbleText = TrFmt(
            L"bubble.bondLevelUp",
            L"Seviye Atlad\u0131k! Ba\u011f Sv.{level} ({rank})! +{coins} :coin: :heart_spark:",
            L"level", std::to_wstring(newLv),
            L"rank", GetBondRankTitle(newLv),
            L"coins", std::to_wstring(bonusCoins));
        s_bubbleLife = 52;
        StagePostBurst(L"heart_spark", 8);
        StagePostBurst(L"coin", 5);
        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
    }
    NotifySettingsWindowRefresh();
}
