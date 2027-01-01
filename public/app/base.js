// Ce que le téléphone garde : la dernière copie reçue du serveur (idées, tâches, filtres, sections, réglages), la file des gestes pas encore envoyés,
// les enregistrements pas encore transcrits. Chaque geste est montré tout de suite, écrit ici dans la foulée, puis envoyé ;
// rien ne se perd sans réseau. La base du téléphone garde le nom et la forme de la première version : une app restée ouverte
// sur l'ancienne version et celle-ci lisent la même file.
import { FORME, PHOTO_IDEE, appliquer, appliquerImage, avecRepere, imagesDe, reporterAttentes, sorte, visee } from "./regles.js";
import { poserFuseau } from "./fuseau.js";
import { PHOTO_TACHE, appliquerFiltre, appliquerSection, appliquerTache, etiquetteConnue, lire as lireTache } from "./taches.js";
import { ID_REGLAGES, appliquerReglage } from "./couleur.js";

const LOT = 15, RELANCES = [2000, 5000, 15000, 30000, 60000];
export const monde = { pret: false, idees: new Map(), taches: new Map(), filtres: new Map(), sections: new Map(), reglages: new Map(), images: new Map(), projets: [], agendas: [], ia: null, gestes: [], audios: [], horsLigne: false, session: true, stockage: true, synchro: 0, lu: false, repere: null };   // lu : la liste du serveur a été lue depuis l'ouverture · repere : où en était le serveur à cette lecture (regarder)
let bd = null, envoi = null, minuterie = 0, echecs = 0, compteur = 0, envois = 0, lectures = 0, lue = 0;
const base = { idee: new Map(), tache: new Map(), filtre: new Map(), section: new Map(), reglage: new Map(), image: new Map() };
const memoire = { gestes: new Map(), audios: new Map(), divers: new Map() }, avants = new Map(), ecouteurs = new Set(), dictees = new Set(), ecritures = new WeakMap();

// Les images elles-mêmes (images.js) se gardent et s'envoient à part ; elles se branchent ici. `attente` : les idées et les tâches dont une image n'est pas partie.
export const prise = { envoyer: async () => {}, attente: () => [], restent: async () => 0, oublier: async () => {} };
const oublis = new Set(); export const surOubli = (f) => oublis.add(f);   // à la déconnexion, chacun efface d'ici ce qu'il avait gardé
export const surChangement = (f) => ecouteurs.add(f);
export const surDictee = (f) => dictees.add(f);   // une tâche dictée vient d'être créée : (tache, lecture)
const prevenir = () => { for (const f of ecouteurs) f(); };
// Les images d'une idée, dans l'ordre. Une tâche montre celles de l'idée d'où elle vient, puis les siennes.
export const imagesIdee = (id) => imagesDe(monde.images.values(), id);
export const porteurs = (id, m = monde) => { const de = m.taches.get(id)?.idee; return de && m.idees.has(de) ? [de, id] : [id]; };
export const imagesSur = (id, m = monde) => porteurs(id, m).flatMap((p) => imagesDe(m.images.values(), p));
export const numero = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)));

// --- Stockage : IndexedDB, ou la mémoire si le téléphone la refuse (navigation privée) ---
const demande = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function ouvrirBD() {
  const r = indexedDB.open("idees", 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("gestes", { keyPath: "rang", autoIncrement: true }); d.createObjectStore("audios", { keyPath: "id" }); d.createObjectStore("divers"); };
  return demande(r);
}
const magasin = (nom, mode = "readonly") => bd.transaction(nom, mode).objectStore(nom);
const fini = (m) => new Promise((ok, ko) => { m.transaction.oncomplete = () => ok(); m.transaction.onerror = m.transaction.onabort = () => ko(m.transaction.error); });
async function tout(nom) { return bd ? demande(magasin(nom).getAll()) : [...memoire[nom].values()]; }
async function mettre(nom, valeur, cle) {
  if (!bd) { const k = cle ?? valeur.id ?? (valeur.rang ??= ++compteur); memoire[nom].set(k, valeur); return k; }
  const m = magasin(nom, "readwrite"), r = cle === undefined ? m.put(valeur) : m.put(valeur, cle), k = await demande(r); await fini(m); return k;
}
async function oter(nom, cle) { if (!bd) { memoire[nom].delete(cle); return; } const m = magasin(nom, "readwrite"); m.delete(cle); await fini(m); }
async function lireCle(nom, cle) { return bd ? demande(magasin(nom).get(cle)) : memoire[nom].get(cle); }

