// Quand une tâche prévient : règles pures, les mêmes sur le téléphone (ce qu'il montre) et le serveur (ce qu'il envoie).
// La forme des rappels d'une tâche (`rappels`) est dite dans taches.js.
import { instantLocal, jourLocal, plus } from "./regles.js";
import { libelleHeure, libelleJour, lire, rappelPour, rappelsPropres, unDelai } from "./taches.js";

export const SANS_HEURE = "09:00";   // une tâche sans heure ne prévient que si on lui ajoute un rappel : il part à 9 h
export const PAR_DEFAUT = [0], JOUR = 1440;
export const CHOIX = [0, 5, 15, 30, 60, JOUR], CHOIX_SANS_HEURE = [0, JOUR];

// Ceux qui valent pour cette tâche. Sans heure, il n'y a pas de rappel par défaut, et « 5 min avant » n'a plus de sens : il se tait, et
// revient avec l'heure.
export function rappelsDe(t, defaut = PAR_DEFAUT) {
  const l = t.rappels ?? (t.heure ? defaut ?? PAR_DEFAUT : []); if (t.heure) return l;
  return [...new Set(l.filter((r) => typeof r === "string" || (t.jour && (!r || r >= JOUR))).map((r) => (typeof r === "number" ? r - (r % JOUR) : r)))];
}
// L'instant d'un rappel. Les jours se comptent en jours de calendrier : la veille d'une tâche de 9 h, c'est 9 h, même quand l'heure change dans la nuit.
export function instantDe(t, r) {
  if (typeof r === "string") return instantLocal(r.slice(0, 10), r.slice(11)); if (!t.jour) return null;
  const jours = Math.floor(r / JOUR); return instantLocal(jours ? plus(t.jour, -jours) : t.jour, t.heure || SANS_HEURE) - (t.heure ? r % JOUR : 0) * 60e3;
}
// Tous les instants d'une tâche, un par minute au plus : deux rappels au même moment n'en font qu'un.
export function momentsDe(t, defaut = PAR_DEFAUT) {
  if (t.etat === "supprimee") return []; const vus = new Map();
  for (const r of rappelsDe(t, defaut)) { const ms = instantDe(t, r); if (ms !== null && !vus.has(ms)) vus.set(ms, r); }
  return [...vus].map(([ms, r]) => ({ ms, r })).sort((a, b) => a.ms - b.ms);
}
// Les mêmes rappels que ceux par défaut : la tâche suivra le réglage, s'il change un jour.
export const commeDefaut = (l, t, defaut = PAR_DEFAUT) => (t.heure ? JSON.stringify(rappelsPropres(l)) === JSON.stringify(rappelsPropres(defaut)) : !l.length);

// --- Les mots ---
const duree = (n) => {
  const s = Math.floor(n / 10080), j = Math.floor(n / JOUR), h = Math.floor(n / 60), mn = n % 60;
  if (n % 10080 === 0) return `${s} semaine${s > 1 ? "s" : ""}`; if (n % JOUR === 0) return `${j} jour${j > 1 ? "s" : ""}`;
  return n < 60 ? `${n} min` : `${h} h${mn ? " " + String(mn).padStart(2, "0") : ""}`;
};
export function libelleRappel(r, t = {}, auj = jourLocal()) {
  if (typeof r === "string") return `${libelleJour(r.slice(0, 10), auj, true)} ${libelleHeure(r.slice(11))}`;
  if (t.heure || t.jour === undefined) return r ? `${duree(r)} avant` : "À l’heure";
  const q = r < JOUR ? "Le jour même" : r === JOUR ? "La veille" : `${duree(r - (r % JOUR))} avant`; return `${q}, ${libelleHeure(SANS_HEURE)}`;
}
// Sur la ligne « Rappel » : le premier, et combien d'autres.
export function resumeRappels(l, t, auj) { return l.length ? libelleRappel(l[0], t, auj) + (l.length > 1 ? ` +${l.length - 1}` : "") : "Aucun"; }

// Ce que dit la notification. Titre : la tâche. Dessous : dans combien de temps, quand, et le projet.
export function annonce(t, r, ms, projet = "") {
  const auj = jourLocal(ms), h = t.heure ? libelleHeure(t.heure) : "", mots = [];
  if (typeof r === "number" && r > 0 && r < JOUR && t.heure) mots.push(`Dans ${duree(r)}`, h);
  else if (typeof r === "number" && r === 0 && t.heure) mots.push(h);
  else if (t.jour) mots.push([libelleJour(t.jour, auj), h].filter(Boolean).join(" "));
  else mots.push("Rappel");
  return { titre: String(t.titre).slice(0, 180), corps: [...mots, projet].filter(Boolean).join(" · ") };
}

// --- Écrire un rappel : « 2 h avant », « 45 min », « la veille à 18h », « demain 18h ». Rend { r } ou { erreur }. ---
// `modele` : le rappel par défaut des réglages, qui vaut pour toutes les tâches ; une date ou une heure précise n'y a pas de sens.
const plat = (s) => String(s ?? "").toLowerCase().replace(/[’`]/g, "'").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(), DATE = "Choisis d’abord une date.";
export function lireRappel(texte, t, maintenant = Date.now(), modele = false) {
  const x = plat(texte).replace(/^le jour meme$/, "a l'heure"); if (!x) return { erreur: "" };
  const d = unDelai(x), reste = d ? x.slice(d.fin) : "", passe = (r) => (instantLocal(r.slice(0, 10), r.slice(11)) > maintenant ? { r } : { erreur: "C’est déjà passé." });
  if (d && /^(?:, ?| (?:et|puis) )/.test(reste)) return { erreur: "Un rappel à la fois." };
  if (d && !reste) {
    if (!t.jour) return { erreur: DATE }; if (modele && typeof d.v !== "number") return { erreur: "Écris plutôt « 2 h avant »." };
    const r = rappelPour(d.v, t); return r === undefined ? { erreur: "Sans heure : en jours, ou une date." } : typeof r === "string" ? passe(r) : { r };
  }
  if (/^\d+ ?(?:j|jours?|sem|semaines?|h|heures?|min|mn|minutes?) avant$/.test(x)) return { erreur: "30 jours avant au plus." };
  if (modele) return { erreur: "Écris plutôt « 2 h avant »." };
  const l = lire(texte, { t: maintenant }); if (l.titre || l.repete || (!l.jour && !l.heure)) return { erreur: "Pas compris. Écris « 2 h avant »." };
  if (t.repete) return { erreur: "Tâche répétée : écris « 2 h avant »." };   // une date précise ne suivrait pas la tâche
  const seule = l.heure && !l.compris.some((p) => p.genre === "jour"), jour = seule && t.jour ? t.jour : l.jour; return passe(`${jour}T${l.heure || SANS_HEURE}`);   // une heure seule : le jour de la tâche
}
