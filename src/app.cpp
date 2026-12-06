// app.cpp – Single-Atlas Low-RAM State & Unlocked PNG Loader
#include "app.h"
#include <shlwapi.h>
#include <fstream>
#include <vector>
#include <unordered_map>

using namespace Gdiplus;

HINSTANCE    g_hInstance         = NULL;
HWND         g_hMainWnd          = NULL;
Settings     g_settings;
bool         g_bVisible          = true;

Bitmap*      g_pAtlasBmp         = nullptr;
int          g_atlasCellW        = ATLAS_CELL;
int          g_atlasCellH        = ATLAS_CELL;
std::wstring g_lastLoadedChar    = L"";

double       g_nekoX             = 220.0;
double       g_nekoY             = 220.0;
NekoState    g_currentState      = STATE_IDLE;
int          g_currentFrameIndex = 0;
int          g_idleTicks         = 0;

bool         g_isDragging        = false;
POINT        g_dragStartMousePos = { 0, 0 };
POINT        g_dragStartWndPos   = { 0, 0 };
POINT        g_lastMousePos      = { 0, 0 };
bool         g_isFalling         = false;
double       g_velocityX         = 0.0;
double       g_velocityY         = 0.0;
double       g_animTimeSec       = 0.0;
double       g_walkPhase         = 0.0;
double       g_climbPhase        = 0.0;
double       g_smoothVelX        = 0.0;
double       g_smoothVelY        = 0.0;
double       g_bounceEnergy      = 0.0;

std::vector<HeartParticle> g_particles;

bool         g_isFeeding         = false;
double       g_fishX             = 0.0;
double       g_fishY             = 0.0;
int          g_feedTicks         = 0;

bool         g_isWanderActive    = false;
double       g_wanderTargetX     = 0.0;
double       g_wanderTargetY     = 0.0;

int          g_happinessLevel    = 85;
std::atomic<bool> g_soundPlaying{false};
bool         g_isFighting        = false;
int          g_fightTicks        = 0;
std::wstring g_fightOpponent     = L"";
std::wstring g_fightHeroOverride = L"";
bool         g_debugMode         = false;
int          g_currentFoodIdx    = 0;
int          g_currentEatAnimIdx = -1;
int          g_forcedKoIdx       = -1;
bool         g_instantKoTest     = false;
int          g_currentAffectionIdx = 0;
int          g_currentSleepIdx     = 0;
int          g_affectionTicks      = 0;
int          g_sleepTicks          = 0;
bool         g_isBedWaking         = false;
int          g_activeToyType       = 0;
int          g_activeToyTicks      = 0;
int          g_pomodoroMode        = 0;
bool         g_pomodoroPaused      = false;
int          g_pomodoroRemainSec   = 1500;

namespace {

struct FoodCatalogEntry {
    int price = 30;
    std::wstring name;
};

struct MarketCatalogEntry {
    int bit = 0;
    int price = 150;
    std::wstring slot;
    int val = 0;
};

std::vector<FoodCatalogEntry>   s_foodCatalog;
std::vector<MarketCatalogEntry> s_marketCatalog;
std::vector<std::wstring>       s_affectionLabels;
std::vector<std::wstring>       s_sleepLabels;
bool                            s_catalogsLoaded = false;
std::unordered_map<std::wstring, std::wstring> s_langDict;
std::wstring                    s_loadedLangCode;

static std::wstring ReadUtf8FileW(const std::wstring& path) {
    HANDLE hFile = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                               NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) return L"";
    LARGE_INTEGER sz = {};
    if (!GetFileSizeEx(hFile, &sz) || sz.QuadPart <= 0 || sz.QuadPart > 2 * 1024 * 1024) {
        CloseHandle(hFile);
        return L"";
    }
    std::string raw((size_t)sz.QuadPart, '\0');
    DWORD readBytes = 0;
    bool ok = ReadFile(hFile, &raw[0], (DWORD)sz.QuadPart, &readBytes, NULL) != FALSE;
    CloseHandle(hFile);
    if (!ok || readBytes == 0) return L"";
    raw.resize(readBytes);
    int wlen = MultiByteToWideChar(CP_UTF8, 0, raw.data(), (int)raw.size(), NULL, 0);
    if (wlen <= 0) return L"";
    std::wstring out((size_t)wlen, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, raw.data(), (int)raw.size(), &out[0], wlen);
    return out;
}

static std::wstring UnescapeJsonStr(const std::wstring& s) {
    std::wstring out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == L'\\' && i + 1 < s.size()) {
            wchar_t n = s[++i];
            if (n == L'"' || n == L'\\' || n == L'/') out.push_back(n);
            else if (n == L'n') out.push_back(L'\n');
            else if (n == L't') out.push_back(L'\t');
            else if (n == L'u' && i + 4 < s.size()) {
                unsigned int cp = 0;
                bool valid = true;
                for (int k = 1; k <= 4; ++k) {
                    wchar_t h = s[i + k];
                    cp <<= 4;
                    if (h >= L'0' && h <= L'9') cp |= (unsigned int)(h - L'0');
                    else if (h >= L'a' && h <= L'f') cp |= (unsigned int)(h - L'a' + 10);
                    else if (h >= L'A' && h <= L'F') cp |= (unsigned int)(h - L'A' + 10);
                    else { valid = false; break; }
                }
                if (valid) { out.push_back((wchar_t)cp); i += 4; }
            }
        } else {
            out.push_back(s[i]);
        }
    }
    return out;
}

