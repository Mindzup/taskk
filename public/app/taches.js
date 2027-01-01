// Les tâches : règles communes au téléphone et au serveur. Dates (un jour écrit "2027-01-15" et une heure "14:30", dans le fuseau du compte),
// gestes, sections d'un projet, lecture du français de l'ajout rapide, vues (Aujourd'hui, À venir, projet…), filtres (par pastilles ou
// écrits : « p1 & #papioca », « aujourd'hui | en retard »), libellés. Les règles de répétition sont dans repetitions.js.
// Aucune heure n'est gardée comme un instant : ni un changement d'heure ni un changement de fuseau ne déplace donc une tâche.
import { ID, classer, ecart, heureLocale, jourLocal, normaliser, plus, seulement } from "./regles.js";
import { COURTS, JOURS, MOIS_COURTS, apres, faire, finDuMois, jourSemaine, jourValide, libelleRepete, maj, parties, plusMois, premiere, regleAncienne, regleValide, suivante } from "./repetitions.js";

// --- Jours ---
export { faire, jourSemaine, jourValide, libelleRepete, premiere, regleValide, suivante };
export const heureValide = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
// La durée d'une tâche, en minutes : de 5 minutes à 24 heures. Facultative, et seulement pour une tâche qui a une heure.
export const DUREE_MAX = 1440, DUREE_AFFICHEE = 30;   // sans durée, une tâche occupe 30 minutes dans le calendrier, sans rien enregistrer
export const dureeValide = (n) => (Number.isInteger(n) && n >= 5 && n <= DUREE_MAX ? n : null);

// --- Rappels d'une tâche (quand ils tombent, et leurs mots : moments.js) ---
// null = le rappel par défaut des réglages ; [] = aucun ; sinon une liste. Un rappel est un nombre de minutes avant la tâche (0 = à l'heure,
// 1440 = un jour avant), ou un instant précis « 2027-01-03T18:30 », dans le fuseau du compte.
export const RAPPELS_MAX = 6, AVANT_MAX = 43200;   // 30 jours avant, au plus
export const instantValide = (r) => typeof r === "string" && r.length === 16 && r[10] === "T" && jourValide(r.slice(0, 10)) && heureValide(r.slice(11));
// Ne garde que les rappels permis, sans double, rangés : les plus proches de la tâche d'abord, puis les instants précis. null reste null.
export function rappelsPropres(l) {
  if (!Array.isArray(l)) return null; const poids = (r) => (typeof r === "number" ? r : Infinity);
  return [...new Set(l.filter((r) => (Number.isInteger(r) && r >= 0 && r <= AVANT_MAX) || instantValide(r)))].sort((a, b) => (typeof a === "string" && typeof b === "string" ? a.localeCompare(b) : poids(a) - poids(b))).slice(0, RAPPELS_MAX);
}
// Une durée dite avant la tâche : « 2 h », « 45 min », « une heure et demie », « 3 jours ». Rend des minutes, ou null.
const AVANT = "(\\d{1,4}|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt-quatre|vingt|trente|quarante-cinq|quarante-huit|quarante) ?(min|mn|minutes?|h|heures?|j|jours?|sem|semaines?)(?: ?(\\d{2}|et demie?|et quart))?";
function minutesAvant(n, unite, reste) {
  const u = unite[0] === "m" ? 1 : unite[0] === "h" ? 60 : unite[0] === "j" ? 1440 : 10080, mn = u !== 60 || !reste ? 0 : reste.includes("demi") ? 30 : reste.includes("quart") ? 15 : Number(reste), m = nombre(n) * u + mn;
  return m <= AVANT_MAX && mn < 60 ? m : null;
}

// --- Une tâche et ses gestes ---
export const LIMITE_TITRE = 500, LIMITE_NOTE = 4000, MAX_ETIQUETTES = 12;
export const etiquette = (s) => String(s ?? "").trim().replace(/^@+/, "").toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_-]/gu, "").slice(0, 30);
const titrePropre = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, LIMITE_TITRE);
const notePropre = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, LIMITE_NOTE);
export const PHOTO_TACHE = ["titre", "note", "projet", "parent", "jour", "heure", "repete", "priorite", "etiquettes", "ordre", "etat", "faite", "fois", "tour", "section", "rj", "duree", "prec", "rappels"];   // prec : où en était une tâche répétée avant sa dernière coche { jour, faite, rj }, pour la remettre à faire ; fin: true quand c'était la dernière fois
// Ne garde d'un envoi que les champs connus, dans des valeurs permises. `projets` : la liste des projets existants.
function champs(c, projets, soi) {
  const s = {}; if (!c || typeof c !== "object") return s;
  if ("titre" in c) { const t = titrePropre(c.titre); if (t) s.titre = t; }
  if ("note" in c) s.note = notePropre(c.note);
  if ("projet" in c) s.projet = c.projet && projets.some((p) => p.id === c.projet) ? c.projet : null;
  if ("parent" in c) s.parent = typeof c.parent === "string" && ID.test(c.parent) && c.parent !== soi ? c.parent : null;
  if ("jour" in c) s.jour = jourValide(c.jour) ? c.jour : null;
  if ("heure" in c) s.heure = heureValide(c.heure) ? c.heure : null;
  if ("repete" in c) s.repete = regleValide(c.repete);
  if ("priorite" in c) s.priorite = [1, 2, 3, 4].includes(c.priorite) ? c.priorite : 4;
  if ("etiquettes" in c) s.etiquettes = [...new Set((Array.isArray(c.etiquettes) ? c.etiquettes : []).map(etiquette).filter(Boolean))].slice(0, MAX_ETIQUETTES);
  if ("ordre" in c && Number.isFinite(c.ordre)) s.ordre = c.ordre;
  if ("section" in c) s.section = typeof c.section === "string" && ID.test(c.section) ? c.section : null;   // la section du projet
  if ("rj" in c) s.rj = Number.isFinite(c.rj) ? c.rj : null;   // le rang dans la journée, quand Aujourd'hui ou À venir est rangé à la main
  if ("duree" in c) s.duree = dureeValide(c.duree);
  if ("rappels" in c) s.rappels = rappelsPropres(c.rappels);
  return s;
}
const coherente = (t) => { if (!t.jour) t.heure = null; if (!t.heure) t.duree = null; t.duree ??= null; return t; };   // pas d'heure sans jour, pas de durée sans heure
// Applique un geste à une tâche. Rend la nouvelle tâche, null si elle est effacée pour de bon, ou undefined si le geste ne change rien. « avant » sert à annuler.
export function appliquerTache(tache, op, projets = [], avant) {
  const t = op.t;
  if (op.type === "t.creer") {
    const c = champs(op, projets, op.sur); if (tache || !c.titre) return undefined;
    return coherente({ id: op.sur, titre: c.titre, note: c.note ?? "", projet: c.projet ?? null, parent: c.parent ?? null, jour: c.jour ?? null, heure: c.heure ?? null, repete: c.repete ?? null,
      priorite: c.priorite ?? 4, etiquettes: c.etiquettes ?? [], ordre: c.ordre ?? t, etat: "active", faite: null, fois: 0, tour: 0, idee: typeof op.idee === "string" && ID.test(op.idee) ? op.idee : null, cree: t,
      section: c.projet ? c.section ?? null : null, rj: c.rj ?? null, duree: c.duree ?? null, prec: null, rappels: c.rappels ?? null });
  }
  if (!tache) return undefined;
  switch (op.type) {
    case "t.modifier": {
      const c = champs(op.champs, projets, tache.id);
      if (c.repete && tache.repete && !(op.v >= 54) && JSON.stringify(regleAncienne(tache.repete)) === JSON.stringify(c.repete)) delete c.repete;   // un téléphone d'avant la 5.4 renvoie la règle telle qu'il la lit, plus courte : elle n'efface rien
      if (!Object.keys(c).length) return undefined;
      if ("projet" in c && c.projet !== tache.projet && !("section" in c)) c.section = null;   // changer de projet fait quitter la section
      if ("jour" in c && c.jour !== tache.jour && !("rj" in c)) c.rj = null;                   // changer de jour fait quitter la place rangée à la main
      return coherente({ ...tache, ...c });
    }
    case "t.cocher": {
      const tour = Number.isInteger(op.tour) ? op.tour : 0;
      if (tache.etat === "faite") return tour !== tache.tour ? { ...tache, faite: t, tour } : undefined;   // sous-tâche d'une tâche répétée, cochée au tour précédent
      if (tache.etat !== "active") return undefined;
      if (tache.repete) {
        const auj = jourLocal(t), x = apres(tache.repete, tache.jour || auj, auj), prec = { jour: tache.jour, faite: tache.faite ?? null, rj: tache.rj ?? null };
        if (!x) return { ...tache, etat: "faite", faite: t, tour, prec: { ...prec, fin: true } };   // la dernière fois : terminée, à sa date, avec sa règle
        return { ...tache, jour: x.jour, ...(tache.repete.reste ? { repete: x.repete } : {}), fois: tache.fois + 1, faite: t, rj: null, prec };   // sinon elle reste à faire, à sa prochaine date
      }
      return { ...tache, etat: "faite", faite: t, tour };
    }
    case "t.decocher": {
      if (tache.etat === "faite") return tache.prec?.fin ? { ...tache, etat: "active", faite: tache.prec.faite, prec: null } : { ...tache, etat: "active", faite: null };
      if (tache.etat !== "active" || !tache.repete || !tache.faite) return undefined;
      const p = tache.prec || { jour: jourLocal(t), faite: null, rj: null };   // cochée avant la version 5.2 : on ne sait plus d'où elle vient, elle revient à aujourd'hui
      const repete = tache.repete.reste ? { ...tache.repete, reste: tache.repete.reste + 1 } : tache.repete;   // la fois rendue compte de nouveau
      return coherente({ ...tache, repete, jour: p.jour, faite: p.faite, rj: p.rj, fois: Math.max(0, tache.fois - 1), prec: null });
    }
    case "t.supprimer": return tache.etat === "supprimee" ? undefined : { ...tache, etat: "supprimee" };
    case "t.remettre": return tache.etat !== "supprimee" ? undefined : { ...tache, etat: tache.faite && (!tache.repete || tache.prec?.fin) ? "faite" : "active" };
    case "t.annuler": {
      if (!avant) return undefined; const a = seulement(avant, op.champs); if (a.projet && projets.length && !projets.some((p) => p.id === a.projet)) a.projet = a.section = null;   // son projet a été retiré depuis : la boîte de réception
      return coherente({ ...tache, ...a });
    }
    case "t.effacer": return tache.etat !== "supprimee" ? undefined : null;   // effacée pour de bon : seulement une tâche déjà supprimée
  }
  return undefined;
}

