// Les images des idées et des tâches, côté appareil : les réduire, les garder, les envoyer, les relire. Les règles (combien, quel poids) sont dans regles.js,
// les écrans dans voir.js. Une image change de mains ainsi : choisie (« brouillon »), rattachée à une idée ou à une tâche par un geste i.poser (« attente »),
// envoyée une fois ce geste reçu par le serveur, puis simple copie (« »), relue sans réseau. Elles ont leur propre base sur l'appareil :
// celle des idées garde la forme de la première version.
import { POIDS_IMAGE, POIDS_PETITE, nettoyer } from "./regles.js";
import { agir, demandeBD, ecrit, monde, numero, planifier, prise, reseau, surChangement } from "./base.js";

const COTE = 1600, VISEE = 300000, PETIT_COTE = 176, COPIES = 300, MAGASINS = ["suivi", "petites", "grandes"];
// suivi : ce qu'on sait de chaque image gardée ici { id, idee, etat, l, h, vu }, sans son contenu
const suivi = new Map(), memoire = { suivi: new Map(), petites: new Map(), grandes: new Map() }, urls = new Map(), enRoute = new Map(), rates = new Map();
let bd = null, envoi = null, prete = null; const surArrivee = [], surRefusee = [];

// --- Le rangement de l'appareil, ou la mémoire s'il le refuse (navigation privée) ---
async function ouvrirBD() {
  const r = indexedDB.open("idees-images", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("suivi", { keyPath: "id" }); for (const n of ["petites", "grandes"]) r.result.createObjectStore(n); };
  return demandeBD(r);
}
function ecrireTout(faire) {   // tout ou rien : une image et son suivi ne se séparent pas
  if (!bd) { faire((n) => ({ put: (v, k) => memoire[n].set(k ?? v.id, v), delete: (k) => memoire[n].delete(k) })); return Promise.resolve(); }
  return new Promise((ok, ko) => { const t = bd.transaction(MAGASINS, "readwrite"); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error); faire((n) => t.objectStore(n)); });
}
const lireIci = (n, id) => (bd ? demandeBD(bd.transaction(n).objectStore(n).get(id)) : Promise.resolve(memoire[n].get(id)));
// Un autre onglet de l'app garde le même rangement : chacun dit aux autres ce qu'il change.
const canal = typeof BroadcastChannel === "function" ? new BroadcastChannel("idees-images") : null;
const ecrireSuivi = (x) => { canal?.postMessage({ id: x.id, x }); return ecrireTout((m) => m("suivi").put(x)).catch(() => {}); };
const noter = (x) => { suivi.set(x.id, x); return ecrireSuivi(x); };
if (canal) canal.onmessage = ({ data: { id, x } }) => { if (x) suivi.set(id, x); else suivi.delete(id); for (const f of surArrivee) f(); };
function oublierImages(ids) {
  for (const id of ids) { suivi.delete(id); canal?.postMessage({ id, x: null }); for (const t of ["p", "g"]) { const u = urls.get(id + t); if (u) URL.revokeObjectURL(u); urls.delete(id + t); } }
  return ids.length ? ecrireTout((m) => { for (const id of ids) for (const n of MAGASINS) m(n).delete(id); }).catch(() => {}) : Promise.resolve();
}
export function ouvrirImages() {
  return (prete ??= (async () => {
    try { bd = await ouvrirBD(); for (const x of await demandeBD(bd.transaction("suivi").objectStore("suivi").getAll())) suivi.set(x.id, x.etat === "refus" ? { ...x, etat: "attente" } : x); } catch { bd = null; }   // refusée par le serveur : une nouvelle chance à chaque ouverture
    ouverte = true; ranger();
  })());
}
// À chaque changement : une image déjà rattachée à une idée n'est plus un brouillon (app fermée entre les deux) ; une image effacée pour de bon
// quitte l'appareil ; au-delà de 300 copies, les plus anciennes s'en vont (elles se reliront).
let ouverte = false;
const geste = (id) => monde.gestes.find((g) => g.sur === id && g.type === "i.poser"), reservee = (id) => monde.audios.some((a) => a.images?.some((x) => x.id === id));
function ranger() {
  if (!ouverte || !monde.pret) return;
  for (const x of suivi.values()) if (x.etat === "brouillon" && monde.images.has(x.id)) { const y = { ...x, etat: "attente", idee: monde.images.get(x.id).idee }, g = geste(x.id); if (g && g.rang === undefined) suivi.set(x.id, y); else noter(y); }   // pas encore à l'abri : `poser` l'écrira
  if (!monde.lu) return;   // rien ne s'efface ici avant d'avoir relu la liste du serveur
  const copies = [...suivi.values()].filter((x) => !x.etat).sort((a, b) => b.vu - a.vu), trop = copies.filter((x, k) => k >= COPIES || !monde.images.has(x.id)), perdues = [...suivi.values()].filter((x) => (x.etat === "attente" || x.etat === "refus") && !monde.images.has(x.id) && !geste(x.id) && !reservee(x.id));
  if (trop.length || perdues.length) oublierImages([...trop, ...perdues].map((x) => x.id));
}