static std::vector<std::wstring> ExtractJsonArrayObjects(const std::wstring& text, const std::wstring& arrayKey) {
    std::vector<std::wstring> objs;
    std::wstring keyTok = L"\"" + arrayKey + L"\"";
    size_t pos = text.find(keyTok);
    if (pos == std::wstring::npos) return objs;
    pos = text.find(L'[', pos + keyTok.size());
    if (pos == std::wstring::npos) return objs;

    bool inStr = false;
    bool esc = false;
    int braceDepth = 0;
    size_t objStart = std::wstring::npos;
    for (size_t i = pos + 1; i < text.size(); ++i) {
        wchar_t c = text[i];
        if (inStr) {
            if (esc) { esc = false; }
            else if (c == L'\\') { esc = true; }
            else if (c == L'"') { inStr = false; }
            continue;
        }
        if (c == L'"') { inStr = true; continue; }
        if (c == L']' && braceDepth == 0) break;
        if (c == L'{') {
            if (braceDepth == 0) objStart = i;
            braceDepth++;
        } else if (c == L'}') {
            braceDepth--;
            if (braceDepth == 0 && objStart != std::wstring::npos) {
                objs.push_back(text.substr(objStart, i - objStart + 1));
                objStart = std::wstring::npos;
            }
        }
    }
    return objs;
}

static bool ExtractJsonStringField(const std::wstring& obj, const std::wstring& field, std::wstring& outVal) {
    std::wstring tok = L"\"" + field + L"\"";
    size_t p = obj.find(tok);
    if (p == std::wstring::npos) return false;
    p = obj.find(L':', p + tok.size());
    if (p == std::wstring::npos) return false;
    p = obj.find(L'"', p + 1);
    if (p == std::wstring::npos) return false;
    size_t start = p + 1;
    bool esc = false;
    for (size_t i = start; i < obj.size(); ++i) {
        if (esc) { esc = false; continue; }
        if (obj[i] == L'\\') { esc = true; continue; }
        if (obj[i] == L'"') {
            outVal = UnescapeJsonStr(obj.substr(start, i - start));
            return true;
        }
    }
    return false;
}

static bool ExtractJsonIntField(const std::wstring& obj, const std::wstring& field, int& outVal) {
    std::wstring tok = L"\"" + field + L"\"";
    size_t p = obj.find(tok);
    if (p == std::wstring::npos) return false;
    p = obj.find(L':', p + tok.size());
    if (p == std::wstring::npos) return false;
    ++p;
    while (p < obj.size() && (obj[p] == L' ' || obj[p] == L'\t')) ++p;
    if (p >= obj.size()) return false;
    wchar_t* endPtr = nullptr;
    long v = wcstol(obj.c_str() + p, &endPtr, 10);
    if (endPtr == obj.c_str() + p) return false;
    outVal = (int)v;
    return true;
}