// --- Sections d'un projet ---
// { id, projet, nom, ordre, replie }. « s.poser » crée ou change (nom, ordre, replie) ; « s.oter » retire la section : ses tâches restent
// dans le projet, hors section.
export function appliquerSection(section, op, projets = []) {
  if (op.type === "s.oter") return section ? null : undefined;
  const nom = "nom" in op ? titrePropre(op.nom).slice(0, 60) : "";
  if (!section) return nom && projets.some((p) => p.id === op.projet) ? { id: op.sur, projet: op.projet, nom, ordre: Number.isFinite(op.ordre) ? op.ordre : op.t, replie: op.replie === true } : undefined;
  const s = { ...section, ...(nom ? { nom } : {}), ...(Number.isFinite(op.ordre) ? { ordre: op.ordre } : {}), ...(typeof op.replie === "boolean" ? { replie: op.replie } : {}) };
  return s.nom === section.nom && s.ordre === section.ordre && s.replie === section.replie ? undefined : s;
}
export const sectionsDe = (sections, projet) => [...(sections instanceof Map ? sections.values() : sections || [])].filter((x) => x.projet === projet).sort((a, b) => a.ordre - b.ordre || (a.id < b.id ? -1 : 1));

// --- Filtres enregistrés ---
// Deux formes. Par pastilles (version 2) : { p: priorités, e: étiquettes, pr: projets ("" = boîte de réception), q: "" | "retard" | "auj" | "7j" | "sans" },
// toutes les lignes doivent être vraies. Écrit (version 3) : { t: "p1 & #papioca" }, lu par `requete`.
export function regleFiltre(r) {
  const s = { p: [], e: [], pr: [], q: "" }; if (!r || typeof r !== "object") return s;
  if (typeof r.t === "string" && r.t.trim()) s.t = r.t.replace(/\s+/g, " ").trim().slice(0, 300);
  if (Array.isArray(r.p)) s.p = [...new Set(r.p.filter((x) => [1, 2, 3, 4].includes(x)))].sort();
  if (Array.isArray(r.e)) s.e = [...new Set(r.e.map(etiquette).filter(Boolean))].slice(0, 20);
  if (Array.isArray(r.pr)) s.pr = [...new Set(r.pr.filter((x) => typeof x === "string").map((x) => x.slice(0, 40)))].slice(0, 40);
  if (["retard", "auj", "7j", "sans"].includes(r.q)) s.q = r.q;
  return s;
}
export function appliquerFiltre(filtre, op) {
  if (op.type === "f.oter") return filtre ? null : undefined;
  const nom = String(op.nom ?? "").replace(/\s+/g, " ").trim().slice(0, 40); if (!nom) return undefined;
  return { id: op.sur, nom, regle: regleFiltre(op.regle), ordre: filtre ? filtre.ordre : op.t };
}
export function passe(t, regle, auj) {
  const r = regleFiltre(regle);
  if (r.p.length && !r.p.includes(t.priorite)) return false;
  if (r.e.length && !r.e.some((e) => t.etiquettes.includes(e))) return false;
  if (r.pr.length && !r.pr.includes(t.projet || "")) return false;
  if (r.q === "retard") return !!t.jour && t.jour < auj;
  if (r.q === "auj") return !!t.jour && t.jour <= auj;
  if (r.q === "7j") return !!t.jour && t.jour <= plus(auj, 7);
  if (r.q === "sans") return !t.jour;
  return true;
}

// --- Vues ---
const parOrdre = (a, b) => a.ordre - b.ordre || a.cree - b.cree || (a.id < b.id ? -1 : 1);
const parJour = (a, b) => (a.jour < b.jour ? -1 : a.jour > b.jour ? 1 : 0) || (a.heure || "99") .localeCompare(b.heure || "99") || a.priorite - b.priorite || parOrdre(a, b);
const index = (taches) => (taches instanceof Map ? taches : new Map(taches.map((t) => [t.id, t])));
// Une sous-tâche d'une tâche répétée cochée à un tour précédent est de nouveau à faire.
export function faite(t, toutes) { const p = t.parent && index(toutes).get(t.parent); return t.etat === "faite" && (!p || !p.repete || t.tour === p.fois); }
// Les tâches à faire : actives (ou sous-tâches à refaire), et dont la tâche mère, s'il y en a une, est encore à faire.
export function aFaire(taches) {
  const m = index(taches);
  return [...m.values()].filter((t) => { if (t.etat === "supprimee" || faite(t, m)) return false; if (!t.parent) return true; const p = m.get(t.parent); return !!p && p.etat === "active"; });
}
export function enfants(taches, id) { return [...index(taches).values()].filter((t) => t.parent === id && t.etat !== "supprimee").sort(parOrdre); }
// Dans une journée : d'abord ce qui a été rangé à la main (rj), puis les heures, les priorités, l'ordre de la liste.
const dansLeJour = (a, b) => (a.rj != null && b.rj != null ? a.rj - b.rj : a.rj != null ? -1 : b.rj != null ? 1 : 0) || (a.heure || "99").localeCompare(b.heure || "99") || a.priorite - b.priorite || parOrdre(a, b);
export function vueAujourdhui(taches, t = Date.now()) {
  const auj = jourLocal(t), l = aFaire(taches).filter((x) => x.jour && x.jour <= auj);
  return { auj, retard: l.filter((x) => x.jour < auj).sort(parJour), jour: l.filter((x) => x.jour === auj).sort(dansLeJour) };
}
// L'agenda d'À venir : les retards, puis chaque jour à partir d'aujourd'hui ou du jour choisi (les `n` premiers même vides, ensuite ceux qui ont une tâche).
export function vueAgenda(taches, t = Date.now(), n = 7, depuis = null) {
  const auj = jourLocal(t), debut = depuis && depuis > auj ? depuis : auj, l = aFaire(taches).filter((x) => x.jour), jours = new Map();
  for (let k = 0; k < n; k++) jours.set(plus(debut, k), []);
  for (const x of l.filter((y) => y.jour >= debut).sort(parJour)) { if (!jours.has(x.jour)) jours.set(x.jour, []); jours.get(x.jour).push(x); }
  return { auj, debut, retard: debut === auj ? l.filter((x) => x.jour < auj).sort(parJour) : [], jours: [...jours].map(([jour, liste]) => ({ jour, liste: liste.sort(dansLeJour) })) };
}
// Les façons de trier une liste ; sans tri, elle garde l'ordre donné à la main.
export const TRIS = {
  date: (a, b) => (a.jour || "9999").localeCompare(b.jour || "9999") || (a.heure || "99").localeCompare(b.heure || "99") || a.priorite - b.priorite || parOrdre(a, b),
  priorite: (a, b) => a.priorite - b.priorite || (a.jour || "9999").localeCompare(b.jour || "9999") || parOrdre(a, b),
  nom: (a, b) => a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" }) || parOrdre(a, b),
};
export function vueAVenir(taches, t = Date.now()) {
  const auj = jourLocal(t), jours = new Map();
  for (const x of aFaire(taches).filter((y) => y.jour && y.jour > auj).sort(parJour)) { if (!jours.has(x.jour)) jours.set(x.jour, []); jours.get(x.jour).push(x); }
  return [...jours].map(([jour, liste]) => ({ jour, liste }));
}
// Une liste rangée à la main : les tâches mères dans leur ordre, chacune suivie de ses sous-tâches.
export function vueListe(taches, garde, tri) {
  const m = index(taches), l = aFaire(m), meres = l.filter((x) => !x.parent && garde(x)).sort(TRIS[tri] || parOrdre), s = [];
  for (const x of meres) { s.push(x); for (const e of l.filter((y) => y.parent === x.id).sort(parOrdre)) s.push(e); }
  for (const e of l.filter((y) => y.parent && garde(y) && !meres.some((x) => x.id === y.parent)).sort(parOrdre)) s.push(e);   // sous-tâche rangée ailleurs que sa mère
  return s;
}
export const vueBoite = (taches, tri) => vueListe(taches, (x) => !x.projet, tri);
export const vueProjet = (taches, projet, tri) => vueListe(taches, (x) => x.projet === projet, tri);
// Un projet par sections : d'abord les tâches hors section, puis chaque section dans son ordre. Une sous-tâche suit sa mère.
export function vueSections(taches, projet, sections = [], tri) {
  const m = index(taches), l = vueProjet(m, projet, tri), ss = sectionsDe(sections, projet), connues = new Set(ss.map((x) => x.id));
  const de = (t) => { const mere = t.parent && m.get(t.parent), x = mere && mere.projet === projet ? mere : t; return connues.has(x.section) ? x.section : null; };
  return [{ section: null, liste: l.filter((t) => de(t) === null) }, ...ss.map((x) => ({ section: x, liste: l.filter((t) => de(t) === x.id) }))];
}
export function vueTerminees(taches, max = 200) { const m = index(taches); return [...m.values()].filter((t) => faite(t, m)).sort((a, b) => b.faite - a.faite).slice(0, max); }
// L'historique : ce qui a été coché, jour par jour, le plus récent d'abord. Une tâche répétée y figure à sa dernière coche.
export function vueHistorique(taches, max = 300) {
  const m = index(taches), jours = new Map();
  const l = [...m.values()].filter((t) => t.etat !== "supprimee" && t.faite && (faite(t, m) || (t.etat === "active" && !!t.repete))).sort((a, b) => b.faite - a.faite).slice(0, max);
  for (const t of l) { const j = jourLocal(t.faite); if (!jours.has(j)) jours.set(j, []); jours.get(j).push(t); }
  return [...jours].map(([jour, liste]) => ({ jour, liste }));
}
// Ce qui a été terminé dans la journée, le plus récent d'abord : les tâches répétées aussi, une sous-tâche seulement si elle a sa propre
// date. La rangée de points et la ligne « 3 terminées » d'Aujourd'hui comptent toutes les deux ces tâches-là.
export function faitesDuJour(taches, t = Date.now()) { const auj = jourLocal(t); return (vueHistorique(taches).find((j) => j.jour === auj)?.liste || []).filter((x) => !x.parent || x.jour); }
const parDate = (a, b) => (a.jour || "9999") .localeCompare(b.jour || "9999") || a.priorite - b.priorite || parOrdre(a, b);
export function vueFiltre(taches, regle, t = Date.now()) { const auj = jourLocal(t); return aFaire(taches).filter((x) => passe(x, regle, auj)).sort(parDate); }

