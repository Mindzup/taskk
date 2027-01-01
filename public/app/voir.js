// Les images à l'écran : la bande de vignettes (ajout, fiche d'une idée, fiche d'une tâche), l'image en grand, et les façons d'en ajouter une :
// le bouton (photo ou photothèque, par le système), coller, ou glisser depuis un ordinateur. Les images elles-mêmes sont dans images.js.
import { IMAGES } from "./regles.js";
import { agir, imagesIdee, imagesSur, joindreAudio, monde, porteurs } from "./base.js";
import { $, $$, ANNULER, calme, dire, fermerFeuille, h, icone, liens, modale, ordi, ouvrirMenu, retenir, tenir, ui } from "./ui.js";
import { balise, brouillons, garderImage, habiller, jeter, poser, reserver, surEnvoi, surRefus } from "./images.js";

const AJOUT = "ajout", retirees = new Set(), lots = new Set(), avis = new Map();   // retirées ici et encore à l'écran ; en préparation, et un mot à dire, par bande
const enCours = (cle) => [...lots].reduce((n, l) => n + (l.cle === cle ? l.reste : 0), 0);   // un lot suit son idée ou sa tâche : gardée pendant la préparation, elle reçoit ses images ensuite
export const suivre = (idee) => { for (const l of lots) if (l.cle === AJOUT) { l.cle = idee; l.suit = true; } };
const changeable = (id) => { const x = monde.idees.get(id) || monde.taches.get(id); return !!x && x.etat !== "corbeille" && x.etat !== "supprimee"; };   // `id`, `cle` : le numéro d'une idée ou d'une tâche
// Les images de l'ajout en cours, sans celles qu'on vient de retirer.
export const imagesAjout = () => brouillons().filter((x) => !retirees.has(x.id));
const combien = (cle) => (cle === AJOUT ? imagesAjout() : imagesSur(cle)).length;
const laTache = () => liens.cleTache?.() || "";   // la fiche d'une tâche ouverte : son numéro, ou l'idée dont on prépare la tâche

// --- La bande. Une image retirée laisse sa place à un bouton « Annuler » tant que la feuille est ouverte : une bulle ne s'y verrait pas. ---
function bande(zone, cle) {
  const l = !cle ? [] : cle === AJOUT ? brouillons() : porteurs(cle).flatMap((p) => [...monde.images.values()].filter((x) => x.idee === p && (!x.ote || retirees.has(x.id))).sort((a, b) => a.ordre - b.ordre || (a.id < b.id ? -1 : 1)));
  const la = l.filter((x) => !(cle === AJOUT ? retirees.has(x.id) : x.ote)), n = cle ? enCours(cle) : 0, mot = avis.get(cle) || "";
  const html = l.map((x) => { const k = la.indexOf(x); return k < 0 ? `<button type="button" class="vignette otee" data-remettre="${x.id}" aria-label="Remettre l’image retirée">${icone("retour")}<span>Annuler</span></button>` : `<button type="button" class="vignette" data-image="${x.id}" aria-label="Image${la.length > 1 ? ` ${k + 1} sur ${la.length}` : ""}, agrandir">${balise(x.id)}</button>`; }).join("")
    + '<span class="vignette squelette" role="status" aria-label="Image en préparation"></span>'.repeat(n) + (mot ? `<p class="petit" role="status">${h(mot)}</p>` : "");
  if (zone.html === html) return; zone.html = html; zone.innerHTML = html; zone.hidden = !html; habiller(zone); const d = zone.closest("dialog"); if (d?.open) tenir(d);
}
export function dessinerImages() {
  const n = combien(AJOUT), i = ui.fiche && monde.idees.get(ui.fiche), t = laTache(); bande($("#ajout-images"), AJOUT); bande($("#fiche-images"), ui.fiche); bande($("#tache-images"), t);
  $("#joindre").disabled = n + enCours(AJOUT) >= IMAGES;
  $("#fiche-joindre").hidden = !i || i.etat !== "active"; $("#fiche-joindre").disabled = !!i && combien(i.id) + enCours(i.id) >= IMAGES;
  $("#tache-joindre").hidden = !changeable(t) || combien(t) + enCours(t) >= IMAGES;   // quatre : les vignettes prennent sa place
  liens.hauteurTexte?.(); habiller(); if ($("#voir").open) majVoir();
}
// La feuille se referme : ce qui a été retiré l'est vraiment.
export function finRetraits(cle) { avis.delete(cle); for (const x of brouillons()) if (cle === AJOUT && retirees.has(x.id)) { retirees.delete(x.id); jeter(x.id); } if (cle !== AJOUT) for (const id of [...retirees]) if (porteurs(cle).includes(monde.images.get(id)?.idee)) retirees.delete(id); }
function dit(cle, mot) { if (!(cle === AJOUT ? $("#ajout") : ui.fiche === cle ? $("#fiche") : laTache() === cle && $("#tache")).open) return dire(mot); avis.set(cle, mot); liens.dessiner?.(); setTimeout(() => { if (avis.get(cle) === mot) { avis.delete(cle); liens.dessiner?.(); } }, 5000); }

