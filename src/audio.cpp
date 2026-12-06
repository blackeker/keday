// audio.cpp – Thread-safe sound system implementation for SoraMate
#define _USE_MATH_DEFINES
#include "audio.h"
#include "app.h"
#include <windows.h>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <algorithm>
#include <vector>
#include <thread>
#include <mutex>
#include <atomic>

static std::atomic<bool> g_shutdownAudio{false};
static std::mutex        s_audioThreadMtx;
static std::thread       s_audioThread;

struct SoundPlayingGuard {
    ~SoundPlayingGuard() {
        g_soundPlaying.store(false, std::memory_order_release);
    }
};

void PlaySoundWave(double frequency, int durationMs, int volumePercent) {
    if (volumePercent <= 0 || durationMs <= 0 || g_shutdownAudio.load(std::memory_order_acquire)) return;
    volumePercent = std::clamp(volumePercent, 0, 100);
    durationMs    = std::clamp(durationMs, 1, 5000);

    const int sampleRate = 22050;
    const int numSamples = (sampleRate * durationMs) / 1000;
    if (numSamples <= 0) return;

#pragma pack(push,1)
    struct WAVHeader {
        char     chunkID[4]    = {'R','I','F','F'};
        uint32_t chunkSize     = 0;
        char     format[4]     = {'W','A','V','E'};
        char     sub1ID[4]     = {'f','m','t',' '};
        uint32_t sub1Size      = 16;
        uint16_t audioFormat   = 1;   // PCM
        uint16_t numChannels   = 1;   // Mono
        uint32_t sampleRate    = 0;
        uint32_t byteRate      = 0;
        uint16_t blockAlign    = 1;
        uint16_t bitsPerSample = 8;
        char     sub2ID[4]     = {'d','a','t','a'};
        uint32_t sub2Size      = 0;
    } header;
#pragma pack(pop)

    header.sampleRate = static_cast<uint32_t>(sampleRate);
    header.byteRate   = static_cast<uint32_t>(sampleRate);
    header.sub2Size   = static_cast<uint32_t>(numSamples);
    header.chunkSize  = 36u + static_cast<uint32_t>(numSamples);

    std::vector<uint8_t> wavData(sizeof(WAVHeader) + static_cast<size_t>(numSamples));
    const double amplitude = (volumePercent / 100.0) * 127.0;
    uint8_t* pData = wavData.data() + sizeof(WAVHeader);

    for (int i = 0; i < numSamples; ++i) {
        double t     = static_cast<double>(i) / sampleRate;
        double angle = 2.0 * M_PI * frequency * t;
        double fade  = (i > numSamples * 0.8)
                     ? (1.0 - (i - numSamples * 0.8) / (numSamples * 0.2))
                     : 1.0;
        double sample = std::clamp(128.0 + amplitude * fade * std::sin(angle), 0.0, 255.0);
        pData[i] = static_cast<uint8_t>(sample);
    }
    std::memcpy(wavData.data(), &header, sizeof(WAVHeader));
    PlaySoundW(reinterpret_cast<LPCWSTR>(wavData.data()), NULL, SND_MEMORY | SND_SYNC | SND_NODEFAULT);
}

static bool SleepInterruptible(int ms) {
    int left = ms;
    while (left > 0) {
        if (g_shutdownAudio.load(std::memory_order_acquire)) return false;
        int step = (left > 25) ? 25 : left;
        Sleep(static_cast<DWORD>(step));
        left -= step;
    }
    return !g_shutdownAudio.load(std::memory_order_acquire);
}

static void LaunchAudioTask(std::thread&& worker) {
    std::lock_guard<std::mutex> lk(s_audioThreadMtx);
    if (s_audioThread.joinable()) {
        s_audioThread.join();
    }
    s_audioThread = std::move(worker);
}