// --- Choisir : réduire, tourner dans le bon sens, retirer ce que l'appareil photo a caché ---
const enJpeg = (toile, q) => new Promise((ok) => toile.toBlob(async (b) => ok(b && nettoyer(new Uint8Array(await b.arrayBuffer()))), "image/jpeg", q));
function peindre(img, l, h, cadre = null) {
  const toile = document.createElement("canvas"); toile.width = l; toile.height = h; const c = toile.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, l, h); c.imageSmoothingQuality = "high";   // un fond blanc sous une image transparente
  if (cadre) c.drawImage(img, ...cadre, 0, 0, l, h); else c.drawImage(img, 0, 0, l, h); return toile;
}
// Rend { l, h, petite, grande } (octets). Le navigateur applique lui-même le sens de la photo ; l'iPhone lit aussi le HEIC.
export async function reduire(fichier) {
  const url = URL.createObjectURL(fichier), img = new Image();
  try {
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error("illisible")); img.src = url; }); await img.decode?.().catch(() => {});
    const L = img.naturalWidth || 1000, H = img.naturalHeight || 1000; let k = Math.min(1, COTE / Math.max(L, H)), grande = null, l, h, toile;
    for (let tour = 0; tour < 6 && !(grande && grande.length <= POIDS_IMAGE); tour++, k *= 0.8) {   // trop lourde même en qualité basse : un peu plus petite
      l = Math.max(1, Math.round(L * k)); h = Math.max(1, Math.round(H * k)); toile = peindre(img, l, h);
      for (const q of [0.84, 0.74, 0.62]) { grande = await enJpeg(toile, q); if (!grande || grande.length <= VISEE) break; }
      if (!grande) throw new Error("illisible");
    }
    const c = Math.min(l, h), cote = Math.min(PETIT_COTE, c), petit = peindre(toile, cote, cote, [(l - c) / 2, (h - c) / 2, c, c]); let petite = null;   // la vignette : un carré, pris au milieu
    for (const q of [0.78, 0.6, 0.4, 0.2]) { petite = await enJpeg(petit, q); if (petite && petite.length <= POIDS_PETITE) break; }
    if (!petite || petite.length > POIDS_PETITE || grande.length > POIDS_IMAGE) throw new Error("trop lourde");
    return { l, h, petite, grande };
  } finally { URL.revokeObjectURL(url); }
}
// Garde une image choisie et rend son suivi. Sans `idee`, elle attend dans l'ajout (« brouillon »).
export async function garderImage(fichier) {
  await ouvrirImages(); if (!bd) monde.stockage = false;   // l'image ne vit qu'en mémoire : l'app le dit
  const { l, h, petite, grande } = await reduire(fichier), x = { id: numero(), idee: null, etat: "brouillon", l, h, vu: Date.now() };
  suivi.set(x.id, x); canal?.postMessage({ id: x.id, x }); memoire.petites.set(x.id, petite); memoire.grandes.set(x.id, grande);
  try { await ecrireTout((m) => { m("suivi").put(x); m("petites").put(petite, x.id); m("grandes").put(grande, x.id); }); if (bd) { memoire.petites.delete(x.id); memoire.grandes.delete(x.id); } } catch { monde.stockage = false; }
  return x;
}
export const brouillons = () => [...suivi.values()].filter((x) => x.etat === "brouillon").sort((a, b) => a.vu - b.vu);
// Rattacher à une idée ou à une tâche (`idee` : son numéro) : le geste part comme les autres, l'image suit. `reserver` : elle en attend une encore dictée.
export function poser(x, idee, ordre) { const g = agir("i.poser", x.id, { idee, l: x.l, h: x.h, ordre: ordre ?? Date.now() }), y = { ...x, idee, etat: "attente" }; suivi.set(x.id, y);
  ecrit(g).then(() => { if (!(g.rang >= 1e9) && suivi.get(x.id) === y) ecrireSuivi(y); else if (suivi.get(x.id) === y) canal?.postMessage({ id: x.id, x: y }); }); return g;   // le geste d'abord : sans lui, l'image resterait seule. Pas écrit (téléphone plein) : elle reste un brouillon sur le disque
}
export const reserver = (x, idee) => noter({ ...x, idee, etat: "attente" });
export const rendre = (ids) => { for (const id of ids) { const x = suivi.get(id); if (x) noter({ ...x, idee: null, etat: "brouillon" }); } };
// Un autre onglet a pu la garder entre-temps : son contenu ne s'efface que si elle est encore un brouillon.
export async function jeter(id) { const x = bd ? await lireIci("suivi", id).catch(() => null) : suivi.get(id); if (x && x.etat !== "brouillon") { suivi.set(id, x); return; } return oublierImages([id]); }