// --- Ajouter ---
const estImage = (f) => /^image\//.test(f.type) || /\.(hei[cf]|jpe?g|png|webp|gif|avif)$/i.test(f.name || "");
// `cle` : le numéro d'une idée ou d'une tâche, ou « ajout ». Quatre images au plus : les premières choisies.
export async function ajouterImages(cle, fichiers) {
  const l = [...fichiers].filter(estImage), libres = IMAGES - combien(cle) - enCours(cle); if (!l.length) return; avis.delete(cle); if (cle === AJOUT) ui.avis = "";
  if (l.length > libres) dit(cle, `${IMAGES} images au plus par ${(cle === AJOUT ? ui.mode === "tache" : monde.taches.has(cle)) ? "tâche" : "idée"}.`);
  const prises = l.slice(0, Math.max(0, libres)), lot = { cle, reste: prises.length, suit: false }; lots.add(lot); liens.dessiner?.();
  for (const f of prises) {   // l'une après l'autre : une photo lourde prend de la mémoire
    let x = null; try { x = await garderImage(f); } catch { dit(lot.cle, "Image illisible."); }
    lot.reste--; if (x && lot.cle !== AJOUT) { if (changeable(lot.cle)) { const g = poser(x, lot.cle); if (!lot.suit) retenir(g); } else if (joindreAudio(lot.cle, { id: x.id, l: x.l, h: x.h })) reserver(x, lot.cle); } liens.dessiner?.();   // l'idée ou la tâche est partie entre-temps : l'image attend dans l'ajout
  }
  lots.delete(lot); liens.majSaisie?.();
}
const fichier = () => $("#fichier"); let suite = null;
function choisirImages(cle, d) { suite = cle; d.append(fichier()); fichier().value = ""; fichier().click(); }   // dans la feuille ouverte : ailleurs, rien ne répond
async function collerImages(cle) {
  try { const l = []; for (const x of await navigator.clipboard.read()) { const t = x.types.find((y) => y.startsWith("image/")); if (t) l.push(new File([await x.getType(t)], "image", { type: t })); } if (l.length) return ajouterImages(cle, l); dit(cle, "Pas d’image à coller."); }
  catch { dit(cle, "Rien n’a pu être collé."); }
}
// Le bouton image : un toucher ouvre le choix du système ; maintenu (ou clic droit), il propose aussi de coller.
function brancherBouton(b, cle) {
  const d = b.closest("dialog"); let long = 0, avale = false; const menu = () => ouvrirMenu("Image", [{ nom: ordi() ? "Choisir une image" : "Choisir ou prendre une photo", icone: "image", faire: () => choisirImages(cle(), d) }, { nom: "Coller", icone: "copie", faire: () => collerImages(cle()) }]);
  b.addEventListener("pointerdown", (e) => { avale = false; clearTimeout(long); if (e.button === 0) long = setTimeout(() => { avale = true; menu(); }, 480); });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, () => clearTimeout(long));
  b.addEventListener("contextmenu", (e) => { e.preventDefault(); if (e.pointerType === "mouse" && !avale) menu(); });
  b.addEventListener("click", () => { if (avale) { avale = false; return; } choisirImages(cle(), d); });
}
// Où va une image collée ou lâchée : l'ajout ouvert, la fiche ouverte (idée ou tâche), sinon une nouvelle idée depuis l'écran Idées.
function destination() {
  const d = modale(); if ($("#ajout").open) return AJOUT; if (d && d.id !== "fiche" && d.id !== "tache") return null; if ($("#tache").open && d?.id !== "fiche") return changeable(laTache()) ? laTache() : null;
  if ($("#fiche").open && monde.idees.get(ui.fiche)?.etat === "active") return ui.fiche; return !d && ui.ecran === "idees" ? "neuve" : null;
}
function recevoir(ou, fichiers) {
  if (ou === "neuve") { liens.ouvrirAjout("idee"); ou = AJOUT; }
  ajouterImages(ou, fichiers);
}

