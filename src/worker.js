// Taskk : une app personnelle, sur votre propre compte Cloudflare. Sans connexion, tout est refusé sauf la page du code, le premier écran (qui ne fait rien sans son lien), la page d'installation, les icônes, les manifestes et robots.txt.
// Les fichiers de l'app sont dans public/ ; ils passent tous par ici (run_worker_first), donc derrière le code.
import CONNEXION from "./connexion.html";
import INSTALLER from "./installer.html";
import BIENVENUE from "./bienvenue.html";
import { aRenouveler, cookie, essayer, menage, pret, session, SORTIE } from "./acces.js";
import { cleValide, etatDuLien, fuseauDuDebut, ouvrir, poserCode } from "./code.js";
import { bouger, etat, lireRepere, recevoir, reglerProjet } from "./gestes.js";
import { MAX_OCTETS, transcrire } from "./voix.js";
import { MAX_ENVOI, garderImage, lireImage } from "./images.js";
import { passerAgenda, reglerAgendas } from "./agendas.js";
import { enJson, enTexte, nomFichier } from "./export.js";
import { COULEURS, FOND_CLAIR, FOND_SOMBRE, ID_REGLAGES, modeValide, teintes } from "../public/app/couleur.js";
import { avecFuseau } from "../public/app/fuseau.js";
import { VILLES, nomFuseau } from "../public/app/villes.js";
import { ICONES, iconeValide } from "../public/app/icones.js";
import { mcp } from "./mcp.js";
import { changements, lireIa, reglerIa } from "./ia.js";
import { versions } from "./version.js";
import { arreter, chaqueMinute, cleRappels, essai, ouvert, presenter } from "./rappels.js";

