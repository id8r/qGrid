// src/components/MapplsClientMap.js
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import turfPointToLine from '@turf/point-to-line-distance'; // used via turf import below
import * as turf from '@turf/turf';

// Camera icon (public/icons/camera.svg) and fallback snapshot are used in UI
const SDK_SRC_TEMPLATE = (key) => `https://apis.mapmyindia.com/advancedmaps/v1/${key}/map_load?v=1.0`; // Mappls SDK loader URL style

export default function MapplsClientMap({
  mapKey, // recommended to be provided via NEXT_PUBLIC_MAPPLS_MAP_KEY in dev
  onRoutesChange,
  onRouteSelect,
  onCamerasChange,
  initialCenter = { lat: 12.9716, lon: 77.5946 }
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [initError, setInitError] = useState(null);

  // Dynamically inject Mappls SDK with provided key
  useEffect(() => {
    if (!mapKey) {
      setInitError('Missing client map key. Set NEXT_PUBLIC_MAPPLS_MAP_KEY in your .env.local for dev.');
      return;
    }

    if (typeof window === 'undefined') return;
    if (window.mappls && sdkLoaded) return;

    const src = SDK_SRC_TEMPLATE(mapKey);

    // Create script tag if not present
    if (!document.querySelector(`script[data-mappls]`)) {
      const s = document.createElement('script');
      s.setAttribute('data-mappls', '1');
      s.async = true;
      s.src = src;
      s.onload = () => {
        setSdkLoaded(true);
      };
      s.onerror = (e) => {
        setInitError(`Failed to load Mappls SDK: ${e?.message || 'network error'}`);
      };
      document.head.appendChild(s);
    } else {
      setSdkLoaded(true);
    }
  }, [mapKey]);

  // Initialize map when SDK present
  useEffect(() => {
    if (!sdkLoaded) return;
    if (!containerRef.current) return;
    if (!window.mappls) {
      setInitError('mappls global not found after SDK load.');
      return;
    }

    try {
      // instantiate Mappls class and Map as per new API: `new mappls.Map("containerId", options)`
      const opts = {
        center: [initialCenter.lon, initialCenter.lat],
        zoom: 12,
        style: 'standard',
        // If the SDK exposes other options, set here
      };

      // Some Mappls SDK variants expose `mappls.Map(container, options)` or `new mappls.Map(...)`.
      // Trying both patterns robustly:
      let mapInstance = null;
      try {
        // preferred: new mappls.Map(containerId, options)
        mapInstance = new window.mappls.Map(containerRef.current, opts);
      } catch (e) {
        // fallback: window.mappls.Map({...})
        if (typeof window.mappls.Map === 'function') {
          mapInstance = window.mappls.Map(containerRef.current, opts);
        }
      }

      if (!mapInstance) {
        setInitError('Unable to create Mappls map instance');
        return;
      }

      mapRef.current = mapInstance;

      // Add a simple marker for center
      if (mapInstance && mapInstance.addMarker) {
        // not all SDKs have addMarker helper — skip if absent
      }

      // Expose on global for debugging (dev only)
      window._mappls_instance = mapInstance;

      // Map ready event (SDK-specific)
      if (mapInstance.on && typeof mapInstance.on === 'function') {
        mapInstance.on('load', () => {
          // loaded: run any post-load logic
        });
      }

    } catch (err) {
      console.error('Map init error', err);
      setInitError(String(err));
    }

    return () => {
      try {
        if (mapRef.current && mapRef.current.remove) {
          mapRef.current.remove();
        }
      } catch (e) { /* ignore */ }
    };
  }, [sdkLoaded]);

  // Camera drawing utility: draw clusterable markers using DOM markers if map supports (SDK dependant)
  const drawCamerasFromGeoJSON = (geojson) => {
    if (!mapRef.current) return;
    // Conservative approach: if SDK exposes addLayer / addSource (Mapbox-like), use it.
    try {
      if (mapRef.current.addSource && mapRef.current.addLayer) {
        // Remove previous layers/sources if exist
        ['cameras-src', 'cameras-clusters', 'cameras-unclustered'].forEach(id => {
          if (mapRef.current.getLayer && mapRef.current.getLayer(id)) {
            mapRef.current.removeLayer(id);
          }
          if (mapRef.current.getSource && mapRef.current.getSource(id)) {
            mapRef.current.removeSource(id);
          }
        });

        mapRef.current.addSource('cameras-src', {
          type: 'geojson',
          data: geojson,
          cluster: true,
          clusterRadius: 50
        });

        // cluster circles
        mapRef.current.addLayer({
          id: 'cameras-clusters',
          type: 'circle',
          source: 'cameras-src',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#f97316',
            'circle-radius': 16
          }
        });

        // cluster count
        mapRef.current.addLayer({
          id: 'cameras-cluster-count',
          type: 'symbol',
          source: 'cameras-src',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': '{point_count_abbreviated}',
            'text-size': 12
          },
          paint: {
            'text-color': '#fff'
          }
        });

        // unclustered points
        mapRef.current.addLayer({
          id: 'cameras-unclustered',
          type: 'symbol',
          source: 'cameras-src',
          filter: ['!', ['has', 'point_count']],
          layout: {
            'icon-image': 'camera-icon', // NOTE: requires adding icon to map sprite; fallback below
            'icon-size': 0.9
          }
        });

      } else {
        // Fallback DOM markers
        // Remove old markers
        markersRef.current.forEach(m => {
          try { m.remove(); } catch (e) { }
        });
        markersRef.current = [];

        geojson.features.forEach((f) => {
          if (!f.geometry) return;
          const [lng, lat] = f.geometry.coordinates;
          // create small DOM node
          const el = document.createElement('div');
          el.className = 'map-camera-marker';
          el.style.width = '28px';
          el.style.height = '28px';
          el.style.background = '#2563eb';
          el.style.border = '2px solid white';
          el.style.borderRadius = '50%';
          el.style.display = 'flex';
          el.style.alignItems = 'center';
          el.style.justifyContent = 'center';
          el.style.color = 'white';
          el.style.fontSize = '9px';
          el.style.cursor = 'pointer';
          el.innerText = 'CAM';

          // Many Mappls SDKs have Marker constructor similar to mapbox / maplibre
          if (mapRef.current && mapRef.current.Marker) {
            const marker = new mapRef.current.Marker({ element: el }).setLngLat([lng, lat]).addTo(mapRef.current);
            markersRef.current.push(marker);
          } else {
            // If no convenient Marker constructor, try SDK-specific addMarker
            if (mapRef.current.addMarker) {
              try {
                mapRef.current.addMarker({ lat, lng, element: el });
              } catch (e) { /* ignore */ }
            }
          }
        });
      }
    } catch (err) {
      console.error('drawCamerasFromGeoJSON error', err);
    }
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} id="mappls-client-container" className="absolute inset-0 w-full h-full" />
      {initError && (
        <div className="absolute inset-0 flex items-center justify-center z-40">
          <div className="bg-white p-4 rounded shadow">
            <div className="text-sm text-red-600 font-bold">Map Initialization Error</div>
            <div className="text-xs text-gray-600 mt-2">{initError}</div>
          </div>
        </div>
      )}
    </div>
  );
}