export const demandeBD = demande;
export const gardes = { lire: (cle) => lireCle("divers", cle), mettre: (cle, v) => mettre("divers", v, cle), oter: (cle) => oter("divers", cle), cles: async (debut) => (bd ? await demande(magasin("divers").getAllKeys()) : [...memoire.divers.keys()]).filter((k) => String(k).startsWith(debut)) };   // les rendez-vous lus (agendas.js)

// --- État montré = dernière copie du serveur + gestes en attente, rejoués dans l'ordre ---
const SORTES = {
  idee: { photo: PHOTO_IDEE, appliquer: (x, g, avant) => appliquer(x, g, monde.projets, avant) },
  tache: { photo: PHOTO_TACHE, appliquer: (x, g, avant) => appliquerTache(x, g, monde.projets, avant) },
  filtre: { photo: [], appliquer: (x, g) => appliquerFiltre(x, g) },
  section: { photo: [], appliquer: (x, g) => appliquerSection(x, g, monde.projets) },
  reglage: { photo: [], appliquer: (x, g) => appliquerReglage(x, g) },
  image: { photo: [], appliquer: (x, g, avant, m) => appliquerImage(x, g, { idee: m.idees.has(g.idee), tache: m.taches.has(g.idee), nombre: imagesSur(g.idee, m).length }) },
};
const cartes = (m) => ({ idee: m.idees, tache: m.taches, filtre: m.filtres, section: m.sections, reglage: m.reglages, image: m.images });
function jouer(m, g) {
  const s = sorte(g); if (!s) return;
  const carte = cartes(m)[s], id = visee(g), x = carte.get(id) || null, annule = g.type.endsWith("annuler");
  if (x && !annule && !avants.has(g.op)) { const p = Object.fromEntries(SORTES[s].photo.map((k) => [k, x[k] ?? null])); avants.set(g.op, s === "idee" ? avecRepere(p) : p); }
  const suite = SORTES[s].appliquer(x, g, annule ? avants.get(g.cible) : undefined, m);
  if (suite === null) carte.delete(id); else if (suite !== undefined) carte.set(id, suite);
  if (s === "reglage" && suite && (suite.fuseau ?? null) !== (x?.fuseau ?? null)) { for (const i of reporterAttentes(m.idees.values(), x?.fuseau, suite.fuseau, g.t)) m.idees.set(i.id, i); regler(m); }
}
const regler = (m) => poserFuseau(m.reglages.get(ID_REGLAGES)?.fuseau);   // tout se calcule dans le fuseau du compte
function rejouer() {
  const m = { idees: new Map(base.idee), taches: new Map(base.tache), filtres: new Map(base.filtre), sections: new Map(base.section), reglages: new Map(base.reglage), images: new Map(base.image) };
  regler(m); for (const g of monde.gestes) jouer(m, g);
  monde.idees = m.idees; monde.taches = m.taches; monde.filtres = m.filtres; monde.sections = m.sections; monde.reglages = m.reglages; monde.images = m.images;
}
const garderBase = () => (!monde.session ? Promise.resolve() : mettre("divers", { idees: [...base.idee.values()], taches: [...base.tache.values()], filtres: [...base.filtre.values()], sections: [...base.section.values()], reglages: [...base.reglage.values()], images: [...base.image.values()], projets: monde.projets, agendas: monde.agendas, synchro: monde.synchro }, "base").catch(() => {}));   // déconnecté entre-temps : plus rien ne s'écrit
const remplir = (carte, liste) => { carte.clear(); for (const x of liste || []) carte.set(x.id, x); };
const pourQui = (g) => (sorte(g) === "image" ? g.idee : visee(g));   // une image en attente compte pour son idée ou sa tâche
export const enAttente = (id) => monde.gestes.some((g) => pourQui(g) === id) || prise.attente().includes(id);
export const nombreEnAttente = () => new Set([...monde.gestes.map(pourQui), ...prise.attente()]).size + monde.audios.filter((a) => a.etat === "attente" || a.etat === "cours").length;

