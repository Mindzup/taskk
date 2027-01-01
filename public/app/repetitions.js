// Les répétitions d'une tâche : règles communes au téléphone et au serveur, sans rien d'autre. La forme d'une règle, sa date suivante,
// sa fin, sa phrase en français et les propositions en un toucher. La lecture d'une phrase tapée ou dictée est dans taches.js.
import { ecart, jourLocal, plus } from "./regles.js";

// --- Jours ---
export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
export const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const COURTS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const parties = (jour) => jour.split("-").map(Number);
export const finDuMois = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();   // m de 1 à 12
// Un jour qui n'existe pas (31 avril, 29 février) devient le dernier jour du mois.
export const faire = (a, m, j) => `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(j, finDuMois(a, m))).padStart(2, "0")}`;
export const plusMois = (a, m, n) => { const k = a * 12 + (m - 1) + n; return [Math.floor(k / 12), (k % 12) + 1]; };
export const jourSemaine = (jour) => ((new Date(jour + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;   // 1 = lundi … 7 = dimanche
export const jourCourt = (jour) => { const [, m, j] = parties(jour); return `${COURTS[jourSemaine(jour) - 1]} ${j === 1 ? "1er" : j} ${MOIS_COURTS[m - 1]}`; };   // « jeu. 31 déc. »
export const jourValide = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z")) && new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
const semaine = (jour) => Math.floor(ecart("2001-01-01", jour) / 7);   // le 1er janvier 2001 est un lundi

// --- La règle ---
// { u: "j" | "s" | "m" | "a" (jour, semaine, mois, an), n: tous les n,
//   js: jours de la semaine (u = s),
//   dans le mois (u = m, et u = a avec `mo`, le mois) : jm = un numéro, jl = plusieurs numéros (u = m), ou rg + jr = un rang (1 à 4, ou -1 pour
//   le dernier) et ce qu'il compte (1 à 7 : lundi à dimanche, 0 : jour ouvré, du lundi au vendredi),
//   num: true = « le 31 », dit par son numéro ; sans lui, jm = 31 se dit « le dernier jour ». Les dates sont les mêmes : un mois court
//   s'arrête à son dernier jour, puis la suite revient au 31,
//   coche: true = « après l'avoir faite » : n unités après le jour de la coche, sans jour fixe,
//   la fin, facultative : jusqu = le dernier jour permis, ou reste = le nombre de fois encore à faire, celle en cours comprise }
// Les règles d'avant la version 5.4 n'ont que u, n, js, jm, mo et coche : elles gardent leur sens et leurs dates.
export const N_MAX = 999;
const entier = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, suite = (l, a, b) => [...new Set((Array.isArray(l) ? l : []).filter((x) => entier(x, a, b)))].sort((x, y) => x - y);
export function regleValide(r) {
  if (!r || typeof r !== "object" || !["j", "s", "m", "a"].includes(r.u)) return null;
  const s = { u: r.u, n: entier(r.n, 1, N_MAX) ? r.n : 1 }, mois = r.u === "m" || (r.u === "a" && entier(r.mo, 1, 12));
  if (r.u === "s") { const js = suite(r.js, 1, 7); if (js.length) s.js = js; }
  if (mois && (entier(r.rg, 1, 4) || r.rg === -1) && entier(r.jr, 0, 7)) { s.rg = r.rg; s.jr = r.jr; }
  else {
    const jl = r.u === "m" ? suite(r.jl, 1, 31) : [], jm = jl.length === 1 ? jl[0] : r.jm;
    if (jl.length > 1) s.jl = jl; else if ((r.u === "m" || r.u === "a") && entier(jm, 1, 31)) { s.jm = jm; if (r.u === "m" && jm === 31 && r.num === true) s.num = true; }
  }
  if (r.u === "a" && mois) s.mo = r.mo;
  if (r.coche === true) s.coche = true;
  if (jourValide(r.jusqu)) s.jusqu = r.jusqu; else if (entier(r.reste, 1, N_MAX)) s.reste = r.reste;
  return s;
}
// La même règle, lue par un téléphone d'avant la version 5.4.
export function regleAncienne(regle) { const r = regleValide(regle); if (!r) return null; const { num, jl, rg, jr, jusqu, reste, ...ancienne } = r; return ancienne; }
// Les dates où une règle tombe dans un mois ; `j` : le jour à défaut, quand la règle n'en fixe pas.
function joursDu(r, a, m, j) {
  if (r.rg) {
    const un = jourSemaine(faire(a, m, 1)) - 1, l = Array.from({ length: finDuMois(a, m) }, (_, k) => k + 1).filter((d) => { const s = ((un + d - 1) % 7) + 1; return r.jr ? s === r.jr : s < 6; });
    return [faire(a, m, l.at(r.rg < 0 ? -1 : r.rg - 1))];
  }
  return r.jl ? [...new Set(r.jl.map((x) => faire(a, m, x)))] : [faire(a, m, r.jm || j)];
}
// La date suivante d'une tâche répétée qu'on coche le jour « auj ». Elle tombe toujours après aujourd'hui et après la date prévue :
// une tâche en retard de trois semaines ne revient pas trois fois de suite. La fin n'est pas regardée ici (voir `apres`).
export function suivante(regle, jour, auj) {
  const r = regleValide(regle); if (!r) return null;
  const n = r.n, [a, m, j] = parties(jour);
  if (r.coche) {   // comptée depuis le jour où la tâche est cochée
    const [a2, m2, j2] = parties(auj);
    if (r.u === "j") return plus(auj, n);
    if (r.u === "s") return plus(auj, 7 * n);
    if (r.u === "m") { const [a3, m3] = plusMois(a2, m2, n); return faire(a3, m3, j2); }
    return faire(a2 + n, m2, j2);
  }
  let seuil = jour > auj ? jour : auj;
  if (r.u === "j" || (r.u === "s" && !r.js)) { const pas = r.u === "j" ? n : 7 * n; return plus(jour, Math.ceil((ecart(jour, seuil) + 1) / pas) * pas); }
  // Une date déplacée à la main garde sa place dans une série de plusieurs semaines, mois ou ans : « tous les 3 mois, le dernier jour »,
  // reporté du 31 janvier au 1er février, revient le 30 avril, pas le 28 février.
  if (r.u === "s") {
    let d0 = jour;   // le jour choisi le plus proche, avant ou après : « un vendredi sur deux », avancé au jeudi, garde son rythme
    if (n > 1) { d0 = [0, -1, 1, -2, 2, -3, 3].map((k) => plus(jour, k)).find((d) => r.js.includes(jourSemaine(d))) ?? jour; if (d0 > seuil) seuil = d0; }
    for (let d = plus(jour, 1), s0 = semaine(d0), k = 0; k < ecart(jour, seuil) + 7 * n + 8; d = plus(d, 1), k++) if (d > seuil && r.js.includes(jourSemaine(d)) && (semaine(d) - s0) % n === 0) return d;
    return plus(seuil, 7 * n);
  }
  const tombe = (k) => (r.u === "m" ? joursDu(r, ...plusMois(a, m, k), j) : joursDu(r, a + k, r.mo || m, j)); let depart = 0;
  if (n > 1 && (r.jm || r.jl || r.rg)) {
    const [, d, k] = [-1, 0, 1].flatMap((x) => tombe(x).map((y) => [Math.abs(ecart(y, jour)), y, x])).sort((x, y) => x[0] - y[0])[0];
    depart = k; if (d > seuil) seuil = d;
  }
  for (let k = depart; ; k += n) { const d = tombe(k).find((x) => x > seuil); if (d) return d; }
}
// La première date qui convient à partir d'un jour : ce jour-là si la règle y tombe, sinon la prochaine fois.
export function premiere(regle, jour) {
  const r = regleValide(regle); if (!r) return jour;
  const [a, m, j] = parties(jour);
  if (r.u === "s" && r.js) { for (let d = jour, k = 0; k < 8; d = plus(d, 1), k++) if (r.js.includes(jourSemaine(d))) return d; }
  if (r.u === "m" && (r.jm || r.jl || r.rg)) for (let k = 0; k < 3; k++) { const d = joursDu(r, ...plusMois(a, m, k), j).find((x) => x >= jour); if (d) return d; }
  if (r.u === "a" && r.mo) for (let k = 0; k < 2; k++) { const d = joursDu(r, a + k, r.mo, 1).find((x) => x >= jour); if (d) return d; }
  return jour;
}
// La date que prend une tâche quand on lui choisit cette règle : la sienne si elle convient (même en retard), sinon la première qui convient.
export function accorder(regle, jour, auj) { return !jour ? premiere(regle, auj) : premiere(regle, jour) === jour ? jour : premiere(regle, jour > auj ? jour : auj); }
// Une fois faite : { jour, repete }, la date et la règle d'après, ou null si c'était la dernière fois.
export function apres(regle, jour, auj) {
  const r = regleValide(regle); if (!r || r.reste === 1) return null;
  const d = suivante(r, jour, auj); return r.jusqu && d > r.jusqu ? null : { jour: d, repete: r.reste ? { ...r, reste: r.reste - 1 } : r };
}
// Les `max` prochaines dates, celle de la tâche comprise. « Après l'avoir faite » n'en a qu'une : la suite dépend du jour de la coche.
export function prochaines(regle, jour, max = 3) {
  const r = regleValide(regle); if (!r || !jour) return []; const l = [jour];
  for (let x = { jour, repete: r }; !r.coche && l.length < max && (x = apres(x.repete, x.jour, x.jour)); ) l.push(x.jour);
  return l;
}

// --- La phrase ---
const RANGS = { 1: "premier", 2: "2e", 3: "3e", 4: "4e", "-1": "dernier" }, UN = { j: ["Un jour", "jours"], s: ["Une semaine", "semaines"], m: ["Un mois", "mois"], a: ["Un an", "ans"] };
const OUVRES = "1,2,3,4,5", numero = (j) => (j === 1 ? "1er" : String(j)), etDe = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l.at(-1)}`);
function place(r) {   // « le dernier jour », « le 15 », « le 1er et le 15 », « le 2e mardi », « le 31 décembre », « le dernier vendredi de novembre »
  const mois = r.mo ? MOIS_LONGS[r.mo - 1] : "";
  if (r.rg) return `le ${RANGS[r.rg]} ${r.jr ? JOURS[r.jr - 1] : "jour ouvré"}${mois ? (/^[ao]/.test(mois) ? " d’" : " de ") + mois : ""}`;
  if (mois) return `le ${numero(r.jm || 1)} ${mois}`; if (r.jl) return etDe(r.jl.map((j) => "le " + numero(j)));
  return !r.jm ? "" : r.jm === 1 ? "le premier jour" : r.jm === 31 && !r.num ? "le dernier jour" : `le ${r.jm}`;
}
function rythme(r) {
  const n = r.n; if (r.coche) return `Revient ${n === 1 ? UN[r.u][0].toLowerCase() : `${n} ${UN[r.u][1]}`} après l’avoir faite`;
  if (r.u === "j" || r.js?.length === 7) return r.u === "j" && n > 1 ? `Tous les ${n} jours` : n === 1 ? "Chaque jour" : `Toutes les ${n} semaines, chaque jour`;
  if (r.u === "s") {
    const ouvres = r.js?.join() === OUVRES, noms = (r.js || []).map((j) => JOURS[j - 1]);
    if (n === 1) return !r.js ? "Chaque semaine" : ouvres ? "Chaque jour ouvré" : `Chaque ${etDe(noms)}`;
    return n === 2 && noms.length === 1 ? `Un ${noms[0]} sur deux` : `Toutes les ${n} semaines${!r.js ? "" : ", " + (ouvres ? "du lundi au vendredi" : etDe(noms.map((x) => "le " + x)))}`;
  }
  const p = r.u === "a" && !r.mo ? "" : place(r);
  if (r.u === "m") return n === 1 ? (p ? `${maj(p)} de chaque mois` : "Chaque mois") : `Tous les ${n} mois${p ? ", " + p : ""}`;
  return (n === 1 ? "Chaque année" : `Tous les ${n} ans`) + (p ? ", " + p : "");
}
export const dateLongue = (jour) => { const [a, m, j] = parties(jour); return `${numero(j)} ${MOIS_LONGS[m - 1]} ${a}`; };
export const libelleFin = (r) => (r.jusqu ? `jusqu’au ${dateLongue(r.jusqu)}` : r.reste === 1 ? "une dernière fois" : r.reste ? `encore ${r.reste} fois` : "");
export function libelleRepete(regle) { const r = regleValide(regle); if (!r) return ""; const f = libelleFin(r); return rythme(r) + (f ? ", " + f : ""); }

// Une date ne se coupe pas en fin de ligne : « lun. 1er mars », « 20 avril 2027 ». Pour l'écran seulement.
const DATE = new RegExp(`(?:(?:${COURTS.join("|").replaceAll(".", "\\.")}) )?(?:\\d{1,2}|1er) (?:${[...MOIS_LONGS, ...MOIS_COURTS].join("|").replaceAll(".", "\\.")})(?: \\d{4})?`, "g");
export const serrer = (s) => s.replace(DATE, (d) => d.replaceAll(" ", "\u00a0"));

// Les prochaines dates en une ligne : « jeu. 31 déc. · dim. 31 janv. · dim. 28 févr. ». L'année prend la place du jour de la semaine quand
// elles s'étalent sur plus de dix mois.
export function ditDates(regle, jour, auj = jourLocal()) {
  const r = regleValide(regle), l = prochaines(r, jour); if (!l.length) return ""; const loin = ecart(auj, l.at(-1)) > 300;
  const dates = l.map((d) => { const [a, m, j] = parties(d); return loin ? `${numero(j)} ${MOIS_COURTS[m - 1]} ${a}` : jourCourt(d); });
  return r.coche && r.reste !== 1 ? `${dates[0]} · puis selon le jour où c’est fait` : [...dates, ...(l.length < 3 ? ["puis terminée"] : [])].join(" · ");
}

// --- Les propositions en un toucher ---
// Calculées sur la date de la tâche (ou aujourd'hui). `nom` à gauche, `dit` en gris à droite. Le 1er du mois, « le 1er » et « le premier jour »
// sont la même règle : une seule ligne.
export function propositions(jour) {
  const [, m, j] = parties(jour), s = jourSemaine(jour), le = "le ";
  return [
    { cle: "jour", nom: "Chaque jour", dit: "", regle: { u: "j", n: 1 } },
    { cle: "semaine", nom: "Chaque semaine", dit: le + JOURS[s - 1], regle: { u: "s", n: 1, js: [s] } },
    { cle: "ouvres", nom: "Chaque jour ouvré", dit: "lun. à ven.", regle: { u: "s", n: 1, js: [1, 2, 3, 4, 5] } },
    ...(j > 1 ? [{ cle: "mois", nom: "Chaque mois", dit: le + j, regle: { u: "m", n: 1, jm: j, ...(j === 31 ? { num: true } : {}) } }] : []),
    { cle: "premier", nom: "Premier jour du mois", dit: "", regle: { u: "m", n: 1, jm: 1 } },
    { cle: "dernier", nom: "Dernier jour du mois", dit: "", regle: { u: "m", n: 1, jm: 31 } },
    { cle: "annee", nom: "Chaque année", dit: `${le}${numero(j)} ${MOIS_LONGS[m - 1]}`, regle: { u: "a", n: 1, mo: m, jm: j } },
  ].map((p) => ({ ...p, regle: regleValide(p.regle) }));
}
// La proposition qui dit la même chose que cette règle, ou null. Une règle d'avant la version 5.4 pouvait taire son jour (« chaque semaine »,
// « chaque mois », « chaque année ») : elle suit celui de la tâche.
export function propositionDe(regle, jour) {
  const r = regleValide(regle); if (!r) return null; const [, m, j] = parties(jour);
  if (!r.coche && r.u === "s" && !r.js) r.js = [jourSemaine(jour)];
  if (!r.coche && r.u === "m" && !r.jm && !r.jl && !r.rg && j < 29) r.jm = j;
  if (!r.coche && r.u === "a" && !r.mo && !r.jm && j < 29) { r.jm = j; r.mo = m; }
  const cle = JSON.stringify(regleValide(r)); return propositions(jour).find((p) => JSON.stringify(p.regle) === cle)?.cle ?? null;
}
