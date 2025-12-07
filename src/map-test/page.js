// src/app/map-test/page.js
'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Minimal Mappls test page (plain JS). Drops any other app logic so SDK loading is isolated.
 *
 * Behavior:
 *  - Attempts to load SDK using `key=` param first (preferred).
 *  - If script fails to load (onerror), retries with `access_token=` param.
 *  - On success, instantiates map with: new mappls.Map(container, options)
 *
 * Environment variables (for dev):
 *  - NEXT_PUBLIC_MAPPLS_MAP_KEY         (preferred Web SDK key)
 *  - NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN    (alternate token name, if your dashboard gives that)
 *
 * Usage:
 *  - Place this file at src/app/map-test/page.js (App Router).
 *  - Ensure NEXT_PUBLIC_MAPPLS_MAP_KEY is set in .env.local (or NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN).
 *  - Deploy to Vercel or open locally (localhost).
 */

export default function MapTestPage() {
  const containerRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [attempts, setAttempts] = useState([]);
  const mapRef = useRef(null);

  // read env keys injected at build time by Next.js
  const CLIENT_KEY = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY : undefined;
  const CLIENT_ACCESS_TOKEN = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN : undefined;

  useEffect(() => {
    if (!containerRef.current) return;
    if (!CLIENT_KEY && !CLIENT_ACCESS_TOKEN) {
      setStatus('missing-keys');
      setAttempts(prev => [...prev, { when: Date.now(), note: 'No client keys provided (NEXT_PUBLIC_MAPPLS_MAP_KEY or NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN)' }]);
      return;
    }

    let didLoad = false;
    let tried = [];

    const SDK_BASE = 'https://sdk.mappls.com/map/sdk/web?v=3.0&libraries=polydraw';

    function makeSrcWithKey(keyParam, token) {
      // sanitize token (trim)
      const t = String(token || '').trim();
      if (!t) return null;
      // Some Mappls examples use `key=`, others `access_token=`; this function builds exact URL.
      return `${SDK_BASE}&${keyParam}=${encodeURIComponent(t)}`;
    }

    function tryLoad(paramName, token, onSuccess, onFailure) {
      const src = makeSrcWithKey(paramName, token);
      if (!src) {
        onFailure(new Error('no token provided'));
        return;
      }

      const script = document.createElement('script');
      script.async = true;
      script.src = src;
      script.setAttribute('data-mappls-test', paramName);
      script.onload = () => {
        // give small delay to allow any inline sdk auth check to happen
        setTimeout(() => {
          if (window.mappls) {
            onSuccess({ src, paramName, tokenUsed: token });
          } else {
            // SDK loaded but did not expose `mappls` global
            onFailure(new Error('SDK loaded but window.mappls missing'));
          }
        }, 250);
      };
      script.onerror = (ev) => {
        onFailure(new Error('script load error'));
      };
      document.head.appendChild(script);
      return script;
    }

    async function initFlow() {
      setStatus('loading');
      // attempt order: key, access_token
      const attemptsOrder = [];
      if (CLIENT_KEY) attemptsOrder.push({ param: 'key', token: CLIENT_KEY });
      if (CLIENT_ACCESS_TOKEN) attemptsOrder.push({ param: 'access_token', token: CLIENT_ACCESS_TOKEN });
      // if only access token exists in env under NEXT_PUBLIC_MAPPLS_MAP_KEY name, it's covered.
      // We'll also allow trying 'access_token' even if only KEY exists (some dashboards expect access_token param)
      if (CLIENT_KEY && !CLIENT_ACCESS_TOKEN) attemptsOrder.push({ param: 'access_token', token: CLIENT_KEY });

      for (let i = 0; i < attemptsOrder.length; i++) {
        const a = attemptsOrder[i];
        tried.push({ when: Date.now(), param: a.param, tokenPreview: String(a.token).slice(0,8) + '…' });
        setAttempts([...tried]);
        // wrap in promise
        const result = await new Promise((resolve) => {
          let cleaned = false;
          const s = tryLoad(a.param, a.token, (successInfo) => {
            if (cleaned) return;
            cleaned = true;
            resolve({ ok: true, info: successInfo });
          }, (err) => {
            if (cleaned) return;
            cleaned = true;
            resolve({ ok: false, error: err });
          });

          // timeout fallback (10s)
          setTimeout(() => {
            if (cleaned) return;
            cleaned = true;
            // remove script if it exists
            try { if (s && s.parentNode) s.parentNode.removeChild(s); } catch (e) {}
            resolve({ ok: false, error: new Error('timeout loading script') });
          }, 10000);
        });

        if (result.ok) {
          // success
          setStatus('sdk-loaded');
          setAttempts(prev => [...prev, { when: Date.now(), ok: true, src: result.info.src, usedParam: result.info.paramName }]);
          didLoad = true;
          // instantiate mappls using lowercase global
          try {
            // prefer new mappls.Map(container, options)
            if (window.mappls && typeof window.mappls.Map === 'function') {
              // mappls.Map expects either (containerElement, options) or (elementId, options)
              const opts = {
                center: [77.5946, 12.9716], // lon, lat
                zoom: 12
              };
              mapRef.current = new window.mappls.Map(containerRef.current, opts);
            } else if (window.mappls && typeof window.mappls.initialize === 'function') {
              // some older impls
              window.mappls.initialize(containerRef.current);
            } else {
              throw new Error('mappls API missing Map constructor');
            }
            // mark success
            setAttempts(prev => [...prev, { when: Date.now(), note: 'Map instance created', ok: true }]);
          } catch (err) {
            setAttempts(prev => [...prev, { when: Date.now(), note: 'Map init failed ' + err.message }]);
            setStatus('map-init-failed');
          }
          break;
        } else {
          setAttempts(prev => [...prev, { when: Date.now(), ok: false, param: a.param, error: String(result.error) }]);
        }
      } // end loop

      if (!didLoad) {
        setStatus('failed');
      }
    }

    initFlow();

    // cleanup on unmount
    return () => {
      try {
        const scripts = document.querySelectorAll('script[data-mappls-test]');
        scripts.forEach(s => s.remove());
      } catch (e) {}
    };
  }, [CLIENT_KEY, CLIENT_ACCESS_TOKEN]);

  return (
    <div style={{ fontFamily: 'Inter, system-ui, Arial', height: '100vh', margin: 0 }}>
      <div style={{ position: 'absolute', zIndex: 60, left: 12, top: 12, width: 360, background: 'white', padding: 12, borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.08)' }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Mappls SDK test</div>
        <div style={{ fontSize: 13, color: '#444', marginBottom: 8 }}>
          Status: <strong>{status}</strong>
        </div>
        <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>
          Env keys detected:
          <div>NEXT_PUBLIC_MAPPLS_MAP_KEY: { !!process.env.NEXT_PUBLIC_MAPPLS_MAP_KEY ? 'present' : 'missing' }</div>
          <div>NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN: { !!process.env.NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN ? 'present' : 'missing' }</div>
        </div>
        <div style={{ maxHeight: 220, overflow: 'auto', fontSize: 12 }}>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{attempts.map((a, i) => `${i+1}. ${new Date(a.when).toLocaleTimeString()} - ${a.note ? a.note : JSON.stringify(a)}\n`).join('\n')}</pre>
        </div>
        <div style={{ marginTop: 8, fontSize: 12, color: '#777' }}>
          If you still get 401:
          <ol style={{ paddingLeft: 16 }}>
            <li>Confirm you used the **REST / Map SDK (Web)** key from Mappls dashboard.</li>
            <li>Ensure the domain (eg. qgrid.init8.in) is whitelisted exactly (no trailing slash, no protocol mismatch).</li>
            <li>Try the same key on a Vercel preview domain / ngrok URL and verify network call headers (Referer).</li>
          </ol>
        </div>
      </div>

      <div ref={containerRef} id="mappls-test-container" style={{ width: '100%', height: '100vh', background: '#f3f4f6' }} />
    </div>
  );
}
