// Un grand écran (ordinateur, tablette couchée) : la barre de gauche, la fiche dans un volet à droite, les feuilles en petites fenêtres près
// de ce qu'on a cliqué, le clic droit, le clavier. Rien de tout cela n'existe sur un téléphone ni sur une tablette debout : la règle est sur le
// lien d'ordi.css (index.html) et rien n'est construit avant qu'elle soit vraie. Les gestes, les règles et les fiches sont ceux de l'app.
import { aVoir } from "./regles.js";
import { aFaire, compteFiltre, etiquettes, vueAujourdhui } from "./taches.js";
import { monde } from "./base.js";
import { $, $$, arbre, brancherFeuille, brancherGrand, defaire, dire, fermerFeuille, h, icone, liens, modale, montrer, ordi, ouvertes, ouvrirFeuille, projetDe, suspendu, ui } from "./ui.js";
import { cocher, garderTextes, menuProjet, menuTache, ouvrirFiltre, ouvrirPage, quitterSelection, repeterTache, supprimer } from "./vues-taches.js";

const racine = document.documentElement, MAC = /Mac|iPhone|iPad/.test(navigator.platform), CHERCHER = MAC ? "⌘K" : "Ctrl K", SUPPR = MAC ? "⌫" : "Suppr";
const VOLETS = ["#tache", "#fiche"], PRES = ["planifier", "choix", "rappel", "repete", "perso", "fuseau", "rdv"];   // à droite ; près de ce qu'on a cliqué (les autres s'ouvrent au centre)
const volet = () => VOLETS.map((s) => $(s)).find((d) => d.open && d.hasAttribute("data-volet")) || null;
const trait = (d) => `<svg class="trait" viewBox="0 0 24 24">${d}</svg>`, touche = (t) => `<kbd aria-hidden="true">${t}</kbd>`;
const garde = (cle, v) => { try { if (v === undefined) return localStorage.getItem(cle); localStorage.setItem(cle, v); } catch {} return null; };

