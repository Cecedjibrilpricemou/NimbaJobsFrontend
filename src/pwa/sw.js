/*
 * Lot 10 — service worker léger de Nimba Jobs.
 *  - Pages : toujours le réseau d'abord (contenu à jour) ; sans connexion, page « hors ligne ».
 *  - Fichiers avec empreinte (main-XXXX.js, styles-XXXX.css) et polices : gardés sur
 *    l'appareil, jamais retéléchargés.
 *  - Images de /assets/ : affichées depuis l'appareil puis mises à jour en fond.
 *  - Jamais l'API (/api/) : les données des comptes ne sont pas gardées ici.
 * Pour tout vider chez les visiteurs : changer VERSION.
 */
const VERSION = 'nj-v1';
const STATIQUE = `${VERSION}-statique`;
const PAGES = `${VERSION}-pages`;
const HORS_LIGNE = '/hors-ligne.html';
const MAX_FICHIERS = 150;
const EMPREINTE = /-[A-Z0-9]{8}\.(js|css)$/;
const POLICE = /\.(woff2?|ttf)$/;

self.addEventListener('install', (evenement) => {
  evenement.waitUntil(
    caches.open(PAGES).then((cache) => cache.add(new Request(HORS_LIGNE, { cache: 'reload' }))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((cle) => !cle.startsWith(`${VERSION}-`)).map((cle) => caches.delete(cle))))
      .then(() => self.clients.claim())
  );
});

/** Garde au plus MAX_FICHIERS fichiers (les plus anciens partent d'abord) */
async function limiter(cache) {
  const cles = await cache.keys();
  for (let i = 0; i < cles.length - MAX_FICHIERS; i++) await cache.delete(cles[i]);
}

async function depuisAppareil(requete) {
  const cache = await caches.open(STATIQUE);
  const garde = await cache.match(requete);
  if (garde) return garde;
  const reponse = await fetch(requete);
  if (reponse.ok && reponse.type === 'basic') {
    await cache.put(requete, reponse.clone());
    limiter(cache);
  }
  return reponse;
}

async function appareilPuisMiseAJour(requete) {
  const cache = await caches.open(STATIQUE);
  const garde = await cache.match(requete);
  const reseau = fetch(requete)
    .then((reponse) => {
      if (reponse.ok && reponse.type === 'basic') cache.put(requete, reponse.clone()).then(() => limiter(cache));
      return reponse;
    })
    .catch(() => garde);
  return garde || reseau;
}

self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (requete.mode === 'navigate') {
    evenement.respondWith(fetch(requete).catch(() => caches.match(HORS_LIGNE)));
    return;
  }
  if (EMPREINTE.test(url.pathname) || POLICE.test(url.pathname)) {
    evenement.respondWith(depuisAppareil(requete));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    evenement.respondWith(appareilPuisMiseAJour(requete));
  }
});
