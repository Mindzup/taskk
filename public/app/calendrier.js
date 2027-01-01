// À venir : un calendrier en trois vues, Jour, Semaine, Mois (la dernière choisie est gardée dans le téléphone).
// Jour et Semaine : la grille des heures, les tâches sans heure au-dessus (« Journée »), le trait de l'heure qu'il est. Sur un iPhone, la
// semaine montre trois jours à la fois, les autres en glissant. Mois : une grille de repères sur un iPhone (la liste jour par jour est
// dessous, voir vues-taches.js), une grande grille avec les titres sur un écran large.
// Toucher un créneau vide ajoute une tâche à cette heure ; toucher une tâche l'ouvre ; la porter change son heure ou son jour ; tirer son
// bas change sa durée. Au doigt, on ne porte une tâche qu'après un appui long : faire défiler ne déplace jamais rien. Chaque changement
// s'annule. Les prochaines fois d'une tâche répétée sont en pointillé : ce ne sont pas encore des tâches, on ne les porte pas.
import { heureLocale, jourLocal, plus } from "./regles.js";
import { casesMois, cotes, creneau, heureDe, jourSemaine, libelleCreneau, libelleDuree, libelleHeure, libelleJour, lundiDe, minutesDe, vueCalendrier } from "./taches.js";
import { agir, monde } from "./base.js";
import { $, $$, ANNULER, calme, dire, h, liens, modale, retenir, ui } from "./ui.js";
import { ENTETE_SEMAINE, casesDuMois, charge, decaler, nomMois } from "./planifier.js";
import { cloche, rappelDit } from "./rappeler.js";
import { blocRdv, creneauRdv, joursRdv, puceRdv, rdvEntre } from "./agendas.js";

const VUES = ["jour", "semaine", "mois"], COURTS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"], MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const large = () => matchMedia("(min-width: 760px)").matches;
const zone = () => $("#cal");
const defile = () => $(".cal-defile", zone());
const quantieme = (jour) => { const j = Number(jour.slice(8)); return j === 1 ? "1er" : String(j); };
ui.cal = { vue: "jour", jour: null, entiers: false };   // jour : le jour montré (null = aujourd'hui) ; entiers : la zone « Journée » dépliée
try { const v = localStorage.getItem("cal"); if (VUES.includes(v)) ui.cal.vue = v; } catch {}

export const ancre = () => ui.cal.jour || jourLocal();
// Ce que l'écran d'À venir montre : la vue, et si la liste jour par jour l'accompagne (le mois, sur un iPhone).
export const etatCalendrier = () => ({ vue: ui.cal.vue, liste: ui.cal.vue === "mois" && !large() });
export function periode() {
  const a = ancre(), v = ui.cal.vue;
  if (v === "jour") return [a, a];
  if (v === "semaine") return [lundiDe(a), plus(lundiDe(a), 6)];
  const c = casesMois(a.slice(0, 7)); return [c[0], c[c.length - 1]];
}
const contientAuj = () => { const a = ancre(), auj = jourLocal(), v = ui.cal.vue; return v === "jour" ? a === auj : v === "semaine" ? lundiDe(a) === lundiDe(auj) : a.slice(0, 7) === auj.slice(0, 7); };
// La ligne grise sous « À venir » : « Jeudi 31 décembre », « 28 déc. – 3 janv. », « Décembre 2026 ».
export function titrePeriode() {
  const a = ancre(), v = ui.cal.vue, etroit = matchMedia("(max-width: 429px)").matches;
  if (v === "jour") { const nom = JOURS[jourSemaine(a) - 1]; return `${etroit ? nom.slice(0, 3) + "." : nom} ${quantieme(a)} ${etroit ? MOIS_COURTS[Number(a.slice(5, 7)) - 1] : MOIS[Number(a.slice(5, 7)) - 1]}`; }
  if (v === "mois") return nomMois(a.slice(0, 7));
  const l = lundiDe(a), d = plus(l, 6), mois = (j) => MOIS_COURTS[Number(j.slice(5, 7)) - 1];
  return `${quantieme(l)}${l.slice(0, 7) === d.slice(0, 7) ? "" : " " + mois(l)} – ${quantieme(d)} ${mois(d)}`;
}
const faites = () => !!ui.options.avenir?.faites;

