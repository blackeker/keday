#!/usr/bin/env node
// ============================================================================
// SoraMate Motion Viewer - local dev server (zero dependencies)
// Serves the app's assets plus a small Three.js page that plays motion clips
// (.bvh / .vrma / .glb / .fbx) on any of the project's VRM characters.
//
// Usage:
//   node tools/motion_viewer/server.mjs
//   node tools/motion_viewer/server.mjs --anim-dir "C:\path\to\bvh\folder"
//   node tools/motion_viewer/server.mjs --port 8770
// ============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..');
const ASSETS = path.join(PROJECT_ROOT, 'assets');

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};

const PORT = parseInt(argValue('--port') || process.env.VIEWER_PORT || '8770', 10);
const ANIM_ARG = argValue('--anim-dir') || process.env.MOTION_ANIM_DIR || '';
const ANIM_DIR = ANIM_ARG ? path.resolve(ANIM_ARG) : '';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.bvh': 'text/plain; charset=utf-8',
  '.vrma': 'application/octet-stream',
  '.vrm': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const MODEL_EXTS = new Set(['.vrm', '.glb', '.gltf']);
const MOTION_EXTS = new Set(['.bvh', '.vrma', '.glb', '.gltf', '.fbx']);

function safeJoin(base, rel) {
  const resolvedBase = path.resolve(base);
  const p = path.resolve(resolvedBase, '.' + path.sep + rel);
  return p === resolvedBase || p.startsWith(resolvedBase + path.sep) ? p : null;
}

function listFiles(dir, exts) {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && exts.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
}

function sendJson(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function sendFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found: ' + path.basename(file));
      return;
    }
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad request');
      return;
    }
    if (pathname === '/api/list') {
      const which = url.searchParams.get('dir') || 'models';
      const dir = safeJoin(ASSETS, which);
      const exts = which.startsWith('models') ? MODEL_EXTS : MOTION_EXTS;
      sendJson(res, { dir: which, files: dir ? listFiles(dir, exts) : [] });
      return;
    }

    if (pathname === '/api/animations') {
      const exists = ANIM_DIR && fs.existsSync(ANIM_DIR);
      sendJson(res, { dir: exists ? ANIM_DIR : '', files: exists ? listFiles(ANIM_DIR, MOTION_EXTS) : [] });
      return;
    }

    if (pathname.startsWith('/anim/')) {
      const file = ANIM_DIR ? safeJoin(ANIM_DIR, pathname.slice('/anim/'.length)) : null;
      if (!file) { res.writeHead(404); res.end('No --anim-dir configured'); return; }
      sendFile(res, file);
      return;
    }

    if (pathname === '/' || pathname === '/index.html') { sendFile(res, path.join(HERE, 'index.html')); return; }

    // App assets (/stage/..., /models/..., /motions/..., /custom_motions/...)
    const assetFile = safeJoin(ASSETS, pathname);
    if (assetFile && fs.existsSync(assetFile) && fs.statSync(assetFile).isFile()) { sendFile(res, assetFile); return; }

    // Viewer's own files (/viewer.js, /lib/OrbitControls.js)
    const viewerFile = safeJoin(HERE, pathname);
    if (viewerFile && fs.existsSync(viewerFile) && fs.statSync(viewerFile).isFile()) { sendFile(res, viewerFile); return; }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found: ' + pathname);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Server error: ' + String(err && err.message || err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`SoraMate Motion Viewer -> http://127.0.0.1:${PORT}/`);
  if (ANIM_DIR) console.log(`Animation folder: ${ANIM_DIR}`);
  else console.log('Tip: pass --anim-dir "<folder>" to list .bvh/.vrma/.glb/.fbx files from a folder in the dropdown.');
});
