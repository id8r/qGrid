/* src/components/X_MapControls.js | UNUSED - RouteEye - Professional Traffic Intelligence | Sree | 07 Dec 2025 */

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * MapControls (updated) - uses server-side /api/mappls/search proxy
 *
 * Replace your existing MapControls with this file.
 * It calls GET /api/mappls/search?query=... which avoids client-side 412 issues.
 *
 * Props:
 * - initialOrigin, initialDestination (optional)
 * - onGo({ origin, destination })
 */

export default function MapControls({ initialOrigin = null, initialDestination = null, onGo }) {
  const [originQuery, setOriginQuery] = useState(initialOrigin?.label || '');
  const [destinationQuery, setDestinationQuery] = useState(initialDestination?.label || '');
  const [originSelection, setOriginSelection] = useState(initialOrigin || null);
  const [destinationSelection, setDestinationSelection] = useState(initialDestination || null);

  const [suggestions, setSuggestions] = useState([]);
  const [activeField, setActiveField] = useState(null); // 'origin' | 'destination'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const abortRef = useRef(null);
  const debounceRef = useRef(null);

  const MIN_CHARS = 2;

  // server proxy URL for search
  const serverSearchUrl = '/api/mappls/search';

  useEffect(() => {
    if (initialOrigin) {
      setOriginSelection(initialOrigin);
      setOriginQuery(initialOrigin.label || `${initialOrigin.lat},${initialOrigin.lng}`);
    }
    if (initialDestination) {
      setDestinationSelection(initialDestination);
      setDestinationQuery(initialDestination.label || `${initialDestination.lat},${initialDestination.lng}`);
    }
  }, [initialOrigin, initialDestination]);

  const fetchSuggestions = useCallback(
    async (q) => {
      setError(null);
      if (!q || q.length < MIN_CHARS) {
        setSuggestions([]);
        return;
      }

      // cancel previous
      if (abortRef.current) {
        try { abortRef.current.abort(); } catch (e) { }
      }
      const ac = new AbortController();
      abortRef.current = ac;
      setLoading(true);

      try {
        const url = `${serverSearchUrl}?query=${encodeURIComponent(q)}&limit=6`;
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          setError(`Search proxy failed (${res.status})`);
          setSuggestions([]);
          setLoading(false);
          return;
        }
        const json = await res.json();
        const items = Array.isArray(json?.results) ? json.results : [];
        setSuggestions(items);
      } catch (err) {
        if (err.name === 'AbortError') {
          // ignore
        } else {
          console.error('Search proxy error', err);
          setError('Search error');
          setSuggestions([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [serverSearchUrl]
  );

  useEffect(() => {
    if (activeField === 'origin') {
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        fetchSuggestions(originQuery);
      }, 300);
    }
    return () => clearTimeout(debounceRef.current);
  }, [originQuery, activeField, fetchSuggestions]);

  useEffect(() => {
    if (activeField === 'destination') {
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        fetchSuggestions(destinationQuery);
      }, 300);
    }
    return () => clearTimeout(debounceRef.current);
  }, [destinationQuery, activeField, fetchSuggestions]);

  const onSelectSuggestion = (item) => {
    if (!item) return;
    const sel = { lat: Number(item.lat), lng: Number(item.lng), label: item.label, raw: item.raw || null };
    if (activeField === 'origin') {
      setOriginSelection(sel);
      setOriginQuery(item.label || `${sel.lat},${sel.lng}`);
    } else if (activeField === 'destination') {
      setDestinationSelection(sel);
      setDestinationQuery(item.label || `${sel.lat},${sel.lng}`);
    }
    setSuggestions([]);
    setActiveField(null);
  };

  const onSwap = () => {
    const o = originSelection;
    const d = destinationSelection;
    setOriginSelection(d);
    setDestinationSelection(o);
    setOriginQuery(d?.label || '');
    setDestinationQuery(o?.label || '');
  };

  const onClear = () => {
    setOriginSelection(null);
    setDestinationSelection(null);
    setOriginQuery('');
    setDestinationQuery('');
    setSuggestions([]);
    setActiveField(null);
    setError(null);
  };

  const handleGo = () => {
    if (!originSelection || !destinationSelection) {
      setError('Please select both origin and destination from suggestions.');
      return;
    }
    setError(null);
    if (typeof onGo === 'function') onGo({ origin: originSelection, destination: destinationSelection });
  };

  const renderSuggestions = () => {
    if (!activeField) return null;
    return (
      <div style={styles.suggestions}>
        {loading && <div style={styles.suggItem}>Searching…</div>}
        {error && <div style={{ ...styles.suggItem, color: 'crimson' }}>{error}</div>}
        {!loading && !error && suggestions.length === 0 && <div style={styles.suggItem}>No suggestions</div>}
        {!loading &&
          suggestions.map((s, i) => (
            <div
              key={i}
              style={styles.suggItem}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectSuggestion(s);
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600 }}>{s.label}</div>
              <div style={{ fontSize: 12, color: '#666' }}>
                {s.lat && s.lng ? `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}` : ''}
              </div>
            </div>
          ))}
      </div>
    );
  };

  return (
    <div style={styles.container}>
      <div style={styles.row}>
        <div style={{ flex: 1, marginRight: 8 }}>
          <label style={styles.label}>From</label>
          <input
            style={styles.input}
            value={originQuery}
            onChange={(e) => {
              setOriginQuery(e.target.value);
              setActiveField('origin');
            }}
            onFocus={() => {
              setActiveField('origin');
              if (originQuery && originQuery.length >= MIN_CHARS) fetchSuggestions(originQuery);
            }}
            placeholder="Type origin (e.g. Vidhana Soudha)"
            aria-label="From"
          />
          {activeField === 'origin' && renderSuggestions()}
        </div>

        <div style={{ width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button title="Swap origin & destination" onClick={onSwap} style={styles.swapButton}>⇅</button>
        </div>

        <div style={{ flex: 1, marginLeft: 8 }}>
          <label style={styles.label}>To</label>
          <input
            style={styles.input}
            value={destinationQuery}
            onChange={(e) => {
              setDestinationQuery(e.target.value);
              setActiveField('destination');
            }}
            onFocus={() => {
              setActiveField('destination');
              if (destinationQuery && destinationQuery.length >= MIN_CHARS) fetchSuggestions(destinationQuery);
            }}
            placeholder="Type destination (e.g. Bangalore Airport)"
            aria-label="To"
          />
          {activeField === 'destination' && renderSuggestions()}
        </div>
      </div>

      <div style={styles.actionsRow}>
        <button onClick={onClear} style={styles.secondaryButton}>Clear</button>
        <div style={{ width: 12 }} />
        <button onClick={handleGo} style={styles.primaryButton}>Go</button>
      </div>

      <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
        <div>Origin: {originSelection ? originSelection.label : '—'}</div>
        <div>Destination: {destinationSelection ? destinationSelection.label : '—'}</div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    width: 420,
    maxWidth: 'calc(100vw - 32px)',
    background: 'white',
    padding: 12,
    borderRadius: 8,
    boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
    fontFamily: 'Inter, system-ui, Arial',
  },
  row: { display: 'flex', alignItems: 'flex-start', gap: 8 },
  label: { display: 'block', fontSize: 12, color: '#333', marginBottom: 6 },
  input: {
    width: '100%',
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid #e5e7eb',
    fontSize: 14,
    boxSizing: 'border-box',
  },
  swapButton: {
    background: '#f3f4f6',
    border: '1px solid #e5e7eb',
    padding: 8,
    borderRadius: 8,
    cursor: 'pointer',
  },
  actionsRow: { marginTop: 10, display: 'flex', justifyContent: 'flex-end' },
  primaryButton: {
    background: '#0ea5a4',
    color: 'white',
    padding: '8px 14px',
    borderRadius: 8,
    cursor: 'pointer',
    border: 'none',
    fontWeight: 700,
  },
  secondaryButton: {
    background: '#fff',
    color: '#374151',
    padding: '8px 12px',
    borderRadius: 8,
    cursor: 'pointer',
    border: '1px solid #e5e7eb',
  },
  suggestions: {
    position: 'absolute',
    marginTop: 6,
    width: '100%',
    maxHeight: 260,
    overflow: 'auto',
    background: 'white',
    border: '1px solid #eee',
    borderRadius: 8,
    boxShadow: '0 10px 30px rgba(0,0,0,0.08)',
    zIndex: 9999,
  },
  suggItem: {
    padding: 10,
    borderBottom: '1px solid #f3f4f6',
    cursor: 'pointer',
  },
};

/* - - - - - - - - - - - - - - - - */