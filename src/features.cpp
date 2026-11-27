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
#include <fstream>
#include <sstream>
#include <algorithm>
#include <ctime>
#include <cmath>
#include <thread>
#include <random>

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
static std::vector<std::wstring> s_lowBatteryQuotes;
static std::vector<std::wstring> s_highRamQuotes;
static std::wstring              s_bubbleText     = L"";
static int                       s_bubbleLife     = 0;
static int                       s_keyPressCount  = 0;  // single source of truth
static ULONGLONG                 s_lastWpmCheck   = 0;
static ULONGLONG                 s_lastEventCheck = 0;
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

// ── JSON loader ───────────────────────────────────────────────
static void LoadQuotesJSON() {
    s_quotes.clear();
    s_lowBatteryQuotes.clear();
    s_highRamQuotes.clear();

    wchar_t exePath[MAX_PATH];
    GetModuleFileNameW(NULL, exePath, MAX_PATH);
    std::wstring dir(exePath);
    size_t pos = dir.find_last_of(L"\\/");
    if (pos != std::wstring::npos) dir = dir.substr(0, pos);
    std::wstring jsonPath = dir + L"\\assets\\quotes.json";

    // Read entire file
    std::ifstream file(jsonPath.c_str(), std::ios::binary);
    if (!file.is_open()) goto use_fallback;
    {
        std::string content((std::istreambuf_iterator<char>(file)),
                             std::istreambuf_iterator<char>());
        file.close();

        // Robust JSON string extractor with escaped quote support
        int currentCategory = -1; // -1=none, 0=quotes, 1=low_battery, 2=high_ram
        bool inArray = false;
        size_t i = 0;
        while (i < content.size()) {
            if (content[i] == ' ' || content[i] == '\t' ||
                content[i] == '\n' || content[i] == '\r') { i++; continue; }

            if (content[i] == '"') {
                i++;
                std::string str;
                while (i < content.size() && content[i] != '"') {
                    if (content[i] == '\\' && i + 1 < content.size()) {
                        char next = content[i + 1];
                        if (next == '"') str += '"';
                        else if (next == '\\') str += '\\';
                        else if (next == 'n') str += '\n';
                        else if (next == 't') str += '\t';
                        else { str += content[i]; str += next; }
                        i += 2;
                        continue;
                    }
                    str += content[i];
                    i++;
                }
                if (i < content.size()) i++;

                // Check if this is a key (followed by ':')
                size_t j = i;
                while (j < content.size() && (content[j] == ' ' || content[j] == '\t' ||
                       content[j] == '\n' || content[j] == '\r')) j++;

                if (j < content.size() && content[j] == ':') {
                    if (str == "quotes") currentCategory = 0;
                    else if (str == "low_battery_quotes") currentCategory = 1;
                    else if (str == "high_ram_quotes") currentCategory = 2;
                    else currentCategory = -1;
                    i = j + 1;
                } else if (inArray && currentCategory >= 0 && str.length() > 0) {
                    int n = MultiByteToWideChar(CP_UTF8, 0, str.c_str(), (int)str.size(), NULL, 0);
                    if (n > 0) {
                        std::wstring w(n, 0);
                        MultiByteToWideChar(CP_UTF8, 0, str.c_str(), (int)str.size(), &w[0], n);
                        if (currentCategory == 0) s_quotes.push_back(w);
                        else if (currentCategory == 1) s_lowBatteryQuotes.push_back(w);
                        else if (currentCategory == 2) s_highRamQuotes.push_back(w);
                    }
                }
                continue;
            }

            if (content[i] == '[') { inArray = true; i++; continue; }
            if (content[i] == ']') { inArray = false; i++; continue; }
            i++;
        }
    }

use_fallback:
    if (s_quotes.empty())
        for (const auto* q : s_fallback) s_quotes.push_back(q);
    if (s_lowBatteryQuotes.empty())
        s_lowBatteryQuotes.push_back(L"Batarya \u00e7ok azald\u0131! \U0001F50C");
    if (s_highRamQuotes.empty())
        s_highRamQuotes.push_back(L"RAM dolmak \u00fczere! \U0001F4C8");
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
    GetMonitorInfoW(hMon, &mi);
    RECT& rc = mi.rcWork;
    const int sz = 24;
    x = std::max((int)rc.left, std::min(x, (int)rc.right  - sz));
    y = std::max((int)rc.top,  std::min(y, (int)rc.bottom - sz));

    Toy toy = { type, x, y, sz, true, false };
    g_toys.push_back(toy);

    if (type == TOY_BALL_OF_YARN) ProgressQuest(L"play_yarn");

    int toyCount = (int)std::count_if(g_toys.begin(), g_toys.end(),
                                      [](const Toy& t){ return t.active; });
    if (toyCount >= 5) {
        UnlockAchievement(L"toy_master");
    }
    static int s_toyTotal = 0;
    s_toyTotal++;
    ProgressQuest(L"toy_5", 1);
}