// --- Glisser une image depuis l'ordinateur, sur une idée, sur une tâche, ou ailleurs dans l'écran Idées ---
let cible = null;
const marquer = (e) => { if (cible !== e) { cible?.removeAttribute("data-depot"); cible = e; e?.setAttribute("data-depot", ""); } };
function sous(e) {   // ce qui est sous l'image : { ou, el }
  const d = modale(), el = e.target.closest?.("#ajout, #fiche, #tache, #t-liste li[data-id], #liste .ligne[data-id], .idee.la, #idees"); if (!el || (d && !d.contains(el))) return {};
  const id = el.id === "ajout" ? AJOUT : el.id === "fiche" ? ui.fiche : el.id === "tache" ? laTache() : el.dataset.id || (el.id === "idees" && ui.vue === "discover" ? ui.courante : null);
  if (id ? id !== AJOUT && !(monde.taches.has(id) ? changeable(id) : monde.idees.get(id)?.etat === "active") : el.id === "tache") return {}; return { ou: id || "neuve", el: el.id === "idees" && id ? $(".idee.la") || el : el };
}
function brancherDepot() {
  const avec = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  addEventListener("dragover", (e) => { if (!avec(e)) return; e.preventDefault(); const { ou, el } = sous(e); e.dataTransfer.dropEffect = ou ? "copy" : "none"; marquer(el || null); });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) marquer(null); });
  addEventListener("drop", (e) => { if (!avec(e)) return; e.preventDefault(); const { ou } = sous(e), l = [...e.dataTransfer.files]; marquer(null); if (!ou) return; if (!l.some(estImage)) return dire("Seules les images se déposent ici."); recevoir(ou, l); if (ou !== AJOUT && ou !== "neuve" && ou !== ui.fiche && ou !== laTache()) dire("Image ajoutée"); });
}

