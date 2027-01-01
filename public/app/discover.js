// Discover : les idées tournent sur un rouleau, de haut en bas. Tirer à droite en fait une tâche, tirer à gauche la remet à plus tard,
// maintenir montre tous les choix, la loupe cherche. Tourner le rouleau ne change rien : une idée ne s'en va que si on le choisit, et
// « Annuler » la ramène à sa place. Les calculs (places, points, recherche) sont dans rouleau.js.
import { enLocal } from "./fuseau.js";
import { JOURS, aVoir, dans, ecart, jourLocal, plusTard, prochaine } from "./regles.js";
import { agir, imagesIdee, monde } from "./base.js";
import { $, $$, ANNULER, calme, dire, h, liens, modale, nomIdee, ordi, phrase, projetDe, retenir, taire, ui } from "./ui.js";
import { borner, clarte, distance, graduer, insecable, modulo, morceaux, points, premier, repli, trouver } from "./rouleau.js";
import { ditAjoutee, preparerTache } from "./vues-taches.js";
import { adresse } from "./images.js";
import { agrandir } from "./voir.js";

const PRISE = 7;                    // le doigt a bougé d'autant : on sait s'il tourne le rouleau ou s'il tire l'idée
const TACHE = 105, PLUS_TARD = 80;  // tirée d'autant à droite, à gauche : lâcher suffit
const APPUI = 280, VISE = 22;       // maintenir ; et le chemin à faire avant qu'une case s'allume
const TOUR = 150;                   // pixels du doigt pour une idée
const BORD = 24;                    // le bord gauche de l'écran, où Safari revient en arrière
const zone = () => $("#discover"), attendre = (ms) => new Promise((ok) => setTimeout(ok, calme() ? 0 : ms));

// --- Petits textes ---
const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" }), LONGUE = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const ecrire = (f, t) => premier(f.format(enLocal(t)));   // « vendredi 1er janvier »
const nomProjet = (i) => projetDe(i.projet)?.nom || "Sans projet", enJours = (n) => `${n} jour${n > 1 ? "s" : ""}`;
const age = (i, t) => { const n = ecart(jourLocal(i.cree), jourLocal(t)); return n <= 0 ? "aujourd’hui" : n === 1 ? "hier" : n < 60 ? `il y a ${n} jours` : `le ${ecrire(DATE, i.cree)}`; };
const retour = (i, t) => { const n = ecart(jourLocal(t), jourLocal(i.attend)); return n <= 1 ? "revient demain" : `revient le ${ecrire(DATE, i.attend)}`; };
const ici = () => ui.ecran === "idees" && ui.vue === "discover";
const active = (id) => monde.idees.get(id)?.etat === "active";

// --- L'état : ce qui est ouvert par-dessus le rouleau ("" : rien ; "cases", "tenir", "jours", "chercher", "vague"), et sur quelle idée ---
let etat = "", idee = null, occupe = false;
function passer(e) {
  etat = e; $("#idees").dataset.etat = e; const pris = { cases: "#d-cases", jours: "#d-jours", chercher: "#d-chercher" }, seul = !!pris[e];
  for (const [k, s] of Object.entries(pris)) $(s).inert = k !== e;
  for (const el of [$(".idees-haut"), $("#rouleau"), $("#gestes"), $("#d-fleches")]) el.inert = seul;   // ce qui est dessous ne se touche plus, au clavier non plus
}
// Tout refermer sans rien changer : on quitte l'écran, ou l'idée vient de partir d'un autre appareil.
function ranger() { if (etat === "tenir") lacher(); if (g) { clearTimeout(g.appui); g = null; } if (etat) { passer(""); $("#d-mot").blur(); } idee = null; if (x) tirer(0); poserCases(100, false); }

