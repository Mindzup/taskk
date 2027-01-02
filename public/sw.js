// Hors connexion : l'app s'ouvre depuis la copie gardée par le téléphone.
// Une version est gardée en entier ou pas du tout : à l'installation, tous les fichiers sont téléchargés ensemble ; s'il en manque un
// (réseau coupé, connexion expirée), l'ancienne version reste en place et l'installation sera retentée. Jamais de mélange de versions.
// VERSION change dès qu'un fichier de l'app change (écrite par `npm run version`, vérifiée par les tests) : c'est elle qui fait
// télécharger la nouvelle version. Les idées et les tâches, elles, sont dans la base du téléphone (base.js) ; l'API n'est jamais gardée ici.
const VERSION = "0a262bc018f7";
const CACHE = "idees-" + VERSION;
const COQUE = ["/", "/app/style.css", "/app/ordi.css", "/app/main.js", "/app/accord.js", "/app/ordi.js", "/app/ui.js", "/app/tirer.js", "/app/etiquettes.js", "/app/discover.js", "/app/rouleau.js", "/app/vues-taches.js", "/app/planifier.js", "/app/heure.js", "/app/calendrier.js", "/app/base.js", "/app/images.js", "/app/voir.js", "/app/rappels.js", "/app/voix.js", "/app/regles.js", "/app/fuseau.js", "/app/ical.js", "/app/agendas.js", "/app/importer.js", "/app/todoist.js", "/app/ia.js", "/app/ia-windows.js", "/app/changements.js", "/app/sortir.js", "/app/version.js", "/app/veille.js", "/app/villes.js", "/app/ou.js", "/app/taches.js", "/app/couleur.js", "/app/moments.js", "/app/rappeler.js", "/app/repetitions.js", "/app/repeter.js", "/app/icones.js", "/app/apparence.js", "/app/geist.woff2", "/app/geist-ext.woff2", "/icone-rond-coche-180-c6260496.png", "/icone-blanc-liste-180-4bcd61ef.png", "/icone-blanc-rond-180-d0c4a444.png", "/icone-noir-rond-180-6d5eec30.png", "/icone-noir-liste-180-abc8f48e.png"];

// Une réponse n'est gardée que si c'est bien le fichier demandé : pas une redirection vers la page du code, pas une erreur.
const bonne = (r) => r && r.status === 200 && !r.redirected && r.type === "basic";

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const reponses = await Promise.all(COQUE.map((c) => fetch(c, { cache: "no-cache", credentials: "same-origin" })));
    if (!reponses.every(bonne)) throw new Error("version incomplète");
    const cache = await caches.open(CACHE);
    await Promise.all(COQUE.map((c, k) => cache.put(c, reponses[k])));
    if (self.registration.active) await new Promise((ok) => setTimeout(ok, 1500));   // la page qui s'ouvre finit de lire l'ancienne version ; sinon elle recevrait la moitié de la nouvelle (et voir app/accord.js)
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.search) return;
  if (!COQUE.includes(url.pathname)) return;   // API, page du code, export : toujours le réseau, jamais de copie
  e.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then((copie) => copie || fetch(req)));
});

// Une notification arrive. Un iPhone récent (iOS 18.4 et après) l'affiche lui-même, sans passer par ici ; les autres la montrent ainsi.
self.addEventListener("push", (e) => {
  if (e.notification) return;   // déjà prise en charge par le système
  let n = {}; try { n = e.data.json().notification || {}; } catch {}
  e.waitUntil(self.registration.showNotification(n.title || "Rappel", { body: n.body || "", tag: n.tag, lang: "fr", icon: COQUE.find((c) => c.startsWith("/icone-")), data: { adresse: n.navigate || location.origin + "/" } }));   // toujours montrée : Apple retire l'accord sinon
});
// Touchée : l'app déjà ouverte revient devant, sinon elle s'ouvre.
self.addEventListener("notificationclick", (e) => {
  const adresse = e.notification.data?.adresse || location.origin + "/"; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (l) => { if (!l.length) return self.clients.openWindow(adresse); const f = await l[0].focus().catch(() => l[0]); f.postMessage({ adresse }); }));
});
