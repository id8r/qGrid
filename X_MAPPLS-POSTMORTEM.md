# Mappls Integration — Postmortem (short)

**Scope:** Replace existing OSM / Map code with Mappls (MapmyIndia) JS SDK, add cameras + routes, and ensure Next.js build-safe client-only usage.

**Duration:** ~7 hours of debugging + fixes.

---

## Summary — What broke (root causes)

1. **Wrong Map global & constructor usage**
   - Code used `Mappls` / `window.Mappls` and/or `new Mappls.Map({...})`.
   - **Correct**: Mappls SDK exposes a lowercase global: `window.mappls`.
   - **Constructor must be** `new mappls.Map("containerId", options)` (container *ID string* as first positional arg).
   - Passing an object `{ container: 'id', ... }` or wrong capitalization silently fails.

2. **Wrong SDK loader URL / key type**
   - Several loader URLs were tried (`sdk.mappls.com/map/sdk/web` vs `apis.mappls.com/advancedmaps/api/<KEY>/map_sdk`).
   - Mappls has different endpoints and keys; only **Web Map SDK keys** (Map SDK / REST Map SDK keyed for web) will load the browser SDK endpoint you used.
   - Using the wrong key type yields `412 / 401` from Mappls (precondition/auth layer).

3. **Domain whitelisting & local LAN testing**
   - Mappls enforces strict Referer/origin checks. LAN IPs (`192.168.x.x`) are unreliable and often blocked even if listed.
   - Working domains: Vercel preview or properly whitelisted public domain.
   - Local `localhost` sometimes works for dev, but LAN IPs usually do not.

4. **Server-side vs client-side code**
   - Some SDK loading and `document`/`window` usage happened in server-side code (Next.js server build), producing build/runtime errors.
   - Fix: ensure all SDK usage and DOM access are inside client-only modules (`"use client"` or inside `useEffect`).

5. **Multiple moving parts (geocode / cameras / scripts)**
   - Geocode needed a server key (`MAPPLS_GEOCODE_KEY`) — keep server-only.
   - Scripts for fetching OGD/OGD proxy must live outside `src/` (root `scripts/`), not bundled into Next build.
   - Caching and rate-limiting for geocoding must be server-side.

---

## What actually fixed it (what we changed)

1. **Loader URL + Key**
   - Switched to the working loader URL:
     ```
     https://apis.mappls.com/advancedmaps/api/<KEY>/map_sdk?layer=vector&v=3.0
     ```
   - Used the **FxNewMapSDKAPIKey** (the Web Map SDK key that was properly provisioned and whitelisted). Put it into:
     ```
     NEXT_PUBLIC_MAPPLS_MAP_KEY=d5121b03...
     ```

2. **Strict constructor + correct global**
   - Replaced all instantiation with:
     ```js
     // client-only code
     new mappls.Map("containerId", {
       center: { lat, lng },
       zoom: ...
     });
     ```
   - Ensured `window.mappls` checks after script load and only then instantiate.

3. **Client-only script injection**
   - Load SDK with a client-only script injection (inside `useEffect` or static test HTML). Example:
     ```js
     const s = document.createElement('script');
     s.src = `https://apis.mappls.com/advancedmaps/api/${KEY}/map_sdk?layer=vector&v=3.0`;
     document.head.appendChild(s);
     s.onload = () => { /* new mappls.Map(...) */ }
     ```
   - Ensured all DOM operations are in `"use client"` components.

4. **Minimal, reproducible test pages**
   - Added `public/map-test.html` — static test you can copy/paste the key into and validate instantly.
   - Added `src/app/map-test/page.js` (App Router) that uses the same loader and a tiny `MapplsClientMap` component for integration testing.

5. **Debug & validation**
   - Used `curl -i -H "Referer: https://qgrid.init8.in/" "<loader-url>"` to confirm server responses (`200` vs `412/401`).
   - Observed Network tab: successful `map_sdk` (200) and subsequent `pbf` tile loads → map renders.

---

## Acceptance checklist (how we validate)

- [ ] `public/map-test.html` with working key loads and displays a Mappls map.
- [ ] `/map-test` Next page loads map client-side; `window.mappls` exists.
- [ ] No server-side DOM usage: `next build` succeeds without `document is not defined`.
- [ ] SDK GET for `map_sdk` returns `200` (not `412`/`401`) in browser.
- [ ] Cameras endpoint and geocode scripts are server-side and protected (if used).
- [ ] Keys: `NEXT_PUBLIC_MAPPLS_MAP_KEY` allowed for client; `MAPPLS_GEOCODE_KEY` kept server-only.

---

## Notes & gotchas for future work

- **Never** rely on LAN IP whitelisting — use Vercel preview or a public domain/ngrok for reliable Mappls behavior.
- **Do not** commit secrets. `.env.local` only, and server keys should not have `NEXT_PUBLIC_` prefix.
- Mappls has several key types that look similar in the dashboard; when in doubt **regenerate a Web JS (Map SDK) key** and test quickly with `public/map-test.html`.
- Keep SDK loader URL consistent with the key type. If `sdk.mappls.com` fails, try `apis.mappls.com/advancedmaps/api/<KEY>/map_sdk?...`.
- Use `@turf/turf` for spatial queries (point-to-line distance) when computing cameras on route.
- Cluster on the client using Mappls addSource/addLayer (Mapbox-like API) if the SDK supports it; otherwise fallback to DOM markers.

---

## Quick recovery steps (if map goes dark again)

1. Validate the map SDK loader `curl` with the Referer header.
2. Confirm the key type in Mappls dashboard is **Map SDK — Web**.
3. Confirm domain(s) are whitelisted exactly (protocol and host).
4. Test using `public/map-test.html` before diving into Next app changes.
