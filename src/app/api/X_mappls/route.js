/* src/app/api/mappls/search/route.js | RouteEye - Professional Traffic Intelligence | Sree | 07 Dec 2025 /
import { NextResponse } from 'next/server';

/**
 * Server-side proxy for Mappls Search API.
 * - Use MAPPLS_SEARCH_KEY in server environment (do NOT prefix NEXT_PUBLIC_).
 * - Accepts: GET /api/mappls/search?query=...&limit=6
 * - Returns: normalized JSON array: [{ label, lat, lng, raw }, ...]
 *
 * Why server-side:
 * - Avoids Mappls referer/whitelist 412 issues (server->server has no browser referer).
 * - Keeps the search key secret and allows rate-limiting / caching later.
 */

export async function GET(req) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get('query') || '';
    const limit = url.searchParams.get('limit') || '6';

    if (!q || q.trim().length < 1) {
      return NextResponse.json({ results: [] });
    }

    const MAPPLS_SEARCH_KEY = process.env.MAPPLS_SEARCH_KEY;
    if (!MAPPLS_SEARCH_KEY) {
      return NextResponse.json({ error: 'MAPPLS_SEARCH_KEY not configured on server' }, { status: 500 });
    }

    // Mappls Search endpoint (server-to-server). We use access_token param per docs.
    const mapplsUrl = `https://apis.mappls.com/advancedmaps/v1/search?query=${encodeURIComponent(
      q
    )}&access_token=${encodeURIComponent(MAPPLS_SEARCH_KEY)}&type=place&limit=${encodeURIComponent(limit)}`;

    const r = await fetch(mapplsUrl, { method: 'GET' });

    if (!r.ok) {
      const text = await r.text().catch(() => '');
      // pass status and text for debugging in dev; in prod we might hide details.
      return NextResponse.json({ error: `Mappls search failed (${r.status})`, detail: text }, { status: r.status });
    }

    const data = await r.json();

    // Normalize known shapes into { label, lat, lng, raw }
    const items = [];

    if (Array.isArray(data?.results) && data.results.length) {
      for (const rItem of data.results) {
        let label = rItem.place_name || rItem.name || rItem.label || JSON.stringify(rItem);
        let lat = null,
          lng = null;
        if (rItem.geometry) {
          if (Array.isArray(rItem.geometry.coordinates)) {
            lng = rItem.geometry.coordinates[0];
            lat = rItem.geometry.coordinates[1];
          } else {
            lat = rItem.geometry.lat || rItem.geometry.latitude || null;
            lng = rItem.geometry.lng || rItem.geometry.lon || rItem.geometry.longitude || null;
          }
        } else if (rItem.lat && rItem.lon) {
          lat = rItem.lat;
          lng = rItem.lon;
        }
        if (lat !== null && lng !== null) {
          items.push({ label, lat, lng, raw: rItem });
        }
      }
    } else if (Array.isArray(data)) {
      for (const rItem of data) {
        let label = rItem.place_name || rItem.name || rItem.label || JSON.stringify(rItem);
        let lat = null,
          lng = null;
        if (rItem.geometry && Array.isArray(rItem.geometry.coordinates)) {
          lng = rItem.geometry.coordinates[0];
          lat = rItem.geometry.coordinates[1];
        }
        if (lat !== null && lng !== null) {
          items.push({ label, lat, lng, raw: rItem });
        }
      }
    } else if (data?.features && Array.isArray(data.features)) {
      for (const f of data.features) {
        const label = f.properties?.label || f.properties?.name || f.place_name || JSON.stringify(f.properties || {});
        if (f.geometry && f.geometry.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
          const lng = f.geometry.coordinates[0];
          const lat = f.geometry.coordinates[1];
          items.push({ label, lat, lng, raw: f });
        }
      }
    }

    return NextResponse.json({ results: items });
  } catch (err) {
    console.error('Server search proxy error', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
/* - - - - - - - - - - - - - - - - */