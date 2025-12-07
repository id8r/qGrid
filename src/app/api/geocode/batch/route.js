// src/app/api/geocode/batch/route.js
// Server-only: batch geocodes cached cameras_raw.json using MAPPLS_GEOCODE_KEY
// Writes .cache/cameras_geocoded.geojson and returns summary
import fs from 'fs';
import path from 'path';
import fetch from 'node-fetch';
import { NextResponse } from 'next/server';
import { fileURLToPath } from 'url';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const RAW_FILE = path.join(CACHE_DIR, 'cameras_raw.json');
const OUT_FILE = path.join(CACHE_DIR, 'cameras_geocoded.geojson');
const MAPPLS_KEY = process.env.MAPPLS_GEOCODE_KEY;

if (!MAPPLS_KEY) {
  console.warn('MAPPLS_GEOCODE_KEY is not set — /api/geocode/batch requires this env var.');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

export async function POST(req) {
  // Only allow server-side or internal calls (in production add auth)
  try {
    if (!MAPPLS_KEY) {
      return NextResponse.json({ ok: false, error: 'MAPPLS_GEOCODE_KEY missing on server' }, { status: 500 });
    }
    if (!fs.existsSync(RAW_FILE)) {
      return NextResponse.json({ ok: false, error: 'No cameras_raw.json cache. Run scripts/fetch-cameras.js first.' }, { status: 400 });
    }
    const raw = JSON.parse(fs.readFileSync(RAW_FILE, 'utf-8'));
    const results = [];
    const cacheFile = path.join(CACHE_DIR, 'geocode_cache.json');
    const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf-8')) : {};

    // Rate limiting plan: 5 requests / second
    const RATE_DELAY_MS = 210; // ~5 req/s

    for (let i = 0; i < raw.length; i++) {
      const row = raw[i];
      const q = (row.name || row.junction || row.raw?.location || '').trim();
      if (!q) {
        results.push({ id: row.id, ok: false, reason: 'no label' });
        continue;
      }
      if (cache[q]) {
        results.push({ id: row.id, ok: true, geocoded: cache[q] });
        continue;
      }

      // Query Mappls geocode (forward geocoding)
      const url = `https://apis.mapmyindia.com/advancedmaps/v1/${MAPPLS_KEY}/geo_code?addr=${encodeURIComponent(q)}`;
      let success = false;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          results.push({ id: row.id, ok: false, reason: `http ${res.status}` });
          await sleep(RATE_DELAY_MS);
          continue;
        }
        const data = await res.json();
        // Mappls response: check for results array
        const candidate = data && (data.results || data);
        cache[q] = candidate;
        fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2), 'utf-8');
        results.push({ id: row.id, ok: true, geocoded: candidate });
      } catch (err) {
        results.push({ id: row.id, ok: false, reason: String(err) });
      }
      await sleep(RATE_DELAY_MS);
    }

    // Build GeoJSON
    const features = [];
    raw.forEach((row) => {
      const q = (row.name || row.junction || row.raw?.location || '').trim();
      const candidate = cache[q];
      let lat = null, lng = null;
      if (candidate) {
        // Mappls result: try to safely extract lat/lon
        if (candidate[0] && candidate[0].latitude && candidate[0].longitude) {
          lat = parseFloat(candidate[0].latitude);
          lng = parseFloat(candidate[0].longitude);
        } else if (candidate.latitude && candidate.longitude) {
          lat = parseFloat(candidate.latitude);
          lng = parseFloat(candidate.longitude);
        }
      }
      const feature = {
        type: 'Feature',
        properties: {
          id: row.id,
          name: row.name,
          junction: row.junction,
          source: row.source,
          raw: row.raw
        },
        geometry: lat && lng ? { type: 'Point', coordinates: [lng, lat] } : null
      };
      features.push(feature);
    });

    const geojson = { type: 'FeatureCollection', features };
    fs.writeFileSync(OUT_FILE, JSON.stringify(geojson, null, 2), 'utf-8');

    return NextResponse.json({ ok: true, out: OUT_FILE, summary: { total: raw.length, geocoded: features.filter(f => f.geometry).length } });
  } catch (err) {
    console.error('geocode/batch error', err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
