// Proposer les étiquettes déjà utilisées pendant qu'on en écrit une : dans la fiche d'une tâche, l'ajout rapide (« @ »), un filtre, la
// sélection de plusieurs tâches. La liste s'ouvre à plat sous le champ, reste au-dessus du clavier de l'iPhone, et se parcourt aussi aux
// flèches. Tout vient des tâches gardées dans le téléphone : rien à attendre, avec ou sans réseau. Les règles sont dans taches.js.
import { monde } from "./base.js";
import { proposerEtiquettes } from "./taches.js";
import { h, icone } from "./ui.js";

const LIGNE = 46;
let numero = 0, appuye = false;   // un doigt ou la souris est posé sur l'écran
for (const [n, v] of [["pointerdown", true], ["pointerup", false], ["pointercancel", false]]) document.addEventListener(n, () => { appuye = v; }, true);
// Le mot « @… » juste avant le curseur, ou null. `motif` : ce qui peut former ce mot ; il rend [début du mot, le mot sans son @].
export function motAvantCurseur(z, motif) {
  const fin = z.selectionStart ?? z.value.length; if (z.selectionEnd !== undefined && z.selectionEnd !== fin) return null;
  const m = z.value.slice(0, fin).match(motif); return m ? { debut: fin - m[1].length - 1, fin, mot: m[1] } : null;
}
// Remplace le mot « @… » en cours par l'étiquette choisie, et pose le curseur derrière.
export function remplacerMot(z, m, nom, suite = "") {
  const apres = z.value.slice(m.fin).replace(/^[\p{L}\p{N}_-]+/u, ""), tete = z.value.slice(0, m.debut) + "@" + nom + suite;
  z.value = tete + (suite ? apres.replace(/^ /, "") : apres); try { z.setSelectionRange(tete.length, tete.length); } catch {}
}

