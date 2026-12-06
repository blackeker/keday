#ifndef SETTINGS_WINDOW_H
#define SETTINGS_WINDOW_H

#include <windows.h>
#include "settings.h"

void OpenSettingsWindow(HINSTANCE hInstance, HWND hParent, Settings& currentSettings, void (*onSettingsChanged)(), const wchar_t* initialTab = nullptr);
bool IsSettingsWindowOpen();
void CloseSettingsWindow();
void NotifySettingsWindowRefresh();

#endif // SETTINGS_WINDOW_H
