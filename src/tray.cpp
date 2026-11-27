// tray.cpp – System tray icon and context menu management
#include "tray.h"
#include "app.h"
#include "resources.h"
#include "features.h"
#include <shellapi.h>

void TrayCreate(HWND hWnd, HINSTANCE hInst) {
    NOTIFYICONDATAW nid = {};
    nid.cbSize          = sizeof(NOTIFYICONDATAW);
    nid.hWnd            = hWnd;
    nid.uID             = 1;
    nid.uFlags          = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    nid.uCallbackMessage = WM_TRAY_ICON;
    nid.hIcon           = LoadIconW(hInst, MAKEINTRESOURCE(IDI_APP_ICON));
    wcscpy_s(nid.szTip, L"Keday");
    Shell_NotifyIconW(NIM_ADD, &nid);
}

void TrayDestroy(HWND hWnd) {
    NOTIFYICONDATAW nid = {};
    nid.cbSize = sizeof(NOTIFYICONDATAW);
    nid.hWnd   = hWnd;
    nid.uID    = 1;
    Shell_NotifyIconW(NIM_DELETE, &nid);
}

// Build 24-item Priced Gourmet Food Market Submenu
static HMENU BuildFoodMenu() {
    static const wchar_t* kFoodLabels[IDM_FOOD_COUNT] = {
        L"\U0001F35C  Tonkotsu Ramen",
        L"\U0001F363  Somon Nigiri & Maki",
        L"\U0001F359  \u00dc\u00e7gen Onigiri",
        L"\U0001F361  \u00dc\u00e7 Renkli Hanami Dango",
        L"\U0001F95E  \u00c7ikolatal\u0131 Taiyaki",
        L"\U0001F419  Osaka Takoyaki",
        L"\U0001F371  \u00d6zel Okul Bentosu",
        L"\U0001F35B  \u00c7\u0131t\u0131r Katsu K\u00f6ri",
        L"\U0001F370  \u00c7ilekli Shortcake",
        L"\U0001F369  Pembe Soslu Donut",
        L"\U0001F366  \u00dc\u00e7 Top Dondurma",
        L"\U0001F368  \u00c7ilekli Kupa Parfe",
        L"\U0001F9C1  Frans\u0131z Makaron Seti",
        L"\U0001F36B  Alt\u0131n Yald\u0131zl\u0131 \u00c7ikolata",
        L"\U0001F36E  Karamelli Purin Puding",
        L"\U0001F355  Uzayan Peynirli Pizza",
        L"\U0001F354  \u00c7ift Katl\u0131 Cheeseburger",
        L"\U0001F959  Soslu Hatay D\u00fcr\u00fcm D\u00f6ner",
        L"\U0001FAD3  \u00c7\u0131t\u0131r Limonlu Lahmacun",
        L"\U0001F36F  Antep F\u0131st\u0131kl\u0131 Baklava",
        L"\U0001F9CB  Tapiokal\u0131 Bubble Tea",
        L"\U0001F95B  Pembe \u00c7ilekli S\u00fct",
        L"\U0001F375  K\u00f6p\u00fckl\u00fc Matcha Latte",
        L"\U0001F349  Buz Gibi Karpuz Dilimi"
    };
    HMENU hFood = CreatePopupMenu();
    AppendMenuW(hFood, MF_STRING, IDM_FEED, L"\U0001F3B2  Rastgele Yemek Sat\u0131n Al!");
    AppendMenuW(hFood, MF_SEPARATOR, 0, NULL);
    for (int i = 0; i < IDM_FOOD_COUNT; ++i) {
        std::wstring lbl = std::wstring(kFoodLabels[i]) + L"  (" + std::to_wstring(GetFoodPrice(i)) + L" \U0001FA99)";
        AppendMenuW(hFood, MF_STRING, IDM_FOOD_BASE + i, lbl.c_str());
    }
    return hFood;
}

