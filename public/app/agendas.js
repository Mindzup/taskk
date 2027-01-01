// Google Agenda, en lecture seule : les rendez-vous lus par cet appareil, gardés ici pour s'afficher sans réseau, et leurs écrans (les
// blocs du calendrier, le haut d'Aujourd'hui, les détails, les Réglages). Rien ne se modifie, rien ne prévient : Google s'en charge.
// L'adresse secrète ne vit qu'au serveur : elle part d'ici une fois, quand on la colle, et ne revient jamais. Les règles : ical.js.
import { fuseau } from "./fuseau.js";
import { AGENDAS, AGENDA_MAX, finRdv, lecteurIcal, rdvDuJour } from "./ical.js";
import { heureLocale, jourLocal, plus } from "./regles.js";
import { libelleHeure, libelleJour, libelleLong } from "./taches.js";
import { ID_REGLAGES } from "./couleur.js";
import { agir, gardes, monde, poserAgendas, surChangement, surOubli } from "./base.js";
import { $, demanderNom, h, icone, liens, montrer, ouvrirFeuille, ouvrirMenu, tenir, ui } from "./ui.js";

// --- Lire : à l'ouverture, au retour dans l'app, puis tous les quarts d'heure. Un gros agenda, toutes les heures (c'est tout le fichier à chaque fois). ---
const QUART = 15 * 60e3, GROS = 1.5e6, lus = new Map(), erreurs = new Map(), essais = new Map();   // lus : id → { id, vu, poids, rdv }
let lecture = null, version = 0;
const cle = (id) => "agenda:" + id, attente = (id) => ((lus.get(id)?.poids || 0) > GROS ? 4 : 1) * QUART;
const du = (id) => Date.now() - Math.max(lus.get(id)?.vu || 0, essais.get(id) || 0) > attente(id);
async function lire(id) {
  essais.set(id, Date.now()); let r; try { r = await fetch("/api/agenda/" + id); } catch { essais.delete(id); return "Pas de réseau"; }
  if (!r.ok) return r.status === 401 ? "Connexion expirée" : ((await r.json().catch(() => null))?.erreur || "Lecture impossible").replace(/\.$/, "");
  const l = lecteurIcal(), mots = new TextDecoder(), flux = r.body.getReader(); let poids = 0, pause = performance.now(); const souffler = async () => { if (performance.now() - pause > 12) { await new Promise((ok) => setTimeout(ok)); pause = performance.now(); } };   // l'écran reste vivant pendant un gros agenda
  try { for (;;) { const { done, value } = await flux.read(); if (done) break; poids += value.byteLength; if (poids > AGENDA_MAX) { flux.cancel().catch(() => {}); return "Agenda trop lourd"; } l.ajouter(mots.decode(value, { stream: true })); await souffler(); } } catch { if (poids < GROS) essais.delete(id); return "Lecture coupée"; }   // un gros agenda qui se coupe toujours ne se recharge pas chaque minute
  const fin = l.etapes(); let pas = fin.next(); while (!pas.done) { await souffler(); pas = fin.next(); } const d = pas.value; if (!d) return "Lecture coupée";
  if (!monde.agendas.some((a) => a.id === id)) return null; const x = { id, vu: Date.now(), poids, rdv: d.rdv }; lus.set(id, x); version++; await gardes.mettre(cle(id), x).catch(() => {}); return null;
}
export function relire(force = false) {
  if (lecture) return lecture; if (!monde.session || !monde.lu || document.visibilityState !== "visible") return Promise.resolve();
  const l = monde.agendas.filter((a) => force || du(a.id)); if (!l.length) return Promise.resolve();
  lecture = (async () => { for (const a of l) { const e = await lire(a.id).catch(() => "Lecture impossible"); if (e) erreurs.set(a.id, e); else erreurs.delete(a.id); } })().finally(() => { lecture = null; dessiner(); if (monde.agendas.some((a) => !essais.has(a.id) && !lus.has(a.id) && !erreurs.has(a.id))) relire(); });   // ajouté pendant cette lecture : tout de suite après
  majAgendas(); return lecture;
}
const dessiner = () => { majAgendas(); liens.dessinerTaches?.(); };
// Ce que l'appareil avait gardé s'affiche tout de suite ; un agenda retiré (ici ou ailleurs) s'efface d'ici.
let connus = "";
async function suivre() {
  const l = monde.agendas.map((a) => a.id), c = l.join() + (monde.lu ? "+" : ""); if (c === connus) return relire(); connus = c;
  for (const id of [...lus.keys()]) if (!l.includes(id)) { lus.delete(id); erreurs.delete(id); essais.delete(id); version++; gardes.oter(cle(id)).catch(() => {}); }
  if (monde.lu) for (const k of await gardes.cles("agenda:").catch(() => [])) if (!monde.agendas.some((a) => cle(a.id) === k)) gardes.oter(k).catch(() => {});   // une copie que plus personne ne connaît
  let neuf = false; for (const id of l) if (!lus.has(id)) { const x = await gardes.lire(cle(id)).catch(() => null); if (x?.rdv && !lus.has(id)) { lus.set(id, x); version++; neuf = true; } }
  if (neuf) dessiner(); return relire();
}

