/* src/components/X_MapplsClientMap.js | UNUSED - RouteEye - Professional Traffic Intelligence | Sree | 07 Dec 2025 */
/* ------------------------------------------------------------------------------- */
'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * MapplsClientMap - with Traffic toggle
 *
 * - Loads Mappls SDK from apis.mappls.com loader
 * - Instantiates with new mappls.Map("containerId", options)
 * - Adds a small UI control to toggle Traffic layer on/off
 *
 * Behavior:
 * - enableTraffic() calls mappls.traffic({ map })
 * - disableTraffic() tries to call mappls.traffic.hide() (if available),
 *   otherwise attempts to remove traffic layers/sources heuristically.
 *
 * Notes:
 * - This is defensive: Mappls SDK variations exist, so the disabling logic
 *   tries multiple approaches to avoid leaving an orphaned layer.
 * - Keep NEXT_PUBLIC_MAPPLS_MAP_KEY set in env and whitelisted domain.
 */

export default function MapplsClientMap({ mapKey, origin = null, destination = null }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const trafficRef = useRef({ enabled: false, controller: null });
  const [status, setStatus] = useState('init');

  const effectiveKey =
    mapKey || (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY) || '';

  useEffect(() => {
    if (!containerRef.current) {
      setStatus('no-container');
      return;
    }
    if (!effectiveKey) {
      setStatus('missing-key');
      console.warn('MapplsClientMap: NEXT_PUBLIC_MAPPLS_MAP_KEY not set');
      return;
    }

    setStatus('loading-sdk');

    const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(
      effectiveKey
    )}/map_sdk?layer=vector&v=3.0`;

    // avoid duplicate injection
    if (document.querySelector(`script[data-mappls-loader][src="${sdkUrl}"]`)) {
      setStatus('sdk-already-injected');
      initMapIfReady();
      return;
    }

    const s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-mappls-loader', '1');
    s.src = sdkUrl;

    s.onload = () => {
      setStatus('sdk-loaded');
      initMapIfReady();
    };
    s.onerror = (e) => {
      console.error('Mappls SDK load error', e);
      setStatus('sdk-load-error');
    };

    document.head.appendChild(s);

    function initMapIfReady() {
      setTimeout(() => {
        if (!window.mappls) {
          console.warn('Mappls SDK loaded but window.mappls missing');
          setStatus('sdk-no-global');
          return;
        }
        try {
          const id = 'mappls-root-container';
          if (containerRef.current && !containerRef.current.id) containerRef.current.id = id;

          const opts = {
            center: [77.5946, 12.9716], // [lng, lat]
            zoom: 12,
          };

          const mp = window.mappls;
          const mapInstance = new mp.Map(id, opts);
          mapRef.current = mapInstance;
          setStatus('map-ready');

          // initial route draw or other init actions can be placed here
        } catch (err) {
          console.error('Mappls init error', err);
          setStatus('map-init-failed');
        }
      }, 150);
    }

    return () => {
      try {
        if (mapRef.current && typeof mapRef.current.remove === 'function') {
          mapRef.current.remove();
        }
      } catch (e) { }
    };
  }, [effectiveKey]);

  // TRAFFIC API: enable and disable functions (defensive)
  const enableTraffic = async () => {
    if (!mapRef.current || !window.mappls) {
      console.warn('enableTraffic: map or mappls SDK not ready');
      return;
    }
    try {
      // per sample: mappls.traffic({map: map});
      const controller = await safeCallMapplsTrafficOn(mapRef.current);
      trafficRef.current = { enabled: true, controller };
      setStatus((s) => (s === 'map-ready' ? 'traffic-on' : s));
    } catch (err) {
      console.error('enableTraffic failed', err);
    }
  };

  const disableTraffic = async () => {
    if (!mapRef.current || !window.mappls) {
      console.warn('disableTraffic: map or mappls SDK not ready');
      return;
    }
    try {
      // Try to hide via SDK if provided
      const did = await safeCallMapplsTrafficOff(mapRef.current, trafficRef.current.controller);
      trafficRef.current = { enabled: !did, controller: null };
      setStatus((s) => (s === 'traffic-on' ? 'map-ready' : s));
    } catch (err) {
      console.error('disableTraffic failed', err);
    }
  };

  // Toggle wrapper
  const toggleTraffic = async () => {
    if (!trafficRef.current.enabled) {
      await enableTraffic();
    } else {
      await disableTraffic();
    }
  };

  // Best-effort: call mappls.traffic({map}) and return controller if any
  async function safeCallMapplsTrafficOn(mapInstance) {
    try {
      // Preferred CALL: library exposes mappls.traffic({ map })
      if (window.mappls && typeof window.mappls.traffic === 'function') {
        // call it and keep return if any
        const maybeController = window.mappls.traffic({ map: mapInstance });
        return maybeController || null;
      }

      // Some SDKs might expose traffic under mappls.layers or mappls.traffic.add
      if (window.mappls && window.mappls.layers && typeof window.mappls.layers.traffic === 'function') {
        try {
          return window.mappls.layers.traffic(mapInstance) || null;
        } catch (e) { }
      }

      // fallback: no official traffic api found — try to add a tile layer if documented
      console.warn('safeCallMapplsTrafficOn: no mappls.traffic() function found; traffic may not be supported on this SDK build.');
      return null;
    } catch (err) {
      console.error('safeCallMapplsTrafficOn error', err);
      return null;
    }
  }

  // Best-effort removal/hide:
  async function safeCallMapplsTrafficOff(mapInstance, controller) {
    try {
      // If controller returned earlier and has hide/remove, call it
      if (controller && typeof controller.hide === 'function') {
        try {
          controller.hide();
          return true;
        } catch (e) { }
      }
      if (controller && typeof controller.remove === 'function') {
        try {
          controller.remove();
          return true;
        } catch (e) { }
      }

      // If SDK exposes a direct hide function: mappls.traffic.hide()
      if (window.mappls && window.mappls.traffic && typeof window.mappls.traffic.hide === 'function') {
        try {
          window.mappls.traffic.hide();
          return true;
        } catch (e) { }
      }

      // Heuristic: remove layers/sources that look like traffic (common prefixes)
      if (mapInstance && typeof mapInstance.getStyle === 'function') {
        try {
          // Attempt to remove layers with 'traffic' in id
          const style = mapInstance.getStyle && mapInstance.getStyle();
          const candidateLayers = (style?.layers || []).map((l) => l.id).filter((id) => /traffic/i.test(id));
          for (const lid of candidateLayers) {
            try {
              if (mapInstance.getLayer && mapInstance.getLayer(lid)) mapInstance.removeLayer(lid);
            } catch (e) { }
          }
          // also remove sources named like 'traffic'
          const candidateSources = Object.keys((style && style.sources) || {}).filter((s) => /traffic/i.test(s));
          for (const sid of candidateSources) {
            try {
              if (mapInstance.getSource && mapInstance.getSource(sid)) mapInstance.removeSource(sid);
            } catch (e) { }
          }
          if (candidateLayers.length || candidateSources.length) return true;
        } catch (e) {
          // ignore
        }
      }

      // Nothing we could detect; return false so caller knows traffic may still be active
      return false;
    } catch (err) {
      console.error('safeCallMapplsTrafficOff error', err);
      return false;
    }
  }

  // UI: small traffic toggle button overlay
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
          zIndex: 80,
          background: 'white',
          padding: 8,
          borderRadius: 8,
          boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
          fontFamily: 'Inter, system-ui, Arial',
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700 }}>Mappls</div>
        <div style={{ fontSize: 12, marginTop: 6 }}>
          Status: <strong>{status}</strong>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          right: 12,
          top: 12,
          zIndex: 85,
          display: 'flex',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <button
          onClick={toggleTraffic}
          title="Toggle traffic overlay"
          style={{
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid rgba(0,0,0,0.08)',
            background: trafficRef.current.enabled ? '#ef4444' : '#fff',
            color: trafficRef.current.enabled ? '#fff' : '#111',
            cursor: 'pointer',
            fontWeight: 700,
          }}
        >
          {trafficRef.current.enabled ? 'Traffic ON' : 'Traffic OFF'}
        </button>
      </div>
    </div>
  );
}

/* - - - - - - - - - - - - - - - - */