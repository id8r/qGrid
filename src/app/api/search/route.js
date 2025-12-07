// API route for search using Photon (OSM) - temporary fallback
export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query');

    if (!query) {
        return Response.json({ error: 'Query required' }, { status: 400 });
    }

    try {
        // Use Photon (Komoot) geocoding - free, no API key needed
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lat=12.9716&lon=77.5946`;

        const response = await fetch(url);
        const data = await response.json();

        // Convert Photon format to Mappls-like format
        const suggestedLocations = data.features.map(feature => ({
            placeName: feature.properties.name,
            placeAddress: [feature.properties.name, feature.properties.city, feature.properties.state, feature.properties.country].filter(Boolean).join(', '),
            latitude: feature.geometry.coordinates[1],
            longitude: feature.geometry.coordinates[0],
        }));

        return Response.json({ suggestedLocations });
    } catch (error) {
        console.error('Search error:', error);
        return Response.json({ error: 'Search failed' }, { status: 500 });
    }
}
