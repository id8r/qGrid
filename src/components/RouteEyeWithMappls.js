/* src/components/RouteEyeWithMappls.js | Clean Mappls Integration | Sree | 07 Dec 2025 */
'use client';

import React, { useEffect, useRef, useState } from 'react';

export default function RouteEyeWithMappls() {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const [mapReady, setMapReady] = useState(false);
    const [origin, setOrigin] = useState('');
    const [destination, setDestination] = useState('');

    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY || '';

    // Load Mappls SDK and initialize map
    useEffect(() => {
        if (!containerRef.current || !MAP_KEY) {
            console.warn('Missing container or MAP_KEY');
            return;
        }

        const sdkUrl = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(
            MAP_KEY
        )}/map_sdk?layer=vector&v=3.0`;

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
            setTimeout(initMap, 200); // Small delay for SDK to fully initialize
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
                // CRITICAL: Use correct constructor pattern from postmortem
                // new mappls.Map("containerId", options)
                const containerId = 'mappls-map-container';
                if (containerRef.current) {
                    containerRef.current.id = containerId;
                }

                const mapInstance = new window.mappls.Map(containerId, {
                    center: [77.5946, 12.9716], // [lng, lat] for Bangalore
                    zoom: 12,
                });

                mapRef.current = mapInstance;
                setMapReady(true);
                console.log('🗺️ Mappls map initialized successfully');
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

    const handleSearch = () => {
        console.log('Search:', { origin, destination });
        // TODO: Implement Mappls geocoding and routing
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
                        <div>
                            <label className="text-xs font-semibold text-slate-700 mb-1 block">
                                Origin
                            </label>
                            <input
                                type="text"
                                placeholder="Enter starting point..."
                                value={origin}
                                onChange={(e) => setOrigin(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        {/* Destination Input */}
                        <div>
                            <label className="text-xs font-semibold text-slate-700 mb-1 block">
                                Destination
                            </label>
                            <input
                                type="text"
                                placeholder="Enter destination..."
                                value={destination}
                                onChange={(e) => setDestination(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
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
