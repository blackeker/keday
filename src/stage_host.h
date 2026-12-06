// stage_host.h – Transparent Win32 WebView2 3D Stage Host for SoraMate
#ifndef STAGE_HOST_H
#define STAGE_HOST_H

#include <windows.h>
#include <string>

bool StageInit(HWND hWnd);
void StageResize(int width, int height);
void StageShutdown();
bool StageIsReady();
bool StageIsCursorOverCharacter();
void StagePostStateJson(const std::wstring& json);
void StagePostBurst(const std::wstring& symbol, int count);
void StagePostCommand(const std::wstring& cmdType);

#endif