// --- En grand : on passe de l'une à l'autre de côté, on referme en tirant vers le bas, par la croix ou en touchant à côté ---
let vues = [], ou = "", rang = 0;
const piste = () => $("#voir-piste");
export function agrandir(cle, id) {
  ou = cle; rang = 0; vues = []; majVoir(id); if (!vues.length) return; const d = $("#voir"); d.classList.remove("sort"); if (!d.open) d.showModal(); allerVoir(Math.max(0, vues.indexOf(id)), false);
}
function majVoir(id = vues[rang]) {
  const l = (ou === AJOUT ? imagesAjout() : imagesSur(ou)), ids = l.map((x) => x.id); if (!ids.length) { vues = []; if ($("#voir").open) $("#voir").close(); return; }
  if (ids.join() !== vues.join()) { const k = vues.indexOf(id); vues = ids; piste().innerHTML = l.map((x, n) => `<figure>${balise(x.id, false).replace('alt=""', `alt="Image ${n + 1} sur ${l.length}" width="${x.l}" height="${x.h}"`)}</figure>`).join(""); habiller(piste()); rang = ids.includes(id) ? ids.indexOf(id) : Math.min(Math.max(0, k), ids.length - 1); allerVoir(rang, false); }
  direRang();
}
function direRang() { const n = vues.length; $("#voir-rang").textContent = n > 1 ? `${rang + 1} sur ${n}` : ""; $("#voir-avant").hidden = $("#voir-apres").hidden = n < 2; $("#voir-avant").disabled = rang === 0; $("#voir-apres").disabled = rang >= n - 1; $("#voir-oter").hidden = ou !== AJOUT && !changeable(monde.images.get(vues[rang])?.idee); }
function allerVoir(k, doux = true) { rang = Math.max(0, Math.min(vues.length - 1, k)); piste().scrollTo({ left: rang * piste().clientWidth, behavior: doux && !calme() ? "smooth" : "auto" }); direRang(); }
function retirer() {
  const id = vues[rang], de = ou !== AJOUT && monde.images.get(id)?.idee; if (!id) return;   // `de` : une tâche montre aussi les images de son idée
  if (de) {
    liens.garderTexte?.(); const x = monde.idees.get(ou);
    if (x?.etat === "active" && !x.texte && vues.length === 1) {   // il ne resterait rien : c'est l'idée qui part, entière, dans la corbeille
      $("#voir").close(); if ($("#fiche").open) $("#fiche").close(); retenir(agir("corbeille", ou)); return dire("Idée supprimée", { actions: [ANNULER] });
    }
    retirees.add(id); retenir(agir("i.oter", id, { idee: de }));   // depuis une fiche, c'est la bande qui propose « Annuler »
    if (!$$("dialog[open]:not(#voir)").length) dire("Image retirée", { actions: [ANNULER] });
  } else { retirees.add(id); ui.avis = ""; }
  liens.dessiner?.(); liens.majSaisie?.();
}
export function remettre(id) {
  retirees.delete(id); const x = monde.images.get(id); if (x?.ote) { agir("i.remettre", id, { idee: x.idee }); ui.defaire = ui.defaire.filter((lot) => !lot.some((g) => g.id === id && g.type === "i.oter")); }
  liens.dessiner?.(); liens.majSaisie?.();
}

export function brancherVoir() {
  const d = $("#voir"), p = piste();
  for (const [s, cle] of [["#ajout-images", () => AJOUT], ["#fiche-images", () => ui.fiche], ["#tache-images", laTache]]) $(s).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.remettre) remettre(b.dataset.remettre); else agrandir(cle(), b.dataset.image); });
  brancherBouton($("#joindre"), () => AJOUT); brancherBouton($("#fiche-joindre"), () => ui.fiche); brancherBouton($("#tache-joindre"), laTache);
  fichier().addEventListener("change", () => { const l = [...fichier().files], cle = suite; if (cle && l.length) ajouterImages(cle, l); });
  p.addEventListener("click", (e) => { if (e.target.tagName !== "IMG") fermerFeuille(d); });
  p.addEventListener("scroll", () => { if (!p.clientWidth) return; const k = Math.round(p.scrollLeft / p.clientWidth); if (k !== rang && k >= 0 && k < vues.length) { rang = k; direRang(); } }, { passive: true });
  $("#voir-oter").addEventListener("click", retirer); $("#voir-avant").addEventListener("click", () => allerVoir(rang - 1)); $("#voir-apres").addEventListener("click", () => allerVoir(rang + 1));
  d.addEventListener("keydown", (e) => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); allerVoir(rang + n); } else if (ordi() && (e.key === "Delete" || e.key === "Backspace") && !$("#voir-oter").hidden) { e.preventDefault(); retirer(); } });
  d.addEventListener("close", () => { p.textContent = ""; vues = []; }); addEventListener("resize", () => { if (d.open) allerVoir(rang, false); });
  document.addEventListener("paste", (e) => {
    const l = [...(e.clipboardData?.files || [])].filter(estImage); if (!l.length || (/INPUT|TEXTAREA/.test(e.target.tagName || "") && e.clipboardData.getData("text/plain").trim())) return;   // du texte copié avec son image : le texte s'écrit
    const ici = destination(); if (!ici) return; e.preventDefault(); recevoir(ici, l);
  });
  brancherDepot(); surEnvoi(() => liens.dessiner?.()); surRefus((plein) => dire(plein ? "Plus de place en ligne pour cette image." : "Une image n’a pas pu être envoyée."));
}