// --- Dessin ---
const marque = (x) => (x.faite ? "✓ " : "") + (x.t.priorite === 1 && !x.faite ? '<i class="pri">P1</i>' : "");
const classes = (x) => (x.fois ? " fois" : "") + (x.faite ? " faite" : "") + (x.t.priorite === 1 && !x.faite && !x.fois ? " p1" : "");
const rappel = (x) => (x.faite ? "" : rappelDit(x.fois ? { ...x.t, jour: x.jour } : x.t));
const dit = (x, auj) => h(`${x.t.titre}, ${libelleJour(x.jour, auj).toLowerCase()}${x.t.heure ? " " + libelleCreneau(x.t.heure, x.t.duree) : ""}${x.fois ? ", prochaine fois" : ""}${rappel(x) ? ", " + rappel(x) : ""}${x.faite ? ", terminée" : ""}`);
const portable = (x) => (x.fois || x.faite ? "" : " data-porte");
const sonnette = (x) => (x.faite || x.fois ? "" : cloche(x.t));   // en haut à droite, si la case est assez large (style.css)
const chip = (x, auj, heure = false) => `<button type="button" class="cal-chip${classes(x)}" data-id="${x.t.id}" data-jour="${x.jour}"${portable(x)} aria-label="${dit(x, auj)}"><b>${marque(x)}${heure && x.t.heure ? `<span>${libelleHeure(x.t.heure)}</span>` : ""}${h(x.t.titre)}</b>${sonnette(x)}</button>`;
function bloc(x, c, p, auj) {
  const duree = c.fin - c.debut;
  return `<button type="button" class="cal-bloc${classes(x)}${duree >= 60 ? " haut-2" : ""}${p.sur > 1 ? " etroit" : ""}" data-id="${x.t.id}" data-jour="${x.jour}" data-d="${c.debut}" data-f="${c.fin}" data-x="${p.x}" data-sur="${p.sur}"${portable(x)} aria-label="${dit(x, auj)}"><b>${marque(x)}${h(x.t.titre)}</b>${sonnette(x)}${duree >= 45 ? `<span>${libelleHeure(x.t.heure)} – ${libelleHeure(heureDe(c.fin))}</span>` : ""}${x.fois || x.faite ? "" : '<i class="etire"></i>'}</button>`;
}
function placer(b) {
  const d = Number(b.dataset.d), f = Number(b.dataset.f), x = Number(b.dataset.x || 0), sur = Number(b.dataset.sur || 1), s = b.style;
  s.top = `calc(${d / 60} * var(--h))`; s.height = `calc(${(f - d) / 60} * var(--h) - 2px)`; s.setProperty("--x", String(x / sur)); s.setProperty("--l", String(1 / sur));
}
const maxEntiers = () => (innerHeight < 620 ? 2 : 3);   // « Journée » laisse la place à la grille
function grille(jours, tete) {
  const auj = jourLocal(), vue = vueCalendrier(monde.taches, jours[0], jours[jours.length - 1], { faites: faites() }), rdvs = rdvEntre(jours[0], jours[jours.length - 1]);
  let tetes = "", entiers = "", corps = "", vide = true; const maxi = maxEntiers();
  for (const jour of jours) {
    const l = vue.get(jour) || [], r = rdvs.get(jour) || [], sans = [...l.filter((x) => !x.t.heure).map((x) => chip(x, auj)), ...r.filter((v) => v.entier).map((v) => puceRdv(v))], avec = l.filter((x) => x.t.heure), poses = r.filter((v) => !v.entier), vus = ui.cal.entiers || sans.length <= maxi ? sans : sans.slice(0, maxi - 1);
    if (sans.length) vide = false;
    tetes += `<button type="button" class="cal-j${jour === auj ? " auj" : jour < auj ? " passe" : ""}" data-role="jour" data-jour="${jour}" aria-label="${h(libelleJour(jour, auj))}, ouvrir le jour"><small>${COURTS[jourSemaine(jour) - 1]}</small><b>${Number(jour.slice(8))}</b></button>`;
    entiers += `<div class="cal-col" data-entier data-jour="${jour}" role="group" aria-label="Toute la journée, ${h(libelleJour(jour, auj).toLowerCase())}">${vus.join("")}${sans.length > vus.length ? `<button type="button" class="cal-autres" data-role="autres">${sans.length - vus.length} autres</button>` : ui.cal.entiers && sans.length > maxi ? '<button type="button" class="cal-autres" data-role="autres">Réduire</button>' : ""}</div>`;
    const n = avec.length, cr = [...avec.map((x) => creneau(x.t)), ...poses.map(creneauRdv)], pos = cotes(cr);
    corps += `<div class="cal-col" data-col data-jour="${jour}" role="group" aria-label="${h(libelleJour(jour, auj))}">${avec.map((x, k) => bloc(x, cr[k], pos[k], auj)).join("")}${poses.map((v, k) => blocRdv(v, cr[n + k], pos[n + k])).join("")}${jour === auj ? '<i class="cal-la"></i>' : ""}</div>`;
  }
  const echelle = Array.from({ length: 23 }, (_, k) => `<span data-h="${k + 1}">${k + 1}:00</span>`).join("") + '<span class="la" hidden></span>';
  return `<div class="cal-defile"><div class="cal-haut">${tete ? `<div class="cal-rang cal-tete"><i class="cal-coin"></i>${tetes}</div>` : ""}<div class="cal-rang cal-entier${vide ? " vide" : ""}"><div class="cal-coin"><span>Journée</span></div>${entiers}</div></div><div class="cal-rang cal-corps"><div class="cal-ech" aria-hidden="true">${echelle}</div>${corps}</div></div>`;
}
// Le jour, sur un iPhone : la semaine en bande au-dessus de la grille, pour passer d'un jour à l'autre.
function bande(a) {
  const auj = jourLocal(), points = charge(), l = lundiDe(a), rdv = joursRdv(l, plus(l, 6));
  return `<div class="grille" role="group" aria-label="Jours de la semaine">${Array.from({ length: 7 }, (_, k) => { const jour = plus(l, k), c = points.get(jour) || 0;
    return `<button type="button" data-jour="${jour}" class="${jour === auj ? "auj" : jour < auj ? "passe" : ""}${c ? " charge" : rdv.has(jour) ? " rdv" : ""}"${c ? ` data-c="${Math.min(c, 3)}"` : ""} aria-pressed="${jour === a}" aria-label="${h(libelleJour(jour, auj))}${c ? `, ${c} tâche${c > 1 ? "s" : ""}` : ""}${rdv.has(jour) ? ", rendez-vous" : ""}"><small>${"LMMJVSD"[k]}</small><b>${Number(jour.slice(8))}</b></button>`; }).join("")}</div>`;
}
const moisEtroit = (a) => `<div class="grille" role="group" aria-label="Jours du mois">${ENTETE_SEMAINE}${casesDuMois(a.slice(0, 7), { choisi: a, auj: jourLocal(), points: charge(), rdv: joursRdv(a.slice(0, 7) + "-01", plus(decaler(a.slice(0, 7), 1) + "-01", -1)) })}</div>`;
function moisLarge(a, max) {
  const mois = a.slice(0, 7), auj = jourLocal(), cases = casesMois(mois), vue = vueCalendrier(monde.taches, cases[0], cases[cases.length - 1], { faites: faites() }), rdvs = rdvEntre(cases[0], cases[cases.length - 1]);
  return `<div class="cal-mois" data-rangs="${cases.length / 7}">${COURTS.map((n) => `<small>${n}</small>`).join("")}${cases.map((jour) => {
    const r = rdvs.get(jour) || [], l = [...(vue.get(jour) || []).map((x) => [x.t.heure || "99", chip(x, auj, true)]), ...r.map((v) => [v.entier ? "99" : v.heure, puceRdv(v, true), 1])]; if (r.length) l.sort((x, y) => x[0].localeCompare(y[0]));   // par heure, puis le reste ; sans rendez-vous, l'ordre des tâches ne bouge pas
    const serres = l.length > max && new Set([...l.filter((x) => !x[2]), ...l.filter((x) => x[2])].slice(0, max - 1)), vus = (serres ? l.filter((x) => serres.has(x)) : l).map((x) => x[1]),   // trop plein : les tâches d'abord
      hors = jour.slice(0, 7) !== mois, n = Number(jour.slice(8));
    return `<div class="cal-case${jour === auj ? " auj" : ""}${hors ? " hors" : jour < auj ? " passe" : ""}" data-case data-jour="${jour}"><button type="button" class="cal-n" data-role="jour" data-jour="${jour}" aria-label="${h(libelleJour(jour, auj))}, ouvrir le jour">${n === 1 ? `1er ${MOIS_COURTS[Number(jour.slice(5, 7)) - 1]}` : n}</button>${vus.join("")}${l.length > vus.length ? `<button type="button" class="cal-autres" data-role="jour" data-jour="${jour}">${l.length - vus.length} autres</button>` : ""}</div>`;
  }).join("")}</div>`;
}