static HMENU BuildAffectionMenu() {
    static const wchar_t* kAffLabels[IDM_AFFECTION_COUNT] = {
        L"\U0001FAF3  Ba\u015f Ok\u015fama & May\u0131\u015fma (+5 \U0001FA99)",
        L"\U0001F48B  Ekrana U\u00e7an \u00d6p\u00fcc\u00fck (Chu~)",
        L"\U0001FAF6  \u00c7ift El Kalp & G\u00f6z K\u0131rpma",
        L"\U0001F449  Utanga\u00e7 K\u0131zarma & Parmak Oynatma",
        L"\U0001F917  Kollar\u0131n\u0131 A\u00e7\u0131p Sar\u0131lma \u0130ste\u011fi",
        L"\u2728  Sevin\u00e7ten D\u00f6nerek Z\u0131plama",
        L"\U0001F970  Yanaklar\u0131n\u0131 Tutup Erime",
        L"\U0001F43E  Kedi Patisi (Nyaa~) \u015eirinli\u011fi",
        L"\U0001F457  Zarif Prenses Reverans\u0131",
        L"\U0001F389  Enerjik Tezah\u00fcrat (Ganbatte!)",
        L"\U0001F496  Ba\u015f \u00dcst\u00fc Kocaman Kalp Pozu",
        L"\U0001F92D  Tatl\u0131 K\u0131k\u0131rdama (Ufufu~)"
    };
    HMENU hAff = CreatePopupMenu();
    for (int i = 0; i < IDM_AFFECTION_COUNT; ++i) {
        AppendMenuW(hAff, MF_STRING, IDM_AFFECTION_BASE + i, kAffLabels[i]);
    }
    return hAff;
}

static HMENU BuildBedSleepMenu() {
    static const wchar_t* kSlpLabels[IDM_SLEEP_COUNT] = {
        L"\U0001F319  Yast\u0131\u011fa Sar\u0131l\u0131p Yan K\u0131vr\u0131lma",
        L"\U0001F634  S\u0131rt\u00fcst\u00fc Prenses Uykusu",
        L"\U0001F9F8  Pelu\u015f Yast\u0131\u011fa (Dakimakura) Sar\u0131lma",
        L"\U0001F504  Sa\u011fa-Sola D\u00f6nerek Uyuma",
        L"\U0001F6CC  Yorgan\u0131n Alt\u0131ndan G\u00f6zetleme",
        L"\U0001F370  Y\u00fcz\u00fcst\u00fc Uzan\u0131p Ayak Sallama",
        L"\U0001F971  Yatak Kenar\u0131nda Uyuklay\u0131p \u0130rkilme",
        L"\U0001F305  Yatakta Esneyip Gerinerek Uyanma"
    };
    HMENU hSlp = CreatePopupMenu();
    for (int i = 0; i < IDM_SLEEP_COUNT; ++i) {
        AppendMenuW(hSlp, MF_STRING, IDM_SLEEP_BASE + i, kSlpLabels[i]);
    }
    return hSlp;
}

