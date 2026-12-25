import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, posix, relative, sep } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function collectDistFiles(dir: string, rootDir = dir): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      results.push(...collectDistFiles(full, rootDir))
    } else if (
      st.isFile() &&
      entry !== 'sw.js' &&
      !entry.endsWith('.map') &&
      !entry.endsWith('.mp4') &&
      !entry.endsWith('.mp3') &&
      !entry.endsWith('.md') &&
      !entry.endsWith('.webp')
    ) {
      const relPosix = relative(rootDir, full).split(sep).join(posix.sep)
      results.push(`./${relPosix}`)
    }
  }
  return results.sort()
}

/**
 * Zero-dependency offline PWA Service Worker generator for Vite 8.
 * Scans every emitted file in dist/, computes a content SHA-256 build hash,
 * and emits dist/sw.js with full precaching for instant Airplane-Mode launches.
 * Never touches localStorage or IndexedDB user mindfulness history.
 */
function stillnessOfflineSwPlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'stillness-offline-sw',
    apply: 'build',
    configResolved(resolved) {
      outDir = join(resolved.root, resolved.build.outDir)
    },
    closeBundle() {
      const files = collectDistFiles(outDir)
      const hash = createHash('sha256')
      for (const rel of files) {
        hash.update(rel)
        hash.update(readFileSync(join(outDir, rel.slice(2))))
      }
      const version = hash.digest('hex').slice(0, 12)
      const cachePrefix =
        process.env.STILLNESS_CACHE_PREFIX || 'stillness-offline'
      const precacheUrls = Array.from(new Set(['./', ...files]))

      const swSource = `/* Stillness Offline PWA Service Worker — build ${version} */
const CACHE_PREFIX = '${cachePrefix}-';
const CACHE_NAME = CACHE_PREFIX + '${version}';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Leave blob: WAV lock-screen audio tracks and cross-origin requests untouched
  if (url.origin !== self.location.origin) return;

  // Navigation requests: fast network-first (1.5s cap) when online so updates
  // appear on the first refresh, with instant cache fallback in Airplane Mode.
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match('./index.html')) || (await cache.match('./'));
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 1500);
          const res = await fetch(req, { signal: ctrl.signal });
          clearTimeout(timer);
          if (res && res.ok) {
            cache.put('./index.html', res.clone());
            return res;
          }
        } catch {
          // Offline / Airplane Mode or slow link: serve precached shell immediately
        }
        return cached || fetch(req);
      })
    );
    return;
  }

  // Static assets (JS, CSS, manifest, icons): cache-first with runtime cache fill
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
`
      writeFileSync(join(outDir, 'sw.js'), swSource, 'utf8')
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), stillnessOfflineSwPlugin()],
})