let derniere = "", glisse = 0, parCase = 1;
export function dessinerCalendrier() {
  const z = zone(), v = ui.cal.vue, gd = large(), a = ancre(), [du] = periode(), cle = `${v}|${gd}|${du}`, d = defile(), haut = d?.scrollTop || 0, gauche = d?.scrollLeft || 0;
  for (const b of $$("#cal-vues button")) b.setAttribute("aria-selected", String(b.dataset.cal === v));
  $("#cal-auj").classList.toggle("cache", contientAuj() && !(v === "mois" && !gd && a !== jourLocal()));   // sous le mois, la liste part du jour choisi : « Aujourd'hui » y ramène
  if (porte?.mode) return;   // une tâche est portée : on redessine quand elle est posée
  const trois = v === "semaine" && !gd, jours = v === "jour" ? [a] : Array.from({ length: 7 }, (_, k) => plus(lundiDe(a), k));
  z.className = "cal" + (trois ? " trois" : "") + (v === "mois" ? " en-mois" : "");
  z.style.setProperty("--n", String(v === "jour" ? 1 : 7));
  if (v === "mois" && gd) { z.innerHTML = moisLarge(a, 1); parCase = Math.max(1, Math.floor(($(".cal-case", z).clientHeight - 38) / 24)); }   // autant de tâches par case que la fenêtre le permet
  z.innerHTML = v === "mois" ? (gd ? moisLarge(a, parCase) : moisEtroit(a)) : (v === "jour" && !gd ? bande(a) : "") + grille(jours, v === "semaine");
  if (trois) z.style.setProperty("--col", `${Math.floor((z.clientWidth - 50 - 6) / 3)}px`); else z.style.removeProperty("--col");
  for (const b of $$(".cal-bloc", z)) placer(b);
  for (const s of $$(".cal-ech span[data-h]", z)) s.style.top = `calc(${s.dataset.h} * var(--h))`;
  maintenant();
  const nd = defile();
  if (cle !== derniere) { derniere = cle; caler(); if (glisse && !calme()) { z.style.setProperty("--de", glisse + "px"); z.classList.remove("entre"); void z.offsetWidth; z.classList.add("entre"); } glisse = 0; }
  else if (nd) { nd.scrollTop = haut; nd.scrollLeft = gauche; }
}
// Le trait de l'heure qu'il est, et l'heure écrite dans la marge.
function maintenant() {
  const trait = $(".cal-la", zone()), la = $(".cal-ech .la", zone()); if (!la) return;
  const mn = minutesDe(heureLocale()), hpx = la.parentElement.offsetHeight / 24;
  for (const s of $$(".cal-ech span[data-h]", zone())) s.classList.toggle("pres", !!trait && Math.abs(Number(s.dataset.h) * 60 - mn) * hpx < 15 * 60);   // les deux heures se toucheraient
  la.hidden = !trait; if (!trait) return;
  trait.style.top = la.style.top = `calc(${mn / 60} * var(--h))`; la.textContent = libelleHeure(heureLocale());
  for (const b of $$(".cal-bloc", trait.parentElement)) degager(b, Number(b.dataset.d) <= mn && mn < Number(b.dataset.f) ? (mn - Number(b.dataset.d)) / 60 * hpx : -1);
}
// La tâche que le trait traverse : le trait reste entier, ce sont ses mots qui s'écartent. Dessous s'il y a la place, sinon dessus sans
// l'horaire ; quelques minutes par demi-heure, aucune place : le trait passe alors derrière le titre.
function degager(b, y) {
  b.classList.remove("coupe", "sans-heure"); b.style.paddingTop = ""; if (y < 0) return;
  const titre = $("b", b).offsetHeight, tout = titre + ($("span", b)?.offsetHeight || 0), haut = b.offsetHeight;
  if (y >= 3 + tout + 1) return;
  if (haut - y - 5 >= tout) b.style.paddingTop = y + 3 + "px"; else if (y >= 3 + titre + 1) b.classList.add("sans-heure"); else b.classList.add("coupe");
}
// À l'ouverture d'une période : l'heure qu'il est si elle contient aujourd'hui, sinon la première tâche, sinon le matin.
function caler() {
  const d = defile(); if (!d) return;
  const hpx = $(".cal-corps", d).offsetHeight / 24, debuts = $$(".cal-bloc", d).map((b) => Number(b.dataset.d));
  const mn = contientAuj() ? minutesDe(heureLocale()) - 60 : debuts.length ? Math.min(...debuts) - 30 : 7 * 60;
  d.scrollTop = Math.floor(Math.max(0, mn) / 60) * hpx - 12;   // calée sur une heure entière : son nom n'est pas coupé
  if (zone().classList.contains("trois")) { const col = $(`.cal-corps [data-col][data-jour="${ancre()}"]`, d); d.scrollLeft = col ? col.offsetLeft - $(".cal-ech", d).offsetWidth : 0; }
}

