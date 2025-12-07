// src/app/map-test/page.js
'use client';

import React, { useEffect, useRef, useState } from 'react';

export default function MapTestPage() {
  const containerRef = useRef(null);
  const [logLines, setLogLines] = useState([]);
  const pushLog = (s) => setLogLines(l => [...l, `${new Date().toLocaleTimeString()}: ${s}`]);

  const KEY = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY : undefined;
  const ALT = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN : undefined;

  useEffect(() => {
    pushLog(`Detected env NEXT_PUBLIC_MAPPLS_MAP_KEY: ${KEY ? 'present' : 'missing'}`);
    pushLog(`Detected env NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN: ${ALT ? 'present' : 'missing'}`);

    if (!KEY && !ALT) {
      pushLog('No client key found — set NEXT_PUBLIC_MAPPLS_MAP_KEY and redeploy.');
      return;
    }

    const SDK_BASE = 'https://sdk.mappls.com/map/sdk/web?v=3.0&libraries=polydraw';
    const tries = [];

    // prepare attempts: prefer key, then access_token, then alternate param uses same KEY
    if (KEY) tries.push({ param: 'key', token: KEY });
    if (ALT) tries.push({ param: 'access_token', token: ALT });
    if (KEY) tries.push({ param: 'access_token', token: KEY });

    let aborted = false;

    (async () => {
      for (let i = 0; i < tries.length && !aborted; i++) {
        const { param, token } = tries[i];
        const url = `${SDK_BASE}&${param}=${encodeURIComponent(token)}`;
        pushLog(`Attempt ${i + 1}: loading script with param="${param}" => ${url.slice(0, 150)}${url.length > 150 ? '…' : ''}`);

        // remove any previous script with data-test attr
        document.querySelectorAll('script[data-mappls-test]').forEach(s => s.remove());

        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.setAttribute('data-mappls-test', param);
        let loaded = false;

        const timeout = setTimeout(() => {
          if (!loaded) {
            pushLog(`Attempt ${i + 1} timeout after 8s`);
            try { s.remove(); } catch (e) { }
            // continue to next
          }
        }, 8000);

        const result = await new Promise((resolve) => {
          s.onload = () => {
            if (!window.mappls) {
              setStatus('SDK_LOADED_NO_GLOBAL');
              return;
            }
            try {
              // use lowercase global and container ID string
              const mp = window.mappls;
              const opts = { center: [77.5946, 12.9716], zoom: 12 };
              // IMPORTANT: pass container id 'map-test-container' as first arg
              new mp.Map('map-test-container', opts);
              setStatus('MAP_OK');
            } catch (err) {
              setStatus('MAP_INIT_FAILED:' + String(err.message || err));
            }
          };

          s.onerror = (ev) => {
            loaded = true;
            clearTimeout(timeout);
            resolve({ ok: false, err: 'script load error' });
          };
          document.head.appendChild(s);
        });

        if (!result.ok) {
          pushLog(`Attempt ${i + 1} script load failed (${result.err || 'unknown'})`);
          continue;
        }

        // script loaded — inspect globals and attempt to instantiate map
        const candidates = ['mappls', 'Mappls', 'MapPls', 'MAPPLS', 'mapPls', 'mapP'];
        const present = candidates.filter(c => typeof window[c] !== 'undefined').map(c => ({ name: c, type: typeof window[c] }));
        pushLog(`Globals present after load: ${present.length ? JSON.stringify(present) : 'none'}`);

        // Also always report window.mappls if present
        if (window.mappls) pushLog(`window.mappls exists, typeof: ${typeof window.mappls}`);
        if (window.Mappls) pushLog(`window.Mappls exists, typeof: ${typeof window.Mappls}`);

        // Try instantiation patterns conservatively
        try {
          const opts = { center: [77.5946, 12.9716], zoom: 12 };
          // patterns to try:
          const patterns = [
            { desc: 'new window.mappls.Map(element, opts)', fn: () => new window.mappls.Map(containerRef.current, opts) },
            { desc: 'new window.mappls.Map("id", opts)', fn: () => new window.mappls.Map('mappls-test-container', opts) },
            { desc: 'new window.Mappls.Map(element, opts)', fn: () => new window.Mappls.Map(containerRef.current, opts) },
            { desc: 'window.mappls.Map(container, opts) (no new)', fn: () => window.mappls.Map ? window.mappls.Map(containerRef.current, opts) : null },
            { desc: 'window.mappls && window.mappls.initialize(container)', fn: () => window.mappls.initialize ? window.mappls.initialize(containerRef.current) : null },
          ];

          let instOk = false;
          for (let p of patterns) {
            try {
              if (typeof window !== 'undefined' && p.fn) {
                const maybe = p.fn();
                pushLog(`Tried: ${p.desc} -> ${maybe ? 'returned value' : 'no return value'}`);
                instOk = true;
                break;
              }
            } catch (err) {
              pushLog(`Pattern failed: ${p.desc} -> ${String(err.message || err)}`);
            }
          }
          if (instOk) {
            pushLog(`Map instantiation successful for attempt ${i + 1} (param=${param})`);
            // keep the successful script and stop trying further
            aborted = true;
            break;
          } else {
            pushLog(`No instantiation pattern succeeded for attempt ${i + 1}`);
            // remove script and continue
            document.querySelectorAll('script[data-mappls-test]').forEach(s => s.remove());
          }
        } catch (err) {
          pushLog(`Exception while instantiating: ${String(err)}`);
          document.querySelectorAll('script[data-mappls-test]').forEach(s => s.remove());
        }
      } // end for

      if (!aborted) pushLog('All attempts exhausted — SDK did not instantiate a map. Check network 401 & referer header.');
    })();

    return () => { aborted = true; document.querySelectorAll('script[data-mappls-test]').forEach(s => s.remove()); };
  }, []);

  return (
    <div style={{ height: '100vh', margin: 0 }}>
      <div style={{ position: 'absolute', zIndex: 9999, top: 12, left: 12, width: 420, background: 'white', padding: 12, borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.08)' }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Mappls debug loader</div>
        <div style={{ fontSize: 13, marginBottom: 8 }}>This page will try several loader param patterns and log results.</div>
        <div style={{ maxHeight: 360, overflow: 'auto', fontSize: 12, lineHeight: 1.4 }}>
          {logLines.map((l, i) => <div key={i} style={{ padding: '4px 0', borderBottom: i < logLines.length - 1 ? '1px dashed #eee' : 'none' }}>{l}</div>)}
        </div>
      </div>

      <div id="mappls-test-container" ref={containerRef} style={{ width: '100%', height: '100vh', background: '#f3f4f6' }} />
    </div>
  );
}
