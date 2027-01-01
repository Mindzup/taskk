// Ce qu'une IA a changé, et comment le défaire : règles pures, les mêmes sur le téléphone (ce qu'il montre) et le serveur (ce qu'il annule).
import { libelleCreneau, libelleJour, libelleRepete } from "./taches.js";
import { libelleRappel } from "./moments.js";
import { jourLocal } from "./regles.js";

// Ce qui va ensemble : une date sans son heure, ou un projet sans sa section, ne voudrait plus rien dire.
const ENSEMBLE = { tache: [["jour", "heure", "duree", "repete", "rj"], ["projet", "section"], ["etat", "faite", "fois", "tour", "prec"]], idee: [["projet", "par"], ["etat", "tache"]] };
const pareil = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const cree = (type) => type === "creer" || type === "t.creer";
// Les champs changés par un geste. `apres` vide : ce que la chose est aujourd'hui.
export const champsChanges = (g, x) => (g.avant ? Object.keys(g.avant).filter((c) => c !== "fuseau" && !pareil(g.avant[c], (g.apres || x || {})[c])) : []);
// Le geste qui défait celui-là, d'après ce que la chose est aujourd'hui (`x`). `reste` : une partie a changé depuis, elle est laissée telle quelle.
export function aDefaire(sorte, g, x) {
  if (!x) return { reste: cree(g.type) ? false : true };   // effacée pour de bon depuis
  if (cree(g.type)) return sorte === "tache" ? (x.etat === "supprimee" ? {} : { geste: { type: "t.supprimer" } }) : x.etat === "active" ? { geste: { type: "corbeille" } } : { reste: x.etat === "tache" };
  const l = champsChanges(g, x); if (!l.length) return {};
  const apres = g.apres || x, bouge = (c) => !pareil(apres[c], x[c]), groupe = (c) => ENSEMBLE[sorte].find((e) => e.includes(c)) || [c];
  const tout = ["t.cocher", "t.decocher"].includes(g.type);   // une tâche répétée cochée change de date et de tour : tout revient, ou rien
  const champs = tout ? (l.some(bouge) ? [] : l) : l.filter((c) => !groupe(c).some(bouge));
  return { reste: champs.length < l.length, ...(champs.length ? { geste: { type: sorte === "tache" ? "t.annuler" : "annuler", cible: g.op, champs } } : {}) };
}

// --- Les mots : ce qui s'est passé, en une ligne ---
const court = (s, n = 60) => { const x = String(s ?? "").replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n - 1).trimEnd() + "…" : x; };
const quand = (x, auj) => (x.jour ? [libelleJour(x.jour, auj), x.heure ? libelleCreneau(x.heure, x.duree) : ""].filter(Boolean).join(" ") : "sans date");
// `c` : { projets, sections (Map ou liste) }. Rend { nom, quoi } : la chose, et ce qui lui est arrivé.
export function raconter(g, sorte, x, c, auj = jourLocal()) {
  const apres = g.apres || x || {}, nom = court(sorte === "idee" ? apres.texte ?? g.avant?.texte : apres.titre ?? g.avant?.titre, 80) || (sorte === "idee" ? "Idée" : "Tâche"), a = g.avant || {};
  const projet = (id) => c.projets.find((p) => p.id === id)?.nom || (sorte === "idee" ? "sans projet" : "boîte de réception"), section = (id) => [...(c.sections?.values?.() || [])].find((s) => s.id === id)?.nom;
  const fixe = { creer: "Idée ajoutée", "t.creer": apres.parent ? "Sous-tâche ajoutée" : "Tâche ajoutée", corbeille: "Idée à la corbeille", restaurer: "Idée remise", tache: "Idée devenue une tâche", "t.supprimer": "Tâche supprimée", "t.remettre": "Tâche remise", "t.cocher": "Tâche terminée", "t.decocher": "Tâche remise à faire", revoir: "Revient dans Discover" }[g.type];
  const un = fixe || (g.type === "delai" ? `Revient ${libelleJour(jourLocal(apres.attend), auj).toLowerCase()}` : ""); if (un) return { nom, quoi: un, lignes: [un] };
  const l = new Set(champsChanges(g, x)), dits = [], de = (quoi, avant, maintenant) => dits.push(`${quoi} : ${avant} → ${maintenant}`);
  if (l.has("titre")) dits.push(`titre, avant : ${court(a.titre, 40)}`); if (l.has("texte")) dits.push("texte"); if (l.has("note")) dits.push("description");
  if (l.has("jour") || l.has("heure") || l.has("duree")) de("date", quand(a, auj), quand(apres, auj)); if (l.has("repete")) dits.push(apres.repete ? libelleRepete(apres.repete).toLowerCase() : "plus de répétition");
  if (l.has("rappels")) dits.push(!apres.rappels ? "rappel par défaut" : apres.rappels.length ? `rappel ${apres.rappels.map((r) => libelleRappel(r, apres, auj).toLowerCase()).join(", ")}` : "sans rappel");
  if (l.has("priorite")) de("priorité", "P" + a.priorite, "P" + apres.priorite); if (l.has("projet")) { if (projet(a.projet) !== projet(apres.projet)) de("projet", projet(a.projet), projet(apres.projet)); } else if (l.has("section")) dits.push(`section ${section(apres.section) || "aucune"}`);
  if (l.has("etiquettes")) dits.push("étiquettes " + (apres.etiquettes?.map((e) => "@" + e).join(" ") || "retirées")); const maj = (s) => s[0].toUpperCase() + s.slice(1), s = dits.join(", "); return { nom, quoi: s ? maj(s) : "Modifiée", lignes: s ? dits.map(maj) : ["Modifiée"] };
}
