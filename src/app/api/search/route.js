// API route for Mappls search
export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query');

    if (!query) {
        return Response.json({ error: 'Query required' }, { status: 400 });
    }

    const MAP_KEY = process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY;

    try {
        // Use Mappls Autosuggest API
        const url = `https://atlas.mappls.com/api/places/search/json?query=${encodeURIComponent(query)}&access_token=${MAP_KEY}`;

        const response = await fetch(url);
        const data = await response.json();

        return Response.json(data);
    } catch (error) {
        console.error('Search error:', error);
        return Response.json({ error: 'Search failed' }, { status: 500 });
    }
}