// --- La barre de gauche : ajouter, chercher, les écrans, les projets (favoris d'abord, ceux en sommeil cachés), les filtres et les étiquettes ---
let barre = null, peinte = "";
function construire() {
  if (barre) return; barre = document.createElement("nav"); barre.id = "lateral"; barre.setAttribute("aria-label", "Navigation");
  barre.innerHTML = `<div class="lat-tete"><b>Taskk</b><button type="button" class="rond" data-fait="plier">${trait('<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M9.500 5v14"/>')}</button></div>
    <div class="lat-haut"></div><div class="lat-defile"></div><div class="lat-pied"></div>`;
  const suite = $(".lat-defile", barre); suite.addEventListener("scroll", () => suite.toggleAttribute("data-defile", suite.scrollTop > 4), { passive: true });   // un filet dit que la liste passe dessous
  barre.addEventListener("click", surBarre); $("#app").before(barre); plier(garde("barre-repliee") === "1");
  // Deux lignes de plus dans la fiche d'une tâche : la maquette les montre, le mobile les range ailleurs (la pastille du haut, la feuille des dates).
  const ligne = (id, nom, symbole) => { const li = document.createElement("li"); li.className = "du-volet"; li.innerHTML = `<button type="button" class="ligne" id="${id}">${icone(symbole)}<span class="l1">${nom}</span><span class="valeur"></span></button>`; return li; };
  const repete = ligne("tache-repete", "Répéter", "repete"), projet = ligne("tache-projet", "Projet", "dossier");
  $("#tache-rappel-ligne").after(repete); $("#tache-priorite").closest("li").after(projet);
  repete.addEventListener("click", () => { if (ui.tache) repeterTache(ui.tache); }); projet.addEventListener("click", () => $("#tache-lieu").click());
}
function plier(oui) {
  racine.toggleAttribute("data-replie", oui); garde("barre-repliee", oui ? "1" : "0"); const b = $("[data-fait=plier]", barre), nom = oui ? "Déplier la barre" : "Replier la barre";
  b.setAttribute("aria-label", nom); b.title = nom; b.setAttribute("aria-expanded", String(!oui)); peinte = ""; dessinerBarre();
}
function ici() {   // l'entrée de la barre où l'on est
  const p = ui.pile[ui.pile.length - 1]; if (ui.ecran === "idees") return "idees"; if (!p) return ui.tvue === "parcourir" ? "chercher" : ui.tvue;
  return p.genre === "boite" ? "boite" : p.genre === "etiquette" ? "etiquette:" + p.nom : p.id ? p.genre + ":" + p.id : p.genre === "filtres" ? "filtres" : p.genre === "projets" ? "projets" : "chercher";
}
function dessinerBarre() {
  if (!barre || barre.hidden || suspendu()) return;
  const m = monde.taches, j = vueAujourdhui(m), nt = new Map(), la = ici(), court = racine.hasAttribute("data-replie"); for (const t of aFaire(m)) if (!t.parent) nt.set(projetDe(t.projet) ? t.projet : "", (nt.get(projetDe(t.projet) ? t.projet : "") || 0) + 1);
  const rang = (cle, nom, compte, { dessin = "", retrait = false, apres = "", dit = "" } = {}) => `<button type="button" class="lat${retrait ? " retrait" : ""}" data-va="${h(cle)}"${cle === la ? ' aria-current="page"' : ""}${court ? ` title="${h(nom)}" aria-label="${h(nom)}"` : ""}>${dessin}<span class="nom">${h(nom)}</span>${apres || (compte ? `<span class="compte" aria-label="${h(compte + (dit ? " " + dit : ""))}">${compte}</span>` : "")}</button>`;
  const deux = (id) => `<svg class="trait"><use href="#o-${id}"/></svg><svg class="trait la"><use href="#o-${id}-la"/></svg>`;
  const haut = `<button type="button" class="lat ajouter" data-va="ajouter"${court ? ' title="Ajouter" aria-label="Ajouter"' : ""}>${icone("plus")}<span class="nom">Ajouter</span>${touche("N")}</button>`
    + rang("chercher", "Rechercher", 0, { dessin: icone("loupe"), apres: touche(CHERCHER) }) + rang("auj", "Aujourd’hui", j.retard.length + j.jour.length, { dessin: deux("auj"), dit: "à faire" }) + rang("avenir", "À venir", 0, { dessin: deux("avenir") })
    + rang("idees", "Idées", aVoir([...monde.idees.values()], Date.now()).length, { dessin: deux("idees"), dit: "à voir" }) + rang("boite", "Boîte", nt.get(""), { dessin: icone("boite"), dit: "à faire" });
  const actifs = monde.projets.filter((p) => p.actif), rangs = arbre(actifs), favoris = rangs.filter(({ p }) => p.favori || projetDe(p.parent)?.favori), autres = rangs.filter((x) => !favoris.includes(x));
  const projets = (l) => { const ids = new Set(l.map(({ p }) => p.id)); return l.map(({ p }) => rang("projet:" + p.id, p.nom, nt.get(p.id), { retrait: !!p.parent && ids.has(p.parent), dit: "à faire" })).join(""); };
  const titre = (nom, cle, plus, dit) => `<div class="lat-titre"><button type="button" class="lab" data-va="${cle}"${cle === la ? ' aria-current="page"' : ""}>${nom}</button>${plus ? `<button type="button" class="rond" data-va="${plus}" aria-label="${dit}" title="${dit}">${icone("plus")}</button>` : ""}</div>`;
  const filtres = [...monde.filtres.values()].sort((a, b) => a.ordre - b.ordre), c = { projets: monde.projets, sections: monde.sections }, noms = etiquettes(m);
  const suite = court ? "" : (favoris.length ? titre("Favoris", "projets").replace(' aria-current="page"', "") + projets(favoris) : "") + titre("Projets", "projets", "nouveau-projet", "Nouveau projet") + projets(autres)
    + titre("Filtres et étiquettes", "filtres", "nouveau-filtre", "Nouveau filtre") + filtres.map((f) => rang("filtre:" + f.id, f.nom, compteFiltre(m, f.regle, c))).join("") + noms.map((e) => rang("etiquette:" + e.nom, "@" + e.nom, e.compte)).join("");
  const pied = rang("reglages", "Réglages", 0, { dessin: icone("reglages") }) + `<button type="button" class="rond" data-va="aide" aria-label="Raccourcis du clavier" title="Raccourcis du clavier">?</button>`;
  const tout = haut + "¦" + suite + "¦" + pied; if (tout === peinte) return; peinte = tout;
  const avant = document.activeElement?.closest?.("#lateral [data-va]")?.dataset.va;
  for (const [s, html] of [[".lat-haut", haut], [".lat-defile", suite], [".lat-pied", pied]]) { const z = $(s, barre); if (z.html !== html) { z.html = html; z.innerHTML = html; } }
  if (avant) $(`[data-va="${CSS.escape(avant)}"]`, barre)?.focus({ preventScroll: true });
}
function surBarre(e) {
  const b = e.target.closest("button"); if (!b) return; if (b.dataset.fait === "plier") return plier(!racine.hasAttribute("data-replie")); va(b.dataset.va);
}
function va(cle) {
  if (!cle) return; if (cle === "ajouter") return ajouter(); if (cle === "reglages") return liens.ouvrirReglages(); if (cle === "aide") return aide(); if (cle === "nouveau-projet") return liens.ouvrirProjet(null); if (cle === "nouveau-filtre") return ouvrirFiltre(null);
  volet()?.close(); curseur = null; if (["auj", "avenir", "idees"].includes(cle)) return liens.aller(cle); if (cle === "chercher") return rechercher();
  const k = cle.indexOf(":"), genre = k < 0 ? cle : cle.slice(0, k), reste = cle.slice(k + 1); ouvrirPage(k < 0 ? { genre } : genre === "etiquette" ? { genre, nom: reste } : { genre, id: reste });
}
const ajouter = () => $("#centre").click();   // le même bouton que sur le mobile : une tâche avec la date ou le projet de l'écran, une idée depuis Idées
function rechercher() { if (ui.ecran !== "taches" || ui.tvue !== "parcourir" || ui.pile.length) { ui.pile = []; liens.aller("parcourir"); } const z = $("#t-chercher"); z.focus(); z.select(); }