// --- Filtres écrits ---
// « (p1 | p2) & !#perso, sans date » : « , » sépare des listes, « | » ou, « & » et, « ! » sauf, parenthèses.
// Mots : aujourd'hui, demain, en retard, sans date, 7 jours, une date (« 15 janv », « lundi »), avant: et après: une date, p1 à p4,
// #projet (##projet = avec ses sous-projets, #boîte), /section, @étiquette (@urg* = qui commence par), sans étiquette, récurrente,
// sous-tâche, chercher: mot, tout. Les mêmes mots en anglais sont compris (today, overdue, no date, 7 days, search:).
const jourDit = (texte, c) => { if (c.jourDit) return c.jourDit(texte); const l = lire(texte, { t: c.t }); return l.jour && !l.titre && !l.repete ? l.jour : null; };
function terme(brut, c) {
  const x = plat(brut).replace(/\s+/g, " ").trim(), est = (...mots) => mots.includes(x); let m;
  if (!x) return null;
  if (est("tout", "toutes", "all", "view all")) return () => true;
  if (est("aujourd'hui", "aujourdhui", "auj", "today")) return (t) => t.jour === c.auj;
  if (est("demain", "tomorrow")) return (t) => t.jour === plus(c.auj, 1);
  if (est("hier", "yesterday")) return (t) => t.jour === plus(c.auj, -1);
  if (est("en retard", "retard", "overdue", "od")) return (t) => !!t.jour && t.jour < c.auj;
  if (est("sans date", "pas de date", "no date")) return (t) => !t.jour;
  if (est("sans heure", "no time")) return (t) => !t.heure;
  if ((m = x.match(/^(?:(?:les )?(?:prochains )?(\d{1,3}) (?:prochains )?jours?|(?:next )?(\d{1,3}) days?)$/))) { const fin = plus(c.auj, Number(m[1] ?? m[2]) - 1); return (t) => !!t.jour && t.jour >= c.auj && t.jour <= fin; }   // « 7 jours » : d'aujourd'hui à dans six jours
  if ((m = x.match(/^(?:p|priorite ?)([1-4])$/))) { const p = Number(m[1]); return (t) => t.priorite === p; }
  if (est("sans priorite", "no priority")) return (t) => t.priorite === 4;
  if (est("recurrente", "recurrentes", "recurrent", "repetee", "repetees", "recurring")) return (t) => !!t.repete;
  if (est("sous-tache", "sous-taches", "sous tache", "subtask")) return (t) => !!t.parent;
  if (est("sans etiquette", "sans etiquettes", "no labels", "no label")) return (t) => !t.etiquettes.length;
  if ((m = x.match(/^(?:chercher|recherche|search) ?: ?(.+)$/))) { const q = normaliser(m[1]); return q ? (t) => normaliser(t.titre + " " + (t.note || "")).includes(q) : null; }
  if ((m = x.match(/^(avant|apres|before|after) ?: ?(.+)$/))) { const j = jourDit(m[2], c), avant = m[1] === "avant" || m[1] === "before"; return j ? (t) => !!t.jour && (avant ? t.jour < j : t.jour > j) : null; }
  if (x.startsWith("@")) { const debut = x.endsWith("*"), e = etiquette(brut.replace(/\*$/, "")); return e ? (t) => t.etiquettes.some((y) => (debut ? y.startsWith(e) : y === e)) : null; }
  if (x.startsWith("#")) {
    const sous = x.startsWith("##"), nom = normaliser(x); if (["boite", "boite de reception", "inbox"].includes(nom)) return (t) => !t.projet;
    const noms = c.projets.map((p) => ({ p, n: normaliser(p.nom) })), l = noms.filter((y) => y.n === nom), p = (l.length ? l : nom.length >= 3 ? noms.filter((y) => y.n.replace(/ /g, "").startsWith(nom.replace(/ /g, ""))) : []); if (p.length !== 1) return null;
    const ids = new Set([p[0].p.id, ...(sous ? c.projets.filter((q) => q.parent === p[0].p.id).map((q) => q.id) : [])]); return (t) => ids.has(t.projet);
  }
  if (x.startsWith("/")) { const nom = normaliser(x), ids = new Set(c.sections.filter((y) => normaliser(y.nom) === nom).map((y) => y.id)); return ids.size ? (t) => ids.has(t.section) : null; }
  const j = jourDit(brut, c); return j ? (t) => t.jour === j : null;   // une date dite : « lundi », « 15 janv », « le 15 »
}
// Rend { listes: [{ texte, passe }] }, ou { erreur } avec la phrase à montrer.
export function requete(texte, { projets = [], sections = [], t = Date.now(), jourDit: dit = null } = {}) {   // `jourDit` : une lecture des dates plus légère, pour le serveur
  const c = { auj: jourLocal(t), jourDit: dit, projets, sections: [...(sections instanceof Map ? sections.values() : sections)], t }, listes = [];
  for (const morceau of String(texte ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
    const jetons = morceau.match(/[&|()!]|[^&|()!]+/g).map((x) => x.trim()).filter(Boolean); let i = 0, erreur = "";
    const ou = () => { let a = et(); while (jetons[i] === "|") { i++; const g = a, d = et(); a = (x) => g(x) || d(x); } return a; };
    const et = () => { let a = non(); while (jetons[i] === "&") { i++; const g = a, d = non(); a = (x) => g(x) && d(x); } return a; };
    const non = () => {
      const j = jetons[i++];
      if (j === "!") { const a = non(); return (x) => !a(x); }
      if (j === "(") { const a = ou(); if (jetons[i++] !== ")") erreur ||= "Il manque une parenthèse."; return a; }
      if (j === undefined || "&|)".includes(j)) { erreur ||= "Il manque un mot."; return () => false; }
      const f = terme(j, c); if (!f) erreur ||= `Je ne comprends pas « ${j} ».`;
      return f || (() => false);
    };
    const passe2 = ou(); if (!erreur && i < jetons.length) erreur = "Je ne comprends pas la fin.";
    if (erreur) return { erreur, listes: [] };
    listes.push({ texte: morceau, passe: passe2 });
  }
  return listes.length ? { listes } : { erreur: "Écris un filtre.", listes: [] };
}
// Ce qu'un filtre montre : une ou plusieurs listes (une par virgule). `c` : { projets, sections, t }.
export function vueRequete(taches, regle, c = {}) {
  const r = regleFiltre(regle), t = c.t ?? Date.now();
  if (!r.t) return { listes: [{ titre: "", liste: vueFiltre(taches, r, t) }] };
  const q = requete(r.t, { ...c, t }); if (q.erreur) return { erreur: q.erreur, listes: [] };
  const l = aFaire(taches); return { listes: q.listes.map((x) => ({ titre: q.listes.length > 1 ? x.texte : "", liste: l.filter(x.passe).sort(parDate) })) };
}
export const compteFiltre = (taches, regle, c) => new Set(vueRequete(taches, regle, c).listes.flatMap((x) => x.liste.map((t) => t.id))).size;
// Un filtre par pastilles, écrit : pour le modifier dans l'éditeur de la version 3.
export function texteDeRegle(regle, projets = []) {
  const r = regleFiltre(regle); if (r.t) return r.t;
  const ou = (l) => (l.length > 1 ? `(${l.join(" | ")})` : l[0]), nom = (id) => (id ? projets.find((p) => p.id === id)?.nom : "boîte");
  return [r.p.length ? ou(r.p.map((p) => "p" + p)) : "", { retard: "en retard", auj: "(aujourd’hui | en retard)", "7j": "(en retard | 8 jours)", sans: "sans date" }[r.q] || "",
    r.e.length ? ou(r.e.map((e) => "@" + e)) : "", r.pr.map(nom).filter(Boolean).length ? ou(r.pr.map(nom).filter(Boolean).map((n) => "#" + n)) : ""].filter(Boolean).join(" & ") || "tout";
}
export function chercher(taches, texte, projets = []) {
  const q = normaliser(texte); if (!q) return [];
  const nom = new Map(projets.map((p) => [p.id, normaliser(p.nom)])), m = index(taches);
  return [...m.values()].filter((t) => t.etat !== "supprimee" && (normaliser(t.titre).includes(q) || normaliser(t.note).includes(q) || t.etiquettes.some((e) => normaliser(e).includes(q)) || (nom.get(t.projet) || "").includes(q)))
    .sort((a, b) => Number(faite(a, m)) - Number(faite(b, m)) || parOrdre(a, b));
}
export function etiquettes(taches) { const n = new Map(); for (const t of aFaire(taches)) for (const e of t.etiquettes) n.set(e, (n.get(e) || 0) + 1); return [...n].sort((a, b) => a[0].localeCompare(b[0], "fr")).map(([nom, compte]) => ({ nom, compte })); }
// La même étiquette, qu'elle soit écrite « Été » ou « ete » : sans accents ni majuscules. Pour chercher, les tirets ne comptent pas non plus.
const cleEtiquette = (e) => plat(etiquette(e)), cherchable = (e) => cleEtiquette(e).replace(/[-_]/g, "");
// Les étiquettes déjà utilisées, les plus utilisées d'abord, tâches terminées comprises : une étiquette ne s'oublie pas parce que tout est fait.
function utilisees(taches) {
  const n = new Map(); for (const t of index(taches).values()) if (t.etat !== "supprimee") for (const e of t.etiquettes) n.set(e, (n.get(e) || 0) + 1);
  return [...n].map(([nom, compte]) => ({ nom, compte })).sort((a, b) => b.compte - a.compte || a.nom.localeCompare(b.nom, "fr"));
}
// L'étiquette déjà utilisée qui s'écrit pareil, ou elle-même : « Tel » ne crée pas une deuxième « tel ».
export function etiquetteConnue(taches, e) { const v = etiquette(e), k = cleEtiquette(v); return (v && utilisees(taches).find((x) => cleEtiquette(x.nom) === k)?.nom) || v; }
// Ce qu'on propose pendant la frappe : celles qui commencent par ces lettres, puis celles qui les contiennent, les plus utilisées en
// tête. Sans lettre : les plus utilisées. `posees` : déjà sur la tâche, jamais reproposées. `neuve` : le nom à créer, s'il n'existe pas.
// `debut` : la première commence par ces lettres (Entrée la prend). `plusLongues` : un nom écrit en entier n'est plus proposé, seulement ceux qui le prolongent (« tel » → « télévision »).
export function proposerEtiquettes(taches, texte, { posees = [], max = 5, plusLongues = false } = {}) {
  const q = cherchable(texte), k = cleEtiquette(texte), mises = new Set(posees.map(cleEtiquette)), tout = utilisees(taches), libres = tout.filter((x) => !mises.has(cleEtiquette(x.nom)));
  const rang = (x) => (cleEtiquette(x.nom) === k ? 0 : cherchable(x.nom).startsWith(q) ? 1 : cherchable(x.nom).includes(q) ? 2 : 3);
  const entier = plusLongues && !!k && tout.some((x) => cleEtiquette(x.nom) === k);
  const liste = (q ? libres.map((x) => [rang(x), x]).filter(([n]) => (entier ? n === 1 : n < 3)).sort((a, b) => a[0] - b[0]).map(([, x]) => x) : libres).slice(0, max).map((x) => x.nom);
  const existe = !k || mises.has(k) || tout.some((x) => cleEtiquette(x.nom) === k);
  return { liste, neuve: existe ? "" : etiquette(texte), debut: !!q && liste.length > 0 && cherchable(liste[0]).startsWith(q), exacte: entier || !!k && (mises.has(k) || (liste.length > 0 && cleEtiquette(liste[0]) === k)) };
}

// --- D'une idée à une tâche : un titre court et le reste en description, sans perdre un mot ---
const ABREGES = /(?:^|[\s(])(?:m|mm|mme|mlle|dr|me|st|ste|p|pp|n|no|art|etc|ex|cf|env|max|min|tel|vs|av|bd|\d{1,2}|\p{L})\.$/iu;   // « M. Durand », « p. 12 », « 1. Appeler » : ce point ne finit pas la phrase
function premierePhrase(l) {
  for (const m of l.matchAll(/[.!?…]+["»)]*(?=\s+[^\s\p{Ll}])/gu)) { const f = m.index + m[0].length; if (!(m[0] === "." && ABREGES.test(l.slice(0, f)))) return f; }
  return l.length;
}
export function titreEtNote(texte, court = 100, long = 140) {
  const net = String(texte ?? "").trim(), ligne = net.split("\n")[0].trim(), suite = net.slice(net.indexOf(ligne) + ligne.length).trim();
  const sansPoint = (x) => x.replace(/([^.])\.$/, "$1"), propre = (x) => x.replace(/\s+/g, " ").trim();
  if (!suite && propre(ligne).length <= court) return [propre(ligne), ""];   // une idée courte tient dans le titre, telle quelle
  let fin = premierePhrase(ligne), titre = ligne.slice(0, fin), coupe = false;
  if (propre(titre).length > long) { const mot = ligne.slice(0, long).replace(/\s+\S*$/, ""); fin = mot.length; titre = mot; coupe = true; }   // une phrase trop longue s'arrête à un mot, et continue dans la description
  const reste = ligne.slice(fin).trim(), note = [reste ? (coupe ? "…" : "") + reste : "", suite].filter(Boolean).join("\n");
  return [coupe ? propre(titre) + "…" : sansPoint(propre(titre)), note];
}
// Une place entre deux voisines, pour ranger à la main sans renuméroter toute la liste.
export const entre = (avant, apres) => (avant == null && apres == null ? Date.now() : avant == null ? apres - 1000 : apres == null ? avant + 1000 : (avant + apres) / 2);

// --- Libellés ---
export const libelleHeure = (h) => (h ? h.replace(/^0/, "") : "");
// Heures et durées : « 14:30 » ↔ 870 minutes, « 1 h 30 », « 14:00 à 15:30 ».
export const minutesDe = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const heureDe = (mn) => { const m = ((Math.round(mn) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const libelleDuree = (mn) => (!mn ? "" : mn < 60 ? `${mn} min` : `${Math.floor(mn / 60)} h${mn % 60 ? " " + String(mn % 60).padStart(2, "0") : ""}`);
export const libelleCreneau = (heure, duree) => (!heure ? "" : duree ? `${libelleHeure(heure)} à ${libelleHeure(heureDe(minutesDe(heure) + duree))}` : libelleHeure(heure));
// Une heure tapée au clavier : « 14h30 », « 14:30 », « 1430 », « 930 », « 9 », « 9h », « midi ». Rend "HH:MM", ou null.
export function lireHeure(texte) {
  const s = String(texte ?? "").toLowerCase().replace(/\s+/g, " ").trim(); if (!s) return null;
  if (s === "midi") return "12:00"; if (s === "minuit") return "00:00";
  let m = s.match(/^(\d{1,2}) ?(?:h|:|\.| |heures?) ?(\d{1,2})?$/), h, mn;
  if (m) { h = Number(m[1]); mn = Number(m[2] || 0); }
  else if ((m = s.match(/^(\d{1,2})$/))) { h = Number(m[1]); mn = 0; }
  else if ((m = s.match(/^(\d{1,2})(\d{2})$/))) { h = Number(m[1]); mn = Number(m[2]); }
  else return null;
  return h <= 23 && mn <= 59 ? `${String(h).padStart(2, "0")}:${String(mn).padStart(2, "0")}` : null;
}
// Une tâche sans date qui reçoit une heure : aujourd'hui si l'heure est encore devant, demain sinon.
export const jourPourHeure = (heure, t = Date.now()) => (heure > heureLocale(t) ? jourLocal(t) : plus(jourLocal(t), 1));
// Les heures proposées en un toucher : 9:00, 12:00, 14:00, 18:00 et, pour aujourd'hui, la prochaine demi-heure.
export function heuresUtiles(jour, t = Date.now()) {
  const utiles = ["09:00", "12:00", "14:00", "18:00"]; if (jour !== jourLocal(t)) return utiles;
  const demi = Math.floor(minutesDe(heureLocale(t)) / 30) * 30 + 30;
  return [...new Set([...(demi < 1440 ? [heureDe(demi)] : []), ...utiles])].sort();
}
// Une durée tapée au clavier : « 45 », « 45 min », « 1h30 », « 2 h », « 1,5 h ». Rend des minutes (de 5 à 1440), ou null.
export function lireDuree(texte) {
  const s = String(texte ?? "").toLowerCase().replace(/\s+/g, " ").trim(); let m;
  if ((m = s.match(/^(\d{1,2})[.,](\d) ?h(?:eures?)?$/))) return dureeValide(Math.round((Number(m[1]) + Number(m[2]) / 10) * 60));
  if ((m = s.match(/^(\d{1,2}) ?h(?:eures?)? ?(\d{1,2})?$/))) return dureeValide(Number(m[1]) * 60 + Number(m[2] || 0));
  if ((m = s.match(/^(\d{1,4}) ?(?:min|mn|m|minutes?)?$/))) return dureeValide(Number(m[1]));
  return null;
}
export function libelleJour(jour, auj, court = false) {
  if (!jour) return "";
  const n = ecart(auj, jour), [a, m, j] = parties(jour);
  if (n === 0) return court ? "Auj." : "Aujourd’hui"; if (n === 1) return "Demain"; if (n === -1) return "Hier";
  if (n > 1 && n < 7) return maj(court ? COURTS[jourSemaine(jour) - 1] : JOURS[jourSemaine(jour) - 1]);
  return `${j === 1 ? "1er" : j} ${MOIS_COURTS[m - 1]}${a !== parties(auj)[0] && Math.abs(n) > 300 ? " " + a : ""}`;   // « 11 janv. » dit en décembre : l'année ne sert qu'au-delà de dix mois
}
export function libelleLong(jour, auj) { const n = ecart(auj, jour), [, m, j] = parties(jour), s = `${maj(COURTS[jourSemaine(jour) - 1])} ${j === 1 ? "1er" : j} ${MOIS_COURTS[m - 1]}`; return n === 1 ? `Demain · ${s}` : s; }
// --- Lecture du français de l'ajout rapide ---
// « Appeler Paul demain 9h p1 #papioca @tel » → titre « Appeler Paul », demain, 9:00, priorité 1, projet Papioca, étiquette tel.
// Chaque chose comprise est rendue dans `compris` avec le bout de texte lu : l'écran la montre, et un toucher la refuse (`sauf`).
const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, "vingt-quatre": 24, trente: 30, quarante: 40, "quarante-cinq": 45, "quarante-huit": 48 };
const N = "(\\d{1,3}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente)";
const nombre = (s) => (s == null ? 1 : /^\d+$/.test(s) ? Number(s) : NOMBRES[s] || 1);
const J = "(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)";
const MOIS = { janvier: 1, janv: 1, fevrier: 2, fevr: 2, fev: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7, aout: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11, decembre: 12, dec: 12 };
const M = "(janvier|janv|fevrier|fevr|fev|mars|avril|avr|mai|juin|juillet|juil|aout|septembre|sept|octobre|oct|novembre|nov|decembre|dec)\\.?";
const QUANTIEME = "(\\d{1,2}|1ers?|premiers?)";
const quantieme = (s) => (/^1er|^premier/.test(s) ? 1 : Number(s));
// Une place dans le mois : « le dernier vendredi », « le 2e mardi », « le premier jour ouvré », « le dernier jour ».
const RANG = "(premiers?|1ers?|derniers?|[234](?:e|i?emes?|nde?s?)|seconds?|deuxiemes?|troisiemes?|quatriemes?)", QUOI = "(jours? (?:ouvres?|ouvrables?|travailles?)|jours?|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?)";
const rangDe = (s) => (/^der/.test(s) ? -1 : /^(?:pre|1)/.test(s) ? 1 : /^(?:2|sec|deu)/.test(s) ? 2 : /^(?:3|tro)/.test(s) ? 3 : 4);
const placeDe = (rang, quoi) => { const g = rangDe(rang), j = JOURS.indexOf(quoi.replace(/s$/, "")); return j >= 0 ? { rg: g, jr: j + 1 } : /^jours? ./.test(quoi) ? { rg: g, jr: 0 } : g < 0 ? { jm: 31 } : { jm: g }; };
const DU_MOIS = "(?:du|(?:de )?chaque|(?:de )?tous les|des) mois(?! (?:prochain|dernier|suivant|de |d'))";   // « le 5 du mois prochain » est une date, pas une répétition
const numeros = (l) => { const jl = l.map(quantieme); return !jl.every((q) => q >= 1 && q <= 31) ? null : jl.length > 1 ? { jl } : { jm: jl[0], ...(jl[0] === 31 ? { num: true } : {}) }; };
// Ce qui précède une date et la garde au titre : « jusqu'à demain » n'est pas demain, « le dernier vendredi de l'année » n'est pas vendredi.
const JUSQUE = /jusqu'(?:a |au |en |a la )?$/, AILLEURS = new RegExp(`(?<![\\p{L}\\p{N}])(?:le|les|du|au|chaque|l')(?: | ?avant-)(?:${RANG.slice(1, -1)}|\\d(?:e|i?emes?)|cinquiemes?) $`, "u");
const DEBUT = "(?<![\\p{L}\\p{N}#@])", FIN = "(?![\\p{L}\\p{N}])";
// Après des mots qui ouvrent aussi un titre (« le premier », « un jour sur trois », « tous les 15 ») : la fin, une ponctuation, ou une autre
// chose que l'app comprend. « Loyer le premier à 9h » donne une date, « Regarder le premier épisode » et « Travailler une semaine sur un site » non.
const SUITE = "(?= *(?:$|[,;.!?)…#@/]|(?:(?:a |vers |des |de )?\\d{1,2} ?(?:h|:)|(?:a |vers |le |au )?(?:midi|minuit|matin|soir|apres-midi|aprem)|p[1-4]|a (?:partir|compter)|jusqu|pendant|durant|encore|rappel|sans rappel)))";
const MOMENTS = { matin: "09:00", midi: "12:00", "apres-midi": "14:00", aprem: "14:00", soir: "19:00" };
// Les heures dites à la voix : « à neuf heures », « dix-sept heures trente », « huit heures moins le quart ».
const HEURES = { une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19, vingt: 20, "vingt et une": 21, "vingt-deux": 22, "vingt-trois": 23 };
const H = "(vingt[ -]et[ -]une|vingt-deux|vingt-trois|dix-sept|dix-huit|dix-neuf|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt)";
const MINUTES = { cinq: 5, dix: 10, quinze: 15, vingt: 20, "vingt-cinq": 25, trente: 30, "trente-cinq": 35, quarante: 40, "quarante-cinq": 45, cinquante: 50, "cinquante-cinq": 55 };
const MN = "(vingt-cinq|trente-cinq|quarante-cinq|cinquante-cinq|cinq|dix|quinze|vingt|trente|quarante|cinquante)";
// Le même texte sans accents ni majuscules, caractère pour caractère : les positions restent celles du texte de départ.
const plat = (s) => [...s].map((c) => (c === "\u00a0" || c === "\u202f" ? " " : c === "’" || c === "ʼ" ? "'" : c === "œ" || c === "Œ" ? "o" : (c.normalize("NFD")[0] || c).toLowerCase())).join("");

// Un délai, lu à partir de `i` : « 2 h avant », « une demi-heure avant », « la veille à 18h », « 3 jours avant à 9h », « à l'heure ».
// Rend { v, fin, nu } : v = des minutes, ou { jours, heure } (tant de jours avant, à telle heure) ; nu : « avant » n'est pas dit.
const A_TELLE_HEURE = "(?: (?:a )?(\\d{1,2}) ?(?:h|heures?|:) ?(\\d{2})?| (?:au |a )?(matin|midi|soir))?";
const DELAI = new RegExp(`(?:(la veille)${A_TELLE_HEURE}|(a l'heure)|(?:(?:une |1 )?(demi[- ]heure)|(?:un |1 )?(quart d'heure)|(trois quarts d'heure)|${AVANT})(?:( avant)${A_TELLE_HEURE})?)${FIN}`, "uy");
export function unDelai(bas, i = 0) {
  DELAI.lastIndex = i; const m = DELAI.exec(bas); if (!m) return null; const fin = DELAI.lastIndex, a = (h, mn, mot) => (mot ? MOMENTS[mot] : h === undefined ? null : Number(h) < 24 && Number(mn || 0) < 60 ? `${h.padStart(2, "0")}:${mn || "00"}` : undefined);
  if (m[1]) { const heure = a(m[2], m[3], m[4]); return heure === undefined ? null : { v: heure ? { jours: 1, heure } : 1440, fin, nu: false }; }
  if (m[5]) return { v: 0, fin, nu: false };
  const v = m[6] ? 30 : m[7] ? 15 : m[8] ? 45 : minutesAvant(m[9], m[10], m[11]), nu = !m[12], heure = a(m[13], m[14], m[15]); if (v === null || heure === undefined) return null;
  if (heure) return v && v % 1440 === 0 ? { v: { jours: v / 1440, heure }, fin, nu } : null;   // « 2 h avant à 9h » ne veut rien dire
  if (nu && m[10]?.[0] === "h" && nombre(m[9]) > 6 && nombre(m[9]) < 24) return null;   // « 18h » est une heure, « 2h » et « 48h » des durées
  return { v, fin, nu };
}
// Ce qu'un délai donne pour cette tâche : des minutes, un instant précis, ou rien s'il n'a pas de sens pour elle.
export function rappelPour(v, { jour, heure, repete }) {
  if (!jour) return undefined; if (typeof v === "number") return heure || v % 1440 === 0 ? v : undefined; if (!repete) return `${plus(jour, -v.jours)}T${v.heure}`;
  if (!heure) return undefined; const mn = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3)), n = v.jours * 1440 + mn(heure) - mn(v.heure); return n <= AVANT_MAX ? n : undefined;   // répétée : un délai la suit, un instant non
}
// Les rappels dits dans une phrase : « rappel 1h avant », « rappelle-moi la veille à 18h et 10 min avant », « sans rappel ». Le mot est
// courant dans un titre (« créer le rappel 2 jours avant la livraison ») : `nom` dit qu'il est employé comme un nom, à laisser au titre.
const MOT_RAPPEL = new RegExp(`${DEBUT}(?:(sans (?:aucun )?rappels?)${FIN}|(avec (?:un |des )?)?(?:(rappels?)|rappelle[- ]moi|me rappeler|previens[- ]moi|me prevenir) )`, "gu");
const NOM = /(?:^|[^\p{L}])(?:(?:un|une|le|la|les|des|de|du|ce|cet|ces|mon|mes|ton|tes|son|ses|notre|nos|votre|vos|leurs?|aux?|en|chaque|aucun|premier|second|deuxieme|dernier|nouveau|petit|e?-?mails?|sms|textos?|messages?) |[dl]' ?)$/u;
function rappelsDits(bas) {
  const l = [];
  for (const m of bas.matchAll(MOT_RAPPEL)) {
    if (m[1]) { l.push({ groupe: m.index, debut: m.index, fin: m.index + m[0].length, v: "aucun" }); continue; }
    const suite = [], entre = /(?:, ?(?:et |puis )?| (?:et|puis) )(?:rappel )?/uy; let debut = m.index, i = debut + m[0].length;
    for (let x; (x = unDelai(bas, i)); ) { suite.push({ groupe: m.index, debut, fin: x.fin, v: x.v, nu: x.nu, nom: !m[2] && NOM.test(bas.slice(0, m.index)) }); entre.lastIndex = debut = x.fin; if (!entre.test(bas)) break; i = entre.lastIndex; }
    // « rappel 30 min », sans « avant » : seulement après le titre (« Rappel 30 min demain » peut être un appel d'une demi-heure).
    if (suite.at(-1)?.nu && (!m[3] || !bas.slice(0, m.index).trim())) continue; l.push(...suite);
  }
  return l;
}

// `ecran` : le jour et l'heure que l'écran ajoute quand le texte n'en dit pas ; `choisie` : la date choisie à la main, qui l'emporte. Un
// rappel n'a de sens qu'avec elles.
export function lire(texte, { projets = [], sections = [], projet = null, t = Date.now(), sauf = new Set(), ecran = null, choisie = null } = {}) {
  const brut = String(texte ?? ""), bas = plat(brut), auj = jourLocal(t), pris = [], r = { titre: "", jour: null, heure: null, duree: null, repete: null, priorite: 4, projet: null, section: null, etiquettes: [], rappels: null, compris: [] };
  const laisses = [], libre = (d, f) => ![...pris, ...laisses].some((p) => d < p.fin && f > p.debut);   // laisses : un rappel laissé au titre, à ne pas relire comme une durée
  // Cherche un motif ; `lit(m)` rend ce qui est compris, ou rien si ce n'en est pas un. Une seule lecture par genre, sauf les étiquettes.
  function chercherMotif(genre, motif, lit, plusieurs = false) {
    if (!plusieurs && pris.some((p) => p.genre === genre)) return;
    for (const m of bas.matchAll(new RegExp(DEBUT + motif + FIN, "gu"))) {
      const d = m.index, f = d + m[0].length, cle = `${genre}:${m[0].trim()}`;
      if (sauf.has(cle) && genre === "fin") laisses.push({ debut: d, fin: f });   // une fin refusée reste entière au titre : « jusqu'au 2 janvier » n'y devient pas une date
      if (!libre(d, f) || sauf.has(cle) || ((genre === "jour" || genre === "heure") && JUSQUE.test(bas.slice(0, d))) || (genre === "jour" && AILLEURS.test(bas.slice(0, d)))) continue;
      const lu = lit(m, d, f); if (lu === undefined || lu === null) continue;
      const creneau = genre === "heure" && typeof lu === "object";   // « 12h-13h » : une heure et sa durée, lues ensemble
      pris.push({ debut: d, fin: f, genre, cle, v: creneau ? lu.heure : lu, ...(creneau ? { duree: lu.duree } : {}), texte: brut.slice(d, f).trim() });
      if (!plusieurs) return;
    }
  }
  const coche = "(?: ?!| apres (?:coche|l'avoir coche|avoir coche|l'avoir faite?|chaque fois))?";
  const avecCoche = (m, regle) => (/(?: ?!| apres [a-z' ]+)$/.test(m[0]) ? { ...regle, coche: true } : regle);
  // 0. Rappels, avant tout le reste : « rappel 1h avant » n'est ni une heure ni une durée. Vérifiés à la fin, une fois la date connue.
  const cleRappel = (x) => `rappel:${bas.slice(x.debut, x.fin).trim()}`, dits = rappelsDits(bas), aucun = dits.find((x) => x.v === "aucun" && !sauf.has(cleRappel(x)));
  for (const x of dits) {
    if (!libre(x.debut, x.fin) || (aucun && x !== aucun)) continue;
    if (x.nom || sauf.has(cleRappel(x))) laisses.push({ debut: x.debut, fin: x.debut + bas.slice(x.debut, x.fin).replace(/ avant$/, "").length });
    else pris.push({ debut: x.debut, fin: x.fin, genre: "rappel", cle: cleRappel(x), v: x.v, groupe: x.groupe, texte: brut.slice(x.debut, x.fin).trim() });
  }
  // « le 1er et le 3e lundi du mois » : deux rangs, une règle n'en tient qu'un. Ces mots restent au titre plutôt que d'en perdre la moitié.
  for (const m of bas.matchAll(new RegExp(`${DEBUT}(?:${"(?:tous les|chaque|les?)"} )?${RANG}(?: et |, )(?:le |les )?${RANG} ${QUOI}(?: (?:du|de chaque|des) mois)?${FIN}`, "gu"))) if (JOURS.includes(m[3].replace(/s$/, "")) || /ouvr|trav/.test(m[3])) laisses.push({ debut: m.index, fin: m.index + m[0].length });
  for (const m of bas.matchAll(new RegExp(`${DEBUT}(?:tous les|chaque|les?) ${RANG} ${QUOI} (?:de |d')?(?:chaque|la|l'|tous les|toutes les) ?(?:trimestre|semestre|semaine|an|annee)s?${FIN}`, "gu"))) laisses.push({ debut: m.index, fin: m.index + m[0].length });
  // 1. Répétitions (avant les dates : « tous les lundis » contient un jour, « tous les 15 » un quantième)
  chercherMotif("repete", `un ${J} sur ${N}${coche}`, (m) => avecCoche(m, { u: "s", n: nombre(m[2]), js: [JOURS.indexOf(m[1]) + 1] }));
  const TOUS = "(?:tous les|toutes les|chaque)", MULTI = `(${QUANTIEME}(?:(?:, (?:et )?| et )(?:le )?${QUANTIEME})*)`, UNITE = { j: "j", s: "s", m: "m", a: "a" }, duMois = (m, n, p) => (p ? avecCoche(m, { u: "m", n, ...p }) : undefined);
  const desNumeros = (s) => numeros([...s.matchAll(new RegExp(QUANTIEME, "g"))].map((x) => x[0])), desJours = (s) => [...s.matchAll(new RegExp(J, "g"))].map((x) => JOURS.indexOf(x[1]) + 1), JOURS_DITS = `((?:le |les |du )?${J}s?(?:(?:, (?:et )?| et | ou )(?:le |les |du )?${J}s?)*)(?! prochain| en huit| en quinze)`;
  chercherMotif("repete", `(?:revient |revenir )?${N} (jours?|semaines?|mois|ans?|annees?) apres (?:l'avoir faite?|chaque fois|chaque coche)`, (m) => ({ u: UNITE[m[2][0]], n: nombre(m[1]), coche: true }));
  chercherMotif("repete", `(?:${TOUS}|les?) ${QUANTIEME} et (?:le )?derniers? jours? ${DU_MOIS}${coche}`, (m) => duMois(m, 1, numeros([m[1], "31"])));   // « le 15 et le dernier jour du mois »
  chercherMotif("repete", `${TOUS} ${RANG} ${QUOI} (?:de |d')${M}${coche}`, (m) => avecCoche(m, { u: "a", n: 1, mo: MOIS[m[3]], ...placeDe(m[1], m[2]) }));   // « chaque dernier vendredi de novembre »
  chercherMotif("repete", `(?:${TOUS} ${RANG} ${QUOI}(?: ${DU_MOIS}| mois(?! prochain))|${TOUS} ${RANG} (?:jours?${SUITE}|${QUOI}(?<!jours?)(?! (?:de|du|des) | d'))|les? ${RANG} ${QUOI}(?<!les .*jours) ${DU_MOIS})(?! (?:du|de ce) mois| (?:de |d')${M})${coche}`, (m) => duMois(m, 1, placeDe(m[1] ?? m[3] ?? m[5], m[2] ?? (m[3] ? m[4] ?? "jour" : m[6]))));
  chercherMotif("repete", `${TOUS} (?:${N} )?mois,? (?:le )?${RANG} ${QUOI}${coche}`, (m) => duMois(m, nombre(m[1]), placeDe(m[2], m[3])));
  chercherMotif("repete", `${TOUS} (?:${N} )?mois,? le ${MULTI}(?! ${M})${coche}`, (m) => duMois(m, nombre(m[1]), desNumeros(m[2])));
  chercherMotif("repete", `(?:${TOUS}|les?) ${MULTI} ${DU_MOIS}${coche}`, (m) => duMois(m, 1, desNumeros(m[1])));
  chercherMotif("repete", `${TOUS} (?:${N} )?(?:ans?|annees?),? le ${RANG} ${QUOI} (?:de |d')${M}${coche}`, (m) => avecCoche(m, { u: "a", n: nombre(m[1]), mo: MOIS[m[4]], ...placeDe(m[2], m[3]) }));
  chercherMotif("repete", `${TOUS} (?:${N} )?(?:ans?|annees?),? le ${QUANTIEME} ${M}(?! \\d{4})${coche}`, (m) => (quantieme(m[2]) >= 1 && quantieme(m[2]) <= 31 ? avecCoche(m, { u: "a", n: nombre(m[1]), mo: MOIS[m[3]], jm: quantieme(m[2]) }) : undefined));
  chercherMotif("repete", `(?:${TOUS} (?:${N} )?semaines?|une semaine sur ${N}),? (?:du lundi au vendredi|${JOURS_DITS})${coche}`, (m) => avecCoche(m, { u: "s", n: nombre(m[1] ?? m[2]), js: m[3] ? desJours(m[3]) : [1, 2, 3, 4, 5] }));
  chercherMotif("repete", `une? (jour|semaine|mois|an|annee|week-?end) sur ${N}${coche}(?:${SUITE}|(?= (?:le|du) ))`, (m) => nombre(m[2]) < 2 ? undefined : avecCoche(m, m[1][0] === "w" ? { u: "s", n: nombre(m[2]), js: [6] } : { u: UNITE[m[1][0]], n: nombre(m[2]) }));
  chercherMotif("repete", `${TOUS} (?:${N} )?(trimestre|semestre)s?(?! (?:de|du|des) | d')${coche}`, (m) => avecCoche(m, { u: "m", n: nombre(m[1]) * (m[2][0] === "t" ? 3 : 6) }));
  chercherMotif("repete", `(?:${TOUS} (?:jours? ouvres?|jours? ouvrables?|jours? travailles?|jours? de semaine)|(?:tous les jours|chaque jour),? du lundi au vendredi)${coche}`, (m) => avecCoche(m, { u: "s", n: 1, js: [1, 2, 3, 4, 5] }));
  chercherMotif("repete", `${TOUS} jours? de la semaine${coche}`, (m) => avecCoche(m, { u: "j", n: 1 }));
  chercherMotif("repete", `(?:tous les|toutes les|chaque) (?:${N} )?(jours?|semaines?|mois|ans?|annees?)${coche}`, (m) => {
    const n = nombre(m[1]), u = m[2][0] === "j" ? "j" : m[2][0] === "s" ? "s" : m[2][0] === "m" ? "m" : "a";
    if (u === "j" && n === 15) return avecCoche(m, { u: "s", n: 2 });   // « tous les 15 jours » se dit pour « une semaine sur deux »
    if (u === "j" && n === 8) return avecCoche(m, { u: "s", n: 1 });
    return avecCoche(m, { u, n });
  });
  chercherMotif("repete", `(?:tous les|toutes les|chaque) ${QUANTIEME} ${M}${coche}`, (m) => (quantieme(m[1]) >= 1 && quantieme(m[1]) <= 31 ? avecCoche(m, { u: "a", n: 1, mo: MOIS[m[2]], jm: quantieme(m[1]) }) : undefined));
  chercherMotif("repete", `(?:tous les|chaque) (?:${N} )?${J}s?((?:(?:, | et |,| ou )${J}s?)*)${coche}`, (m) => avecCoche(m, { u: "s", n: nombre(m[1]), js: [m[2], ...[...m[3].matchAll(new RegExp(J, "g"))].map((x) => x[1])].map((j) => JOURS.indexOf(j) + 1) }));
  chercherMotif("repete", `(?:tous les|chaque) (?:week-?ends?)${coche}`, (m) => avecCoche(m, { u: "s", n: 1, js: [6] }));
  chercherMotif("repete", `(?:chaque|tous les|toutes les) fins? de mois${coche}`, (m) => avecCoche(m, { u: "m", n: 1, jm: 31 }));
  chercherMotif("repete", `(?:chaque|tous les) debuts? de mois${coche}`, (m) => avecCoche(m, { u: "m", n: 1, jm: 1 }));
  chercherMotif("repete", `(?:tous les|chaque) ${QUANTIEME}${coche}${SUITE}`, (m) => duMois(m, 1, numeros([m[1]])));
  // « chaque lundi soir » : le moment de la journée, dit juste après, donne l'heure (une heure dite l'emporte). « matin et soir » reste au titre.
  const rythme = pris.find((p) => p.genre === "repete"), moment = rythme && bas.slice(rythme.fin).match(/^ (?:le |du |au )?(matin|midi|soir|apres-midi|aprem)(?![\p{L}\p{N}-]| (?:et|ou) )/u);
  if (moment && libre(rythme.fin, rythme.fin + moment[0].length)) { rythme.fin += moment[0].length; rythme.moment = MOMENTS[moment[1]]; rythme.texte = brut.slice(rythme.debut, rythme.fin).trim(); }
  // La fin d'une répétition, où qu'elle soit dite : « jusqu'au 30 juin », « jusqu'à fin mars », « encore 5 fois », « pendant 3 semaines ».
  if (pris.some((p) => p.genre === "repete")) {
    chercherMotif("fin", `jusqu'(?:au |a (?:la )?|en )(?:(?:le )?${QUANTIEME} ${M}(?: (\\d{4}))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?|fin (?:de |d'|du )?(?:(mois)|${M}(?: (\\d{4}))?)|${M}(?: (\\d{4}))?|${J})`, (m) => {
      const [a, mo] = parties(auj), le = (an, x, q) => { if (x < 1 || x > 12 || q < 1 || q > 31) return undefined; const d = faire(an ? (an < 100 ? 2000 + an : an) : a, x, q); return { jusqu: an || d >= auj ? d : faire(a + 1, x, q) }; };
      if (m[1]) return le(Number(m[3]) || 0, MOIS[m[2]], quantieme(m[1])); if (m[4]) return le(Number(m[6]) || 0, Number(m[5]), Number(m[4])); if (m[7]) return { jusqu: faire(a, mo, 31) };
      if (m[12]) return { jusqu: plus(auj, (JOURS.indexOf(m[12]) + 1 - jourSemaine(auj) + 7) % 7 || 7) };
      return le(Number(m[9] ?? m[11]) || 0, MOIS[m[8] ?? m[10]], 31);
    });
    chercherMotif("fin", `(?:encore|pendant) ${N} fois|une derniere fois`, (m) => ({ reste: m[1] ? nombre(m[1]) : 1 }));
    chercherMotif("fin", `(?:pendant|durant) ${N} (jours?|semaines?|mois|ans?|annees?)`, (m) => ({ pendant: nombre(m[1]), u: UNITE[m[2][0]] }));
  }
  // 2. Dates
  const POUR = "(?:pour |d'ici |avant |a (?:partir|compter) (?:de |d'|du )?)?";
  const duMoisProchain = (q) => { const [a, mo] = parties(auj), [a2, m2] = plusMois(a, mo, 1); return q(a2, m2); }, auRang = (p, a, mo) => premiere({ u: "a", n: 1, mo, ...p }, faire(a, mo, 1));
  chercherMotif("jour", `${POUR}le ${QUANTIEME} du mois (?:prochain|suivant)`, (m) => (quantieme(m[1]) >= 1 && quantieme(m[1]) <= 31 ? { jour: duMoisProchain((a, mo) => faire(a, mo, quantieme(m[1]))) } : undefined));
  chercherMotif("jour", `${POUR}le ${RANG} ${QUOI} (?:(du mois prochain)|de ce mois|(?:du mois )?(?:de |d')${M}(?: (\\d{4}))?)`, (m) => {   // « le premier lundi du mois prochain », « le dernier vendredi de mars »
    const p = placeDe(m[1], m[2]), [a, mo] = parties(auj); if (m[3]) return { jour: duMoisProchain((a2, m2) => auRang(p, a2, m2)) }; if (!m[4]) return { jour: auRang(p, a, mo) };
    const d = auRang(p, Number(m[5]) || a, MOIS[m[4]]); return { jour: m[5] || d >= auj ? d : auRang(p, a + 1, MOIS[m[4]]) };
  });
  chercherMotif("jour", `${POUR}(?:(aujourd'?hui|auj)|ce (soir|matin|midi)|cet (apres-midi|aprem)|(apres[- ]demain)|demain(?: (matin|midi|soir|apres-midi|aprem))?)`, (m) => {
    if (m[1]) return { jour: auj }; if (m[2]) return { jour: auj, heure: MOMENTS[m[2]] }; if (m[3]) return { jour: auj, heure: MOMENTS[m[3]] }; if (m[4]) return { jour: plus(auj, 2) };
    return { jour: plus(auj, 1), ...(m[5] ? { heure: MOMENTS[m[5]] } : {}) };
  });
  chercherMotif("jour", `${POUR}${J}(?! gras)( prochain)?( en huit| en quinze)?(?: (matin|midi|soir|apres-midi|aprem))?`, (m) => {
    const cible = JOURS.indexOf(m[1]) + 1, n = (cible - jourSemaine(auj) + 7) % 7 || 7;   // « lundi », dit un lundi, c'est lundi prochain
    return { jour: plus(auj, n + (m[3] === " en huit" ? 7 : m[3] === " en quinze" ? 14 : 0)), ...(m[4] ? { heure: MOMENTS[m[4]] } : {}) };
  });
  chercherMotif("jour", `(?:pour )?(?:dans|d'ici) ${N} (jours?|semaines?|mois|ans?)`, (m) => {
    const n = nombre(m[1]), [a, mo, j] = parties(auj);
    if (m[2][0] === "j") return { jour: plus(auj, n) }; if (m[2][0] === "s") return { jour: plus(auj, 7 * n) };
    if (m[2][0] === "m") { const [a2, m2] = plusMois(a, mo, n); return { jour: faire(a2, m2, j) }; }
    return { jour: faire(a + n, mo, j) };
  });
  chercherMotif("jour", `${POUR}(?:le |au |du )?${QUANTIEME} (?:du mois (?:de |d'))?${M}(?: (\\d{4}))?`, (m) => {
    const q = quantieme(m[1]), mo = MOIS[m[2]]; if (q < 1 || q > 31) return undefined;
    if (m[3]) return { jour: faire(Number(m[3]), mo, q) };
    const a = parties(auj)[0], d = faire(a, mo, q); return { jour: d >= auj ? d : faire(a + 1, mo, q) };
  });
  chercherMotif("jour", `${POUR}(le |au )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?`, (m) => {   // 15/01, le 1/2, 15/01/2027 ; pas « 24/7 » ni « 1/2 »
    const j = Number(m[2]), mo = Number(m[3]); if (j < 1 || j > 31 || mo < 1 || mo > 12 || (!m[1] && !m[4] && m[3].length < 2)) return undefined;
    if (m[4]) return { jour: faire(m[4].length === 2 ? 2000 + Number(m[4]) : Number(m[4]), mo, j) };
    const a = parties(auj)[0], d = faire(a, mo, j); return { jour: d >= auj ? d : faire(a + 1, mo, j) };
  });
  chercherMotif("jour", `(?:${POUR}le |a (?:partir|compter) du (?=(?:\\d{1,2}|1er)${SUITE}))(\\d{1,2}|1er|premier${SUITE})(?!e\\b|eme|[/:%h€])(?! ?(?:euros?|pieces?|fois|kg|km|min|minutes?|heures?|personnes?|x\\b))`, (m) => {
    const q = quantieme(m[1]); if (q < 1 || q > 31) return undefined;
    const [a, mo] = parties(auj);
    for (let k = 0; k < 14; k++) { const [a2, m2] = plusMois(a, mo, k); if (finDuMois(a2, m2) < q) continue; const d = faire(a2, m2, q); if (d >= auj) return { jour: d }; }
    return undefined;
  });
  chercherMotif("jour", `${POUR}(?:(la semaine prochaine)|(le mois prochain)|(?:ce |le )?(week-?end)|(?:en |a la |la )?(fin (?:de|du) mois))`, (m) => {
    const [a, mo] = parties(auj);
    if (m[1]) return { jour: plus(auj, 8 - jourSemaine(auj)) };
    if (m[2]) { const [a2, m2] = plusMois(a, mo, 1); return { jour: faire(a2, m2, 1) }; }
    if (m[3]) return { jour: plus(auj, (6 - jourSemaine(auj) + 7) % 7) };
    return { jour: faire(a, mo, 31) };
  });
  // 3. Heure : « à 9h », « 14:30 », « 9 heures 30 », « midi ». Un « 2h » nu est une durée, pas une heure.
  const dateAvant = (d) => pris.some((p) => (p.genre === "jour" || p.genre === "repete") && d - p.fin >= 0 && d - p.fin <= 1);
  // D'abord un créneau : « 12h-13h », « de 14h à 15h30 », « 9:00-10:30 ». La fin doit suivre le début.
  const HM = "(\\d{1,2}) ?(?:h|heures?|:) ?(\\d{2})?";
  chercherMotif("heure", `(?:de |a |vers |des |pour )?${HM} ?(?:-|–|—|a|jusqu'a) ?${HM}`, (m) => {
    const h1 = Number(m[1]), m1 = Number(m[2] || 0), h2 = Number(m[3]), m2 = Number(m[4] || 0), duree = h2 * 60 + m2 - (h1 * 60 + m1);
    if (h1 > 23 || m1 > 59 || h2 > 24 || m2 > 59 || duree < 5 || h2 * 60 + m2 > 1440) return undefined;
    return { heure: `${String(h1).padStart(2, "0")}:${String(m1).padStart(2, "0")}`, duree };
  });
  chercherMotif("heure", `(a |vers |des |pour |avant )?(\\d{1,2}) ?(?:h|heures?) ?(\\d{2}(?! ?(?:min|mn)))?( et demie?| et quart)?( du soir| de l'apres-midi| du matin)?`, (m, d, f) => {
    let h = Number(m[2]); const mn = m[3] ? Number(m[3]) : m[4] ? (m[4].includes("quart") ? 15 : 30) : 0;
    if (m[5] && !m[5].includes("matin") && h < 12) h += 12;
    if (h > 23 || mn > 59) return undefined;
    const duree = /^ ?(?:de |d'|par )/.test(bas.slice(f));
    if (!m[1] && !m[5] && !dateAvant(d) && (h < 5 || duree)) return undefined;
    return `${String(h).padStart(2, "0")}:${String(mn).padStart(2, "0")}`;
  });
  chercherMotif("heure", `(a |vers |des )?${H} heures?(?: ${MN})?( et demie?| et quart| moins le quart)?( du soir| de l'apres-midi| du matin)?`, (m, d) => {
    let h = HEURES[m[2].replace(/^vingt[ -]et[ -]une$/, "vingt et une")], mn = m[3] ? MINUTES[m[3]] : m[4] ? (m[4].includes("moins") ? -15 : m[4].includes("quart") ? 15 : 30) : 0;
    if (h === undefined || (!m[1] && !m[5] && !dateAvant(d))) return undefined;   // « travailler deux heures » est une durée
    if (m[5] && !m[5].includes("matin") && h < 12) h += 12;
    if (mn < 0) { h = (h + 23) % 24; mn = 45; }
    return `${String(h).padStart(2, "0")}:${String(mn).padStart(2, "0")}`;
  });
  chercherMotif("heure", `(?:a |vers |des |pour )?(\\d{1,2}):(\\d{2})`, (m) => (Number(m[1]) <= 23 && Number(m[2]) <= 59 ? `${m[1].padStart(2, "0")}:${m[2]}` : undefined));
  chercherMotif("heure", `(?<!-)(?:a |vers |pour )?midi( et demie?)?`, (m, d) => (/(?:ce |demain |apres[- ])$/.test(bas.slice(0, d)) ? undefined : m[1] ? "12:30" : "12:00"));
  chercherMotif("heure", `(?:a |vers )minuit`, () => "00:00");
  // La durée, écrite à part : « 45 min », « pendant 2h », « durant 1 heure 30 ». Elle n'est lue que si la tâche a une heure.
  const aUneHeure = () => pris.some((p) => p.genre === "heure" || (p.genre === "jour" && p.v.heure) || p.moment);
  if (aUneHeure() && !pris.some((p) => p.duree)) {
    chercherMotif("duree", `(?:pendant |durant |pour )?(\\d{1,3}) ?(?:min|mn|minutes?)`, (m) => dureeValide(Number(m[1])) ?? undefined);
    chercherMotif("duree", `(?:pendant|durant) (\\d{1,2}) ?(?:h|heures?) ?(\\d{2})?`, (m) => dureeValide(Number(m[1]) * 60 + Number(m[2] || 0)) ?? undefined);
  }
  // 4. Priorité, projet, étiquettes
  chercherMotif("priorite", `p([1-4])`, (m) => Number(m[1]));
  chercherMotif("priorite", `priorite (?:numero )?([1-4]|une?|deux|trois|quatre)`, (m) => Math.min(4, nombre(m[1])));
  // « #papioca », « #la fougère », « #beaujardin », ou le début d'un nom s'il ne désigne qu'un projet (« #papi »).
  const noms = projets.filter((p) => p.actif !== false).map((p) => ({ id: p.id, n: normaliser(p.nom) })).filter((p) => p.n).sort((a, b) => b.n.length - a.n.length);
  const sur = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!pris.some((p) => p.genre === "projet")) for (const m of bas.matchAll(/(?<![\p{L}\p{N}])#(?=[\p{L}\p{N}])/gu)) {
    const d = m.index, reste = bas.slice(d + 1); let id = null, long = 0;
    for (const p of noms) { const x = reste.match(new RegExp("^" + p.n.split(" ").map(sur).join("[^\\p{L}\\p{N}]*") + "(?![\\p{L}\\p{N}])", "u")); if (x) { id = p.id; long = x[0].length; break; } }
    if (!id) { const mot = reste.match(/^[\p{L}\p{N}]+/u)[0], l = mot.length >= 3 ? noms.filter((p) => p.n.replace(/ /g, "").startsWith(mot)) : []; if (l.length === 1) { id = l[0].id; long = mot.length; } }
    if (!id) continue; const f = d + 1 + long, cle = `projet:${bas.slice(d, f)}`;
    if (!libre(d, f) || sauf.has(cle)) continue;
    pris.push({ debut: d, fin: f, genre: "projet", cle, v: id, texte: brut.slice(d, f) }); break;
  }
  // « /à faire » : une section du projet dit (#…), sinon du projet de l'écran (`projet`), sinon la seule section de ce nom.
  const dit = pris.find((p) => p.genre === "projet")?.v || projet || null, secs = [...(sections instanceof Map ? sections.values() : sections)].filter((x) => !dit || x.projet === dit).map((x) => ({ x, n: normaliser(x.nom) })).filter((y) => y.n).sort((a, b) => b.n.length - a.n.length);
  if (secs.length) for (const m of bas.matchAll(/(?<![\p{L}\p{N}/:.])\/(?=[\p{L}\p{N}])/gu)) {
    const d = m.index, reste = bas.slice(d + 1); let trouve = null, long = 0;
    for (const y of secs) { const z = reste.match(new RegExp("^" + y.n.split(" ").map(sur).join("[^\\p{L}\\p{N}]*") + "(?![\\p{L}\\p{N}])", "u")); if (z) { if (secs.filter((o) => o.n === y.n).length === 1) { trouve = y.x; long = z[0].length; } break; } }
    if (!trouve) { const mot = reste.match(/^[\p{L}\p{N}]+/u)[0], c = mot.length >= 3 ? secs.filter((y) => y.n.replace(/ /g, "").startsWith(mot)) : []; if (c.length === 1) { trouve = c[0].x; long = mot.length; } }
    if (!trouve) continue; const f = d + 1 + long, cle = `section:${bas.slice(d, f)}`;
    if (!libre(d, f) || sauf.has(cle)) continue;
    pris.push({ debut: d, fin: f, genre: "section", cle, v: trouve.id, de: trouve.projet, texte: brut.slice(d, f) }); break;
  }
  for (const m of bas.matchAll(/(?<![^\s(])@([\p{L}\p{N}_-]+)/gu)) { const d = m.index, f = d + m[0].length, cle = `etiquette:${m[0]}`, v = etiquette(brut.slice(d, f)); if (v && libre(d, f) && !sauf.has(cle)) pris.push({ debut: d, fin: f, genre: "etiquette", cle, v, texte: brut.slice(d, f) }); }

  // Le titre : le texte sans ce qui a été compris.
  let titre = ""; { let i = 0; for (const p of [...pris].sort((a, b) => a.debut - b.debut)) { titre += brut.slice(i, p.debut) + " "; i = p.fin; } titre += brut.slice(i); }
  titre = titre.replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim().replace(/^[,;:.\-–—\s]+/, "").replace(/(?:[\s,;:\-–—]+|\s+(?:à|a|le|pour|vers|et|dès))+$/i, "").trim();
  if (pris.length && /^\p{Ll}/u.test(titre) && pris.some((p) => p.debut === 0)) titre = maj(titre);
  r.titre = titrePropre(titre);
  for (const p of pris.sort((a, b) => a.debut - b.debut)) {
    if (p.genre === "repete") { r.repete = regleValide(p.v); if (p.moment && !r.heure) r.heure = p.moment; }
    else if (p.genre === "jour") { r.jour = p.v.jour; if (p.v.heure && !r.heure) r.heure = p.v.heure; }
    else if (p.genre === "heure") { r.heure = p.v; if (p.duree) r.duree = p.duree; }
    else if (p.genre === "duree") r.duree = p.v;
    else if (p.genre === "priorite") r.priorite = p.v;
    else if (p.genre === "projet") r.projet = p.v;
    else if (p.genre === "section") { r.section = p.v; r.projet = p.de; }
    else if (p.genre === "etiquette" && !r.etiquettes.includes(p.v) && r.etiquettes.length < MAX_ETIQUETTES) r.etiquettes.push(p.v);
  }
  const heureDite = pris.find((p) => p.genre === "heure"); if (heureDite) r.heure = heureDite.v;   // « demain soir à 20h » : l'heure dite l'emporte
  if (r.repete) {   // la première date qui convient, à partir d'aujourd'hui ou du jour dit (« à partir du 5 janvier ») ; puis la fin
    const des = pris.find((p) => p.genre === "jour" && / ?a (?:partir|compter) /.test(p.cle.replace(":", " ")));
    if (des && !/\d{4}/.test(des.cle) && ecart(auj, r.jour) > 335) des.v = { jour: (r.jour = auj) };   // « à partir du 5 janvier », dit le 13 : c'est déjà commencé, pas dans un an
    if (!r.jour || des) r.jour = premiere(r.repete, r.jour || auj);
    const f = pris.find((p) => p.genre === "fin");
    const fini = (l) => lire(texte, { projets, sections, projet, t, ecran, choisie, sauf: new Set([...sauf, l]) });
    if (f?.v.pendant) { const { pendant: n, u } = f.v, [a, mo, j] = parties(r.jour), [a2, m2] = plusMois(a, mo, n); f.v = { jusqu: plus(u === "j" ? plus(r.jour, n) : u === "s" ? plus(r.jour, 7 * n) : u === "m" ? faire(a2, m2, j) : faire(a + n, mo, j), -1) }; if (!apres({ ...r.repete, ...f.v }, r.jour, r.jour)) return fini(f.cle); }   // « les vacances, chaque année, pendant 2 semaines » : la durée de la chose, pas une fin
    if (f?.v.jusqu && f.v.jusqu < r.jour) return fini(f.cle);   // une fin déjà passée n'en est pas une : ces mots restent au titre
    if (f) r.repete = regleValide({ ...r.repete, ...f.v });
  }
  if (r.heure && !r.jour) r.jour = r.heure > heureLocale(t) ? auj : plus(auj, 1);   // une heure seule : aujourd'hui si elle n'est pas passée, sinon demain
  const rappels = pris.filter((p) => p.genre === "rappel");
  if (rappels.length) {
    // Un rappel dit est suivi de la fin, d'une ponctuation ou d'une autre chose comprise ; et la tâche a de quoi le placer. Sinon ces mots
    // appartiennent au titre : tout est relu sans eux.
    const q = choisie || (r.jour ? r : ecran || {}), suivi = (p) => /^\s*(?:$|[,;.:!?)…–—-])/.test(bas.slice(p.fin)) || [...pris, ...laisses].some((o) => o !== p && o.debut >= p.fin && !bas.slice(p.fin, o.debut).trim());
    for (const p of rappels) p.vaut = p.v === "aucun" ? (q.jour ? p.v : undefined) : rappelPour(p.v, q);
    const faux = new Set(rappels.filter((p) => p.vaut === undefined || !suivi(p)).map((p) => p.groupe));
    if (faux.size) return lire(texte, { projets, sections, projet, t, ecran, choisie, sauf: new Set([...sauf, ...rappels.filter((p) => faux.has(p.groupe)).map((p) => p.cle)]) });
    for (const p of rappels) p.v = p.vaut; r.rappels = rappelsPropres(aucun ? [] : rappels.map((p) => p.v));
  }
  if (!r.projet && !sauf.has("projet:mot")) { const p = classer(r.titre, projets); if (p) { r.projet = p; pris.push({ genre: "projet", cle: "projet:mot", v: p, texte: "" }); } }
  r.compris = pris.map((p) => ({ genre: p.genre, cle: p.cle, texte: p.texte, v: p.v, ...(p.duree ? { duree: p.duree } : {}), ...(p.moment ? { moment: p.moment } : {}) }));
  return r;
}

// --- Calendrier (À venir : Jour, Semaine, Mois) ---
// Les prochaines fois d'une tâche répétée entre deux jours (au plus `max`), après sa date actuelle. Une tâche répétée « à partir du
// jour où je coche » n'en a pas : sa prochaine date dépend du jour où elle sera cochée.
export function prochainesFois(tache, du, au, max = 62) {
  const r = regleValide(tache.repete), l = []; if (!r || r.coche || !tache.jour || tache.jour > au) return l;
  for (let x = apres(r, tache.jour, tache.jour), k = 0; x && x.jour <= au && l.length < max && k < 800; x = apres(x.repete, x.jour, x.jour), k++) if (x.jour >= du) l.push(x.jour);
  return l;
}
// Ce que le calendrier montre entre deux jours : par jour, les tâches à faire, les prochaines fois des tâches répétées (`fois`) et,
// si on le demande, les tâches terminées (`faite`), posées sur leur jour prévu ou, sans date, sur le jour où elles ont été cochées.
export function vueCalendrier(taches, du, au, { faites = false } = {}) {
  const m = index(taches), jours = new Map(), poser = (jour, x) => { if (jour < du || jour > au) return; if (!jours.has(jour)) jours.set(jour, []); jours.get(jour).push(x); };
  for (const t of aFaire(m)) { if (!t.jour) continue; poser(t.jour, { t, jour: t.jour }); for (const d of prochainesFois(t, du, au)) poser(d, { t, jour: d, fois: true }); }
  if (faites) for (const t of m.values()) if (faite(t, m)) { const jour = t.jour || (t.faite ? jourLocal(t.faite) : null); if (jour) poser(jour, { t, jour, faite: true }); }
  const ordre = (a, b) => (a.t.heure || "99").localeCompare(b.t.heure || "99") || Number(!!a.faite) - Number(!!b.faite) || a.t.priorite - b.t.priorite || parOrdre(a.t, b.t);
  for (const l of jours.values()) l.sort(ordre);
  return jours;
}
// Le créneau d'une tâche dans sa journée, en minutes depuis minuit : jamais au-delà de minuit, jamais moins qu'un quart d'heure à l'écran.
export function creneau(t) { const debut = minutesDe(t.heure), fin = Math.min(1440, debut + (t.duree || DUREE_AFFICHEE)); return { debut: Math.min(debut, 1440 - 15), fin: Math.max(fin, Math.min(1440, debut + 15)) }; }
// Les tâches qui se chevauchent se mettent côte à côte : rend, pour chaque créneau { debut, fin }, sa colonne `x` et le nombre de colonnes `sur` de son groupe.
export function cotes(creneaux) {
  const l = creneaux.map((c, k) => ({ ...c, k })).sort((a, b) => a.debut - b.debut || b.fin - a.fin), s = new Array(creneaux.length);
  let groupe = [], fin = -1, colonnes = [];
  const clore = () => { for (const c of groupe) s[c.k] = { x: c.x, sur: colonnes.length }; groupe = []; colonnes = []; };
  for (const c of l) {
    if (groupe.length && c.debut >= fin) clore();
    let x = colonnes.findIndex((f) => f <= c.debut); if (x < 0) { x = colonnes.length; colonnes.push(0); }
    colonnes[x] = c.fin; c.x = x; groupe.push(c); fin = Math.max(fin, c.fin);
  }
  clore(); return s;
}
// La semaine (du lundi au dimanche) et le mois d'un jour ; les cases d'un mois, semaines entières, du lundi au dimanche.
export const lundiDe = (jour) => plus(jour, 1 - jourSemaine(jour));
export function casesMois(mois) {
  const [a, m] = mois.split("-").map(Number), premier = lundiDe(faire(a, m, 1)), dernier = faire(a, m, 31), n = Math.ceil((ecart(premier, dernier) + 1) / 7) * 7;
  return Array.from({ length: n }, (_, k) => plus(premier, k));
}
