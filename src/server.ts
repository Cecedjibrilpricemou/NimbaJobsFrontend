import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express, { Request, Response } from 'express';
import { join } from 'node:path';

/**
 * Point 2 — serveur du front (remplace Nginx).
 *  - fichiers statiques (js, css, images) avec cache long ;
 *  - pages publiques rendues côté serveur (voir app.routes.server.ts) ;
 *  - /sitemap.xml (généré par l'API) et /robots.txt.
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

// Mêmes en-têtes de sécurité que l'ancienne configuration Nginx
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!INDEXABLE) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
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

// Fichiers avec empreinte (main-XXXX.js…) : cache d'un an ; autres fichiers : 1 h
app.use(
  express.static(dossierNavigateur, {
    index: false,
    redirect: false,
    maxAge: '1h',
    setHeaders: (res, chemin) => {
      if (/-[A-Z0-9]{8}\.(js|css)$/.test(chemin)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

// Toutes les autres adresses : l'application Angular (rendu serveur ou navigateur selon la page)
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((reponse) => (reponse ? writeResponseToNodeResponse(reponse, res) : next()))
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
