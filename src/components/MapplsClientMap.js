/* src/components/MapplsClientMap.js | RouteEye - Professional Traffic Intelligence | Sree | 07 Dec 2025 */

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * MapControls - From/To inputs with type-ahead (Mappls Search) and a Go button.
 *
 * Behavior:
 * - Type in From/To fields; type-ahead suggestions appear (debounced).
 * - Selecting a suggestion sets the lat/lng for that field.
 * - Swap button swaps origin/destination values.
 * - Go button invokes onGo({ origin, destination }) with objects { lat, lng, label }.
 *
 * Notes on Search API:
 * - This component attempts client-side search requests against Mappls Search endpoint.
 * - It uses NEXT_PUBLIC_MAPPLS_MAP_KEY as access_token (public key). This works when the key
 *   is a Web SDK / Search-allowed key and your domain is whitelisted.
 * - If you prefer server-side proxy for search (recommended for production), replace fetchUrl
 *   to point to your /api/search route.
 *
 * Props:
 * - initialOrigin: { lat, lng, label } | null
 * - initialDestination: { lat, lng, label } | null
 * - onGo: function({ origin, destination }) - called when Go clicked
 */

export default function MapControls({ initialOrigin = null, initialDestination = null, onGo }) {
  const [originQuery, setOriginQuery] = useState(initialOrigin?.label || '');
  const [destinationQuery, setDestinationQuery] = useState(initialDestination?.label || '');
  const [originSelection, setOriginSelection] = useState(initialOrigin || null);
  const [destinationSelection, setDestinationSelection] = useState(initialDestination || null);

  const [suggestions, setSuggestions] = useState([]); // shared suggestions for active field
  const [activeField, setActiveField] = useState(null); // 'origin' | 'destination' | null
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const key = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY : '';
  const abortCtrlRef = useRef(null);
  const debounceRef = useRef(null);

  const MIN_CHARS = 2;

  useEffect(() => {
    // sync initial props into state if provided later
    if (initialOrigin) {
      setOriginSelection(initialOrigin);
      setOriginQuery(initialOrigin.label || `${initialOrigin.lat},${initialOrigin.lng}`);
    }
    if (initialDestination) {
      setDestinationSelection(initialDestination);
      setDestinationQuery(initialDestination.label || `${initialDestination.lat},${initialDestination.lng}`);
    }
  }, [initialOrigin, initialDestination]);

  const fetchSuggestions = useCallback(
    async (q) => {
      setError(null);
      if (!q || q.length < MIN_CHARS) {
        setSuggestions([]);
        return;
      }
      if (!key) {
        setError('Search key missing (NEXT_PUBLIC_MAPPLS_MAP_KEY)');
        return;
      }

      // cancel previous
      if (abortCtrlRef.current) {
        try { abortCtrlRef.current.abort(); } catch (e) {}
      }
      const ac = new AbortController();
      abortCtrlRef.current = ac;
      setLoading(true);

      // Best-effort: use Mappls Search endpoint variant with access_token param.
      // If your Mappls account expects `key=` or another path, replace this URL with your API proxy.
      const url = `https://apis.mappls.com/advancedmaps/v1/search?query=${encodeURIComponent(
        q
      )}&access_token=${encodeURIComponent(key)}&type=place&limit=6`;

      try {
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) {
          // try alternative param name (some accounts use access_token vs token)
          if (res.status === 401 || res.status === 412) {
            setError(`Search blocked (${res.status}). Check key & domain whitelist.`);
          } else {
            setError(`Search failed (${res.status})`);
          }
          setSuggestions([]);
          setLoading(false);
          return;
        }

        const data = await res.json();
        // Response shape may vary by Mappls version.
        // Try to normalize common shapes into { label, lat, lng, raw } array.
        let items = [];
        if (Array.isArray(data?.results) && data.results.length) {
          // some Mappls endpoints return { results: [ { geometry: { lat, lng } ... } ] }
          items = data.results.map((r) => {
            const label = r.place_name || r.name || r.label || r.formatted_address || r.address || JSON.stringify(r);
            // geometry may be { lat, lng } or [lng, lat]
            let lat = null,
              lng = null;
            if (r.geometry && typeof r.geometry === 'object') {
              if (Array.isArray(r.geometry.coordinates)) {
                lng = r.geometry.coordinates[0];
                lat = r.geometry.coordinates[1];
              } else {
                lat = r.geometry.lat || r.geometry.latitude || null;
                lng = r.geometry.lng || r.geometry.lon || r.geometry.longitude || null;
              }
            } else if (r.lat && r.lon) {
              lat = r.lat;
              lng = r.lon;
            }
            return { label, lat, lng, raw: r };
          });
        } else if (Array.isArray(data)) {
          items = data.map((r) => {
            const label = r.place_name || r.name || r.label || JSON.stringify(r);
            let lat = null,
              lng = null;
            if (r.geometry && Array.isArray(r.geometry.coordinates)) {
              lng = r.geometry.coordinates[0];
              lat = r.geometry.coordinates[1];
            }
            return { label, lat, lng, raw: r };
          });
        } else if (data?.features && Array.isArray(data.features)) {
          items = data.features.map((f) => {
            const label = f.properties?.label || f.properties?.name || f.place_name || f.properties?.html || f.properties?.address || JSON.stringify(f.properties || {});
            let lng = null,
              lat = null;
            if (f.geometry && f.geometry.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
              lng = f.geometry.coordinates[0];
              lat = f.geometry.coordinates[1];
            }
            return { label, lat, lng, raw: f };
          });
        } else {
          // fallback: if no useful structure, try to find any candidates under data.response
          items = [];
        }

        // Filter out items without coords
        items = items.filter((it) => it && (it.lat !== null && it.lng !== null));

        setSuggestions(items);
      } catch (err) {
        if (err.name === 'AbortError') {
          // ignore
        } else {
          setError('Search error');
          setSuggestions([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [key]
  );

  // Debounce logic: call fetchSuggestions after typing stops
  useEffect(() => {
    if (activeField === 'origin') {
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        fetchSuggestions(originQuery);
      }, 300);
    }
    return () => clearTimeout(debounceRef.current);
  }, [originQuery, activeField, fetchSuggestions]);

  useEffect(() => {
    if (activeField === 'destination') {
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        fetchSuggestions(destinationQuery);
      }, 300);
    }
    return () => clearTimeout(debounceRef.current);
  }, [destinationQuery, activeField, fetchSuggestions]);

  const onSelectSuggestion = (item) => {
    if (!item) return;
    const sel = { lat: Number(item.lat), lng: Number(item.lng), label: item.label, raw: item.raw || null };
    if (activeField === 'origin') {
      setOriginSelection(sel);
      setOriginQuery(item.label || `${sel.lat},${sel.lng}`);
    } else if (activeField === 'destination') {
      setDestinationSelection(sel);
      setDestinationQuery(item.label || `${sel.lat},${sel.lng}`);
    }
    // clear suggestions after select
    setSuggestions([]);
    setActiveField(null);
  };

  const onSwap = () => {
    const o = originSelection;
    const d = destinationSelection;
    setOriginSelection(d);
    setDestinationSelection(o);
    setOriginQuery(d?.label || '');
    setDestinationQuery(o?.label || '');
  };

  const onClear = () => {
    setOriginSelection(null);
    setDestinationSelection(null);
    setOriginQuery('');
    setDestinationQuery('');
    setSuggestions([]);
    setActiveField(null);
  };

  const handleGo = () => {
    if (!originSelection || !destinationSelection) {
      setError('Please select both origin and destination from suggestions.');
      return;
    }
    setError(null);
    if (typeof onGo === 'function') {
      onGo({ origin: originSelection, destination: destinationSelection });
    }
  };

  const renderSuggestions = () => {
    if (!activeField) return null;
    return (
      <div style={styles.suggestions}>
        {loading && <div style={styles.suggItem}>Searching…</div>}
        {error && <div style={{ ...styles.suggItem, color: 'crimson' }}>{error}</div>}
        {!loading && !error && suggestions.length === 0 && (
          <div style={styles.suggItem}>No suggestions</div>
        )}
        {!loading &&
          suggestions.map((s, i) => (
            <div
              key={i}
              style={styles.suggItem}
              onMouseDown={(e) => {
                // onMouseDown to prevent input blur before click
                e.preventDefault();
                onSelectSuggestion(s);
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600 }}>{s.label}</div>
              <div style={{ fontSize: 12, color: '#666' }}>
                {s.lat && s.lng ? `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}` : ''}
              </div>
            </div>
          ))}
      </div>
    );
  };

  return (
    <div style={styles.container}>
      <div style={styles.row}>
        <div style={{ flex: 1, marginRight: 8 }}>
          <label style={styles.label}>From</label>
          <input
            style={styles.input}
            value={originQuery}
            onChange={(e) => {
              setOriginQuery(e.target.value);
              setActiveField('origin');
            }}
            onFocus={() => {
              setActiveField('origin');
              // trigger suggestions for current value
              if (originQuery && originQuery.length >= MIN_CHARS) fetchSuggestions(originQuery);
            }}
            placeholder="Type origin (e.g. Vidhana Soudha)"
            aria-label="From"
          />
          {activeField === 'origin' && renderSuggestions()}
        </div>

        <div style={{ width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button
            title="Swap origin & destination"
            onClick={onSwap}
            style={styles.swapButton}
          >
            ⇅
          </button>
        </div>

        <div style={{ flex: 1, marginLeft: 8 }}>
          <label style={styles.label}>To</label>
          <input
            style={styles.input}
            value={destinationQuery}
            onChange={(e) => {
              setDestinationQuery(e.target.value);
              setActiveField('destination');
            }}
            onFocus={() => {
              setActiveField('destination');
              if (destinationQuery && destinationQuery.length >= MIN_CHARS) fetchSuggestions(destinationQuery);
            }}
            placeholder="Type destination (e.g. Bangalore Airport)"
            aria-label="To"
          />
          {activeField === 'destination' && renderSuggestions()}
        </div>
      </div>

      <div style={styles.actionsRow}>
        <button onClick={onClear} style={styles.secondaryButton}>Clear</button>
        <div style={{ width: 12 }} />
        <button onClick={handleGo} style={styles.primaryButton}>Go</button>
      </div>

      <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
        <div>Origin: {originSelection ? originSelection.label : '—'}</div>
        <div>Destination: {destinationSelection ? destinationSelection.label : '—'}</div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    width: 420,
    maxWidth: 'calc(100vw - 32px)',
    background: 'white',
    padding: 12,
    borderRadius: 8,
    boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
    fontFamily: 'Inter, system-ui, Arial',
  },
  row: { display: 'flex', alignItems: 'flex-start', gap: 8 },
  label: { display: 'block', fontSize: 12, color: '#333', marginBottom: 6 },
  input: {
    width: '100%',
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid #e5e7eb',
    fontSize: 14,
    boxSizing: 'border-box',
  },
  swapButton: {
    background: '#f3f4f6',
    border: '1px solid #e5e7eb',
    padding: 8,
    borderRadius: 8,
    cursor: 'pointer',
  },
  actionsRow: { marginTop: 10, display: 'flex', justifyContent: 'flex-end' },
  primaryButton: {
    background: '#0ea5a4',
    color: 'white',
    padding: '8px 14px',
    borderRadius: 8,
    cursor: 'pointer',
    border: 'none',
    fontWeight: 700,
  },
  secondaryButton: {
    background: '#fff',
    color: '#374151',
    padding: '8px 12px',
    borderRadius: 8,
    cursor: 'pointer',
    border: '1px solid #e5e7eb',
  },
  suggestions: {
    position: 'absolute',
    marginTop: 6,
    width: '100%',
    maxHeight: 260,
    overflow: 'auto',
    background: 'white',
    border: '1px solid #eee',
    borderRadius: 8,
    boxShadow: '0 10px 30px rgba(0,0,0,0.08)',
    zIndex: 9999,
  },
  suggItem: {
    padding: 10,
    borderBottom: '1px solid #f3f4f6',
    cursor: 'pointer',
  },
};

/* - - - - - - - - - - - - - - - - */
// // src/components/MapplsClientMap.js
// 'use client';

// import React, { useEffect, useRef, useState } from 'react';

// /**
//  * Minimal Mappls client map component — robust, drop-in.
//  *
//  * - Loads Mappls SDK from the working apis.mappls.com loader
//  * - Uses lowercase global `window.mappls`
//  * - Instantiates with `new mappls.Map("containerId", options)`
//  * - Only client-side DOM usage (this is a "use client" module)
//  *
//  * Usage: include this component in your app route (page.js) and set
//  * NEXT_PUBLIC_MAPPLS_MAP_KEY in your .env.local to the working Web SDK key.
//  *
//  * Notes:
//  * - The SDK loader URL used here is the one that worked in testing:
//  *   https://apis.mappls.com/advancedmaps/api/<KEY>/map_sdk?layer=vector&v=3.0
//  * - Keep NEXT_PUBLIC_MAPPLS_MAP_KEY in your environment; whitelist your domain in Mappls dashboard.
//  */

// export default function MapplsClientMap({ mapKey }) {
//   const containerRef = useRef(null);
//   const mapRef = useRef(null);
//   const [status, setStatus] = useState('init');

//   // prefer prop, then env var (NEXT_PUBLIC...) — env var is available client-side in Next
//   const effectiveKey =
//     mapKey ||
//     (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY) ||
//     '';

//   useEffect(() => {
//     if (!containerRef.current) {
//       setStatus('no-container');
//       return;
//     }
//     if (!effectiveKey) {
//       setStatus('missing-key');
//       console.warn('Mappls: NEXT_PUBLIC_MAPPLS_MAP_KEY is not set');
//       return;
//     }

//     setStatus('loading-sdk');

//     // Build the working SDK loader URL
//     const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(
//       effectiveKey
//     )}/map_sdk?layer=vector&v=3.0`;

//     // Avoid injecting the same exact script multiple times
//     const existing = document.querySelector(`script[data-mappls-loader][src="${sdkUrl}"]`);
//     if (existing) {
//       setStatus('sdk-already-injected');
//       // Try init in case SDK already loaded
//       tryInit();
//       return;
//     }

//     const script = document.createElement('script');
//     script.async = true;
//     script.setAttribute('data-mappls-loader', '1');
//     script.src = sdkUrl;

//     script.onload = () => {
//       setStatus('sdk-loaded');
//       tryInit();
//     };

//     script.onerror = (err) => {
//       console.error('Mappls SDK failed to load', err);
//       setStatus('sdk-load-error');
//     };

//     document.head.appendChild(script);

//     // attempt to initialize the map after SDK is available
//     function tryInit() {
//       // slight delay to let SDK register global
//       setTimeout(() => {
//         if (!window.mappls) {
//           console.warn('Mappls SDK loaded but window.mappls is not present');
//           setStatus('sdk-no-global');
//           return;
//         }

//         try {
//           // ensure a stable container ID string for constructor
//           const id = 'mappls-root-container';
//           if (containerRef.current && !containerRef.current.id) {
//             containerRef.current.id = id;
//           }

//           // options: mappls expects center as { lat, lng } or [lon, lat] depending on SDK,
//           // but the working pattern used in the POC used lat/lng object or [lng,lat].
//           // We use center as [lng, lat] to match earlier working instantiation.
//           const opts = {
//             center: [77.5946, 12.9716], // [lon, lat] Bengaluru
//             zoom: 12,
//           };

//           const mp = window.mappls;
//           // IMPORTANT: pass container ID string as first arg
//           const mapInstance = new mp.Map(id, opts);
//           mapRef.current = mapInstance;

//           setStatus('map-ready');
//         } catch (err) {
//           console.error('Mappls init error', err);
//           setStatus('map-init-failed');
//         }
//       }, 150);
//     }

//     // cleanup when unmounting
//     return () => {
//       try {
//         if (mapRef.current && typeof mapRef.current.remove === 'function') {
//           mapRef.current.remove();
//         }
//       } catch (e) {
//         // ignore cleanup errors
//       }
//     };
//   }, [effectiveKey]);

//   return (
//     <div style={{ position: 'relative', width: '100%', height: '100vh' }}>
//       <div
//         ref={containerRef}
//         id="mappls-root-container"
//         style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
//       />
//       <div
//         style={{
//           position: 'absolute',
//           left: 12,
//           top: 12,
//           zIndex: 70,
//           background: 'white',
//           padding: 8,
//           borderRadius: 8,
//           boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
//           fontFamily: 'Inter, system-ui, Arial',
//         }}
//       >
//         <div style={{ fontSize: 13, fontWeight: 700 }}>Mappls</div>
//         <div style={{ fontSize: 12, marginTop: 6 }}>Status: <strong>{status}</strong></div>
//       </div>
//     </div>
//   );
// }

// // // src/components/MapplsClientMap.js
// // 'use client';

// // import React, { useEffect, useRef, useState } from 'react';

// // /**
// //  * Mappls client map component (minimal, robust).
// //  * - Loads SDK from apis.mappls.com (the working loader)
// //  * - Uses lowercase window.mappls global
// //  * - Instantiates with new mappls.Map("containerId", options)
// //  *
// //  * Usage:
// //  * <MapplsClientMap />
// //  *
// //  * Requires NEXT_PUBLIC_MAPPLS_MAP_KEY to be set at build-time (or pass mapKey prop).
// //  */

// // export default function MapplsClientMap({ mapKey }) {
// //   const containerRef = useRef(null);
// //   const [status, setStatus] = useState('init');
// //   const mapRef = useRef(null);

// //   // Resolve key: prefer prop, fallback to env var (NEXT_PUBLIC_ available in client builds)
// //   const effectiveKey = mapKey || (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY) || '';

// //   useEffect(() => {
// //     if (!containerRef.current) {
// //       setStatus('no-container');
// //       return;
// //     }
// //     if (!effectiveKey) {
// //       setStatus('missing-key');
// //       return;
// //     }

// //     setStatus('loading-sdk');

// //     // Build the loader URL — this is the working apis.mappls.com path
// //     const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(effectiveKey)}/map_sdk?layer=vector&v=3.0`;

// //     // prevent duplicate
// //     if (document.querySelector(`script[data-mappls="1"][src="${sdkUrl}"]`)) {
// //       setStatus('sdk-already-injected');
// //       // attempt to init if sdk already present
// //       tryInit();
// //       return;
// //     }

// //     const s = document.createElement('script');
// //     s.async = true;
// //     s.setAttribute('data-mappls', '1');
// //     s.src = sdkUrl;

// //     s.onload = () => {
// //       setStatus('sdk-loaded');
// //       tryInit();
// //     };

// //     s.onerror = (e) => {
// //       console.error('Mappls SDK load error', e);
// //       setStatus('sdk-load-error');
// //     };

// //     document.head.appendChild(s);

// //     function tryInit() {
// //       // small safety delay so SDK finishes registering global
// //       setTimeout(() => {
// //         if (!window.mappls) {
// //           console.warn('mappls global not present after SDK load');
// //           setStatus('sdk-no-global');
// //           return;
// //         }
// //         try {
// //           // Make sure container has an id string for the constructor
// //           const id = 'mappls-client-container';
// //           if (containerRef.current && !containerRef.current.id) containerRef.current.id = id;

// //           // Use the strict constructor signature: pass container ID string first
// //           const opts = {
// //             center: [77.5946, 12.9716], // [lng, lat]
// //             zoom: 12,
// //           };

// //           // new mappls.Map(<containerIdString>, options)
// //           const mp = window.mappls;
// //           const mapInstance = new mp.Map(id, opts);
// //           mapRef.current = mapInstance;
// //           setStatus('map-ready');
// //         } catch (err) {
// //           console.error('Mappls init failed', err);
// //           setStatus('map-init-failed');
// //         }
// //       }, 200);
// //     }

// //     return () => {
// //       // cleanup: if map instance supports remove, call it
// //       try {
// //         if (mapRef.current && typeof mapRef.current.remove === 'function') {
// //           mapRef.current.remove();
// //         }
// //       } catch (e) {
// //         // ignore
// //       }
// //     };
// //   }, [effectiveKey]);

// //   return (
// //     <div style={{ position: 'relative', width: '100%', height: '100%' }}>
// //       <div
// //         ref={containerRef}
// //         id="mappls-client-container"
// //         style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
// //       />
// //       <div style={{
// //         position: 'absolute',
// //         left: 12,
// //         top: 12,
// //         zIndex: 60,
// //         background: 'white',
// //         padding: 8,
// //         borderRadius: 6,
// //         boxShadow: '0 6px 18px rgba(0,0,0,0.08)'
// //       }}>
// //         <div style={{ fontSize: 13, fontWeight: 700 }}>Mappls</div>
// //         <div style={{ fontSize: 12, marginTop: 4 }}>Status: <strong>{status}</strong></div>
// //       </div>
// //     </div>
// //   );
// // }
