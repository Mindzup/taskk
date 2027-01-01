// Ce que tous les écrans partagent : accès au document, bulle de message, pile « annuler », feuilles, menus, choix d'un projet,
// demande d'un nom.
import { sorte, visee } from "./regles.js";
import { agir, imagesIdee, monde } from "./base.js";
import { tirer } from "./tirer.js";

export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const icone = (nom, classe = "trait") => `<svg class="${classe}"><use href="#i-${nom}"/></svg>`;
// Un grand écran (ordinateur, tablette couchée) : la barre de gauche, le volet de droite et les petites fenêtres d'ordi.js et ordi.css. La règle
// est écrite une seule fois, sur le lien d'ordi.css (index.html) ; ailleurs, rien de tout cela n'existe. `grand` : ce qu'ordi.js prête aux feuilles.
const LARGE = matchMedia($("#style-ordi").media); let grand = null;
export const ordi = () => !!grand && LARGE.matches;
export const brancherGrand = (g) => { grand = g; LARGE.addEventListener("change", g.basculer); };
export const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// ecran : "taches" | "idees" · tvue : "auj" | "avenir" | "parcourir" · pile : les pages ouvertes au-dessus (boîte, projets, projet, filtres,
// filtre, étiquette, terminées) · selection : les tâches choisies en sélection multiple · options : tri et affichage de chaque liste,
// gardés dans le téléphone · courante, rang : l'idée montrée dans Discover
// · sommeil : les projets en sommeil sont dépliés · cal : le calendrier d'À venir (calendrier.js) · faites : les tâches terminées du jour sont dépliées
// · presse : sur un grand écran, entre l'appui et le clic, rien ne se redessine (ordi.js).
export const ui = {
  ecran: "taches", vue: "discover", mode: "tache", delai: 0, sauf: new Set(), contexte: {}, force: {}, filtre: "tout", corbeille: false, cherche: "", defaire: [], recents: [], fiche: null, enr: null, arrive: false,
  signales: new Set(), arme: null, exports: {}, tvue: "auj", pile: [], tq: "", tache: null, gel: 0, selection: null, options: {}, avis: "", courante: null, rang: 0, sommeil: false, faites: false,
};
try { ui.options = JSON.parse(localStorage.getItem("vues") || "{}") || {}; } catch {}
export const suspendu = () => !!ui.presse && !!(ui.presse = "saute");   // un dessin demandé pendant l'appui attend le clic
export const liens = {};   // ce qu'un écran prête aux autres : ouvrirFiche, ouvrirTache, ouvrirAjout, ouvrirProjet, aller, dessiner
export function ajuster(zone) { zone.style.height = "auto"; zone.style.height = zone.scrollHeight + "px"; }
export const phrase = (s) => (s.endsWith(".") ? s : s + ".");   // « le 13 janv. » porte déjà son point

// Une idée en une ligne. Sans texte, elle n'a que son image.
export const nomIdee = (i) => i.texte.replace(/\s+/g, " ").trim() || ((n) => (n > 1 ? `${n} images` : n ? "Image" : "Sans texte"))(imagesIdee(i.id).length);

// --- Projets ---
export const projetDe = (id) => (id && monde.projets.find((p) => p.id === id)) || null;
// Les projets dans l'ordre de la liste, chaque sous-projet sous son parent : [{ p, n }] (n = 0, ou 1 pour un sous-projet).
export function arbre(liste = monde.projets) {
  const ids = new Set(liste.map((p) => p.id)), racines = liste.filter((p) => !p.parent || !ids.has(p.parent));
  return racines.flatMap((p) => [{ p, n: 0 }, ...liste.filter((q) => q.parent === p.id).map((q) => ({ p: q, n: 1 }))]);
}

// --- Bulle : un message court, parfois avec une ou deux actions (Annuler, Ouvrir) ---
let minuterieBulle = 0;
export function dire(texte, { temps = 3200, actions = [] } = {}) {
  if ($("#ajout").open) { ui.avis = texte; liens.dessiner?.(); return; }   // la bulle ne se voit pas sous la feuille d'ajout : le mot s'y écrit
  const b = $("#bulle"), zone = $("#bulle-actions"); $("#bulle-texte").textContent = texte; zone.textContent = "";
  for (const a of actions) { const bouton = document.createElement("button"); bouton.type = "button"; bouton.textContent = a.nom; bouton.addEventListener("click", () => { if (!a.reste) taire(); a.faire(); }); zone.append(bouton); }
  b.classList.add("vue"); clearTimeout(minuterieBulle); minuterieBulle = setTimeout(taire, actions.length ? Math.max(temps, 5200) : temps);
}
export function taire() { clearTimeout(minuterieBulle); $("#bulle").classList.remove("vue"); }