// champ : où l'on écrit ; zone : l'élément vide, dans la même feuille, où la liste se dessine. mot() rend les lettres déjà écrites (vide :
// les plus utilisées), ou null si l'on n'écrit pas une étiquette. posees() : celles déjà mises. creer : proposer « Créer … » quand elle
// n'existe pas. dansTexte : le mot s'écrit au milieu d'une phrase ; une fois entier, il n'y a plus rien à choisir. choisir(nom) range l'étiquette.
export function completer(champ, { zone, mot, posees = () => [], creer = true, dansTexte = false, choisir }) {
  let choix = [], vise = -1, refuse = null, touche = 0, vus = "";
  const id = "propositions-" + ++numero, feuille = champ.closest("dialog"), vv = window.visualViewport;
  zone.classList.add("propositions"); zone.setAttribute("role", "listbox"); zone.setAttribute("aria-label", "Étiquettes proposées"); zone.id ||= id; zone.hidden = true;
  for (const [k, v] of [["role", "combobox"], ["aria-autocomplete", "list"], ["aria-expanded", "false"], ["aria-controls", zone.id]]) champ.setAttribute(k, v);

  const basVisible = () => (vv ? vv.offsetTop + vv.height : innerHeight);
  // Ce qui tient entre le champ et le clavier. Une feuille posée en haut de l'écran (ajout rapide, nom) garde son bouton visible sous la liste.
  const place = () => {
    const haute = feuille?.matches(".dessus") ? feuille.getBoundingClientRect().height - zone.offsetHeight + (zone.hidden ? 8 : 0) : 170;
    return Math.max(haute === 170 && creer ? 3 : 2, Math.min(creer ? 6 : 5, Math.floor(((vv ? vv.height : innerHeight) - haute) / LIGNE)));
  };
  // La liste entière au-dessus du clavier : la feuille défile d'autant, sans jamais cacher le champ. `--clavier` lui donne de quoi défiler.
  function caler() {
    if (!choix.length || !feuille) return;
    feuille.style.setProperty("--clavier", Math.max(0, Math.round(feuille.getBoundingClientRect().bottom - basVisible())) + "px");
    const z = zone.getBoundingClientRect(), manque = z.bottom + 8 - basVisible(); if (manque <= 0) return;
    const tete = feuille.querySelector(".tete-feuille")?.getBoundingClientRect().bottom ?? 0;
    feuille.scrollTop += Math.min(manque, Math.max(0, champ.getBoundingClientRect().top - tete - 8));
  }
  function fermer() { if (!choix.length && zone.hidden) return; choix = []; vise = -1; vus = ""; zone.hidden = true; zone.textContent = ""; champ.setAttribute("aria-expanded", "false"); champ.removeAttribute("aria-activedescendant"); }
  function viser(k) {
    vise = k; [...zone.children].forEach((b, i) => b.setAttribute("aria-selected", String(i === k)));
    if (k < 0) champ.removeAttribute("aria-activedescendant"); else { champ.setAttribute("aria-activedescendant", `${id}-${k}`); }
  }
  function maj() {
    const q = document.activeElement === champ ? mot() : null; if (q === null || q === refuse) return fermer(); refuse = null;
    const p = proposerEtiquettes(monde.taches, q, { posees: posees(), max: 5, plusLongues: dansTexte }), neuve = creer && p.neuve ? [{ nom: p.neuve, neuve: true }] : [];
    const suite = [...p.liste.slice(0, place() - neuve.length).map((nom) => ({ nom })), ...neuve], cle = JSON.stringify([q, suite]);
    if (!suite.length) return fermer(); if (cle === vus) return caler();
    choix = suite; vus = cle;
    zone.innerHTML = choix.map((c, k) => `<button type="button" role="option" tabindex="-1" id="${id}-${k}" data-k="${k}" aria-selected="false">${icone(c.neuve ? "plus" : "etiquette")}<span>${c.neuve ? `Créer « ${h(c.nom)} »` : h(c.nom)}</span></button>`).join("");
    zone.hidden = false; champ.setAttribute("aria-expanded", "true");
    viser(p.debut && !p.exacte ? 0 : -1);   // Entrée prend la ligne marquée ; sans marque (les lettres sont au milieu du nom), elle garde ce qui est écrit
    caler();
  }
  function prendre(k) { const c = choix[k]; if (!c) return; fermer(); choisir(c.nom); champ.focus({ preventScroll: true }); maj(); }

  champ.addEventListener("input", () => { refuse = null; maj(); }); champ.addEventListener("focus", maj); champ.addEventListener("click", maj);
  champ.addEventListener("keyup", (e) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) maj(); });
  // En quittant le champ, la liste ne s'efface qu'une fois le doigt relevé : le bouton touché, juste dessous, ne se dérobe pas.
  const quitter = () => { if (document.activeElement === champ) return; if (appuye) return setTimeout(quitter, 60); fermer(); feuille?.style.removeProperty("--clavier"); };
  champ.addEventListener("blur", () => setTimeout(quitter, Date.now() < touche ? 350 : 120));
  champ.addEventListener("keydown", (e) => {
    if (!choix.length || e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") viser(e.key === "ArrowDown" ? (vise + 1) % choix.length : vise <= 0 ? choix.length - 1 : vise - 1);
    else if (e.key === "Enter" && vise >= 0 && !e.metaKey && !e.ctrlKey) prendre(vise);
    else if (e.key === "Escape") { refuse = mot(); fermer(); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // Toucher la liste garde le champ actif, et le clavier de l'iPhone ouvert.
  zone.addEventListener("pointerdown", () => { touche = Date.now() + 700; }); zone.addEventListener("mousedown", (e) => e.preventDefault());
  zone.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) prendre(Number(b.dataset.k)); });
  for (const n of ["resize", "scroll"]) vv?.addEventListener(n, () => { if (choix.length) { if (n === "resize") maj(); caler(); } });
  return { maj, fermer, touchee: () => Date.now() < touche, marquee: () => (vise >= 0 && choix[vise] && !choix[vise].neuve ? choix[vise].nom : null) };   // marquee : ce qu'Entrée prendrait
}
