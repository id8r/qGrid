// scripts/fetch-cameras.js
// Node script: fetches the Karnataka OGD CCTV dataset and writes .cache/cameras_raw.json
// Usage: node scripts/fetch-cameras.js

const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const OUT_FILE = path.join(CACHE_DIR, 'cameras_raw.json');
const SAMPLE_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';

async function fetchAllRows() {
  const base = 'https://karnataka.data.gov.in/resource/cctv-camera-0.json';
  let rows = [];
  let limit = 1000;
  let offset = 0;
  while (true) {
    const url = `${base}?$limit=${limit}&$offset=${offset}&$$app_token=${SAMPLE_KEY}`;
    console.log('Fetching', url);
    const res = await fetch(url);
    if (!res.ok) throw new Error('OGD fetch failed ' + res.status);
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows = rows.concat(page);
    offset += page.length;
    if (page.length < limit) break;
  }
  return rows;
}

(async () => {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const rows = await fetchAllRows();
    fs.writeFileSync(OUT_FILE, JSON.stringify(rows, null, 2), 'utf-8');
    console.log('Wrote', OUT_FILE, 'rows:', rows.length);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