static void EnsureCatalogsLoaded() {
    if (s_catalogsLoaded) return;
    s_catalogsLoaded = true;

    const std::wstring dataDir = GetExeDir() + L"\\assets\\data\\";

    // 1. Foods catalog
    std::wstring foodsJson = ReadUtf8FileW(dataDir + L"foods.json");
    if (!foodsJson.empty()) {
        for (const auto& obj : ExtractJsonArrayObjects(foodsJson, L"foods")) {
            if (s_foodCatalog.size() >= 100) break;
            FoodCatalogEntry e;
            ExtractJsonIntField(obj, L"price", e.price);
            if (e.price < 0) e.price = 0;
            ExtractJsonStringField(obj, L"name", e.name);
            if (!e.name.empty()) s_foodCatalog.push_back(e);
        }
    }
    if (s_foodCatalog.empty()) {
        static const int kDefaultFoodPrices[IDM_FOOD_COUNT] = {
            45, 55, 15, 25, 25, 35, 50, 45, 50, 20, 30, 55,
            60, 40, 30, 35, 40, 35, 30, 65, 35, 20, 30, 20
        };
        static const wchar_t* kDefaultFoodNames[IDM_FOOD_COUNT] = {
            L"Tonkotsu Ramen", L"Somon Nigiri & Maki", L"\u00dc\u00e7gen Onigiri",
            L"\u00dc\u00e7 Renkli Hanami Dango", L"\u00c7ikolatal\u0131 Taiyaki", L"Osaka Takoyaki",
            L"\u00d6zel Okul Bentosu", L"\u00c7\u0131t\u0131r Katsu K\u00f6ri", L"\u00c7ilekli Shortcake",
            L"Pembe Soslu Donut", L"\u00dc\u00e7 Top Dondurma", L"\u00c7ilekli Kupa Parfe",
            L"Frans\u0131z Makaron Seti", L"Alt\u0131n Yald\u0131zl\u0131 \u00c7ikolata", L"Karamelli Purin Puding",
            L"Uzayan Peynirli Pizza", L"\u00c7ift Katl\u0131 Cheeseburger", L"Soslu Hatay D\u00fcr\u00fcm",
            L"\u00c7\u0131t\u0131r Limonlu Lahmacun", L"Antep F\u0131st\u0131kl\u0131 Baklava", L"Tapiokal\u0131 Bubble Tea",
            L"Pembe \u00c7ilekli S\u00fct", L"K\u00f6p\u00fckl\u00fc Matcha Latte", L"Buz Gibi Karpuz Dilimi"
        };
        for (int i = 0; i < IDM_FOOD_COUNT; ++i) {
            s_foodCatalog.push_back({ kDefaultFoodPrices[i], kDefaultFoodNames[i] });
        }
    }

    // 2. Market catalog
    std::wstring marketJson = ReadUtf8FileW(dataDir + L"market.json");
    if (!marketJson.empty()) {
        int idxCounter = 0;
        for (const auto& obj : ExtractJsonArrayObjects(marketJson, L"marketItems")) {
            if (s_marketCatalog.size() >= 31) break;
            MarketCatalogEntry m;
            m.bit = (1 << idxCounter);
            ExtractJsonIntField(obj, L"bit", m.bit);
            ExtractJsonIntField(obj, L"price", m.price);
            if (m.price < 0) m.price = 0;
            ExtractJsonStringField(obj, L"slot", m.slot);
            ExtractJsonIntField(obj, L"val", m.val);
            s_marketCatalog.push_back(m);
            ++idxCounter;
        }
    }
    if (s_marketCatalog.empty()) {
        static const int kPrices[8] = { 120, 150, 180, 140, 200, 160, 175, 220 };
        static const wchar_t* kSlots[8] = { L"aura", L"aura", L"aura", L"aura", L"aura", L"gear", L"gear", L"bed" };
        static const int kVals[8] = { 1, 2, 3, 4, 5, 1, 2, 1 };
        for (int i = 0; i < 8; ++i) {
            s_marketCatalog.push_back({ 1 << i, kPrices[i], kSlots[i], kVals[i] });
        }
    }

    // 3. Life animations (Affection & Bed Sleep labels)
    std::wstring lifeJson = ReadUtf8FileW(dataDir + L"life_animations.json");
    if (!lifeJson.empty()) {
        for (const auto& obj : ExtractJsonArrayObjects(lifeJson, L"affectionAnimations")) {
            if (s_affectionLabels.size() >= 50) break;
            std::wstring lbl;
            if (ExtractJsonStringField(obj, L"label", lbl) && !lbl.empty()) {
                s_affectionLabels.push_back(lbl);
            }
        }
        for (const auto& obj : ExtractJsonArrayObjects(lifeJson, L"bedSleepAnimations")) {
            if (s_sleepLabels.size() >= 50) break;
            std::wstring lbl;
            if (ExtractJsonStringField(obj, L"label", lbl) && !lbl.empty()) {
                s_sleepLabels.push_back(lbl);
            }
        }
    }
    if (s_affectionLabels.empty()) {
        static const wchar_t* kDefAff[IDM_AFFECTION_COUNT] = {
            L"01 \u2022 Ba\u015f Ok\u015fama Keyfi", L"02 \u2022 Ekrana U\u00e7an \u00d6p\u00fcc\u00fck & G\u00f6z K\u0131rpma",
            L"03 \u2022 \u0130dol Z\u0131plamas\u0131 & Neon Kalp", L"04 \u2022 Utanga\u00e7 Parmak Ucu & K\u0131zarma",
            L"05 \u2022 Ekrana Yakla\u015f\u0131p S\u0131cac\u0131k Sar\u0131lma", L"06 \u2022 Bale D\u00f6n\u00fc\u015f\u00fc & Zafer Pozu",
            L"07 \u2022 Kalp Minderde Yanak Tutup Erime", L"08 \u2022 Kedi Patisi (Nyaa~) Dans\u0131",
            L"09 \u2022 Zarif Kraliyet Reverans\u0131", L"10 \u2022 Ponponlu Amigo Tezah\u00fcrat\u0131",
            L"11 \u2022 Ba\u015f \u00dcst\u00fc I\u015f\u0131kl\u0131 Dev Kalp", L"12 \u2022 S\u00fcrpriz G\u00fcl Buketi Uzatma"
        };
        for (int i = 0; i < IDM_AFFECTION_COUNT; ++i) s_affectionLabels.push_back(kDefAff[i]);
    }
    if (s_sleepLabels.empty()) {
        static const wchar_t* kDefSlp[IDM_SLEEP_COUNT] = {
            L"01 \u2022 Yast\u0131\u011fa Sar\u0131l\u0131p Yan K\u0131vr\u0131lma", L"02 \u2022 S\u0131rt\u00fcst\u00fc Prenses Uykusu",
            L"03 \u2022 Dakimakura Yast\u0131\u011fa Bacak At\u0131p Sar\u0131lma", L"04 \u2022 Uykusunda Sa\u011fa-Sola D\u00f6nme",
            L"05 \u2022 Yorgan\u0131n Alt\u0131ndan G\u00f6zetleme", L"06 \u2022 Y\u00fcz\u00fcst\u00fc Uzan\u0131p Ayak Sallama",
            L"07 \u2022 Yatak Kenar\u0131nda Uyuklay\u0131p \u0130rkilme", L"08 \u2022 Yatakta Oturup Esneyerek Gerinme"
        };
        for (int i = 0; i < IDM_SLEEP_COUNT; ++i) s_sleepLabels.push_back(kDefSlp[i]);
    }
}

static void ParseFlatJsonMap(const std::wstring& text, std::unordered_map<std::wstring, std::wstring>& outMap) {
    size_t i = 0;
    const size_t n = text.size();
    auto skipWs = [&]() {
        while (i < n && (text[i] == L' ' || text[i] == L'\t' || text[i] == L'\r' || text[i] == L'\n' || text[i] == L',')) ++i;
    };
    auto readStr = [&](std::wstring& out) -> bool {
        skipWs();
        if (i >= n || text[i] != L'"') return false;
        ++i;
        size_t start = i;
        bool esc = false;
        while (i < n) {
            if (esc) { esc = false; ++i; continue; }
            if (text[i] == L'\\') { esc = true; ++i; continue; }
            if (text[i] == L'"') {
                out = UnescapeJsonStr(text.substr(start, i - start));
                ++i;
                return true;
            }
            ++i;
        }
        return false;
    };
    size_t open = text.find(L'{');
    if (open == std::wstring::npos) return;
    i = open + 1;
    while (i < n) {
        skipWs();
        if (i >= n || text[i] == L'}') break;
        std::wstring k, v;
        if (!readStr(k)) break;
        skipWs();
        if (i >= n || text[i] != L':') break;
        ++i;
        if (!readStr(v)) break;
        outMap[k] = v;
    }
}

} // namespace

void ReloadDataCatalogs() {
    s_foodCatalog.clear();
    s_marketCatalog.clear();
    s_affectionLabels.clear();
    s_sleepLabels.clear();
    s_catalogsLoaded = false;
    EnsureCatalogsLoaded();
}

