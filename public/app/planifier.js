// Planifier : une seule feuille pour dater une tâche (ou plusieurs). Une date écrite (« demain 9h », « tous les lundis »), des raccourcis,
// un calendrier qui montre la charge de chaque jour, l'heure, la répétition. Un raccourci ou un jour touché valide tout de suite ;
// l'heure, la durée, le rappel et la répétition sont rendus à chaque choix : fermer la feuille, par OK ou en touchant à côté, ne perd rien.
import { jourLocal, plus } from "./regles.js";
import { aFaire, faire, jourPourHeure, jourSemaine, libelleCreneau, libelleJour, libelleRepete, lire, premiere, rappelsPropres, regleValide } from "./taches.js";
import { monde } from "./base.js";
import { $, h, montrer, ouvrirFeuille } from "./ui.js";
import { panneauHeure } from "./heure.js";
import { ligneRappel, ouvrirRappel } from "./rappeler.js";
import { MOIS_COURTS, accorder, ditDates, jourCourt, serrer } from "./repetitions.js";
import { brancherRepeter, ouvrirRepete } from "./repeter.js";

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export { jourCourt };
export const nomMois = (mois, court) => { const m = Number(mois.slice(5, 7)) - 1, n = MOIS_COURTS[m]; return `${court ? n[0].toUpperCase() + n.slice(1) : MOIS[m]} ${mois.slice(0, 4)}`; };   // court : « Déc. 2026 », pour un écran étroit
export const samedi = (auj) => plus(auj, (6 - jourSemaine(auj) + 7) % 7 || 7), lundi = (auj) => plus(auj, 8 - jourSemaine(auj));
export const decaler = (mois, n) => { const k = Number(mois.slice(0, 4)) * 12 + Number(mois.slice(5, 7)) - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; };
// « Demain 9:00 · Chaque lundi », « Demain 14:00 à 15:00 » : une date, son heure, sa durée et sa répétition en une ligne.
export function libelleDate({ jour, heure, repete, duree }, auj = jourLocal()) {
  const seul = repete?.u === "s" && repete.js?.length === 1;   // « Chaque lundi » dit déjà le jour
  return [jour ? [seul ? "" : libelleJour(jour, auj), heure ? libelleCreneau(heure, duree) : ""].filter(Boolean).join(" ") : "", repete ? libelleRepete(repete) : ""].filter(Boolean).join(" · ");
}
// La charge de chaque jour : le nombre de tâches à faire, pour les points des calendriers.
export function charge() { const n = new Map(); for (const t of aFaire(monde.taches)) if (t.jour) n.set(t.jour, (n.get(t.jour) || 0) + 1); return n; }
// Les cases d'un mois : des vides jusqu'au premier jour, puis un bouton par jour. `choisi` : le jour choisi ; `debut` : le premier jour permis.
export function casesDuMois(mois, { choisi = null, debut = null, auj = jourLocal(), points = charge(), rdv } = {}) {   // `rdv` : les jours où Google Agenda a quelque chose
  const [a, m] = mois.split("-").map(Number), n = new Date(Date.UTC(a, m, 0)).getUTCDate(), vide = jourSemaine(faire(a, m, 1)) - 1;
  return '<i></i>'.repeat(vide) + Array.from({ length: n }, (_, k) => caseJour(faire(a, m, k + 1), { choisi, debut, auj, points, rdv: rdv?.has(faire(a, m, k + 1)) })).join("");
}
export function caseJour(jour, { choisi = null, debut = null, auj = jourLocal(), points = charge(), lettre = false, rdv = false } = {}) {
  const c = points.get(jour) || 0, j = Number(jour.slice(8));   // data-c : un, deux ou trois points sous le jour
  return `<button type="button" data-jour="${jour}" class="${jour === auj ? "auj" : jour < auj ? "passe" : ""}${c ? " charge" : rdv ? " rdv" : ""}"${c ? ` data-c="${Math.min(c, 3)}"` : ""} aria-pressed="${jour === choisi}"${debut && jour < debut ? " disabled" : ""} aria-label="${h(libelleJour(jour, auj))}${c ? `, ${c} tâche${c > 1 ? "s" : ""}` : ""}${rdv ? ", rendez-vous" : ""}">${lettre ? `<small>${"LMMJVSD"[jourSemaine(jour) - 1]}</small>` : ""}<b>${j}</b></button>`;
}
export const ENTETE_SEMAINE = ["L", "M", "M", "J", "V", "S", "D"].map((l) => `<small>${l}</small>`).join("");

