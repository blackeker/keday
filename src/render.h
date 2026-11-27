// render.h – Low-RAM 60 FPS Cached DIB Atlas Renderer
#ifndef RENDER_H
#define RENDER_H

#include "app.h"

void GetNekoMonitorBounds(int x, int y, RECT& rect);
bool IsFullscreenWindowActive();
void SpawnHearts(double startX, double startY, int count, wchar_t symbol = L'\x2665');
void UpdateNekoWindow(bool forceRedraw = false);
bool HitTestCachedAlpha(int clientX, int clientY);
void FreeRenderCache();

#endif // RENDER_H
