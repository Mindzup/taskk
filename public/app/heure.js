// L'heure et la durée d'une tâche : un seul panneau, le même partout (feuille des dates, fiche d'une tâche). Il se déplie dans la
// feuille, sous sa ligne, sans rien recouvrir. Des heures courantes en un toucher, un choix précis (heures, minutes de 5 en 5), une heure
// écrite au clavier (« 14h30 », « 1430 », « 9 »), « Aucune » pour la retirer, et la durée juste dessous. Chaque choix est rendu tout de
// suite à la feuille qui l'accueille (`poser`), qui l'enregistre : aucun bouton à trouver.
import { heureLocale, jourLocal } from "./regles.js";
import { heuresUtiles, jourPourHeure, libelleDuree, libelleHeure, lireDuree, lireHeure } from "./taches.js";
import { $, $$, icone } from "./ui.js";

export const DUREES = [15, 30, 60, 120];
const deux = (n) => String(n).padStart(2, "0");
const souris = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

// zone : l'élément où le panneau se dessine. valeur() rend { jour, heure, duree } ; poser({ jour, heure, duree }) reçoit chaque choix.
// Une tâche sans date qui reçoit une heure prend aujourd'hui, ou demain si l'heure est passée : le panneau le dit.
export function panneauHeure(zone, { valeur, poser }) {
  let precis = false, libre = false, mot = "", auto = false;
  zone.classList.add("heure-zone");
  zone.innerHTML = `<div class="h-puces" data-part="heures" role="group" aria-label="Heure"></div>
    <div class="h-precis" data-part="precis" hidden>
      <label class="recherche">${icone("crayon")}<input data-part="texte" placeholder="14h30, 1430, 9…" aria-label="Écrire une heure" autocomplete="off" autocapitalize="none" inputmode="text" enterkeyhint="done" maxlength="8"></label>
      <div class="h-grille jour" data-part="hh" role="group" aria-label="Heures">${Array.from({ length: 24 }, (_, k) => `<button type="button" data-hh="${k}" aria-pressed="false" aria-label="${k} heures"><b>${k}</b></button>`).join("")}</div>
      <div class="h-grille" data-part="mm" role="group" aria-label="Minutes">${Array.from({ length: 12 }, (_, k) => `<button type="button" data-mm="${k * 5}" aria-pressed="false" aria-label="${k * 5} minutes"><b>:${deux(k * 5)}</b></button>`).join("")}</div>
    </div>
    <h3 class="lab">Durée</h3>
    <div class="h-puces" data-part="durees" role="group" aria-label="Durée"><button type="button" class="puce" data-d="0" aria-pressed="false">Aucune</button>${DUREES.map((d) => `<button type="button" class="puce" data-d="${d}" aria-pressed="false">${libelleDuree(d)}</button>`).join("")}<button type="button" class="puce autre" data-role="libre" aria-expanded="false">Autre${icone("bas")}</button></div>
    <label class="recherche" data-part="libre" hidden>${icone("crayon")}<input data-part="duree" placeholder="45 min, 1h30…" aria-label="Écrire une durée" autocomplete="off" autocapitalize="none" enterkeyhint="done" maxlength="10"></label>
    <p class="petit" data-part="mot" role="status" hidden></p>`;
  const part = (nom) => $(`[data-part="${nom}"]`, zone);

  function maj() {
    const v = valeur() || {}, utiles = heuresUtiles(v.jour || jourLocal()), hors = !!v.heure && !utiles.includes(v.heure), ouvert = precis;
    const hh = v.heure ? Number(v.heure.slice(0, 2)) : -1, mm = v.heure ? Number(v.heure.slice(3)) : -1, autreDuree = !!v.duree && !DUREES.includes(v.duree);
    const garde = zone.contains(document.activeElement) ? document.activeElement.dataset.h : undefined;
    part("heures").innerHTML = `<button type="button" class="puce" data-h="" aria-pressed="${!v.heure}">Aucune</button>${utiles.map((x) => `<button type="button" class="puce" data-h="${x}" aria-pressed="${x === v.heure}">${libelleHeure(x)}</button>`).join("")}<button type="button" class="puce autre${hors ? " mise" : ""}" data-role="autre" aria-expanded="${ouvert}" aria-label="${hors ? `Autre heure, ${libelleHeure(v.heure)} choisie` : "Autre heure"}">${hors ? libelleHeure(v.heure) : "Autre"}${icone("bas")}</button>`;   // une heure hors des courantes s'affiche dans « Autre » : la feuille reste courte
    if (garde !== undefined) $(`[data-h="${garde}"]`, zone)?.focus({ preventScroll: true });
    part("precis").hidden = !ouvert;
    for (const b of $$("[data-hh]", zone)) b.setAttribute("aria-pressed", String(Number(b.dataset.hh) === hh));
    for (const b of $$("[data-mm]", zone)) b.setAttribute("aria-pressed", String(Number(b.dataset.mm) === mm));
    for (const b of $$("[data-d]", zone)) { b.setAttribute("aria-pressed", String(Number(b.dataset.d) === (v.heure ? v.duree || 0 : 0))); b.disabled = !v.heure; }
    const l = $('[data-role="libre"]', zone); l.disabled = !v.heure; l.setAttribute("aria-expanded", String(!!v.heure && libre)); l.firstChild.textContent = autreDuree ? libelleDuree(v.duree) : "Autre"; l.classList.toggle("mise", autreDuree);
    part("libre").hidden = !v.heure || !libre;
    const p = part("mot"); p.textContent = mot; p.hidden = !mot;
  }
  function choisir(heure) {
    const v = valeur() || {}; let jour = v.jour || null; mot = "";
    if (heure && (!jour || auto)) { jour = jourPourHeure(heure); auto = true; mot = jour === jourLocal() ? "Pour aujourd’hui." : `Pour demain : ${libelleHeure(heure)} est déjà passé.`; }
    poser({ jour, heure: heure || null, duree: heure ? v.duree || null : null }); maj();
  }
  function durer(duree) { const v = valeur() || {}; if (!v.heure) return; mot = ""; poser({ jour: v.jour, heure: v.heure, duree: duree || null }); maj(); }
  // Ce qui est écrit dans un champ est pris en quittant le champ, par Entrée, ou quand la feuille se ferme.
  function lireTexte() { const z = part("texte"), s = z.value.trim(); if (!s) return; const x = lireHeure(s); if (!x) { mot = "Je ne comprends pas cette heure."; return maj(); } z.value = ""; choisir(x); }
  function lireLibre() { const z = part("duree"), s = z.value.trim(); if (!s) return; const d = lireDuree(s); if (!d) { mot = "Je ne comprends pas cette durée."; return maj(); } z.value = ""; libre = false; durer(d); }

  zone.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.dataset.h !== undefined) { precis = false; return choisir(b.dataset.h); }
    if (b.dataset.role === "autre") { precis = b.getAttribute("aria-expanded") !== "true"; maj(); if (precis && souris()) part("texte").focus(); return; }
    if (b.dataset.hh !== undefined) { const v = valeur() || {}; precis = true; return choisir(`${deux(b.dataset.hh)}:${v.heure ? v.heure.slice(3) : "00"}`); }
    if (b.dataset.mm !== undefined) { const v = valeur() || {}; precis = true; return choisir(`${v.heure ? v.heure.slice(0, 2) : deux((Number(heureLocale().slice(0, 2)) + 1) % 24)}:${deux(b.dataset.mm)}`); }
    if (b.dataset.d !== undefined) { libre = false; return durer(Number(b.dataset.d)); }
    if (b.dataset.role === "libre") { libre = b.getAttribute("aria-expanded") !== "true"; maj(); if (libre) part("duree").focus(); }
  });
  for (const [nom, f] of [["texte", lireTexte], ["duree", lireLibre]]) {
    part(nom).addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); f(); } });
    part(nom).addEventListener("change", f);
    part(nom).addEventListener("input", () => { if (mot) { mot = ""; maj(); } });
  }
  return { maj, ranger() { lireTexte(); lireLibre(); }, replier() { precis = false; libre = false; mot = ""; auto = false; part("texte").value = ""; part("duree").value = ""; maj(); } };
}