// --- Changer de période, de jour, de vue ---
function aller(jour, sens = 0) { ui.cal.jour = jour === jourLocal() ? null : jour; glisse = sens * 14; liens.dessinerTaches?.(); }
function pas(n) {
  const a = ancre(), v = ui.cal.vue, auj = jourLocal();
  let j = v === "jour" ? plus(a, n) : v === "semaine" ? plus(lundiDe(a), 7 * n) : decaler(a.slice(0, 7), n) + "-01";
  if ((v === "semaine" && lundiDe(j) === lundiDe(auj)) || (v === "mois" && j.slice(0, 7) === auj.slice(0, 7))) j = auj;
  aller(j, n);
}
function choisirVue(v) { if (!VUES.includes(v)) return; ui.cal.vue = v; ui.cal.entiers = false; try { localStorage.setItem("cal", v); } catch {} liens.dessinerTaches?.(); }
export function calendrierAuj() { ui.cal.jour = null; ui.cal.entiers = false; derniere = ""; }

// --- Porter une tâche (changer son heure ou son jour), tirer son bas (changer sa durée) ---
let porte = null, avale = 0;
export const calOccupe = () => !!porte?.mode;
const quart = (mn) => Math.round(mn / 15) * 15;
function lacher() {
  const p = porte; porte = null; if (!p) return; clearTimeout(p.minuterie); clearInterval(p.boucle);
  p.el.classList.remove("porte", "tire"); p.fantome?.remove(); for (const c of $$(".cible", zone())) c.classList.remove("cible");
  try { zone().releasePointerCapture(p.pid); } catch {}
}
function commencer() {
  const p = porte; if (!p || p.mode) return; if (!p.el.isConnected) return lacher();
  const t = monde.taches.get(p.id); if (!t) return lacher();
  avale = Date.now() + 500; p.mode = p.etire ? "etire" : "porte"; p.debut = t.heure ? minutesDe(t.heure) : null; p.duree = t.heure ? creneau(t).fin - creneau(t).debut : 30; p.cible = null;
  const cadre = p.el.getBoundingClientRect(); p.prise = p.el.classList.contains("cal-bloc") ? p.y0 - cadre.top : 12; p.bas = cadre.bottom + 2 - p.y0;   // où la tâche est tenue : elle ne saute pas sous le doigt
  try { zone().setPointerCapture(p.pid); } catch {}
  if (p.mode === "porte") { p.el.classList.add("porte"); p.fantome = document.createElement("div"); p.fantome.className = "cal-bloc fantome"; p.fantome.innerHTML = `<b>${h(t.titre)}</b><span></span>`; }
  else p.el.classList.add("tire");
  p.boucle = setInterval(() => { const d = defile(); if (porte === p && d && p.x !== undefined && bord(d, p.y)) suivre(p.x, p.y); }, 30);
}
// Tenue près du haut ou du bas de la grille, la tâche la fait défiler, même sans bouger.
function bord(d, y) { const r = d.getBoundingClientRect(), haut = $(".cal-haut", d)?.getBoundingClientRect().bottom ?? r.top; return y > r.bottom - 64 ? 9 : y >= haut && y < haut + 44 ? -9 : 0; }
function suivre(x, y) {
  const p = porte, d = defile(), b = d && bord(d, y); p.x = x; p.y = y;
  if (b) d.scrollTop += b;
  if (p.mode === "etire") {
    const col = p.el.parentElement, r = col.getBoundingClientRect(), fin = quart(((y + p.bas - r.top) / r.height) * 1440);
    p.duree = Math.max(15, Math.min(1440 - p.debut, fin - p.debut)); p.el.dataset.f = String(p.debut + p.duree); placer(p.el);
    const s = $("span", p.el); if (s) s.textContent = `${libelleHeure(heureDe(p.debut))} – ${libelleHeure(heureDe(p.debut + p.duree))}`;
    return;
  }
  for (const c of $$(".cible", zone())) c.classList.remove("cible");
  // Ce qui est vraiment sous le doigt : « Journée » reste devant la grille quand elle défile dessous.
  const sur = document.elementsFromPoint(x, y).find((n) => n.matches?.("[data-col], [data-entier], [data-case], .cal-haut")), col = sur?.matches("[data-col]") ? sur : null, autre = sur?.matches("[data-entier], [data-case]") ? sur : null;
  if (col) {
    const r = col.getBoundingClientRect(), mn = Math.max(0, Math.min(1440 - 15, quart(((y - p.prise - r.top) / r.height) * 1440))), duree = Math.min(p.duree, 1440 - mn);
    p.cible = { jour: col.dataset.jour, heure: heureDe(mn) }; if (p.fantome.parentElement !== col) col.append(p.fantome);
    p.fantome.dataset.d = String(mn); p.fantome.dataset.f = String(mn + duree); placer(p.fantome); $("span", p.fantome).textContent = libelleHeure(heureDe(mn));
  } else if (autre) { p.cible = { jour: autre.dataset.jour, heure: autre.matches("[data-case]") ? monde.taches.get(p.id)?.heure || null : null }; p.fantome.remove(); autre.classList.add("cible"); }
  else { p.cible = null; p.fantome.remove(); }
}
function poser() {
  const p = porte, t = p && monde.taches.get(p.id), auj = jourLocal(); if (!p) return; const { mode, cible, duree } = p; lacher(); avale = Date.now() + 500;
  if (t && mode === "etire") {
    if (duree !== t.duree) { retenir(agir("t.modifier", t.id, { champs: { duree } })); dire(`Durée : ${libelleDuree(duree)}`, { actions: [ANNULER] }); }
  } else if (t && cible && (cible.jour !== t.jour || cible.heure !== t.heure)) {
    const champs = {}; if (cible.jour !== t.jour) champs.jour = cible.jour; if (cible.heure !== t.heure) champs.heure = cible.heure;
    retenir(agir("t.modifier", t.id, { champs }));
    dire(`Déplacée : ${[cible.jour !== t.jour ? libelleJour(cible.jour, auj).toLowerCase() : "", cible.heure ? libelleHeure(cible.heure) : "sans heure"].filter(Boolean).join(" ")}`, { actions: [ANNULER] });
  }
  liens.dessinerTaches?.();
}

