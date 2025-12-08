/* src/app/page.js | RouteEye - Professional Traffic Intelligence | Sree | 06 Dec 2025 */

'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Camera, Navigation, ArrowLeftRight, X, MapPin, Eye } from 'lucide-react';

const MapView = dynamic(() => import('@/components/OSMMapView'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-slate-100 flex items-center justify-center">Loading OSM map...</div>
});

export default function RouteEyePage() {
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [cameras, setCameras] = useState([]);

  const [originQuery, setOriginQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  const [originSuggestions, setOriginSuggestions] = useState([]);
  const [destSuggestions, setDestSuggestions] = useState([]);
  const [showOriginDropdown, setShowOriginDropdown] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  const [searchingOrigin, setSearchingOrigin] = useState(false);
  const [searchingDest, setSearchingDest] = useState(false);
  const [originSelectedIndex, setOriginSelectedIndex] = useState(-1);
  const [destSelectedIndex, setDestSelectedIndex] = useState(-1);
  const [searchHistory, setSearchHistory] = useState([]);

  const originTimeoutRef = useRef(null);
  const destTimeoutRef = useRef(null);
  const destInputRef = useRef(null);
  const originInputRef = useRef(null);

  /* - - - - - - - - - - - - - - - - */

  // Load search history from localStorage
  useEffect(() => {
    const history = localStorage.getItem('qgrid_search_history');
    if (history) {
      setSearchHistory(JSON.parse(history));
    }
  }, []);

  // Save to search history
  const saveToSearchHistory = (suggestion) => {
    const history = JSON.parse(localStorage.getItem('qgrid_search_history') || '[]');
    const filtered = history.filter(item => item.label !== suggestion.label);
    const updated = [suggestion, ...filtered].slice(0, 5); // Keep last 5
    localStorage.setItem('qgrid_search_history', JSON.stringify(updated));
    setSearchHistory(updated);
  };

  // Delete from search history
  const deleteFromHistory = (label) => {
    const history = JSON.parse(localStorage.getItem('qgrid_search_history') || '[]');
    const filtered = history.filter(item => item.label !== label);
    localStorage.setItem('qgrid_search_history', JSON.stringify(filtered));
    setSearchHistory(filtered);
    // Also update the current dropdown suggestions
    setOriginSuggestions(prev => prev.filter(item => item.label !== label));
    setDestSuggestions(prev => prev.filter(item => item.label !== label));
  };

  /* - - - - - - - - - - - - - - - - */

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = {
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            label: 'Your Current Location'
          };
          setOrigin(location);
          setOriginQuery('Your Current Location');
        },
        () => {
          const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
          setOrigin(fallback);
          setOriginQuery('Bangalore City Center');
        }
      );
    } else {
      const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
      setOrigin(fallback);
      setOriginQuery('Bangalore City Center');
    }


    // Auto-focus Destination input on entry for faster flow
    if (destInputRef.current) {
      destInputRef.current.focus();
    }
  }, []);

  /* - - - - - - - - - - - - - - - - */

  const searchLocation = async (query, isOrigin) => {
    if (!query.trim() || query.length < 2) {
      if (isOrigin) {
        setOriginSuggestions([]);
        setSearchingOrigin(false);
      } else {
        setDestSuggestions([]);
        setSearchingDest(false);
      }
      return;
    }

    if (isOrigin) setSearchingOrigin(true);
    else setSearchingDest(true);

    try {
      // Photon (Komoot) for type-ahead autocomplete
      // Karnataka geo-lock for better search relevance
      const bbox = '74.0,11.5,78.5,18.5'; // Karnataka region
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&bbox=${bbox}&limit=10`;

      const res = await fetch(url);

      if (!res.ok) throw new Error('Search failed');

      const data = await res.json();

      // Helper function to calculate distance
      const calculateDistance = (lat1, lon1, lat2, lon2) => {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
      };

      const suggestions = [];
      const seen = new Set();

      data.features.forEach(feature => {
        const p = feature.properties;
        if (!p.name) return;

        const parts = [p.name, p.street, p.district, p.city, p.state].filter(Boolean);
        const label = parts.join(', ');

        if (!seen.has(label)) {
          seen.add(label);
          const lat = feature.geometry.coordinates[1];
          const lon = feature.geometry.coordinates[0];
          const distance = origin ? calculateDistance(origin.lat, origin.lon, lat, lon) : 999999;

          suggestions.push({ lat, lon, label, distance });
        }
      });

      // Sort by proximity
      suggestions.sort((a, b) => a.distance - b.distance);

      if (isOrigin) {
        setOriginSuggestions(suggestions);
        setShowOriginDropdown(suggestions.length > 0);
        setOriginSelectedIndex(-1);
        setSearchingOrigin(false);
      } else {
        setDestSuggestions(suggestions);
        setShowDestDropdown(suggestions.length > 0);
        setDestSelectedIndex(-1);
        setSearchingDest(false);
      }
    } catch (err) {
      console.error('Search error:', err);
      if (isOrigin) {
        setOriginSuggestions([]);
        setSearchingOrigin(false);
      } else {
        setDestSuggestions([]);
        setSearchingDest(false);
      }
    }
  };

  /* - - - - - - - - - - - - - - - - */

  const handleOriginChange = (e) => {
    const value = e.target.value;
    setOriginQuery(value);

    if (originTimeoutRef.current) clearTimeout(originTimeoutRef.current);

    // Show history if empty, otherwise search
    if (!value.trim()) {
      setOriginSuggestions(searchHistory);
      setShowOriginDropdown(searchHistory.length > 0);
    } else {
      originTimeoutRef.current = setTimeout(() => {
        searchLocation(value, true);
      }, 250);
    }
  };

  const handleDestChange = (e) => {
    const value = e.target.value;
    setDestQuery(value);

    if (destTimeoutRef.current) clearTimeout(destTimeoutRef.current);

    // Show history if empty, otherwise search
    if (!value.trim()) {
      setDestSuggestions(searchHistory);
      setShowDestDropdown(searchHistory.length > 0);
    } else {
      destTimeoutRef.current = setTimeout(() => {
        searchLocation(value, false);
      }, 250);
    }
  };

  const handleOriginKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOriginSelectedIndex(prev => Math.min(prev + 1, originSuggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOriginSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (originSuggestions.length > 0) {
        // Select highlighted, or first if none highlighted
        const idx = originSelectedIndex >= 0 ? originSelectedIndex : 0;
        selectOrigin(originSuggestions[idx]);
      }
    } else if (e.key === 'Escape') {
      setShowOriginDropdown(false);
    }
  };

  const handleDestKeyDown = (e) => {
    if (showDestDropdown && destSuggestions.length > 0) {
      // Dropdown Navigation
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDestSelectedIndex(prev => Math.min(prev + 1, destSuggestions.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDestSelectedIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const idx = destSelectedIndex >= 0 ? destSelectedIndex : 0;
        selectDestination(destSuggestions[idx]);
      } else if (e.key === 'Escape') {
        setShowDestDropdown(false);
      }
    } else if (routes.length > 0) {
      // Route List Navigation (when dropdown is closed)
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
        const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % routes.length;
        setSelectedRoute(routes[nextIdx]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
        const prevIdx = currentIdx === -1 ? 0 : (currentIdx - 1 + routes.length) % routes.length;
        setSelectedRoute(routes[prevIdx]);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedRoute) openCameraGroup();
      }
    }
  };

  /* - - - - - - - - - - - - - - - - */

  const selectOrigin = (suggestion) => {
    setOrigin(suggestion);
    setOriginQuery(suggestion.label);
    setShowOriginDropdown(false);
    setOriginSuggestions([]);

    // Save to search history
    saveToSearchHistory(suggestion);

    // Auto-focus destination input for better UX
    if (destInputRef.current) {
      setTimeout(() => destInputRef.current.focus(), 100);
    }
  };

  const selectDestination = (suggestion) => {
    setDestination(suggestion);
    setDestQuery(suggestion.label);
    setShowDestDropdown(false);
    setDestSuggestions([]);

    // Save to search history
    saveToSearchHistory(suggestion);

    // Smart UX: If origin is empty, focus it
    if (!origin && originInputRef.current) {
      setTimeout(() => originInputRef.current.focus(), 100);
    }
  };

  /* - - - - - - - - - - - - - - - - */

  const swapLocations = () => {
    const tempOrigin = origin;
    const tempQuery = originQuery;

    setOrigin(destination);
    setDestination(tempOrigin);
    setOriginQuery(destQuery);
    setDestQuery(tempQuery);
  };

  const clearOrigin = () => {
    setOriginQuery('');
    setOrigin(null);
    setOriginSuggestions([]);
    // Clear routes and cameras when origin is cleared
    setRoutes([]);
    setSelectedRoute(null);
    setCameras([]);
  };

  const clearDestination = () => {
    setDestQuery('');
    setDestination(null);
    setDestSuggestions([]);
    setRoutes([]);
    setSelectedRoute(null);
    setCameras([]);
  };

  const closeRouteOptions = () => {
    // Full reset as requested: "reset map to your location or just clear all"
    setRoutes([]);
    setSelectedRoute(null);
    setCameras([]);

    setDestQuery('');
    setDestination(null);
    setDestSuggestions([]);

    // Also reset origin to ensure fresh start
    clearOrigin();
  };

  const handleMapClick = async (location) => {
    // Simple, perfect logic:
    // - First click (no origin) → set origin
    // - Second click (origin exists, no destination) → set destination
    // - After both are set → ignore further clicks (user must clear one to change)

    // If both origin and destination are already set, ignore the click
    if (origin && destination) {
      console.log('Both origin and destination already set. Ignoring map click.');
      return;
    }

    const originIsEmpty = !origin;

    console.log('Map click - Origin empty?', originIsEmpty, 'origin:', origin, 'originQuery:', originQuery);

    // Reverse geocode for readable label
    let label = `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${location.lat}&lon=${location.lon}`,
        { headers: { 'User-Agent': 'qGrid/1.0' } }
      );
      if (res.ok) {
        const data = await res.json();
        const road = data.address?.road || data.address?.suburb || data.address?.neighbourhood;
        const area = data.address?.suburb || data.address?.city_district || data.address?.city;
        label = road ? `${road}${area ? ', ' + area : ''}` : data.display_name?.split(',').slice(0, 2).join(',');
      }
    } catch (err) {
      console.warn('Reverse geocoding failed, using coordinates');
    }

    const pointData = { lat: location.lat, lon: location.lon, label };

    if (originIsEmpty) {
      // Set origin (first click)
      console.log('Setting ORIGIN:', label);
      selectOrigin(pointData);
    } else {
      // Origin exists, so set destination
      console.log('Setting DESTINATION:', label);
      selectDestination(pointData);
    }
  };

  /* - - - - - - - - - - - - - - - - */

  const openCameraGroup = () => {
    if (!cameras.length || !selectedRoute) return;

    const sessionId = 'route_' + Date.now();
    const routeData = {
      cameras: cameras,
      origin: origin?.label || 'Unknown',
      destination: destination?.label || 'Unknown',
      routeName: selectedRoute.name || 'Selected Route',
      distance: selectedRoute.distance,
      duration: selectedRoute.duration
    };

    localStorage.setItem(sessionId, JSON.stringify(routeData));
    // Open in new tab but ensure it works - using a robust method
    const newWindow = window.open(`/camera-group?session=${sessionId}`, '_blank');
    if (newWindow) newWindow.focus();
  };

  /* - - - - - - - - - - - - - - - - */

  return (
    <div className="h-screen flex flex-col bg-slate-900">
      {/* Professional Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2.5 rounded-lg shadow-lg">
            <Camera className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">qGrid</h1>
            <p className="text-xs text-slate-400">Route-Based Camera Intelligence</p>
          </div>
        </div>

      </header>

      {/* Main Content */}
      <div className="flex-1 relative overflow-hidden">
        {/* Map */}
        {/* Map - Always render, handle null origin internally */}
        <MapView
          origin={origin}
          destination={destination}
          onDestinationChange={setDestination}
          onRoutesChange={setRoutes}
          onRouteSelect={setSelectedRoute}
          onCamerasChange={setCameras}
          selectedRoute={selectedRoute}
          onMapClick={handleMapClick}
        />

        {/* Floating Search Card - Reduced width */}
        <div className="absolute top-4 left-4 bg-white rounded-xl shadow-2xl p-4 w-80 z-20">
          <div className="space-y-3">
            {/* Origin - No label for cleaner GMaps-style UI */}
            <div className="relative z-[60]">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-green-600" />
                  <Input
                    ref={originInputRef}
                    type="text"
                    placeholder="Enter starting point..."
                    value={originQuery}
                    onChange={handleOriginChange}
                    onKeyDown={handleOriginKeyDown}
                    onFocus={() => {
                      if (!originQuery.trim() && searchHistory.length > 0) {
                        setOriginSuggestions(searchHistory);
                        setShowOriginDropdown(true);
                      } else if (originSuggestions.length > 0) {
                        setShowOriginDropdown(true);
                      }
                    }}
                    className="pl-10 pr-8 border-slate-300"
                  />
                  {searchingOrigin ? (
                    <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  ) : originQuery && (
                    <button
                      onClick={clearOrigin}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title="Clear origin"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => {
                    if (navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (position) => {
                          const location = {
                            lat: position.coords.latitude,
                            lon: position.coords.longitude,
                            label: 'Your Current Location'
                          };
                          selectOrigin(location);
                        },
                        (error) => console.error('Geolocation error:', error)
                      );
                    }
                  }}
                  className="p-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                  title="Use current location"
                >
                  <Navigation className="w-5 h-5" />
                </button>
              </div>

              {/* Origin Dropdown */}
              {showOriginDropdown && originSuggestions.length > 0 && (
                <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
                  {originSuggestions.map((suggestion, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === originSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
                        }`}
                    >
                      <button
                        onClick={() => selectOrigin(suggestion)}
                        className="flex-1 text-left"
                      >
                        <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
                        <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteFromHistory(suggestion.label);
                        }}
                        className="ml-2 p-1 text-slate-400 hover:text-red-600 transition-colors"
                        title="Remove from history"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Swap Button */}
            <div className="flex justify-center py-1">
              <button
                onClick={swapLocations}
                className="p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                title="Swap origin and destination"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            {/* Destination - No label for cleaner GMaps-style UI */}
            <div className="relative z-[50]">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-red-600" />
                  <Input
                    ref={destInputRef}
                    type="text"
                    placeholder="Enter destination..."
                    value={destQuery}
                    onChange={handleDestChange}
                    onKeyDown={handleDestKeyDown}
                    onFocus={() => {
                      if (!destQuery.trim() && searchHistory.length > 0) {
                        setDestSuggestions(searchHistory);
                        setShowDestDropdown(true);
                      } else if (destSuggestions.length > 0) {
                        setShowDestDropdown(true);
                      }
                    }}
                    className="pl-10 pr-8 border-slate-300"
                  />
                  {searchingDest ? (
                    <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  ) : destQuery && (
                    <button
                      onClick={clearDestination}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title="Clear destination"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => {
                    if (navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (position) => {
                          const location = {
                            lat: position.coords.latitude,
                            lon: position.coords.longitude,
                            label: 'Your Current Location'
                          };
                          selectDestination(location);

                          // Center map on destination location
                          if (window.mapInstance && typeof window.mapInstance.flyTo === 'function') {
                            window.mapInstance.flyTo({ center: [location.lon, location.lat], zoom: 14 });
                          }
                        },
                        (error) => console.error('Geolocation error:', error)
                      );
                    }
                  }}
                  className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                  title="Use current location"
                >
                  <Navigation className="w-5 h-5" />
                </button>
              </div>

              {/* Destination Dropdown */}
              {showDestDropdown && destSuggestions.length > 0 && (
                <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
                  {destSuggestions.map((suggestion, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === destSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
                        }`}
                    >
                      <button
                        onClick={() => selectDestination(suggestion)}
                        className="flex-1 text-left"
                      >
                        <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
                        <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteFromHistory(suggestion.label);
                        }}
                        className="ml-2 p-1 text-slate-400 hover:text-red-600 transition-colors"
                        title="Remove from history"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Combined Route & Camera Panel */}
        {routes.length > 0 && (
          <div className="absolute top-4 right-4 w-96 z-20">
            <div className="bg-white rounded-xl shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-blue-600" />
                  Route Options
                </h3>
                <button
                  onClick={closeRouteOptions}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Routes List */}
              <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
                {routes.map((route, idx) => {
                  const isFastest = idx === routes.reduce((minIdx, r, i, arr) => r.duration < arr[minIdx].duration ? i : minIdx, 0);
                  const isShortest = idx === routes.reduce((minIdx, r, i, arr) => r.distance < arr[minIdx].distance ? i : minIdx, 0);
                  const isSelected = selectedRoute?.index === route.index;


                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedRoute(route)}
                      onKeyDown={(e) => handleRouteKeyDown(e, idx)}
                      className={`w-full text-left p-3 rounded-lg transition-all border-2 ${isSelected
                        ? 'bg-blue-50 border-blue-500 shadow-md'
                        : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                        }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <div className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                          <span className="text-blue-600">#{idx + 1}</span>
                          <span className="truncate max-w-[200px]">{route.name}</span>
                        </div>
                        <div className="flex gap-1">
                          {isFastest && (
                            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                              Fastest
                            </span>
                          )}
                          {isShortest && (
                            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                              Shortest
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-4 text-xs text-slate-600">
                        <span className="flex items-center gap-1">
                          <Navigation className="w-3 h-3" />
                          {route.distance.toFixed(1)} km
                        </span>
                        <span>{route.duration} min</span>
                        <span className="flex items-center gap-1">
                          <Camera className="w-3 h-3" />
                          {route.cameraCount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Camera Coverage Section - Aesthetic Update */}
              {cameras.length > 0 && selectedRoute && (
                <div className="bg-slate-50 border-t border-slate-100 p-4">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <Camera className="w-4 h-4 text-blue-600" />
                        Surveillance Intel
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Active monitoring points
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-4 text-center">
                    <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
                      <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Cameras</div>
                      <div className="font-semibold text-sm text-blue-600">{cameras.length}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
                      <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Avg Dist</div>
                      <div className="font-semibold text-sm text-slate-700">
                        {Math.round(cameras.reduce((acc, cam) => acc + (cam.distance || 0), 0) / (cameras.length || 1))}m
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
                      <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Density</div>
                      <div className="font-semibold text-sm text-slate-700">{(cameras.length / selectedRoute.distance).toFixed(1)}/km</div>
                    </div>
                  </div>

                  <Button
                    onClick={openCameraGroup}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white shadow-md font-medium"
                    size="default"
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    Monitor Route
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div >
  );
}

/* - - - - - - - - - - - - - - - - */