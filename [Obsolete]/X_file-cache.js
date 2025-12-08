// src/lib/file-cache.js
// Small server-side file cache helper
import fs from 'fs';
import path from 'path';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');

export function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
}

export function readCache(name) {
  ensureCacheDir();
  const p = path.join(CACHE_DIR, name);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch (e) { return null; }
}

export function writeCache(name, obj) {
  ensureCacheDir();
  const p = path.join(CACHE_DIR, name);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2), 'utf-8');
}
