// La feuille « Rappel » : quand une tâche prévient. La même partout (fiche, feuille des dates, ajout rapide, réglages). Plusieurs choix
// possibles, un rappel écrit en français (« 2 h avant », « demain 18h »), « Aucun ». Chaque choix est rendu tout de suite, comme pour
// l'heure : fermer la feuille ne perd rien. Les règles sont dans moments.js, les mêmes que celles du serveur qui envoie.
import { heureLocale, jourLocal } from "./regles.js";
import { RAPPELS_MAX, libelleHeure, libelleJour, rappelsPropres } from "./taches.js";
import { CHOIX, CHOIX_SANS_HEURE, PAR_DEFAUT, commeDefaut, instantDe, libelleRappel, lireRappel, momentsDe, rappelsDe, resumeRappels } from "./moments.js";
import { ID_REGLAGES } from "./couleur.js";
import { agir, monde } from "./base.js";
import { $, $$, h, icone, ouvrirFeuille } from "./ui.js";
import { eteints, sonneIci } from "./rappels.js";

// Le rappel par défaut du compte : à l'heure de la tâche, sauf si un autre est choisi dans les réglages.
export const defautRappels = () => monde.reglages.get(ID_REGLAGES)?.rappels ?? PAR_DEFAUT;
// Ce que dit la ligne « Rappel » d'une tâche : « À l’heure », « 5 min avant +1 », « Aucun ».
export const ditRappels = (t, auj = jourLocal()) => resumeRappels(rappelsDe(t, defautRappels()), t, auj);
// La ligne « Rappel » d'une tâche, toujours visible sous l'heure : ce qui préviendra, ou quoi faire pour être prévenu ; et dessous, si cet
// appareil ne reçoit rien, de quoi l'activer.
export function ligneRappel(t, valeur, eteint, auj = jourLocal()) {
  const l = rappelsDe(t, defautRappels()); valeur.textContent = l.length || t.heure ? resumeRappels(l, t, auj) : "Choisis une heure"; valeur.classList.toggle("mis", !!l.length); eteints(eteint, !!l.length);
}

// Dans les listes : ce qui préviendra encore, en mots (« rappel 1 h avant »), ou rien ; et la petite cloche qui le montre, à gauche de
// l'heure. Barrée quand cet appareil ne reçoit pas les notifications : elle ne promet jamais ce qui ne sonnera pas.
export function rappelDit(t, a = momentsDe(t, defautRappels()).filter((x) => x.ms > Date.now())) { return a.length ? `rappel ${a.map((x) => libelleRappel(x.r, t).toLowerCase()).join(" et ")}${sonneIci() ? "" : ", éteint sur cet appareil"}` : ""; }
export function cloche(t) {
  const a = momentsDe(t, defautRappels()).filter((x) => x.ms > Date.now()); if (!a.length) return "";
  return `<svg class="trait cloche" role="img" aria-label="${h(rappelDit(t, a))}" data-fin="${a.at(-1).ms}"><use href="#i-cloche${sonneIci() ? "" : "-barree"}"/></svg>`;
}