// --- Le rouleau ---
let els = [], cur = 0, cible = 0, x = 0, image = 0, avant = 0, angle = () => 0, R = 240, mesure = "", libre = 0;
function courante(file) {   // l'idée du centre : on la suit par son numéro ; si elle est partie, celle qui a pris son rang
  if (!file.length) { ui.courante = null; ui.rang = 0; return -1; }
  let k = file.findIndex((i) => i.id === ui.courante); if (k < 0) k = Math.min(ui.rang, file.length - 1);
  ui.courante = file[k].id; ui.rang = k; return k;
}
const ideeCourante = () => (els.length ? ui.courante : null);
function garnir(file, k, t) {
  const gardes = new Map(els.map((el) => [el.dataset.id, el])), l = file.map((i) => {
    let el = gardes.get(i.id); gardes.delete(i.id);
    if (!el) { el = document.createElement("article"); el.className = "idee"; el.dataset.id = i.id; el.innerHTML = `<p class="ou"></p><p class="mots"></p><p class="suite">Lire la suite</p><div class="image" hidden><img alt="" draggable="false"></div>`; $("#rouleau").append(el); }
    const l = imagesIdee(i.id), im = l[0] || null, cle = im ? `${im.id}/${im.l}/${im.h}` : ""; if (el.cle !== cle) { el.cle = cle; el.im = im; for (const a of ["src", "data-im"]) el.children[3].firstChild.removeAttribute(a); mesure = ""; }
    const ou = `${nomProjet(i)}, ${age(i, t)}${l.length > 1 ? `, ${l.length} images` : ""}`, dit = i.texte ? "" : nomIdee(i); if (el.dit !== dit) { el.dit = dit; el.classList.toggle("muette", !!dit); el.texte = null; mesure = ""; } if (el.children[0].textContent !== ou) el.children[0].textContent = ou;
    if (el.texte !== i.texte) { el.texte = i.texte; el.children[1].textContent = insecable(i.texte || dit); mesure = ""; } return el;
  });
  for (const el of gardes.values()) el.remove();
  if (l.length !== els.length || l.some((el, n) => el !== els[n])) {
    const partie = els.length && !l.includes(els[modulo(Math.round(cur), els.length)]), d = k - Math.round(cur); els = l; mesure = "";
    cur += d; cible += d; if (g) g.base += d;
    if (!g && (partie || ui.arrive)) { cible = k; cur = calme() ? k : k + (ui.arrive ? 0.6 : -0.6); }   // la suivante monte à sa place ; annulée, l'idée redescend
  }
}
// Les hauteurs vraies décident des angles : deux idées ne se touchent jamais, si longues soient-elles. Celle qui dépasse se coupe sur
// « Lire la suite » ; la toucher l'ouvre en entier.
function mesurer() {
  const b = zone().getBoundingClientRect(); if (!b.height || !els.length) return;
  const cle = `${Math.round(b.width)}/${Math.round(b.height)}`; if (mesure === cle) return; mesure = cle;
  const haut = $(".idees-haut").getBoundingClientRect().bottom - b.top, bas = $("#gestes").getBoundingClientRect().top - b.top, place = Math.max(120, bas - haut);
  libre = place * 0.48; R = borner(place * 0.42, 130, els.some((el) => el.im) ? 340 : 300);   // plus large avec une image : la voisine bascule moins
  zone().style.setProperty("--milieu", Math.round(haut + place * 0.48) + "px");
  const large = ordi() && b.width >= 640 ? 1.2 : b.width >= 400 ? 1.1 : b.width < 350 ? 0.9 : 1;
  for (const el of els) {
    const n = el.texte.length + 24 * (el.texte.split("\n").length - 1), t = Math.round((n <= 70 ? 31 : n <= 120 ? 27 : n <= 200 ? 23 : 19) * large), ligne = Math.round(t * (t > 24 ? 1.13 : 1.24));
    el.children[3].hidden = true; el.children[3].style.clipPath = ""; el.ligne = ligne; el.n = Math.max(2, Math.floor((place * 0.66 - 56) / ligne)); el.plie = 0; el.style.height = el.children[1].style.height = el.children[1].style.webkitMaskImage = el.children[1].style.maskImage = "";
    el.style.setProperty("--t", t + "px"); el.style.setProperty("--l", ligne + "px"); el.style.setProperty("--n", el.n); el.classList.remove("coupee");
  }
  // L'image de l'idée du centre, sous son texte : le texte d'abord, l'image prend ce qui reste. Sans place (iPhone couché), elle ne se montre pas.
  for (const el of els) {
    el.hi = 0; if (!el.im) continue; const m = el.children[1], libres = place * 0.74 - 56 - 14, mots = el.dit ? 0 : m.scrollHeight, haute = Math.min(el.dit ? place * 0.5 : place * 0.34, 280, (el.clientWidth * el.im.h) / el.im.l), mini = Math.min(haute, place * 0.2);
    if (place < 230) continue; el.hi = Math.round(Math.max(mini, Math.min(haute, libres - Math.min(mots, el.n * el.ligne)))); if (mots) { el.n = Math.max(2, Math.min(el.n, Math.floor((libres - el.hi) / el.ligne))); el.style.setProperty("--n", el.n); }
    const z = el.children[3]; z.hidden = false; z.style.height = el.hi + "px"; z.style.width = Math.round(Math.min(el.clientWidth, (el.hi * el.im.l) / el.im.h)) + "px";
  }
  const coupees = els.filter((el) => el.children[1].scrollHeight > el.children[1].clientHeight + 2); for (const el of coupees) el.classList.add("coupee");
  for (const el of els) {   // entière, et repliée sur deux lignes (sans « Lire la suite »)
    const m = el.children[1]; el.haute = el.offsetHeight; el.mots = m.offsetHeight; const trop = Math.max(0, Math.round(el.mots / el.ligne) - 2) * el.ligne;   // repliée, elle n'a plus son image
    el.petite = trop || el.hi ? m.offsetTop + el.mots - trop : el.haute; el.motsPetits = el.mots - trop;
  }
  angle = graduer(els.map((el) => el.haute), R, els.map((el) => el.petite));
}
// Une idée longue se replie en s'éloignant du centre, ligne après ligne, sans saut ; celle du centre est toujours entière.
function plier(el, loin) {
  const p = el.petite < el.haute ? repli(loin) : 0, h = el.haute + (el.petite - el.haute) * p; if (p === el.plie) return h; el.plie = p;
  const marge = el.mots % el.ligne, mots = el.mots + (el.motsPetits - el.mots) * p, l = (mots - marge) / el.ligne, n = Math.max(2, Math.ceil(l - 0.02)), part = borner(l - n + 1, 0, 1), m = el.children[1].style;
  if (el.hi) el.children[3].style.clipPath = p ? `inset(0 0 ${Math.min(el.hi, el.haute - h).toFixed(1)}px)` : "";
  el.style.height = p ? h.toFixed(1) + "px" : ""; m.height = p ? mots.toFixed(1) + "px" : ""; el.style.setProperty("--n", p ? Math.min(el.n, n) : el.n);
  m.webkitMaskImage = m.maskImage = p ? `linear-gradient(#000 calc(100% - ${(part * el.ligne + marge).toFixed(1)}px), rgb(0 0 0 / ${(part * part).toFixed(3)}) 0 calc(100% - ${marge.toFixed(1)}px), #0000 0)` : "";   // la ligne qui s'en va pâlit avant de disparaître ; rien de la suivante ne dépasse
  return h;
}
// Écran très bas (iPhone couché) : une voisine qui passerait sous le titre ou sous la barre du bas s'efface.
const dedans = (a, haute, r, place) => { const t = a * Math.PI / 180; return borner((place - r * Math.abs(Math.sin(t)) - (haute / 2) * Math.cos(t)) / 12 + 1, 0, 1); };
function rendre() {
  const n = els.length;
  els.forEach((el, i) => {
    const k = distance(i, cur, n), loin = Math.abs(k), a = loin > 4 ? 90 : angle(Math.round(cur + k), cur), centre = loin < 0.5, s = el.style;
    let o = clarte(loin) * (n > 2 ? borner((n / 2 - loin) * 4, 0, 1) : 1);   // en boucle, une idée passe derrière sans sauter
    const haute = plier(el, loin); el.loin = loin; if (!centre) o *= dedans(a, haute, R, libre);
    if (x) o *= centre ? (x < -50 ? borner(1 - (-x - 50) / 60, 0, 1) : 1) : borner(1 - Math.abs(x) / 80, 0, 1);
    const vue = Math.abs(a) < 85.9 && o > 0.01; if (!vue) { if (el.vue !== false) { el.vue = false; s.visibility = "hidden"; } return; } if (el.vue !== true) { el.vue = true; s.visibility = "visible"; }
    const r = a * Math.PI / 180; s.opacity = o.toFixed(3); s.transform = `translate3d(${centre ? (x * (x > 0 ? 0.12 : 1.5)).toFixed(1) : 0}px, calc(-50% + ${(R * Math.sin(r)).toFixed(2)}px), ${(R * Math.cos(r) - R).toFixed(2)}px) rotateX(${(-a).toFixed(2)}deg)`;
    el.children[0].style.opacity = el.children[2].style.opacity = el.children[3].style.opacity = borner(1 - loin * 2.2, 0, 1).toFixed(2);
    if (el.dit) el.children[1].style.opacity = el.hi ? borner(loin * 3 - 1.2, 0, 1).toFixed(2) : "";   // sans texte : l'image au centre, son nom chez la voisine
  });
}
function marquer() {   // l'idée du centre change : les points, ce que dit VoiceOver, ce que prend le clavier
  const n = els.length, k = n ? modulo(Math.round(cur), n) : 0; if (n) { ui.rang = k; ui.courante = els[k].dataset.id; }
  $("#d-points").innerHTML = points(k, n).map((c) => `<i class="${c}"></i>`).join(""); $("#compte").textContent = n ? `${k + 1} sur ${n}` : "";
  els.forEach((el, i) => {
    const la = i === k; if (el.hi && Math.abs(distance(i, k, n)) <= 1) montrer(el); if (el.classList.contains("la") === la && el.dataset.prete) return; el.dataset.prete = "1"; el.classList.toggle("la", la); el.setAttribute("aria-hidden", String(!la));
    if (la) { el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-description", "Modifier"); } else { el.removeAttribute("role"); el.removeAttribute("tabindex"); }
  });
}
// L'image du centre et celles d'à côté, prêtes avant d'arriver ; les autres ne sont pas lues.
function montrer(el) { const z = el.children[3].firstChild; if (z.getAttribute("src")) return; z.dataset.im = el.im.id; const u = adresse(el.im.id); if (u) z.src = u; }
function avancer(t) {
  image = 0; const dt = Math.min(50, avant ? t - avant : 16.7); avant = t;
  cur += (cible - cur) * (1 - Math.pow(0.83, dt / 16.7)); if (Math.abs(cible - cur) < 0.002 || calme()) cur = cible;
  rendre(); if (els.length && els[modulo(Math.round(cur), els.length)].dataset.id !== ui.courante) marquer();
  if (cur !== cible) image = requestAnimationFrame(avancer); else avant = 0;
}
const tourner = (vers) => { cible = els.length > 2 ? vers : borner(vers, 0, els.length - 1); if (!image) { avant = 0; image = requestAnimationFrame(avancer); } };
const allerA = (k) => tourner(Math.round(cur) + distance(k, Math.round(cur), els.length));
export const enGeste = () => ici() && (occupe || !!g || (els.length > 0 && cur !== cible));   // un changement venu d'ailleurs attend
export const repos = () => !occupe && !etat && cur === cible;   // pour les essais
export const suivante = (n) => { if (els.length && !occupe) tourner(Math.round(cible) + n); };

// --- Tirer de côté : la couleur remplit l'écran à droite, les jours arrivent à gauche ---
function poserCases(part, doux = true) { const c = $("#d-cases"); c.classList.toggle("doux", doux); c.style.transform = part ? `translateX(${part}%)` : "none"; c.classList.toggle("vue", part < 100); }
function tirer(v) {
  x = v; const arme = v > TACHE, f = $("#d-flot"), l = zone().clientWidth || 1, d = $("#idees").dataset;
  if (arme !== "arme" in d) { if (arme) d.arme = ""; else delete d.arme; f.classList.add("doux"); } else if (!arme) f.classList.toggle("doux", v === 0);
  f.style.transform = `scaleX(${arme ? 1 : borner(v / l, 0, 1)})`; if (Math.abs(v) > 12) d.cote = v < 0 ? "gauche" : "droite"; else delete d.cote;
  if (etat !== "cases") poserCases(v < 0 ? borner(100 + (v / l) * 170, 0, 100) : 100, v === 0); rendre();
}
async function glisser(vers, ms) {
  if (calme()) return tirer(vers); const de = x, t0 = performance.now();
  await new Promise((ok) => { const pas = (t) => { const k = borner((t - t0) / ms, 0, 1); tirer(de + (vers - de) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); else ok(); }; requestAnimationFrame(pas); });
}

// --- Ce qui change une idée ---
const ditReportee = (n) => dire(n > 1 ? `Elle revient dans ${enJours(n)}` : "Elle revient demain", { actions: [ANNULER] }), ditSupprimee = () => dire("Idée supprimée", { actions: [ANNULER] });
function reporter(id, n) { if (!active(id)) return; retenir(agir("delai", id, { n })); ditReportee(n); }
function supprimer(id) { if (!active(id)) return; retenir(agir("corbeille", id)); ditSupprimee(); }
// Une idée devient une tâche : la fiche d'une nouvelle tâche s'ouvre, préremplie (date, heure, priorité, étiquettes…). Rien ne change avant
// « Ajouter » : la tâche est alors créée, liée à l'idée, qui sort de Discover. Deux gestes, annulés ensemble.
export function enTache(id) {
  preparerTache(id, (t, remettre) => {
    const { titre, note, projet, section, jour, heure, duree, rappels, repete, priorite, etiquettes } = t, onglet = $(`#barre .onglet[data-vers="${!t.jour ? "parcourir" : t.jour <= jourLocal() ? "auj" : "avenir"}"]`);
    retenir(agir("t.creer", t.id, { titre, note, projet, section, jour, heure, duree, rappels, repete, priorite, etiquettes, idee: id }), ...(active(id) ? [agir("tache", id, { tache: t.id })] : [])).remettre = remettre;   // annulée, la tâche préparée se retrouve telle quelle
    onglet.classList.remove("recoit"); void onglet.offsetWidth; onglet.classList.add("recoit");   // l'onglet où elle attend fait signe
    dire(ditAjoutee({ ...t, priorite: 4, projet: null, etiquettes: [] }), { temps: 6500, actions: [ANNULER] });   // la date seulement, pour se lire en entier
  });
}

// --- Les trois issues, depuis un geste ou depuis un bouton ---
async function versTache(id) { occupe = true; tirer(Math.max(x, TACHE + 1)); await attendre(330); occupe = false; if (!active(id) || !ici()) return tirer(0); enTache(id); await attendre(300); tirer(0); }   // la couleur se retire derrière la feuille
const citer = (id) => { for (const s of $$(".d-idee")) { const i = monde.idees.get(id); s.textContent = i ? i.texte || "Idée sans texte" : ""; } };   // l'idée, rappelée sous le titre des cases
function ouvrirCases(id) { idee = id; taire(); citer(id); passer("cases"); poserCases(0); }
function fermerCases(vers = 100) { passer(""); idee = null; tirer(0); poserCases(vers); }
async function choisirCase(b) {
  if (occupe || !idee) return; const id = idee, n = Number(b.dataset.j); occupe = true; b.classList.add("sur"); await attendre(260);
  reporter(id, n); fermerCases(-101); await attendre(360); b.classList.remove("sur"); poserCases(100, false); occupe = false;
}

// --- Maintenir : tous les choix d'un coup ; la case sous le doigt s'allume et le titre la nomme ---
let sur = null;
const nommer = () => { $("#d-tenir-titre").textContent = !sur ? "La revoir dans" : sur.dataset.j ? `La revoir dans ${enJours(Number(sur.dataset.j))}` : sur.textContent; };
function tenir() { idee = ideeCourante(); if (!idee) return; taire(); citer(idee); sur = null; nommer(); passer("tenir"); tourner(Math.round(cur)); }
function lacher() { sur?.classList.remove("sur"); sur = null; if (etat === "tenir") passer(""); idee = null; }
function viser(X, Y) {
  if (!g.parti && Math.hypot(X - g.x1, Y - g.y1) <= VISE) return; g.parti = true;
  const z = $$("#d-tenir span[data-j], #d-tenir span[data-k]").find((b) => { const c = b.getBoundingClientRect(); return X >= c.left && X < c.right && Y >= c.top && Y < c.bottom; }) || null;
  if (z !== sur) { sur?.classList.remove("sur"); sur = z; z?.classList.add("sur"); nommer(); }
}
async function choisirTenu() {
  const z = sur, id = idee, { k, j } = z.dataset; if (k === "non" || !active(id)) return lacher(); if (k === "jours") { lacher(); return ouvrirJours(id); }
  const c = z.getBoundingClientRect(), b = zone().getBoundingClientRect(), v = $("#d-vague"); occupe = true;
  v.textContent = k === "suppr" ? "Supprimée" : k ? "" : `À dans\n${enJours(Number(j))}`; v.className = k === "suppr" ? "vue encre" : "vue"; v.style.transition = "none";
  v.style.clipPath = `inset(${c.top - b.top}px ${b.right - c.right}px ${b.bottom - c.bottom}px ${c.left - b.left}px)`; void v.offsetWidth; v.style.transition = ""; v.style.clipPath = "inset(0px)"; v.classList.add("pleine");   // la case grandit jusqu'à prendre l'écran
  if (k === "suppr") retenir(agir("corbeille", id)); else if (j) retenir(agir("delai", id, { n: Number(j) }));   // retenu tout de suite, dit quand la case a fini de grandir
  await attendre(k === "tache" ? 360 : 750); lacher(); passer("vague");
  if (k === "suppr") ditSupprimee(); else if (j) ditReportee(Number(j)); else if (active(id) && ici()) enTache(id);
  if (k !== "tache" && els.length > 1 && !calme()) { cur = cible - 0.6; tourner(cible); }   // la suivante monte à sa place
  v.classList.remove("pleine"); if (k === "tache") await attendre(300); v.style.clipPath = "inset(0px 0px 100%)"; await attendre(350); v.className = ""; if (etat === "vague") passer(""); occupe = false;
}

// --- La roue des jours ---
let jc = 6, jt = 6, jimage = 0, jla = -1;
function rendreJours() {
  const l = $("#d-tambour").children, rj = Math.min(235, R), b = zone().getBoundingClientRect(), milieu = b.top + parseFloat(zone().style.getPropertyValue("--milieu") || b.height * 0.47), place = Math.min(milieu - $("#d-jours .d-titre").getBoundingClientRect().bottom, $("#d-jours .d-valide").getBoundingClientRect().top - milieu), n = borner(Math.round(jc), 0, JOURS.length - 1);
  for (let i = 0; i < l.length; i++) { const k = i - jc, a = k * 34, r = a * Math.PI / 180, s = l[i].style; s.visibility = Math.abs(a) > 86 ? "hidden" : ""; s.opacity = borner(1 - Math.abs(k) * 0.62, 0.12, 1) * (Math.abs(k) < 0.5 ? 1 : dedans(a, l[i].offsetHeight, rj, place)); s.transform = `translate3d(0, calc(-50% + ${(rj * Math.sin(r)).toFixed(2)}px), ${(rj * Math.cos(r) - rj).toFixed(2)}px) rotateX(${(-a).toFixed(2)}deg)`; }
  if (n === jla) return; l[jla]?.classList.remove("la"); jla = n; l[n].classList.add("la");
  const dit = "Elle reviendra " + ecrire(LONGUE, dans(Date.now(), JOURS[n])); $("#d-jours-date").textContent = dit; const s = $("#d-tambour"); s.setAttribute("aria-valuenow", JOURS[n]); s.setAttribute("aria-valuetext", `${enJours(JOURS[n])}. ${dit}`);
}
function rouler(vers) { jt = borner(vers, 0, JOURS.length - 1); if (!jimage) jimage = requestAnimationFrame(function pas() { jimage = 0; jc += (jt - jc) * 0.18; if (Math.abs(jt - jc) < 0.002 || calme()) jc = jt; rendreJours(); if (jc !== jt) jimage = requestAnimationFrame(pas); }); }
function ouvrirJours(id) { idee = id; taire(); passer("jours"); jla = -1; for (const e of $("#d-tambour").children) e.classList.remove("la"); jc = 8.6; rendreJours(); rouler(6); }
function validerJours() { const id = idee, n = JOURS[Math.round(jt)]; passer(""); idee = null; reporter(id, n); }

// --- La loupe : les idées à voir, puis celles remises à plus tard ---
let projet = null, liste = "";
function dessinerRecherche(debut = false) {
  if (etat !== "chercher") return; const t = Date.now(), toutes = [...monde.idees.values()], l = [...aVoir(toutes, t), ...plusTard(toutes, t)], cle = (i) => projetDe(i.projet)?.id || "", presents = [...new Set(l.map(cle))];
  if (projet !== null && !presents.includes(projet)) projet = null;
  const puces = presents.length > 1 ? monde.projets.filter((p) => presents.includes(p.id)).map((p) => [p.id, p.nom]).concat(presents.includes("") ? [["", "Sans projet"]] : []) : [];
  const boutons = puces.map(([id, nom]) => `<button type="button" class="puce" data-projet="${h(id)}" aria-pressed="${id === projet}">${h(nom)}</button>`).join(""); if ($("#d-projets").innerHTML !== boutons) $("#d-projets").innerHTML = boutons;
  const trouvees = l.filter((i) => projet === null || cle(i) === projet).map((i) => [i, trouver(i.texte || nomIdee(i), $("#d-mot").value, nomProjet(i))]).filter(([, p]) => p);
  const html = trouvees.map(([i, p]) => `<button type="button" data-id="${h(i.id)}"><span class="mots">${morceaux(insecable(i.texte || nomIdee(i)), p).map(([m, oui]) => (oui ? `<mark>${h(m)}</mark>` : h(m))).join("")}</span><small>${h(nomProjet(i))}, ${h(i.attend > t ? retour(i, t) : age(i, t))}</small></button>`).join("") || `<p>${l.length ? "Aucune idée sur ce sujet." : "Pas encore d’idée."}</p>`;
  if (html !== liste) { liste = html; $("#d-trouvees").innerHTML = html; } if (debut) $("#d-trouvees").scrollTop = 0;
}
function ouvrirRecherche(clavier = true) { if (occupe || etat) return; taire(); projet = null; liste = ""; $("#d-mot").value = ""; passer("chercher"); dessinerRecherche(true); if (clavier) $("#d-mot").focus({ preventScroll: true }); }
function fermerRecherche() { $("#d-mot").blur(); passer(""); }
function toucherTrouvee(id) {
  const k = els.findIndex((el) => el.dataset.id === id); if (k < 0) { $("#d-mot").blur(); return liens.ouvrirFiche(id); }   // remise à plus tard : sa fiche s'ouvre, elle ne revient pas toute seule
  fermerRecherche(); allerA(k);
}
// Le clavier de l'iPhone recouvre la page sans la réduire : la liste s'arrête au-dessus.
function suivreClavier() { const v = window.visualViewport; if (!v) return; const f = () => zone().style.setProperty("--clavier", Math.max(0, Math.round(zone().getBoundingClientRect().bottom - v.offsetTop - v.height)) + "px"); v.addEventListener("resize", f); v.addEventListener("scroll", f); }

// --- Dessiner ---
export function dessinerDiscover() {
  if (!ici()) return void (etat || x || g ? ranger() : 0);
  const t = Date.now(), toutes = [...monde.idees.values()], file = aVoir(toutes, t), k = courante(file), vide = k < 0, charge = !monde.synchro && !monde.horsLigne && monde.session && !toutes.length;
  if (idee && !occupe && !active(idee)) ranger();
  garnir(file, k, t); if (!vide && !g && cur === cible && modulo(cur, file.length) !== k) allerA(k);   // une autre idée est demandée au centre (un geste annulé)
  $("#vu").hidden = !vide || charge; $("#gestes").hidden = $("#rouleau").hidden = vide; $("#d-fleches").hidden = file.length < 2;
  mesurer(); rendre(); marquer(); if (cur !== cible) tourner(cible); dessinerRecherche(); $("#loupe").disabled = !toutes.some((i) => i.etat === "active");
  if (vide && !charge) {
    const n = toutes.filter((i) => i.etat === "active").length, suite = prochaine(toutes, t);
    $("#vu-titre").textContent = n ? "Tout est trié." : "Pas encore d’idée."; $("#vu-suite").textContent = n ? phrase(`${n > 1 ? `${n} idées reviendront, la prochaine` : "Une idée reviendra"} ${retour(suite, t).replace("revient ", "")}`) : "Note la première : elle arrivera ici.";
    $("#vu-voir").hidden = !n; $("#vu-voir").textContent = n > 1 ? "Les voir" : "La voir"; $("#vu-noter").hidden = !!n;
  }
}

// --- Le doigt ---
let g = null;
function toucher(X, Y) {   // un simple toucher : l'idée du centre s'ouvre, une voisine vient au centre
  const vues = els.map((el, k) => [el, k]).filter(([el]) => el.vue && el.loin < 1.5 && Number(el.style.opacity) > 0.05).sort(([a], [b]) => b.classList.contains("la") - a.classList.contains("la"));
  const [el, k] = vues.find(([el]) => { const b = el.getBoundingClientRect(); return Y >= b.top - 10 && Y <= b.bottom + 10 && X >= b.left - 10 && X <= b.right; }) || []; if (!el) return;
  const i = el.children[3].getBoundingClientRect(); if (el.classList.contains("la") && el.hi && Y >= i.top && Y <= i.bottom && X >= i.left && X <= i.right) return agrandir(el.dataset.id, el.im.id);   // l'image s'agrandit, le reste ouvre la fiche
  if (el.classList.contains("la")) liens.ouvrirFiche(el.dataset.id); else allerA(k);
}
function brancherDoigt() {
  const s = zone(), dansJours = () => etat === "jours";
  s.addEventListener("pointerdown", (e) => {
    if (g || e.button > 0 || occupe || (etat && !dansJours()) || e.target.closest("button, #d-chercher, #vu") || !els.length) return;
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, t: e.timeStamp, vy: 0, base: cur, jbase: jc, axe: "", tenu: false, bougeait: Math.abs(cible - cur) > 0.05 };
    try { s.setPointerCapture(e.pointerId); } catch {}
    if (dansJours()) { jt = jc; return; } cible = cur;
    g.appui = setTimeout(() => { if (!g || g.axe) return; g.tenu = true; tenir(); }, APPUI);
  });
  s.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x0, dy = e.clientY - g.y0, dt = Math.max(1, e.timeStamp - g.t);
    if (g.tenu) return viser(e.clientX, e.clientY);
    g.vy = 0.6 * g.vy + 0.4 * (e.clientY - g.y1) / dt; g.x1 = e.clientX; g.y1 = e.clientY; g.t = e.timeStamp; if (!g.axe && Math.hypot(dx, dy) > PRISE) { g.axe = Math.abs(dx) > Math.abs(dy) ? "x" : "y"; clearTimeout(g.appui); if (g.axe === "x" && !dansJours()) { g.idee = ideeCourante(); citer(g.idee); tourner(Math.round(cur)); } }
    if (dansJours()) { jc = jt = borner(g.jbase - dy / 125, -0.3, JOURS.length - 0.7); return rendreJours(); }
    if (g.axe === "x") tirer(Math.max(-230, dx)); else if (g.axe === "y") { cur = cible = g.base - dy / TOUR; if (els.length < 3) cur = cible = borner(cur, -0.35, els.length - 0.65); rendre(); if (els[modulo(Math.round(cur), els.length)].dataset.id !== ui.courante) marquer(); }
  });
  const fin = (e) => {
    if (!g || e.pointerId !== g.id) return; const d = g, annule = e.type === "pointercancel"; g = null; clearTimeout(d.appui); const dx = e.clientX - d.x0, vy = e.timeStamp - d.t > 90 ? 0 : d.vy;
    if (d.tenu) return void (sur && !annule ? choisirTenu() : lacher());
    if (dansJours()) return d.axe || annule ? rouler(Math.round(jc - borner(vy, -3, 3) * 0.7)) : toucherJour(e.clientY);
    if (d.axe === "x") { const id = d.idee, oui = !annule && active(id); if (oui && dx > TACHE) versTache(id); else if (oui && dx < -PLUS_TARD) ouvrirCases(id); else glisser(0, 240); }
    else if (d.axe === "y" || d.bougeait || annule) tourner(Math.round(cur - (annule ? 0 : vy * 1.6))); else { tourner(Math.round(cur)); toucher(e.clientX, e.clientY); }
  };
  s.addEventListener("pointerup", fin); s.addEventListener("pointercancel", fin);
  // L'iPhone garde pour lui l'appui long (loupe, sélection, menu) et le bord gauche (page précédente) : on les lui prend, ici seulement.
  let bord = null;
  for (const z of [s, $(".idees-haut")]) {
    z.addEventListener("touchstart", (e) => { bord = null; if (e.target.closest("#d-chercher") || $("#toutes").hidden === false) return; const b = e.target.closest("button"); if (!b) return e.preventDefault(); if (e.touches[0].clientX < BORD) { e.preventDefault(); bord = { b, x: e.touches[0].clientX, y: e.touches[0].clientY }; } }, { passive: false });
    z.addEventListener("touchend", (e) => { const b = bord, p = e.changedTouches[0]; bord = null; if (b && Math.hypot(p.clientX - b.x, p.clientY - b.y) < 10) b.b.click(); });   // un vrai toucher, pas le geste « page précédente »
    z.addEventListener("touchcancel", () => { bord = null; });
  }
  s.addEventListener("contextmenu", (e) => { if (!e.target.closest("input")) e.preventDefault(); });
  // Souris et pavé tactile d'un ordinateur
  let molette = 0;
  s.addEventListener("wheel", (e) => {
    if (e.target.closest("#d-chercher") || !els.length) return; e.preventDefault(); if (occupe || (etat && !dansJours())) return; clearTimeout(molette);
    if (dansJours()) { rouler(jt + e.deltaY / 200); molette = setTimeout(() => rouler(Math.round(jt)), 120); } else { tourner(cible + e.deltaY / 260); molette = setTimeout(() => tourner(Math.round(cible)), 120); }
  }, { passive: false });
  s.addEventListener("click", (e) => { if (e.detail === 0 && e.target.closest(".idee.la")) liens.ouvrirFiche(ui.courante); });   // VoiceOver
}
function toucherJour(Y) { const l = [...$("#d-tambour").children], k = l.findIndex((el, i) => Math.abs(i - jc) < 2 && Y >= el.getBoundingClientRect().top && Y <= el.getBoundingClientRect().bottom); rouler(k < 0 ? Math.round(jc) : k); }