void UnlockAchievement(const std::wstring& achId) {
    for (auto& a : g_achievements) {
        if (a.id == achId && !a.unlocked) {
            a.unlocked = true;
            g_settings.coins += a.rewardCoins;
            SaveSettings(g_settings);
            SaveQuestPersistence();
            s_bubbleText = L"\U0001F3C6 Ba\u015far\u0131m: " + a.title + L" (+" + std::to_wstring(a.rewardCoins) + L" \U0001FA99)";
            s_bubbleLife = 45;
            StagePostBurst(L"\U0001FA99", 6);
            NotifySettingsWindowRefresh();
        }
    }
}

// ── Quest progression ─────────────────────────────────────────
void ProgressQuest(const std::wstring& id, int amount) {
    if (amount <= 0) return;
    CheckDailyQuestReset();
    bool changed = false;
    for (auto& q : g_quests) {
        if (q.id == id && !q.completed) {
            q.progress += amount;
            changed = true;
            if (q.progress >= q.target) {
                q.progress  = q.target;
                q.completed = true;
                g_settings.coins += q.rewardCoins;
                SaveSettings(g_settings);
                s_bubbleText = L"\U0001F389 G\u00f6rev: " + q.title + L" (+" + std::to_wstring(q.rewardCoins) + L" \U0001FA99)";
                s_bubbleLife = 50;
                StagePostBurst(L"\U0001FA99", 6);
                PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
                if (g_settings.coins >= 1000) UnlockAchievement(L"rich_waifu");
            }
        }
    }
    if (changed) {
        if ((id != L"keys_500" && id != L"keys_2000") || (s_keyPressCount % 25 == 0)) {
            SaveQuestPersistence();
            NotifySettingsWindowRefresh();
        }
    }
}

