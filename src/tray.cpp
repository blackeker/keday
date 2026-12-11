// tray.cpp – Fluent GDI+ Owner-Drawn Dark/Light Context Menu with Vector Icons
#include "tray.h"
#include "app.h"
#include "resources.h"
#include "features.h"
#include <shellapi.h>
#include <algorithm>
#include <vector>
#include <memory>
#include <cmath>

using namespace Gdiplus;

namespace {

enum MenuItemKind {
    MI_HEADER_CARD = 0,
    MI_SEPARATOR,
    MI_ACTION
};

enum MenuIconId {
    ICO_NONE = 0,
    ICO_HEART,
    ICO_SPARKLE,
    ICO_SHOP,
    ICO_QUESTS,
    ICO_TIMER,
    ICO_PALETTE,
    ICO_FOOD,
    ICO_BED,
    ICO_SUN,
    ICO_SWORD,
    ICO_TOY,
    ICO_WEATHER,
    ICO_THEME,
    ICO_GLOBE,
    ICO_CODE,
    ICO_GEAR,
    ICO_EYE,
    ICO_EXIT,
    ICO_RENAME,
    ICO_DOT,
    ICO_CAMERA,
    ICO_CENTER
};

struct OwnerMenuItem {
    MenuItemKind kind = MI_ACTION;
    MenuIconId   icon = ICO_NONE;
    std::wstring label;
    std::wstring badge;
    bool         isSubmenu = false;
    bool         isActive = false;
    bool         isDestructive = false;
    bool         isHighlight = false;
};

// Lifetime storage for currently open TrackPopupMenu session
std::vector<std::unique_ptr<OwnerMenuItem>> s_activeItems;
HBRUSH s_menuBgBrush = NULL;

void ClearActiveMenuSession() {
    s_activeItems.clear();
    if (s_menuBgBrush) {
        DeleteObject(s_menuBgBrush);
        s_menuBgBrush = NULL;
    }
}

void ApplyFluentMenuBackground(HMENU hMenu) {
    if (!s_menuBgBrush) {
        COLORREF bg = g_settings.isDarkMode ? RGB(20, 24, 41) : RGB(255, 255, 255);
        s_menuBgBrush = CreateSolidBrush(bg);
    }
    MENUINFO mi = {};
    mi.cbSize = sizeof(mi);
    mi.fMask = MIM_BACKGROUND | MIM_APPLYTOSUBMENUS;
    mi.hbrBack = s_menuBgBrush;
    SetMenuInfo(hMenu, &mi);
}

OwnerMenuItem* AllocItem(OwnerMenuItem item) {
    s_activeItems.push_back(std::make_unique<OwnerMenuItem>(std::move(item)));
    return s_activeItems.back().get();
}

void AddHeaderCard(HMENU hMenu) {
    OwnerMenuItem it;
    it.kind = MI_HEADER_CARD;
    auto* ptr = AllocItem(std::move(it));
    AppendMenuW(hMenu, MF_OWNERDRAW | MF_DISABLED, 0, reinterpret_cast<LPCWSTR>(ptr));
}

void AddSep(HMENU hMenu) {
    OwnerMenuItem it;
    it.kind = MI_SEPARATOR;
    auto* ptr = AllocItem(std::move(it));
    AppendMenuW(hMenu, MF_OWNERDRAW | MF_DISABLED, 0, reinterpret_cast<LPCWSTR>(ptr));
}

void AddAction(HMENU hMenu, UINT cmdId, MenuIconId icon, const std::wstring& label,
               const std::wstring& badge = L"", bool isActive = false,
               bool isDestructive = false, bool isHighlight = false) {
    OwnerMenuItem it;
    it.kind = MI_ACTION;
    it.icon = icon;
    it.label = label;
    it.badge = badge;
    it.isActive = isActive;
    it.isDestructive = isDestructive;
    it.isHighlight = isHighlight;
    auto* ptr = AllocItem(std::move(it));
    AppendMenuW(hMenu, MF_OWNERDRAW, cmdId, reinterpret_cast<LPCWSTR>(ptr));
}

void AddSubmenu(HMENU hMenu, HMENU hSub, MenuIconId icon, const std::wstring& label,
                const std::wstring& badge = L"") {
    ApplyFluentMenuBackground(hSub);
    OwnerMenuItem it;
    it.kind = MI_ACTION;
    it.icon = icon;
    it.label = label;
    it.badge = badge;
    it.isSubmenu = true;
    auto* ptr = AllocItem(std::move(it));
    AppendMenuW(hMenu, MF_OWNERDRAW | MF_POPUP, reinterpret_cast<UINT_PTR>(hSub), reinterpret_cast<LPCWSTR>(ptr));
}

void FillRoundRect(Graphics& g, const Brush* br, float x, float y, float w, float h, float r) {
    GraphicsPath path;
    float d = r * 2.0f;
    path.AddArc(x, y, d, d, 180, 90);
    path.AddArc(x + w - d, y, d, d, 270, 90);
    path.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    path.AddArc(x, y + h - d, d, d, 90, 90);
    path.CloseFigure();
    g.FillPath(br, &path);
}

void DrawRoundRect(Graphics& g, const Pen* pen, float x, float y, float w, float h, float r) {
    GraphicsPath path;
    float d = r * 2.0f;
    path.AddArc(x, y, d, d, 180, 90);
    path.AddArc(x + w - d, y, d, d, 270, 90);
    path.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    path.AddArc(x, y + h - d, d, d, 90, 90);
    path.CloseFigure();
    g.DrawPath(pen, &path);
}

void DrawMenuVectorIcon(Graphics& g, MenuIconId icon, float cx, float cy, bool selected, bool dark) {
    Color accentPink(255, 255, 77, 141);
    Color accentGold(255, 251, 191, 36);
    Color accentCyan(255, 56, 189, 248);
    Color accentViolet(255, 168, 85, 247);
    Color accentEmerald(255, 16, 185, 129);
    Color accentRed(255, 244, 63, 94);
    Color neutral = selected ? Color(255, 255, 255, 255)
                             : (dark ? Color(255, 203, 213, 225) : Color(255, 71, 85, 105));
    auto pick = [&](Color c) { return selected ? Color(255, 255, 255, 255) : c; };

    switch (icon) {
    case ICO_HEART: {
        SolidBrush br(pick(accentPink));
        GraphicsPath p;
        p.AddBezier(cx, cy + 5.2f, cx - 6.8f, cy + 1.0f, cx - 6.8f, cy - 5.2f, cx, cy - 1.8f);
        p.AddBezier(cx, cy - 1.8f, cx + 6.8f, cy - 5.2f, cx + 6.8f, cy + 1.0f, cx, cy + 5.2f);
        g.FillPath(&br, &p);
        break;
    }
    case ICO_SPARKLE: {
        SolidBrush br(pick(accentGold));
        PointF pts[8] = {
            {cx, cy - 6.2f}, {cx + 1.6f, cy - 1.6f}, {cx + 6.2f, cy}, {cx + 1.6f, cy + 1.6f},
            {cx, cy + 6.2f}, {cx - 1.6f, cy + 1.6f}, {cx - 6.2f, cy}, {cx - 1.6f, cy - 1.6f}
        };
        g.FillPolygon(&br, pts, 8);
        break;
    }
    case ICO_SHOP: {
        Pen pen(pick(accentGold), 1.5f);
        SolidBrush br(selected ? Color(80, 255, 255, 255) : Color(55, 251, 191, 36));
        g.FillRectangle(&br, cx - 5.2f, cy - 2.2f, 10.4f, 7.6f);
        g.DrawRectangle(&pen, cx - 5.2f, cy - 2.2f, 10.4f, 7.6f);
        g.DrawArc(&pen, cx - 2.8f, cy - 5.8f, 5.6f, 6.2f, 180, 180);
        break;
    }
    case ICO_QUESTS: {
        Pen pen(pick(accentCyan), 1.5f);
        g.DrawRectangle(&pen, cx - 4.6f, cy - 5.4f, 9.2f, 10.8f);
        Pen chk(pick(accentEmerald), 1.6f);
        g.DrawLine(&chk, cx - 2.4f, cy - 0.5f, cx - 0.6f, cy + 1.4f);
        g.DrawLine(&chk, cx - 0.6f, cy + 1.4f, cx + 2.8f, cy - 2.2f);
        break;
    }
    case ICO_TIMER: {
        Pen pen(pick(accentPink), 1.5f);
        g.DrawEllipse(&pen, cx - 5.2f, cy - 4.4f, 10.4f, 10.4f);
        g.DrawLine(&pen, cx - 2.0f, cy - 6.2f, cx + 2.0f, cy - 6.2f);
        Pen hand(pick(accentGold), 1.5f);
        g.DrawLine(&hand, cx, cy + 0.8f, cx, cy - 2.2f);
        g.DrawLine(&hand, cx, cy + 0.8f, cx + 2.6f, cy + 2.0f);
        break;
    }
    case ICO_PALETTE: {
        Pen pen(pick(accentViolet), 1.5f);
        g.DrawEllipse(&pen, cx - 5.5f, cy - 5.2f, 11.0f, 10.4f);
        SolidBrush b1(pick(accentPink)), b2(pick(accentGold)), b3(pick(accentCyan));
        g.FillEllipse(&b1, cx - 3.2f, cy - 2.2f, 2.6f, 2.6f);
        g.FillEllipse(&b2, cx + 0.2f, cy - 3.0f, 2.6f, 2.6f);
        g.FillEllipse(&b3, cx + 1.0f, cy + 0.6f, 2.6f, 2.6f);
        break;
    }
    case ICO_FOOD: {
        SolidBrush br(pick(accentPink));
        Pen pen(pick(accentGold), 1.5f);
        g.FillPie(&br, cx - 5.8f, cy - 4.5f, 11.6f, 11.2f, 180, 180);
        g.DrawLine(&pen, cx - 6.4f, cy + 2.2f, cx + 6.4f, cy + 2.2f);
        g.FillEllipse(&br, cx - 1.2f, cy - 6.0f, 2.4f, 2.4f);
        break;
    }
    case ICO_BED: {
        Pen pen(pick(accentViolet), 1.6f);
        SolidBrush br(pick(accentPink));
        g.DrawLine(&pen, cx - 6.0f, cy + 4.4f, cx - 6.0f, cy - 3.6f);
        g.DrawLine(&pen, cx - 6.0f, cy + 1.8f, cx + 6.0f, cy + 1.8f);
        g.DrawLine(&pen, cx + 6.0f, cy + 4.4f, cx + 6.0f, cy - 0.5f);
        g.FillRectangle(&br, cx - 4.4f, cy - 1.8f, 3.6f, 2.6f);
        break;
    }
    case ICO_SUN: {
        SolidBrush br(pick(accentGold));
        Pen pen(pick(accentGold), 1.4f);
        g.FillEllipse(&br, cx - 3.0f, cy - 3.0f, 6.0f, 6.0f);
        for (int i = 0; i < 8; ++i) {
            float a = i * 0.785398f;
            g.DrawLine(&pen, cx + std::cos(a) * 4.4f, cy + std::sin(a) * 4.4f,
                             cx + std::cos(a) * 6.3f, cy + std::sin(a) * 6.3f);
        }
        break;
    }
    case ICO_SWORD: {
        Pen p1(pick(accentRed), 1.8f);
        Pen p2(pick(accentGold), 1.6f);
        g.DrawLine(&p1, cx - 5.0f, cy + 5.0f, cx + 5.0f, cy - 5.0f);
        g.DrawLine(&p2, cx - 4.2f, cy + 1.2f, cx - 1.2f, cy + 4.2f);
        break;
    }
    case ICO_TOY: {
        SolidBrush br(pick(accentPink));
        Pen p(selected ? Color(255, 255, 255, 255) : Color(255, 253, 242, 248), 1.1f);
        g.FillEllipse(&br, cx - 5.2f, cy - 5.2f, 10.4f, 10.4f);
        g.DrawArc(&p, cx - 4.2f, cy - 3.4f, 8.4f, 6.8f, 190, 150);
        g.DrawArc(&p, cx - 3.4f, cy - 4.2f, 6.8f, 8.4f, 20, 150);
        break;
    }
    case ICO_WEATHER: {
        SolidBrush sunBr(pick(accentGold));
        SolidBrush cldBr(pick(accentCyan));
        g.FillEllipse(&sunBr, cx + 0.2f, cy - 5.8f, 5.2f, 5.2f);
        g.FillEllipse(&cldBr, cx - 5.6f, cy - 2.2f, 6.4f, 6.4f);
        g.FillEllipse(&cldBr, cx - 2.0f, cy - 3.2f, 6.6f, 6.6f);
        g.FillRectangle(&cldBr, cx - 3.0f, cy + 0.5f, 6.6f, 3.7f);
        break;
    }
    case ICO_THEME: {
        Pen pen(pick(accentCyan), 1.5f);
        SolidBrush br(pick(accentPink));
        PointF tri[3] = {{cx, cy - 5.6f}, {cx + 5.6f, cy + 4.6f}, {cx - 5.6f, cy + 4.6f}};
        g.DrawPolygon(&pen, tri, 3);
        PointF inner[3] = {{cx, cy - 1.6f}, {cx + 2.6f, cy + 3.2f}, {cx - 2.6f, cy + 3.2f}};
        g.FillPolygon(&br, inner, 3);
        break;
    }
    case ICO_GLOBE: {
        Pen pen(pick(accentCyan), 1.4f);
        g.DrawEllipse(&pen, cx - 5.4f, cy - 5.4f, 10.8f, 10.8f);
        g.DrawEllipse(&pen, cx - 2.6f, cy - 5.4f, 5.2f, 10.8f);
        g.DrawLine(&pen, cx - 5.2f, cy, cx + 5.2f, cy);
        break;
    }
    case ICO_CODE: {
        Pen pen(pick(accentCyan), 1.6f);
        g.DrawLine(&pen, cx - 2.5f, cy - 3.6f, cx - 5.6f, cy);
        g.DrawLine(&pen, cx - 5.6f, cy, cx - 2.5f, cy + 3.6f);
        g.DrawLine(&pen, cx + 2.5f, cy - 3.6f, cx + 5.6f, cy);
        g.DrawLine(&pen, cx + 5.6f, cy, cx + 2.5f, cy + 3.6f);
        break;
    }
    case ICO_GEAR: {
        Pen pen(neutral, 1.6f);
        g.DrawEllipse(&pen, cx - 4.4f, cy - 4.4f, 8.8f, 8.8f);
        g.DrawEllipse(&pen, cx - 1.8f, cy - 1.8f, 3.6f, 3.6f);
        break;
    }
    case ICO_EYE: {
        Pen pen(neutral, 1.5f);
        SolidBrush pupil(pick(accentCyan));
        g.DrawArc(&pen, cx - 6.0f, cy - 3.4f, 12.0f, 6.8f, 180, 180);
        g.DrawArc(&pen, cx - 6.0f, cy - 3.4f, 12.0f, 6.8f, 0, 180);
        g.FillEllipse(&pupil, cx - 2.0f, cy - 2.0f, 4.0f, 4.0f);
        break;
    }
    case ICO_EXIT: {
        Pen pen(pick(accentRed), 1.7f);
        g.DrawArc(&pen, cx - 4.8f, cy - 4.4f, 9.6f, 9.6f, -55, 290);
        g.DrawLine(&pen, cx, cy - 6.2f, cx, cy - 0.6f);
        break;
    }
    case ICO_RENAME: {
        Pen pen(neutral, 1.5f);
        g.DrawLine(&pen, cx - 4.5f, cy + 4.5f, cx + 4.5f, cy - 4.5f);
        g.DrawLine(&pen, cx - 5.0f, cy + 5.0f, cx - 2.0f, cy + 4.2f);
        break;
    }
    case ICO_DOT: {
        SolidBrush br(pick(accentEmerald));
        g.FillEllipse(&br, cx - 3.2f, cy - 3.2f, 6.4f, 6.4f);
        break;
    }
    case ICO_CAMERA: {
        Pen pen(pick(accentCyan), 1.5f);
        SolidBrush lens(pick(accentPink));
        g.DrawRectangle(&pen, cx - 5.6f, cy - 3.0f, 11.2f, 7.6f);
        g.DrawRectangle(&pen, cx - 2.2f, cy - 5.2f, 4.4f, 2.2f);
        g.FillEllipse(&lens, cx - 2.0f, cy - 1.2f, 4.0f, 4.0f);
        break;
    }
    case ICO_CENTER: {
        Pen pen(pick(accentViolet), 1.5f);
        g.DrawEllipse(&pen, cx - 4.6f, cy - 4.6f, 9.2f, 9.2f);
        g.DrawLine(&pen, cx - 6.6f, cy, cx - 2.6f, cy);
        g.DrawLine(&pen, cx + 2.6f, cy, cx + 6.6f, cy);
        g.DrawLine(&pen, cx, cy - 6.6f, cx, cy - 2.6f);
        g.DrawLine(&pen, cx, cy + 2.6f, cx, cy + 6.6f);
        break;
    }
    default: break;
    }
}

std::wstring FormatPomoBadge() {
    if (g_pomodoroMode == 0) return std::to_wstring(g_settings.pomodoroWorkMin) + L":00";
    int mm = (std::max)(0, g_pomodoroRemainSec) / 60;
    int ss = (std::max)(0, g_pomodoroRemainSec) % 60;
    wchar_t buf[24];
    swprintf_s(buf, L"%02d:%02d%s", mm, ss, g_pomodoroPaused ? L" ||" : L"");
    return buf;
}

HMENU BuildFoodMenu() {
    HMENU hFood = CreatePopupMenu();
    AddAction(hFood, IDM_FEED, ICO_SPARKLE, Tr(L"tray.randomFood", L"Rastgele Yemek Sat\u0131n Al"), L"?", false, false, true);
    AddSep(hFood);
    int foodCnt = (std::min)(GetFoodCount(), 100);
    for (int i = 0; i < foodCnt; ++i) {
        AddAction(hFood, IDM_FOOD_BASE + i, ICO_FOOD, GetFoodName(i), std::to_wstring(GetFoodPrice(i)));
    }
    return hFood;
}

HMENU BuildAffectionMenu() {
    HMENU hAff = CreatePopupMenu();
    int affCnt = (std::min)(GetAffectionCount(), 50);
    for (int i = 0; i < affCnt; ++i) {
        AddAction(hAff, IDM_AFFECTION_BASE + i, ICO_HEART, GetAffectionLabel(i), i == 0 ? L"+5" : L"");
    }
    return hAff;
}

HMENU BuildBedSleepMenu() {
    HMENU hSlp = CreatePopupMenu();
    if (g_currentState == STATE_SLEEPING) {
        AddAction(hSlp, IDM_WAKE_BED, ICO_SUN, Tr(L"tray.wakeBed", L"Yataktan Uyand\u0131r"), L"", false, false, true);
        AddSep(hSlp);
    }
    AddAction(hSlp, IDM_SLEEP_BED, ICO_SPARKLE, Tr(L"tray.autoSleep", L"Ruh Haline G\u00f6re Otomatik Uyut"), L"AUTO");
    AddSep(hSlp);
    int slpCnt = (std::min)(GetSleepCount(), 50);
    for (int i = 0; i < slpCnt; ++i) {
        AddAction(hSlp, IDM_SLEEP_BASE + i, ICO_BED, GetSleepLabel(i));
    }
    return hSlp;
}

HMENU BuildToysMenu() {
    HMENU hToys = CreatePopupMenu();
    AddAction(hToys, IDM_TOY_YARN,  ICO_TOY, Tr(L"tray.toyYarn", L"\u0130p Yuma\u011f\u0131"), L"", g_activeToyType == 1);
    AddAction(hToys, IDM_TOY_LASER, ICO_TOY, Tr(L"tray.toyLaser", L"Lazer Noktas\u0131"), L"", g_activeToyType == 2);
    AddAction(hToys, IDM_TOY_MOUSE, ICO_TOY, Tr(L"tray.toyMouse", L"Oyuncak Fare"), L"", g_activeToyType == 3);
    AddAction(hToys, IDM_TOY_WATER, ICO_TOY, Tr(L"tray.toyWater", L"Su Kab\u0131"), L"", g_activeToyType == 4);
    if (g_activeToyType != 0) {
        AddSep(hToys);
        AddAction(hToys, IDM_TOY_CLEAR, ICO_EXIT, Tr(L"tray.toyClear", L"Oyunca\u011f\u0131 Kald\u0131r"));
    }
    return hToys;
}

HMENU BuildWeatherMenu() {
    HMENU hW = CreatePopupMenu();
    static const wchar_t* kKeys[8] = {
        L"focus.wAuto", L"focus.wOff", L"focus.wSunny", L"focus.wRain",
        L"focus.wSnow", L"focus.wSakura", L"focus.wStorm", L"focus.wNight"
    };
    static const wchar_t* kDefs[8] = {
        L"Otomatik (Konum)", L"Kapal\u0131", L"G\u00fcne\u015fli", L"Ya\u011fmurlu",
        L"Kar Ya\u011f\u0131\u015fl\u0131", L"Sakura Esintisi", L"F\u0131rt\u0131na", L"Y\u0131ld\u0131zl\u0131 Gece"
    };
    for (int i = 0; i < 8; ++i) {
        AddAction(hW, IDM_WEATHER_BASE + i, i == 2 ? ICO_SUN : ICO_WEATHER, Tr(kKeys[i], kDefs[i]), L"", g_settings.weatherMode == i);
    }
    return hW;
}

HMENU BuildThemeMenu() {
    HMENU hTheme = CreatePopupMenu();
    AddAction(hTheme, IDM_THEME_NORMAL,   ICO_SUN,   Tr(L"visual.theme0", L"Do\u011fal St\u00fcdyo I\u015f\u0131\u011f\u0131"), L"", g_colorTheme == 0);
    AddAction(hTheme, IDM_THEME_SEPIA,    ICO_THEME, Tr(L"visual.theme1", L"Sepia (Retro)"), L"", g_colorTheme == 1);
    AddAction(hTheme, IDM_THEME_NEON,     ICO_THEME, Tr(L"visual.theme2", L"Neon Cyberpunk"), L"", g_colorTheme == 2);
    AddAction(hTheme, IDM_THEME_HOLOGRAM, ICO_THEME, Tr(L"visual.theme3", L"Hologram Mavi"), L"", g_colorTheme == 3);
    return hTheme;
}

HMENU BuildLanguageMenu() {
    HMENU hLang = CreatePopupMenu();
    AddAction(hLang, IDM_LANG_TR, ICO_GLOBE, L"T\u00fcrk\u00e7e", L"TR", g_settings.language == L"tr");
    AddAction(hLang, IDM_LANG_EN, ICO_GLOBE, L"English", L"EN", g_settings.language == L"en");
    return hLang;
}

void ShowPopupMenuCommon(HWND hWnd, bool fullTrayMenu) {
    ClearActiveMenuSession();
    POINT pt;
    GetCursorPos(&pt);

    HMENU hMenu = CreatePopupMenu();
    ApplyFluentMenuBackground(hMenu);

    // 1. Companion Status Header Card
    AddHeaderCard(hMenu);
    AddSep(hMenu);

    // 2. Primary Companion Interactions
    AddAction(hMenu, IDM_PET, ICO_HEART, Tr(L"tray.pet", L"Sev (+5 Alt\u0131n)"), L"+5", false, false, true);
    AddSubmenu(hMenu, BuildAffectionMenu(), ICO_SPARKLE, Tr(L"tray.affection", L"Sevgi G\u00f6ster"), std::to_wstring(GetAffectionCount()));
    AddSubmenu(hMenu, BuildFoodMenu(),      ICO_FOOD,    Tr(L"tray.food", L"H\u0131zl\u0131 Yemek Al"), std::to_wstring(GetFoodCount()));
    AddSubmenu(hMenu, BuildBedSleepMenu(),  ICO_BED,     Tr(L"tray.bedSleep", L"Yatakta Uyut"), std::to_wstring(GetSleepCount()));
    if (g_currentState == STATE_SLEEPING) {
        AddAction(hMenu, IDM_WAKE_BED, ICO_SUN, Tr(L"tray.wakeBed", L"Yataktan Uyand\u0131r"), L"", false, false, true);
    }
    AddSubmenu(hMenu, BuildToysMenu(), ICO_TOY, Tr(L"tray.toys", L"3D Oyuncak B\u0131rak"), g_activeToyType ? L"ON" : L"4");
    AddAction(hMenu, IDM_FIGHT, ICO_SWORD, Tr(L"tray.fight", L"3D D\u00f6v\u00fc\u015f Ba\u015flat"), L"K.O.");
    AddSep(hMenu);

    // 3. Focus (Pomodoro), Atmosphere & Studio Quick Shortcuts
    std::wstring pomoLabel = (g_pomodoroMode == 0)
        ? Tr(L"focus.start", L"Odaklanmay\u0131 Ba\u015flat")
        : (g_pomodoroPaused ? Tr(L"focus.start", L"Odaklanmay\u0131 S\u00fcrd\u00fcr") : Tr(L"focus.pause", L"Odaklanmay\u0131 Duraklat"));
    AddAction(hMenu, IDM_POMO_TOGGLE, ICO_TIMER, pomoLabel, FormatPomoBadge(), g_pomodoroMode > 0 && !g_pomodoroPaused);
    if (g_pomodoroMode > 0) {
        AddAction(hMenu, IDM_POMO_RESET, ICO_EXIT, Tr(L"focus.reset", L"Pomodoro S\u0131f\u0131rla"));
    }
    AddSubmenu(hMenu, BuildWeatherMenu(), ICO_WEATHER, Tr(L"focus.weatherMode", L"Hava Atmosferi"));
    AddSubmenu(hMenu, BuildThemeMenu(),   ICO_THEME,   Tr(L"tray.theme", L"Renk Temas\u0131"));
    AddAction(hMenu, IDM_TOGGLE_ECCHI, ICO_HEART, Tr(L"ecchi.trayLabel", L"Ecchi / Fl\u00f6rt\u00f6z Mod"),
              g_settings.ecchiMode ? L"ON" : L"OFF", g_settings.ecchiMode);
    AddAction(hMenu, IDM_PHOTO_SNAP, ICO_CAMERA, Tr(L"tray.photoSnap", L"3D Foto\u011fraf \u00c7ek (PNG)"), L"PNG");
    AddSep(hMenu);

    // 4. Studio Pages & System
    AddAction(hMenu, IDM_OPEN_MARKET,  ICO_SHOP,    Tr(L"tray.openMarket", L"Ma\u011fazay\u0131 A\u00e7 (Market)"));
    AddAction(hMenu, IDM_OPEN_QUESTS,  ICO_QUESTS,  Tr(L"tray.openQuests", L"G\u00fcnl\u00fck G\u00f6revler & Ba\u015far\u0131mlar"));
    AddAction(hMenu, IDM_OPEN_ATELIER, ICO_PALETTE, Tr(L"tray.openAtelier", L"G\u00f6r\u00fcn\u00fcm At\u00f6lyesi"));
    AddAction(hMenu, IDM_OPEN_EDITOR,  ICO_CODE,    Tr(L"nav.editor", L"JSON \u0130\u00e7erik Edit\u00f6r\u00fc"));
    AddSubmenu(hMenu, BuildLanguageMenu(), ICO_GLOBE, L"Dil / Language", g_settings.language == L"en" ? L"EN" : L"TR");
    AddSep(hMenu);

    if (fullTrayMenu) {
        AddAction(hMenu, IDM_CENTER_STAGE, ICO_CENTER, Tr(L"tray.centerStage", L"Karakteri Merkeze Getir"));
        AddAction(hMenu, IDM_RENAME, ICO_RENAME, Tr(L"tray.rename", L"\u0130sim De\u011fi\u015ftir"));
        AddAction(hMenu, IDM_TOGGLE_VISIBLE, ICO_EYE,
                  g_bVisible ? Tr(L"tray.hide", L"Karakteri Gizle") : Tr(L"tray.show", L"Karakteri G\u00f6ster"));
    }
    if (g_nsfwHidden) {
        AddAction(hMenu, IDM_NSFW_SHOW, ICO_EYE, Tr(L"tray.showCompanion", L"Karakteri G\u00f6ster"), L"", false, false, true);
    } else {
        AddAction(hMenu, IDM_NSFW_PANIC_HIDE, ICO_EXIT, Tr(L"tray.panicHide", L"\u015eimdi Gizle (Panik)"), L"X");
    }
    AddAction(hMenu, IDM_SETTINGS, ICO_GEAR, fullTrayMenu
        ? Tr(L"tray.settings", L"Ayarlar")
        : Tr(L"tray.controlCenter", L"SoraMate Kontrol Merkezi"));
    AddAction(hMenu, IDM_EXIT, ICO_EXIT, Tr(L"tray.exit", L"\u00c7\u0131k\u0131\u015f"), L"", false, true);

    SetForegroundWindow(hWnd);
    TrackPopupMenu(hMenu, TPM_BOTTOMALIGN | TPM_LEFTALIGN | TPM_RIGHTBUTTON, pt.x, pt.y, 0, hWnd, NULL);
    PostMessageW(hWnd, WM_NULL, 0, 0);
    DestroyMenu(hMenu);
    ClearActiveMenuSession();
}

} // namespace

