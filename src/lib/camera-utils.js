/* src/lib/camera-utils.js | Camera matching & generation | Sree | 16 Jun 2025 */

// Haversine distance calculation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
}

/* - - - - - - - - - - - - - - - - */

// Distance from point to line segment
function distanceToLineSegment(lat, lon, lat1, lon1, lat2, lon2) {
  const d1 = calculateDistance(lat, lon, lat1, lon1);
  const d2 = calculateDistance(lat, lon, lat2, lon2);
  const segmentLength = calculateDistance(lat1, lon1, lat2, lon2);

  if (segmentLength === 0) return d1;

  // Simple linear interpolation for city-scale distances
  const dx = lon2 - lon1;
  const dy = lat2 - lat1;

  if (dx === 0 && dy === 0) return d1;

  const t = Math.max(0, Math.min(1,
    ((lon - lon1) * dx + (lat - lat1) * dy) / (dx * dx + dy * dy)
  ));

  const projLat = lat1 + t * dy;
  const projLon = lon1 + t * dx;

  return calculateDistance(lat, lon, projLat, projLon);
}

/* - - - - - - - - - - - - - - - - */

// Find nearest point index on polyline for sorting
function findNearestRoutePoint(lat, lon, polyline) {
  let minDistance = Number.POSITIVE_INFINITY;
  let minIndex = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const [lon1, lat1] = polyline[i];
    const [lon2, lat2] = polyline[i + 1];
    const distance = distanceToLineSegment(lat, lon, lat1, lon1, lat2, lon2);

    if (distance < minDistance) {
      minDistance = distance;
      minIndex = i;
    }
  }

  return { distance: minDistance, index: minIndex };
}

/* - - - - - - - - - - - - - - - - */

// Get cameras within buffer distance from route
export function getCamerasNearRoute(cameras, routePolyline, bufferMeters = 100) {
  const matched = [];

  for (const camera of cameras) {
    const { distance, index } = findNearestRoutePoint(camera.lat, camera.lon, routePolyline);

    if (distance <= bufferMeters) {
      matched.push({
        ...camera,
        distance: Math.round(distance),
        routeIndex: index // Store index for sequential sorting
      });
    }
  }

  // Sort by position along the route (index)
  matched.sort((a, b) => a.routeIndex - b.routeIndex);
  return matched;
}

/* - - - - - - - - - - - - - - - - */

// ✅ FIXED: Generate cameras with realistic names and reduced count
export function generateCamerasAlongRoute(routePolyline, cameraTemplates, numCameras = 5, routeName = 'Route') {
  if (!routePolyline || routePolyline.length < 2) return [];

  const generated = [];
  // Use a larger step to spread them out more suitable for the reduced count
  const step = Math.floor(routePolyline.length / (numCameras + 1));
  const shuffled = [...cameraTemplates].sort(() => Math.random() - 0.5);

  // Clean route name for labels (remove "via ")
  const cleanName = routeName.replace('via ', '');

  for (let i = 1; i <= numCameras && i * step < routePolyline.length; i++) {
    const pointIndex = i * step;
    const [lon, lat] = routePolyline[pointIndex];
    const template = shuffled[(i - 1) % shuffled.length];

    generated.push({
      id: template.id,
      label: `Cam ${i} - ${cleanName}`, // Realistic label: "Cam 1 - Outer Ring Road"
      location: `${cleanName} (Mile ${i})`,
      lat,
      lon,
      stream_url: template.stream_url,
      distance: 0,
      routeIndex: pointIndex // Ensure it fits into the sequential sort
    });
  }

  return generated;
}

/* - - - - - - - - - - - - - - - - */

// ✅ NEW: Separate async geocoding service (optional)
export async function geocodeCameraLocation(lat, lon) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
      {
        headers: { 'User-Agent': 'RouteEye/1.0' } // Required by Nominatim
      }
    );

    if (!res.ok) return null;

    const data = await res.json();
    const road = data.address?.road || data.address?.suburb || data.address?.neighbourhood;
    const area = data.address?.suburb || data.address?.city_district;

    return road ? `${road}${area ? ', ' + area : ''}` : null;
  } catch (err) {
    console.error('Geocoding failed:', err);
    return null;
  }
}

/* - - - - - - - - - - - - - - - - */

// ✅ NEW: Batch geocode with rate limiting (1 req/sec for Nominatim)
export async function batchGeocodeCameras(cameras) {
  const results = [];

  for (let i = 0; i < cameras.length; i++) {
    const camera = cameras[i];

    // Rate limit: 1 request per second
    if (i > 0) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    const location = await geocodeCameraLocation(camera.lat, camera.lon);

    results.push({
      ...camera,
      location: location || camera.location || `Camera ${i + 1}`
    });
  }

  return results;
}

/* - - - - - - - - - - - - - - - - */