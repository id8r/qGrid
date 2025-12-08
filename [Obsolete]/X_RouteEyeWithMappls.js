/* src/components/X_RouteEyeWithMappls.js | UNUSED - Clean Mappls Integration | Sree | 07 Dec 2025 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { decodePolyline } from '@/lib/route-utils';

export default function RouteEyeWithMappls() {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const [mapReady, setMapReady] = useState(false);

    // Search state
    const [originQuery, setOriginQuery] = useState('');
    const [destQuery, setDestQuery] = useState('');
    const [originSuggestions, setOriginSuggestions] = useState([]);
    const [destSuggestions, setDestSuggestions] = useState([]);
    const [showOriginDropdown, setShowOriginDropdown] = useState(false);
    const [showDestDropdown, setShowDestDropdown] = useState(false);

    // Selected locations
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);

    // Routes
    const [routes, setRoutes] = useState([]);
    const [selectedRoute, setSelectedRoute] = useState(null);

    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY || '';

    // Load Mappls SDK and initialize map
    useEffect(() => {
        if (!containerRef.current || !MAP_KEY) {
            console.warn('Missing container or MAP_KEY');
            return;
        }

        const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(
            MAP_KEY
        )}/map_sdk?layer=vector&v=3.0&plugin=search,direction`;

        // Check if SDK already loaded
        if (window.mappls) {
            initMap();
            return;
        }

        // Inject SDK script
        const script = document.createElement('script');
        script.src = sdkUrl;
        script.async = true;
        script.setAttribute('data-mappls-loader', '1');

        script.onload = () => {
            console.log('✅ Mappls SDK loaded');
            setTimeout(initMap, 200);
        };

        script.onerror = (e) => {
            console.error('❌ Mappls SDK load failed', e);
        };

        document.head.appendChild(script);

        function initMap() {
            if (!window.mappls) {
                console.error('window.mappls not available');
                return;
            }

            try {
                const containerId = 'mappls-map-container';
                if (containerRef.current) {
                    containerRef.current.id = containerId;
                }

                const mapInstance = new window.mappls.Map(containerId, {
                    center: [77.5946, 12.9716],
                    zoom: 12,
                });

                mapRef.current = mapInstance;
                setMapReady(true);
                console.log('🗺️ Mappls map initialized');

                // Get user location
                if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(
                        (position) => {
                            const userLoc = {
                                lat: position.coords.latitude,
                                lng: position.coords.longitude,
                            };
                            mapInstance.setCenter([userLoc.lng, userLoc.lat]);
                            mapInstance.setZoom(14);
                            setOriginQuery('Your Location');
                            setOrigin(userLoc);
                        },
                        (error) => {
                            console.warn('Geolocation error:', error);
                        }
                    );
                }
            } catch (err) {
                console.error('Map initialization error:', err);
            }
        }

        return () => {
            if (mapRef.current && typeof mapRef.current.remove === 'function') {
                mapRef.current.remove();
            }
        };
    }, [MAP_KEY]);

    // Search using our API route (server-side)
    const searchLocation = async (query, isOrigin) => {
        if (!query || query.length < 2) return;

        try {
            const response = await fetch(`/api/search?query=${encodeURIComponent(query)}`);
            const data = await response.json();

            if (data && data.suggestedLocations) {
                const suggestions = data.suggestedLocations.map(loc => ({
                    label: loc.placeName || loc.placeAddress,
                    lat: parseFloat(loc.latitude),
                    lng: parseFloat(loc.longitude),
                    eLoc: loc.eLoc,
                }));

                if (isOrigin) {
                    setOriginSuggestions(suggestions);
                    setShowOriginDropdown(true);
                } else {
                    setDestSuggestions(suggestions);
                    setShowDestDropdown(true);
                }
            }
        } catch (err) {
            console.error('Search error:', err);
        }
    };

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (originQuery && originQuery !== 'Your Location') {
                searchLocation(originQuery, true);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [originQuery]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (destQuery) {
                searchLocation(destQuery, false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [destQuery]);

    // Select location
    const selectOrigin = (suggestion) => {
        setOrigin({ lat: suggestion.lat, lng: suggestion.lng });
        setOriginQuery(suggestion.label);
        setShowOriginDropdown(false);
        setOriginSuggestions([]);

        if (mapRef.current) {
            mapRef.current.setCenter([suggestion.lng, suggestion.lat]);
            mapRef.current.setZoom(14);
        }
    };

    const selectDestination = (suggestion) => {
        setDestination({ lat: suggestion.lat, lng: suggestion.lng });
        setDestQuery(suggestion.label);
        setShowDestDropdown(false);
        setDestSuggestions([]);
    };

    // Search routes using our API route
    const handleSearch = async () => {
        if (!origin || !destination) {
            console.warn('Missing origin/destination');
            return;
        }

        console.log('Searching routes...', { origin, destination });

        try {
            // OSRM expects lng,lat format
            const start = `${origin.lng},${origin.lat}`;
            const end = `${destination.lng},${destination.lat}`;

            const response = await fetch(`/api/route?start=${start}&end=${end}`);
            const data = await response.json();

            console.log('Route response:', data);

            if (data && data.routes && data.routes.length > 0) {
                const route = data.routes[0];

                // Draw route on map
                if (route.geometry && mapRef.current && window.mappls) {
                    const coordinates = decodePolyline(route.geometry);

                    const path = coordinates.map(coord => ({
                        lat: coord[1],
                        lng: coord[0]
                    }));

                    new window.mappls.Polyline({
                        map: mapRef.current,
                        path: path,
                        strokeColor: '#3b82f6',
                        strokeOpacity: 0.8,
                        strokeWeight: 6,
                        fitbounds: true
                    });

                    console.log('✅ Route drawn on map');
                    alert(`Route found!\nDistance: ${(route.distance / 1000).toFixed(1)}km\nDuration: ${Math.round(route.duration / 60)}min`);
                }
            } else {
                alert('No routes found. Please try different locations.');
            }
        } catch (err) {
            console.error('Routing error:', err);
            alert('Failed to find route. Please try again.');
        }
    };

    return (
        <div className="h-screen flex flex-col bg-slate-900">
            {/* Header */}
            <header className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-3">
                    <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2.5 rounded-lg shadow-lg">
                        <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z"></path>
                        </svg>
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white">RouteEye Intelligence</h1>
                        <p className="text-xs text-slate-400">Powered by Mappls</p>
                    </div>
                </div>
                {mapReady && (
                    <div className="bg-green-500/20 text-green-400 px-3 py-1 rounded text-sm font-medium border border-green-500/30">
                        ✓ Mappls Active
                    </div>
                )}
            </header>

            {/* Main Content */}
            <div className="flex-1 relative overflow-hidden">
                {/* Map Container */}
                <div
                    ref={containerRef}
                    id="mappls-map-container"
                    className="absolute inset-0 w-full h-full"
                />

                {/* Search Card */}
                <div className="absolute top-4 left-4 bg-white rounded-xl shadow-2xl p-4 w-96 z-20">
                    <div className="space-y-3">
                        {/* Origin Input */}
                        <div className="relative">
                            <label className="text-xs font-semibold text-slate-700 mb-1 block">
                                Origin
                            </label>
                            <input
                                type="text"
                                placeholder="Enter starting point..."
                                value={originQuery}
                                onChange={(e) => setOriginQuery(e.target.value)}
                                onBlur={() => setTimeout(() => setShowOriginDropdown(false), 200)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />

                            {/* Origin Dropdown */}
                            {showOriginDropdown && originSuggestions.length > 0 && (
                                <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
                                    {originSuggestions.map((suggestion, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => selectOrigin(suggestion)}
                                            className="w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 hover:bg-blue-50"
                                        >
                                            <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
                                            <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Destination Input */}
                        <div className="relative">
                            <label className="text-xs font-semibold text-slate-700 mb-1 block">
                                Destination
                            </label>
                            <input
                                type="text"
                                placeholder="Enter destination..."
                                value={destQuery}
                                onChange={(e) => setDestQuery(e.target.value)}
                                onBlur={() => setTimeout(() => setShowDestDropdown(false), 200)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />

                            {/* Destination Dropdown */}
                            {showDestDropdown && destSuggestions.length > 0 && (
                                <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
                                    {destSuggestions.map((suggestion, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => selectDestination(suggestion)}
                                            className="w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 hover:bg-blue-50"
                                        >
                                            <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
                                            <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Search Button */}
                        <button
                            onClick={handleSearch}
                            disabled={!origin || !destination}
                            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-medium py-2 px-4 rounded-lg transition-colors"
                        >
                            Find Routes
                        </button>
                    </div>
                </div>

                {/* Loading State */}
                {!mapReady && (
                    <div className="absolute inset-0 flex items-center justify-center bg-gray-100 z-10">
                        <div className="text-center">
                            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                            <p className="text-slate-600 font-medium">Loading Mappls Map...</p>
                            <p className="text-xs text-slate-400 mt-1">Initializing SDK...</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
