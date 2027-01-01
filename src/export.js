// Export : un fichier texte lisible sans l'app, ou une sauvegarde complète en JSON.
import MARQUE from "../marque.json" with { type: "json" };   // le nom de l'app, à un seul endroit
import { jourLocal } from "../public/app/regles.js";   // dans le fuseau du compte : worker.js appelle ces fonctions sous `avecFuseau`
import { aFaire, libelleDuree, libelleRepete } from "../public/app/taches.js";
import { libelleRappel } from "../public/app/moments.js";
const date = (ms) => jourLocal(ms).split("-").reverse().join("/"), jour = (j) => j.split("-").reverse().join("/");
const rappel = (r, x) => (typeof r === "string" ? `${jour(r.slice(0, 10))} ${r.slice(11)}` : libelleRappel(r, x).toLowerCase());   // seulement ceux qui ont été choisis pour cette tâche

// « Taskk-2026-12-31.txt » : le nom de l'app, sans accent ni espace. Dans la sauvegarde, « app: "idees" » reste : c'est le format, pas le nom.
const base = MARQUE.nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export";
export const nomFichier = (t, format) => `${base}-${jourLocal(t)}.${format}`;

export function enTexte({ idees, projets, taches = [], images = [] }, t = Date.now(), prenom = "") {
  const nom = new Map(projets.map((p) => [p.id, p.nom])), l = [`${MARQUE.nom} : idées et tâches${prenom && (/^[aeiouhàâäéèêëîïôöûü]/i.test(prenom) ? " d’" : " de ") + prenom}, export du ${date(t)}`, ""];
  const combien = (i) => images.filter((x) => x.idee === i.id && !x.ote).length, dit = (n) => (n ? `, ${n} image${n > 1 ? "s" : ""}` : "");
  const bloc = (titre, liste) => { if (!liste.length) return; l.push(`## ${titre} (${liste.length})`, ""); for (const i of liste) l.push(`- ${i.texte.replace(/\n+/g, "\n  ") || "(sans texte)"}`, `  notée le ${date(i.cree)}${i.etat === "active" && i.attend > t ? `, revient le ${date(i.attend)}` : ""}${i.etat === "tache" ? ", devenue une tâche" : ""}${dit(combien(i))}`, ""); };
  const actives = idees.filter((i) => i.etat === "active" || i.etat === "tache");
  l.push("# Idées", "");
  for (const p of projets) bloc(p.nom, actives.filter((i) => i.projet === p.id));
  bloc("Sans projet", actives.filter((i) => !nom.has(i.projet)));
  bloc("Corbeille", idees.filter((i) => i.etat === "corbeille"));
  if (!idees.length) l.push("Aucune idée pour l'instant.", "");
  const reste = aFaire(taches), ligne = (x) => `- [ ] ${x.parent ? "  " : ""}${x.titre}${x.jour ? ` · ${jour(x.jour)}${x.heure ? " " + x.heure + (x.duree ? ` (${libelleDuree(x.duree)})` : "") : ""}` : ""}${x.repete ? ` · ${libelleRepete(x.repete).toLowerCase()}` : ""}${x.rappels ? ` · rappel : ${x.rappels.map((r) => rappel(r, x)).join(", ") || "aucun"}` : ""}${x.priorite < 4 ? ` · p${x.priorite}` : ""}${x.etiquettes.map((e) => " @" + e).join("")}${combien(x) ? ` · ${combien(x)} image${combien(x) > 1 ? "s" : ""}` : ""}${x.note ? "\n  " + x.note.replace(/\n+/g, "\n  ") : ""}`;
  const blocT = (titre, liste) => { if (!liste.length) return; l.push(`## ${titre} (${liste.length})`, ""); for (const x of liste.filter((y) => !y.parent || !liste.some((z) => z.id === y.parent))) { l.push(ligne(x)); for (const e of reste.filter((y) => y.parent === x.id)) l.push(ligne(e)); } l.push(""); };
  l.push("# Tâches", "");
  blocT("Boîte de réception", reste.filter((x) => !nom.has(x.projet) && !x.parent));
  for (const p of projets) blocT(p.nom, reste.filter((x) => x.projet === p.id && !x.parent));
  if (!reste.length) l.push("Aucune tâche à faire.", "");
  const faites = taches.filter((x) => x.etat === "faite"); if (faites.length) l.push(`## Terminées (${faites.length})`, "", ...faites.map((x) => `- [x] ${x.titre}${x.faite ? ` · ${date(x.faite)}` : ""}`), "");
  return l.join("\n");
}
// Les images elles-mêmes n'y sont pas : elles se lisent une par une (/api/image/…) ; l'app les ajoute.
export async function enJson(env, donnees, t = Date.now()) {
  const [journal, taches] = await env.BASE.batch([env.BASE.prepare("SELECT op, idee, type, t, avant, recu, annule FROM journal ORDER BY recu, t"), env.BASE.prepare("SELECT * FROM taches ORDER BY cree")]);
  return JSON.stringify({ app: "idees", version: 5, exporte: new Date(t).toISOString(), projets: donnees.projets, idees: donnees.idees, taches: taches.results, filtres: donnees.filtres, sections: donnees.sections || [], reglages: donnees.reglages || [], images: donnees.images || [], journal: journal.results }, null, 1);
}
