// src/components/MapplsClientMap.js
'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Minimal Mappls client map component — robust, drop-in.
 *
 * - Loads Mappls SDK from the working apis.mappls.com loader
 * - Uses lowercase global `window.mappls`
 * - Instantiates with `new mappls.Map("containerId", options)`
 * - Only client-side DOM usage (this is a "use client" module)
 *
 * Usage: include this component in your app route (page.js) and set
 * NEXT_PUBLIC_MAPPLS_MAP_KEY in your .env.local to the working Web SDK key.
 *
 * Notes:
 * - The SDK loader URL used here is the one that worked in testing:
 *   https://apis.mappls.com/advancedmaps/api/<KEY>/map_sdk?layer=vector&v=3.0
 * - Keep NEXT_PUBLIC_MAPPLS_MAP_KEY in your environment; whitelist your domain in Mappls dashboard.
 */

export default function MapplsClientMap({ mapKey }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [status, setStatus] = useState('init');

  // prefer prop, then env var (NEXT_PUBLIC...) — env var is available client-side in Next
  const effectiveKey =
    mapKey ||
    (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY) ||
    '';

  useEffect(() => {
    if (!containerRef.current) {
      setStatus('no-container');
      return;
    }
    if (!effectiveKey) {
      setStatus('missing-key');
      console.warn('Mappls: NEXT_PUBLIC_MAPPLS_MAP_KEY is not set');
      return;
    }

    setStatus('loading-sdk');

    // Build the working SDK loader URL
    const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(
      effectiveKey
    )}/map_sdk?layer=vector&v=3.0`;

    // Avoid injecting the same exact script multiple times
    const existing = document.querySelector(`script[data-mappls-loader][src="${sdkUrl}"]`);
    if (existing) {
      setStatus('sdk-already-injected');
      // Try init in case SDK already loaded
      tryInit();
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-mappls-loader', '1');
    script.src = sdkUrl;

    script.onload = () => {
      setStatus('sdk-loaded');
      tryInit();
    };

    script.onerror = (err) => {
      console.error('Mappls SDK failed to load', err);
      setStatus('sdk-load-error');
    };

    document.head.appendChild(script);

    // attempt to initialize the map after SDK is available
    function tryInit() {
      // slight delay to let SDK register global
      setTimeout(() => {
        if (!window.mappls) {
          console.warn('Mappls SDK loaded but window.mappls is not present');
          setStatus('sdk-no-global');
          return;
        }

        try {
          // ensure a stable container ID string for constructor
          const id = 'mappls-root-container';
          if (containerRef.current && !containerRef.current.id) {
            containerRef.current.id = id;
          }

          // options: mappls expects center as { lat, lng } or [lon, lat] depending on SDK,
          // but the working pattern used in the POC used lat/lng object or [lng,lat].
          // We use center as [lng, lat] to match earlier working instantiation.
          const opts = {
            center: [77.5946, 12.9716], // [lon, lat] Bengaluru
            zoom: 12,
          };

          const mp = window.mappls;
          // IMPORTANT: pass container ID string as first arg
          const mapInstance = new mp.Map(id, opts);
          mapRef.current = mapInstance;

          setStatus('map-ready');
        } catch (err) {
          console.error('Mappls init error', err);
          setStatus('map-init-failed');
        }
      }, 150);
    }

    // cleanup when unmounting
    return () => {
      try {
        if (mapRef.current && typeof mapRef.current.remove === 'function') {
          mapRef.current.remove();
        }
      } catch (e) {
        // ignore cleanup errors
      }
    };
  }, [effectiveKey]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh' }}>
      <div
        ref={containerRef}
        id="mappls-root-container"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      <div
        style={{
          position: 'absolute',
          left: 12,
          top: 12,
          zIndex: 70,
          background: 'white',
          padding: 8,
          borderRadius: 8,
          boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
          fontFamily: 'Inter, system-ui, Arial',
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700 }}>Mappls</div>
        <div style={{ fontSize: 12, marginTop: 6 }}>Status: <strong>{status}</strong></div>
      </div>
    </div>
  );
}

// // src/components/MapplsClientMap.js
// 'use client';

// import React, { useEffect, useRef, useState } from 'react';

// /**
//  * Mappls client map component (minimal, robust).
//  * - Loads SDK from apis.mappls.com (the working loader)
//  * - Uses lowercase window.mappls global
//  * - Instantiates with new mappls.Map("containerId", options)
//  *
//  * Usage:
//  * <MapplsClientMap />
//  *
//  * Requires NEXT_PUBLIC_MAPPLS_MAP_KEY to be set at build-time (or pass mapKey prop).
//  */

// export default function MapplsClientMap({ mapKey }) {
//   const containerRef = useRef(null);
//   const [status, setStatus] = useState('init');
//   const mapRef = useRef(null);

//   // Resolve key: prefer prop, fallback to env var (NEXT_PUBLIC_ available in client builds)
//   const effectiveKey = mapKey || (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY) || '';

//   useEffect(() => {
//     if (!containerRef.current) {
//       setStatus('no-container');
//       return;
//     }
//     if (!effectiveKey) {
//       setStatus('missing-key');
//       return;
//     }

//     setStatus('loading-sdk');

//     // Build the loader URL — this is the working apis.mappls.com path
//     const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(effectiveKey)}/map_sdk?layer=vector&v=3.0`;

//     // prevent duplicate
//     if (document.querySelector(`script[data-mappls="1"][src="${sdkUrl}"]`)) {
//       setStatus('sdk-already-injected');
//       // attempt to init if sdk already present
//       tryInit();
//       return;
//     }

//     const s = document.createElement('script');
//     s.async = true;
//     s.setAttribute('data-mappls', '1');
//     s.src = sdkUrl;

//     s.onload = () => {
//       setStatus('sdk-loaded');
//       tryInit();
//     };

//     s.onerror = (e) => {
//       console.error('Mappls SDK load error', e);
//       setStatus('sdk-load-error');
//     };

//     document.head.appendChild(s);

//     function tryInit() {
//       // small safety delay so SDK finishes registering global
//       setTimeout(() => {
//         if (!window.mappls) {
//           console.warn('mappls global not present after SDK load');
//           setStatus('sdk-no-global');
//           return;
//         }
//         try {
//           // Make sure container has an id string for the constructor
//           const id = 'mappls-client-container';
//           if (containerRef.current && !containerRef.current.id) containerRef.current.id = id;

//           // Use the strict constructor signature: pass container ID string first
//           const opts = {
//             center: [77.5946, 12.9716], // [lng, lat]
//             zoom: 12,
//           };

//           // new mappls.Map(<containerIdString>, options)
//           const mp = window.mappls;
//           const mapInstance = new mp.Map(id, opts);
//           mapRef.current = mapInstance;
//           setStatus('map-ready');
//         } catch (err) {
//           console.error('Mappls init failed', err);
//           setStatus('map-init-failed');
//         }
//       }, 200);
//     }

//     return () => {
//       // cleanup: if map instance supports remove, call it
//       try {
//         if (mapRef.current && typeof mapRef.current.remove === 'function') {
//           mapRef.current.remove();
//         }
//       } catch (e) {
//         // ignore
//       }
//     };
//   }, [effectiveKey]);

//   return (
//     <div style={{ position: 'relative', width: '100%', height: '100%' }}>
//       <div
//         ref={containerRef}
//         id="mappls-client-container"
//         style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
//       />
//       <div style={{
//         position: 'absolute',
//         left: 12,
//         top: 12,
//         zIndex: 60,
//         background: 'white',
//         padding: 8,
//         borderRadius: 6,
//         boxShadow: '0 6px 18px rgba(0,0,0,0.08)'
//       }}>
//         <div style={{ fontSize: 13, fontWeight: 700 }}>Mappls</div>
//         <div style={{ fontSize: 12, marginTop: 4 }}>Status: <strong>{status}</strong></div>
//       </div>
//     </div>
//   );
// }