// --- Ce qui se montre entre deux jours : Map jour → rendez-vous, dans l'ordre (ical.js). Gardé tant que rien ne change. ---
const calcules = new Map(), montres = new Map(); let pour = "";
export function rdvEntre(de, a) {
  if (!lus.size) return new Map(); const p = `${version}|${fuseau()}|${monde.agendas.map((x) => x.id)}`; if (p !== pour) { pour = p; calcules.clear(); }
  const k = de + a; if (!calcules.has(k)) { if (calcules.size > 40) calcules.clear(); calcules.set(k, rdvDuJour(monde.agendas.map((x) => lus.get(x.id)).filter(Boolean), de, a)); } return calcules.get(k);
}
const nomAgenda = (id) => monde.agendas.find((a) => a.id === id)?.nom || "Google Agenda";
const ref = (v) => { const k = `${v.a}|${v.ms}|${v.r.u}|${v.r.s}`; montres.delete(k); montres.set(k, v); if (montres.size > 3000) montres.delete(montres.keys().next().value); return h(k); };
const horaire = (v) => { const f = finRdv(v), a = libelleHeure(heureLocale(v.ms)); return v.r.j || v.entier ? "" : v.r.n ? `${a} – ${libelleHeure(heureLocale(f))}` : a; };
const suite = (v) => (v.sur > 1 ? `jour ${v.k} sur ${v.sur}` : "");
const dit = (v) => h([`Rendez-vous : ${v.r.t}`, libelleJour(v.jour, jourLocal()).toLowerCase(), horaire(v) || "toute la journée", v.entier ? suite(v) : ""].filter(Boolean).join(", "));
const heureDite = (v) => (v.k > 1 ? "Fin " + libelleHeure(heureLocale(finRdv(v))) : libelleHeure(v.heure));   // commencé la veille : l'heure où il finit
// Dans le calendrier : contour fin, texte plus doux, rien à cocher, rien à porter.
export const puceRdv = (v, heure = false) => `<button type="button" class="cal-chip rdv" data-rdv="${ref(v)}" aria-label="${dit(v)}"><b>${heure && !v.entier ? `<span>${heureDite(v)}</span>` : ""}${h(v.r.t)}</b></button>`;
export const creneauRdv = (v) => ({ debut: Math.min(v.debut, 1410), fin: Math.min(1440, Math.max(v.fin, v.debut + 30)) });   // une demi-heure au moins à l'écran : son titre se lit
export function blocRdv(v, c, p) {
  const duree = c.fin - c.debut; return `<button type="button" class="cal-bloc rdv${duree >= 60 ? " haut-2" : ""}${p.sur > 1 ? " etroit" : ""}" data-rdv="${ref(v)}" data-d="${c.debut}" data-f="${c.fin}" data-x="${p.x}" data-sur="${p.sur}" aria-label="${dit(v)}"><b>${h(v.r.t)}</b>${duree >= 45 ? `<span>${horaire(v)}</span>` : ""}</button>`;
}
// En liste (Aujourd'hui, et sous le mois d'un iPhone) : l'heure, le titre ; jamais de rond.
const ligneRdv = (v) => `<button type="button" class="rdv" data-rdv="${ref(v)}" aria-label="${dit(v)}"><span>${v.entier ? "Journée" : heureDite(v)}</span><b>${h(v.r.t)}</b></button>`;
// Trois au plus, puis « Voir 2 autres » : les tâches du jour restent en vue.
const deplies = new Set(); export const deplierRdvs = (jour) => { if (!deplies.delete(jour)) deplies.add(jour); };
const lignes = (l, jour) => { const tout = deplies.has(jour), vus = tout || l.length <= 4 ? l : l.slice(0, 3); return vus.map(ligneRdv).join("") + (l.length > 4 ? `<button type="button" class="rdv-autres" data-role="rdvs" data-jour="${jour}" aria-expanded="${tout}">${tout ? "Réduire" : `Voir ${l.length - vus.length} autres`}</button>` : ""); };
export const lignesRdv = (jour) => lignes(rdvEntre(jour, jour).get(jour) || [], jour);
export const joursRdv = (de, a) => new Set(rdvEntre(de, a).keys());
export const rdvCaches = () => monde.reglages.get(ID_REGLAGES)?.agenda === "cache";
// Le haut d'Aujourd'hui : ceux qui ne sont pas finis.
let haut = ""; export const rdvAuj = () => (haut = hautAuj());
function hautAuj() {
  if (rdvCaches() || ui.selection) return ""; const auj = jourLocal(), t = Date.now(), l = (rdvEntre(auj, auj).get(auj) || []).filter((v) => v.r.j || Math.max(finRdv(v), v.ms + 15 * 60e3) > t); if (!l.length) return "";
  return `<section class="rdvs" aria-label="Google Agenda">${lignes(l, auj)}</section>`;
}