export async function ouvrir() {
  try { bd = await ouvrirBD(); } catch { bd = null; monde.stockage = false; }
  try {
    const [b, gestes, audios] = await Promise.all([lireCle("divers", "base"), tout("gestes"), tout("audios")]);
    if (b) { remplir(base.idee, b.idees); remplir(base.tache, b.taches); remplir(base.filtre, b.filtres); remplir(base.section, b.sections); remplir(base.reglage, b.reglages); remplir(base.image, b.images); monde.projets = b.projets || []; monde.agendas = b.agendas || []; monde.synchro = b.synchro || 0; }
    monde.gestes = gestes.sort((a, b2) => a.rang - b2.rang); monde.audios = audios.sort((a, b2) => b2.cree - a.cree);
    for (const a of monde.audios) if (a.etat === "cours" || a.etat === "panne") a.etat = "attente";   // une nouvelle chance à chaque ouverture
  } catch { monde.stockage = false; }
  rejouer(); monde.pret = true; prevenir();
  navigator.storage?.persist?.().catch(() => {});
  addEventListener("online", () => relancer(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") relancer(false); });   // ce qui a changé ailleurs : veille.js
  relancer(true);   // le réseau suit, sans faire attendre l'écran
}

// Un geste : montré tout de suite (deux appuis rapides touchent bien deux lignes), écrit dans le téléphone dans la foulée,
// envoyé une fois écrit. `ecrit(geste)` se termine quand le geste est à l'abri dans le téléphone.
// Un geste sur une idée porte son numéro dans « idee » ; sur une tâche ou un filtre (type « t.… », « f.… ») dans « sur ».
// (`rang` est la place du geste dans la file du téléphone ; il ne part pas au serveur.)
export function agir(type, id, plus = {}) {
  const g = { op: numero(), [type.includes(".") ? "sur" : "idee"]: id, type, t: Date.now(), v: FORME, ...plus };
  monde.gestes.push(g); jouer(monde, g); prevenir();
  ecritures.set(g, mettre("gestes", g).then((rang) => { g.rang = rang; }, () => { monde.stockage = false; g.rang = ++compteur + 1e9; }).then(() => { envoyer(); }));
  return g;
}
// Beaucoup de gestes d'un coup (un import) : un seul affichage, une seule écriture dans le téléphone, puis l'envoi par lots.
export async function agirTous(liste) {
  const t = Date.now(), l = liste.map(([type, id, plus]) => ({ op: numero(), sur: id, type, t, v: FORME, ...plus })); if (!l.length) return;
  for (const g of l) { monde.gestes.push(g); jouer(monde, g); } prevenir();
  try { const m = magasin("gestes", "readwrite"), rangs = l.map((g) => demande(m.put(g))); await fini(m); for (const [k, r] of rangs.entries()) l[k].rang = await r; } catch { monde.stockage = false; for (const g of l) g.rang ??= ++compteur + 1e9; }
  await envoyer();
}
export const ecrit = (g) => ecritures.get(g) || Promise.resolve();

export function planifier() {
  clearTimeout(minuterie);
  const reste = monde.gestes.length || prise.attente().length || monde.audios.some((a) => a.etat === "attente");
  if (reste && monde.session && document.visibilityState === "visible") minuterie = setTimeout(() => relancer(false), RELANCES[Math.min(echecs, RELANCES.length - 1)]);
}
export async function relancer(aussiLire) { await envoyer(); if (aussiLire) await rafraichir(); transcrireEnAttente(); }
export function reseau(coupe) { if (coupe) echecs++; else echecs = 0; if (monde.horsLigne !== coupe) { monde.horsLigne = coupe; prevenir(); } }

// Ce qu'une réponse du serveur a touché : des gestes envoyés d'ici, ou un changement d'une IA annulé (ia.js).
function poserRecu(d) {
  for (const i of d.idees || []) base.idee.set(i.id, i); for (const id of d.effacees || []) { base.idee.delete(id); for (const x of base.image.values()) if (x.idee === id) base.image.delete(x.id); }
  for (const x of d.taches || []) base.tache.set(x.id, x); for (const id of d.tachesEffacees || []) { base.tache.delete(id); for (const x of base.image.values()) if (x.idee === id) base.image.delete(x.id); }
  for (const f of d.filtres || []) base.filtre.set(f.id, f); for (const id of d.filtresOtes || []) base.filtre.delete(id);
  for (const x of d.sections || []) base.section.set(x.id, x); for (const id of d.sectionsOtees || []) base.section.delete(id);
  for (const x of d.reglages || []) base.reglage.set(x.id, x); for (const x of d.images || []) base.image.set(x.id, x);
}
export async function ranger(d) { if (!monde.session) return; envois++; monde.repere = null; poserRecu(d); rejouer(); prevenir(); await garderBase(); }
export function poserIa(ia) { monde.ia = ia; prevenir(); }

export function envoyer() {
  if (envoi) return envoi;
  envoi = (async () => {
    while (monde.session) {
      const lot = []; for (const g of monde.gestes) { if (g.rang === undefined || lot.length >= LOT) break; lot.push(g); }   // seulement les gestes déjà écrits dans le téléphone
      if (!lot.length) break; let r;
      try { r = await fetch("/api/gestes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gestes: lot.map(({ rang, ...g }) => g) }) }); } catch { reseau(true); break; }
      if (r.status === 401) { monde.session = false; prevenir(); break; }
      if (!r.ok) { reseau(true); break; }
      const d = await r.json().catch(() => null); if (!d) { reseau(true); break; } if (!monde.session) break; envois++;
      monde.repere = d.repere && d.repere[0] === monde.repere ? d.repere[1] : null;   // un autre a écrit entre-temps : tout sera relu
      poserRecu(d);
      const finis = new Set([...d.fait, ...d.refus]), partis = lot.filter((g) => finis.has(g.op));
      for (const g of partis) await oter("gestes", g.rang).catch(() => {});
      monde.gestes = monde.gestes.filter((g) => !finis.has(g.op)); monde.synchro = Date.now();
      await garderBase(); rejouer(); reseau(false); prevenir();
      if (!partis.length) break;
    }
  })().finally(() => { envoi = null; planifier(); prise.envoyer(); });
  return envoi;
}

// Tout relire. `libre` : une promesse tenue quand rien ne bouge sous le doigt (veille.js). Une lecture plus vieille que nos derniers gestes
// envoyés, ou qu'une autre lecture déjà montrée, ne remplace rien : elle ferait disparaître un instant ce qui vient d'être fait.
export async function rafraichir(libre = null) {
  for (let tour = 0; tour < 4; tour++) {
    if (!monde.session) return false; const avant = envois, rang = ++lectures; let r;
    try { r = await fetch("/api/etat", { headers: { Accept: "application/json" } }); } catch { reseau(true); planifier(); return false; }
    if (r.status === 401) { monde.session = false; prevenir(); return false; }
    if (!r.ok) { reseau(true); planifier(); return false; }
    const d = await r.json().catch(() => null); if (!d) return false; if (libre) await libre(); if (!monde.session) return false;
    if (rang < lue) return true; if (envoi) await envoi; if (avant !== envois) continue; lue = rang;
    remplir(base.idee, d.idees); remplir(base.tache, d.taches); remplir(base.filtre, d.filtres); remplir(base.section, d.sections); if (d.reglages) remplir(base.reglage, d.reglages); remplir(base.image, d.images); monde.projets = d.projets; monde.agendas = d.agendas || []; monde.ia = d.ia || null; monde.repere = d.repere || null; monde.synchro = Date.now();
    rejouer(); monde.lu = true; reseau(false); prevenir(); await garderBase(); return true;
  }
  return false;
}
// « Quelque chose a changé ? » : une réponse de quelques lettres. Rend « oui », « non », ou rien si la question n'a pas abouti.
export async function regarder() {
  if (!monde.session || envoi) return null; let r; const rang = lectures;
  try { r = await fetch("/api/neuf"); } catch { if (!monde.horsLigne) reseau(true); return null; }
  if (r.status === 401) { monde.session = false; prevenir(); return null; }
  if (r.status === 404) return Date.now() - monde.synchro > 60000 ? "oui" : null;   // un serveur revenu à la version d'avant
  const d = r.ok ? await r.json().catch(() => null) : null; if (!d?.r) return null; if (monde.horsLigne) return "oui";
  if (d.r !== monde.repere) return rang === lectures && !envoi ? "oui" : null; monde.synchro = Date.now(); return "non";
}

export async function poserAgendas(l) { monde.agendas = l; await garderBase(); prevenir(); }
export async function reglerProjet(corps) {
  const r = await fetch("/api/projet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  if (r.status === 401) { monde.session = false; prevenir(); }
  if (!r.ok) throw new Error("refus");
  monde.projets = (await r.json()).projets; await garderBase(); rejouer(); prevenir();
}

// --- Voix : l'enregistrement reste ici jusqu'à ce que son texte soit arrivé et rangé comme une idée ou une tâche ---
// etat : attente (à transcrire, relancé tout seul) | cours | vide (rien entendu) | panne (service muet) | refus (trop long)
// `images` : celles choisies avant de parler ; elles vont à l'idée ou à la tâche une fois son texte arrivé.
export async function garderAudio({ octets, type, duree, delai, pour, contexte, images = [] }) {
  const a = { id: numero(), images, octets, type, duree, delai: delai || 0, pour: pour === "tache" ? "tache" : "idee", contexte: contexte || null, cree: Date.now(), etat: "attente" };
  try { await mettre("audios", a); } catch { monde.stockage = false; }
  monde.audios.unshift(a); prevenir(); transcrire(a);
  return a;
}
// Une image encore en préparation quand on a fini de parler rejoint son enregistrement. Rend faux s'il est déjà devenu une idée ou une tâche.
export function joindreAudio(id, x) { const a = monde.audios.find((y) => y.id === id); if (!a || monde.idees.has(id) || monde.taches.has(id)) return false; (a.images ||= []).push(x); mettre("audios", a).catch(() => {}); return true; }
export async function transcrire(a) {
  if (a.etat === "cours" || !monde.session) return;
  a.etat = "cours"; prevenir(); let r;
  try { r = await fetch("/api/transcrire", { method: "POST", headers: { "Content-Type": a.type || "audio/mp4" }, body: a.octets }); }
  catch { a.etat = "attente"; reseau(true); prevenir(); planifier(); return; }
  if (r.status === 401) { a.etat = "attente"; monde.session = false; prevenir(); return; }
  if (r.status === 413 || r.status === 400) { a.etat = "refus"; await mettre("audios", a).catch(() => {}); prevenir(); return; }
  const d = r.ok ? await r.json().catch(() => null) : null;
  if (!d) { a.essais = (a.essais || 0) + 1; a.etat = a.essais >= 4 ? "panne" : "attente"; echecs++; prevenir(); planifier(); return; }   // le service ne répond pas : 4 essais, puis à la main
  if (!d.texte) { a.etat = "vide"; await mettre("audios", a).catch(() => {}); prevenir(); return; }
  // Même numéro que l'audio : jamais deux idées ni deux tâches pour un enregistrement.
  const joindre = () => Promise.all((a.images || []).map((x, k) => ecrit(agir("i.poser", x.id, { idee: a.id, l: x.l, h: x.h, ordre: k }))));
  if (a.pour === "tache") {
    const dit = d.texte.replace(/[\s.…]+$/, ""), l = lireTache(dit, { projets: monde.projets, sections: monde.sections, projet: a.contexte?.projet || null, t: a.cree, ecran: { jour: a.contexte?.jour || null } });   // « demain » se compte depuis le jour de l'enregistrement
    await ecrit(agir("t.creer", a.id, { titre: l.titre || dit, jour: l.jour || a.contexte?.jour || null, heure: l.heure, duree: l.duree, rappels: l.rappels, repete: l.repete, priorite: l.priorite, projet: l.projet || a.contexte?.projet || null, section: l.section, etiquettes: [...new Set([...l.etiquettes.map((e) => etiquetteConnue(monde.taches, e)), ...(a.contexte?.etiquettes || [])])], t: a.cree })); await joindre();
    const tache = monde.taches.get(a.id); if (tache) for (const f of dictees) f(tache, l);
  } else await ecrit(agir("creer", a.id, { texte: d.texte, source: "voix", t: a.cree, ...(a.delai ? { delai: a.delai } : {}) })).then(joindre);
  await oterAudio(a.id);
}
export async function oterAudio(id) { monde.audios = monde.audios.filter((a) => a.id !== id); await oter("audios", id).catch(() => {}); prevenir(); }
export function transcrireEnAttente() { for (const a of monde.audios) if (a.etat === "attente") transcrire(a); }
export const relancerAudio = (a) => { if (a.etat !== "cours") { a.etat = "attente"; a.essais = 0; return transcrire(a); } };

// À la déconnexion : la copie des idées et des tâches quitte le téléphone ; ce qui n'est pas encore envoyé reste.
export async function oublier() { for (const c of Object.values(base)) c.clear(); monde.synchro = 0; monde.lu = false; monde.repere = monde.ia = null; monde.agendas = []; await oter("divers", "base").catch(() => {}); await prise.oublier().catch(() => {}); for (const f of oublis) await f().catch(() => {}); }
