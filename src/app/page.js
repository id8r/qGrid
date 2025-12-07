// pages/index.js — RouteEye PoC — single-file Next.js (pages router) — Sree — 2025-12-07

"client-only"

import React, { useEffect, useRef, useState } from 'react';

/*
  Quick notes:
  - If you want Google Maps, set window.GOOGLE_MAPS_API_KEY (or paste key in UI).
  - Otherwise the app loads Leaflet + OpenStreetMap automatically.
  - Sample cameras live in /public/cameras.json (provided below).
  - Uses distance-to-line utilities inspired by your camera-utils.js. :contentReference[oaicite:1]{index=1}
*/

const DEFAULT_BUFFER = 100; // meters

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (d) => (d * Math.PI) / 180;
  const φ1 = toRad(lat1), φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);
  const a = Math.sin(Δφ/2)**2 + Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Distance from point to line segment (lat,lon coords)
function distanceToSegment(lat, lon, lat1, lon1, lat2, lon2) {
  const d1 = haversineMeters(lat, lon, lat1, lon1);
  const d2 = haversineMeters(lat, lon, lat2, lon2);
  const segment = haversineMeters(lat1, lon1, lat2, lon2);
  if (segment === 0) return d1;
  // project in lat/lon space (approx, OK for city scale)
  const dx = lon2 - lon1;
  const dy = lat2 - lat1;
  const t = Math.max(0, Math.min(1, ((lon - lon1) * dx + (lat - lat1) * dy) / (dx*dx + dy*dy)));
  const projLat = lat1 + t * dy;
  const projLon = lon1 + t * dx;
  return haversineMeters(lat, lon, projLat, projLon);
}

function getCamerasNearRoute(cameras, polyline, bufferMeters = DEFAULT_BUFFER) {
  const matched = [];
  for (const cam of cameras) {
    // cam: { id, lat, lon, stream_url, label }
    let minD = Infinity, idx = 0;
    for (let i = 0; i < polyline.length - 1; i++) {
      const [lng1, lat1] = polyline[i];
      const [lng2, lat2] = polyline[i + 1];
      const d = distanceToSegment(cam.lat, cam.lon, lat1, lng1, lat2, lng2);
      if (d < minD) { minD = d; idx = i; }
    }
    if (minD <= bufferMeters) {
      matched.push({ ...cam, distance: Math.round(minD), routeIndex: idx });
    }
  }
  // dedupe by id or lat/lon
  const seen = new Map();
  const deduped = [];
  for (const m of matched.sort((a,b) => a.routeIndex - b.routeIndex || a.distance - b.distance)) {
    const key = m.id ?? `${m.lat}:${m.lon}`;
    if (!seen.has(key)) { seen.set(key, true); deduped.push(m); }
  }
  return deduped;
}

// Simple helper to generate alternate "routes" (PoC)
// Takes origin [lat,lng] and dest [lat,lng] and returns array of polylines ([[lng,lat],...])
function generateRouteOptions(origin, dest) {
  // Straight line:
  const o = [origin.lng, origin.lat];
  const d = [dest.lng, dest.lat];
  const straight = [o, d];

  // Two alternates: small perpendicular offsets to the line at 25% & 75%
  function offsetPolyline(factor) {
    const lat = origin.lat + (dest.lat - origin.lat) * factor;
    const lng = origin.lng + (dest.lng - origin.lng) * factor;
    // compute small perpendicular in degrees — scale tuned for small distances
    const perpLat = (dest.lng - origin.lng) * 0.0008;
    const perpLng = -(dest.lat - origin.lat) * 0.0008;
    return [o, [lng + perpLng, lat + perpLat], d];
  }

  return [straight, offsetPolyline(0.25), offsetPolyline(0.75)];
}

