# SoraMate Motion Viewer

Local browser viewer for testing motion clips on the project's VRM characters.

## Run

```powershell
node tools/motion_viewer/server.mjs --anim-dir "C:\path\to\bvh\folder"
```

Then open http://127.0.0.1:8770/

- **Karakter**: every `.vrm` in `assets/models`.
- **Animasyon**: files from `--anim-dir` (optional) plus `assets/motions` and `assets/custom_motions`, or pick any `.bvh` / `.vrma` / `.glb` / `.fbx` with the file input.
- Drag to orbit, wheel to zoom, right-drag to pan. Timeline scrubs, speed slider slows down playback, the flip checkbox turns the character 180°.

Options:

```powershell
node tools/motion_viewer/server.mjs --port 8770 --anim-dir "D:\animations"
```

`--anim-dir` can also be set with the `MOTION_ANIM_DIR` environment variable. Without it the dropdown only lists the clips shipped in `assets/motions` and `assets/custom_motions`.
