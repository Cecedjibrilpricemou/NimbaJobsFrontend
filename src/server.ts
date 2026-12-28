import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express, { NextFunction, Request, Response } from 'express';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { brotliCompressSync, constants as zlib, gzipSync } from 'node:zlib';

/**
 * Point 2 — serveur du front (remplace Nginx).
 *  - fichiers statiques (js, css, images) avec cache long ;
 *  - pages publiques rendues côté serveur (voir app.routes.server.ts) ;
 *  - /sitemap.xml (généré par l'API) et /robots.txt ;
 *  - lot 10 : réponses compressées (brotli ou gzip), beaucoup moins de données sur mobile.
 * Variables : PORT, API_INTERNE (adresse interne de l'API), SITE_URL (adresse publique),
 *   INDEXATION=non en préproduction (robots exclus, aucune page indexée).
 */
const dossierNavigateur = join(import.meta.dirname, '../browser');
const API_INTERNE = (process.env['API_INTERNE'] ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');
const SITE_URL = (process.env['SITE_URL'] ?? '').replace(/\/+$/, '');
/** Point 10 : la préproduction ne doit jamais apparaître dans Google */
const INDEXABLE = (process.env['INDEXATION'] ?? 'oui').toLowerCase() !== 'non';

const app = express();
// Domaines autorisés pour le rendu serveur (protection SSRF) : celui de SITE_URL + local.
// NG_ALLOWED_HOSTS, s'il est défini, remplace cette liste.
//
// En-têtes du proxy (Traefik dans Dokploy) : Angular abandonne le rendu serveur
// et renvoie une page vide dès qu'il reçoit un en-tête « X-Forwarded-* » qu'on ne
// lui a pas autorisé. Traefik envoie ces cinq-là à chaque requête. L'hôte reste
// contrôlé par allowedHosts ci-dessus.
const angularApp = new AngularNodeAppEngine({
  allowedHosts: [...(SITE_URL ? [new URL(SITE_URL).hostname] : []), 'localhost', '127.0.0.1'],
  trustProxyHeaders: ['x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'x-forwarded-for', 'x-forwarded-server'],
});

app.disable('x-powered-by');

// Visio (LiveKit) sur le sous-domaine « visio. » du site ; CSP_CONNECT ajoute d'autres adresses si besoin
const HOTE_SITE = SITE_URL ? new URL(SITE_URL).host : '';
const CONNEXIONS = [
  "'self'",
  ...(HOTE_SITE ? [`https://visio.${HOTE_SITE}`, `wss://visio.${HOTE_SITE}`] : []),
  ...(process.env['CSP_CONNECT'] ?? '').split(/[\s,]+/).filter(Boolean),
];

/**
 * Politique de contenu : scripts, styles et appels seulement depuis le site
 * (et la visio). « unsafe-inline » reste nécessaire pour les petits scripts
 * et styles qu'Angular et l'index insèrent dans la page (thème, rejeu des
 * clics, chargement du CSS) ; aucun script d'un autre site ne peut être chargé.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src ${CONNEXIONS.join(' ')}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Pages de compte (connexion, inscription, mot de passe oublié) : rendues
 * dans le navigateur, jamais dans les résultats de recherche. L'en-tête
 * suffit aux moteurs, sans exécuter le JavaScript.
 */
const PAGES_DE_COMPTE = new Set(['/connexion', '/pro/connexion', '/back-office/connexion', '/inscriptionetudiant',
  '/pro/inscription', '/mot-de-passe-oublie', '/mot-de-passe-oublie/code', '/mot-de-passe-oublie/nouveau', '/verification']);
const estPageDeCompte = (chemin: string): boolean => PAGES_DE_COMPTE.has(chemin.replace(/\/+$/, '').toLowerCase());

// Mêmes en-têtes de sécurité que l'ancienne configuration Nginx, + CSP et HSTS
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  if (SITE_URL.startsWith('https://')) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!INDEXABLE || estPageDeCompte(req.path)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

const origine = (req: Request): string => SITE_URL || `${req.protocol}://${req.get('host')}`;

/** Robots : pages publiques indexées, espaces privés exclus */
app.get('/robots.txt', (req: Request, res: Response) => {
  if (!INDEXABLE) {
    res.type('text/plain').send('User-agent: *\nDisallow: /\n');
    return;
  }
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /dashboardetudiant',
      'Disallow: /entreprisedashboard',
      'Disallow: /admin',
      'Disallow: /back-office',
      'Disallow: /verification',
      'Disallow: /mot-de-passe-oublie',
      'Disallow: /alertes/',
      'Disallow: /offre/',
      'Disallow: /contact/',
      '',
      `Sitemap: ${origine(req)}/sitemap.xml`,
      '',
    ].join('\n')
  );
});

