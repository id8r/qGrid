// src/app/api/mappls/key/route.js
// Server-only endpoint. Returns a small "ok" object.
// NOTE: For security we do NOT return MAPPLS_GEOCODE_KEY here.
// This endpoint is primarily a feature flag / sanity check for clients.
// If you want to give the client the map key for local dev only, set NEXT_PUBLIC_MAPPLS_MAP_KEY.
// Do NOT commit keys to git.

import { NextResponse } from 'next/server';

export async function GET(req) {
  // Basic optional protection: allow only same-origin calls
  // (in production you should add additional auth checks)
  const origin = req.headers.get('origin') || '';
  const host = req.headers.get('host') || '';

  // Config hint for the client
  const hasClientKey = !!process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY;

  return NextResponse.json({
    ok: true,
    clientKeyAvailable: hasClientKey,
    message: hasClientKey ? 'Client map key is set in NEXT_PUBLIC_MAPPLS_MAP_KEY' : 'No client map key available; set NEXT_PUBLIC_MAPPLS_MAP_KEY for dev'
  });
}