// --- Envoyer : une par une, chacune après son geste, et une seule fois ---
const enB64 = (octets) => new Promise((ok, ko) => { const l = new FileReader(); l.onload = () => ok(l.result.slice(l.result.indexOf(",") + 1)); l.onerror = ko; l.readAsDataURL(new Blob([octets])); });
const octetsDe = async (n, id) => memoire[n].get(id) || lireIci(n, id);
const aEnvoyer = (sauf = new Set()) => [...suivi.values()].filter((x) => x.etat === "attente" && !sauf.has(x.id) && monde.images.has(x.id) && !geste(x.id));
function envoyer() {
  if (envoi) return envoi;
  return (envoi = (async () => {
    await ouvrirImages(); ranger(); let bouge = false; const rates = new Set();   // le serveur en a raté une : les autres partent quand même
    for (let l; monde.session && (l = aEnvoyer(rates)).length; bouge = true) {
      const x = l[0], petite = await octetsDe("petites", x.id), grande = await octetsDe("grandes", x.id); if (!petite || !grande) { const im = monde.images.get(x.id); await oublierImages([x.id]); if (im.poids === null) agir("i.oter", x.id, { idee: im.idee }); continue; }   // le téléphone a perdu son contenu : pas de cadre vide
      let r; try { r = await fetch("/api/image/" + x.id, { method: "POST", headers: { "Content-Type": "text/plain" }, body: (await enB64(petite)) + "\n" + (await enB64(grande)) }); } catch { reseau(true); break; }
      if (r.status === 401) { monde.session = false; break; }
      if (r.ok || r.status === 413 || r.status === 415) { reseau(false); await noter({ ...x, etat: r.ok ? "" : "refus" }); const im = monde.images.get(x.id); if (r.ok && im) im.poids ??= 1; if (!r.ok) { const { plein } = await r.json().catch(() => ({})); for (const f of surRefusee) f(plein); } continue; }
      if (r.status === 404 && (await r.json().catch(() => ({}))).inconnue) { await oublierImages([x.id]); continue; }   // son idée ou sa tâche a été effacée pour de bon entre-temps
      rates.add(x.id);
    }
    if (rates.size) reseau(true); if (bouge) for (const f of surArrivee) f();
  })().catch(() => {}).finally(() => { envoi = null; if (aEnvoyer().length) planifier(); }));
}
export const surEnvoi = (f) => surArrivee.push(f), surRefus = (f) => surRefusee.push(f);
const gardees = async () => [...(bd ? await demandeBD(bd.transaction("suivi").objectStore("suivi").getAll()) : suivi.values())];   // lu sur l'appareil : un autre onglet a pu en garder
Object.assign(prise, { envoyer, attente: () => [...suivi.values()].filter((x) => x.etat === "attente" && monde.images.has(x.id)).map((x) => x.idee), restent: async () => (await gardees()).filter((x) => x.etat === "brouillon" || (x.etat && (monde.images.has(x.id) || geste(x.id)))).length, oublier: async () => oublierImages((await gardees()).filter((x) => !x.etat).map((x) => x.id)) });
surChangement(ranger);

