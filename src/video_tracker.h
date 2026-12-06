// video_tracker.h – Real-Time Browser <video> <div> & Media Bounds Detector
#ifndef VIDEO_TRACKER_H
#define VIDEO_TRACKER_H

#include <windows.h>

struct VideoTrackSnapshot {
    bool isFullscreen  = false;
    bool hasVideo      = false;
    bool hasPerimeter  = false;
    HWND videoHwnd     = NULL;
    RECT videoRect     = { 0, 0, 0, 0 };
};

void InitVideoTracker();
void ShutdownVideoTracker();
void UpdateVideoTrackerOverlay(HWND mainWnd, int catSize, const RECT& windowRect);
VideoTrackSnapshot GetVideoTrackSnapshot();

#endif // VIDEO_TRACKER_H
