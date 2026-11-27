// app.cpp – Single-Atlas Low-RAM State & Unlocked PNG Loader
#include "app.h"
#include <shlwapi.h>
#include <fstream>
#include <vector>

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
int          g_currentFoodIdx    = 0;
int          g_currentEatAnimIdx = -1;
int          g_forcedKoIdx       = -1;
bool         g_instantKoTest     = false;
int          g_currentAffectionIdx = 0;
int          g_currentSleepIdx     = 0;
int          g_affectionTicks      = 0;
int          g_sleepTicks          = 0;

int GetFoodPrice(int foodIdx) {
    static const int kPrices[IDM_FOOD_COUNT] = {
        45, 55, 15, 25, 25, 35, 50, 45, 50, 20, 30, 55,
        60, 40, 30, 35, 40, 35, 30, 65, 35, 20, 30, 20
    };
    int idx = ((foodIdx % IDM_FOOD_COUNT) + IDM_FOOD_COUNT) % IDM_FOOD_COUNT;
    return kPrices[idx];
}

int GetMarketItemPrice(int itemIdx) {
    static const int kItemPrices[8] = { 120, 150, 180, 140, 200, 160, 175, 220 };
    if (itemIdx < 0 || itemIdx >= 8) return 9999;
    return kItemPrices[itemIdx];
}

int GetMarketItemBit(int itemIdx) {
    if (itemIdx < 0 || itemIdx >= 8) return 0;
    return (1 << itemIdx);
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

    auto pasteShime = [&](int shimeNum, int row, int col, bool flipX) {
        Bitmap* f = LoadPngUnlocked(folderPath + L"\\shime" + std::to_wstring(shimeNum) + L".png");
        if (!f) f = LoadPngUnlocked(folderPath + L"\\shime1.png");
        if (f) {
            if (flipX) f->RotateFlip(RotateNoneFlipX);
            g.DrawImage(f, Rect(col * cell, row * cell, cell, cell), 0, 0, f->GetWidth(), f->GetHeight(), UnitPixel);
            delete f;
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
    return atlas;
}

void LoadCharacterSprite(const std::wstring& characterName) {
    FreeCharacterSprite();
    std::wstring baseDir = GetExeDir();

    if (characterName.rfind(L"shimeji:", 0) == 0) {
        std::wstring pack = characterName.substr(8);
        g_pAtlasBmp = BuildShimejiAtlas(baseDir + L"\\assets\\custom\\" + pack);
        g_atlasCellW = 128;
        g_atlasCellH = 128;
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