// --- Le volet de droite : la même fiche, à côté de la liste au lieu d'être par-dessus ---
// Fermer une feuille pour la rouvrir autrement (volet, fenêtre) ne doit rien ranger : sa fermeture est passée sous silence.
const muettes = new Map();
document.addEventListener("close", (e) => { const n = muettes.get(e.target); if (!n) return; if (n > 1) muettes.set(e.target, n - 1); else muettes.delete(e.target); e.stopImmediatePropagation(); }, true);
function fermerSansBruit(d) { muettes.set(d, (muettes.get(d) || 0) + 1); d.close(); ouvertes.delete(d); d.classList.remove("sort"); }
function enVolet(d) {
  for (const s of VOLETS) { const x = $(s); if (x !== d && x.open) x.close(); }
  if (d.open && !d.hasAttribute("data-volet")) fermerSansBruit(d);
  d.setAttribute("data-volet", ""); d.style.cssText = ""; d.removeAttribute("data-pres"); d.setAttribute("open", ""); d.scrollTop = 0; majMarques();   // « open » à la main : rien ne vole le curseur de la liste
}
// Une fenêtre s'ouvre sans cercler sa croix : le curseur va à la fenêtre, ou au bouton qui valide.
function premier(d, bouton = null) { requestAnimationFrame(() => { const a = document.activeElement; if (!d.open || (a !== document.body && a !== d && !a.matches(".fermer, .bouton.fort"))) return; if (!bouton) d.tabIndex = -1; (bouton || d).focus({ preventScroll: true }); }); }
// Ce que les feuilles demandent avant de s'ouvrir. Vrai : la fiche est dans le volet, rien d'autre à faire.
function ouvrirAdroite(d) {
  if (!VOLETS.includes("#" + d.id)) { situer(d); premier(d); return false; }
  if (d.hasAttribute("data-neuve")) { if (d.hasAttribute("data-volet")) { fermerSansBruit(d); d.removeAttribute("data-volet"); } premier(d, $("#tache-ok")); return false; }   // une idée à transformer : une fenêtre au centre, avec « Ajouter »
  enVolet(d); return true;
}
function majVolet(t, { projet, repete }) {
  const mis = (s, v, oui) => { const e = $(s + " .valeur"); if (!e) return; e.textContent = v; e.classList.toggle("mis", oui); }; mis("#tache-projet", projet, !!t.projet); mis("#tache-repete", repete || "Jamais", !!repete);
  const l = $("#tache-projet"); if (l) l.disabled = !!t.parent;
}
// Ce que la liste montre de la fiche ouverte : la ligne choisie.
function majMarques() {
  const id = volet()?.id === "fiche" ? ui.fiche : volet() ? ui.tache : null; racine.toggleAttribute("data-volet", !!volet());
  for (const e of $$("[data-choisie]")) if (e.dataset.id !== id) e.removeAttribute("data-choisie");
  if (id) for (const e of $$(`#t-liste [data-id="${id}"], #cal [data-id="${id}"], #liste [data-id="${id}"]`)) e.setAttribute("data-choisie", "");
}

