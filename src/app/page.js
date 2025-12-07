/* src/app/page.js | RouteEye with Mappls Integration | Sree | 07 Dec 2025 */

'use client';

import dynamic from 'next/dynamic';
import React from 'react';

// Dynamically import the integrated RouteEye component with Mappls
const RouteEye = dynamic(() => import('../components/RouteEyeWithMappls'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#334155' }}>Loading RouteEye...</div>
        <div style={{ fontSize: '14px', color: '#64748b', marginTop: '8px' }}>Initializing Mappls SDK</div>
      </div>
    </div>
  )
});

export default function Page() {
  return (
    <main style={{ width: '100%', height: '100vh' }}>
      <RouteEye />
    </main>
  );
}

/* - - - - - - - - - - - - - - - - */


// // src/app/page.js
// 'use client';

// import React from 'react';
// import dynamic from 'next/dynamic';

// // Lazy/import MapplsClientMap without SSR (client-only)
// const MapplsClientMap = dynamic(
//   () => import('../components/MapplsClientMap'),
//   { ssr: false }
// );

// export default function HomePage() {
//   return (
//     <main style={{ width: '100%', height: '100vh' }}>
//       <MapplsClientMap />
//     </main>
//   );
// }


// // /* src/app/page.js | RouteEye - Professional Traffic Intelligence | Sree | 06 Dec 2025 */

// // 'use client';

// // import { useState, useEffect, useRef } from 'react';
// // import dynamic from 'next/dynamic';
// // import { Button } from '@/components/ui/button';
// // import { Input } from '@/components/ui/input';
// // import { Camera, Navigation, ArrowLeftRight, X, MapPin, Eye } from 'lucide-react';

// // const MapView = dynamic(() => import('@/components/MapplsMapView'), {
// //   ssr: false,
// //   loading: () => <div className="w-full h-full bg-slate-100 flex items-center justify-center">Loading Mappls Traffic...</div>
// // });

// // export default function RouteEyePage() {
// //   const [origin, setOrigin] = useState(null);
// //   const [destination, setDestination] = useState(null);
// //   const [routes, setRoutes] = useState([]);
// //   const [selectedRoute, setSelectedRoute] = useState(null);
// //   const [cameras, setCameras] = useState([]);

// //   const [originQuery, setOriginQuery] = useState('');
// //   const [destQuery, setDestQuery] = useState('');
// //   const [originSuggestions, setOriginSuggestions] = useState([]);
// //   const [destSuggestions, setDestSuggestions] = useState([]);
// //   const [showOriginDropdown, setShowOriginDropdown] = useState(false);
// //   const [showDestDropdown, setShowDestDropdown] = useState(false);
// //   const [searchingOrigin, setSearchingOrigin] = useState(false);
// //   const [searchingDest, setSearchingDest] = useState(false);
// //   const [originSelectedIndex, setOriginSelectedIndex] = useState(-1);
// //   const [destSelectedIndex, setDestSelectedIndex] = useState(-1);

// //   const originTimeoutRef = useRef(null);
// //   const destTimeoutRef = useRef(null);
// //   const destInputRef = useRef(null);

// //   /* - - - - - - - - - - - - - - - - */

// //   useEffect(() => {
// //     if (navigator.geolocation) {
// //       navigator.geolocation.getCurrentPosition(
// //         (position) => {
// //           const location = {
// //             lat: position.coords.latitude,
// //             lon: position.coords.longitude,
// //             label: 'Your Current Location'
// //           };
// //           setOrigin(location);
// //           setOriginQuery('Your Current Location');
// //         },
// //         () => {
// //           const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
// //           setOrigin(fallback);
// //           setOriginQuery('Bangalore City Center');
// //         }
// //       );
// //     } else {
// //       const fallback = { lat: 12.9716, lon: 77.5946, label: 'Bangalore City Center' };
// //       setOrigin(fallback);
// //       setOriginQuery('Bangalore City Center');
// //     }


// //     // Auto-focus Destination input on entry for faster flow
// //     if (destInputRef.current) {
// //       destInputRef.current.focus();
// //     }
// //   }, []);

// //   /* - - - - - - - - - - - - - - - - */

// //   const searchLocation = async (query, isOrigin) => {
// //     if (!query.trim() || query.length < 2) {
// //       if (isOrigin) {
// //         setOriginSuggestions([]);
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions([]);
// //         setSearchingDest(false);
// //       }
// //       return;
// //     }

// //     if (isOrigin) setSearchingOrigin(true);
// //     else setSearchingDest(true);

