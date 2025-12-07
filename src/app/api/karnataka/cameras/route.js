// src/app/api/karnataka/cameras/route.js
// Proxies the Karnataka OGD CCTV dataset, caches server-side to .cache/cameras_raw.json
import fs from 'fs';
import path from 'path';
import fetch from 'node-fetch';
import { NextResponse } from 'next/server';
import { readFileSync, writeFileSync, existsSync } from 'fs';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'cameras_raw.json');
const SAMPLE_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b'; // sample provided in request

async function fetchAllRows() {
  // Fetch the dataset with limit and offset paging
  const base = 'https://karnataka.data.gov.in/resource/cctv-camera-0.json';
  let rows = [];
  let limit = 1000;
  let offset = 0;
  while (true) {
    const url = `${base}?$limit=${limit}&$offset=${offset}&$$app_token=${SAMPLE_KEY}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OGD fetch failed ${res.status}`);
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows = rows.concat(page);
    offset += page.length;
    if (page.length < limit) break;
  }
  return rows;
}

function normalizeRow(row, idx) {
  // Normalize into { id, name, junction, source, raw, lat?, lng? }
  const id = row.id || row.identifier || `ogd-${idx}`;
  const name = row.camera_name || row.name || row.label || row.location || null;
  const junction = row.junction || null;
  const source = 'karnataka.ogd';
  const raw = row;
  const lat = row.latitude || row.lat || (row.geolocation && row.geolocation.coordinates ? parseFloat(row.geolocation.coordinates[1]) : null);
  const lng = row.longitude || row.lon || (row.geolocation && row.geolocation.coordinates ? parseFloat(row.geolocation.coordinates[0]) : null);
  return { id, name, junction, source, raw, lat: lat ? parseFloat(lat) : null, lng: lng ? parseFloat(lng) : null };
}

export async function GET() {
  try {
    if (!existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

    // If cache exists and is fresh (TTL 24h) then serve
    if (existsSync(CACHE_FILE)) {
      const s = fs.statSync(CACHE_FILE);
      const age = Date.now() - s.mtimeMs;
      const TTL = 1000 * 60 * 60 * 24; // 24h
      if (age < TTL) {
        const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return NextResponse.json(parsed);
      }
    }

    // Otherwise fetch and write
    const rows = await fetchAllRows();
    const normalized = rows.map((r, i) => normalizeRow(r, i));
    fs.writeFileSync(CACHE_FILE, JSON.stringify(normalized, null, 2), 'utf-8');

    return NextResponse.json(normalized);
  } catch (err) {
    console.error('karnataka/cameras error', err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