/** Plan du site : construit par l'API (offres ouvertes, entreprises validées) */
app.get('/sitemap.xml', async (_req: Request, res: Response) => {
  if (!INDEXABLE) {
    res.status(404).type('text/plain').send('Pas de plan du site en préproduction.');
    return;
  }
  try {
    const reponse = await fetch(`${API_INTERNE}/api/sitemap.xml`, { signal: AbortSignal.timeout(10000) });
    if (!reponse.ok) throw new Error(`API ${reponse.status}`);
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(await reponse.text());
  } catch {
    res.status(503).type('text/plain').send('Plan du site momentanément indisponible.');
  }
});

// Fichiers avec empreinte (main-XXXX.js…) : cache d'un an ; sw.js : toujours vérifié ; autres fichiers : 1 h
const EMPREINTE = /-[A-Z0-9]{8}\.(js|css)$/;
const enteteCache = (chemin: string): string =>
  EMPREINTE.test(chemin) ? 'public, max-age=31536000, immutable' : chemin.endsWith(`${sep}sw.js`) ? 'no-cache' : 'public, max-age=3600';

/* ----- Lot 10 : compression ----- */
const COMPRESSIBLES = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.webmanifest', '.txt', '.xml', '.ico']);
/** Brotli si le navigateur l'accepte, sinon gzip */
const encodage = (req: Request): 'br' | 'gzip' | null => {
  const accepte = String(req.headers['accept-encoding'] ?? '');
  return /\bbr\b/.test(accepte) ? 'br' : /\bgzip\b/.test(accepte) ? 'gzip' : null;
};
const compresser = (contenu: Buffer, enc: 'br' | 'gzip', fort: boolean): Buffer =>
  enc === 'br'
    ? brotliCompressSync(contenu, { params: { [zlib.BROTLI_PARAM_QUALITY]: fort ? 11 : 5, [zlib.BROTLI_PARAM_SIZE_HINT]: contenu.length } })
    : gzipSync(contenu, { level: fort ? 9 : 6 });
/** Fichiers statiques compressés une seule fois, gardés en mémoire (400 au plus) */
const dejaCompresses = new Map<string, Buffer>();
const memoriser = (cle: string, contenu: Buffer): void => {
  if (dejaCompresses.size >= 400) dejaCompresses.delete(dejaCompresses.keys().next().value!);
  dejaCompresses.set(cle, contenu);
};

const servirCompresse = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const enc = encodage(req);
  const extension = extname(req.path).toLowerCase();
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !enc || !COMPRESSIBLES.has(extension)) return next();
  let chemin: string;
  try {
    chemin = join(dossierNavigateur, normalize(decodeURIComponent(req.path)));
  } catch {
    return next();
  }
  if (!chemin.startsWith(dossierNavigateur + sep)) return next();
  try {
    const infos = await stat(chemin);
    if (!infos.isFile() || infos.size > 8_000_000) return next();
    const cle = `${enc}:${chemin}:${infos.mtimeMs}`;
    let corps = dejaCompresses.get(cle);
    if (!corps) {
      corps = compresser(await readFile(chemin), enc, true);
      memoriser(cle, corps);
    }
    res.type(extension);
    res.setHeader('Content-Encoding', enc);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', enteteCache(chemin));
    res.setHeader('Content-Length', corps.length);
    res.end(req.method === 'HEAD' ? undefined : corps);
  } catch {
    next();
  }
};
// Express 5 n'aime pas les fonctions qui renvoient une promesse (zone.js) : on ne renvoie rien
app.use((req, res, next) => {
  servirCompresse(req, res, next).catch(next);
});

app.use(
  express.static(dossierNavigateur, {
    index: false,
    redirect: false,
    maxAge: '1h',
    setHeaders: (res, chemin) => res.setHeader('Cache-Control', enteteCache(chemin)),
  })
);

// Toutes les autres adresses : l'application Angular (rendu serveur ou navigateur selon la page)
app.use((req, res, next) => {
  void angularApp
    .handle(req)
    .then(async (reponse) => {
      if (!reponse) return next();
      // Lot 10 : pages HTML compressées (rendu serveur)
      const enc = encodage(req);
      if (!enc || !reponse.body || reponse.headers.has('content-encoding') || !(reponse.headers.get('content-type') ?? '').includes('text/html')) {
        return writeResponseToNodeResponse(reponse, res);
      }
      const corps = compresser(Buffer.from(await reponse.arrayBuffer()), enc, false);
      reponse.headers.forEach((valeur, nom) => { if (nom !== 'content-length') res.setHeader(nom, valeur); });
      res.status(reponse.status);
      res.setHeader('Content-Encoding', enc);
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', corps.length);
      res.end(req.method === 'HEAD' ? undefined : corps);
    })
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, (erreur) => {
    if (erreur) throw erreur;
    console.log(`Front démarré sur http://localhost:${port}`);
  });
}

/** Utilisé par "ng serve" et "ng build" */
export const reqHandler = createNodeRequestHandler(app);