const SUR = { "X-Robots-Tag": "noindex, nofollow, noarchive", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", "Strict-Transport-Security": "max-age=31536000", "Permissions-Policy": "camera=(), microphone=(self), geolocation=()" };
const csp = (source) => `default-src 'none'; script-src ${source}; style-src ${source}; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
// Les cinq icônes et leurs manifestes, sous leurs adresses à empreinte (écrites par `npm run version`) : l'iPhone les lit sans être connecté.
// Une adresse d'une version d'avant (autre empreinte) rend l'image d'aujourd'hui.
const ICONE = /^\/icone-([a-z-]+)-(180|512)-[0-9a-f]{8}\.png$/, MANIFESTE = /^\/manifeste-([a-z-]+)-[0-9a-f]{8}\.webmanifest$/;
// Les adresses sans nom d'icône : celles des versions 1 à 5.4, et celles qu'un téléphone essaie de lui-même. Elles rendent l'icône choisie.
const IMAGE = /^\/api\/image\/([0-9a-f-]{36})$/;   // une image d'une idée ou d'une tâche
const AGENDA = /^\/api\/agenda\/([0-9a-f-]{36})$/;   // le fichier d'un agenda Google, de passage
const ICONE_CHOISIE = /^\/(?:icone-(180|512)(?:-[0-9a-f]{8})?\.png|apple-touch-icon(?:-precomposed)?\.png|favicon\.ico)$/;
const MESSAGES = { non: "Code refusé.", trop: "Trop d’essais. Réessaie dans 15 minutes." }, OUBLI = `<p class="oubli">Code oublié ? Dis à ton IA : « J’ai oublié mon code Taskk ».</p>`, GARDE = 60e3;

function repondre(corps, { statut = 200, type = "text/plain; charset=utf-8", nonce, ...entetes } = {}) {
  return new Response(corps, { status: statut, headers: { "Content-Type": type, "Cache-Control": "private, no-store", ...SUR, "Content-Security-Policy": csp(nonce ? `'nonce-${nonce}'` : "'none'"), ...entetes } });
}
const json = (d, statut = 200, entetes = {}) => repondre(JSON.stringify(d), { statut, type: "application/json; charset=utf-8", ...entetes });
const vers = (lieu, entetes = {}) => repondre(null, { statut: 303, Location: lieu, ...entetes });

// Un fichier de public/, avec nos en-têtes. Le navigateur revérifie à chaque fois (no-cache) ; hors connexion, c'est sw.js qui sert.
async function fichier(req, env, chemin, cache = "private, no-cache") {
  const r = await env.FICHIERS.fetch(new Request(new URL(chemin, req.url), { method: "GET", headers: req.headers }));
  if (r.status !== 200 && r.status !== 304) return repondre("Introuvable", { statut: 404 });
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries({ ...SUR, "Content-Security-Policy": csp("'self'"), "Cache-Control": cache })) h.set(k, v);
  return new Response(req.method === "HEAD" ? null : r.body, { status: r.status, headers: h });
}
// L'icône et le mode choisis dans les Réglages : les deux seules choses du compte qu'on montre sans connexion, pour que l'app ajoutée depuis
// Safari ait la bonne icône et que la page du code soit dans le bon mode. Base muette : l'icône d'office, le mode de l'iPhone.
async function apparence(env) {
  const l = await env.BASE.prepare("SELECT icone, mode FROM reglages WHERE id = ?1").bind(ID_REGLAGES).first().catch(() => null);
  return { sue: !!l, icone: ICONES.find((i) => i.id === l?.icone) || ICONES[0], mode: modeValide(l?.mode) ? l.mode : "auto" };
}
// Une page publique (le code, l'installation), aux couleurs et à l'icône choisies.
async function page(env, modele, message = "", plus = {}) {
  const nonce = crypto.randomUUID().replace(/-/g, ""), { sue, icone, mode } = await apparence(env), theme = (c, quand = "") => `<meta name="theme-color" content="${c}"${quand && ` media="(prefers-color-scheme: ${quand})"`}>`;
  const mots = { nonce, message, icone: icone.i180, manifeste: icone.manifeste, clair: { auto: "(prefers-color-scheme:light)", clair: "all", sombre: "not all" }[mode],
    teintes: `<meta name="color-scheme" content="${{ auto: "light dark", clair: "light", sombre: "dark" }[mode]}">` + { auto: theme(FOND_CLAIR, "light") + theme(FOND_SOMBRE, "dark"), clair: theme(FOND_CLAIR), sombre: theme(FOND_SOMBRE) }[mode],
    ...plus, garder: sue ? `<script nonce="${nonce}">try{localStorage.setItem("mode","${mode}");localStorage.setItem("icone","${icone.id}")}catch{}</script>` : "" };   // l'app s'ouvrira dans ce mode dès la première fois (apparence.js)
  return repondre(modele.replace(/\{\{(\w+)\}\}/g, (_, m) => mots[m] ?? ""), { type: "text/html; charset=utf-8", nonce });
}
const corpsJson = async (req, max) => { if (Number(req.headers.get("Content-Length") || 0) > max) return null; const t = await req.text(); if (t.length > max) return null; try { return JSON.parse(t); } catch { return null; } };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), ici = url.pathname, lire = req.method === "GET" || req.method === "HEAD", poster = req.method === "POST";
    if (ici === "/mcp") {   // les IA connectées : leur clé, jamais la connexion de l'app
      const [statut, corps, entetes] = await (async () => { const e = cleValide(env) ? await ouvrir(env, GARDE) : env; return pret(e) ? mcp(req, e, url.origin) : [503, { erreur: "Pas encore prêt." }]; })().catch((e) => { console.error("mcp :", String(e?.message || e).slice(0, 200)); return [503, { erreur: "L’app n’a pas répondu. Réessaie dans un instant." }]; });
      return corps ? json(corps, statut, entetes) : repondre(null, { statut, ...entetes });
    }
    if (!lire && !poster) return repondre("Méthode refusée", { statut: 405 });
    if (poster && req.headers.get("Origin") !== url.origin) return repondre("Refusé", { statut: 403 });
    if (lire) {
      if (ici === "/robots.txt") return repondre("User-agent: *\nDisallow: /\n");
      if (ici === "/geist.woff2") return fichier(req, env, "/app/geist.woff2", "private, max-age=86400");   // la police de l'app, pour la page du code : rien de privé
      const icone = ici.match(ICONE); if (icone && iconeValide(icone[1])) return fichier(req, env, `/icones/${icone[1]}-${icone[2]}.png`, "private, max-age=2592000");
      const manifeste = ici.match(MANIFESTE); if (manifeste && iconeValide(manifeste[1])) return fichier(req, env, `/manifestes/${manifeste[1]}.webmanifest`);
      const choisie = ici.match(ICONE_CHOISIE); if (choisie) return fichier(req, env, `/icones/${(await apparence(env)).icone.id}-${choisie[1] || 180}.png`);
      if (ici === "/manifest.webmanifest") return fichier(req, env, `/manifestes/${(await apparence(env)).icone.id}.webmanifest`);
      if (ici === "/installer") return page(env, INSTALLER);
      if (ici.startsWith("/.well-known/")) return repondre("Introuvable", { statut: 404 });   // une IA y cherche une autre façon de se connecter : il n'y en a pas
    }
    if (!cleValide(env)) return repondre("L’installation n’est pas terminée.", { statut: 503 });
    if (ici === "/bienvenue") {   // le premier écran et le code oublié : rien ne se fait sans le lien donné par l'installation (code.js)
      if (lire) return page(env, BIENVENUE, "", { villes: JSON.stringify(VILLES.map((v) => [v.fuseau, v.ville, v.pays])), couleurs: COULEURS.map((c) => { const t = teintes(c.id); return `.c-${c.id}{--sombre:${t.sombre};--clair:${t.clair}}`; }).join("\n"),
        pastilles: COULEURS.map((c, k) => `<button type="button" class="pastille c-${c.id}" role="radio" data-couleur="${c.id}" aria-checked="${!k}" aria-label="${c.nom}"${k ? ' tabindex="-1"' : ""}><i></i></button>`).join("") });
      const c = await corpsJson(req, 5000); if (!c) return json({ erreur: "Envoi illisible." }, 400);
      try {
        if (c.voir) { const lien = await etatDuLien(env, c.jeton), z = lien === "neuf" && fuseauDuDebut(c.fuseau, req.cf?.timezone); return json({ etat: lien, pret: pret(await ouvrir(env)), ...(z && { fuseau: { id: z, nom: nomFuseau(z) } }) }); }
        const r = await poserCode(env, c); return r.ok ? json(r, 200, { "Set-Cookie": await cookie(await ouvrir(env)) }) : json(r, r.lien ? 410 : 400);
      } catch (e) { console.error("premier écran :", String((e && e.message) || e).slice(0, 300)); return json({ erreur: "La base n’a pas répondu. Réessaie dans un instant." }, 503); }
    }
    try { env = await ouvrir(env, lire && !ici.startsWith("/api/") && ici !== "/connexion" ? GARDE : 0); } catch { return lire && ici === "/connexion" ? page(env, CONNEXION) : repondre("La base n’a pas répondu. Réessaie dans un instant.", { statut: 503 }); }
    if (!pret(env)) return lire && !ici.startsWith("/api/") ? vers("/bienvenue") : json({ erreur: "Aucun code n’est encore choisi." }, 503);
    const reste = await session(req, env);
    if (ici === "/connexion") {
      if (lire) { const m = url.search.slice(1), avis = Object.hasOwn(MESSAGES, m) ? MESSAGES[m] : ""; return reste ? vers("/") : page(env, CONNEXION, avis && `<p class="non" role="alert">${avis}</p>${avis === MESSAGES.non ? OUBLI : ""}`); }
      if (Number(req.headers.get("Content-Length") || 0) > 5000) return repondre("Refusé", { statut: 413 });   // un code est court
      const f = await req.formData().catch(() => null), avis = await essayer(req, env, (f && f.get("code")) || "");
      if (avis !== "oui") return vers("/connexion?" + avis);
      await menage(env).catch(() => {});
      return vers("/", { "Set-Cookie": await cookie(env) });
    }
    if (!reste) return lire && !ici.startsWith("/api/") ? vers("/connexion") : json({ erreur: "Connecte-toi." }, 401);
    const renouveler = aRenouveler(reste) ? { "Set-Cookie": await cookie(env) } : {};

    if (poster) {
      if (ici === "/deconnexion") return vers("/connexion", { "Set-Cookie": SORTIE });
      if (ici === "/api/gestes") {
        const c = await corpsJson(req, 2e6), r = c && (await recevoir(env, c.gestes));
        return r ? json(r) : json({ erreur: "Envoi illisible." }, 400);
      }
      if (ici === "/api/transcrire") {
        if (Number(req.headers.get("Content-Length") || 0) > MAX_OCTETS) return json({ erreur: "Enregistrement trop long." }, 413);
        const octets = await req.arrayBuffer();
        if (!octets.byteLength || octets.byteLength > MAX_OCTETS) return json({ erreur: octets.byteLength ? "Enregistrement trop long." : "Enregistrement vide." }, octets.byteLength ? 413 : 400);
        try {
          const noms = (await env.BASE.prepare("SELECT nom FROM projets WHERE actif = 1 ORDER BY ordre").all()).results.map((p) => p.nom);
          return json(await transcrire(env, octets, noms, env.PRENOM));
        } catch (e) { console.error("transcription :", String((e && e.message) || e).slice(0, 300)); return json({ erreur: "La transcription n’a pas répondu." }, 502); }
      }
      const image = ici.match(IMAGE);
      if (image) {
        if (Number(req.headers.get("Content-Length") || 0) > MAX_ENVOI) return json({ erreur: "Image trop lourde." }, 413);
        const [statut, r] = await garderImage(env, image[1], await req.text()); if (statut === 200) await bouger(env); return json(r, statut);
      }
      if (ici === "/api/projet") {
        const l = await reglerProjet(env, await corpsJson(req, 20000));
        if (l) await bouger(env); return l ? json({ projets: l }) : json({ erreur: "Projet refusé." }, 400);
      }
      if (ici === "/api/agendas") { const [statut, r] = await reglerAgendas(env, await corpsJson(req, 5000)); if (statut === 200) await bouger(env); return json(r, statut); }   // Google Agenda : ajouter, renommer, retirer
      if (ici === "/api/ia") { const [statut, r] = await reglerIa(env, await corpsJson(req, 5000)); if (statut === 200) await bouger(env); return json(r, statut); }   // les accès des IA : créer, couper, annuler ce qu'une IA a changé
      if (ici.startsWith("/api/rappels")) {   // les notifications : activer, essayer, arrêter, dire qu'une notification a été touchée
        const c = await corpsJson(req, 5000), quoi = ici.slice(12), r = !c ? null : quoi === "" ? await presenter(env, c, url.origin) : quoi === "/essai" ? await essai(env, c) : quoi === "/arret" ? await arreter(env, c) : quoi === "/ouvert" ? await ouvert(env, c) : null;
        return r ? json(r) : json({ erreur: "Demande refusée." }, 400);
      }
      return repondre("Introuvable", { statut: 404 });
    }
    if (ici === "/api/neuf") return json({ r: await lireRepere(env) });   // « quelque chose a changé ? » : demandé toutes les quelques secondes par une app à l'écran
    if (ici === "/api/etat") return json(await etat(env), 200, renouveler);
    const image = ici.match(IMAGE); if (image) { const b = await lireImage(env, image[1], url.searchParams.has("petite")); return b ? repondre(b) : json({ erreur: "Image absente." }, 404); }
    const agenda = ici.match(AGENDA); if (agenda) { const [statut, r] = await passerAgenda(env, agenda[1]); return statut === 200 ? repondre(r) : json(r, statut); }
    if (ici === "/api/version") return json(await versions(env));   // la version installée, et la dernière publiée si elle est plus récente
    if (ici === "/api/rappels") return json(cleRappels(env));
    if (ici === "/api/ia") { const [statut, r] = await lireIa(env); return json(r, statut); }
    if (ici === "/api/ia/changements") return json(await changements(env, Number(url.searchParams.get("avant")) || 0));
    if (ici === "/api/export") {
      const d = await etat(env), enJ = url.searchParams.get("format") === "json", [nom, texte] = avecFuseau(d.reglages[0]?.fuseau, () => [nomFichier(d.t, enJ ? "json" : "txt"), enJ ? "" : enTexte(d, d.t, env.PRENOM)]);
      return repondre(enJ ? await enJson(env, d) : texte, { type: enJ ? "application/json; charset=utf-8" : "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${nom}"` });
    }
    if (ici.startsWith("/api/")) return repondre("Introuvable", { statut: 404 });
    const r = await fichier(req, env, ici);
    if (ici === "/" && renouveler["Set-Cookie"] && r.status === 200) r.headers.append("Set-Cookie", renouveler["Set-Cookie"]);
    return r;
  },
  // Chaque minute (triggers.crons, wrangler.jsonc) : les tâches préviennent, les notifications dues partent.
  async scheduled(passe, env, ctx) { ctx.waitUntil(ouvrir(env).then((e) => pret(e) && chaqueMinute(e, passe.scheduledTime || 0))); },
};