// ── Mouse click handler ───────────────────────────────────────
void OnMouseClick(int /*clickX*/, int /*clickY*/) {
    bool isHuman = IsHumanoidCharacter(g_settings.character);

    // Gift pickup
    if (!s_currentGift.empty()) {
        MessageBoxW(NULL,
            (L"Keday sana bir hediye verdi:\n\n" + s_currentGift).c_str(),
            L"Keday'den Hediye! \U0001F381", MB_OK | MB_ICONINFORMATION);
        s_currentGift = L"";
        s_bubbleText  = isHuman ? L"Hediyeni be\u011fendin mi? \u00c7ok sevindim! \u2665"
                                : L"Hediyeni be\u011fendin mi? Miyav! \u2665";
        s_bubbleLife  = 15;
        PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
        return;
    }

    // Random quote tailored to character species (no cat meows for anime girls!)
    if (g_settings.character == L"rias_gremory") {
        static const wchar_t* s_riasQuotes[] = {
            L"Benim hizmetkar\u0131m olarak bug\u00fcn harika \u00e7al\u0131\u015f\u0131yorsun! \u2764\uFE0F",
            L"Gremory Hanesi'nin K\u0131z\u0131l Prensesi yan\u0131nda. \U0001F525",
            L"Biraz ara verip benimle ilgilenmek ister misin? \U0001F609",
            L"G\u00fcc\u00fcn\u00fc sonuna kadar kullan, seni izliyorum! \u2728"
        };
        s_bubbleText = s_riasQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"succubus_akeno") {
        static const wchar_t* s_akenoQuotes[] = {
            L"Ara ara~ \u00c7ok mu yoruldun? \U0001F49C",
            L"Seninle biraz e\u011flenelim mi? \u26A1",
            L"Bug\u00fcn fazlas\u0131yla \u00e7ekici \u00e7al\u0131\u015f\u0131yorsun! \U0001F608",
            L"Tatlı bir \u00e7ay molas\u0131na ne dersin? \u2615"
        };
        s_bubbleText = s_akenoQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"bunny_girl") {
        static const wchar_t* s_bunnyQuotes[] = {
            L"Tav\u015fan k\u0131z\u0131 g\u00f6rebilen tek ki\u015fi sensin! \U0001F430",
            L"Bak\u0131\u015flar\u0131n\u0131 benden ka\u00e7\u0131rma~ \U0001F496",
            L"S\u0131k\u0131 \u00e7al\u0131\u015f\u0131rsan \u00f6d\u00fcl\u00fcn haz\u0131r! \u2728",
            L"Kulaklar\u0131m yak\u0131\u015fm\u0131\u015f m\u0131? \U0001F380"
        };
        s_bubbleText = s_bunnyQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"frieren_3d") {
        static const wchar_t* s_frierenQuotes[] = {
            L"S\u0131radan b\u00fcy\u00fcleri ke\u015ffetmek \u00e7ok e\u011flenceli. \u2728",
            L"Himmel olsayd\u0131 b\u00f6yle yapard\u0131... \U0001F338",
            L"Yolculuk hen\u00fcz bitmedi, ad\u0131m ad\u0131m ilerleyelim. \U0001F343",
            L"B\u00fcy\u00fc kitaplar\u0131n\u0131 okumay\u0131 \u00e7ok seviyorum! \U0001F4D6"
        };
        s_bubbleText = s_frierenQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"miku_3d") {
        static const wchar_t* s_mikuQuotes[] = {
            L"Miku Miku ni shite ageru~! \U0001F3B5",
            L"Yeni bir \u015fark\u0131 besteleyelim mi? \U0001F3A4",
            L"Konser zaman\u0131! Ritmine bay\u0131ld\u0131m! \u2728",
            L"Sahne \u0131\u015f\u0131klar\u0131 senin i\u00e7in yan\u0131yor! \U0001F499"
        };
        s_bubbleText = s_mikuQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"megumin") {
        static const wchar_t* s_meguminQuotes[] = {
            L"Varl\u0131klar\u0131n en y\u00fcce b\u00fcy\u00fcs\u00fc: EXPLOSION! \U0001F4A5",
            L"K\u0131z\u0131l \u0130blislerin ba\u015f b\u00fcy\u00fcc\u00fcs\u00fc Megumin emrinde! \U0001F525",
            L"B\u00fcy\u00fc g\u00fcc\u00fcm t\u00fckendi... Beni ta\u015f\u0131r m\u0131s\u0131n? \U0001F634",
            L"G\u00fcnde en az bir patlama b\u00fcy\u00fcs\u00fc atmal\u0131y\u0131m! \U0001F4A3"
        };
        s_bubbleText = s_meguminQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"rem_maid") {
        static const wchar_t* s_remQuotes[] = {
            L"Rem her zaman senin yan\u0131nda olacak. \U0001F499",
            L"Senin i\u00e7in s\u0131cac\u0131k bir \u00e7ay haz\u0131rlad\u0131m! \u2615",
            L"Bug\u00fcn de \u00e7ok \u00e7al\u0131\u015ft\u0131n, dinlenmeyi hak ettin. \U0001F338",
            L"G\u00fcl\u00fcmsemen Rem'i \u00e7ok mutlu ediyor! \u2728"
        };
        s_bubbleText = s_remQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"bocchi_rock") {
        static const wchar_t* s_bocchiQuotes[] = {
            L"\u0130-insanlarla konu\u015fmak \u00e7ok korkutucu... \U0001F4A7",
            L"Gitar \u00e7alarken kendimi daha g\u00fcvenli hissediyorum! \U0001F3B8",
            L"\u00c7ilekli s\u00fct en b\u00fcy\u00fck s\u0131\u011f\u0131na\u011f\u0131m... \U0001F353",
            L"Pani\u011fe kap\u0131lmadan sakin kalmal\u0131y\u0131m... \U0001F97A"
        };
        s_bubbleText = s_bocchiQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (g_settings.character == L"pastel_hoodie") {
        static const wchar_t* s_hoodieQuotes[] = {
            L"Ay\u0131c\u0131k kap\u00fc\u015fonum \u00e7ok s\u0131cak ve yumu\u015fak! \U0001F9F8",
            L"Birlikte anime izleyelim mi? \U0001F370",
            L"\u00c7ok tatl\u0131 bir g\u00fcn olsun! \U0001F338",
            L"Kocaman sar\u0131las\u0131m var! \U0001F496"
        };
        s_bubbleText = s_hoodieQuotes[std::uniform_int_distribution<int>(0, 3)(GetFeatureRNG())];
    } else if (isHuman) {
        int idx = std::uniform_int_distribution<int>(0, (int)(sizeof(s_animeQuotesFallback)/sizeof(s_animeQuotesFallback[0])) - 1)(GetFeatureRNG());
        s_bubbleText = s_animeQuotesFallback[idx];
    } else if (!s_quotes.empty()) {
        s_bubbleText = s_quotes[std::uniform_int_distribution<int>(0, s_quotes.size() - 1)(GetFeatureRNG())];
    } else {
        int idx = std::uniform_int_distribution<int>(0, (int)(sizeof(s_fallback)/sizeof(s_fallback[0])) - 1)(GetFeatureRNG());
        s_bubbleText = s_fallback[idx];
    }
    s_bubbleLife = 14;
    PlayCharacterSoundAsync(g_settings.character, g_settings.volume);

    ProgressQuest(L"pat_5");
    ProgressQuest(L"pat_20");
    UnlockAchievement(L"first_pat");
}

// ── Clipboard watcher (called throttled from neko.cpp) ────────
void ProcessClipboard() {
    if (!OpenClipboard(NULL)) return;
    HANDLE hData = GetClipboardData(CF_UNICODETEXT);
    if (hData) {
        wchar_t* p = static_cast<wchar_t*>(GlobalLock(hData));
        if (p) {
            std::wstring text(p);
            // Only react to new, short clipboard content
            if (text != g_lastClipboardText && text.length() > 0 && text.length() < 120) {
                g_lastClipboardText = text;
                s_bubbleText = L"Clipboard'da bir \u015feyler yakalad\u0131m! \U0001F440";
                s_bubbleLife = 12;
            }
            GlobalUnlock(hData);
        }
    }
    CloseClipboard();
}

// ── Random events ─────────────────────────────────────────────
void TriggerRandomEvent() {
    int roll = std::uniform_int_distribution<int>(0, 6)(GetFeatureRNG());
    if (roll == 0) {
        s_hiccupsActive = true;
        s_hiccupTicks   = 20;
        s_bubbleText    = L"H\u0131\u00e7k\u0131r\u0131k tuttu! *h\u0131p* \U0001F97A";
        s_bubbleLife    = 30;
    } else if (roll == 1) {
        s_sleepwalking  = true;
        s_bubbleText    = L"Zzz... (Uyurgezer mod) \U0001F634";
        s_bubbleLife    = 40;
    } else if (roll == 2) {
        s_currentGift   = L"G\u00fczel bir \u00e7i\u00e7ek! \U0001F338";
        s_bubbleText    = L"Sana hediyem var! T\u0131kla! \U0001F381";
        s_bubbleLife    = 999999;
    } else if (roll == 3) {
        s_isHideSeek    = true;
        s_hideSeekTicks = 40;
        s_bubbleText    = L"Saklamba\u00e7 oynay\u0131z! \U0001F648";
        s_bubbleLife    = 35;
    } else if (roll == 4) {
        s_bubbleText    = L"Ku\u015f g\u00f6rd\u00fcm! \U0001F426 Kovalay\u0131m!";
        s_bubbleLife    = 25;
    } else if (roll == 5) {
        s_bubbleText    = L"Kelebek! \U0001F98B G\u00f6zlerim fal ta\u015f\u0131 gibi a\u00e7\u0131ld\u0131!";
        s_bubbleLife    = 25;
    } else {
        s_bubbleText    = L"Miyav miyav miyav! \U0001F63A";
        s_bubbleLife    = 20;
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

    if (g_happinessLevel >= 95) ProgressQuest(L"mood_happy");
    if (g_settings.coins >= 1000) UnlockAchievement(L"rich_waifu");

    // System checks + lively periodic speech bubbles (every 10s)
    if (now - s_lastEventCheck > 10000) {
        s_lastEventCheck = now;

        // Battery
        SYSTEM_POWER_STATUS pwr;
        if (GetSystemPowerStatus(&pwr)) {
            if (pwr.BatteryLifePercent < 20 && pwr.BatteryLifePercent != 255 &&
                !(pwr.ACLineStatus & 1) && s_bubbleLife == 0) {
                s_bubbleText = s_lowBatteryQuotes[std::uniform_int_distribution<int>(0, s_lowBatteryQuotes.size() - 1)(GetFeatureRNG())];
                s_bubbleLife = 14;
            }
        }

        // RAM
        MEMORYSTATUSEX mem; mem.dwLength = sizeof(mem);
        if (GlobalMemoryStatusEx(&mem) && mem.dwMemoryLoad > 85 && s_bubbleLife == 0) {
            s_bubbleText = s_highRamQuotes[std::uniform_int_distribution<int>(0, s_highRamQuotes.size() - 1)(GetFeatureRNG())];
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
    return L"Keday \u2013 G\u00f6revler: " +
           std::to_wstring(done) + L"/" +
           std::to_wstring(g_quests.size()) + L" Tamamland\u0131";
}

const std::wstring& GetCurrentBubbleText() {
    return s_bubbleText;
}
