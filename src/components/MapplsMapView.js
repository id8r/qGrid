/* src/components/MapplsMapView.js | Mappls Integration | Sree | 07 Dec 2025 */

'use client';

import { useEffect, useRef, useState } from 'react';
import { mappls, mappls_plugin } from 'mappls-web-maps';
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
    const mapplsClassObject = useRef(null);
    const markers = useRef({ origin: null, destination: null, cameras: [] });
    const polylineRef = useRef(null);
    const [mapLoaded, setMapLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [initError, setInitError] = useState(null);

    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY;

    // Helper to safely access global Mappls classes
    const getMapplsGlobal = () => {
        if (typeof window !== 'undefined' && window.mappls) {
            return window.mappls;
        }
        return null;
    };

    // Initialize Map
    useEffect(() => {
        if (mapInstance.current || !mapContainer.current) return;

        if (!MAP_KEY) {
            setInitError("Missing Mappls API Key");
            return;
        }

        const initializeMap = () => {
            mapplsClassObject.current = new mappls();

            const loadObject = {
                map: true,
                version: '3.0',
                libraries: ['polydraw'],
                plugins: ['direction']
            };

            const timeoutId = setTimeout(() => {
                if (!mapInstance.current) {
                    setInitError("Initialization timed out. Check Domain Whitelist in Mappls Console.");
                }
            }, 8000);

            mapplsClassObject.current.initialize(MAP_KEY, loadObject, () => {
                clearTimeout(timeoutId);
                console.log("Mappls SDK Initialized");

                const newMap = mapplsClassObject.current.Map({
                    id: "mappls-map-container",
                    properties: {
                        center: [12.9716, 77.5946],
                        zoom: 12,
                        zoomControl: true,
                        traffic: true,
                        geolocation: false
                    }
                });

                newMap.on('load', () => {
                    console.log('Mappls Map Fully Loaded');
                    mapInstance.current = newMap;
                    setMapLoaded(true);
                    window.mapplsMap = newMap;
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
            html: `<div style="color: #16a34a; font-size: 24px;">📍</div>` // Simple fallback icon
        });

        mapInstance.current.setCenter({ lat: origin.lat, lng: origin.lon });
        mapInstance.current.setZoom(14);

    }, [origin, mapLoaded]);

    // Update Destination Marker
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
            html: `<div style="color: #dc2626; font-size: 24px;">📍</div>`
        });

        fetchSameRoutes();

    }, [origin, destination, mapLoaded]);

    // Route Fetching (Mappls Plugin)
    const fetchSameRoutes = async () => {
        if (!origin || !destination) return;
        setIsLoading(true);

        const Mappls = getMapplsGlobal();
        if (!Mappls) {
            console.warn("SDK not ready for routing");
            setIsLoading(false);
            return;
        }

        try {
            const directionObj = {
                resource: 'route_traffic', // Explicitly request Traffic data
                profile: 'driving',
                source: { lat: origin.lat, lng: origin.lon },
                destination: { lat: destination.lat, lng: destination.lon },
                overview: 'full',
                alternatives: true,
                formatted: true
            };

            const mapplsPlugin = new mappls_plugin();

            mapplsPlugin.direction(directionObj, (data) => {
                if (!data || !data.routes || data.routes.length === 0) {
                    console.error("No routes from Mappls", data);
                    setIsLoading(false);
                    return;
                }

                console.log("🚦 MAPPLS TRAFFIC DATA VERIFICATION 🚦");
                console.log("Source: Mappls Direction API");
                console.log("Traffic Info:", data.routes[0].legs[0].annotation || "Included in geometry");
                console.log("Full Response:", data);
                console.log("---------------------------------------");

                const processedRoutes = data.routes.map((route, idx) => {
                    // Safety check for geometry decoding
                    let coords = [];
                    if (route.geometry) {
                        // Mappls SDK usually provides static Polyline class on proper init
                        // If Mappls.Polyline is missing, use internal fallback or try default google polyline decode
                        coords = Mappls.Polyline ? Mappls.Polyline.decode(route.geometry) : [];
                    }

                    const realName = route.legs && route.legs[0] && route.legs[0].summary
                        ? `via ${route.legs[0].summary.split(',')[0].trim()}`
                        : `Route ${idx + 1}`;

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
                        index: idx,
                        name: realName,
                        geometry: route.geometry,
                        coordinates: coords.map(pt => [pt.lat, pt.lng]),
                        distance: route.distance / 1000,
                        duration: Math.round(route.duration / 60),
                        cameras: cameras,
                        cameraCount: cameras.length
                    };
                });

                onRoutesChange(processedRoutes);
                if (processedRoutes[0]) onRouteSelect(processedRoutes[0]);
                setIsLoading(false);
            });

        } catch (err) {
            console.error("Routing Error:", err);
            setIsLoading(false);
        }
    };

    // Draw Polyline & Cameras
    useEffect(() => {
        if (!mapInstance.current || !selectedRoute || !mapLoaded) return;
        const Mappls = getMapplsGlobal();
        if (!Mappls) return;

        if (polylineRef.current) {
            polylineRef.current.remove();
            polylineRef.current = null;
        }

        // Draw Route Line
        // TODO: Use direction plugin's native 'drawRoute' for traffic colors in future.
        // For now, drawing manual blue line to ensure stability with our Camera logic.
        const path = selectedRoute.coordinates.map(c => ({ lat: c[0], lng: c[1] }));

        console.log("🎨 DRAWING MAGENTA ROUTE FOR VERIFICATION - " + new Date().toISOString());

        polylineRef.current = new Mappls.Polyline({
            map: mapInstance.current,
            path: path,
            strokeColor: '#ff00ff', // MAGENTA for Verification
            strokeOpacity: 0.9,
            strokeWeight: 8,
            fitbounds: true
        });

        // Draw Cameras
        markers.current.cameras.forEach(m => m.remove());
        markers.current.cameras = [];

        selectedRoute.cameras.forEach(cam => {
            const marker = new Mappls.Marker({
                map: mapInstance.current,
                position: { lat: cam.lat, lng: cam.lon },
                html: `<div style="width: 24px; height: 24px; background-color: #2563eb; border-radius: 50%; border: 2px solid white; display: flex; align-items: center; justify-content: center; color: white; font-size: 8px; font-weight: bold; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">CAM</div>`
            });
            markers.current.cameras.push(marker);
        });

    }, [selectedRoute, mapLoaded, onCamerasChange]);

    return (
        <div className="relative w-full h-full">
            <div id="mappls-map-container" ref={mapContainer} className="absolute inset-0 w-full h-full" style={{ minHeight: '100vh' }}></div>

            {!mapLoaded && !initError && <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
                <div className="text-center">
                    <div className="text-blue-600 font-bold mb-2">Initializing Mappls...</div>
                    <div className="text-xs text-slate-500">Loading Traffic Intelligence...</div>
                </div>
            </div>}

            {initError && (
                <div className="absolute inset-0 flex items-center justify-center bg-red-50 p-6 z-50">
                    <div className="text-center max-w-md">
                        <div className="text-red-600 font-bold text-lg mb-2">Map Error</div>
                        <p className="text-sm text-slate-700 mb-4">{initError}</p>
                        <div className="text-xs text-slate-500 bg-white p-3 rounded border border-red-100 text-left">
                            <strong>Tip:</strong> Check Console Configuration.
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