// --- Annuler : les dix derniers gestes. Un geste double (une idée devenue tâche) s'annule d'un coup. ---
export function retenir(...gestes) {
  ui.defaire.push(gestes.map((g) => ({ op: g.op, id: visee(g), type: g.type, sorte: sorte(g) }))); if (ui.defaire.length > 10) ui.defaire.shift();
  majDefaire(); return ui.defaire[ui.defaire.length - 1];
}
export function majDefaire() { for (const b of $$(".defaire")) b.disabled = !ui.defaire.length; }
export function defaire() {
  const lot = ui.defaire.pop(); majDefaire(); if (!lot) return false;
  ui.arrive = true; lot.remettre?.();   // une tâche préparée depuis une idée se retrouve telle quelle
  for (const g of lot.reverse()) {
    if (g.type === "t.creer") agir("t.supprimer", g.id);
    else if (g.sorte === "image") agir(g.type === "i.oter" ? "i.remettre" : "i.oter", g.id, { idee: monde.images.get(g.id)?.idee });
    else if (g.sorte === "tache") agir("t.annuler", g.id, { cible: g.op });
    else if (g.sorte === "idee") { ui.courante = g.id; agir("annuler", g.id, { cible: g.op }); }   // Discover se remet sur l'idée qui revient
  }
  ui.arrive = false; return true;
}
export const ANNULER = { nom: "Annuler", faire: () => { if (defaire()) dire("Geste annulé"); } };

// --- Feuilles ---
// La feuille ouverte par-dessus tout, s'il y en a une. Le volet de droite d'un grand écran n'en est pas une : on travaille à côté.
export const modale = () => $("dialog[open]:not([data-volet])");
export const ouvertes = new Set(); const departs = new WeakMap(), replacer = new Map(), baisser = new Map();   // une fermeture en cours ; remettre une feuille tirée à sa place ; ce que fait une feuille baissée du doigt
export const surBaisser = (d, f) => baisser.set(d, f);   // sans rien de dit : elle se ferme, et enregistre comme à chaque fermeture
export function ouvrirFeuille(d) {
  if (ordi() && grand.volet(d)) return;
  clearTimeout(departs.get(d)); replacer.get(d)?.(); d.classList.remove("sort"); if (!d.open) { d.showModal(); ouvertes.delete(d); ouvertes.add(d); } d.scrollTop = 0; delete d.dataset.defile; tenir(d); requestAnimationFrame(() => tenir(d));
  setTimeout(() => { if (d.open) for (const a of d.getAnimations?.() || []) if (a.animationName === "monte" || a.animationName === "tombe") a.finish(); }, 900);   // une ouverture restée bloquée en route : on la termine
}
// Garde-fou : quelle que soit la hauteur que le téléphone annonce, une feuille ouverte reste visible et son contenu atteignable. Écrasée
// (bien plus courte que ce qu'elle contient, alors que l'écran a de la place), elle reprend la hauteur de son contenu ; son haut au-dessus
// de l'écran, elle raccourcit ; son bas sous l'écran, elle remonte. Dans le cas normal, rien n'est posé : les règles de style suffisent.
// À rappeler quand une feuille ouverte s'allonge (« Comment faire » déplié).
export function tenir(d) {
  if (!d.open) return; if (ordi()) return grand.placer(d); const s = d.style; s.height = s.maxHeight = s.bottom = ""; d.classList.remove("ecrasee");
  const ecran = Math.max(innerHeight, document.documentElement.offsetHeight), bas = () => d.offsetTop + d.offsetHeight;
  const ecrasee = () => d.scrollHeight > d.clientHeight + 4 && d.offsetHeight < ecran * 0.6;
  if (ecrasee()) d.classList.add("ecrasee");   // plus aucun bloc de la feuille ne peut se réduire
  if (ecrasee()) s.height = d.scrollHeight + 34 + "px";   // en dernier recours ; la hauteur maximale de la feuille s'applique toujours
  if (!d.matches(".dessus") && bas() > ecran + 1) s.bottom = bas() - ecran + "px";
  if (d.offsetTop < 0) s.maxHeight = bas() - 12 + "px";
}
addEventListener("resize", () => { for (const d of $$("dialog.feuille[open]")) tenir(d); });
document.addEventListener("scroll", (e) => { const d = e.target; if (d.matches?.("dialog.feuille")) d.toggleAttribute("data-defile", d.scrollTop > 4); }, true);   // un filet sous le titre dès que la feuille défile
export function fermerFeuille(d) {
  if (!d.open || d.classList.contains("sort") || d.dataset.tire === "part") return;
  if (calme() || d.hasAttribute("data-volet")) return d.close();
  d.classList.add("sort"); departs.set(d, setTimeout(() => { d.classList.remove("sort"); if (d.open) d.close(); }, 190));
}
// Ferme toutes les feuilles sauf `garde`, la dernière ouverte d'abord, et attend que chacune ait rangé ce qui y était écrit : une feuille
// range à l'événement « close », qui arrive après close().
export async function fermerFeuilles(garde = null) {
  for (const d of [...ouvertes].reverse()) {
    if (!d.open || d === garde) continue;
    clearTimeout(departs.get(d)); d.classList.remove("sort"); await new Promise((ok) => { d.addEventListener("close", ok, { once: true }); d.close(); });
  }
}
// Ce qui vient de se déplier dans une feuille vient à l'écran, sans jamais faire défiler l'app entière.
export function montrer(el) {
  const d = el.closest("dialog"); if (!d) return;
  requestAnimationFrame(() => { const z = el.getBoundingClientRect(), r = d.getBoundingClientRect(); if (z.bottom > r.bottom - 12) d.scrollBy({ top: z.bottom - r.bottom + 20, behavior: calme() ? "auto" : "smooth" }); });
}
export function brancherFeuilles() {
  $("#bulle").addEventListener("click", (e) => { if (!e.target.closest("button")) taire(); });   // un toucher sur la bulle l'écarte
  $$("dialog").forEach(brancherFeuille);
}
export function brancherFeuille(d) {
  // Toucher à côté ferme la feuille, si le doigt s'est aussi posé à côté : relâcher un appui long qui vient de l'ouvrir ne la referme pas.
  const dehors = (e) => { const b = d.getBoundingClientRect(); return e.target === d && (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right); };
  let pose = false;
  d.addEventListener("pointerdown", (e) => { pose = dehors(e); });
  d.addEventListener("click", (e) => { if (pose && dehors(e)) fermerFeuille(d); pose = false; });
  for (const b of $$(".fermer", d)) b.addEventListener("click", () => fermerFeuille(d));
  replacer.set(d, tirer(d, { calme, libre: () => !ordi(), fermer: () => (baisser.get(d) || (() => d.close()))() }));
}