// //     try {
// //       // Switch to Photon (Komoot) for true "type-ahead" autocomplete behavior
// //       // Nominatim requires full words, Photon (ES based) handles partials drastically better
// //       // Use BBOX instead of Point Bias. Point Bias (lat/lon) forces ranking by distance (hiding KIAL because HAL is closer).
// //       // BBOX filters to Bangalore but ranks by Importance (KIAL > HAL).
// //       // bbox format: min_lon,min_lat,max_lon,max_lat
// //       const bbox = '77.3,12.8,77.9,13.5'; // Covers South BLR to Devanahalli (KIAL)
// //       const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&bbox=${bbox}&limit=15`;

// //       const res = await fetch(url);

// //       if (!res.ok) throw new Error('Search failed');

// //       const data = await res.json();

// //       const suggestions = [];
// //       const seen = new Set();

// //       // Photon returns GeoJSON
// //       data.features.forEach(feature => {
// //         const p = feature.properties;
// //         if (!p.name) return; // Skip unnamed features

// //         // Construct readable label from properties
// //         const parts = [p.name, p.street, p.district, p.city, p.state].filter(Boolean);
// //         const label = parts.join(', ');

// //         // Basic deduplication
// //         if (!seen.has(label)) {
// //           seen.add(label);
// //           suggestions.push({
// //             lat: feature.geometry.coordinates[1], // GeoJSON is [lon, lat]
// //             lon: feature.geometry.coordinates[0],
// //             label: label
// //           });
// //         }
// //       });