void TrayCreate(HWND hWnd, HINSTANCE hInst) {
    NOTIFYICONDATAW nid = {};
    nid.cbSize          = sizeof(NOTIFYICONDATAW);
    nid.hWnd            = hWnd;
    nid.uID             = 1;
    nid.uFlags          = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    nid.uCallbackMessage = WM_TRAY_ICON;
    nid.hIcon           = LoadIconW(hInst, MAKEINTRESOURCEW(IDI_APP_ICON));
    wcscpy_s(nid.szTip, L"SoraMate");
    Shell_NotifyIconW(NIM_ADD, &nid);
}

void TrayDestroy(HWND hWnd) {
    NOTIFYICONDATAW nid = {};
    nid.cbSize = sizeof(NOTIFYICONDATAW);
    nid.hWnd   = hWnd;
    nid.uID    = 1;
    Shell_NotifyIconW(NIM_DELETE, &nid);
    ClearActiveMenuSession();
}

void TrayShowMenu(HWND hWnd) {
    ShowPopupMenuCommon(hWnd, true);
}

void TrayShowCatMenu(HWND hWnd) {
    ShowPopupMenuCommon(hWnd, false);
}

bool TrayHandleMeasureItem(MEASUREITEMSTRUCT* mis) {
    if (!mis || mis->CtlType != ODT_MENU || !mis->itemData) return false;
    const auto* item = reinterpret_cast<const OwnerMenuItem*>(mis->itemData);
    if (item->kind == MI_HEADER_CARD) {
        mis->itemWidth = 264;
        mis->itemHeight = 62;
        return true;
    }
    if (item->kind == MI_SEPARATOR) {
        mis->itemWidth = 240;
        mis->itemHeight = 9;
        return true;
    }
    int estW = 86 + (int)item->label.size() * 7 + (item->badge.empty() ? 0 : ((int)item->badge.size() * 7 + 22));
    mis->itemWidth = (UINT)std::clamp(estW, 236, 330);
    mis->itemHeight = 32;
    return true;
}

