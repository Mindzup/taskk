// La feuille « Depuis Todoist » : choisir les fichiers, tout voir, décocher ce qu'on ne veut pas, puis ajouter. Rien n'est écrit avant
// « Ajouter ». La lecture des fichiers et les numéros (relancer ne double rien) sont dans todoist.js.
import { agirTous, monde, reglerProjet } from "./base.js";
import { $, $$, dire, fermerFeuille, h, icone, ouvrirFeuille } from "./ui.js";
import { etiquetteConnue } from "./taches.js";
import { libelleDate } from "./planifier.js";
import { NOM_PROJET, comparer, gestes, lireFichiers, projetPour } from "./todoist.js";

let lus = [], occupe = false;   // les projets lus, avec l'état de chaque ligne
const montrees = (p) => p.lignes.filter((l) => l.etat !== "deja"), n = (x, un, des = un + "s") => `${x} ${x > 1 ? des : un}`;
const ETATS = { otee: "Supprimée ici", jumelle: "Une tâche du même nom existe" };

function montrer(apercu) {
  $("#importer-choix").hidden = apercu; $("#importer-apercu").hidden = !apercu; if (!apercu) { $("#importer-ok").hidden = true; $("#importer .fermer").hidden = false; }
}
function avis(texte) { const p = $("#importer-avis"); p.textContent = texte; p.hidden = !texte; }
function compter() {
  const toutes = lus.flatMap((p) => p.lignes), prises = toutes.filter((l) => l.pris).length, deja = toutes.filter((l) => l.etat === "deja").length, neufs = lus.filter((p) => p.neuf && p.lignes.some((l) => l.pris)).length, doutes = toutes.filter((l) => l.etat !== "deja" && l.doutes.length).length;
  const b = $("#importer-ok"); b.textContent = prises ? `Ajouter ${prises}` : "Ajouter"; b.disabled = occupe || !prises; b.hidden = deja === toutes.length; $("#importer .fermer").hidden = !b.hidden;
  $("#importer-compte").textContent = !toutes.length ? "Aucune tâche dans ces fichiers." : deja === toutes.length ? "Tout est déjà là." : [`${n(prises, "tâche")} à ajouter`, neufs && n(neufs, "nouveau projet", "nouveaux projets"), deja && `${deja} déjà là`].filter(Boolean).join(" · ");
  $("#importer-filtre").hidden = !doutes; $('#importer-filtre [data-montrer="doutes"]').textContent = `À vérifier ${doutes}`;
  for (const t of $$("#importer-liste [data-projet]")) { const l = montrees(lus[t.dataset.projet]); t.textContent = l.some((x) => x.pris) ? "Tout décocher" : "Tout cocher"; }
  for (const c of $$("#importer-liste [data-ligne]")) { const [p, k] = c.dataset.ligne.split(":"); c.setAttribute("aria-checked", String(!!lus[p].lignes[k].pris)); }
}
function dessiner() {
  const seuls = $('#importer-filtre [data-montrer="doutes"]').getAttribute("aria-pressed") === "true";
  const ligne = (p, i) => (l, k) => {
    if (l.etat === "deja" || (seuls && !l.doutes.length)) return "";
    const s = l.parent ? null : p.sections.find((x) => x.id === l.section)?.nom, dit = [l.jour && libelleDate(l), l.priorite < 4 && `P${l.priorite}`, s, ...l.etiquettes.map((e) => "@" + e)].filter(Boolean).join(" · "), doutes = [ETATS[l.etat], ...l.doutes].filter(Boolean).join(" · ");
    return `<li><button type="button" class="ligne${l.parent && !seuls ? " retrait" : ""}" role="checkbox" aria-checked="${!!l.pris}" data-ligne="${i}:${k}">${icone("coche")}<span class="l1">${h(l.titre)}</span>${dit || doutes ? `<span class="l2 entier">${h(dit)}${dit && doutes ? " · " : ""}${doutes ? `<b>${h(doutes)}</b>` : ""}</span>` : ""}</button></li>`;
  };
  const restes = lus.flatMap((p) => p.restes.map((r) => [p.boite ? "Boîte de réception" : p.nom, r]));
  $("#importer-liste").innerHTML = lus.map((p, i) => {
    const l = montrees(p), corps = p.lignes.map(ligne(p, i)).join(""); if (!corps) return "";
    return `<section><div class="entete"><h2>${h(p.boite ? "Boîte de réception" : p.nom.slice(0, NOM_PROJET))}<span class="compte">${l.length}</span></h2><button type="button" class="lien" data-projet="${i}"></button></div><ul class="lignes">${corps}</ul></section>`;
  }).join("") + (restes.length ? `<section><div class="entete"><h2>Pas repris<span class="compte">${restes.length}</span></h2></div><ul class="lignes">${restes.map(([ou, r]) => `<li><div class="ligne"><span class="l2 entier">${h(ou)} · ${h(r)}</span></div></li>`).join("")}</ul></section>` : "");
  compter();
}
// Une sous-tâche ne part pas sans sa tâche : cocher l'une coche l'autre, décocher la tâche décoche ses sous-tâches.
function basculer(p, l) {
  l.pris = !l.pris; if (!l.pris) { for (const x of p.lignes) if (x.parent === l.id && x.etat !== "deja") x.pris = false; }
  else { const mere = p.lignes.find((x) => x.id === l.parent); if (mere && mere.etat !== "deja") mere.pris = true; }
  compter();
}
async function choisir(fichiers) {
  if (!fichiers.length || occupe) return; occupe = true; avis("Lecture…");
  try {
    const { projets, refuses } = await lireFichiers(await Promise.all(fichiers.map(async (f) => ({ nom: f.name, octets: new Uint8Array(await f.arrayBuffer()), date: f.lastModified }))));
    avis(refuses.map((r) => `${r.nom} : ${r.raison}.`).join(" ")); if (!projets.length) return;
    lus = comparer(projets, monde); for (const r of refuses) lus[0].restes.push(`${r.nom} : ${r.raison}`);
    for (const b of $$("#importer-filtre button")) b.setAttribute("aria-pressed", String(b.dataset.montrer === "tout"));
    montrer(true); occupe = false; dessiner(); $("#importer").scrollTop = 0;
  } catch { avis("Ce fichier ne se lit pas."); } finally { occupe = false; $("#importer-champ").value = ""; }
}
async function ajouter() {
  const pris = lus.filter((p) => p.lignes.some((l) => l.pris && l.etat !== "deja")); if (!pris.length || occupe) return;
  occupe = true; compter(); $("#importer-ok").textContent = "Ajout…"; const liste = [], t = Date.now();
  try {
    for (const p of pris) {
      const nom = p.nom.slice(0, NOM_PROJET).trim(); if (!p.boite && !projetPour(p, monde.projets)) await reglerProjet({ nom, mots: [nom.toLowerCase()], actif: true, favori: false, parent: null });
      const projet = p.boite ? null : projetPour(p, monde.projets)?.id; if (projet === undefined) throw new Error("projet");
      liste.push(...gestes(p, { projet, sections: monde.sections, taches: monde.taches, t: t + liste.length, connue: (e) => etiquetteConnue(monde.taches, e) }));
    }
  } catch { occupe = false; comparer(lus, monde); dessiner(); $("#importer-compte").textContent = "Pas de réseau : aucune tâche n’est ajoutée. Réessaie."; return; }   // les projets déjà créés seront retrouvés
  agirTous(liste); occupe = false; lus = [];
  const faites = liste.filter(([type]) => type !== "s.poser").map(([, id]) => id); fermerFeuille($("#importer")); fermerFeuille($("#reglages"));
  dire(`${n(faites.length, "tâche")} ${faites.length > 1 ? "ajoutées" : "ajoutée"}.`, { temps: 9000, actions: [{ nom: "Annuler", faire: () => { agirTous(faites.map((id) => ["t.supprimer", id, {}])); dire("Import annulé."); } }] });
}
export function brancherImporter() {
  const champ = $("#importer-champ"), liste = $("#importer-liste");
  $("#importer-ouvrir").addEventListener("click", () => { if (!lus.length) { montrer(false); avis(""); } ouvrirFeuille($("#importer")); });   // refermée par mégarde : l'aperçu est encore là
  $("#importer-fichiers").addEventListener("click", () => champ.click()); champ.addEventListener("change", () => choisir([...champ.files]));
  $("#importer-filtre").addEventListener("click", (e) => { const b = e.target.closest("[data-montrer]"); if (!b) return; for (const x of $$("#importer-filtre button")) x.setAttribute("aria-pressed", String(x === b)); dessiner(); });
  liste.addEventListener("click", (e) => {
    const c = e.target.closest("[data-ligne]"), t = e.target.closest("[data-projet]"); if (occupe) return;
    if (c) { const [p, k] = c.dataset.ligne.split(":"); basculer(lus[p], lus[p].lignes[k]); }
    if (t) { const l = montrees(lus[t.dataset.projet]), oui = !l.some((x) => x.pris); for (const x of l) x.pris = oui; compter(); }
  });
  // Glisser les fichiers dans la fenêtre, sur un ordinateur. (voir.js ne prend que les images, et pas ici.)
  const feuille = $("#importer"), depot = (e) => { if (![...(e.dataTransfer?.types || [])].includes("Files")) return false; e.preventDefault(); e.stopPropagation(); return true; };
  feuille.addEventListener("dragover", (e) => { if (depot(e)) { e.dataTransfer.dropEffect = occupe ? "none" : "copy"; feuille.toggleAttribute("data-depot", !occupe); } });
  feuille.addEventListener("dragleave", (e) => { if (!feuille.contains(e.relatedTarget)) feuille.removeAttribute("data-depot"); });
  feuille.addEventListener("drop", (e) => { if (!depot(e)) return; feuille.removeAttribute("data-depot"); const l = [...e.dataTransfer.files]; if (!l.length || occupe) return; if (!$("#importer-apercu").hidden) { lus = []; montrer(false); } choisir(l); });
  $("#importer-autres").addEventListener("click", () => { if (occupe) return; lus = []; montrer(false); avis(""); });
  $("#importer-ok").addEventListener("click", ajouter);
}