void PlayCharacterSoundAsync(const std::wstring& character, int volume) {
    if (volume <= 0 || g_shutdownAudio.load(std::memory_order_acquire)) return;
    if (g_soundPlaying.exchange(true, std::memory_order_acq_rel)) return;

    try {
        LaunchAudioTask(std::thread([character, volume]() {
            SoundPlayingGuard guard;
            const CharacterInfo* info = FindCharacterInfo(character);
            CharSpecies species = info ? info->species : SPECIES_CAT;

            if (character == L"owl_sage" || species == SPECIES_OWL) {
                PlaySoundWave(430.0, 85, volume);
                if (!SleepInterruptible(80)) return;
                PlaySoundWave(345.0, 150, volume);
            } else if (character == L"frieren_3d") {
                PlaySoundWave(587.0, 50, volume);
                if (!SleepInterruptible(40)) return;
                PlaySoundWave(880.0, 55, volume);
                if (!SleepInterruptible(40)) return;
                PlaySoundWave(1175.0, 70, volume);
                if (!SleepInterruptible(40)) return;
                PlaySoundWave(1568.0, 105, volume);
            } else if (character == L"miku_3d") {
                PlaySoundWave(523.0, 35, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(659.0, 40, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(784.0, 45, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(1046.0, 55, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(1318.0, 90, volume);
            } else if (character == L"megumin_3d" || character == L"megumin") {
                PlaySoundWave(440.0, 45, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(659.0, 50, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(880.0, 90, volume);
            } else if (character == L"bocchi_3d" || character == L"bocchi_rock") {
                PlaySoundWave(330.0, 55, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(440.0, 60, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(659.0, 100, volume);
            } else if (character == L"rem_3d" || character == L"ram_3d" || character == L"rem_maid") {
                PlaySoundWave(784.0, 45, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1046.0, 55, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1318.0, 95, volume);
            } else if (species == SPECIES_CYBER) {
                PlaySoundWave(523.0, 35, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(659.0, 35, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(784.0, 40, volume);
                if (!SleepInterruptible(35)) return;
                PlaySoundWave(1046.0, 65, volume);
            } else if (species == SPECIES_NEKO_GIRL) {
                PlaySoundWave(780.0, 45, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1040.0, 55, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1320.0, 95, volume);
            } else if (species == SPECIES_ANIME_HUMAN) {
                PlaySoundWave(659.0, 45, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(988.0, 60, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1318.0, 95, volume);
            } else if (species == SPECIES_FOX) {
                PlaySoundWave(920.0, 45, volume);
                if (!SleepInterruptible(45)) return;
                PlaySoundWave(1280.0, 55, volume);
                if (!SleepInterruptible(40)) return;
                PlaySoundWave(1120.0, 75, volume);
            } else if (character == L"chonky") {
                PlaySoundWave(370.0, 65, volume);
                if (!SleepInterruptible(60)) return;
                PlaySoundWave(460.0, 75, volume);
                if (!SleepInterruptible(55)) return;
                PlaySoundWave(410.0, 110, volume);
            } else {
                // Pure cats sweet natural meow
                PlaySoundWave(650.0, 50, volume);
                if (!SleepInterruptible(60)) return;
                PlaySoundWave(850.0, 60, volume);
                if (!SleepInterruptible(70)) return;
                PlaySoundWave(1100.0, 120, volume);
            }
        }));
    } catch (...) {
        g_soundPlaying.store(false, std::memory_order_release);
    }
}

void PlayMeowAsync() {
    PlayCharacterSoundAsync(g_settings.character, g_settings.volume);
}

void PlayPurrAsync() {
    int vol = g_settings.volume;
    if (vol <= 0 || g_shutdownAudio.load(std::memory_order_acquire)) return;
    if (g_soundPlaying.exchange(true, std::memory_order_acq_rel)) return;

    try {
        LaunchAudioTask(std::thread([vol]() {
            SoundPlayingGuard guard;
            for (int i = 0; i < 3; ++i) {
                if (g_shutdownAudio.load(std::memory_order_acquire)) break;
                PlaySoundWave(160.0, 35, vol);
                if (!SleepInterruptible(90)) break;
            }
        }));
    } catch (...) {
        g_soundPlaying.store(false, std::memory_order_release);
    }
}

void ShutdownAudio() {
    g_shutdownAudio.store(true, std::memory_order_release);
    PlaySoundW(NULL, NULL, 0);
    std::lock_guard<std::mutex> lk(s_audioThreadMtx);
    if (s_audioThread.joinable()) {
        s_audioThread.join();
    }
    g_soundPlaying.store(false, std::memory_order_release);
}