// --- Montrer : l'adresse d'une image sur cet appareil ; sinon elle est lue (ici, ou au serveur) et `habiller` la met en place ---
const depuisB64 = (s) => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
async function trouver(id, petite) {
  await ouvrirImages(); const n = petite ? "petites" : "grandes", ici = await octetsDe(n, id).catch(() => null); if (ici) return ici;
  const im = monde.images.get(id); if (!im || im.poids === null || !monde.session) return null;   // pas encore arrivée au serveur
  const r = await fetch(`/api/image/${id}${petite ? "?petite" : ""}`); if (!r.ok) return null;
  const t = await r.text(); if (!monde.session) return null; const o = depuisB64(t), x = suivi.get(id) || { id, idee: im.idee, etat: "", l: im.l, h: im.h }; x.vu = Date.now(); suivi.set(id, x);
  ecrireTout((m) => { m("suivi").put(x); m(n).put(o, id); }).catch(() => {}); return o;
}
export function adresse(id, petite = false) {
  const cle = id + (petite ? "p" : "g"), u = urls.get(cle); if (u) return u;
  if (enRoute.has(cle) || Date.now() - (rates.get(cle) || 0) < 4000) return "";
  enRoute.set(cle, trouver(id, petite).catch(() => null).then((o) => {
    enRoute.delete(cle); if (!o) { rates.set(cle, Date.now()); return; }
    urls.set(cle, URL.createObjectURL(new Blob([o], { type: "image/jpeg" })));
    const grandes = [...urls.keys()].filter((k) => k.endsWith("g")); if (!petite && grandes.length > 24) { const vieille = grandes.find((k) => !document.querySelector(`img[data-im="${k.slice(0, -1)}"]:not([data-petite])`)); if (vieille) { URL.revokeObjectURL(urls.get(vieille)); urls.delete(vieille); } }
    habiller();
  }));
  return "";
}
export function habiller(zone = document) {
  for (const i of zone.querySelectorAll("img[data-im]:not([src])")) { const u = adresse(i.dataset.im, "petite" in i.dataset); if (u) i.src = u; }
}
// Une image dans une page écrite par l'app : son adresse si on l'a, sinon elle se remplira toute seule. Le carré vide montre un dessin.
export const balise = (id, petite = true) => { const u = urls.get(id + (petite ? "p" : "g")); return `<img data-im="${id}"${petite ? " data-petite" : ""}${u ? ` src="${u}"` : ""} alt="" draggable="false">`; };
// Pour la sauvegarde complète : chaque image en base64, depuis l'appareil ou le serveur.
export async function enTexte(id) { const o = await trouver(id, false); return o ? enB64(o) : null; }
