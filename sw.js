const APP_VERSION = 'ea23be7d8749';
const APP_FILES = ["index.html","app.js","reader.css","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png","fonts/literata-latin-400-normal.woff2","fonts/literata-latin-400-italic.woff2","fonts/literata-latin-600-normal.woff2","fonts/literata-latin-ext-400-normal.woff2","fonts/literata-latin-ext-400-italic.woff2","fonts/literata-latin-ext-600-normal.woff2"];
const worker = self;
const KEPT = 'annota-reader-app-';
const here = KEPT + APP_VERSION;
const address = (file) => new URL(file, worker.registration.scope).href;
async function keepFiles() {
    const cache = await caches.open(here);
    await Promise.all(APP_FILES.map(async (file) => {
        const answer = await fetch(address(file), { cache: 'reload' });
        if (!answer.ok)
            throw new Error(`${file} did not arrive`);
        await cache.put(address(file), answer);
    }));
}
async function answer(request) {
    const url = new URL(request.url);
    const wanted = request.mode === 'navigate' ? address('index.html') : url.origin + url.pathname;
    const kept = await (await caches.open(here)).match(wanted);
    if (kept)
        return kept;
    return APP_FILES.some((file) => address(file) === wanted) ? fetch(wanted) : new Response('', { status: 404 });
}
worker.addEventListener('install', (event) => event.waitUntil(keepFiles()));
worker.addEventListener('activate', (event) => event.waitUntil((async () => {
    for (const name of await caches.keys())
        if (name.startsWith(KEPT) && name !== here)
            await caches.delete(name);
    await worker.clients.claim();
})()));
worker.addEventListener('fetch', (event) => event.respondWith(answer(event.request)));
worker.addEventListener('message', (event) => {
    if (event.data === 'use the new version')
        void worker.skipWaiting();
});
