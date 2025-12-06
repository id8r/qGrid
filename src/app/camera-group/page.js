/* src/app/camera-group/page.js | Eyes on Your Route - Camera Grid | Sree | 06 Dec 2025 */

'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Maximize2, Volume2, VolumeX, RefreshCw, X, Camera, MapPin } from 'lucide-react';

function CameraGroupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [cameras, setCameras] = useState([]);
  const [routeInfo, setRouteInfo] = useState(null);
  const [removedCameras, setRemovedCameras] = useState(new Set());

  /* - - - - - - - - - - - - - - - - */

  useEffect(() => {
    const sessionId = searchParams.get('session');
    if (!sessionId) {
      // Don't auto-redirect, show error state for debugging
      // router.push('/');
      return;
    }

    try {
      const data = localStorage.getItem(sessionId);
      if (!data) {
        console.error('No route data found in localStorage for session:', sessionId);
        // router.push('/');
        return;
      }

      const routeData = JSON.parse(data);
      setCameras(routeData.cameras || []);
      setRouteInfo({
        origin: routeData.origin,
        destination: routeData.destination,
        routeName: routeData.routeName,
        distance: routeData.distance,
        duration: routeData.duration
      });
    } catch (err) {
      console.error('Failed to load route data:', err);
      // router.push('/');
    }
  }, [searchParams, router]);

  /* - - - - - - - - - - - - - - - - */

  const handleRemoveCamera = (id) => {
    setRemovedCameras(prev => new Set([...prev, id]));
  };

  const handleResetCameras = () => {
    setRemovedCameras(new Set());
  };

  const handleBackToMap = () => {
    window.close();
    setTimeout(() => {
      router.push('/');
    }, 100);
  };

  /* - - - - - - - - - - - - - - - - */

  const visibleCameras = cameras.filter(cam => !removedCameras.has(cam.id));

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Professional Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-gradient-to-br from-blue-500 to-blue-700 p-2.5 rounded-lg shadow-lg">
              <Camera className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Eyes on Your Route</h1>
              <p className="text-sm text-slate-400">
                {visibleCameras.length} of {cameras.length} cameras active
                {removedCameras.size > 0 && (
                  <button
                    onClick={handleResetCameras}
                    className="ml-2 text-xs text-blue-400 hover:text-blue-300 underline"
                  >
                    Reset all
                  </button>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {routeInfo && (
              <div className="hidden md:flex items-center gap-3 text-sm">
                <div className="flex items-center gap-2 text-green-400">
                  <MapPin className="w-4 h-4" />
                  <span className="max-w-[150px] truncate">{routeInfo.origin}</span>
                </div>
                <span className="text-slate-500">→</span>
                <div className="flex items-center gap-2 text-red-400">
                  <MapPin className="w-4 h-4" />
                  <span className="max-w-[150px] truncate">{routeInfo.destination}</span>
                </div>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">{routeInfo.routeName}</span>
              </div>
            )}

            <button
              onClick={() => window.close()}
              className="p-2 text-slate-400 hover:text-white transition-colors"
              title="Close tab"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Route Info Bar - Mobile */}
        {routeInfo && (
          <div className="md:hidden mt-3 pt-3 border-t border-slate-700 flex items-center gap-2 text-xs text-slate-400">
            <span className="text-green-400 truncate max-w-[120px]">{routeInfo.origin}</span>
            <span>→</span>
            <span className="text-red-400 truncate max-w-[120px]">{routeInfo.destination}</span>
            <span>•</span>
            <span>{routeInfo.distance?.toFixed(1)} km</span>
          </div>
        )}
      </header>

      {/* Camera Grid */}
      <div className="p-6">
        {visibleCameras.length === 0 ? (
          <div className="text-center py-20">
            <Camera className="w-20 h-20 mx-auto mb-6 text-slate-600" />
            <h2 className="text-2xl font-bold text-white mb-2">No Cameras to Display</h2>
            <p className="text-slate-400 mb-6">
              All cameras have been removed
            </p>
            <Button
              onClick={handleResetCameras}
              size="lg"
              className="bg-blue-600 hover:bg-blue-700"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Reset All Cameras
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleCameras.map((camera) => (
              <CameraTile
                key={camera.id}
                camera={camera}
                onRemove={handleRemoveCamera}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* - - - - - - - - - - - - - - - - */

function CameraTile({ camera, onRemove }) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [muted, setMuted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  /* - - - - - - - - - - - - - - - - */

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    const handleKeyPress = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        exitFullscreen();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleKeyPress);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [isFullscreen]);

  /* - - - - - - - - - - - - - - - - */

  const handleDoubleClick = () => {
    if (!isFullscreen && containerRef.current) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen();
      } else if (containerRef.current.webkitRequestFullscreen) {
        containerRef.current.webkitRequestFullscreen();
      }
    } else {
      exitFullscreen();
    }
  };

  const exitFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else if (document.webkitFullscreenElement) {
      document.webkitExitFullscreen();
    }
  };

  /* - - - - - - - - - - - - - - - - */

  const handleFullscreen = () => {
    if (!isFullscreen && containerRef.current) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen();
      } else if (containerRef.current.webkitRequestFullscreen) {
        containerRef.current.webkitRequestFullscreen();
      }
    } else {
      exitFullscreen();
    }
  };

  const handleRefresh = () => {
    if (videoRef.current) {
      setLoading(true);
      setError(false);
      videoRef.current.load();
      videoRef.current.play().catch(() => setError(true));
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !muted;
      setMuted(!muted);
    }
  };

  /* - - - - - - - - - - - - - - - - */

  return (
    <div
      ref={containerRef}
      className="bg-slate-800 rounded-lg overflow-hidden border border-slate-700 group flex flex-col shadow-lg"
      onDoubleClick={handleDoubleClick}
    >
      {/* Video - Fixed height to ensure uniform grid */}
      <div className="relative w-full h-56 bg-slate-900 cursor-pointer">
        {loading && !error && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}

        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
            <Camera className="w-12 h-12 mb-2 opacity-50" />
            <p className="text-sm">Stream unavailable</p>
            <button
              onClick={handleRefresh}
              className="mt-2 text-xs text-blue-400 hover:text-blue-300"
            >
              Try again
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={camera.stream_url}
            autoPlay
            muted={muted}
            loop
            playsInline
            onLoadedData={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setError(true);
            }}
            className="w-full h-full object-cover"
          />
        )}

        {/* Status Indicator Overlay (Always visible) */}
        {!loading && !error && (
          <div className="absolute top-2 right-2 flex gap-1">
            <div className="bg-black/60 backdrop-blur-sm px-1.5 py-0.5 rounded text-[10px] text-white flex items-center gap-1">
              <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
              LIVE
            </div>
            {muted && (
              <div className="bg-black/60 backdrop-blur-sm p-1 rounded text-white/80">
                <VolumeX className="w-3 h-3" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Controls - Always Visible */}
      <div className="p-3 border-t border-slate-700 bg-slate-800 flex items-center justify-between gap-3">
        {/* Info */}
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-white text-sm truncate" title={camera.id}>
            {camera.id.split('_')[0]}
          </h3>
          <p className="text-xs text-slate-400 truncate mt-0.5" title={camera.label}>
            {camera.label || camera.location || 'Traffic Cam'}
          </p>
          {camera.distance !== undefined && (
            <p className="text-[10px] text-slate-500 mt-0.5">
              {Math.round(camera.distance)}m away
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-700"
            onClick={handleRefresh}
            title="Refresh Feed"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-700"
            onClick={toggleMute}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-700"
            onClick={handleFullscreen}
            title="Fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </Button>

          <div className="w-px h-4 bg-slate-700 mx-1"></div>

          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 text-red-500 hover:text-red-400 hover:bg-red-950/30"
            onClick={() => onRemove(camera.id)}
            title="Remove Camera"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* - - - - - - - - - - - - - - - - */

export default function CameraGroupPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-white">Loading surveillance grid...</p>
        </div>
      </div>
    }>
      <CameraGroupContent />
    </Suspense>
  );
}

/* - - - - - - - - - - - - - - - - */