export function brancherCalendrier() {
  const z = zone();
  $("#cal-vues").addEventListener("click", (e) => { const b = e.target.closest("[data-cal]"); if (b) choisirVue(b.dataset.cal); });
  $("#cal-avant").addEventListener("click", () => pas(-1)); $("#cal-apres").addEventListener("click", () => pas(1));
  $("#cal-auj").addEventListener("click", () => { calendrierAuj(); liens.dessinerTaches?.(); });
  z.addEventListener("click", (e) => {
    if (Date.now() < avale) return;
    const b = e.target.closest("button"), role = b?.dataset.role;
    if (role === "autres") { ui.cal.entiers = !ui.cal.entiers; return liens.dessinerTaches?.(); }
    if (role === "jour") { ui.cal.vue = "jour"; try { localStorage.setItem("cal", "jour"); } catch {} return aller(b.dataset.jour); }
    if (b?.dataset.id) return liens.ouvrirTache?.(b.dataset.id);
    if (b?.dataset.jour) return aller(b.dataset.jour);   // un jour de la bande ou de la grille du mois
    if (b) return;
    const col = e.target.closest("[data-col]"), autre = e.target.closest("[data-entier], [data-case]");
    if (col) { const r = col.getBoundingClientRect(), mn = Math.max(0, Math.min(1410, Math.floor((((e.clientY - r.top) / r.height) * 1440) / 30) * 30)); return liens.ouvrirAjout?.("tache", { jour: col.dataset.jour, heure: heureDe(mn) }); }
    // Le doigt posé entre deux tâches de « Journée » vise la plus proche, pas le vide.
    const pres = autre?.matches("[data-entier]") && $$("button", autre).find((n) => { const r = n.getBoundingClientRect(); return e.clientY > r.top - 5 && e.clientY < r.bottom + 5; }); if (pres) return pres.click();
    if (autre) liens.ouvrirAjout?.("tache", { jour: autre.dataset.jour });
  });
  // Porter : à la souris, dès que la tâche bouge ; au doigt, après un appui long (sinon le doigt fait défiler).
  z.addEventListener("pointerdown", (e) => {
    lacher(); const el = e.target.closest("[data-porte]"); if (!el || e.button > 0) return;
    porte = { el, id: el.dataset.id, x0: e.clientX, y0: e.clientY, pid: e.pointerId, tactile: e.pointerType !== "mouse", mode: null, etire: !!e.target.closest(".etire") || (e.pointerType !== "mouse" && el.classList.contains("cal-bloc") && el.offsetHeight >= 44 && e.clientY > el.getBoundingClientRect().bottom - 14) };
    if (porte.tactile) porte.minuterie = setTimeout(commencer, 420);
  });
  z.addEventListener("pointermove", (e) => {
    const p = porte; if (!p || e.pointerId !== p.pid) return; const loin = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
    if (!p.mode) { if (p.tactile) { if (loin > 9) lacher(); return; } if (loin < 5) return; commencer(); if (!porte?.mode) return; }
    suivre(e.clientX, e.clientY);
  });
  z.addEventListener("pointerup", () => { if (porte?.mode) poser(); else lacher(); });
  z.addEventListener("pointercancel", () => { const mode = porte?.mode; lacher(); if (mode) liens.dessinerTaches?.(); });
  z.addEventListener("touchmove", (e) => { if (porte?.mode) e.preventDefault(); }, { passive: false });   // une tâche portée : la grille ne défile pas sous le doigt
  z.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-porte]")) e.preventDefault(); });
  // Glisser de côté change de période (jour, semaine, mois). Sur la semaine d'un iPhone, qui défile déjà de côté : seulement une fois au bord.
  let touche = null;
  z.addEventListener("touchstart", (e) => { const d = defile(); touche = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), g: d ? d.scrollLeft : 0, max: d ? d.scrollWidth - d.clientWidth : 0 } : null; }, { passive: true });
  z.addEventListener("touchend", (e) => {
    const s = touche; touche = null; if (!s || porte?.mode || Date.now() < avale) return;
    const p = e.changedTouches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (Date.now() - s.t > 700 || Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    if (s.max > 4 && (dx > 0 ? s.g > 2 : s.g < s.max - 2)) return;
    pas(dx < 0 ? 1 : -1);
  }, { passive: true });
  // Flèches du clavier, sur un ordinateur.
  document.addEventListener("keydown", (e) => {
    if (ui.ecran !== "taches" || ui.tvue !== "avenir" || ui.pile.length || ui.selection || modale() || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowLeft") pas(-1); else if (e.key === "ArrowRight") pas(1);
  });
  setInterval(() => { if (!zone().hidden && document.visibilityState === "visible") maintenant(); }, 30000);
  let largeur = large();
  addEventListener("resize", () => { if (zone().hidden) return; if (large() !== largeur) { largeur = large(); derniere = ""; } liens.dessinerTaches?.(); });
}