// //       if (isOrigin) {
// //         setOriginSuggestions(suggestions);
// //         setShowOriginDropdown(suggestions.length > 0);
// //         setOriginSelectedIndex(-1); // Reset index
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions(suggestions);
// //         setShowDestDropdown(suggestions.length > 0);
// //         setDestSelectedIndex(-1); // Reset index
// //         setSearchingDest(false);
// //       }
// //     } catch (err) {
// //       console.error('Search error:', err);
// //       if (isOrigin) {
// //         setOriginSuggestions([]);
// //         setSearchingOrigin(false);
// //       } else {
// //         setDestSuggestions([]);
// //         setSearchingDest(false);
// //       }
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const handleOriginChange = (e) => {
// //     const value = e.target.value;
// //     setOriginQuery(value);

// //     if (originTimeoutRef.current) clearTimeout(originTimeoutRef.current);
// //     originTimeoutRef.current = setTimeout(() => {
// //       searchLocation(value, true);
// //     }, 250);
// //   };

// //   const handleDestChange = (e) => {
// //     const value = e.target.value;
// //     setDestQuery(value);

// //     if (destTimeoutRef.current) clearTimeout(destTimeoutRef.current);
// //     destTimeoutRef.current = setTimeout(() => {
// //       searchLocation(value, false);
// //     }, 250);
// //   };

// //   const handleOriginKeyDown = (e) => {
// //     if (e.key === 'ArrowDown') {
// //       e.preventDefault();
// //       setOriginSelectedIndex(prev => Math.min(prev + 1, originSuggestions.length - 1));
// //     } else if (e.key === 'ArrowUp') {
// //       e.preventDefault();
// //       setOriginSelectedIndex(prev => Math.max(prev - 1, 0));
// //     } else if (e.key === 'Enter') {
// //       e.preventDefault();
// //       if (originSuggestions.length > 0) {
// //         // Select highlighted, or first if none highlighted
// //         const idx = originSelectedIndex >= 0 ? originSelectedIndex : 0;
// //         selectOrigin(originSuggestions[idx]);
// //       }
// //     } else if (e.key === 'Escape') {
// //       setShowOriginDropdown(false);
// //     }
// //   };

// //   const handleDestKeyDown = (e) => {
// //     if (showDestDropdown && destSuggestions.length > 0) {
// //       // Dropdown Navigation
// //       if (e.key === 'ArrowDown') {
// //         e.preventDefault();
// //         setDestSelectedIndex(prev => Math.min(prev + 1, destSuggestions.length - 1));
// //       } else if (e.key === 'ArrowUp') {
// //         e.preventDefault();
// //         setDestSelectedIndex(prev => Math.max(prev - 1, 0));
// //       } else if (e.key === 'Enter') {
// //         e.preventDefault();
// //         const idx = destSelectedIndex >= 0 ? destSelectedIndex : 0;
// //         selectDestination(destSuggestions[idx]);
// //       } else if (e.key === 'Escape') {
// //         setShowDestDropdown(false);
// //       }
// //     } else if (routes.length > 0) {
// //       // Route List Navigation (when dropdown is closed)
// //       if (e.key === 'ArrowDown') {
// //         e.preventDefault();
// //         const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
// //         const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % routes.length;
// //         setSelectedRoute(routes[nextIdx]);
// //       } else if (e.key === 'ArrowUp') {
// //         e.preventDefault();
// //         const currentIdx = routes.findIndex(r => r.index === selectedRoute?.index);
// //         const prevIdx = currentIdx === -1 ? 0 : (currentIdx - 1 + routes.length) % routes.length;
// //         setSelectedRoute(routes[prevIdx]);
// //       } else if (e.key === 'Enter') {
// //         e.preventDefault();
// //         if (selectedRoute) openCameraGroup();
// //       }
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const selectOrigin = (suggestion) => {
// //     setOrigin(suggestion);
// //     setOriginQuery(suggestion.label);
// //     setShowOriginDropdown(false);
// //     setOriginSuggestions([]);
// //   };

// //   const selectDestination = (suggestion) => {
// //     setDestination(suggestion);
// //     setDestQuery(suggestion.label);
// //     setShowDestDropdown(false);
// //     setDestSuggestions([]);
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const swapLocations = () => {
// //     const tempOrigin = origin;
// //     const tempQuery = originQuery;

// //     setOrigin(destination);
// //     setDestination(tempOrigin);
// //     setOriginQuery(destQuery);
// //     setDestQuery(tempQuery);
// //   };

// //   const clearOrigin = () => {
// //     setOriginQuery('');
// //     setOrigin(null); // Now safe to set null because MapView handles it
// //     setOriginSuggestions([]);
// //   };

// //   const clearDestination = () => {
// //     setDestQuery('');
// //     setDestination(null);
// //     setDestSuggestions([]);
// //     setRoutes([]);
// //     setSelectedRoute(null);
// //     setCameras([]);
// //   };

// //   const closeRouteOptions = () => {
// //     // Full reset as requested: "reset map to your location or just clear all"
// //     setRoutes([]);
// //     setSelectedRoute(null);
// //     setCameras([]);

// //     setDestQuery('');
// //     setDestination(null);
// //     setDestSuggestions([]);

// //     // Also reset origin to ensure fresh start
// //     clearOrigin();
// //   };

// //   const handleMapClick = (location) => {
// //     // Smartly fill inputs based on what's empty
// //     // If origin is null (cleared explicitly) OR origin query is empty, treat as setting origin
// //     if (!origin || !originQuery) {
// //       setOrigin(location);
// //       setOriginQuery(location.label);
// //     } else {
// //       setDestination(location);
// //       setDestQuery(location.label);
// //     }
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   const openCameraGroup = () => {
// //     if (!cameras.length || !selectedRoute) return;

// //     const sessionId = 'route_' + Date.now();
// //     const routeData = {
// //       cameras: cameras,
// //       origin: origin?.label || 'Unknown',
// //       destination: destination?.label || 'Unknown',
// //       routeName: selectedRoute.name || 'Selected Route',
// //       distance: selectedRoute.distance,
// //       duration: selectedRoute.duration
// //     };

// //     localStorage.setItem(sessionId, JSON.stringify(routeData));
// //     // Open in new tab but ensure it works - using a robust method
// //     const newWindow = window.open(`/camera-group?session=${sessionId}`, '_blank');
// //     if (newWindow) newWindow.focus();
// //   };

// //   /* - - - - - - - - - - - - - - - - */

// //   return (
// //     <div className="h-screen flex flex-col bg-slate-900">
// //       {/* Professional Header */}
// //       <header className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center justify-between shadow-lg">
// //         <div className="flex items-center gap-3">
// //           <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2.5 rounded-lg shadow-lg">
// //             <Camera className="w-6 h-6 text-white" />
// //           </div>
// //           <div>
// //             <h1 className="text-xl font-bold text-white">RouteEye Intelligence</h1>
// //             <p className="text-xs text-slate-400">Traffic Camera Monitoring System</p>
// //           </div>
// //         </div>

// //         <button
// //           onClick={() => {
// //             // Force reset to current location
// //             if (navigator.geolocation) {
// //               navigator.geolocation.getCurrentPosition(
// //                 (pos) => {
// //                   const loc = {
// //                     lat: pos.coords.latitude,
// //                     lon: pos.coords.longitude,
// //                     label: 'Your Current Location'
// //                   };
// //                   setOrigin(loc);
// //                   setOriginQuery('Your Current Location');

// //                   if (window.mapInstance && typeof window.mapInstance.flyTo === 'function') {
// //                     window.mapInstance.flyTo({ center: [loc.lon, loc.lat], zoom: 14 });
// //                   }
// //                 },
// //                 (err) => {
// //                   console.error("Geolocation error:", err.message, err.code);
// //                   alert(`Location access failed: ${err.message}. Please enable location permissions.`);
// //                 }
// //               );
// //             } else {
// //               alert("Geolocation is not supported by this browser.");
// //             }
// //           }}
// //           className="flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-700 border border-slate-700"
// //         >
// //           <Navigation className="w-4 h-4 text-blue-400" />
// //           <span className="hidden sm:inline">Your Location</span>
// //         </button>
// //       </header>

// //       {/* Main Content */}
// //       <div className="flex-1 relative overflow-hidden">
// //         {/* Map */}
// //         {/* Map - Always render, handle null origin internally */}
// //         <MapView
// //           origin={origin}
// //           destination={destination}
// //           onDestinationChange={setDestination}
// //           onRoutesChange={setRoutes}
// //           onRouteSelect={setSelectedRoute}
// //           onCamerasChange={setCameras}
// //           selectedRoute={selectedRoute}
// //           onMapClick={handleMapClick}
// //         />

// //         {/* Floating Search Card */}
// //         <div className="absolute top-4 left-4 bg-white rounded-xl shadow-2xl p-4 w-96 z-20">
// //           <div className="space-y-3">
// //             {/* Origin */}
// //             <div className="relative z-[60]">
// //               <label className="text-xs font-semibold text-slate-700 mb-1 block">Origin</label>
// //               <div className="relative">
// //                 <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-green-600" />
// //                 <Input
// //                   type="text"
// //                   placeholder="Enter starting point..."
// //                   value={originQuery}
// //                   onChange={handleOriginChange}
// //                   onKeyDown={handleOriginKeyDown}
// //                   onFocus={() => originSuggestions.length > 0 && setShowOriginDropdown(true)}
// //                   className="pl-10 pr-8 border-slate-300"
// //                 />
// //                 {searchingOrigin ? (
// //                   <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
// //                     <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
// //                   </div>
// //                 ) : originQuery && (
// //                   <button
// //                     onClick={clearOrigin}
// //                     className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
// //                   >
// //                     <X className="w-4 h-4" />
// //                   </button>
// //                 )}
// //               </div>

// //               {/* Origin Dropdown */}
// //               {showOriginDropdown && originSuggestions.length > 0 && (
// //                 <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
// //                   {originSuggestions.map((suggestion, idx) => (
// //                     <button
// //                       key={idx}
// //                       onClick={() => selectOrigin(suggestion)}
// //                       className={`w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === originSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
// //                         }`}
// //                     >
// //                       <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
// //                       <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
// //                     </button>
// //                   ))}
// //                 </div>
// //               )}
// //             </div>

// //             {/* Swap Button */}
// //             <div className="flex justify-center items-center py-1">
// //               <button
// //                 onClick={swapLocations}
// //                 disabled={!origin || !destination}
// //                 className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200"
// //               >
// //                 <ArrowLeftRight className="w-4 h-4 text-slate-600" />
// //               </button>
// //             </div>

// //             {/* Destination */}
// //             <div className="relative z-[50]">
// //               <label className="text-xs font-semibold text-slate-700 mb-1 block">Destination</label>
// //               <div className="relative">
// //                 <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-red-600" />
// //                 <Input
// //                   ref={destInputRef}
// //                   type="text"
// //                   placeholder="Enter destination..."
// //                   value={destQuery}
// //                   onChange={handleDestChange}
// //                   onKeyDown={handleDestKeyDown}
// //                   onFocus={() => destSuggestions.length > 0 && setShowDestDropdown(true)}
// //                   className="pl-10 pr-8 border-slate-300"
// //                 />
// //                 {searchingDest ? (
// //                   <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
// //                     <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
// //                   </div>
// //                 ) : destQuery && (
// //                   <button
// //                     onClick={clearDestination}
// //                     className="absolute right-2 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600"
// //                   >
// //                     <X className="w-4 h-4" />
// //                   </button>
// //                 )}
// //               </div>

// //               {/* Destination Dropdown */}
// //               {showDestDropdown && destSuggestions.length > 0 && (
// //                 <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-60 overflow-y-auto">
// //                   {destSuggestions.map((suggestion, idx) => (
// //                     <button
// //                       key={idx}
// //                       onClick={() => selectDestination(suggestion)}
// //                       className={`w-full text-left px-3 py-2 text-sm border-b border-slate-100 last:border-0 ${idx === destSelectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
// //                         }`}
// //                     >
// //                       <div className="font-medium text-slate-900">{suggestion.label.split(',')[0]}</div>
// //                       <div className="text-xs text-slate-500 truncate">{suggestion.label}</div>
// //                     </button>
// //                   ))}
// //                 </div>
// //               )}
// //             </div>
// //           </div>
// //         </div>

// //         {/* Combined Route & Camera Panel */}
// //         {routes.length > 0 && (
// //           <div className="absolute top-4 right-4 w-96 z-20">
// //             <div className="bg-white rounded-xl shadow-2xl overflow-hidden">
// //               {/* Header */}
// //               <div className="p-4 border-b border-slate-100 flex justify-between items-center">
// //                 <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
// //                   <Navigation className="w-4 h-4 text-blue-600" />
// //                   Route Options
// //                 </h3>
// //                 <button
// //                   onClick={closeRouteOptions}
// //                   className="text-slate-400 hover:text-red-500 transition-colors"
// //                 >
// //                   <X className="w-4 h-4" />
// //                 </button>
// //               </div>

// //               {/* Routes List */}
// //               <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
// //                 {routes.map((route, idx) => {
// //                   const isShortest = idx === routes.reduce((minIdx, r, i, arr) => r.duration < arr[minIdx].duration ? i : minIdx, 0);
// //                   const isSelected = selectedRoute?.index === route.index;


// //                   return (
// //                     <button
// //                       key={idx}
// //                       onClick={() => setSelectedRoute(route)}
// //                       onDoubleClick={openCameraGroup}
// //                       className={`w-full text-left p-3 rounded-lg transition-all border ${isSelected
// //                         ? 'bg-blue-50 border-blue-200 shadow-sm'
// //                         : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-100'
// //                         } group`}
// //                     >
// //                       <div className="flex justify-between items-center mb-1">
// //                         <div className="flex items-center gap-2 max-w-[90%]">
// //                           <span className={`text-sm truncate ${isSelected ? 'font-bold text-blue-900' : 'font-semibold text-slate-700'}`}>
// //                             {route.name}
// //                           </span>
// //                           {isShortest && (
// //                             <span className="text-[10px] font-bold bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200 flex-shrink-0">
// //                               Shortest
// //                             </span>
// //                           )}
// //                         </div>
// //                         <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded text-xs font-medium text-slate-600">
// //                           <Camera className="w-3 h-3" />
// //                           {route.cameraCount}
// //                         </div>
// //                       </div>
// //                       <div className="text-xs text-slate-500 flex items-center gap-3 pl-1">
// //                         <span className={isShortest ? "font-medium text-green-700" : ""}>{route.distance.toFixed(1)} km</span>
// //                         <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
// //                         <span className={isShortest ? "font-medium text-green-700" : ""}>{route.duration} min</span>
// //                       </div>
// //                     </button>
// //                   );
// //                 })}
// //               </div>

// //               {/* Camera Coverage Section - Aesthetic Update */}
// //               {cameras.length > 0 && selectedRoute && (
// //                 <div className="bg-slate-50 border-t border-slate-100 p-4">
// //                   <div className="flex items-start justify-between mb-4">
// //                     <div>
// //                       <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
// //                         <Camera className="w-4 h-4 text-blue-600" />
// //                         Surveillance Intel
// //                       </h3>
// //                       <p className="text-xs text-slate-500 mt-1">
// //                         Active monitoring points
// //                       </p>
// //                     </div>
// //                   </div>

// //                   <div className="grid grid-cols-3 gap-2 mb-4 text-center">
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Cameras</div>
// //                       <div className="font-semibold text-sm text-blue-600">{cameras.length}</div>
// //                     </div>
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Avg Dist</div>
// //                       <div className="font-semibold text-sm text-slate-700">
// //                         {Math.round(cameras.reduce((acc, cam) => acc + (cam.distance || 0), 0) / (cameras.length || 1))}m
// //                       </div>
// //                     </div>
// //                     <div className="bg-white border border-slate-200 rounded p-2 shadow-sm">
// //                       <div className="text-xs text-slate-400 uppercase tracking-wider text-[10px]">Density</div>
// //                       <div className="font-semibold text-sm text-slate-700">{(cameras.length / selectedRoute.distance).toFixed(1)}/km</div>
// //                     </div>
// //                   </div>

// //                   <Button
// //                     onClick={openCameraGroup}
// //                     className="w-full bg-blue-600 hover:bg-blue-700 text-white shadow-md font-medium"
// //                     size="default"
// //                   >
// //                     <Eye className="w-4 h-4 mr-2" />
// //                     View Live Camera Feeds
// //                   </Button>
// //                 </div>
// //               )}
// //             </div>
// //           </div>
// //         )}
// //       </div>
// //     </div >
// //   );
// // }

// // /* - - - - - - - - - - - - - - - - */