// --- Les petites fenêtres : près de ce qu'on a cliqué, ou au centre ---
let ancre = null; const places = new WeakMap();
function viser(x, y, el, droit = false) {
  const d = el?.closest?.("dialog[open]"), b = el?.closest?.("button, .ligne, [data-id], a, label")?.getBoundingClientRect();
  ancre = { x, y, droit, bouton: b && b.width < 900 ? b : null, volet: d?.hasAttribute("data-volet") ? d.getBoundingClientRect() : null, fenetre: d && !d.hasAttribute("data-volet") ? d : null, cadre: d?.getBoundingClientRect() };
}
function situer(d) { places.set(d, PRES.includes(d.id) ? ancre : null); d.toggleAttribute("data-pres", PRES.includes(d.id) && !!ancre); }
function placer(d) {
  if (d.hasAttribute("data-volet") || d.id === "voir") return; const W = innerWidth, H = innerHeight, l = d.offsetWidth, ht = d.offsetHeight, a = places.get(d), s = d.style, M = 12; let x, y;
  if (!a) { x = (W - l) / 2; y = d.matches(".dessus") ? Math.round(H * 0.16) : (H - ht) / 2; }
  else if (a.droit) { x = a.x + 2; y = a.y + 2; if (x + l > W - M) x = a.x - l - 2; }
  else if (a.volet && a.bouton) { x = a.volet.left - l - 8; y = a.bouton.top - 8; }   // une ligne du volet : juste à sa gauche, sans la cacher
  else if (a.fenetre && a.cadre && PRES.includes(a.fenetre.id)) { const reste = a.fenetre.open && a.fenetre !== d; x = !reste ? a.cadre.left : a.cadre.right + 8 + l <= W - M ? a.cadre.right + 8 : a.cadre.left - l - 8; y = reste ? (a.bouton?.top ?? a.cadre.top) - 8 : a.cadre.top; }   // d'une fenêtre à l'autre : à côté, ou à la même place si la première s'est fermée
  else { const b = a.bouton || { left: a.x, right: a.x, top: a.y, bottom: a.y }; x = b.left + l > W - M ? b.right - l : b.left; y = b.bottom + 6; if (y + ht > H - M && b.top - 6 - ht >= M) y = b.top - 6 - ht; }
  s.left = Math.round(Math.max(M, Math.min(x, W - l - M))) + "px"; s.top = Math.round(Math.max(M, Math.min(y, H - ht - M))) + "px"; s.height = s.maxHeight = s.bottom = "";
}
const tailles = new ResizeObserver((l) => { if (ordi()) for (const { target: d } of l) if (d.open) placer(d); });   // une fenêtre qui s'allonge reste dans l'écran

