// API route for Mappls routing
export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    if (!start || !end) {
        return Response.json({ error: 'Start and end required' }, { status: 400 });
    }

    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY;

    try {
        // Use Mappls Direction API
        const url = `https://apis.mappls.com/advancedmaps/v1/${MAP_KEY}/route_adv/driving/${start};${end}?geometries=polyline&overview=full&steps=true&alternatives=true`;

        const response = await fetch(url);
        const data = await response.json();

        return Response.json(data);
    } catch (error) {
        console.error('Routing error:', error);
        return Response.json({ error: 'Routing failed' }, { status: 500 });
    }
}
