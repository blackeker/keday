// tray.h – Fluent GDI+ Owner-Drawn System Tray & Companion Context Menu
#ifndef TRAY_H
#define TRAY_H

#include <windows.h>

// Call from WM_CREATE to register the tray icon
void TrayCreate(HWND hWnd, HINSTANCE hInst);

// Call from WM_DESTROY
void TrayDestroy(HWND hWnd);

// Show the full Fluent right-click tray context menu
void TrayShowMenu(HWND hWnd);

// Show the sleek Fluent companion right-click menu
void TrayShowCatMenu(HWND hWnd);

// Owner-draw handlers forwarded from WndProc (WM_MEASUREITEM / WM_DRAWITEM)
bool TrayHandleMeasureItem(MEASUREITEMSTRUCT* mis);
bool TrayHandleDrawItem(const DRAWITEMSTRUCT* dis);

#endif // TRAY_H