// --- Le clavier ---
// La tâche où l'on est, aux flèches : c'est le vrai curseur du navigateur, remis en place quand la liste se redessine.
let curseur = null;   // { cle, k } : ce qui le désigne, et son rang si la ligne s'en va
const LIGNES = "#t-liste li[data-id] > .tache > .corps, #t-liste .ligne[data-pousse], #t-liste .ligne[data-idee], #cal:not([hidden]) [data-id], #liste .ligne[data-id]";
const lignes = () => $$(ui.ecran === "idees" ? (ui.vue === "toutes" ? "#liste .ligne[data-id]" : "#rien-ici") : LIGNES).filter((e) => e.offsetParent && !e.closest("main[hidden]"));
const porteur = (e) => e.closest("[data-id], [data-pousse], [data-idee]"), cleDe = (e) => { const d = porteur(e).dataset; return [d.id || "", d.jour || "", d.pousse || "", d.idee || ""].join("|"); };
const ecrit = (e) => !!e?.matches?.("input, textarea, select, [contenteditable]");
function courante(l = lignes()) { const a = document.activeElement; let k = l.indexOf(a); if (k < 0 && curseur) k = l.findIndex((e) => cleDe(e) === curseur.cle); if (k < 0) { const id = ui.tache || ui.fiche; if (id && volet()) k = l.findIndex((e) => porteur(e).dataset.id === id); } return k; }
function poserCurseur(e, l = lignes()) { curseur = { cle: cleDe(e), k: l.indexOf(e) }; e.focus({ preventScroll: true }); }
function amener(e) { const z = e.closest(".defile, .cal-defile"); if (!z) return; const b = (e.closest("li") || e).getBoundingClientRect(), c = z.getBoundingClientRect(), haut = c.top + ($(".cal-haut", z)?.offsetHeight || 0) + 8, bas = c.bottom - 24; if (b.top < haut) z.scrollTop -= haut - b.top + (e.closest("li")?.previousElementSibling?.matches(".entete") ? 44 : 0); else if (b.bottom > bas) z.scrollTop += b.bottom - bas; }
function bouger(n) {
  const l = lignes(); if (!l.length) return false; const k = courante(l), e = l[k < 0 ? (n > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, k + n))]; poserCurseur(e, l); amener(e);
  if (volet() && porteur(e).dataset.id) ouvrirLigne(e); return true;
}
function ouvrirLigne(e) { const { id, idee } = porteur(e).dataset; if (ui.ecran === "idees" || idee) liens.ouvrirFiche(idee || id); else if (id) liens.ouvrirTache(id, !!e.closest("[data-finie]")); else e.click(); }
// Après chaque dessin : la ligne ouverte reste marquée, et le curseur du clavier ne se perd pas.
function apresDessin() {
  if (!ordi()) return; majMarques(); if (!curseur || modale() || (document.activeElement && document.activeElement !== document.body)) return;
  const l = lignes(); if (!l.length) return; const k = l.findIndex((e) => cleDe(e) === curseur.cle), e = l[k >= 0 ? k : Math.min(curseur.k, l.length - 1)]; poserCurseur(e, l);
}
function versEcriture(z) { z.focus({ preventScroll: true }); montrer(z); try { z.setSelectionRange(z.value.length, z.value.length); } catch {} }
function surTouche(e) {
  if (!ordi() || e.defaultPrevented || e.isComposing || e.repeat && !e.key.startsWith("Arrow")) return;
  const a = document.activeElement, commande = MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey, seul = !e.metaKey && !e.ctrlKey && !e.altKey;
  if (modale()) {   // le navigateur ferme lui-même la fenêtre ; Chrome l'oublie après un changement de taille, quand deux étaient ouvertes
    const d = [...ouvertes].filter((x) => x.open && !x.hasAttribute("data-volet")).pop(); if (e.key === "Escape" && d) setTimeout(() => { if (d.open) fermerFeuille(d); }, 30); return;
  }
  const fait = () => e.preventDefault();
  if (e.key === "Escape" && seul) { fait(); return echapper(a); }
  if (ecrit(a)) {   // pendant qu'on écrit, rien d'autre ; dans une recherche, la flèche du bas descend dans ce qui est trouvé
    if (["t-chercher", "chercher"].includes(a.id) && seul && ["ArrowDown", "Enter"].includes(e.key)) { const l = lignes(); if (l.length) { fait(); poserCurseur(l[0], l); amener(l[0]); racine.dataset.clavier = ""; if (e.key === "Enter") ouvrirLigne(l[0]); } } return;
  }
  const lettre = e.key.toLowerCase();
  if (commande && !e.altKey && !e.shiftKey && lettre === "k") { fait(); return va("chercher"); }
  if (commande && !e.altKey && !e.shiftKey && lettre === "z") { fait(); if (defaire()) dire("Geste annulé"); return; }
  if (!seul) return; if (e.key === "?") { fait(); return aide(); } if (lettre === "n" && !e.shiftKey) { fait(); ancre = null; return ajouter(); }
  if (ui.ecran === "idees" && ui.vue === "discover") return; if (ui.selection) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (bouger(e.key === "ArrowDown" ? 1 : -1)) fait(); return; }
  const l = lignes(), k = courante(l), x = l[k]; if (!x || (a !== x && a && a !== document.body && a.matches("button, a, [role=button]") && !a.closest("dialog"))) return;   // un autre bouton a le curseur : ses touches sont à lui
  if (a?.closest?.("dialog") && a.matches("button, a")) return;
  const { id, idee } = porteur(x).dataset, moi = idee || id; if (!moi) { return; } const estIdee = ui.ecran === "idees" || !!idee;
  if (e.key === "Enter") { fait(); if (volet() && (estIdee ? ui.fiche : ui.tache) === moi) versEcriture($(estIdee ? "#fiche-texte" : "#tache-titre")); else { poserCurseur(x, l); ouvrirLigne(x); } return; }
  if (e.key === " ") { fait(); if (!estIdee && !x.matches(".fois") && !x.closest("[data-passee]:not([data-finie])")) { poserCurseur(x, l); cocher(id, x.closest("#t-liste li[data-id]")); } return; }
  if (e.key === "Delete" || e.key === "Backspace") { fait(); curseur = { cle: cleDe(x), k }; if (estIdee) { if (monde.idees.get(moi)?.etat === "active") liens.jeterIdee(moi); } else supprimer([id]); }
}
// Échap : d'abord sortir du champ, puis fermer la fiche, puis la sélection.
function echapper(a) {
  const v = volet();
  if (ecrit(a)) { if (["t-chercher", "chercher"].includes(a.id) && a.value) { a.value = ""; a.dispatchEvent(new Event("input", { bubbles: true })); return; } a.blur(); return apresDessin(); }
  if (v) { v.close(); if (v.contains(a)) a.blur(); return void setTimeout(apresDessin); }
  if (ui.selection) return quitterSelection(); curseur = null; a?.blur?.();
}

