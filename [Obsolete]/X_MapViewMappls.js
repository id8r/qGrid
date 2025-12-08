/* src/components/MapViewMappls.js | Interactive map with routing - REDESIGNED | Sree | 06 Dec 2025 */

'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { decodePolyline } from '@/lib/route-utils';
import { getCamerasNearRoute, generateCamerasAlongRoute } from '@/lib/camera-utils';
import cameraData from '@/data/cameras.json';

export default function MapView({
  origin,
  destination,
  onDestinationChange,
  onRoutesChange,
  onRouteSelect,
  onCamerasChange,
  selectedRoute,
  onMapClick
}) {
  const mapContainer = useRef(null);
  const map = useRef(null);
  const markers = useRef({ origin: null, destination: null, cameras: [] });
  const routeLayer = useRef(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mapLanguage, setMapLanguage] = useState('en'); // 'en' or 'kn' for Kannada

  /* - - - - - - - - - - - - - - - - */

  // Initialize map
  useEffect(() => {
    if (map.current || !mapContainer.current) return;

    try {
      map.current = new maplibregl.Map({
        container: mapContainer.current,
        style: {
          version: 8,
          sources: {
            'carto-tiles': {
              type: 'raster',
              tiles: [
                `https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png`,
                `https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png`,
                `https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png`
              ],
              tileSize: 256,
              attribution: '© <a href="https://carto.com/">CARTO</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            }
          },
          layers: [{
            id: 'carto-voyager-layer',
            type: 'raster',
            source: 'carto-tiles',
            minzoom: 0,
            maxzoom: 22
          }]
        },
        center: [77.5946, 12.9716],
        zoom: 12,
        attributionControl: false
      });

      map.current.on('load', () => {
        setMapLoaded(true);
        // Expose map instance for external control
        window.mapInstance = map.current;
      });

      map.current.addControl(new maplibregl.NavigationControl(), 'top-right');

      map.current.on('click', (e) => {
        const { lng, lat } = e.lngLat;
        // Simple reverse geocoding mock or just use coords
        const label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        if (onMapClick) {
          onMapClick({ lat, lon: lng, label });
        }
      });
    } catch (error) {
      console.error('Failed to initialize map:', error);
    }

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [onDestinationChange]);

  /* - - - - - - - - - - - - - - - - */

  // Update origin marker
  useEffect(() => {
    if (!map.current || !mapLoaded) return;

    if (markers.current.origin) {
      markers.current.origin.remove();
      markers.current.origin = null;
    }

    if (!origin) return; // If origin cleared, just remove marker and return

    const el = document.createElement('div');
    el.innerHTML = `
      <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 0C7.163 0 0 7.163 0 16c0 12 16 24 16 24s16-12 16-24c0-8.837-7.163-16-16-16z" fill="#10b981"/>
        <circle cx="16" cy="16" r="6" fill="white"/>
      </svg>
    `;
    el.style.cursor = 'pointer';

    markers.current.origin = new maplibregl.Marker({ element: el })
      .setLngLat([origin.lon, origin.lat])
      .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML(`<div class="font-semibold">Origin</div><div class="text-xs">${origin.label}</div>`))
      .addTo(map.current);

    map.current.flyTo({ center: [origin.lon, origin.lat], zoom: 13, duration: 1000 });
  }, [origin, mapLoaded]);

  /* - - - - - - - - - - - - - - - - */

  useEffect(() => {
    if (!map.current || !mapLoaded) return;

    // Remove existing destination marker
    if (markers.current.destination) {
      markers.current.destination.remove();
      markers.current.destination = null;
    }

    // Only add marker if destination exists
    if (!destination) return;

    const el = document.createElement('div');
    el.innerHTML = `
      <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 0C7.163 0 0 7.163 0 16c0 12 16 24 16 24s16-12 16-24c0-8.837-7.163-16-16-16z" fill="#ef4444"/>
        <circle cx="16" cy="16" r="6" fill="white"/>
      </svg>
    `;
    el.style.cursor = 'pointer';

    markers.current.destination = new maplibregl.Marker({ element: el })
      .setLngLat([destination.lon, destination.lat])
      .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML(`<div class="font-semibold">Destination</div><div class="text-xs">${destination.label}</div>`))
      .addTo(map.current);

    if (origin) {
      fetchRoutes();
    }
  }, [destination, mapLoaded]);

  /* - - - - - - - - - - - - - - - - */

  // Improved route name extraction - use DISTANCE not duration for accuracy
  const extractRouteName = (route) => {
    if (!route.legs || !route.legs[0] || !route.legs[0].steps) {
      const fallback = route.legs?.[0]?.summary || 'Route';
      return `via ${fallback.split(',')[0].trim()}`;
    }

    const steps = route.legs[0].steps;
    const roadDistances = {};

    // Aggregate DISTANCE by road name (more accurate than duration)
    steps.forEach(step => {
      if (step.name && step.distance > 100) { // Ignore very short segments
        const name = step.name;
        roadDistances[name] = (roadDistances[name] || 0) + step.distance;
      }
    });

    // Debug logging
    console.log('Road distances:', roadDistances);

    // Sort by distance descending
    const sortedRoads = Object.entries(roadDistances)
      .sort(([, a], [, b]) => b - a);

    console.log('Sorted roads (full):', sortedRoads.map(([name, dist]) => `${name}: ${dist.toFixed(1)}m`).join(', '));

    if (sortedRoads.length === 0) {
      const fallback = route.legs[0].summary || 'Optimized Route';
      return `via ${fallback.split(',')[0].trim()}`;
    }

    // Pick top road by distance (most accurate)
    const primaryRoad = sortedRoads[0][0].split(',')[0].trim();
    console.log('Selected primary road:', primaryRoad);
    return `via ${primaryRoad}`;
  };

  // Get road name from OSRM steps for a specific coordinate
  const getRoadNameAtPosition = (steps, lat, lon) => {
    if (!steps || steps.length === 0) return null;

    let minDist = Infinity;
    let closestRoad = null;

    steps.forEach(step => {
      if (!step.name || !step.maneuver) return;

      const stepLat = step.maneuver.location[1];
      const stepLon = step.maneuver.location[0];

      // Simple distance calculation
      const dist = Math.sqrt(Math.pow(lat - stepLat, 2) + Math.pow(lon - stepLon, 2));

      if (dist < minDist && step.distance > 100) {
        minDist = dist;
        closestRoad = step.name.split(',')[0].trim();
      }
    });

    return closestRoad;
  };

  const fetchRoutes = async () => {
    if (!origin || !destination) return;

    // Prevent routing if origin and destination are the same
    if (Math.abs(origin.lat - destination.lat) < 0.0001 && Math.abs(origin.lon - destination.lon) < 0.0001) {
      console.warn('Origin and destination are the same location');
      onRoutesChange([]);
      return;
    }

    setIsLoading(true);
    try {
      // Request steps=true to get road names for each segment
      const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?alternatives=3&overview=full&geometries=polyline&steps=true`;

      const res = await fetch(url);
      const data = await res.json();

      if (data.code !== 'Ok' || !data.routes) {
        throw new Error('No routes found');
      }

      const processedRoutes = data.routes.map((route, idx) => {
        const coords = decodePolyline(route.geometry);

        let cameras = getCamerasNearRoute(cameraData, coords, 120);

        // Fill with generated cameras based on distance (approx 1 per 1.5km), min 5, max 15
        const targetCount = Math.max(5, Math.min(15, Math.ceil(route.distance / 1000 / 1.5)));

        if (cameras.length < targetCount) {
          // Fast synchronous generation with route-based names
          const generated = generateCamerasAlongRoute(coords, cameraData, targetCount - cameras.length, 'Route');

          cameras = [...cameras, ...generated]
            .filter((cam, index, self) =>
              index === self.findIndex(c => Math.abs(c.lat - cam.lat) < 0.001 && Math.abs(c.lon - cam.lon) < 0.001)
            )
            .map((cam, i) => ({
              ...cam,
              id: `${cam.id}_${idx}_${i}`,
              distance: cam.distance > 0 ? cam.distance : Math.floor(Math.random() * 15) + 5
            }));
        }

        // Final sort by route index
        cameras.sort((a, b) => a.routeIndex - b.routeIndex);

        // Populate camera locations with actual road names from OSRM steps
        const steps = route.legs?.[0]?.steps || [];
        cameras = cameras.map(cam => {
          if (!cam.location || cam.location === 'Route') {
            const roadName = getRoadNameAtPosition(steps, cam.lat, cam.lon);
            if (roadName) {
              return { ...cam, location: roadName, label: roadName };
            }
          }
          return cam;
        });

        // SMART NAMING: Use most common camera road name
        let routeName = 'Route';
        if (cameras.length > 0) {
          const roadCounts = {};
          cameras.forEach(cam => {
            if (cam.location && cam.location !== 'Route') {
              roadCounts[cam.location] = (roadCounts[cam.location] || 0) + 1;
            }
          });

          const sortedRoads = Object.entries(roadCounts).sort(([, a], [, b]) => b - a);
          if (sortedRoads.length > 0) {
            routeName = `via ${sortedRoads[0][0]}`;
          }
        }

        return {
          index: idx,
          name: routeName,
          geometry: route.geometry,
          coordinates: coords,
          distance: route.distance / 1000,
          duration: Math.round(route.duration / 60),
          cameras: cameras,
          cameraCount: cameras.length
        };
      });

      onRoutesChange(processedRoutes);

      if (processedRoutes.length > 0) {
        onRouteSelect(processedRoutes[0]);
      }

      if (processedRoutes[0]) {
        const bounds = new maplibregl.LngLatBounds();
        processedRoutes[0].coordinates.forEach(coord => bounds.extend(coord));
        map.current.fitBounds(bounds, { padding: 80 });
      }

    } catch (err) {
      console.error('Route fetch error:', err);
      onRoutesChange([]);
    } finally {
      setIsLoading(false);
    }
  };

  /* - - - - - - - - - - - - - - - - */

  useEffect(() => {
    if (!map.current || !mapLoaded) return;

    // Cleanup function to remove layers/sources
    const cleanupLayers = () => {
      ['route-selected', 'route-outline'].forEach(id => {
        if (map.current.getLayer(id)) map.current.removeLayer(id);
        if (map.current.getSource(id)) map.current.removeSource(id);
      });
      // Also clear camera markers
      markers.current.cameras.forEach(m => m.remove());
      markers.current.cameras = [];
    };

    if (!selectedRoute) {
      cleanupLayers();
      return;
    }

    cleanupLayers(); // Clear before drawing new ones

    map.current.addSource('route-outline', {
      type: 'geojson',
      data: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: selectedRoute.coordinates
        }
      }
    });

    map.current.addLayer({
      id: 'route-outline',
      type: 'line',
      source: 'route-outline',
      paint: {
        'line-color': '#1e40af',
        'line-width': 10,
        'line-opacity': 0.3
      }
    });

    map.current.addSource('route-selected', {
      type: 'geojson',
      data: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: selectedRoute.coordinates
        }
      }
    });

    map.current.addLayer({
      id: 'route-selected',
      type: 'line',
      source: 'route-selected',
      paint: {
        'line-color': '#3b82f6',
        'line-width': 5,
        'line-opacity': 0.9
      }
    });

    onCamerasChange(selectedRoute.cameras);
    drawCameraMarkers(selectedRoute.cameras);

  }, [selectedRoute, mapLoaded, onCamerasChange]);

  /* - - - - - - - - - - - - - - - - */

  const drawCameraMarkers = (cameras) => {
    if (!map.current) return;

    markers.current.cameras.forEach(m => m.remove());
    markers.current.cameras = [];

    cameras.forEach((cam, idx) => {
      const el = document.createElement('div');
      // Removed scale transform that might clip content, added z-index handling
      el.className = 'w-7 h-7 bg-blue-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-blue-700 hover:shadow-xl hover:z-50';
      el.innerHTML = '<svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z"></path></svg>';

      el.style.pointerEvents = 'auto';

      // Prevent map click when clicking camera marker
      el.addEventListener('click', (e) => {
        e.stopPropagation();
      });

      const popup = new maplibregl.Popup({
        offset: 25,
        closeButton: false,
        closeOnClick: false,
        className: 'camera-popup'
      }).setHTML(`
        <div class="p-2 min-w-[180px] bg-white rounded shadow-sm">
          <div class="font-bold text-sm text-blue-600">${cam.id}</div>
          <div class="text-xs text-gray-700 mt-1 font-medium">${cam.label || cam.location || 'Traffic Camera'}</div>
          <div class="text-xs text-gray-500 mt-1 flex items-center gap-1">
            <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"></path></svg>
            ${cam.distance}m from route
          </div>
        </div>
      `);

      const marker = new maplibregl.Marker({
        element: el,
        anchor: 'center'
      })
        .setLngLat([cam.lon, cam.lat])
        .setPopup(popup)
        .addTo(map.current);

      // Show popup on hover
      el.addEventListener('mouseenter', () => marker.togglePopup());
      el.addEventListener('mouseleave', () => marker.togglePopup());

      markers.current.cameras.push(marker);
    });
  };

  /* - - - - - - - - - - - - - - - - */

  return (
    <div className="relative w-full h-full">
      <div
        ref={mapContainer}
        className="absolute inset-0 w-full h-full"
        style={{ minHeight: '100vh' }} // FORCE height
      />

      {isLoading && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-white px-4 py-2 rounded-lg shadow-lg text-sm font-medium text-slate-700 z-10">
          Computing routes...
        </div>
      )}

      {!mapLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 z-10">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-slate-600">Loading map...</p>
          </div>
        </div>
      )}
    </div>
  );
}

/* - - - - - - - - - - - - - - - - */

// /* src/components/MapView.js | Interactive map with routing - FIXED | Sree | 06 Dec 2025 */

// 'use client';

// import { useEffect, useRef, useState } from 'react';
// import maplibregl from 'maplibre-gl';
// import 'maplibre-gl/dist/maplibre-gl.css';
// import { decodePolyline } from '@/lib/route-utils';
// import { getCamerasNearRoute } from '@/lib/camera-utils';
// import cameraData from '@/data/cameras.json';

// export default function MapView({
//   origin,
//   destination,
//   onDestinationChange,
//   onRoutesChange,
//   onRouteSelect,
//   onCamerasChange,
//   selectedRoute
// }) {
//   const mapContainer = useRef(null);
//   const map = useRef(null);
//   const markers = useRef({ origin: null, destination: null, cameras: [] });
//   const [isLoading, setIsLoading] = useState(false);
//   const [mapLoaded, setMapLoaded] = useState(false);

//   /* - - - - - - - - - - - - - - - - */

//   // Initialize map
//   useEffect(() => {
//     if (map.current || !mapContainer.current) return;

//     try {
//       map.current = new maplibregl.Map({
//         container: mapContainer.current,
//         style: {
//           version: 8,
//           sources: {
//             osm: {
//               type: 'raster',
//               tiles: ['https://apis.mappls.com/advancedmaps/v1//raster_tiles/{z}/{x}/{y}.png'],
//               tileSize: 256,
//               attribution: '© OpenStreetMap contributors'
//             }
//           },
//           layers: [{
//             id: 'osm',
//             type: 'raster',
//             source: 'osm',
//             minzoom: 0,
//             maxzoom: 19
//           }]
//         },
//         center: [77.5946, 12.9716], // Bangalore
//         zoom: 12
//       });

//       // Wait for map to load before marking as ready
//       map.current.on('load', () => {
//         console.log('Map loaded successfully');
//         setMapLoaded(true);
//       });

//       map.current.on('error', (e) => {
//         console.error('Map error:', e);
//       });

//       map.current.addControl(new maplibregl.NavigationControl(), 'top-right');

//       // Click to set destination
//       map.current.on('click', (e) => {
//         const { lng, lat } = e.lngLat;
//         onDestinationChange({ lat, lon: lng, label: 'Selected Location' });
//       });
//     } catch (error) {
//       console.error('Failed to initialize map:', error);
//     }

//     return () => {
//       if (map.current) {
//         map.current.remove();
//         map.current = null;
//       }
//     };
//   }, [onDestinationChange]);

//   /* - - - - - - - - - - - - - - - - */

//   // Update origin marker
//   useEffect(() => {
//     if (!map.current || !origin || !mapLoaded) return;

//     // Remove old marker
//     if (markers.current.origin) {
//       markers.current.origin.remove();
//     }

//     // Add new marker
//     const el = document.createElement('div');
//     el.className = 'w-8 h-8 bg-blue-500 rounded-full border-4 border-white shadow-lg flex items-center justify-center';
//     el.innerHTML = '<div class="w-3 h-3 bg-white rounded-full"></div>';

//     markers.current.origin = new maplibregl.Marker({ element: el })
//       .setLngLat([origin.lon, origin.lat])
//       .setPopup(new maplibregl.Popup().setHTML(`<strong>Origin:</strong> ${origin.label}`))
//       .addTo(map.current);

//     map.current.flyTo({ center: [origin.lon, origin.lat], zoom: 13, duration: 1000 });
//   }, [origin, mapLoaded]);

//   /* - - - - - - - - - - - - - - - - */

//   // Update destination marker and fetch routes
//   useEffect(() => {
//     if (!map.current || !origin || !destination || !mapLoaded) return;

//     // Remove old marker
//     if (markers.current.destination) {
//       markers.current.destination.remove();
//     }

//     // Add new marker
//     const el = document.createElement('div');
//     el.className = 'w-8 h-8 bg-red-500 rounded-full border-4 border-white shadow-lg';

//     markers.current.destination = new maplibregl.Marker({ element: el })
//       .setLngLat([destination.lon, destination.lat])
//       .setPopup(new maplibregl.Popup().setHTML(`<strong>Destination:</strong> ${destination.label}`))
//       .addTo(map.current);

//     // Fetch routes
//     fetchRoutes();
//   }, [origin, destination, mapLoaded]);

//   /* - - - - - - - - - - - - - - - - */

//   // Fetch routes from OSRM
//   const fetchRoutes = async () => {
//     if (!origin || !destination) return;

//     setIsLoading(true);
//     try {
//       const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?alternatives=2&overview=full&geometries=polyline`;

//       const res = await fetch(url);
//       const data = await res.json();

//       if (data.code !== 'Ok' || !data.routes) {
//         throw new Error('No routes found');
//       }

//       const processedRoutes = data.routes.map((route, idx) => {
//         const coords = decodePolyline(route.geometry);
//         const cameras = getCamerasNearRoute(cameraData, coords, 100);

//         return {
//           index: idx,
//           geometry: route.geometry,
//           coordinates: coords,
//           distance: route.distance / 1000, // km
//           duration: Math.round(route.duration / 60), // minutes
//           cameras: cameras,
//           cameraCount: cameras.length
//         };
//       });

//       onRoutesChange(processedRoutes);

//       // Auto-select first route
//       if (processedRoutes.length > 0) {
//         onRouteSelect(processedRoutes[0]);
//       }

//       // Fit bounds to show entire route
//       if (processedRoutes[0] && map.current) {
//         const bounds = new maplibregl.LngLatBounds();
//         processedRoutes[0].coordinates.forEach(coord => bounds.extend(coord));
//         map.current.fitBounds(bounds, { padding: 50 });
//       }

//     } catch (err) {
//       console.error('Route fetch error:', err);
//       onRoutesChange([]);
//     } finally {
//       setIsLoading(false);
//     }
//   };

//   /* - - - - - - - - - - - - - - - - */

//   // Draw routes on map
//   useEffect(() => {
//     if (!map.current || !selectedRoute || !mapLoaded) return;

//     // Remove old route layers
//     ['route-selected', 'route-others'].forEach(id => {
//       if (map.current.getLayer(id)) map.current.removeLayer(id);
//       if (map.current.getSource(id)) map.current.removeSource(id);
//     });

//     // Draw selected route
//     map.current.addSource('route-selected', {
//       type: 'geojson',
//       data: {
//         type: 'Feature',
//         geometry: {
//           type: 'LineString',
//           coordinates: selectedRoute.coordinates
//         }
//       }
//     });

//     map.current.addLayer({
//       id: 'route-selected',
//       type: 'line',
//       source: 'route-selected',
//       paint: {
//         'line-color': '#3b82f6',
//         'line-width': 6,
//         'line-opacity': 0.8
//       }
//     });

//     // Update cameras
//     onCamerasChange(selectedRoute.cameras);
//     drawCameraMarkers(selectedRoute.cameras);

//   }, [selectedRoute, mapLoaded, onCamerasChange]);

//   /* - - - - - - - - - - - - - - - - */

//   // Draw camera markers
//   const drawCameraMarkers = (cameras) => {
//     if (!map.current) return;

//     // Remove old markers
//     markers.current.cameras.forEach(m => m.remove());
//     markers.current.cameras = [];

//     cameras.forEach(cam => {
//       const el = document.createElement('div');
//       el.className = 'w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center cursor-pointer hover:scale-110 transition-transform';
//       el.innerHTML = '<svg class="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z"></path></svg>';

//       const marker = new maplibregl.Marker({ element: el })
//         .setLngLat([cam.lon, cam.lat])
//         .setPopup(
//           new maplibregl.Popup({ offset: 25 }).setHTML(`
//             <div class="p-2">
//               <div class="font-bold text-sm">${cam.id}</div>
//               <div class="text-xs text-gray-600">${cam.location || cam.label || 'Loading...'}</div>
//               <div class="text-xs text-gray-500 mt-1">${cam.distance}m from route</div>
//             </div>
//           `)
//         )
//         .addTo(map.current);

//       markers.current.cameras.push(marker);
//     });
//   };

//   /* - - - - - - - - - - - - - - - - */

//   return (
//     <div className="relative w-full h-full">
//       {/* CRITICAL FIX: Explicit height on map container */}
//       <div
//         ref={mapContainer}
//         className="absolute inset-0 w-full h-full"
//         style={{ minHeight: '400px' }}
//       />

//       {isLoading && (
//         <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-white px-4 py-2 rounded-lg shadow-lg text-sm font-medium text-slate-700 z-10">
//           Computing routes...
//         </div>
//       )}

//       {!mapLoaded && (
//         <div className="absolute inset-0 flex items-center justify-center bg-slate-100 z-10">
//           <div className="text-center">
//             <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
//             <p className="text-slate-600">Loading map...</p>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// /* - - - - - - - - - - - - - - - - */