export default function IndexPage() {
  const mapRef = useRef(null);
  const leafletRef = useRef(null);
  const googleMapRef = useRef(null);
  const [usingGoogle, setUsingGoogle] = useState(false);
  const [gmKey, setGmKey] = useState(window.GOOGLE_MAPS_API_KEY || '');
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [routeOptions, setRouteOptions] = useState([]); // array of polylines (lng,lat pairs)
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [cameras, setCameras] = useState([]);
  const [bufferMeters, setBufferMeters] = useState(DEFAULT_BUFFER);
  const [foundCams, setFoundCams] = useState([]);
  const [loadingCams, setLoadingCams] = useState(false);

  // load cameras sample
  useEffect(() => {
    fetch('/cameras.json').then(r => r.json()).then(j => setCameras(j || [])).catch(e => {
      console.warn('Failed load cameras.json', e);
      setCameras([]);
    });
  }, []);

  // init map (Google if key present & user chooses, else Leaflet)
  useEffect(() => {
    const tryInit = async () => {
      // ask for user location
      try {
        const pos = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 });
        });
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setOrigin(p);
        // init map view
      } catch (e) {
        // fallback default
        setOrigin({ lat: 12.9716, lng: 77.5946 });
      }
    };
    tryInit();
  }, []);

  // whenever origin/destination change, compute route options
  useEffect(() => {
    if (!origin || !destination) return setRouteOptions([]);
    const opts = generateRouteOptions(origin, destination);
    setRouteOptions(opts);
    setSelectedRouteIdx(0);
  }, [origin, destination]);

  // whenever selected route or buffer changes, compute cameras near route
  useEffect(() => {
    if (!routeOptions || !routeOptions[selectedRouteIdx]) { setFoundCams([]); return; }
    setLoadingCams(true);
    const route = routeOptions[selectedRouteIdx].map(([lng,lat]) => [lng,lat]);
    // Map cameras to expected shape {id,lat,lon,stream_url,label}
    const matched = getCamerasNearRoute(cameras.map(c => ({ id: c.id, lat: c.lat, lon: c.lon, stream_url: c.stream_url, label: c.label })), route, Number(bufferMeters));
    setFoundCams(matched);
    setLoadingCams(false);
  }, [routeOptions, selectedRouteIdx, bufferMeters, cameras]);

  // helpers to ensure map objects are shown
  useEffect(() => {
    // If using Google Maps: lazy load script if key present and user toggles it.
    if (usingGoogle && gmKey && !window.google) {
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(gmKey)}&libraries=places`;
      s.async = true;
      s.onload = () => { console.info('Google Maps loaded'); renderMap(); };
      s.onerror = () => { alert('Google Maps failed to load with provided key — falling back to Leaflet'); setUsingGoogle(false); };
      document.head.appendChild(s);
    } else {
      renderMap();
    }

    function renderMap() {
      // Clear old map
      if (leafletRef.current) {
        try { leafletRef.current.remove(); } catch(e){}
        leafletRef.current = null;
      }
      if (googleMapRef.current) {
        googleMapRef.current = null;
      }

      const container = document.getElementById('map');
      container.innerHTML = '';

      if (usingGoogle && window.google && origin) {
        // Google Maps render
        const map = new window.google.maps.Map(container, { center: origin, zoom: 13 });
        googleMapRef.current = map;
        // origin marker
        new window.google.maps.Marker({ position: origin, map, title: 'Origin' });
        if (destination) {
          new window.google.maps.Marker({ position: destination, map, title: 'Destination' });
        }
        // draw routes
        for (let i = 0; i < routeOptions.length; i++) {
          const poly = routeOptions[i].map(([lng, lat]) => ({ lat, lng }));
          const path = new window.google.maps.Polyline({
            path: poly,
            geodesic: true,
            strokeColor: i === selectedRouteIdx ? '#0ea5a4' : '#9ca3af',
            strokeOpacity: 0.9,
            strokeWeight: i === selectedRouteIdx ? 5 : 3,
            map,
          });
        }
        // click to set destination
        map.addListener('click', (e) => {
          setDestination({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
        return;
      }

      // Leaflet fallback
      const L = window.L;
      if (!L) {
        // lazy load leaflet css + script
        if (!document.getElementById('leaflet-css')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.id = 'leaflet-css';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(link);
        }
        if (!document.getElementById('leaflet-js')) {
          const s = document.createElement('script');
          s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
          s.id = 'leaflet-js';
          s.onload = () => renderMap();
          document.head.appendChild(s);
          return;
        }
      }
      // now safe to init
      const map = (window.L || {}).map ? window.L.map(container).setView([origin.lat, origin.lng], 13) : null;
      if (!map) return;
      leafletRef.current = map;
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      const originMarker = window.L.circleMarker([origin.lat, origin.lng], { radius: 6, color: '#10b981', fill: true }).addTo(map).bindPopup('Origin');
      if (destination) {
        window.L.circleMarker([destination.lat, destination.lng], { radius: 6, color: '#ef4444', fill: true }).addTo(map).bindPopup('Destination');
      }
      // draw route polylines
      for (let i = 0; i < routeOptions.length; i++) {
        const latlngs = routeOptions[i].map(([lng, lat]) => [lat, lng]);
        window.L.polyline(latlngs, { color: i === selectedRouteIdx ? '#0ea5a4' : '#9ca3af', weight: i === selectedRouteIdx ? 5 : 3 }).addTo(map);
      }
      map.on('click', (e) => {
        setDestination({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
    }

  }, [usingGoogle, gmKey, origin, destination, routeOptions, selectedRouteIdx]);

  // Open grouped cameras in new tab
  const handleCreateGroup = () => {
    if (!foundCams || !foundCams.length) {
      alert('No cameras found to group.');
      return;
    }
    // Create a new window and write a minimal player HTML with embedded cameras JSON
    const w = window.open('', '_blank');
    if (!w) { alert('Popup blocked. Allow popups and try again.'); return; }
    const camerasPayload = JSON.stringify(foundCams, null, 2);
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>RouteEye — Camera Group</title>
      <style>
        body{margin:0;font-family:Inter,-apple-system,system-ui,Segoe UI,Roboto,"Helvetica Neue",Arial}
        .top{padding:12px;background:#0f172a;color:white;display:flex;align-items:center;justify-content:space-between}
        .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px;padding:10px}
        .tile{background:#111827;color:white;border-radius:6px;padding:6px;position:relative}
        video{width:100%;height:180px;object-fit:cover;background:#000;border-radius:4px}
        .meta{display:flex;align-items:center;justify-content:space-between;margin-top:6px;font-size:13px}
        button{padding:6px 8px;border-radius:6px;border:none;background:#0ea5a4;color:#012;cursor:pointer}
      </style>
    </head><body>
      <div class="top"><div><strong>Camera Group</strong> — ${foundCams.length} cameras</div><div><button id="close">Close</button></div></div>
      <div id="grid" class="grid"></div>
      <script>
        const cams = ${camerasPayload};
        const grid = document.getElementById('grid');
        function makeTile(cam) {
          const wrap = document.createElement('div'); wrap.className='tile';
          const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.autoplay = true; video.controls = false;
          video.setAttribute('loading','lazy');
          // set source - stream_url or sample
          const src = cam.stream_url || cam.hls || '';
          if(src.endsWith('.m3u8') || src.includes('youtube') || src.includes('http')) {
            // try to use <video> with CORS; if incompatible, show placeholder
            const source = document.createElement('source'); source.src = src; video.appendChild(source);
            video.onerror = () => { showPlaceholder(wrap, cam); };
          } else {
            showPlaceholder(wrap, cam);
          }
          wrap.appendChild(video);
          const meta = document.createElement('div'); meta.className='meta';
          meta.innerHTML = '<div><strong>'+cam.id+'</strong><div style="font-size:12px;color:#cbd5e1">dist: '+(cam.distance||'—')+'m</div></div>';
          const controls = document.createElement('div');
          const fs = document.createElement('button'); fs.innerText='Full'; fs.onclick = () => {
            if (video.requestFullscreen) video.requestFullscreen();
            else window.open(src,'_blank');
          };
          const mute = document.createElement('button'); mute.innerText='Mute'; mute.onclick = () => { video.muted = !video.muted; mute.innerText = video.muted ? 'Unmute' : 'Mute'; };
          const refresh = document.createElement('button'); refresh.innerText='Refresh'; refresh.onclick = () => { try { video.load(); video.play().catch(()=>{}); } catch(e){} };
          const remove = document.createElement('button'); remove.innerText='Remove'; remove.onclick = () => { wrap.remove(); };
          const push = document.createElement('button'); push.innerText='Push'; push.onclick = () => {
            // simulated cast: open a new window with just the stream
            const win = window.open('', '_blank');
            win.document.write('<video src="'+(src||'')+'" autoplay playsinline controls style="width:100vw;height:100vh;object-fit:contain;background:black"></video>');
          };
          controls.appendChild(fs); controls.appendChild(mute); controls.appendChild(refresh); controls.appendChild(remove); controls.appendChild(push);
          meta.appendChild(controls);
          wrap.appendChild(meta);
          return wrap;
        }
        function showPlaceholder(wrap, cam) {
          if (wrap.querySelector('video')) wrap.removeChild(wrap.querySelector('video'));
          const ph = document.createElement('div'); ph.style.height='180px'; ph.style.display='flex';ph.style.alignItems='center';ph.style.justifyContent='center';ph.style.background='#334155';ph.innerText='Stream unavailable';
          wrap.insertBefore(ph, wrap.firstChild || null);
        }
        cams.forEach(c=>grid.appendChild(makeTile(c)));
        document.getElementById('close').onclick = () => window.close();
      </script>
    </body></html>`;
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto p-4">
        <h1 className="text-2xl font-bold mb-2">RouteEye — Camera Along Route PoC</h1>
        <p className="text-sm text-slate-600 mb-4">Defaults origin to your location. Click map to pick destination or paste lat,lng below. Use Google Maps by pasting a key, or use the Leaflet fallback.</p>

        <div className="mb-3 flex gap-3">
          <div className="flex gap-2 items-center">
            <label className="text-sm">Google Maps key (optional):</label>
            <input value={gmKey} onChange={(e)=>setGmKey(e.target.value)} className="border px-2 py-1 rounded" placeholder="Paste key to use Google Maps" />
            <button onClick={()=>setUsingGoogle(v=>!v)} className="bg-blue-600 text-white px-3 py-1 rounded">{usingGoogle ? 'Disable Google' : 'Use Google'}</button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2">
            <div id="map" style={{ height: 520, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }} />
          </div>

          <aside className="bg-white p-3 rounded shadow">
            <div>
              <div className="mb-2"><strong>Origin</strong></div>
              <div className="text-sm text-slate-700 mb-3">{origin ? `${origin.lat.toFixed(5)}, ${origin.lng.toFixed(5)}` : 'locating...'}</div>

              <div className="mb-2"><strong>Destination</strong></div>
              <div className="flex gap-2 mb-2">
                <input placeholder="lat,lng" className="border px-2 py-1 rounded flex-1" onBlur={(e)=>{
                  const v = e.target.value.trim();
                  if (!v) return;
                  const [lat, lng] = v.split(',').map(s=>parseFloat(s.trim()));
                  if (Number.isFinite(lat) && Number.isFinite(lng)) setDestination({ lat, lng });
                }} />
                <button onClick={()=>{ setDestination(null); setRouteOptions([]); }} className="px-2 py-1 bg-gray-200 rounded">Clear</button>
              </div>

              <div className="mb-2"><strong>Route options</strong></div>
              <div className="space-y-2">
                {routeOptions.length === 0 && <div className="text-sm text-slate-500">Pick a destination to see routes.</div>}
                {routeOptions.map((r,i) => (
                  <div key={i} className={`p-2 rounded cursor-pointer ${i === selectedRouteIdx ? 'bg-teal-50 border border-teal-200' : 'bg-gray-50'}`} onClick={() => setSelectedRouteIdx(i)}>
                    <div className="flex justify-between items-center">
                      <div><strong>Option {i+1}</strong></div>
                      <div className="text-sm text-slate-600">{i === selectedRouteIdx ? 'Selected' : 'Tap to select'}</div>
                    </div>
                    <div className="text-xs text-slate-500">Segments: {routeOptions[i].length}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className="text-sm">Buffer (meters):</label>
                <input type="range" min="25" max="250" value={bufferMeters} onChange={(e)=>setBufferMeters(e.target.value)} />
                <div className="text-sm text-slate-600">{bufferMeters} m</div>
              </div>

              <div className="mt-4">
                <button onClick={()=>{ /* trigger recompute */ setRouteOptions([...routeOptions]); }} className="bg-green-600 text-white px-3 py-1 rounded mr-2">Refresh Cameras</button>
                <button onClick={handleCreateGroup} className="bg-indigo-600 text-white px-3 py-1 rounded">Create Group</button>
              </div>

              <div className="mt-4">
                <div className="text-sm text-slate-700">Found cameras: <strong>{loadingCams ? 'Searching…' : foundCams.length}</strong></div>
                <div className="text-xs text-slate-500 mt-2">List:</div>
                <div style={{ maxHeight: 220, overflow: 'auto' }}>
                  {foundCams.map((c)=>(
                    <div key={c.id || `${c.lat}:${c.lon}`} className="p-2 border-b text-sm">
                      <div className="flex justify-between"><div>{c.label || c.id}</div><div className="text-xs text-slate-500">{c.distance} m</div></div>
                      <div className="text-xs text-slate-400">{c.lat.toFixed(5)}, {c.lon.toFixed(5)}</div>
                    </div>
                  ))}
                  {foundCams.length === 0 && <div className="text-sm text-slate-500 p-2">No cameras in buffer.</div>}
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="mt-4 text-sm text-slate-600">
          <strong>Notes:</strong> Streams may fail due to CORS or vendor restrictions — tiles will show placeholders and you can refresh each stream in the group view.
        </div>
      </div>
    </div>
  );
}

// // src/app/page.js
// 'use client';

// import React from 'react';
// import dynamic from 'next/dynamic';

// // Lazy/import MapplsClientMap without SSR (client-only)
// const MapplsClientMap = dynamic(
//   () => import('../components/MapplsClientMap'),
//   { ssr: false }
// );

// export default function HomePage() {
//   return (
//     <main style={{ width: '100%', height: '100vh' }}>
//       <MapplsClientMap />
//     </main>
//   );
// }


// // /* src/app/page.js | RouteEye - Professional Traffic Intelligence | Sree | 06 Dec 2025 */

// // 'use client';

// // import { useState, useEffect, useRef } from 'react';
// // import dynamic from 'next/dynamic';
// // import { Button } from '@/components/ui/button';
// // import { Input } from '@/components/ui/input';
// // import { Camera, Navigation, ArrowLeftRight, X, MapPin, Eye } from 'lucide-react';

// // const MapView = dynamic(() => import('@/components/MapplsMapView'), {
// //   ssr: false,
// //   loading: () => <div className="w-full h-full bg-slate-100 flex items-center justify-center">Loading Mappls Traffic...</div>
// // });

// // export default function RouteEyePage() {
// //   const [origin, setOrigin] = useState(null);
// //   const [destination, setDestination] = useState(null);
// //   const [routes, setRoutes] = useState([]);
// //   const [selectedRoute, setSelectedRoute] = useState(null);
// //   const [cameras, setCameras] = useState([]);

// //   const [originQuery, setOriginQuery] = useState('');
// //   const [destQuery, setDestQuery] = useState('');
// //   const [originSuggestions, setOriginSuggestions] = useState([]);
// //   const [destSuggestions, setDestSuggestions] = useState([]);
// //   const [showOriginDropdown, setShowOriginDropdown] = useState(false);
// //   const [showDestDropdown, setShowDestDropdown] = useState(false);
// //   const [searchingOrigin, setSearchingOrigin] = useState(false);
// //   const [searchingDest, setSearchingDest] = useState(false);
// //   const [originSelectedIndex, setOriginSelectedIndex] = useState(-1);
// //   const [destSelectedIndex, setDestSelectedIndex] = useState(-1);

// //   const originTimeoutRef = useRef(null);
// //   const destTimeoutRef = useRef(null);
// //   const destInputRef = useRef(null);

// //   /* - - - - - - - - - - - - - - - - */

// //   useEffect(() => {
// //     if (navigator.geolocation) {
// //       navigator.geolocation.getCurrentPosition(
// //         (position) => {
// //           const location = {
// //             lat: position.coords.latitude,
// //             lon: position.coords.longitude,
// //             label: 'Your Current Location'
// //           };
// //           setOrigin(location);
// //           setOriginQuery('Your Current Location');
// //         },
// //         () => {
// //           const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
// //           setOrigin(fallback);
// //           setOriginQuery('Bangalore City Center');
// //         }
// //       );
// //     } else {
// //       const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
// //       setOrigin(fallback);
// //       setOriginQuery('Bangalore City Center');
// //     }


// //     // Auto-focus Destination input on entry for faster flow
// //     if (destInputRef.current) {
// //       destInputRef.current.focus();
// //     }
// //   }, []);

// //   /* - - - - - - - - - - - - - - - - */

// //   const searchLocation = async (query, isOrigin) => {
// //     if (!query.trim() || query.length < 2) {
// //       if (isOrigin) {
// //         setOriginSuggestions([]);
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions([]);
// //         setSearchingDest(false);
// //       }
// //       return;
// //     }

// //     if (isOrigin) setSearchingOrigin(true);
// //     else setSearchingDest(true);

// //     try {
// //       // Switch to Photon (Komoot) for true "type-ahead" autocomplete behavior
// //       // Nominatim requires full words, Photon (ES based) handles partials drastically better
// //       // Use BBOX instead of Point Bias. Point Bias (lat/lon) forces ranking by distance (hiding KIAL because HAL is closer).
// //       // BBOX filters to Bangalore but ranks by Importance (KIAL > HAL).
// //       // bbox format: min_lon,min_lat,max_lon,max_lat
// //       const bbox = '77.3,12.8,77.9,13.5'; // Covers South BLR to Devanahalli (KIAL)
// //       const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&bbox=${bbox}&limit=15`;

// //       const res = await fetch(url);

// //       if (!res.ok) throw new Error('Search failed');

// //       const data = await res.json();

// //       const suggestions = [];
// //       const seen = new Set();

// //       // Photon returns GeoJSON
// //       data.features.forEach(feature => {
// //         const p = feature.properties;
// //         if (!p.name) return; // Skip unnamed features

// //         // Construct readable label from properties
// //         const parts = [p.name, p.street, p.district, p.city, p.state].filter(Boolean);
// //         const label = parts.join(', ');

// //         // Basic deduplication
// //         if (!seen.has(label)) {
// //           seen.add(label);
// //           suggestions.push({
// //             lat: feature.geometry.coordinates[1], // GeoJSON is [lon, lat]
// //             lon: feature.geometry.coordinates[0],
// //             label: label
// //           });
// //         }
// //       });

// //       if (isOrigin) {
// //         setOriginSuggestions(suggestions);
// //         setShowOriginDropdown(suggestions.length > 0);
// //         setOriginSelectedIndex(-1); // Reset index
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions(suggestions);
// //         setShowDestDropdown(suggestions.length > 0);
// //         setDestSelectedIndex(-1); // Reset index
// //         setSearchingDest(false);
// //       }
// //     } catch (err) {
// //       console.error('Search error:', err);
// //       if (isOrigin) {
// //         setOriginSuggestions([]);
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions([]);
// //         setSearchingDest(false);
// //       }
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const handleOriginChange = (e) => {
// //     const value = e.target.value;
// //     setOriginQuery(value);

// //     if (originTimeoutRef.current) clearTimeout(originTimeoutRef.current);
// //     originTimeoutRef.current = setTimeout(() => {
// //       searchLocation(value, true);
// //     }, 250);
// //   };

// //   const handleDestChange = (e) => {
// //     const value = e.target.value;
// //     setDestQuery(value);

// //     if (destTimeoutRef.current) clearTimeout(destTimeoutRef.current);
// //     destTimeoutRef.current = setTimeout(() => {
// //       searchLocation(value, false);
// //     }, 250);
// //   };

// //   const handleOriginKeyDown = (e) => {
// //     if (e.key === 'ArrowDown') {
// //       e.preventDefault();
// //       setOriginSelectedIndex(prev => Math.min(prev + 1, originSuggestions.length - 1));
// //     } else if (e.key === 'ArrowUp') {
// //       e.preventDefault();
// //       setOriginSelectedIndex(prev => Math.max(prev - 1, 0));
// //     } else if (e.key === 'Enter') {
// //       e.preventDefault();
// //       if (originSuggestions.length > 0) {
// //         // Select highlighted, or first if none highlighted
// //         const idx = originSelectedIndex >= 0 ? originSelectedIndex : 0;
// //         selectOrigin(originSuggestions[idx]);
// //       }
// //     } else if (e.key === 'Escape') {
// //       setShowOriginDropdown(false);
// //     }
// //   };

// //   const handleDestKeyDown = (e) => {
// //     if (showDestDropdown && destSuggestions.length > 0) {
// //       // Dropdown Navigation
// //       if (e.key === 'ArrowDown') {
// //         e.preventDefault();
// //         setDestSelectedIndex(prev => Math.min(prev + 1, destSuggestions.length - 1));
// //       } else if (e.key === 'ArrowUp') {
// //         e.preventDefault();
// //         setDestSelectedIndex(prev => Math.max(prev - 1, 0));
// //       } else if (e.key === 'Enter') {
// //         e.preventDefault();
// //         const idx = destSelectedIndex >= 0 ? destSelectedIndex : 0;
// //         selectDestination(destSuggestions[idx]);
// //       } else if (e.key === 'Escape') {
// //         setShowDestDropdown(false);
// //       }
// //     } else if (routes.length > 0) {
// //       // Route List Navigation (when dropdown is closed)
// //       if (e.key === 'ArrowDown') {
// //         e.preventDefault();
// //         const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
// //         const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % routes.length;
// //         setSelectedRoute(routes[nextIdx]);
// //       } else if (e.key === 'ArrowUp') {
// //         e.preventDefault();
// //         const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
// //         const prevIdx = currentIdx === -1 ? 0 : (currentIdx - 1 + routes.length) % routes.length;
// //         setSelectedRoute(routes[prevIdx]);
// //       } else if (e.key === 'Enter') {
// //         e.preventDefault();
// //         if (selectedRoute) openCameraGroup();
// //       }
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const selectOrigin = (suggestion) => {
// //     setOrigin(suggestion);
// //     setOriginQuery(suggestion.label);
// //     setShowOriginDropdown(false);
// //     setOriginSuggestions([]);
// //   };

// //   const selectDestination = (suggestion) => {
// //     setDestination(suggestion);
// //     setDestQuery(suggestion.label);
// //     setShowDestDropdown(false);
// //     setDestSuggestions([]);
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const swapLocations = () => {
// //     const tempOrigin = origin;
// //     const tempQuery = originQuery;

// //     setOrigin(destination);
// //     setDestination(tempOrigin);
// //     setOriginQuery(destQuery);
// //     setDestQuery(tempQuery);
// //   };

// //   const clearOrigin = () => {
// //     setOriginQuery('');
// //     setOrigin(null); // Now safe to set null because MapView handles it
// //     setOriginSuggestions([]);
// //   };

// //   const clearDestination = () => {
// //     setDestQuery('');
// //     setDestination(null);
// //     setDestSuggestions([]);
// //     setRoutes([]);
// //     setSelectedRoute(null);
// //     setCameras([]);
// //   };

// //   const closeRouteOptions = () => {
// //     // Full reset as requested: "reset map to your location or just clear all"
// //     setRoutes([]);
// //     setSelectedRoute(null);
// //     setCameras([]);

// //     setDestQuery('');
// //     setDestination(null);
// //     setDestSuggestions([]);

// //     // Also reset origin to ensure fresh start
// //     clearOrigin();
// //   };

// //   const handleMapClick = (location) => {
// //     // Smartly fill inputs based on what's empty
// //     // If origin is null (cleared explicitly) OR origin query is empty, treat as setting origin
// //     if (!origin || !originQuery) {
// //       setOrigin(location);
// //       setOriginQuery(location.label);
// //     } else {
// //       setDestination(location);
// //       setDestQuery(location.label);
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const openCameraGroup = () => {
// //     if (!cameras.length || !selectedRoute) return;

// //     const sessionId = 'route_' + Date.now();
// //     const routeData = {
// //       cameras: cameras,
// //       origin: origin?.label || 'Unknown',
// //       destination: destination?.label || 'Unknown',
// //       routeName: selectedRoute.name || 'Selected Route',
// //       distance: selectedRoute.distance,
// //       duration: selectedRoute.duration
// //     };

// //     localStorage.setItem(sessionId, JSON.stringify(routeData));
// //     // Open in new tab but ensure it works - using a robust method
// //     const newWindow = window.open(`/camera-group?session=${sessionId}`, '_blank');
// //     if (newWindow) newWindow.focus();
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   return (
// //     <div className="h-screen flex flex-col bg-slate-900">
// //       {/* Professional Header */}
// //       <header className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center justify-between shadow-lg">
// //         <div className="flex items-center gap-3">
// //           <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2.5 rounded-lg shadow-lg">
// //             <Camera className="w-6 h-6 text-white" />
// //           </div>
// //           <div>
// //             <h1 className="text-xl font-bold text-white">RouteEye Intelligence</h1>
// //             <p className="text-xs text-slate-400">Traffic Camera Monitoring System</p>
// //           </div>
// //         </div>

// //         <button
// //           onClick={() => {
// //             // Force reset to current location
// //             if (navigator.geolocation) {
// //               navigator.geolocation.getCurrentPosition(
// //                 (pos) => {
// //                   const loc = {
// //                     lat: pos.coords.latitude,
// //                     lon: pos.coords.longitude,
// //                     label: 'Your Current Location'
// //                   };
// //                   setOrigin(loc);
// //                   setOriginQuery('Your Current Location');

// //                   if (window.mapInstance && typeof window.mapInstance.flyTo === 'function') {
// //                     window.mapInstance.flyTo({ center: [loc.lon, loc.lat], zoom: 14 });
// //                   }
// //                 },
// //                 (err) => {
// //                   console.error("Geolocation error:", err.message, err.code);
// //                   alert(`Location access failed: ${err.message}. Please enable location permissions.`);
// //                 }
// //               );
// //             } else {
// //               alert("Geolocation is not supported by this browser.");
// //             }
// //           }}
// //           className="flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-700 border border-slate-700"
// //         >
// //           <Navigation className="w-4 h-4 text-blue-400" />
// //           <span className="hidden sm:inline">Your Location</span>
// //         </button>
// //       </header>

// //       {/* Main Content */}
// //       <div className="flex-1 relative overflow-hidden">
// //         {/* Map */}
// //         {/* Map - Always render, handle null origin internally */}
// //         <MapView
// //           origin={origin}
// //           destination={destination}
// //           onDestinationChange={setDestination}
// //           onRoutesChange={setRoutes}
// //           onRouteSelect={setSelectedRoute}
// //           onCamerasChange={setCameras}
// //           selectedRoute={selectedRoute}
// //           onMapClick={handleMapClick}
// //         />

// //         {/* Floating Search Card */}
// //         <div className="absolute top-4 left-4 bg-white rounded-xl shadow-2xl p-4 w-96 z-20">
// //           <div className="space-y-3">
// //             {/* Origin */}
// //             <div className="relative z-[60]">
// //               <label className="text-xs font-semibold text-slate-700 mb-1 block">Origin</label>
// //               <div className="relative">
// //                 <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-green-600" />
// //                 <Input
// //                   type="text"
// //                   placeholder="Enter starting point..."
// //                   value={originQuery}
// //                   onChange={handleOriginChange}
// //                   onKeyDown={handleOriginKeyDown}
// //                   onFocus={() => originSuggestions.length > 0 && setShowOriginDropdown(true)}
// //                   className="pl-10 pr-8 border-slate-300"
// //                 />
// //                 {searchingOrigin ? (
// //                   <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
// //                     <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
// //                   </div>
// //                 ) : originQuery && (
// //                   <button
// //                     onClick={clearOrigin}
// //                     className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
// //                   >
// //                     <X className="w-4 h-4" />
// //                   </button>
// //                 )}
// //               </div>

// //               {/* Origin Dropdown */}
// //               {showOriginDropdown && originSuggestions.length > 0 && (
// //                 <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
// //                   {originSuggestions.map((suggestion, idx) => (
// //                     <button
// //                       key={idx}
// //                       onClick={() => selectOrigin(suggestion)}
// //                       className={`w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === originSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
// //                         }`}
// //                     >
// //                       <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
// //                       <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
// //                     </button>
// //                   ))}
// //                 </div>
// //               )}
// //             </div>

// //             {/* Swap Button */}
// //             <div className="flex justify-center items-center py-1">
// //               <button
// //                 onClick={swapLocations}
// //                 disabled={!origin || !destination}
// //                 className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200"
// //               >
// //                 <ArrowLeftRight className="w-4 h-4 text-slate-600" />
// //               </button>
// //             </div>

// //             {/* Destination */}
// //             <div className="relative z-[50]">
// //               <label className="text-xs font-semibold text-slate-700 mb-1 block">Destination</label>
// //               <div className="relative">
// //                 <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-red-600" />
// //                 <Input
// //                   ref={destInputRef}
// //                   type="text"
// //                   placeholder="Enter destination..."
// //                   value={destQuery}
// //                   onChange={handleDestChange}
// //                   onKeyDown={handleDestKeyDown}
// //                   onFocus={() => destSuggestions.length > 0 && setShowDestDropdown(true)}
// //                   className="pl-10 pr-8 border-slate-300"
// //                 />
// //                 {searchingDest ? (
// //                   <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
// //                     <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
// //                   </div>
// //                 ) : destQuery && (
// //                   <button
// //                     onClick={clearDestination}
// //                     className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
// //                   >
// //                     <X className="w-4 h-4" />
// //                   </button>
// //                 )}
// //               </div>

// //               {/* Destination Dropdown */}
// //               {showDestDropdown && destSuggestions.length > 0 && (
// //                 <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
// //                   {destSuggestions.map((suggestion, idx) => (
// //                     <button
// //                       key={idx}
// //                       onClick={() => selectDestination(suggestion)}
// //                       className={`w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === destSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
// //                         }`}
// //                     >
// //                       <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
// //                       <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
// //                     </button>
// //                   ))}
// //                 </div>
// //               )}
// //             </div>
// //           </div>
// //         </div>

// //         {/* Combined Route & Camera Panel */}
// //         {routes.length > 0 && (
// //           <div className="absolute top-4 right-4 w-96 z-20">
// //             <div className="bg-white rounded-xl shadow-2xl overflow-hidden">
// //               {/* Header */}
// //               <div className="p-4 border-b border-slate-100 flex justify-between items-center">
// //                 <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
// //                   <Navigation className="w-4 h-4 text-blue-600" />
// //                   Route Options
// //                 </h3>
// //                 <button
// //                   onClick={closeRouteOptions}
// //                   className="text-slate-400 hover:text-red-500 transition-colors"
// //                 >
// //                   <X className="w-4 h-4" />
// //                 </button>
// //               </div>

// //               {/* Routes List */}
// //               <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
// //                 {routes.map((route, idx) => {
// //                   const isShortest = idx === routes.reduce((minIdx, r, i, arr) => r.duration < arr[minIdx].duration ? i : minIdx, 0);
// //                   const isSelected = selectedRoute?.index === route.index;


// //                   return (
// //                     <button
// //                       key={idx}
// //                       onClick={() => setSelectedRoute(route)}
// //                       onDoubleClick={openCameraGroup}
// //                       className={`w-full text-left p-3 rounded-lg transition-all border ${isSelected
// //                         ? 'bg-blue-50 border-blue-200 shadow-sm'
// //                         : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-100'
// //                         } group`}
// //                     >
// //                       <div className="flex justify-between items-center mb-1">
// //                         <div className="flex items-center gap-2 max-w-[90%]">
// //                           <span className={`text-sm truncate ${isSelected ? 'font-bold text-blue-900' : 'font-semibold text-slate-700'}`}>
// //                             {route.name}
// //                           </span>
// //                           {isShortest && (
// //                             <span className="text-[10px] font-bold bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200 flex-shrink-0">
// //                               Shortest
// //                             </span>
// //                           )}
// //                         </div>
// //                         <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded text-xs font-medium text-slate-600">
// //                           <Camera className="w-3 h-3" />
// //                           {route.cameraCount}
// //                         </div>
// //                       </div>
// //                       <div className="text-xs text-slate-500 flex items-center gap-3 pl-1">
// //                         <span className={isShortest ? "font-medium text-green-700" : ""}>{route.distance.toFixed(1)} km</span>
// //                         <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
// //                         <span className={isShortest ? "font-medium text-green-700" : ""}>{route.duration} min</span>
// //                       </div>
// //                     </button>
// //                   );
// //                 })}
// //               </div>

// //               {/* Camera Coverage Section - Aesthetic Update */}
// //               {cameras.length > 0 && selectedRoute && (
// //                 <div className="bg-slate-50 border-t border-slate-100 p-4">
// //                   <div className="flex items-start justify-between mb-4">
// //                     <div>
// //                       <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
// //                         <Camera className="w-4 h-4 text-blue-600" />
// //                         Surveillance Intel
// //                       </h3>
// //                       <p className="text-xs text-slate-500 mt-1">
// //                         Active monitoring points
// //                       </p>
// //                     </div>
// //                   </div>

// //                   <div className="grid grid-cols-3 gap-2 mb-4 text-center">
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Cameras</div>
// //                       <div className="font-semibold text-sm text-blue-600">{cameras.length}</div>
// //                     </div>
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Avg Dist</div>
// //                       <div className="font-semibold text-sm text-slate-700">
// //                         {Math.round(cameras.reduce((acc, cam) => acc + (cam.distance || 0), 0) / (cameras.length || 1))}m
// //                       </div>
// //                     </div>
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Density</div>
// //                       <div className="font-semibold text-sm text-slate-700">{(cameras.length / selectedRoute.distance).toFixed(1)}/km</div>
// //                     </div>
// //                   </div>

// //                   <Button
// //                     onClick={openCameraGroup}
// //                     className="w-full bg-blue-600 hover:bg-blue-700 text-white shadow-md font-medium"
// //                     size="default"
// //                   >
// //                     <Eye className="w-4 h-4 mr-2" />
// //                     View Live Camera Feeds
// //                   </Button>
// //                 </div>
// //               )}
// //             </div>
// //           </div>
// //         )}
// //       </div>
// //     </div >
// //   );
// // }

// // /* - - - - - - - - - - - - - - - - */