// --- L'aide « ? » ---
function aide() {
  let d = $("#aide"); if (!d) {
    d = document.createElement("dialog"); d.id = "aide"; d.className = "feuille"; d.setAttribute("aria-label", "Raccourcis du clavier");
    const l = [["Ajouter", "N"], ["Rechercher", CHERCHER], ["Suivant, précédent", "↓", "↑"], ["Ouvrir, puis modifier", "Entrée"], ["Terminer", "Espace"], ["Supprimer", SUPPR], ["Annuler", MAC ? "⌘Z" : "Ctrl Z"], ["Fermer", "Échap"], ["À venir : avant, après", "←", "→"], ["Discover : plus tard, tâche", "←", "→"], ["Cette aide", "?"]];
    d.innerHTML = `<div class="tete-feuille"><h2>Raccourcis</h2><button type="button" class="rond fermer" aria-label="Fermer">${icone("fermer")}</button></div><dl>${l.map(([nom, ...t]) => `<div><dt>${nom}</dt><dd>${t.map((x) => `<kbd>${x}</kbd>`).join("")}</dd></div>`).join("")}</dl><p class="petit">Clic droit sur une tâche ou un projet : son menu.</p>`;
    document.body.append(d); brancherFeuille(d); tailles.observe(d);
  }
  ouvrirFeuille(d);
}

// Cliquer une ligne pendant qu'on écrit à droite : quitter le champ enregistre, et la liste redessinée à cet instant avalerait le clic.
// Entre l'appui et le clic, rien ne se redessine ; aussitôt après, oui.
let relache = 0;
function appuyer() { clearTimeout(relache); ui.presse = true; }
function relacher(apres = 0) { if (!ui.presse) return; clearTimeout(relache); relache = setTimeout(relever, apres); }
function relever() { const saute = ui.presse === "saute"; ui.presse = false; if (saute) liens.dessiner?.(); }

