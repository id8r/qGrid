// scripts/geocode.js
// Node script: reads .cache/cameras_raw.json and geocodes each camera using MAPPLS_GEOCODE_KEY
// Usage: MAPPLS_GEOCODE_KEY=your_key node scripts/geocode.js

const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const RAW_FILE = path.join(CACHE_DIR, 'cameras_raw.json');
const OUT_FILE = path.join(CACHE_DIR, 'cameras_geocoded.geojson');
const CACHE_FILE = path.join(CACHE_DIR, 'geocode_cache.json');
const MAPPLS_KEY = process.env.MAPPLS_GEOCODE_KEY;

if (!MAPPLS_KEY) {
  console.error('Set MAPPLS_GEOCODE_KEY in environment before running this script.');
  process.exit(1);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  if (!fs.existsSync(RAW_FILE)) {
    console.error('Run scripts/fetch-cameras.js first to create', RAW_FILE);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(RAW_FILE, 'utf-8'));
  const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8')) : {};

  const results = [];
  const RATE_DELAY_MS = 210; // ~5 req/s

  for (let i = 0; i < raw.length; i++) {
    const row = raw[i];
    const q = (row.camera_name || row.name || row.location || row.junction || '').trim();
    if (!q) {
      results.push({ id: row.id, ok: false, reason: 'no label' });
      continue;
    }
    if (cache[q]) {
      results.push({ id: row.id, ok: true, cached: true });
      continue;
    }

    const url = `https://apis.mapmyindia.com/advancedmaps/v1/${MAPPLS_KEY}/geo_code?addr=${encodeURIComponent(q)}`;
    try {
      const r = await fetch(url);
      if (!r.ok) {
        results.push({ id: row.id, ok: false, reason: 'http ' + r.status });
        await sleep(RATE_DELAY_MS);
        continue;
      }
      const d = await r.json();
      cache[q] = d;
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
      results.push({ id: row.id, ok: true });
    } catch (err) {
      results.push({ id: row.id, ok: false, reason: String(err) });
    }
    await sleep(RATE_DELAY_MS);
  }

  // Build geojson
  const features = raw.map((row) => {
    const q = (row.camera_name || row.name || row.location || row.junction || '').trim();
    const candidate = cache[q];
    let lat = null, lng = null;
    if (candidate && candidate[0] && candidate[0].latitude && candidate[0].longitude) {
      lat = parseFloat(candidate[0].latitude);
      lng = parseFloat(candidate[0].longitude);
    }
    return {
      type: 'Feature',
      properties: { id: row.id, name: row.camera_name || row.name || row.location || null, raw: row },
      geometry: lat && lng ? { type: 'Point', coordinates: [lng, lat] } : null
    };
  });

  const geojson = { type: 'FeatureCollection', features };
  fs.writeFileSync(OUT_FILE, JSON.stringify(geojson, null, 2), 'utf-8');
  console.log('Wrote', OUT_FILE);
})();