// Au clavier d'un ordinateur : les flèches font ce que fait le doigt. Rend vrai si la touche a servi.
export function toucheDiscover(e) {
  if (!ici() || modale() || occupe || e.metaKey || e.ctrlKey || e.altKey) return false; const n = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (etat && e.key === "Escape") { const de = etat; if (de === "chercher") fermerRecherche(); else if (de === "cases") fermerCases(); else if (de === "jours") { passer(""); idee = null; } (de === "chercher" ? $("#loupe") : $("#g-plus-tard")).focus(); return true; }
  if (etat === "jours") { if (n) { rouler(Math.round(jt) + n); return true; } if (e.key === "Enter" && e.target.id === "d-tambour") { validerJours(); return true; } return false; }
  if (etat || !els.length || /INPUT|TEXTAREA/.test(e.target.tagName || "")) return false;
  if (e.target.closest?.("[role=tablist]") && !n) return false;
  if (n) suivante(n); else if (e.key === "ArrowRight") versTache(ideeCourante()); else if (e.key === "ArrowLeft") { ouvrirCases(ideeCourante()); $("#d-cases .n").focus({ preventScroll: true }); } else if (((e.key === "Enter" || e.key === " ") && e.target.matches?.(".idee.la")) || (ordi() && e.key === "Enter" && e.target === document.body)) liens.ouvrirFiche(ui.courante);
  else if (ordi() && (e.key === "Delete" || e.key === "Backspace")) supprimer(ideeCourante()); else return false;
  return true;
}