// --- Les détails, en lecture seule ---
const liensDe = (s) => s.split(/(https?:\/\/[^\s<>"]+)/).map((p, k) => { if (k % 2 === 0) return h(p); const fin = p.match(/[.,;:!?)\]]+$/)?.[0] || "", a = p.slice(0, p.length - fin.length); return `<a href="${h(a)}" target="_blank" rel="noopener noreferrer">${h(a.replace(/^https?:\/\//, ""))}</a>${h(fin)}`; }).join("");
export function ouvrirRdv(k) {
  const v = montres.get(k); if (!v) return; const auj = jourLocal(), r = v.r, jour = (j) => (j === auj && v.sur === 1 ? "Aujourd’hui · " : "") + libelleLong(j, auj), debut = plus(v.jour, 1 - v.k), dernier = plus(debut, v.sur - 1), f = finRdv(v);
  $("#rdv-nom").textContent = r.t; const dates = v.sur > 1 ? [`Du ${jour(debut).toLowerCase()}${f ? `, ${libelleHeure(heureLocale(v.ms))}` : ""}`, `au ${jour(dernier).toLowerCase()}${f ? `, ${libelleHeure(heureLocale(f))}` : ""}`] : [jour(debut), horaire(v) || "Toute la journée"];
  $("#rdv-quand").innerHTML = dates.map(h).join("<br>"); const mettre = (s, texte, html) => { const z = $(s); z.hidden = !texte; if (html) z.innerHTML = texte; else z.textContent = texte; };
  mettre("#rdv-lieu", liensDe(r.l || ""), true); mettre("#rdv-note", liensDe(r.d || ""), true); mettre("#rdv-agenda", `${nomAgenda(v.a)}${r.r ? " · se répète" : ""}`);
  const visio = $("#rdv-visio"); visio.hidden = !r.v; if (r.v) visio.href = r.v; else visio.removeAttribute("href"); ouvrirFeuille($("#rdv"));
}

// --- Réglages : la ligne, et la feuille (ajouter, renommer, retirer, relire, cacher d'Aujourd'hui) ---
export const ilYA = (ms) => { const m = Math.floor((Date.now() - ms) / 60e3); return m < 1 ? "à l’instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.floor(m / 60)} h` : `il y a ${Math.floor(m / 1440)} j`; };
const etat = (id) => { const x = lus.get(id), e = erreurs.get(id); const vu = lecture && (!x || essais.get(id) > x.vu) && !e ? "Lecture…" : x ? (e ? "Dernière lecture " : "Vu ") + ilYA(x.vu) : e ? "" : "Pas encore lu"; return (e ? `<span class="l2 echec">${h(e)}.</span>` : "") + (vu ? `<span class="l2">${vu}</span>` : ""); };
let pose = "", ajoute = false, autre = false;   // autre : le formulaire déplié, quand il y a déjà un agenda
export function majAgendas() {
  const l = monde.agendas, n = l.length; $("#agendas-v").textContent = n ? (n === 1 ? l[0].nom : `${n} agendas`) : "Ajouter"; const d = $("#agendas"); if (!d.open) return;
  const html = l.map((a) => `<li class="ligne"><button type="button" class="agenda" data-agenda="${h(a.id)}" aria-label="${h(a.nom)}, renommer"><span class="l1">${h(a.nom)}</span>${etat(a.id)}</button><button type="button" class="rond" data-oter="${h(a.id)}" aria-label="Retirer ${h(a.nom)}">${icone("corbeille")}</button></li>`).join(""), z = $("#agendas-liste"); if (pose !== html) z.innerHTML = pose = html;
  $("#agendas-suite").hidden = !n; $("#agendas-auj").setAttribute("aria-checked", String(!rdvCaches())); const r = $("#agendas-relire"); r.disabled = !!lecture; r.textContent = lecture ? "Lecture…" : "Relire maintenant";
  $("#agendas-form").hidden = n >= AGENDAS || (n > 0 && !autre); $("#agendas-autre").hidden = !n || n >= AGENDAS || autre; $("#agendas-plein").hidden = n < AGENDAS; $("#agendas-garder").disabled = ajoute; $("#agendas-garder").textContent = ajoute ? "Vérification…" : "Ajouter";
}
const motDit = (texte) => { const p = $("#agendas-mot"); p.textContent = texte; p.hidden = !texte; $($("#agendas-form").hidden ? "#agendas-suite" : "#agendas-garder").before(p); tenir($("#agendas")); };
const deplier = (oui) => { $("#agendas-guide").hidden = $("#agendas-garde").hidden = !oui; $("#agendas-comment").setAttribute("aria-expanded", String(oui)); };
async function demander(corps) {
  const r = await fetch("/api/agendas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }).catch(() => null), d = await r?.json().catch(() => null);
  if (!r?.ok) throw new Error(!r ? "Pas de réseau." : r.status === 401 ? "Connexion expirée : ferme l’app et rouvre-la." : d?.erreur || "Réessaie dans un moment."); await poserAgendas(d.agendas); return d;
}
async function ajouter() {
  const a = $("#agendas-adresse"), n = $("#agendas-nom"); if (ajoute) return; if (!a.value.trim()) { motDit("Colle d’abord l’adresse."); return a.focus(); }
  ajoute = true; motDit(""); majAgendas();
  try { await demander({ adresse: a.value, nom: n.value }); a.value = n.value = ""; a.blur(); n.blur(); autre = false; deplier(false); } catch (e) { motDit(e.message); } finally { ajoute = false; majAgendas(); tenir($("#agendas")); }
}
const modifier = (corps) => demander(corps).then(() => { motDit(""); majAgendas(); tenir($("#agendas")); }, (e) => motDit(e.message));
function renommer(id) { const a = monde.agendas.find((x) => x.id === id); if (a) demanderNom({ titre: "Nom de l’agenda", valeur: a.nom, lieu: "Nom" }, (nom) => modifier({ id, nom })); }
function oter(id) { const a = monde.agendas.find((x) => x.id === id); if (a) ouvrirMenu(a.nom, [{ nom: "Retirer de l’app", icone: "corbeille", faire: () => modifier({ id, oter: true }) }], "Rien ne change dans Google Agenda."); }
function ouvrirAgendas() { motDit(""); autre = false; deplier(!monde.agendas.length); ouvrirFeuille($("#agendas")); majAgendas(); tenir($("#agendas")); relire(); }

export function brancherAgendas() {
  $("#agendas-ligne").addEventListener("click", ouvrirAgendas); $("#agendas-form").addEventListener("submit", (e) => { e.preventDefault(); ajouter(); });
  $("#agendas-autre").addEventListener("click", () => { autre = true; motDit(""); majAgendas(); tenir($("#agendas")); montrer($("#agendas-garder")); });
  $("#agendas-comment").addEventListener("click", () => { deplier($("#agendas-guide").hidden); tenir($("#agendas")); });
  $("#agendas-liste").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.oter) oter(b.dataset.oter); else renommer(b.dataset.agenda); });
  $("#agendas-relire").addEventListener("click", () => relire(true)); $("#agendas-auj").addEventListener("click", () => agir("r.poser", ID_REGLAGES, { agenda: rdvCaches() ? "auj" : "cache" }));
  for (const z of ["#cal", "#t-liste"]) $(z).addEventListener("click", (e) => { const b = e.target.closest("[data-rdv]"); if (!b) return; e.stopImmediatePropagation(); ouvrirRdv(b.dataset.rdv); }, true);
  surChangement(() => { majAgendas(); if (monde.pret) suivre(); }); surOubli(async () => { lus.clear(); for (const k of await gardes.cles("agenda:")) await gardes.oter(k).catch(() => {}); erreurs.clear(); version++; connus = ""; });
  document.addEventListener("visibilitychange", () => relire()); setInterval(() => { relire(); majAgendas(); if (lus.size && ui.tvue === "auj" && hautAuj() !== haut) liens.dessinerTaches?.(); }, 60e3);   // un rendez-vous fini quitte Aujourd'hui
}