void LoadLanguagePack(const std::wstring& langCode) {
    std::wstring safe;
    for (wchar_t c : langCode) {
        if ((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') || c == L'_' || c == L'-') {
            safe.push_back((c >= L'A' && c <= L'Z') ? (wchar_t)(c - L'A' + L'a') : c);
        }
    }
    if (safe.empty()) safe = L"tr";
    if (safe == s_loadedLangCode && !s_langDict.empty()) return;

    s_langDict.clear();
    const std::wstring langDir = GetExeDir() + L"\\assets\\lang\\";
    // Load tr.json first as base fallback, then overlay selected language
    std::wstring baseJson = ReadUtf8FileW(langDir + L"tr.json");
    if (!baseJson.empty()) ParseFlatJsonMap(baseJson, s_langDict);
    if (safe != L"tr") {
        std::wstring selJson = ReadUtf8FileW(langDir + safe + L".json");
        if (!selJson.empty()) ParseFlatJsonMap(selJson, s_langDict);
    }
    s_loadedLangCode = safe;
}

std::wstring Tr(const wchar_t* key, const wchar_t* fallback) {
    if (s_loadedLangCode.empty()) LoadLanguagePack(g_settings.language);
    if (!key) return fallback ? fallback : L"";
    auto it = s_langDict.find(key);
    if (it != s_langDict.end() && !it->second.empty()) return it->second;
    return fallback ? fallback : key;
}

std::wstring TrFmt(const wchar_t* key, const wchar_t* fallback,
                   const std::wstring& p1Key, const std::wstring& p1Val,
                   const std::wstring& p2Key, const std::wstring& p2Val,
                   const std::wstring& p3Key, const std::wstring& p3Val) {
    std::wstring s = Tr(key, fallback);
    auto replaceAll = [&](const std::wstring& token, const std::wstring& val) {
        if (token.empty()) return;
        std::wstring pat = L"{" + token + L"}";
        size_t pos = 0;
        while ((pos = s.find(pat, pos)) != std::wstring::npos) {
            s.replace(pos, pat.size(), val);
            pos += val.size();
        }
    };
    replaceAll(p1Key, p1Val);
    replaceAll(p2Key, p2Val);
    replaceAll(p3Key, p3Val);
    return s;
}

int GetFoodCount() {
    EnsureCatalogsLoaded();
    return (int)s_foodCatalog.size();
}

int GetFoodPrice(int foodIdx) {
    EnsureCatalogsLoaded();
    int n = (int)s_foodCatalog.size();
    if (n <= 0) return 30;
    int idx = ((foodIdx % n) + n) % n;
    return s_foodCatalog[idx].price;
}

std::wstring GetFoodName(int foodIdx) {
    EnsureCatalogsLoaded();
    int n = (int)s_foodCatalog.size();
    if (n <= 0) return L"Yemek";
    int idx = ((foodIdx % n) + n) % n;
    return s_foodCatalog[idx].name;
}

int GetMarketItemCount() {
    EnsureCatalogsLoaded();
    return (int)s_marketCatalog.size();
}

int GetMarketItemPrice(int itemIdx) {
    EnsureCatalogsLoaded();
    if (itemIdx < 0 || itemIdx >= (int)s_marketCatalog.size()) return 9999;
    return s_marketCatalog[itemIdx].price;
}

int GetMarketItemBit(int itemIdx) {
    EnsureCatalogsLoaded();
    if (itemIdx < 0 || itemIdx >= (int)s_marketCatalog.size()) return 0;
    return s_marketCatalog[itemIdx].bit;
}

std::wstring GetMarketItemSlot(int itemIdx) {
    EnsureCatalogsLoaded();
    if (itemIdx < 0 || itemIdx >= (int)s_marketCatalog.size()) return L"";
    return s_marketCatalog[itemIdx].slot;
}

int GetMarketItemVal(int itemIdx) {
    EnsureCatalogsLoaded();
    if (itemIdx < 0 || itemIdx >= (int)s_marketCatalog.size()) return 0;
    return s_marketCatalog[itemIdx].val;
}

int GetAffectionCount() {
    EnsureCatalogsLoaded();
    return (int)s_affectionLabels.size();
}

std::wstring GetAffectionLabel(int idx) {
    EnsureCatalogsLoaded();
    int n = (int)s_affectionLabels.size();
    if (n <= 0) return L"Sevgi";
    int safe = ((idx % n) + n) % n;
    return s_affectionLabels[safe];
}

int GetSleepCount() {
    EnsureCatalogsLoaded();
    return (int)s_sleepLabels.size();
}

std::wstring GetSleepLabel(int idx) {
    EnsureCatalogsLoaded();
    int n = (int)s_sleepLabels.size();
    if (n <= 0) return L"Uyku";
    int safe = ((idx % n) + n) % n;
    return s_sleepLabels[safe];
}

static const CharacterInfo s_allCharacters[] = {
    { L"rias_gremory", L"Rias Gremory", L"Kızıl Yıkım Düşesi • DxD", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"succubus_akeno", L"Akeno Himejima", L"Yıldırım Rahibesi • Sukkubus", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"bunny_girl", L"Usagi Kurokawa", L"Gece Kulübü Ası • Siyah Tavşan", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"zero_two", L"Zero Two", L"Kızıl Boynuzlu FranXX Pilotu", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"kurumi_3d", L"Kurumi Tokisaki", L"Zamanın Gölge İmparatoriçesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"tamamo_kitsune", L"Tamamo-no-Mae", L"Dokuz Kuyruklu Tilki Tanrıça", CAT_POPULAR_ANIME, SPECIES_NEKO_GIRL },
    { L"angel_waifu", L"Celestia Seraphim", L"Altın Kanatlı Başmelek", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"vampire_queen", L"Carmilla Tepes", L"Kızıl Ayın Vampir Kraliçesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"succubus_lilith", L"Lilith Astaroth", L"Geceyarısı Rüyası • Sukkubus", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"dark_elf_queen", L"Sylphiette Noir", L"Alacakaranlık Kara Elf Kraliçesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"midnight_bunny", L"Tsukiko Kuroba", L"Ayışığı Düellocusu • Gece Tavşanı", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"crimson_bunny", L"Akane Scarlet", L"Kızıl Kadife • Arena Şampiyonu", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"velvet_maid", L"Noelle Velvet", L"Sırdaş Malikâne Başhizmetçisi", CAT_POPULAR_ANIME, SPECIES_NEKO_GIRL },
    { L"fallen_seraph", L"Lucia Nephilim", L"Siyah Kanatlı Düşmüş Melek", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"ruby_succubus", L"Veronica Ruby", L"Yakut Alevi • İblis Düşesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"sakura_bunny", L"Koharu Momose", L"Kiraz Çiçeği • Bahar Tavşanı", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"fox_shrine", L"Yae Kamiko", L"Inari Tapınağı Başrahibesi", CAT_POPULAR_ANIME, SPECIES_NEKO_GIRL },
    { L"fairy_queen", L"Titania Oberon", L"Yıldız Tozu Peri Kraliçesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"oni_princess", L"Shuten Douji", L"Kızıl Fırtına • Oni Prensesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"cyber_bunny", L"Nyx Cyberia", L"Neo-Tokyo Yeraltı Dövüşçüsü", CAT_POPULAR_ANIME, SPECIES_CYBER },
    { L"rose_vampire", L"Rosalia Bloodrose", L"Dikenli Gül • Soylu Vampir", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"golden_goddess", L"Ishtar Aurum", L"Güneş Tahtı Altın Tanrıçası", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"neon_succubus", L"Evelynn Chroma", L"Siber Gece İblisi • Overdrive", CAT_POPULAR_ANIME, SPECIES_CYBER },
    { L"snow_bunny", L"Yukino Shirakawa", L"Buzul Prensesi • Kar Tavşanı", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"maid_neko", L"Alice Margatroid", L"Gümüş Bıçaklı Neko Hizmetçi", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"goth_neko", L"Victoria Dusk", L"Viktorya Dönemi Gotik Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"witch_neko", L"Selene Nocturne", L"Karanlık Ay Büyücüsü Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"cyber_neko", L"Seed-09", L"Biyonik Pençe • Siber Neko", CAT_NEKO_GIRLS, SPECIES_CYBER },
    { L"neko_vita", L"Vita Kohaku", L"Kehribar Gözlü Çevik Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"mio_neko", L"Mio Momoiro", L"Pembe Fırtına • Sokak Nekosu", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"kaguya_neko", L"Kaguya Tsukuyomi", L"Ay Tapınağı Kimonolu Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"sakura_neko", L"Haruka Zakura", L"Sakura Yaprağı • Neko Ustası", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"snow_neko", L"Fubuki Shironeko", L"Kuzey Rüzgarı • Beyaz Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"shadow_neko", L"Kuroha Kage", L"Gece Suikastçısı • Gölge Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"emerald_witch", L"Esmeralda Sylph", L"Zümrüt Orman Başbüyücüsü", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"crimson_witch", L"Ignisia Crimson", L"Kızıl Kor • Ateş Cadısı", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"starlight_witch", L"Astrea Stella", L"Kutup Yıldızı • Kozmik Cadı", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"mint_neko", L"Midori Suisen", L"Zümrüt Rüzgar • Çevik Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"lavender_neko", L"Sumire Fujiwara", L"Mor Alacakaranlık • Zarif Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"ruby_neko", L"Akari Hiiro", L"Kızıl Pençe • Ateş Nekosu", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"royal_maid", L"Charlotte Windsor", L"Kraliyet Muhafızı Başhizmetçi", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"candy_neko", L"Momoka Amamiya", L"Şeker Yıldızı • İdol Neko", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"miku_3d", L"Hatsune Miku", L"Turkuaz Ses Dalgası • Sanal İdol", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"frieren_3d", L"Frieren", L"Bin Yıllık Elf Başbüyücü", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"rem_3d", L"Rem", L"Mavi Zincirli Oni Hizmetçi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"ram_3d", L"Ram", L"Kızıl Rüzgar Ustası • Oni İkiz", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"megumin_3d", L"Megumin", L"Kızıl İblis • Patlama Büyücüsü", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"bocchi_3d", L"Hitori Gotoh", L"Bocchi • Pembe Gitar Efsanesi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"yor_forger", L"Yor Forger", L"Diken Prenses • Usta Suikastçı", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"marin_kitagawa", L"Marin Kitagawa", L"Parlayan Yıldız • Cosplay Kraliçesi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"makima_3d", L"Makima", L"Kontrol İblisi • Kızıl Mühür", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"power_3d", L"Power", L"Kan İblisi • Vahşi Çekiç", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"mai_sakurajima", L"Mai Sakurajima", L"Ayışığı Senpai • Zarif Yıldız", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"asuna_3d", L"Asuna Yuuki", L"Şimşek Hızı • KoB Başkan Yardımcısı", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"emilia_3d", L"Emilia", L"Buz Çiçeği • Gümüş Yarım Elf", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"nezuko_3d", L"Nezuko Kamado", L"Pembe Alev • Seçilmiş İblis", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"kaguya_3d", L"Kaguya Shinomiya", L"Shuchiin Konsey Başkan Yardımcısı", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"chika_fujiwara", L"Chika Fujiwara", L"Pembe Kaos • Konsey Sekreteri", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"violet_3d", L"Violet Evergarden", L"Zümrüt Broş • Kıdemli Asker", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"fern_3d", L"Fern", L"Hızlı Büyü Nişancısı • Birinci Sınıf", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"sailor_girl", L"Shino Mizuki", L"Kıyı Akademisi Kendo Kaptanı", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"academy_rin", L"Rin Tohsaka", L"Kızıl Mücevher • Akademi Ası", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"sakura_idol", L"Fumiriya Sakura", L"Tokyo Dome • Başrol İdolü", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"princess_b", L"Beatrix von Lux", L"Altın Taç • İmparatorluk Prensesi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"pop_vivi", L"Vivi Kurogane", L"Shibuya Sokak Dansı Şampiyonu", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"cyber_idol", L"Nova-X7", L"Hologram Sahne • Siber Diva", CAT_SCHOOL_CASUAL, SPECIES_CYBER },
    { L"cyber_orion", L"Orion Valkyria", L"Yörünge Taarruz Pilotu", CAT_SCHOOL_CASUAL, SPECIES_CYBER },
    { L"esdeath_3d", L"General Esdeath", L"İmparatorluk Buz Generali", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"mikasa_3d", L"Mikasa Ackerman", L"Keşif Birliği • Çelik Fırtına", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"hinata_3d", L"Hinata Hyuga", L"Byakugan • Nazik Yumruk Ustası", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"nami_3d", L"Nami", L"İklimAsası • Gökyüzü Rotacısı", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"robin_3d", L"Nico Robin", L"Bin Çiçek • Ohara Bilgesi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"shinobu_3d", L"Shinobu Kocho", L"Mor Salkım • Böcek Hashira", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"mitsuri_3d", L"Mitsuri Kanroji", L"Kiraz Alevi • Aşk Hashira", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"yuno_gasai", L"Yuno Gasai", L"İkinci Günlük • Pembe Fırtına", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"alice_sao", L"Alice Synthesis 30", L"Altın Osmanthus • Bütünlük Şövalyesi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"waifu_companion", L"Sora Kasugano", L"Gümüş Bulut • Düello Partneri", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"liya_3d", L"Liya Kisaragi", L"Gece Kelebeği • Keskin Tekme", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"shibu_girl", L"Shibu Sendagaya", L"Harajuku Yıldızı • Çevik Boksör", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"fem_vroid", L"Miyu Hoshino", L"Kayan Yıldız • Genç Şampiyon", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"oneko", L"Keday", L"Bembeyaz Masaüstü Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"chonky", L"Boncuk Tekir", L"Göbekli Mahalle Kabadayısı", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"silver_cat", L"Gümüş Pati", L"Asil Gümüş İran Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"cosmic_cat", L"Nebula", L"Yıldız Tozu Gece Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"black_cat", L"Gece", L"Kehribar Gözlü Kara Kedi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"golden_cat", L"Kehribar", L"Altın Tüylü Şans Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"ice_cat", L"Kırağı", L"Buz Mavisi Kutup Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"kitsune", L"Inari", L"Kızıl Kuyruklu Orman Tilkisi", CAT_PETS_ANIMALS, SPECIES_FOX },
    { L"snow_fox", L"Yuki", L"Bembeyaz Kutup Tilkisi", CAT_PETS_ANIMALS, SPECIES_FOX },
    { L"owl_sage", L"Athena", L"Kadim Orman Bilge Baykuşu", CAT_PETS_ANIMALS, SPECIES_OWL },
    { L"albedo_overlord", L"Albedo", L"Nazarick Baş Muhafızı • Kara Kanat", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"raiden_shogun", L"Raiden Shogun", L"Inazuma Yıldırım Hükümdarı", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"yorha_2b", L"YoRHa 2B", L"Siyah Gözbağlı Savaş Androidi", CAT_POPULAR_ANIME, SPECIES_CYBER },
    { L"ahri_nine", L"Ahri", L"Dokuz Kuyruklu Ruh Tilkisi", CAT_POPULAR_ANIME, SPECIES_NEKO_GIRL },
    { L"celestial_valkyrie", L"Seraphina Astra", L"Yıldız Kanatlı Gök Valkürü", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"shadow_dragoness", L"Drakina Nox", L"Obsidyen Alev Ejderha Prensesi", CAT_POPULAR_ANIME, SPECIES_ANIME_HUMAN },
    { L"starlight_neko", L"Lumina Neko", L"Galaksi Işığı • Yıldız Nekosu", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"butterfly_fairy", L"Kochou Yume", L"Kelebek Kanatlı Rüya Perisi", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"cyber_kitty", L"Kuro-X9", L"Neon Kulaklıklı Siber Kedi Kız", CAT_NEKO_GIRLS, SPECIES_CYBER },
    { L"frost_kitsune", L"Yukihime Kitsune", L"Buzul Tapınağı Dokuz Kuyruklu", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"sakura_shrine_neko", L"Hanako Inari", L"Kiraz Bahçesi Tilki Rahibesi", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"moonlight_witch", L"Aurelia Luna", L"Dolunay Yıldız Cadısı", CAT_NEKO_GIRLS, SPECIES_NEKO_GIRL },
    { L"pastel_hoodie", L"Momo Hoodie", L"Yumuşacık Pastel Kapüşonlu Arkadaş", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"hu_tao_3d", L"Hu Tao", L"Wangsheng Direktörü • Ateş Kelebeği", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"saber_alter", L"Saber Alter", L"Karanlık Excalibur • Zırhlı Şövalye", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"lucy_cyber", L"Lucy Kushinada", L"Night City Netrunner • Ay Hayali", CAT_SCHOOL_CASUAL, SPECIES_CYBER },
    { L"roxy_mage", L"Roxy Migurdia", L"Su İmparatoriçesi • Büyücü Akademisi", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"keqing_3d", L"Keqing", L"Liyue Yıldırım Kılıç Ustası", CAT_SCHOOL_CASUAL, SPECIES_ANIME_HUMAN },
    { L"sakura_cat", L"Mochi", L"Pembe Kiraz Çiçeği Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"cyber_cat", L"Byte-01", L"Neon Siber Masaüstü Kedisi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"emerald_cat", L"Zümrüt", L"Büyülü Orman Yeşili Kedi", CAT_PETS_ANIMALS, SPECIES_CAT },
    { L"sakura_fox", L"Hana", L"Pembe Bahar Tilkisi", CAT_PETS_ANIMALS, SPECIES_FOX },
    { L"shadow_fox", L"Kage", L"Geceyarısı Gölge Tilkisi", CAT_PETS_ANIMALS, SPECIES_FOX },
    { L"snow_owl", L"Hedwig", L"Bembeyaz Kutup Kar Baykuşu", CAT_PETS_ANIMALS, SPECIES_OWL },
};

const CharacterInfo* GetAllCharacters(size_t* outCount) {
    if (outCount) *outCount = sizeof(s_allCharacters) / sizeof(s_allCharacters[0]);
    return s_allCharacters;
}

const CharacterInfo* FindCharacterInfo(const std::wstring& id) {
    for (const auto& ci : s_allCharacters) {
        if (id == ci.id) return &ci;
    }
    return nullptr;
}

bool IsHumanoidCharacter(const std::wstring& id) {
    const CharacterInfo* ci = FindCharacterInfo(id);
    if (!ci) return false;
    return (ci->species == SPECIES_ANIME_HUMAN || ci->species == SPECIES_NEKO_GIRL || ci->species == SPECIES_CYBER);
}

bool IsPureCatCharacter(const std::wstring& id) {
    const CharacterInfo* ci = FindCharacterInfo(id);
    if (!ci) return true;
    return (ci->species == SPECIES_CAT);
}

std::wstring GetExeDir() {
    wchar_t exePath[MAX_PATH];
    GetModuleFileNameW(NULL, exePath, MAX_PATH);
    std::wstring dir(exePath);
    size_t pos = dir.find_last_of(L"\\/");
    if (pos != std::wstring::npos) dir = dir.substr(0, pos);
    return dir;
}

std::wstring JsonEscapeW(const std::wstring& s) {
    std::wstring out;
    out.reserve(s.size() + 16);
    for (wchar_t c : s) {
        switch (c) {
        case L'\\': out += L"\\\\"; break;
        case L'\"': out += L"\\\""; break;
        case L'\b': out += L"\\b";  break;
        case L'\f': out += L"\\f";  break;
        case L'\n': out += L"\\n";  break;
        case L'\r': out += L"\\r";  break;
        case L'\t': out += L"\\t";  break;
        default:
            if (static_cast<unsigned int>(c) < 0x20u) {
                wchar_t buf[8];
                swprintf(buf, 8, L"\\u%04x", static_cast<unsigned int>(c));
                out += buf;
            } else {
                out += c;
            }
            break;
        }
    }
    return out;
}

// Loads a PNG into an independent memory Bitmap without keeping a file lock or compressed stream alive!
Bitmap* LoadPngUnlocked(const std::wstring& path) {
    HANDLE hFile = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) return nullptr;
    DWORD sz = GetFileSize(hFile, NULL);
    if (sz == 0 || sz == INVALID_FILE_SIZE) { CloseHandle(hFile); return nullptr; }
    std::vector<BYTE> buf(sz);
    DWORD rd = 0;
    BOOL ok = ReadFile(hFile, buf.data(), sz, &rd, NULL);
    CloseHandle(hFile);
    if (!ok || rd != sz) return nullptr;

    IStream* pStream = SHCreateMemStream(buf.data(), sz);
    if (!pStream) return nullptr;
    Bitmap tmp(pStream);
    Bitmap* result = nullptr;
    if (tmp.GetLastStatus() == Ok && tmp.GetWidth() > 0 && tmp.GetHeight() > 0) {
        // Clone into pure 32bpp pre-multiplied ARGB RAM buffer so GDI+ blits at max speed & stream can be freed!
        result = tmp.Clone(0, 0, tmp.GetWidth(), tmp.GetHeight(), PixelFormat32bppPARGB);
    }
    pStream->Release();
    return result;
}

AtlasQuery GetAtlasAnimation(NekoState state, bool isDragging, bool isFalling, bool isFastRun) {
    if (isDragging || isFalling) {
        return { 7, 0, 6, false }; // Row 7, cols 0..5: mid-air kicking dangle
    }
    switch (state) {
    case STATE_IDLE:           return { 0, 0, 12, false }; // 12-frame mocap idle + blink
    case STATE_ALERT:          return { 5, 0, 6,  false }; // 6-frame wave / alert
    case STATE_SCRATCH_SELF:   return { 5, 6, 6,  false }; // 6-frame dance / cute pose
    case STATE_SCRATCH_WALL_N: return { 4, 0, 12, false };
    case STATE_SCRATCH_WALL_S: return { 5, 0, 6,  false };
    case STATE_SCRATCH_WALL_E: return { 5, 0, 6,  false };
    case STATE_SCRATCH_WALL_W: return { 5, 0, 6,  true  };
    case STATE_TIRED:          return { 6, 0, 6,  false }; // 6-frame sleepy yawn
    case STATE_SLEEPING:       return { 6, 6, 6,  false }; // 6-frame seated sleep
    case STATE_N:              return { 4, 0, 12, false }; // 12-frame mocap North walk
    case STATE_NE:             return { isFastRun ? 2 : 1, 0, 12, false }; // Walk (row 1) vs Fast Run (row 2)
    case STATE_E:              return { isFastRun ? 2 : 1, 0, 12, false };
    case STATE_SE:             return { isFastRun ? 2 : 1, 0, 12, false };
    case STATE_S:              return { 3, 0, 12, false }; // 12-frame mocap South walk
    case STATE_SW:             return { isFastRun ? 2 : 1, 0, 12, true  }; // Mirrored West Walk / Fast Run
    case STATE_W:              return { isFastRun ? 2 : 1, 0, 12, true  };
    case STATE_NW:             return { isFastRun ? 2 : 1, 0, 12, true  };
    case STATE_EXPECT_FOOD:    return { 5, 0, 6,  false };
    case STATE_EATING:         return { 7, 6, 6,  false }; // 6-frame munching treat
    case STATE_CODING:         return { 8, 0, 6,  false }; // 6-frame coding behind laptop
    case STATE_BOX:            return { 8, 6, 6,  false }; // 6-frame cardboard box peek
    case STATE_DANCING:        return { 5, 6, 6,  false }; // 6-frame dance groove
    default:                   return { 0, 0, 12, false };
    }
}

void FreeCharacterSprite() {
    if (g_pAtlasBmp) {
        delete g_pAtlasBmp;
        g_pAtlasBmp = nullptr;
    }
}

// Builds a 12x9 atlas on the fly if user imported a custom Shimeji folder (shime1..shime46.png)
static Bitmap* BuildShimejiAtlas(const std::wstring& folderPath) {
    const int cell = ATLAS_CELL;
    Bitmap* atlas = new Bitmap(cell * ATLAS_COLS, cell * ATLAS_ROWS, PixelFormat32bppPARGB);
    Graphics g(atlas);
    g.Clear(Color(0, 0, 0, 0));
    g.SetInterpolationMode(InterpolationModeHighQualityBicubic);

    std::unordered_map<int, Bitmap*> frameCache;
    auto getShime = [&](int shimeNum) -> Bitmap* {
        auto it = frameCache.find(shimeNum);
        if (it != frameCache.end()) return it->second;
        Bitmap* f = LoadPngUnlocked(folderPath + L"\\shime" + std::to_wstring(shimeNum) + L".png");
        if (!f && shimeNum != 1) {
            auto it1 = frameCache.find(1);
            if (it1 != frameCache.end()) {
                frameCache[shimeNum] = nullptr;
                return it1->second;
            }
            Bitmap* f1 = LoadPngUnlocked(folderPath + L"\\shime1.png");
            frameCache[1] = f1;
            frameCache[shimeNum] = nullptr;
            return f1;
        }
        frameCache[shimeNum] = f;
        return f;
    };

    auto pasteShime = [&](int shimeNum, int row, int col, bool flipX) {
        Bitmap* f = getShime(shimeNum);
        if (f) {
            if (flipX) {
                Bitmap* cloned = f->Clone(0, 0, f->GetWidth(), f->GetHeight(), PixelFormat32bppPARGB);
                if (cloned) {
                    cloned->RotateFlip(RotateNoneFlipX);
                    g.DrawImage(cloned, Rect(col * cell, row * cell, cell, cell), 0, 0, cloned->GetWidth(), cloned->GetHeight(), UnitPixel);
                    delete cloned;
                }
            } else {
                g.DrawImage(f, Rect(col * cell, row * cell, cell, cell), 0, 0, f->GetWidth(), f->GetHeight(), UnitPixel);
            }
        }
    };

    for (int c = 0; c < 12; ++c) pasteShime(1, 0, c, false);                       // Row 0: Idle
    int walkFrames[4] = { 1, 2, 1, 3 };
    for (int c = 0; c < 12; ++c) pasteShime(walkFrames[c % 4], 1, c, true);        // Row 1: Walk East (Shimeji faces left -> flip)
    for (int c = 0; c < 12; ++c) pasteShime(walkFrames[c % 4], 2, c, true);        // Row 2: Run East
    for (int c = 0; c < 12; ++c) pasteShime(walkFrames[c % 4], 3, c, false);       // Row 3: Walk South
    for (int c = 0; c < 12; ++c) pasteShime(walkFrames[c % 4], 4, c, false);       // Row 4: Walk North
    for (int c = 0; c < 6; ++c)  pasteShime(11 + (c % 2), 5, c, false);            // Row 5 (0..5): Wave/Jump
    for (int c = 6; c < 12; ++c) pasteShime(11 + (c % 2), 5, c, false);            // Row 5 (6..11): Dance
    for (int c = 0; c < 6; ++c)  pasteShime(18, 6, c, false);                      // Row 6 (0..5): Tired
    for (int c = 6; c < 12; ++c) pasteShime(20 + (c % 2), 6, c, false);            // Row 6 (6..11): Sleep
    for (int c = 0; c < 6; ++c)  pasteShime(5 + (c % 3), 7, c, false);             // Row 7 (0..5): Dangle
    for (int c = 6; c < 12; ++c) pasteShime(15 + (c % 2), 7, c, false);            // Row 7 (6..11): Eat
    for (int c = 0; c < 6; ++c)  pasteShime(11, 8, c, false);                      // Row 8 (0..5): Code
    for (int c = 6; c < 12; ++c) pasteShime(11, 8, c, false);                      // Row 8 (6..11): Box

    for (auto& kv : frameCache) {
        delete kv.second;
    }
    return atlas;
}

void LoadCharacterSprite(const std::wstring& characterName) {
    FreeCharacterSprite();
    std::wstring baseDir = GetExeDir();

    if (characterName.rfind(L"shimeji:", 0) == 0) {
        std::wstring pack = characterName.substr(8);
        g_pAtlasBmp = BuildShimejiAtlas(baseDir + L"\\assets\\custom\\" + pack);
        g_atlasCellW = ATLAS_CELL;
        g_atlasCellH = ATLAS_CELL;
        return;
    }

    std::wstring atlasPath = baseDir + L"\\assets\\atlases\\" + characterName + L"\\atlas.png";
    g_pAtlasBmp = LoadPngUnlocked(atlasPath);
    if (!g_pAtlasBmp) {
        g_pAtlasBmp = LoadPngUnlocked(baseDir + L"\\assets\\atlases\\maid_neko\\atlas.png");
    }
    if (g_pAtlasBmp) {
        g_atlasCellW = g_pAtlasBmp->GetWidth() / ATLAS_COLS;
        g_atlasCellH = g_pAtlasBmp->GetHeight() / ATLAS_ROWS;
    }
}