export function brancherDiscover() {
  $("#d-tambour").innerHTML = JOURS.map((n) => `<p>${n}<small>${n > 1 ? "jours" : "jour"}</small></p>`).join("");
  passer(""); poserCases(100, false); brancherDoigt(); suivreClavier();
  // La barre du bas : les mêmes issues que les gestes
  $("#en-tache").addEventListener("click", async () => { const id = ideeCourante(); if (!id || occupe || etat) return; occupe = true; await glisser(TACHE + 15, 260); versTache(id); });
  $("#g-plus-tard").addEventListener("click", async () => { const id = ideeCourante(); if (!id || occupe || etat) return; occupe = true; citer(id); await glisser(-120, 200); occupe = false; if (active(id) && ici()) ouvrirCases(id); else tirer(0); });
  $("#g-supprimer").addEventListener("click", () => { const id = ideeCourante(); if (id && !occupe && !etat) supprimer(id); });
  $("#idee-avant").addEventListener("click", () => suivante(-1)); $("#idee-apres").addEventListener("click", () => suivante(1));
  // Les cases et la roue
  for (const b of $$("#d-cases .n")) b.addEventListener("click", () => choisirCase(b));
  $("#d-cases-non").addEventListener("click", () => { if (!occupe) fermerCases(); });
  $("#d-choisir").addEventListener("click", () => { if (occupe) return; const id = idee; fermerCases(); ouvrirJours(id); });
  $("#d-jours-non").addEventListener("click", () => { passer(""); idee = null; }); $("#d-jours-ok").addEventListener("click", validerJours);
  // La loupe
  $("#loupe").addEventListener("click", () => ouvrirRecherche()); $("#d-fermer").addEventListener("click", fermerRecherche); $("#vu-voir").addEventListener("click", () => ouvrirRecherche(false));
  $("#d-mot").addEventListener("input", () => dessinerRecherche(true)); $("#d-mot").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) e.target.blur(); });
  $("#d-projets").addEventListener("click", (e) => { const b = e.target.closest("[data-projet]"); if (b) { projet = projet === b.dataset.projet ? null : b.dataset.projet; dessinerRecherche(true); } });
  $("#d-trouvees").addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) toucherTrouvee(b.dataset.id); });
  $("#d-trouvees").addEventListener("touchmove", () => { if (document.activeElement === $("#d-mot")) $("#d-mot").blur(); }, { passive: true });   // faire défiler range le clavier
  new ResizeObserver(() => { if (ici()) { mesurer(); rendre(); if (etat === "jours") rendreJours(); } }).observe(zone());
  document.fonts?.ready.then(() => { mesure = ""; liens.dessiner?.(); });
}