// --- La feuille ---
let etat = null, suite = null, fin = null, mois = "", envoye = "", panneau = null, ouverture = 0;   // ouverture : le rang de cette ouverture, pour la feuille « Rappel »
// planifier({ jour, heure, duree, repete, rappels, titre, seul }, suite, fin) : `seul` = on ne choisit qu'un jour (plusieurs tâches à la fois) ;
// `heureOuverte` = l'heure est déjà dépliée.
// suite({ jour, heure, duree, repete, rappels }) est appelée à chaque choix qui change quelque chose (elle peut donc l'être plusieurs fois) ;
// fin() une fois la feuille fermée.
export function planifier({ jour = null, heure = null, duree = null, repete = null, rappels = null, titre = "Date", seul = false, heureOuverte = false } = {}, f, apres) {
  const auj = jourLocal(); ouverture++; etat = { jour, heure, duree, repete: regleValide(repete), rappels: rappelsPropres(rappels), seul }; suite = f; fin = apres; envoye = JSON.stringify(propre(etat)); mois = (jour && jour >= auj ? jour : auj).slice(0, 7);
  $("#plan-titre").textContent = titre; $("#plan-texte").value = ""; deplier(false); panneau.replier(); maj(); ouvrirFeuille($("#planifier")); if (heureOuverte) deplierHeure();
}
function deplierHeure() { if ($("#plan-heure-zone").hidden) $("#plan-heure").click(); }
// Ce que la feuille rend : pas d'heure sans jour (aujourd'hui, ou demain si l'heure est passée), pas de durée sans heure ; une répétition
// sans jour commence à sa première date.
function propre(v, auj = jourLocal()) {
  const s = { jour: v.jour || null, heure: v.heure || null, duree: v.heure ? v.duree || null : null, repete: regleValide(v.repete), rappels: rappelsPropres(v.rappels) };
  if (s.repete && !s.jour) s.jour = premiere(s.repete, auj);
  if (s.heure && !s.jour) s.jour = jourPourHeure(s.heure);
  return s;
}
function dit() { if (!etat || !suite) return; const v = propre(etat), cle = JSON.stringify(v); if (cle === envoye) return; envoye = cle; suite(v); }
function ecrite() { const l = etat && lu(); if (l) { etat = { ...etat, ...(etat.seul ? { jour: propre(l).jour } : l) }; $("#plan-texte").value = ""; } }   // la date écrite dans le champ, si elle se comprend
function rendre() { ecrite(); dit(); $("#planifier").close(); }
function deplier(oui) { $("#plan-heure").setAttribute("aria-expanded", String(oui)); $("#plan-heure-zone").hidden = !oui; }
function lu() { const t = $("#plan-texte").value.trim(); if (!t) return null; const l = lire(t, {}); return (l.jour || l.repete) && !l.titre ? { jour: l.jour, heure: l.heure, duree: l.duree, repete: l.repete, rappels: l.rappels ?? etat?.rappels ?? null } : false; }
function maj() {
  if (!etat) return; const auj = jourLocal(), points = charge(), we = jourSemaine(auj) >= 6;
  const rapides = [["Aujourd’hui", auj], ["Demain", plus(auj, 1)], [we ? "Week-end prochain" : "Ce week-end", samedi(auj)], ["Semaine prochaine", lundi(auj)], ...(etat.jour ? [["Sans date", ""]] : [])];
  $("#plan-rapides").innerHTML = rapides.map(([nom, jour]) => `<li><button type="button" class="ligne${jour && jour === etat.jour ? " choisi" : ""}" data-jour="${jour}"><span class="l1">${nom}</span><span class="valeur">${jour ? jourCourt(jour) + (points.get(jour) ? ` · ${points.get(jour)} tâche${points.get(jour) > 1 ? "s" : ""}` : "") : ""}</span></button></li>`).join("");
  $("#plan-mois").textContent = nomMois(mois); $("#plan-avant").disabled = mois <= auj.slice(0, 7);
  $("#plan-jours").innerHTML = ENTETE_SEMAINE + casesDuMois(mois, { choisi: etat.jour, debut: auj, auj, points });
  $("#plan-plus").hidden = etat.seul;
  const mis = (el, texte, oui) => { el.textContent = texte; el.classList.toggle("mis", oui); };
  mis($("#plan-heure-v"), etat.heure ? libelleCreneau(etat.heure, etat.duree) : "Aucune", !!etat.heure); panneau.maj();
  mis($("#plan-repete-v"), etat.repete ? serrer(libelleRepete(etat.repete)) : "Jamais", !!etat.repete); { const d = propre(etat), z = $("#plan-repete-dates"); z.textContent = d.repete ? serrer(ditDates(d.repete, d.jour)) : ""; z.hidden = !d.repete; $("#plan-repete").classList.toggle("longue", $("#plan-repete-v").textContent.length > 24); }
  ligneRappel(propre(etat), $("#plan-rappel-v"), $("#plan-eteint"), auj);
  const l = lu(), zone = $("#plan-lu"); zone.hidden = l === null;
  if (l !== null) { const v = l && propre(l); zone.textContent = v ? `${libelleDate(v, auj)}${points.get(v.jour) ? ` · ${points.get(v.jour)} tâche${points.get(v.jour) > 1 ? "s" : ""} ce jour-là` : ""}. Entrée pour valider.` : "Je ne comprends pas cette date."; }
}
export function brancherPlanifier() {
  const choisir = (e) => { const b = e.target.closest("[data-jour]"); if (!b || b.disabled || !etat) return; etat.jour = b.dataset.jour || null; if (!etat.jour) { etat.heure = null; etat.duree = null; etat.repete = null; } $("#plan-texte").value = ""; rendre(); };   // le jour touché l'emporte sur ce qui était écrit
  $("#plan-rapides").addEventListener("click", choisir); $("#plan-jours").addEventListener("click", choisir);
  $("#plan-avant").addEventListener("click", () => { mois = decaler(mois, -1); maj(); });
  $("#plan-apres").addEventListener("click", () => { mois = decaler(mois, 1); maj(); });
  $("#plan-texte").addEventListener("input", maj);
  $("#plan-texte").addEventListener("keydown", (e) => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); if (lu()) rendre(); });
  // L'heure et la durée : le panneau commun, déplié sous sa ligne. Chaque choix part tout de suite.
  panneau = panneauHeure($("#plan-heure-zone"), {
    valeur: () => (etat ? { jour: etat.jour, heure: etat.heure, duree: etat.duree } : {}),
    poser: (v) => { if (!etat) return; Object.assign(etat, v); if (v.jour) mois = v.jour.slice(0, 7); maj(); dit(); },
  });
  $("#plan-heure").addEventListener("click", () => { const oui = $("#plan-heure-zone").hidden; deplier(oui); if (oui) montrer($("#plan-heure-zone")); });
  $("#plan-rappel").addEventListener("click", () => { if (etat) ouvrirRappel(propre(etat), (r) => { if (!etat) return; etat.rappels = r; maj(); dit(); }, { cle: "date" + ouverture, heure: deplierHeure }); });
  $("#plan-repete").addEventListener("click", () => { if (!etat) return; ouvrirRepete(etat.repete, etat.jour, (r) => {
    if (!etat) return;
    etat.repete = r; if (r) { etat.jour = accorder(r, etat.jour, jourLocal()); mois = (etat.jour < jourLocal() ? jourLocal() : etat.jour).slice(0, 7); }   // la date devient la première qui convient
    maj(); dit();
  }); });
  $("#plan-ok").addEventListener("click", rendre);
  // Fermée de n'importe quelle façon (OK, tirée vers le bas, à côté, Échap) : une date ou une heure encore dans son champ est prise, puis tout est rendu.
  $("#planifier").addEventListener("close", () => { panneau.ranger(); ecrite(); dit(); const f = fin; suite = null; etat = null; fin = null; f?.(); });
  brancherRepeter();
}