// regle : c'est le rappel par défaut qu'on choisit, pas celui d'une tâche. reste : ce qui était écrit et pas compris quand la feuille s'est
// refermée ; il revient à la réouverture, pour la même tâche.
let t = null, liste = [], vus = [], suite = null, regle = false, mot = "", pour = "", reste = {}, refuse = "", choisirHeure = null;   // refuse : le texte dont l'app a déjà dit qu'elle ne le comprend pas
// `cle` : la tâche, ou la feuille des dates d'où l'on vient. `heure` : ce que fait « Choisir une heure », pour une tâche qui n'en a pas.
export function ouvrirRappel(tache, f, { cle = tache.id, heure = null } = {}) { choisirHeure = heure; ouvrir(tache, rappelsDe(tache, defautRappels()), f, cle); }
export function ouvrirRappelParDefaut() { ouvrir({ jour: jourLocal(), heure: "09:00", repete: null }, defautRappels(), (l) => agir("r.poser", ID_REGLAGES, { rappels: l }), "defaut"); }
function ouvrir(tache, l, f, cle) {
  t = tache; liste = [...l]; vus = []; suite = f; regle = cle === "defaut"; pour = cle; mot = refuse = ""; $("#rappel-texte").value = reste.pour === cle ? reste.texte || "" : ""; reste = {}; $("#rappel-titre").textContent = regle ? "Rappel par défaut" : "Rappel";
  $("#rappel-texte").placeholder = regle || (t.repete && t.heure) ? "2 h avant, 3 jours avant…" : !t.jour ? "Demain 18h…" : t.repete ? "3 jours avant…" : t.heure ? "2 h avant, demain 18h…" : "3 jours avant, demain 18h…"; maj(); ouvrirFeuille($("#rappel"));
}
function rendre() {
  const l = rappelsPropres(liste); liste = l;
  suite?.(regle ? (commeDefaut(l, t) ? null : l) : commeDefaut(l, t, defautRappels()) ? null : l); maj();   // les mêmes que par défaut : la tâche suivra le réglage s'il change
}
function basculer(r) {
  mot = ""; if (r === null) liste = [];
  else if (liste.includes(r)) liste = liste.filter((x) => x !== r);
  else if (liste.length >= RAPPELS_MAX) { mot = `${RAPPELS_MAX} rappels au plus.`; return maj(); }
  else liste.push(r);
  rendre();
}
// Quand il tombe, écrit à droite : « Demain 14:30 ». Un rappel déjà passé le dit : il ne partira pas.
function quand(r) {
  if (regle) return ""; const ms = instantDe(t, r); if (ms === null) return ""; if (ms <= Date.now()) return "Déjà passé";
  return typeof r === "string" ? "" : libelleJour(jourLocal(ms), jourLocal(), true) + (t.heure ? " " + libelleHeure(heureLocale(ms)) : "");   // sans heure, « 9:00 » est déjà dit à gauche
}
const lu = () => { const s = $("#rappel-texte").value.trim(); return s ? lireRappel(s, t, Date.now(), regle) : null; };
function maj() {
  const base = regle || t.heure ? CHOIX : t.jour ? CHOIX_SANS_HEURE : []; for (const r of liste) if (!base.includes(r) && !vus.includes(r)) vus.push(r);   // un rappel libre décoché reste sous les yeux jusqu'à la fermeture
  const lignes = rappelsTries([...base, ...vus]), garde = document.activeElement?.closest?.("#rappel-choix [data-r]")?.dataset.r;
  $("#rappel-choix").innerHTML = [null, ...lignes].map((r) => { const oui = r === null ? !liste.length : liste.includes(r), q = r === null ? "" : quand(r); return `<li><button type="button" class="ligne" role="checkbox" aria-checked="${oui}" data-r="${h(JSON.stringify(r))}">${icone("coche")}<span class="l1">${h(r === null ? "Aucun" : libelleRappel(r, t))}</span><span class="valeur">${h(q)}</span></button></li>`; }).join("");
  if (garde !== undefined) $(`#rappel-choix [data-r="${CSS.escape(garde)}"]`)?.focus({ preventScroll: true });
  const l = lu(), p = $("#rappel-mot"); p.textContent = mot || (l && l.r !== undefined ? [libelleRappel(l.r, t), quand(l.r)].filter(Boolean).join(" · ") : ""); p.hidden = !p.textContent;
  $("#rappel-heure").hidden = regle || !!t.heure || !choisirHeure; eteints($("#rappel-eteint"), !regle);
}
const rappelsTries = (l) => [...new Set(l)].sort((a, b) => (typeof a === "string") - (typeof b === "string") || (typeof a === "string" ? a.localeCompare(b) : a - b));
// Ce qui est écrit dans le champ : pris par Entrée, par OK, ou en fermant la feuille. Rend faux si ce n'est pas compris : c'est dit (ici
// seulement, pas à chaque lettre) et le texte reste, à corriger.
function ecrire() {
  const l = lu(); if (!l) return true; if (l.r === undefined) { mot = l.erreur; refuse = $("#rappel-texte").value; maj(); return false; }
  if (!liste.includes(l.r) && liste.length >= RAPPELS_MAX) { basculer(l.r); return false; }
  $("#rappel-texte").value = ""; if (!liste.includes(l.r)) basculer(l.r); else maj(); return true;
}
export function brancherRappeler() {
  setInterval(() => { for (const x of $$(".cloche[data-fin]")) if (Number(x.dataset.fin) <= Date.now()) x.remove(); }, 15000);   // le dernier rappel est passé : la cloche s'en va
  const d = $("#rappel"), z = $("#rappel-texte");
  $("#rappel-choix").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b && t) basculer(JSON.parse(b.dataset.r)); });
  z.addEventListener("input", () => { mot = ""; maj(); });
  z.addEventListener("keydown", (e) => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); if (!z.value.trim()) return z.blur(); ecrire(); });
  $("#rappel-ok").addEventListener("click", () => { if (refuse && z.value === refuse) z.value = ""; if (ecrire()) d.close(); else z.focus(); });   // un texte refusé retient la feuille une fois, pas deux
  $("#rappel-heure").addEventListener("click", () => { const f = choisirHeure; d.addEventListener("close", () => f?.(), { once: true }); d.close(); });
  d.addEventListener("close", () => { if (t && !ecrire()) reste = { pour, texte: z.value }; t = null; suite = null; });
}