// --- Passer du petit au grand écran, et retour : la fenêtre change de taille, rien de ce qui est ouvert ou écrit ne se perd ---
const DISCOVER = [["#g-plus-tard", "←", 0], ["#idee-avant", "↑", 0], ["#idee-apres", "↓", 0], ["#g-supprimer", SUPPR, 0], ["#en-tache", "→", 1]];
function habiller(oui) {   // les touches écrites dans la barre de Discover, et la croix des volets
  for (const k of $$("#gestes kbd, #gestes .mot")) k.remove();
  if (oui) { $("#g-plus-tard").after($("#d-fleches")); for (const [s, t, fin] of DISCOVER) $(s).insertAdjacentHTML(fin ? "beforeend" : "afterbegin", touche(t)); $("#g-supprimer").insertAdjacentHTML("beforeend", '<span class="mot">Supprimer</span>'); } else $("#gestes").before($("#d-fleches"));
  $("#icone-note").textContent = `Pour la voir ${oui ? "dans le Dock ou " : ""}sur ton écran d’accueil, retire l’app et remets-la.`;
  for (const s of VOLETS) $(s + " .fermer use").setAttribute("href", oui ? "#i-fermer" : "#i-bas");
}
function basculer() {
  const oui = ordi(), a = document.activeElement, plage = ecrit(a) ? [a.selectionStart, a.selectionEnd] : null, fenetres = [...ouvertes].filter((d) => d.open && !d.hasAttribute("data-volet"));
  if (oui) construire(); if (barre) barre.hidden = !oui; habiller(oui); peinte = ""; for (const l of $$(".du-volet")) l.hidden = !oui;
  if (oui) for (const d of fenetres) { if (VOLETS.includes("#" + d.id) && !d.hasAttribute("data-neuve")) { const s = d.scrollTop; enVolet(d); d.scrollTop = s; setTimeout(() => (d.id === "fiche" ? liens.garderTexte?.() : garderTextes()), 900); } else { places.set(d, null); d.removeAttribute("data-pres"); placer(d); } }
  else {
    const v = volet(), haut = v?.scrollTop || 0; racine.removeAttribute("data-volet"); for (const d of fenetres) { d.style.cssText = ""; d.removeAttribute("data-pres"); }
    if (v) { for (const d of fenetres) fermerSansBruit(d); fermerSansBruit(v); v.removeAttribute("data-volet"); for (const d of [v, ...fenetres]) ouvrirFeuille(d); v.scrollTop = haut; }   // la fiche repasse dessous, ce qui était par-dessus le reste
  }
  liens.dessiner?.(); if (a && a !== document.body && document.activeElement !== a) { a.focus({ preventScroll: true }); if (plage?.[0] != null) try { a.setSelectionRange(...plage); } catch {} }
}

export function brancherOrdi() {
  brancherGrand({ volet: ouvrirAdroite, placer, basculer });
  Object.assign(liens, { majVolet, dessine: () => { dessinerBarre(); apresDessin(); } });
  document.addEventListener("pointerdown", (e) => { if (ordi() && e.button === 0) appuyer(); viser(e.clientX, e.clientY, e.target); const l = e.target.closest(LIGNES); if (l) curseur = { cle: cleDe(l), k: lignes().indexOf(l) }; else if (!e.target.closest("dialog, #bulle")) curseur = null; }, true);
  document.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; const a = document.activeElement, b = a?.getBoundingClientRect?.(); if (b?.width && a !== document.body) viser(b.left, b.bottom, a); else ancre = null; }, true);
  document.addEventListener("click", () => { if (!ui.presse) return; clearTimeout(relache); const saute = ui.presse === "saute"; ui.presse = false; if (saute) setTimeout(() => liens.dessiner?.()); }, true);
  document.addEventListener("pointerup", (e) => relacher(e.pointerType === "mouse" ? 0 : 400), true); for (const n of ["pointercancel", "dragend"]) document.addEventListener(n, () => relacher(), true); addEventListener("blur", () => relacher());
  document.addEventListener("keydown", surTouche); document.addEventListener("keyup", (e) => { if (ordi() && e.key === " " && !modale() && e.target.closest?.("#t-liste .corps, #cal [data-id]")) e.preventDefault(); });
  document.addEventListener("contextmenu", (e) => {
    if (!ordi() || e.pointerType === "touch" || modale()) return; const p = e.target.closest("#lateral [data-va^='projet:'], .ligne-projet"), t = e.target.closest("#t-liste li[data-id], #cal [data-id], #tache-sous li[data-id]"); if (!p && !t) return;
    e.preventDefault(); viser(e.clientX, e.clientY, e.target, true); if (p) menuProjet(p.dataset.pid || p.dataset.va.slice(7)); else if (!ui.selection) menuTache(t.dataset.id);
  });
  for (const s of VOLETS) $(s).addEventListener("close", (e) => { if (e.target !== $(s) || $(s).open) return; $(s).removeAttribute("data-volet"); majMarques(); });
  // Une fiche par-dessus la liste (fenêtre étroite) se ferme en cliquant à côté, ailleurs que sur une autre tâche.
  document.addEventListener("click", (e) => { const v = ordi() && volet(); if (v && innerWidth < 1100 && !modale() && !e.target.closest("dialog, [data-id], #lateral, #bulle, button, input")) v.close(); });
  $$("dialog").forEach((d) => tailles.observe(d)); addEventListener("resize", () => { if (ordi()) for (const d of $$("dialog.feuille[open]:not([data-volet])")) placer(d); });
  if (ordi()) basculer();
}
