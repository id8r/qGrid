// API route for routing using OSRM - temporary fallback
export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    if (!start || !end) {
        return Response.json({ error: 'Start and end required' }, { status: 400 });
    }

    try {
        // Use OSRM (free, no API key needed)
        const url = `https://router.project-osrm.org/route/v1/driving/${start};${end}?alternatives=true&overview=full&geometries=polyline&steps=true`;

        const response = await fetch(url);
        const data = await response.json();

        return Response.json(data);
    } catch (error) {
        console.error('Routing error:', error);
        return Response.json({ error: 'Routing failed' }, { status: 500 });
    }
}
