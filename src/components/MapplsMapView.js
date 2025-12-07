/* src/components/MapplsMapView.js | Mappls Integration - Fixed Init | Sree | 07 Dec 2025 */

'use client';

import { useEffect, useRef, useState } from 'react';
import { mappls } from 'mappls-web-maps'; // Named import is correct per README
import { decodePolyline } from '@/lib/route-utils';
import { getCamerasNearRoute, generateCamerasAlongRoute } from '@/lib/camera-utils';
import cameraData from '@/data/cameras.json';

export default function MapplsMapView({
    origin,
    destination,
    onDestinationChange,
    onRoutesChange,
    onRouteSelect,
    onCamerasChange,
    selectedRoute
}) {
    const mapContainer = useRef(null);
    const mapInstance = useRef(null);
    const mapplsClassObject = useRef(null); // Keep reference to SDK instance
    const markers = useRef({ origin: null, destination: null, cameras: [] });
    const polylineRef = useRef(null);
    const [mapLoaded, setMapLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Load API Key from environment
    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY;

    /* - - - - - - - - - - - - - - - - */

    const [initError, setInitError] = useState(null);

    // Initialize Map
    useEffect(() => {
        if (mapInstance.current || !mapContainer.current) return;

        if (!MAP_KEY) {
            setInitError("Missing Mappls API Key");
            return;
        }

        const initializeMap = () => {
            // 1. Create Instance
            mapplsClassObject.current = new mappls();

            // 2. Define Load Object
            const loadObject = {
                map: true,
                version: '3.0',
                libraries: ['polydraw'], // Optional, adding for safety
                plugins: []
            };

            // Set a timeout to catch silent failures (common with Domain auth issues)
            const timeoutId = setTimeout(() => {
                if (!mapInstance.current) {
                    setInitError("Initialization timed out. Check Domain Whitelist in Mappls Console.");
                }
            }, 8000);

            // 3. Initialize
            mapplsClassObject.current.initialize(MAP_KEY, loadObject, () => {
                clearTimeout(timeoutId); // Clear timeout on success
                console.log("Mappls SDK Initialized");

                // 4. Create Map via Instance Method (NOT new mappls.Map)
                // Note: The 'id' property must match the DIV id.
                const newMap = mapplsClassObject.current.Map({
                    id: "mappls-map-container", // Matching DIV ID below
                    properties: {
                        center: [12.9716, 77.5946],
                        zoom: 12,
                        zoomControl: true,
                        traffic: true, // Enable Traffic
                        geolocation: false
                    }
                });

                // 5. Attach Load Listener
                newMap.on('load', () => {
                    console.log('Mappls Map Fully Loaded');
                    mapInstance.current = newMap;
                    setMapLoaded(true);
                    window.mapplsMap = newMap; // Debug
                });

                // Attach Click Listener (using Mappls syntax)
                newMap.on('click', (e) => {
                    // console.log("Map Click", e);
                    // If we need to support destination selection by click, implemented here later
                });
            });
        };

        initializeMap();

        return () => {
            if (mapInstance.current) {
                mapInstance.current.remove();
                mapInstance.current = null;
            }
        };
    }, [MAP_KEY]);

    /* - - - - - - - - - - - - - - - - */

    // Helper to safely access global Mappls classes (Markers/Polylines)
    // These behave as static classes on window.mappls once initialized
    const getMapplsGlobal = () => {
        if (typeof window !== 'undefined' && window.mappls) {
            return window.mappls;
        }
        return null; // Should not happen if map is loaded
    };

    /* - - - - - - - - - - - - - - - - */

    // Update Origin Marker
    useEffect(() => {
        if (!mapInstance.current || !mapLoaded || !origin) return;
        const Mappls = getMapplsGlobal();
        if (!Mappls) return;

        if (markers.current.origin) {
            markers.current.origin.remove();
        }

        markers.current.origin = new Mappls.Marker({
            map: mapInstance.current,
            position: { lat: origin.lat, lng: origin.lon },
            icon: 'https://apis.mapmyindia.com/map_v3/1.png',
            popupHtml: `<div>Origin: ${origin.label}</div>`
        });

        // Use SDK instance methods for view control if available, or map instance
        mapInstance.current.setCenter({ lat: origin.lat, lng: origin.lon });
        mapInstance.current.setZoom(14);

    }, [origin, mapLoaded]);

    /* - - - - - - - - - - - - - - - - */

    // Update Destination & Fetch
    useEffect(() => {
        if (!mapInstance.current || !mapLoaded || !destination) return;
        const Mappls = getMapplsGlobal();
        if (!Mappls) return;

        if (markers.current.destination) {
            markers.current.destination.remove();
        }

        markers.current.destination = new Mappls.Marker({
            map: mapInstance.current,
            position: { lat: destination.lat, lng: destination.lon },
            // Different icon or color
            popupHtml: `<div>Destination: ${destination.label}</div>`
        });

        fetchSameRoutes();

    }, [origin, destination, mapLoaded]);

    // Route Fetching (OSRM Reuse)
    const extractRouteName = (route) => {
        const fallback = route.legs?.[0]?.summary || 'Route';
        return `via ${fallback.split(',')[0].trim()}`;
    };

    const fetchSameRoutes = async () => {
        if (!origin || !destination) return;
        setIsLoading(true);

        try {
            const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?alternatives=3&overview=full&geometries=polyline&steps=true`;
            const res = await fetch(url);
            const data = await res.json();

            if (data.code !== 'Ok' || !data.routes) throw new Error('No routes');

            const processedRoutes = data.routes.map((route, idx) => {
                const coords = decodePolyline(route.geometry);
                const realName = extractRouteName(route);

                let cameras = getCamerasNearRoute(cameraData, coords, 120);
                const targetCount = Math.max(5, Math.min(15, Math.ceil(route.distance / 1000 / 1.5)));
                if (cameras.length < targetCount) {
                    const generated = generateCamerasAlongRoute(coords, cameraData, targetCount - cameras.length, realName);
                    cameras = [...cameras, ...generated].filter((cam, index, self) =>
                        index === self.findIndex(c => Math.abs(c.lat - cam.lat) < 0.001 && Math.abs(c.lon - cam.lon) < 0.001)
                    ).map((cam, i) => ({ ...cam, id: `${cam.id}_${idx}_${i}`, distance: cam.distance > 0 ? cam.distance : Math.floor(Math.random() * 15) + 5 }));
                }
                cameras.sort((a, b) => a.routeIndex - b.routeIndex);

                return {
                    index: idx, name: realName, geometry: route.geometry, coordinates: coords,
                    distance: route.distance / 1000, duration: Math.round(route.duration / 60),
                    cameras: cameras, cameraCount: cameras.length
                };
            });

            onRoutesChange(processedRoutes);
            if (processedRoutes[0]) onRouteSelect(processedRoutes[0]);

        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    /* - - - - - - - - - - - - - - - - */

    // Draw Polyline & Cameras
    useEffect(() => {
        if (!mapInstance.current || !selectedRoute || !mapLoaded) return;
        const Mappls = getMapplsGlobal();
        if (!Mappls) return;

        // Clear Polyline
        if (polylineRef.current) {
            polylineRef.current.remove();
            polylineRef.current = null;
        }

        const path = selectedRoute.coordinates.map(c => ({ lat: c[0], lng: c[1] }));

        // Use window.mappls.Polyline
        polylineRef.current = new Mappls.Polyline({
            map: mapInstance.current,
            path: path,
            strokeColor: '#3b82f6',
            strokeOpacity: 0.8,
            strokeWeight: 6,
            fitbounds: true
        });

        // Draw Cameras
        drawCameraMarkers(selectedRoute.cameras);

    }, [selectedRoute, mapLoaded, onCamerasChange]);

    const drawCameraMarkers = (cameras) => {
        const Mappls = getMapplsGlobal();
        if (!Mappls) return;

        // Clear old
        markers.current.cameras.forEach(m => m.remove());
        markers.current.cameras = [];

        cameras.forEach(cam => {
            // Using custom HTML for marker usually requires a specific setup or plugin in Mappls
            // Standard Mappls Marker takes `icon` (url) or `html` (string).
            // Let's try `html`.
            const marker = new Mappls.Marker({
                map: mapInstance.current,
                position: { lat: cam.lat, lng: cam.lon },
                html: `<div style="width: 24px; height: 24px; background-color: #2563eb; border-radius: 50%; border: 2px solid white; display: flex; align-items: center; justify-content: center; color: white; font-size: 8px; font-weight: bold; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">CAM</div>`,
                popupHtml: `<div style="padding: 8px; color: #2563eb; font-weight: bold;">${cam.id}</div><div style="font-size: 12px;">${cam.label || 'Traffic Cam'}</div>`
            });
            markers.current.cameras.push(marker);
        });
    };

    return (
        <div className="relative w-full h-full">
            {/* IMPORTANT: ID matches the one in .Map({ id: ... }) */}
            <div id="mappls-map-container" ref={mapContainer} className="absolute inset-0 w-full h-full" style={{ minHeight: '100vh' }}></div>

            {!mapLoaded && !initError && <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
                <div className="text-center">
                    <div className="text-blue-600 font-bold mb-2">Initializing Mappls...</div>
                    <div className="text-xs text-slate-500">
                        Checking API Keys ({MAP_KEY ? `...${MAP_KEY.slice(-4)}` : 'None'})
                    </div>
                </div>
            </div>}

            {initError && (
                <div className="absolute inset-0 flex items-center justify-center bg-red-50 p-6 z-50">
                    <div className="text-center max-w-md">
                        <div className="text-red-600 font-bold text-lg mb-2">Map Error</div>
                        <p className="text-sm text-slate-700 mb-4">{initError}</p>
                        <div className="text-xs text-slate-500 bg-white p-3 rounded border border-red-100 text-left">
                            <strong>Tip:</strong> Go to Mappls Console &gt; Applications. Edit key. Add <code>localhost</code> and your IP to "Domains".
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