// --- Menu : une courte liste d'actions ou de choix, dans une feuille ---
// items : [{ nom, icone, etat (texte à droite), choisi, retrait, faire }] ; note : une phrase sous le titre (ce qu'une suppression entraîne)
let actions = [];
export function ouvrirMenu(titre, items, note = "") {
  actions = items.filter(Boolean); $("#choix-titre").textContent = titre; const n = $("#choix-note"); n.textContent = note; n.hidden = !note;
  $("#choix-liste").innerHTML = actions.map((a, k) => `<li><button type="button" class="ligne${a.choisi ? " choisi" : ""}${a.retrait ? " retrait" : ""}" data-menu="${k}"${a.choisi ? ' aria-current="true"' : ""}>${a.icone ? icone(a.icone) : ""}<span class="l1">${h(a.nom)}</span>${a.etat ? `<span class="valeur">${h(a.etat)}</span>` : a.choisi ? icone("coche", "trait fin") : ""}</button></li>`).join("");
  ouvrirFeuille($("#choix"));
}
// --- Choix d'un projet (idée, tâche, ajout rapide), avec ses sections si on les demande : suite(projet, section) ---
export function ouvrirChoix({ actuel = "", section = null, garde = null, titre = "Projet", sans = "Sans projet", sections = null, sauf = null }, suite) {
  const lignes = [{ nom: sans, choisi: !actuel, faire: () => suite(null, null) }];
  for (const { p, n } of arbre(monde.projets.filter((x) => (x.actif || x.id === garde) && x.id !== sauf))) {
    lignes.push({ nom: p.nom, retrait: n > 0, choisi: p.id === actuel && !section, faire: () => suite(p.id, null) });
    for (const x of sections ? [...sections.values()].filter((y) => y.projet === p.id).sort((a, b) => a.ordre - b.ordre) : []) lignes.push({ nom: x.nom, icone: "section", retrait: true, choisi: x.id === section, faire: () => suite(p.id, x.id) });
  }
  ouvrirMenu(titre, lignes);
}
export function brancherChoix() {
  $("#choix-liste").addEventListener("click", (e) => { const b = e.target.closest("[data-menu]"); if (!b) return; const a = actions[Number(b.dataset.menu)]; actions = []; $("#choix").close(); a?.faire?.(); });
  $("#nom-form").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#nom-champ").value.replace(/\s+/g, " ").trim(); if (!v) return; const f = surNom; surNom = null; $("#nom").close(); f?.(v); });
  $("#nom").addEventListener("close", nomFerme);
}
// --- Un nom à donner (section, renommer) : une petite feuille en haut de l'écran, au-dessus du clavier ---
// Refermée sans valider, elle propose de reprendre ce qui était écrit : rien de tapé ne se perd. `saisi` : ce texte repris.
let surNom = null, nomme = null;
export const nomDemande = () => nomme;
export function demanderNom(o, suite) {
  const { titre, valeur = "", lieu = "Nom", saisi } = o; surNom = suite; nomme = { ...o, valeur }; $("#nom-titre").textContent = titre; const z = $("#nom-champ"); z.value = saisi ?? valeur; z.placeholder = lieu; z.autocapitalize = o.etiquette ? "none" : "sentences";
  ouvrirFeuille($("#nom")); z.focus(); try { z.setSelectionRange(0, z.value.length); } catch {}
}
function nomFerme() {
  const o = nomme, f = surNom, saisi = $("#nom-champ").value.replace(/\s+/g, " ").trim(); nomme = surNom = null;
  if (o && f && saisi && saisi !== o.valeur) dire("Pas enregistré.", { actions: [{ nom: "Reprendre", faire: () => demanderNom({ ...o, saisi }, f) }] });
}