bool TrayHandleDrawItem(const DRAWITEMSTRUCT* dis) {
    if (!dis || dis->CtlType != ODT_MENU || !dis->itemData) return false;
    const auto* item = reinterpret_cast<const OwnerMenuItem*>(dis->itemData);
    const bool dark = g_settings.isDarkMode;
    const bool selected = (dis->itemState & ODS_SELECTED) != 0 && (dis->itemState & ODS_DISABLED) == 0;

    Graphics g(dis->hDC);
    g.SetSmoothingMode(SmoothingModeAntiAlias);
    g.SetTextRenderingHint(TextRenderingHintClearTypeGridFit);

    const float x = (float)dis->rcItem.left;
    const float y = (float)dis->rcItem.top;
    const float w = (float)(dis->rcItem.right - dis->rcItem.left);
    const float h = (float)(dis->rcItem.bottom - dis->rcItem.top);

    SolidBrush bgBrush(dark ? Color(255, 20, 24, 41) : Color(255, 255, 255, 255));
    g.FillRectangle(&bgBrush, x, y, w, h);

    if (item->kind == MI_SEPARATOR) {
        Pen sepPen(dark ? Color(42, 255, 255, 255) : Color(32, 22, 25, 43), 1.0f);
        g.DrawLine(&sepPen, x + 12.0f, y + h * 0.5f, x + w - 12.0f, y + h * 0.5f);
        return true;
    }

    if (item->kind == MI_HEADER_CARD) {
        RectF cardRc(x + 6.0f, y + 4.0f, w - 12.0f, h - 8.0f);
        LinearGradientBrush cardGrad(cardRc,
            dark ? Color(255, 44, 28, 62) : Color(255, 253, 242, 248),
            dark ? Color(255, 28, 34, 64) : Color(255, 238, 242, 255),
            LinearGradientModeHorizontal);
        FillRoundRect(g, &cardGrad, cardRc.X, cardRc.Y, cardRc.Width, cardRc.Height, 9.0f);
        Pen borderPen(dark ? Color(65, 255, 110, 175) : Color(65, 255, 77, 141), 1.0f);
        DrawRoundRect(g, &borderPen, cardRc.X, cardRc.Y, cardRc.Width, cardRc.Height, 9.0f);

        // Character name + Bond level pill
        const CharacterInfo* ci = FindCharacterInfo(g_settings.character);
        std::wstring charName = ci ? ci->label : g_catName;
        int bondLv = GetCharacterBondLevel(g_settings.character);

        FontFamily ff(L"Segoe UI");
        Font nameFont(&ff, 10.0f, FontStyleBold, UnitPoint);
        Font subFont(&ff, 8.2f, FontStyleBold, UnitPoint);
        SolidBrush nameBr(dark ? Color(255, 248, 250, 255) : Color(255, 22, 25, 43));
        SolidBrush goldBr(dark ? Color(255, 253, 224, 71) : Color(255, 180, 83, 9));
        SolidBrush mutedBr(dark ? Color(255, 165, 178, 212) : Color(255, 93, 103, 138));

        StringFormat leftFmt;
        leftFmt.SetTrimming(StringTrimmingEllipsisCharacter);
        leftFmt.SetFormatFlags(StringFormatFlagsNoWrap);
        RectF nameRc(cardRc.X + 10.0f, cardRc.Y + 6.0f, cardRc.Width - 74.0f, 18.0f);
        g.DrawString(charName.c_str(), -1, &nameFont, nameRc, &leftFmt, &nameBr);

        // Bond badge on top-right
        std::wstring lvTxt = L"Lv." + std::to_wstring(bondLv);
        RectF lvRc(cardRc.X + cardRc.Width - 54.0f, cardRc.Y + 6.0f, 44.0f, 16.0f);
        SolidBrush lvBg(Color(75, 168, 85, 247));
        FillRoundRect(g, &lvBg, lvRc.X, lvRc.Y, lvRc.Width, lvRc.Height, 7.0f);
        StringFormat cenFmt;
        cenFmt.SetAlignment(StringAlignmentCenter);
        cenFmt.SetLineAlignment(StringAlignmentCenter);
        SolidBrush lvFg(dark ? Color(255, 233, 213, 255) : Color(255, 107, 33, 168));
        g.DrawString(lvTxt.c_str(), -1, &subFont, lvRc, &cenFmt, &lvFg);

        // Coins + Happiness readout
        std::wstring statTxt = std::to_wstring(g_settings.coins) + L" " + Tr(L"tray.coins", L"Alt\u0131n") +
                               L"  |  " + Tr(L"tray.happiness", L"Mutluluk") + L" " + std::to_wstring(g_happinessLevel) + L"%";
        RectF statRc(cardRc.X + 10.0f, cardRc.Y + 25.0f, cardRc.Width - 20.0f, 14.0f);
        g.DrawString(statTxt.c_str(), -1, &subFont, statRc, &leftFmt, &goldBr);

        // Mini happiness progress bar
        float barX = cardRc.X + 10.0f, barY = cardRc.Y + 42.0f, barW = cardRc.Width - 20.0f, barH = 5.0f;
        SolidBrush trackBr(dark ? Color(40, 255, 255, 255) : Color(30, 22, 25, 43));
        FillRoundRect(g, &trackBr, barX, barY, barW, barH, 2.5f);
        float fillW = (std::max)(6.0f, barW * (std::clamp(g_happinessLevel, 0, 100) / 100.0f));
        LinearGradientBrush fillGrad(RectF(barX, barY, barW, barH), Color(255, 255, 77, 141), Color(255, 124, 92, 255), LinearGradientModeHorizontal);
        FillRoundRect(g, &fillGrad, barX, barY, fillW, barH, 2.5f);
        return true;
    }

    // Standard MI_ACTION item
    RectF pillRc(x + 5.0f, y + 2.0f, w - 10.0f, h - 4.0f);
    if (selected) {
        if (item->isDestructive) {
            LinearGradientBrush hovBr(pillRc, Color(255, 239, 68, 68), Color(255, 185, 28, 28), LinearGradientModeHorizontal);
            FillRoundRect(g, &hovBr, pillRc.X, pillRc.Y, pillRc.Width, pillRc.Height, 7.0f);
        } else {
            LinearGradientBrush hovBr(pillRc, Color(255, 255, 77, 141), Color(255, 124, 92, 255), LinearGradientModeHorizontal);
            FillRoundRect(g, &hovBr, pillRc.X, pillRc.Y, pillRc.Width, pillRc.Height, 7.0f);
        }
    } else if (item->isHighlight) {
        SolidBrush hiBr(dark ? Color(30, 255, 77, 141) : Color(25, 255, 77, 141));
        FillRoundRect(g, &hiBr, pillRc.X, pillRc.Y, pillRc.Width, pillRc.Height, 7.0f);
    }

    // Left vector icon
    DrawMenuVectorIcon(g, item->icon, pillRc.X + 15.0f, pillRc.Y + pillRc.Height * 0.5f, selected, dark);

    // Active emerald indicator dot
    if (item->isActive) {
        SolidBrush dotBr(selected ? Color(255, 255, 255, 255) : Color(255, 16, 185, 129));
        g.FillEllipse(&dotBr, pillRc.X + 2.5f, pillRc.Y + pillRc.Height * 0.5f - 2.5f, 5.0f, 5.0f);
    }

    // Label text
    FontFamily ff(L"Segoe UI");
    Font labelFont(&ff, 9.2f, (selected || item->isHighlight) ? FontStyleBold : FontStyleRegular, UnitPoint);
    Color txtCol = selected ? Color(255, 255, 255, 255)
                 : (item->isDestructive ? Color(255, 248, 113, 113)
                 : (dark ? Color(255, 238, 242, 255) : Color(255, 22, 25, 43)));
    SolidBrush txtBr(txtCol);

    float rightReserve = item->isSubmenu ? 22.0f : 10.0f;
    if (!item->badge.empty()) rightReserve += (float)item->badge.size() * 6.5f + 16.0f;

    StringFormat fmt;
    fmt.SetLineAlignment(StringAlignmentCenter);
    fmt.SetTrimming(StringTrimmingEllipsisCharacter);
    fmt.SetFormatFlags(StringFormatFlagsNoWrap);
    RectF textRc(pillRc.X + 30.0f, pillRc.Y, (std::max)(20.0f, pillRc.Width - 32.0f - rightReserve), pillRc.Height);
    g.DrawString(item->label.c_str(), -1, &labelFont, textRc, &fmt, &txtBr);

    // Optional right pill badge
    if (!item->badge.empty()) {
        Font bFont(&ff, 7.8f, FontStyleBold, UnitPoint);
        float bw = (std::max)(26.0f, (float)item->badge.size() * 6.4f + 10.0f);
        float bx = pillRc.X + pillRc.Width - (item->isSubmenu ? 22.0f : 8.0f) - bw;
        RectF bRc(bx, pillRc.Y + 5.5f, bw, pillRc.Height - 11.0f);
        SolidBrush bBg(selected ? Color(55, 255, 255, 255) : (dark ? Color(28, 255, 255, 255) : Color(22, 22, 25, 43)));
        FillRoundRect(g, &bBg, bRc.X, bRc.Y, bRc.Width, bRc.Height, 6.0f);
        SolidBrush bFg(selected ? Color(255, 255, 255, 255) : (dark ? Color(255, 253, 224, 71) : Color(255, 100, 116, 139)));
        StringFormat bFmt;
        bFmt.SetAlignment(StringAlignmentCenter);
        bFmt.SetLineAlignment(StringAlignmentCenter);
        g.DrawString(item->badge.c_str(), -1, &bFont, bRc, &bFmt, &bFg);
    }

    // Crisp submenu chevron arrow (overwrite Win32 default arrow cleanly)
    if (item->isSubmenu) {
        Pen chPen(selected ? Color(255, 255, 255, 255) : (dark ? Color(180, 148, 163, 184) : Color(180, 100, 116, 139)), 1.5f);
        float ax = pillRc.X + pillRc.Width - 11.0f;
        float ay = pillRc.Y + pillRc.Height * 0.5f;
        g.DrawLine(&chPen, ax - 2.5f, ay - 3.8f, ax + 1.5f, ay);
        g.DrawLine(&chPen, ax + 1.5f, ay, ax - 2.5f, ay + 3.8f);
    }

    return true;
}
