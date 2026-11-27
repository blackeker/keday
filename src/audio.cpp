// audio.cpp – Sound system implementation for Keday
#define _USE_MATH_DEFINES
#include "audio.h"
#include "app.h"
#include <windows.h>
#include <math.h>
#include <vector>
#include <thread>
#include <atomic>

static std::atomic<bool> g_shutdownAudio{false};

void PlaySoundWave(double frequency, int durationMs, int volumePercent) {
    if (volumePercent <= 0) return;

    const int sampleRate = 22050;
    int numSamples = (sampleRate * durationMs) / 1000;

#pragma pack(push,1)
    struct WAVHeader {
        char  chunkID[4]     = {'R','I','F','F'};
        int   chunkSize;
        char  format[4]      = {'W','A','V','E'};
        char  sub1ID[4]      = {'f','m','t',' '};
        int   sub1Size       = 16;
        short audioFormat    = 1;   // PCM
        short numChannels    = 1;   // Mono
        int   sampleRate;
        int   byteRate;
        short blockAlign     = 1;
        short bitsPerSample  = 8;
        char  sub2ID[4]      = {'d','a','t','a'};
        int   sub2Size;
    } header;
#pragma pack(pop)

    header.sampleRate = sampleRate;
    header.byteRate   = sampleRate;
    header.sub2Size   = numSamples;
    header.chunkSize  = 36 + numSamples;

    std::vector<char> wavData(sizeof(WAVHeader) + numSamples);
    double amplitude = (volumePercent / 100.0) * 127.0;
    char* pData = wavData.data() + sizeof(WAVHeader);

    for (int i = 0; i < numSamples; ++i) {
        double t     = (double)i / sampleRate;
        double angle = 2.0 * M_PI * frequency * t;
        // Apply fade-out for the last 20% to avoid clicks
        double fade  = (i > numSamples * 0.8)
                     ? (1.0 - (i - numSamples * 0.8) / (numSamples * 0.2))
                     : 1.0;
        pData[i] = (char)(128 + amplitude * fade * sin(angle));
    }
    memcpy(wavData.data(), &header, sizeof(WAVHeader));
    PlaySoundW((LPCWSTR)wavData.data(), NULL, SND_MEMORY | SND_SYNC | SND_NODEFAULT);
}

void PlayCharacterSoundAsync(const std::wstring& character, int volume) {
    // Only allow one sound at a time
    if (g_soundPlaying.exchange(true)) return;
    std::thread([character, volume]() {
        if (character == L"owl_sage") {
            // Wise owl cozy double hoot "Hoo-hooo~"
            PlaySoundWave(430.0, 85, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(80);
            PlaySoundWave(345.0, 150, volume);
        } else if (character == L"frieren_3d") {
            // Ethereal magical anime harp chime (Frieren blessing)
            PlaySoundWave(587.0, 50, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(40);
            PlaySoundWave(880.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(40);
            PlaySoundWave(1175.0, 70, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(40);
            PlaySoundWave(1568.0, 105, volume);
        } else if (character == L"miku_3d") {
            // Cheerful techno synth arpeggio (Vocaloid sequence)
            PlaySoundWave(523.0, 35, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(659.0, 40, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(784.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(1046.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(1318.0, 90, volume);
        } else if (character == L"megumin") {
            // Dramatic explosion magic fanfare burst
            PlaySoundWave(440.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(659.0, 50, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(880.0, 90, volume);
        } else if (character == L"bocchi_rock") {
            // Electric guitar power chord strum
            PlaySoundWave(330.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(440.0, 60, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(659.0, 100, volume);
        } else if (character == L"rem_maid" || character == L"pastel_hoodie") {
            // Sweet polite bell chime
            PlaySoundWave(784.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1046.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1318.0, 95, volume);
        } else if (character == L"maid_neko" || character == L"witch_neko" || character == L"goth_neko" ||
                   character == L"neko_vita" || character == L"mio_neko" || character == L"kaguya_neko") {
            // Sweet rising Neko-girl anime chime ("Aha~ / Nyaa~")
            PlaySoundWave(780.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1040.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1320.0, 95, volume);
        } else if (character == L"rias_gremory" || character == L"succubus_akeno" || character == L"bunny_girl" ||
                   character == L"zero_two" || character == L"kurumi_3d" || character == L"tamamo_kitsune" ||
                   character == L"angel_waifu" || character == L"vampire_queen") {
            // Alluring sweet anime bell chime
            PlaySoundWave(659.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(988.0, 60, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1318.0, 95, volume);
        } else if (character == L"sakura_idol" || character == L"sailor_girl" || character == L"pop_vivi" ||
                   character == L"princess_b" || character == L"academy_rin") {
            // Bright cheerful anime girl two-tone chime (NEVER a cat meow!)
            PlaySoundWave(880.0, 50, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(55);
            PlaySoundWave(1175.0, 90, volume);
        } else if (character == L"kitsune") {
            // Playful fox "Kon~" bounce
            PlaySoundWave(920.0, 45, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(45);
            PlaySoundWave(1280.0, 55, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(40);
            PlaySoundWave(1120.0, 75, volume);
        } else if (character == L"cyber_neko" || character == L"cyber_orion" || character == L"cyber_idol") {
            // Futuristic 8-bit synth arpeggio chirp
            PlaySoundWave(523.0, 35, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(659.0, 35, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(784.0, 40, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(35);
            PlaySoundWave(1046.0, 65, volume);
        } else if (character == L"chonky") {
            // Deep lazy chonky "Mrrrow~"
            PlaySoundWave(370.0, 65, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(60);
            PlaySoundWave(460.0, 75, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(55);
            PlaySoundWave(410.0, 110, volume);
        } else {
            // Pure cats (oneko, silver, cosmic, black) sweet natural meow
            PlaySoundWave(650.0, 50, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(60);
            PlaySoundWave(850.0, 60, volume);
            if (g_shutdownAudio.load()) { g_soundPlaying.store(false, std::memory_order_release); return; }
            Sleep(70);
            PlaySoundWave(1100.0, 120, volume);
        }
        g_soundPlaying.store(false, std::memory_order_release);
    }).detach();
}

void PlayMeowAsync() {
    PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
}

void PlayPurrAsync() {
    if (g_soundPlaying.exchange(true)) return;
    int vol = g_settings.volume;
    std::thread([vol]() {
        for (int i = 0; i < 3; ++i) {
            if (g_shutdownAudio.load()) break;
            PlaySoundWave(160.0, 35, vol);
            Sleep(90);
        }
        g_soundPlaying.store(false, std::memory_order_release);
    }).detach();
}

void ShutdownAudio() {
    g_shutdownAudio.store(true);
    for (int i = 0; i < 20 && g_soundPlaying.load(); ++i)
        Sleep(50);
}