// Build and show the full tray icon right-click menu
void TrayShowMenu(HWND hWnd) {
    POINT pt;
    GetCursorPos(&pt);

    HMENU hMenu = CreatePopupMenu();
    std::wstring happStr = L"\U0001FA99 Alt\u0131n: " + std::to_wstring(g_settings.coins) +
                           L"  |  Mutluluk: " + std::to_wstring(g_happinessLevel) + L"%";
    AppendMenuW(hMenu, MF_STRING | MF_GRAYED, 0, happStr.c_str());
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);

    AppendMenuW(hMenu, MF_STRING, IDM_PET,  L"\U0001F495  Sev (+5 \U0001FA99)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildAffectionMenu(), L"\U0001FAF6  Sevgi G\u00f6ster (12 \u00c7e\u015fit)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildFoodMenu(), L"\U0001F6D2  Market & Yemek Al (24 \u00c7e\u015fit)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildBedSleepMenu(), L"\U0001F6CF\uFE0F  Yatakta Uyut (8 Poz)");
    AppendMenuW(hMenu, MF_STRING, IDM_FIGHT, L"\u2694\uFE0F  3D D\u00f6v\u00fc\u015f Ba\u015flat");
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);

    // Color theme sub-menu
    HMENU hTheme = CreatePopupMenu();
    AppendMenuW(hTheme, MF_STRING, IDM_THEME_NORMAL,   L"Normal");
    AppendMenuW(hTheme, MF_STRING, IDM_THEME_SEPIA,    L"Sepia (Retro)");
    AppendMenuW(hTheme, MF_STRING, IDM_THEME_NEON,     L"Neon");
    AppendMenuW(hTheme, MF_STRING, IDM_THEME_HOLOGRAM, L"Hologram");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)hTheme, L"\U0001F3A8  Renk Temas\u0131");

    // Toys sub-menu
    HMENU hToys = CreatePopupMenu();
    AppendMenuW(hToys, MF_STRING, IDM_TOY_YARN,  L"\U0001F9F6  \u0130p Yuma\u011f\u0131");
    AppendMenuW(hToys, MF_STRING, IDM_TOY_LASER, L"\U0001F534  Lazer Dot");
    AppendMenuW(hToys, MF_STRING, IDM_TOY_MOUSE, L"\U0001F401  Oyuncak Fare");
    AppendMenuW(hToys, MF_STRING, IDM_TOY_WATER, L"\U0001F4A7  Su Kab\u0131");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)hToys, L"\U0001F9F8  Oyuncak B\u0131rak");

    AppendMenuW(hMenu, MF_STRING, IDM_RENAME, L"\U0001F4DD  \u0130sim De\u011fi\u015ftir");
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);
    AppendMenuW(hMenu, MF_STRING, IDM_SETTINGS, L"\u2699\uFE0F  Ayarlar");
    AppendMenuW(hMenu, MF_STRING, IDM_TOGGLE_VISIBLE,
                g_bVisible ? L"\U0001F648  Kediyi Gizle" : L"\U0001F63A  Kediyi G\u00f6ster");
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);
    AppendMenuW(hMenu, MF_STRING, IDM_EXIT, L"\u274C  \u00c7\u0131k\u0131\u015f");

    SetForegroundWindow(hWnd);
    TrackPopupMenu(hMenu, TPM_BOTTOMALIGN | TPM_LEFTALIGN, pt.x, pt.y, 0, hWnd, NULL);
    DestroyMenu(hMenu);
}

// Compact menu when right-clicking the cat directly
void TrayShowCatMenu(HWND hWnd) {
    POINT pt;
    GetCursorPos(&pt);

    HMENU hMenu = CreatePopupMenu();
    std::wstring happStr = L"\U0001FA99 Alt\u0131n: " + std::to_wstring(g_settings.coins) +
                           L"  |  Mutluluk: " + std::to_wstring(g_happinessLevel) + L"%";
    AppendMenuW(hMenu, MF_STRING | MF_GRAYED, 0, happStr.c_str());
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);
    AppendMenuW(hMenu, MF_STRING, IDM_PET,      L"\U0001F495  Sev (+5 \U0001FA99)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildAffectionMenu(), L"\U0001FAF6  Sevgi G\u00f6ster (12 \u00c7e\u015fit)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildFoodMenu(), L"\U0001F6D2  Market & Yemek Al (24 \u00c7e\u015fit)");
    AppendMenuW(hMenu, MF_POPUP, (UINT_PTR)BuildBedSleepMenu(), L"\U0001F6CF\uFE0F  Yatakta Uyut (8 Poz)");
    AppendMenuW(hMenu, MF_STRING, IDM_FIGHT,    L"\u2694\uFE0F  3D D\u00f6v\u00fc\u015f Ba\u015flat");
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);
    AppendMenuW(hMenu, MF_STRING, IDM_SETTINGS, L"\u2699\uFE0F  St\u00fcdyo, Market & G\u00f6revler");
    AppendMenuW(hMenu, MF_STRING, IDM_EXIT,     L"\u274C  \u00c7\u0131k\u0131\u015f");

    SetForegroundWindow(hWnd);
    TrackPopupMenu(hMenu, TPM_BOTTOMALIGN | TPM_LEFTALIGN, pt.x, pt.y, 0, hWnd, NULL);
    DestroyMenu(hMenu);
}
