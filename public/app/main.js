// Navigation (Aujourd'hui, À venir, Idées, Parcourir), l'ajout rapide d'une tâche ou d'une idée au clavier et à la voix, les idées
// (Toutes, la fiche), les réglages et la fiche d'un projet. Les écrans des tâches sont dans vues-taches.js, la feuille des
// dates dans planifier.js, Discover dans discover.js, ce que les écrans partagent dans ui.js.
import "./accord.js";
import { enLocal } from "./fuseau.js";
import { brancherAgendas, majAgendas } from "./agendas.js";
import { brancherIa, maj as majIa } from "./ia.js";
import { brancherSortie } from "./sortir.js";
import { brancherVersion, demanderVersion } from "./version.js";
import { brancherVeille, surGeste } from "./veille.js";
import { alerteFuseau, brancherFuseau, majFuseau } from "./ou.js";
import { ecart, jourLocal, normaliser } from "./regles.js";
import { libelleFin, maj } from "./repetitions.js";
import { etiquetteConnue, libelleCreneau, libelleDuree, libelleHeure, libelleJour, libelleRepete, lire } from "./taches.js";
import { agir, ecrit, enAttente, garderAudio, imagesIdee, monde, nombreEnAttente, numero, oterAudio, ouvrir, reglerProjet, relancerAudio, surChangement, surDictee } from "./base.js";
import { MAX, ecouter, possible } from "./voix.js";
import { $, $$, ajuster, ANNULER, brancherChoix, brancherFeuilles, calme, defaire, dire, fermerFeuille, h, icone, liens, majDefaire, modale, nomIdee, ordi, ouvrirChoix, ouvrirFeuille, ouvrirMenu, phrase, projetDe, retenir, surBaisser, suspendu, tenir, ui } from "./ui.js";
import { completer, motAvantCurseur, remplacerMot } from "./etiquettes.js";
import { COULEURS, DEFAUT, ID_REGLAGES, hexDe, hexValide, teintes } from "./couleur.js";
import { ICONES } from "./icones.js";
import { alerteRappels, brancherRappels, eteints, rappelTouche, regarderRappels, veillerRappels } from "./rappels.js";
import { brancherRappeler, defautRappels, ditRappels, ouvrirRappel, ouvrirRappelParDefaut } from "./rappeler.js";
import { libelleRappel, rappelsDe } from "./moments.js";
import { brancherPlanifier, libelleDate, planifier } from "./planifier.js";
import { brancherTaches, contexteCourant, dessinerTaches, ditAjoutee, garderTextes, ligneTacheRecente, ouvrirTache, voirTaches } from "./vues-taches.js";
import { brancherImporter } from "./importer.js";
import { brancherDiscover, dessinerDiscover, enGeste, enTache, toucheDiscover } from "./discover.js";
import { brancherOrdi } from "./ordi.js";
import { balise, enTexte, ouvrirImages, poser, rendre, reserver } from "./images.js";
import { brancherVoir, dessinerImages, finRetraits, imagesAjout, suivre } from "./voir.js";

// --- Petits textes ---
const JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
function quand(ms, t = Date.now()) { const n = ecart(jourLocal(t), jourLocal(ms)); return n <= 1 ? "demain" : n <= 6 ? `dans ${n} jours` : `le ${JOUR_MOIS.format(enLocal(ms))}`; }
const retour = (i, t = Date.now()) => (i.attend <= t ? "à voir" : "revient " + quand(i.attend, t));
function notee(i, t = Date.now()) { const n = ecart(jourLocal(i.cree), jourLocal(t)); return n <= 0 ? "Notée aujourd’hui" : n === 1 ? "Notée hier" : n < 60 ? `Notée il y a ${n} jours` : `Notée le ${JOUR_MOIS.format(enLocal(i.cree))}`; }
const secondes = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}`);
const duree = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const nomProjet = (id) => projetDe(id)?.nom || "Sans projet";


// --- Navigation : quatre onglets autour du bouton d'ajout. L'app s'ouvre sur Aujourd'hui. ---
function majApp() { const a = $("#app"); a.dataset.ecran = ui.ecran; a.dataset.vue = ui.ecran === "idees" ? ui.vue : ui.tvue; if (ui.ecran === "idees") delete a.dataset.cal; }   // data-cal : la largeur du calendrier, jamais celle des idées
// vers : "auj" | "avenir" | "parcourir" | "idees". `pose` : la page est déjà choisie (ui.tvue, ui.pile), il reste à la montrer.
function aller(vers, pose = false) {
  const avant = ui.ecran, ecran = vers === "idees" ? "idees" : "taches", meme = avant === ecran && (ecran === "idees" || vers === ui.tvue);
  ui.ecran = ecran; $("#taches").hidden = ecran !== "taches"; $("#idees").hidden = ecran !== "idees";
  if (avant !== ecran) { const el = $("#" + ecran); el.style.setProperty("--de", (ecran === "idees" && ui.tvue !== "parcourir" ? 16 : ecran === "idees" ? -16 : vers === "parcourir" ? 16 : -16) + "px"); el.classList.remove("entre"); void el.offsetWidth; el.classList.add("entre"); }
  if (ecran === "taches" && !pose) voirTaches(vers, meme);
  if (ecran === "idees" && meme && ui.vue === "toutes") $("#defile").scrollTo({ top: 0, behavior: calme() ? "auto" : "smooth" });
  const ici = ecran === "idees" ? "idees" : ui.tvue;
  for (const o of $$("#barre .onglet")) { if (o.dataset.vers === ici) o.setAttribute("aria-current", "page"); else o.removeAttribute("aria-current"); }
  $("#centre").setAttribute("aria-label", ecran === "idees" ? "Noter une idée" : "Ajouter une tâche");
  majApp(); dessiner();
}
function voir(vue) {
  ui.vue = vue; $("#discover").hidden = vue !== "discover"; $("#toutes").hidden = vue !== "toutes";
  for (const b of $$("#vues-idees button")) b.setAttribute("aria-selected", String(b.dataset.vue === vue));
  majApp(); dessiner();
}

// --- Ajout rapide : une feuille en haut de l'écran, au-dessus du clavier. Une tâche dont le français est lu au fil de la frappe, ou une idée. ---
const champ = () => $("#champ"), ajout = () => $("#ajout");
// La feuille reste ouverte après un ajout, pour enchaîner ; un texte commencé est gardé (brouillon) avec sa description, sa date choisie et
// ce qu'on a refusé, et revient tel quel à la prochaine ouverture.
const ecritDeja = () => !!(champ().value.trim() || $("#champ-note").value.trim()), commence = () => ecritDeja() || !!imagesAjout().length;
function garderBrouillon() {
  try {
    localStorage.setItem("brouillon", champ().value); localStorage.setItem("brouillon-mode", ui.mode);
    if (commence()) localStorage.setItem("brouillon-suite", JSON.stringify({ note: $("#champ-note").value, force: ui.force, sauf: [...ui.sauf], contexte: ui.contexte })); else localStorage.removeItem("brouillon-suite");
  } catch {}
}
const suiteDuBrouillon = () => { try { return JSON.parse(localStorage.getItem("brouillon-suite") || "null") || {}; } catch { return {}; } };
function ouvrirAjout(mode = "tache", contexte = {}) {
  const b = commence() ? suiteDuBrouillon() : {};
  try { if (commence() && localStorage.getItem("brouillon-mode")) mode = localStorage.getItem("brouillon-mode") === "idee" ? "idee" : "tache"; } catch {}
  if (imagesAjout().length && !(mode === "tache" && ecritDeja())) mode = "idee";   // des images choisies attendent leur idée
  const vieux = b.contexte?.jour && b.contexte.jour < jourLocal();   // commencé un autre jour : le jour de l'écran, pas celui d'hier ; la date choisie à la main, elle, ne bouge pas
  ui.contexte = mode !== "tache" ? {} : vieux ? { ...contexte, jour: contexte.jour || jourLocal() } : b.contexte || contexte; ui.force = b.force || {}; ui.sauf = new Set(b.sauf || []); ui.avis = ""; ui.recents = ui.recents.filter((id) => monde.audios.some((a) => a.id === id));
  choisirMode(mode); ouvrirFeuille(ajout()); champ().focus(); dessinerAjout();
}
function choisirMode(mode) {
  ui.mode = mode; const tache = mode === "tache";
  for (const b of $$("#mode button")) b.setAttribute("aria-selected", String(b.dataset.mode === mode));
  champ().enterKeyHint = tache ? "done" : "enter"; champ().placeholder = tache ? "Une tâche ?" : "Une idée ?"; champ().setAttribute("aria-label", tache ? "Une tâche" : "Une idée");
  $("#champ-note").hidden = !tache; $("#delais-noter").hidden = tache; $("#aides").hidden = !tache; $("#garder").textContent = tache ? "Ajouter" : "Garder";
  $("#dicter").hidden = !possible(); $("#dicter").setAttribute("aria-label", tache ? "Dicter une tâche" : "Dicter une idée");
  majSaisie(); dessinerImages();
}
// Ce que l'app a compris du texte, avec ce que l'écran d'où l'on vient ajoute (Aujourd'hui, un projet, une étiquette) et la date choisie à la main.
function lecture() {
  const c = ui.contexte, f = ui.force, l = lire(champ().value, { projets: monde.projets, sections: monde.sections, projet: c.projet || null, sauf: ui.sauf, ecran: c.jour && !ui.sauf.has("contexte:jour") ? { jour: c.jour, heure: c.heure || null } : null, choisie: f.date || null });
  // Un rappel choisi à la main ({ v, mots }) l'emporte sur celui du texte tel qu'il était alors ; « rappel 1h avant », écrit après coup, reprend la main.
  l.mots = l.compris.filter((x) => x.genre === "rappel").map((x) => x.cle).join("|"); l.main = !!f.rappels && (f.rappels.mots === l.mots || !l.rappels);
  if (l.main) { l.rappels = f.rappels.v; l.compris = l.compris.filter((x) => x.genre !== "rappel"); }
  if (f.date) {
    Object.assign(l, f.date); l.compris = [{ genre: "date", cle: "force:date", v: f.date, texte: "" }, ...l.compris.filter((x) => !["jour", "heure", "duree", "repete"].includes(x.genre))];
  } else if (c.jour && !l.jour && !ui.sauf.has("contexte:jour")) { const heure = c.heure && !l.heure ? c.heure : null; l.jour = c.jour; if (heure) l.heure = heure; l.compris.unshift({ genre: "jour", cle: "contexte:jour", v: { jour: c.jour, heure }, texte: "" }); }   // l'heure : un créneau touché dans le calendrier
  if (l.main) for (const v of l.rappels ? (l.rappels.length ? rappelsDe(l) : l.heure ? ["aucun"] : []) : []) l.compris.push({ genre: "rappel", cle: "force:rappel:" + v, v, texte: "" });
  if (l.heure && !l.rappels) l.compris.push({ genre: "rappel", cle: "rappel", v: ditRappels(l), texte: "" });   // avec une heure, la tâche prévient : la pastille le dit, et ouvre le choix
  if (c.projet && !l.projet && !ui.sauf.has("contexte:projet") && projetDe(c.projet)) { l.projet = c.projet; l.compris.push({ genre: "projet", cle: "contexte:projet", v: c.projet, texte: "" }); }
  // Une section écrite seule (« /santé ») dit aussi son projet : il est montré avec elle, et part avec elle.
  const s = l.compris.findIndex((x) => x.genre === "section");
  if (s >= 0 && !l.compris.some((x) => x.genre === "projet")) l.compris.splice(s, 0, { genre: "projet", cle: l.compris[s].cle, v: l.projet, texte: "" });
  for (const x of l.compris) if (x.genre === "etiquette") x.v = etiquetteConnue(monde.taches, x.v);   // « @Tel » reprend « tel », déjà utilisée
  l.etiquettes = [...new Set(l.etiquettes.map((e) => etiquetteConnue(monde.taches, e)))];
  for (const e of c.etiquettes || []) if (!l.etiquettes.includes(e) && !ui.sauf.has("contexte:@" + e)) { l.etiquettes.push(e); l.compris.push({ genre: "etiquette", cle: "contexte:@" + e, v: e, texte: "" }); }
  return l;
}
function majCompris() {
  const zone = $("#compris"), astuce = $("#astuce"), tache = ui.mode === "tache", texte = champ().value.trim();
  if (!tache || (!texte && !Object.keys(ui.contexte).length && !Object.keys(ui.force).length)) { zone.hidden = true; zone.textContent = ""; eteints($("#ajout-eteint"), false); astuce.hidden = !tache; astuce.textContent = "demain 9h · tous les lundis · p1 · #projet · @étiquette"; return; }
  const l = lecture(), auj = jourLocal(), jourDit = l.compris.some((c) => c.genre === "jour"), heureDite = l.compris.some((c) => c.genre === "heure");
  const nom = (c) => (c.genre === "date" ? libelleDate(c.v, auj) || "Sans date" : c.genre === "jour" ? libelleJour(c.v.jour, auj) + (c.v.heure && !heureDite ? " " + libelleHeure(c.v.heure) : "")
    : c.genre === "heure" ? (jourDit || l.repete ? "" : libelleJour(l.jour, auj, true) + " ") + libelleCreneau(c.v, c.duree) : c.genre === "duree" ? libelleDuree(c.v) : c.genre === "repete" ? libelleRepete(c.v) : c.genre === "fin" ? maj(libelleFin(c.v)) : c.genre === "rappel" ? (c.cle === "rappel" ? (c.v === "Aucun" ? "Sans rappel" : c.v) : c.v === "aucun" ? "Sans rappel" : libelleRappel(c.v, { ...l, jour: l.jour || null }, auj)) : c.genre === "priorite" ? "P" + c.v : c.genre === "projet" ? projetDe(c.v)?.nom || "" : c.genre === "section" ? "/" + (monde.sections.get(c.v)?.nom || "") : "@" + c.v);
  const rang = { date: 0, jour: 0, heure: 1, duree: 1.5, rappel: 1.7, repete: 2, fin: 2.1, priorite: 3, projet: 4, section: 5, etiquette: 6 };
  zone.innerHTML = [...l.compris].sort((a, b) => rang[a.genre] - rang[b.genre]).map((c) => `<button type="button" class="puce${c.genre === "priorite" ? " p" + c.v : ""}" data-cle="${h(c.cle)}" aria-label="${c.cle === "rappel" ? "Rappel, " + h(nom(c)) : h(nom(c)) + " : retirer"}">${c.genre === "rappel" ? icone("cloche") : ""}${h(nom(c))}${c.cle === "rappel" ? "" : icone("fermer", "trait ote")}</button>`).join("");
  zone.hidden = !l.compris.length;
  astuce.hidden = !!texte; eteints($("#ajout-eteint"), !!texte && rappelsDe(l, defautRappels()).length > 0);
}
function montrerSaisie() { ajuster(champ()); $("#garder").disabled = !champ().value.trim() && !(ui.mode === "idee" && imagesAjout().length); majCompris(); }
function majSaisie() { montrerSaisie(); garderBrouillon(); }
function choisirDelai(n) { ui.delai = ui.delai === n ? 0 : n; for (const b of $$("#delais-noter button")) b.setAttribute("aria-pressed", String(Number(b.dataset.n) === ui.delai)); }
const sansDelai = () => { if (ui.delai) choisirDelai(ui.delai); };
function garder() {
  const note = $("#champ-note").value.trim(), idee = ui.mode === "idee", texte = [champ().value.trim(), idee ? note : ""].filter(Boolean).join("\n"), images = idee ? imagesAjout() : [];   // la description d'une tâche devenue idée en cours de route suit if (!texte && !images.length) return;
  const id = numero(); let g;
  if (ui.mode === "tache") {
    const l = lecture();
    g = agir("t.creer", id, { titre: l.titre || texte, note: $("#champ-note").value, jour: l.jour, heure: l.heure, duree: l.duree, rappels: l.rappels, repete: l.repete, priorite: l.priorite, projet: l.projet, section: l.section, etiquettes: l.etiquettes }); retenir(g);
  } else { g = agir("creer", id, { texte, source: "clavier", ...(ui.delai ? { delai: ui.delai } : {}), ...(images.length ? { images: images.length } : {}) }); images.forEach((x, k) => poser(x, id, k)); suivre(id); finRetraits("ajout"); }
  const gardee = monde.idees.get(id);
  champ().value = ""; $("#champ-note").value = ""; proposees.fermer(); ui.sauf = new Set(); ui.force = {}; ui.avis = gardee && gardee.attend > Date.now() ? `Gardée. Elle revient ${quand(gardee.attend)}` : ""; sansDelai(); montrerSaisie(); ui.recents.unshift(id); dessinerAjout(); champ().focus();
  ecrit(g).then(majSaisie);   // le brouillon n'est oublié qu'une fois la note écrite dans le téléphone
}
// Les aides : la date s'ouvre dans la feuille des dates ; priorité, projet et étiquette s'écrivent dans le texte, où ils se lisent et se corrigent.
const sansMot = (v, m) => v.replace(new RegExp("(^|\\s)" + m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=\\s|$)", "gi"), "$1");
function ecrireMot(mot, retirer = []) {
  const z = champ(); let v = z.value; for (const m of retirer) v = sansMot(v, m);
  v = v.replace(/\s+/g, " ").trim(); z.value = mot ? (v + " " + mot).trimStart() + " " : v;
  ui.sauf = new Set([...ui.sauf].filter((k) => k.startsWith("contexte:"))); majSaisie(); z.focus();
}
// Un rappel changé à la main est gardé à part de la date : celle-ci peut encore se lire dans le texte. Remis comme à l'ouverture, il s'oublie.
function poserRappels(l, avant, v) { if (JSON.stringify(v ?? null) === JSON.stringify(l.rappels ?? null)) ui.force.rappels = avant; else ui.force.rappels = { v: v ?? null, mots: l.mots }; if (!ui.force.rappels) delete ui.force.rappels; }
function aideDate(heureOuverte = false) {
  const l = lecture(), avant = ui.force.rappels;
  planifier({ jour: l.jour, heure: l.heure, duree: l.duree, repete: l.repete, rappels: l.rappels, heureOuverte }, ({ rappels, ...date }) => { ui.force.date = date; poserRappels(l, avant, rappels); if (!date.jour) ui.sauf.add("contexte:jour"); majSaisie(); }, () => champ().focus());
}
function aideRappel() {
  const l = lecture(), avant = ui.force.rappels; ouvrirRappel({ jour: l.jour, heure: l.heure, repete: l.repete, rappels: l.rappels }, (r) => { poserRappels(l, avant, r); majSaisie(); }, { cle: "ajout", heure: () => aideDate(true) });
}
const aidePriorite = () => ouvrirMenu("Priorité", [1, 2, 3, 4].map((p) => ({ nom: "Priorité " + p, icone: "drapeau", choisi: lecture().priorite === p, faire: () => ecrireMot(p < 4 ? "p" + p : "", ["p1", "p2", "p3", "p4"]) })));
function aideProjet() {
  const l = lecture(), dits = l.compris.filter((c) => (c.genre === "projet" || c.genre === "section") && c.texte).map((c) => c.texte);
  ouvrirChoix({ actuel: l.projet || "", section: l.section, sans: "Boîte de réception", sections: monde.sections }, (id, section) => {
    if (!id) { ui.sauf.add("projet:mot"); ui.sauf.add("contexte:projet"); const z = champ(); let v = z.value; for (const d of dits) v = v.replace(d, ""); z.value = v.replace(/\s+/g, " ").trim(); majSaisie(); return z.focus(); }
    const z = champ(); let v = z.value; for (const d of dits) v = v.replace(d, ""); z.value = v;
    ecrireMot(`#${projetDe(id).nom.toLowerCase()}${section ? " /" + monde.sections.get(section).nom.toLowerCase() : ""}`);
  });
}
// « @ » : les étiquettes les plus utilisées s'ouvrent sous le texte ; quelques lettres les trient, ou en créent une.
let proposees = null; const motEtiquette = () => (ui.mode === "tache" ? motAvantCurseur(champ(), /(?:^|[\s(])@([\p{L}\p{N}_-]*)$/u) : null);
function aideEtiquette() {
  const z = champ(); if (!/(?:^|\s)@$/.test(z.value)) z.value = (z.value.trimEnd() + " @").trimStart();
  majSaisie(); z.focus(); try { z.setSelectionRange(z.value.length, z.value.length); } catch {} proposees.maj();
}
function ligneIdee(i, t) {
  const attente = enAttente(i.id), image = imagesIdee(i.id)[0];
  return `<li><button type="button" class="ligne" data-id="${i.id}"><span class="l1">${h(nomIdee(i))}</span><span class="l2${attente ? " en-attente" : ""}">${h(nomProjet(i.projet))} · ${i.etat === "corbeille" ? "dans la corbeille" : i.etat === "tache" ? "devenue une tâche" : attente ? "en attente d’envoi" : retour(i, t)}</span>${image ? `<span class="vignette petite">${balise(image.id)}</span>` : ""}</button></li>`;
}
const ETATS_AUDIO = { cours: "Transcription…", attente: "En attente", vide: "Rien entendu", panne: "La transcription ne répond pas", refus: "Trop long pour être transcrit" };
function ligneVocale(a) {
  const etat = a.etat === "attente" && monde.horsLigne ? "En attente du réseau" : ETATS_AUDIO[a.etat];
  return `<li class="vocale" data-audio="${a.id}"><button type="button" class="rond" data-role="lire" aria-label="Écouter l’enregistrement">${icone(ui.joue === a.id ? "pause" : "lire")}</button>
    <div class="texte-vocal"><div class="l1">${a.pour === "tache" ? "Tâche" : "Idée"} vocale · ${secondes(a.duree)}</div>${a.etat === "cours" ? '<span class="squelette" role="status" aria-label="Transcription en cours"></span>' : `<div class="l2">${etat}</div>`}</div>
    <button type="button" class="rond" data-role="relancer" aria-label="Relancer la transcription"${a.etat === "cours" ? " disabled" : ""}>${icone("relancer")}</button>
    <button type="button" class="rond" data-role="jeter" aria-label="Effacer l’enregistrement">${icone("corbeille")}</button></li>`;
}
// Dans la feuille d'ajout : ce qui vient d'être ajouté, et un mot quand quelque chose demande l'attention (la bulle ne se voit pas sous une feuille).
function dessinerAjout() {
  if (!ajout().open) return;
  const t = Date.now(), audios = new Map(monde.audios.map((a) => [a.id, a])), lignes = [];
  for (const id of ui.recents.slice(0, 3)) { const a = audios.get(id), i = monde.idees.get(id), x = monde.taches.get(id); if (a) lignes.push(ligneVocale(a)); else if (i) lignes.push(ligneIdee(i, t)); else if (x && x.etat !== "supprimee") lignes.push(ligneTacheRecente(x)); }
  const zone = $("#recents"); zone.innerHTML = lignes.join("");
  const n = nombreEnAttente(), p = $("#attente"), etat = !monde.stockage ? "Stockage du téléphone indisponible : garde l’app ouverte jusqu’à l’envoi." : [monde.horsLigne ? "Hors connexion" : "", n ? `${n} en attente d’envoi` : ""].filter(Boolean).join(" · ");
  p.textContent = ui.avis || etat; p.hidden = !p.textContent; dessinerImages();
}
// Un mot à dire : `dire` l'écrit dans la feuille d'ajout si elle est ouverte, sinon dans la bulle.
const prevenir = dire;

// --- Voix : dans la feuille d'ajout. Les cercles respirent avec le niveau sonore. ---
let dernierNiveau = 0, lisse = 0;
function surNiveau(n) {
  const t = performance.now(); if (t - dernierNiveau < 60) return; dernierNiveau = t;
  lisse = Math.max(n, lisse * 0.72); $("#onde").style.setProperty("--n", lisse.toFixed(3));
}
function surTemps(s) { const c = $("#chrono"); c.textContent = duree(s); c.classList.toggle("fin", s >= MAX - 15); }
function finEcoute() {
  ui.enr = null; lisse = 0; $("#ecoute").hidden = true; $("#saisie").hidden = false; delete $("#app").dataset.ecoute; delete ajout().dataset.ecoute;
  $("#dicter").disabled = false;
}
async function surFin({ octets, type, duree: d }) {
  finEcoute();
  if (d < 0.7 || !octets.byteLength) return prevenir("Trop court, rien n’est gardé.");
  const tache = ui.mode === "tache", images = tache ? [] : imagesAjout(), a = await garderAudio({ octets, type, duree: d, delai: tache ? 0 : ui.delai, pour: ui.mode, contexte: tache ? ui.contexte : null, images: images.map(({ id, l, h }) => ({ id, l, h })) });
  for (const x of images) reserver(x, a.id); if (!tache) suivre(a.id); montrerSaisie();
  ui.recents.unshift(a.id); sansDelai(); ui.avis = "";
  if (ajout().open) dessinerAjout(); else dire("Enregistrement gardé.");
}
async function parler() {
  if (ui.enr === "demande") return;
  if (ui.enr) return ui.enr.arreter();
  ui.enr = "demande"; ui.avis = ""; dessinerAjout(); $("#dicter").disabled = true;
  try {
    ui.enr = await ecouter({ surNiveau, surTemps, surFin });
    surTemps(0); $("#saisie").hidden = true; $("#ecoute").hidden = false; $("#app").dataset.ecoute = ""; ajout().dataset.ecoute = ""; champ().blur(); $("#arreter").focus({ preventScroll: true });
  } catch (e) {
    finEcoute(); const quoi = ui.mode === "tache" ? "ta tâche" : "ton idée";
    prevenir(e.name === "NotAllowedError" || e.name === "SecurityError" ? `Micro refusé. Écris ${quoi}.` : e.name === "NotFoundError" || e.name === "absent" ? `Pas de micro ici. Écris ${quoi}.` : `Le micro ne répond pas. Écris ${quoi}.`, { temps: 5200 });
  }
}
let lecteur = null;
function ecouterAudio(a) {
  if (lecteur) { lecteur.pause(); URL.revokeObjectURL(lecteur.src); lecteur = null; if (ui.joue === a.id) { ui.joue = null; return dessiner(); } }
  lecteur = new Audio(URL.createObjectURL(new Blob([a.octets], { type: a.type || "audio/mp4" }))); ui.joue = a.id;
  const fin = () => { if (ui.joue === a.id) { ui.joue = null; dessiner(); } };
  lecteur.onended = fin; lecteur.onerror = () => { fin(); dire("Lecture impossible sur cet appareil."); };
  lecteur.play().catch(() => lecteur?.onerror?.()); dessiner();
}
function surVocale(e) {
  const b = e.target.closest("[data-role]"), li = e.target.closest("[data-audio]"); if (!b || !li) return false;
  const a = monde.audios.find((x) => x.id === li.dataset.audio); if (!a) return true;
  if (b.dataset.role === "lire") ecouterAudio(a);
  if (b.dataset.role === "relancer") relancerAudio(a);
  if (b.dataset.role === "jeter") {
    if (ui.arme === a.id) { ui.arme = null; if (ui.joue === a.id) ecouterAudio(a); rendre((a.images || []).map((x) => x.id)); oterAudio(a.id); dire("Enregistrement effacé."); }
    else { ui.arme = a.id; setTimeout(() => { if (ui.arme === a.id) ui.arme = null; }, 3500); dire("Touche encore la corbeille pour effacer l’enregistrement.", { temps: 3500 }); }
  }
  return true;
}
function signaler() {   // un message, une seule fois, quand une dictée n'a pas donné de texte
  for (const a of monde.audios) {
    if (ui.signales.has(a.id) || !["vide", "panne", "refus"].includes(a.etat)) continue; ui.signales.add(a.id);
    dire({ vide: "Je n’ai rien entendu. L’enregistrement est gardé.", panne: "La transcription ne répond pas. L’enregistrement est gardé.", refus: "Enregistrement trop long pour être transcrit. Il est gardé." }[a.etat], { temps: 5200 });
  }
}

// --- Toutes ---
function dessinerToutes() {
  if (ui.ecran !== "idees" || ui.vue !== "toutes") return;
  const t = Date.now(), toutes = [...monde.idees.values()], actives = toutes.filter((i) => i.etat === "active"), jetees = toutes.filter((i) => i.etat === "corbeille"), devenues = toutes.filter((i) => i.etat === "tache");
  const cle = (i) => (projetDe(i.projet) ? i.projet : ""), presents = new Set(actives.map(cle));
  const puces = ui.corbeille ? [] : [["tout", "Tout"], ...monde.projets.filter((p) => presents.has(p.id)).map((p) => [p.id, p.nom]), ...(presents.has("") && presents.size > 1 ? [["", "Sans projet"]] : []), ...(devenues.length ? [["taches", "Devenues tâches"]] : [])];
  if (!puces.some(([k]) => k === ui.filtre)) ui.filtre = "tout";
  const zone = $("#filtres"); zone.innerHTML = puces.length > 2 || devenues.length ? puces.map(([k, nom]) => `<button type="button" class="puce" data-filtre="${h(k)}" aria-pressed="${k === ui.filtre}">${h(nom)}</button>`).join("") : "";
  const q = normaliser(ui.cherche), source = ui.corbeille ? jetees : ui.filtre === "taches" ? devenues : actives;
  const l = source.filter((i) => (ui.corbeille || ui.filtre === "tout" || ui.filtre === "taches" || cle(i) === ui.filtre) && (!q || normaliser(i.texte || nomIdee(i)).includes(q))).sort((a, b) => b.cree - a.cree);
  const liste = $("#liste"); liste.innerHTML = l.map((i) => ligneIdee(i, t)).join("");
  $("#vocales").innerHTML = ui.corbeille || q || ui.filtre === "taches" ? "" : monde.audios.filter((a) => a.pour !== "tache").map(ligneVocale).join("");
  const rien = $("#rien"); rien.hidden = l.length > 0 || (!ui.corbeille && !q && monde.audios.length > 0);
  rien.textContent = q ? `Rien pour « ${ui.cherche.trim()} ».` : ui.corbeille ? "La corbeille est vide." : actives.length ? "Aucune idée dans ce projet." : "Pas encore d’idée.";
  const c = $("#vers-corbeille"); c.hidden = !ui.corbeille && !jetees.length; c.textContent = ui.corbeille ? "Retour aux idées" : `Corbeille · ${jetees.length}`;
  $("#chercher").placeholder = actives.length > 1 ? `Chercher parmi ${actives.length} idées` : "Chercher";
  liens.dessine?.();
}

// --- Fiche d'une idée ---
function ouvrirFiche(id) {
  const i = monde.idees.get(id); if (!i || (ideeEnVolet() && ui.fiche === id)) return; if (ui.fiche) rangerTexte();
  ui.fiche = id; texteMontre = i.texte; const f = $("#fiche"), zone = $("#fiche-texte"); zone.value = i.texte; zone.readOnly = i.etat !== "active"; desarmer(); majFiche(); dessinerImages();
  ouvrirFeuille(f); hauteurTexte();
}
const ideeEnVolet = () => $("#fiche").open && $("#fiche").hasAttribute("data-volet"); let texteMontre = "", minuterieTexte = 0;   // à droite d'un grand écran ; le texte que la fiche a montré
// À droite, et avec des images, le texte prend la hauteur qu'il lui faut ; un Safari qui ne sait pas le faire seul est aidé.
const hauteurTexte = () => { const z = $("#fiche-texte"), juste = !$("#fiche-images").hidden; $("#fiche").classList.toggle("avec-images", juste); if ((ideeEnVolet() || juste) && !CSS.supports("field-sizing", "content")) ajuster(z); else z.style.height = ""; };
const tacheDe = (i) => { const x = i.tache && monde.taches.get(i.tache); return x && x.etat !== "supprimee" ? x : null; };
function majFiche() {
  const f = $("#fiche"), i = ui.fiche && monde.idees.get(ui.fiche); if (!ui.fiche) return; if (!i) { ui.fiche = null; if (f.open) f.close(); return; }
  const p = projetDe(i.projet), puce = $("#fiche-projet"), jetee = i.etat === "corbeille", devenue = i.etat === "tache", active = i.etat === "active";
  const zone = $("#fiche-texte"); if (i.texte !== texteMontre && zone.value.trim() === texteMontre) zone.value = texteMontre = i.texte; zone.readOnly = !active; hauteurTexte();   // changée ailleurs, ou annulée, pendant que la fiche est ouverte
  f.dataset.etat = i.etat; puce.textContent = nomProjet(i.projet); puce.classList.toggle("sans", !p); puce.disabled = !active;
  $("#fiche-etat").textContent = `${notee(i)} · ${jetee ? "dans la corbeille" : devenue ? "devenue une tâche" : retour(i)}`;
  $("#fiche-revoir").hidden = !(active && i.attend > Date.now()); $("#fiche-tache").hidden = !active; $("#fiche-voir-tache").hidden = !(devenue && tacheDe(i)); $("#fiche-jeter").hidden = !active; $("#fiche-remettre").hidden = active; $("#fiche-effacer").hidden = !jetee;
}
let delaiEffacer = 0;
function desarmer() { clearTimeout(delaiEffacer); ui.armeEffacer = false; $("#fiche-effacer").textContent = "Effacer pour de bon"; }
function rangerTexte() {   // en quittant la fiche : le texte changé est gardé, un texte vidé est ignoré
  const id = ui.fiche, vide = !$("#fiche-texte").value.trim() && !imagesIdee(id).length, i = monde.idees.get(id); garderTexte(); finRetraits(id); ui.fiche = null; liens.dessine?.();
  if (vide && i?.etat === "active") dire("Texte vide : l’idée garde son ancien texte.");
}
function garderTexte() {
  clearTimeout(minuterieTexte); const id = ui.fiche, i = id && monde.idees.get(id), texte = $("#fiche-texte").value.trim(); if (!i || i.etat !== "active" || (!texte && !imagesIdee(id).length) || texte === i.texte || texte === texteMontre) return null;
  texteMontre = texte; const g = agir("texte", id, { texte, ...(texte ? {} : { vide: true }) }); retenir(g); return g;
}
function depuisFiche(type, plusDe, message) {
  const id = ui.fiche; if (!id) return;
  rangerTexte(); const g = agir(type, id, plusDe); if (type !== "effacer") retenir(g);
  ui.fiche = null; $("#fiche").close();
  const apres = monde.idees.get(id); if (message || (apres && apres.attend > Date.now())) dire(message || phrase(`Elle revient ${quand(apres.attend)}`), { actions: type === "effacer" ? [] : [ANNULER] });
}

// --- Réglages : une feuille courte. Les projets se gèrent dans Parcourir › Projets. ---
function ouvrirReglages() { ouvrirFeuille($("#reglages")); dessinerReglages(); regarderRappels(); demanderVersion(); for (const f of ["texte", "json"]) if (tot(f)) preparerExport(f).then((x) => (ui.exports[f] = x), () => {}); }
function dessinerReglages() {
  const r = $("#reglages"); if (!r.open) return;
  const n = nombreEnAttente(); majFuseau(); majAgendas(); majIa();
  const d = defautRappels(); $("#rappels-defaut-v").textContent = d.length ? libelleRappel(d[0], { heure: "09:00" }) + (d.length > 1 ? ` +${d.length - 1}` : "") : "Aucun";
  $("#synchro").textContent = [!monde.session ? "Connexion expirée" : monde.horsLigne ? "Hors connexion" : monde.synchro ? `À jour à ${HEURE.format(enLocal(monde.synchro))}` : "", n ? `${n} en attente d’envoi` : ""].filter(Boolean).join(" · ");
}
// --- Fiche d'un projet : nom, mots-clés, projet parent (un seul niveau), favori, actif ou en sommeil, supprimer ---
let projetOuvert = null;
function ouvrirProjet(id, repris) {   // repris : ce qui était réglé quand la feuille s'est refermée sans l'enregistrer
  const p = id ? projetDe(id) : null; if (id && !p) return;
  projetOuvert = { id: p?.id || null, parent: (p?.parent && projetDe(p.parent)?.id) || null, actif: p ? p.actif : true, favori: !!p?.favori };
  $("#projet-titre").textContent = p ? "Projet" : "Nouveau projet"; $("#projet-nom").value = p?.nom || ""; $("#projet-mots").value = p ? p.mots.join(", ") : ""; $("#projet-avis").hidden = true; $("#projet-ok").disabled = false;
  const avant = projetRegle(); if (repris) { projetOuvert = { ...projetOuvert, parent: repris.parent, actif: repris.actif, favori: repris.favori }; $("#projet-nom").value = repris.nom; $("#projet-mots").value = repris.mots; }
  projetOuvert.avant = avant; majProjet(); ouvrirFeuille($("#projet")); if (!p) $("#projet-nom").focus();
}
const projetEcrit = () => ({ ...projetOuvert, nom: $("#projet-nom").value.replace(/\s+/g, " ").trim(), mots: $("#projet-mots").value });
const projetRegle = () => { const { parent, actif, favori, nom, mots } = projetEcrit(); return JSON.stringify([parent, actif, favori, nom, mots.trim()]); };
const reprendreProjet = (v, texte) => dire(texte, { actions: [{ nom: "Reprendre", faire: () => ouvrirProjet(v.id, v) }] });
// Baissée du doigt, la feuille enregistre, comme son bouton. Refermée autrement, ou si le réseau manque, elle propose de reprendre.
async function baisserProjet() {
  if (projetOuvert?.envoi) return $("#projet").close();   // déjà en route
  const v = projetOuvert && projetRegle() !== projetOuvert.avant ? projetEcrit() : null; if (v?.nom) projetOuvert = null; $("#projet").close(); if (!v?.nom) return;
  try { await envoyerProjet(v); if (!v.id) dire("Projet ajouté."); } catch { reprendreProjet(v, "Pas enregistré : pas de réseau."); }
}
function projetFerme() { const v = projetOuvert && !projetOuvert.envoi && projetRegle() !== projetOuvert.avant ? projetEcrit() : null; projetOuvert = null; if (v) reprendreProjet(v, "Projet pas enregistré."); }
const envoyerProjet = ({ id, nom, mots, actif, favori, parent }) => { const l = mots.split(",").map((m) => m.trim()).filter(Boolean); return reglerProjet({ ...(id ? { id } : {}), nom, mots: id || l.length ? l : [nom.toLowerCase()], actif, favori, parent }); };
function majProjet() {
  const o = projetOuvert; if (!o) return;
  const mere = !!o.id && monde.projets.some((x) => x.parent === o.id), v = $("#projet-parent-v");
  $("#projet-parent").disabled = mere; v.textContent = mere ? "A des sous-projets" : projetDe(o.parent)?.nom || "Aucun"; v.classList.toggle("mis", !mere && !!o.parent);
  $("#projet-actif").setAttribute("aria-checked", String(o.actif)); $("#projet-actif-ligne").hidden = !o.id; $("#projet-favori").setAttribute("aria-checked", String(o.favori)); $("#projet-oter").hidden = !o.id;
}
function choisirParent() {
  const o = projetOuvert; if (!o) return;
  ouvrirMenu("Sous-projet de", [{ nom: "Aucun", choisi: !o.parent, faire: () => { o.parent = null; majProjet(); } },
    ...monde.projets.filter((x) => !x.parent && x.id !== o.id).map((x) => ({ nom: x.nom, choisi: x.id === o.parent, faire: () => { o.parent = x.id; majProjet(); } }))]);
}
async function garderProjet() {
  const o = projetOuvert, z = $("#projet-nom"), nom = z.value.replace(/\s+/g, " ").trim(); if (!o || o.envoi) return; if (!nom) return z.focus();
  const avis = $("#projet-avis"), bouton = $("#projet-ok"), v = projetEcrit();
  o.envoi = true; bouton.disabled = true; avis.hidden = true;   // refermée pendant l'envoi, la feuille ne le relance pas
  try { await envoyerProjet(v); if (projetOuvert === o) { projetOuvert = null; $("#projet").close(); } if (!o.id) dire("Projet ajouté."); }
  catch { o.envoi = false; if (projetOuvert === o) { avis.textContent = "Non enregistré : pas de réseau."; avis.hidden = false; } else reprendreProjet(v, "Pas enregistré : pas de réseau."); }
  finally { if (!projetOuvert || projetOuvert === o) bouton.disabled = false; }
}
// Préparée d'avance quand elle est légère ; avec beaucoup d'images, seulement quand on la demande.
const tot = (format) => format === "texte" || monde.images.size < 9;
// La sauvegarde complète porte aussi les images, lues dans l'appareil ou au serveur ; il en manque une, elle ne se fait pas.
async function avecImages(blob) {
  const { images = [], ...d } = JSON.parse(await blob.text()), morceaux = [JSON.stringify(d, null, 1).replace(/\n\}$/, ""), ',\n "images": ['];   // une image à la fois : jamais toutes en mémoire
  for (const [k, x] of images.entries()) { const jpeg = await enTexte(x.id); if (!jpeg && x.poids !== null) throw new Error("image"); morceaux.push(new Blob([(k ? "," : "") + "\n  " + JSON.stringify(jpeg ? { ...x, jpeg } : x)])); }
  return new Blob([...morceaux, "\n ]\n}"]);
}
async function preparerExport(format) {
  const r = await fetch("/api/export" + (format === "json" ? "?format=json" : "")); if (!r.ok) throw new Error("export");
  const nom = (r.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/)?.[1] || `export.${format === "json" ? "json" : "txt"}`, brut = await r.blob(), blob = format === "json" && monde.images.size ? await avecImages(brut) : brut;
  return new File([blob], nom, { type: "text/plain" });   // même la sauvegarde JSON : la feuille de partage de l'iPhone n'accepte pas tous les types
}
async function exporter(format) {
  const b = $("#export-" + format), l = $(".l1", b), mot = (b.dataset.mot ??= l.textContent); let f = ui.exports[format]; ui.exports[format] = null;
  try {
    if (!f) { l.textContent = "Préparation…"; b.disabled = true; f = await preparerExport(format); }
    if (navigator.canShare?.({ files: [f] })) {   // iPhone : la feuille de partage, puis « Enregistrer dans Fichiers »
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === "AbortError") return; if (e.name === "NotAllowedError") { ui.exports[format] = f; b.disabled = false; l.textContent = "Prêt : touche encore"; return; } }   // trop long à préparer : l'iPhone redemande un toucher
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    dire("Fichier prêt.");
  } catch { dire("Export impossible sans réseau."); }
  finally { b.disabled = false; if (!ui.exports[format]) { l.textContent = mot; if (tot(format)) preparerExport(format).then((x) => (ui.exports[format] = x), () => {}); } }
}

// --- La couleur : celle de ce qui presse (retard, priorité 1, points du jour). Elle se choisit dans les réglages, s'applique tout de suite,
// part avec les réglages du compte (geste r.poser) et reste dans le téléphone pour l'ouverture suivante, même sans réseau. ---
let couleurPosee = "", essai = null, minuterieCouleur = 0;
const couleurChoisie = () => monde.reglages.get(ID_REGLAGES)?.couleur || (monde.pret ? DEFAUT : couleurGardee());
function couleurGardee() { try { return localStorage.getItem("couleur") || DEFAUT; } catch { return DEFAUT; } }
function poserCouleur(v) {
  if (v === couleurPosee) return; couleurPosee = v;
  const t = teintes(v), s = document.documentElement.style; s.setProperty("--accent-sombre", t.sombre); s.setProperty("--accent-clair", t.clair);
}
function majCouleur() {
  const v = essai || couleurChoisie(); poserCouleur(v);
  if (!essai && monde.pret) try { localStorage.setItem("couleur", v); } catch {}
  const libre = hexValide(v);
  for (const b of $$("#couleurs button")) b.setAttribute("aria-pressed", String(b.dataset.couleur === v));
  const l = $("#couleurs .libre"); if (!l) return;
  l.classList.toggle("choisie", libre);
  if (libre) { const t = teintes(v); l.style.setProperty("--teinte-sombre", t.sombre); l.style.setProperty("--teinte-clair", t.clair); if (!essai) $("input", l).value = hexDe(v); }
}
function choisirCouleur(v) { clearTimeout(minuterieCouleur); essai = null; if (v !== couleurChoisie()) agir("r.poser", ID_REGLAGES, { couleur: v }); majCouleur(); }
function brancherCouleur() {
  const zone = $("#couleurs");
  zone.innerHTML = COULEURS.map((c) => `<button type="button" class="pastille" data-couleur="${c.id}" aria-pressed="false" aria-label="${h(c.nom)}"><i></i></button>`).join("")
    + `<label class="pastille libre"><i></i>${icone("plus")}<input type="color" value="${hexDe(DEFAUT)}" aria-label="Autre couleur"></label>`;
  for (const b of $$("button", zone)) { const t = teintes(b.dataset.couleur); b.style.setProperty("--teinte-sombre", t.sombre); b.style.setProperty("--teinte-clair", t.clair); }
  zone.addEventListener("click", (e) => { const b = e.target.closest("button[data-couleur]"); if (b) choisirCouleur(b.dataset.couleur); });
  // Couleur libre : elle se voit pendant qu'on la cherche, et n'est enregistrée qu'une fois le doigt posé (ou la palette refermée).
  const libre = $("input", zone);
  libre.addEventListener("input", () => { if (!hexValide(libre.value)) return; essai = libre.value.toLowerCase(); majCouleur(); clearTimeout(minuterieCouleur); minuterieCouleur = setTimeout(() => choisirCouleur(essai), 900); });
  libre.addEventListener("change", () => { if (hexValide(libre.value)) choisirCouleur(libre.value.toLowerCase()); });
}
poserCouleur(couleurGardee());

// --- L'apparence et l'icône : gardées avec le compte (elles suivent d'un appareil à l'autre et reviennent quand on remet l'app). Le mode
// s'applique tout de suite ; l'icône change l'onglet tout de suite, et l'écran d'accueil quand on y remet l'app. Ce qui se pose avant le
// premier dessin est dans apparence.js. Tant que le compte n'a pas été lu une fois, ce téléphone garde ce qu'il a. ---
function majApparence() {
  const A = window.apparence, r = monde.reglages.get(ID_REGLAGES); if (monde.synchro || r) A.poser(r?.mode, r?.icone);
  for (const b of $$("#modes button")) b.setAttribute("aria-pressed", String(b.dataset.mode === A.mode));
  for (const b of $$("#icones button")) b.setAttribute("aria-pressed", String(b.dataset.icone === A.icone));
}
function brancherApparence() {
  const choisir = (cle, v) => { if (v !== window.apparence[cle]) agir("r.poser", ID_REGLAGES, { [cle]: v }); };
  $("#modes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choisir("mode", b.dataset.mode); });
  $("#icones").innerHTML = ICONES.map((i) => `<button type="button" data-icone="${i.id}" aria-pressed="false" aria-label="${h(i.nom)}"><img src="${i.i180}" alt="" width="60" height="60"></button>`).join("");
  $("#icones").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choisir("icone", b.dataset.icone); });
  const suite = $("#icone-suite"), comment = $("#icone-comment"), lien = $("#icone-lien"), mot = lien.textContent; let retour = 0;
  comment.addEventListener("click", () => { suite.hidden = !suite.hidden; comment.setAttribute("aria-expanded", String(!suite.hidden)); tenir($("#reglages")); if (!suite.hidden) suite.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
  lien.addEventListener("click", async () => {   // la réponse s'écrit dans le bouton : une bulle ne se verrait pas sous la feuille
    const adresse = location.origin + "/installer"; let copie = true;
    try { await navigator.clipboard.writeText(adresse); } catch { copie = false; }
    lien.textContent = copie ? "Lien copié" : adresse.replace("https://", ""); clearTimeout(retour); if (copie) retour = setTimeout(() => (lien.textContent = mot), 2500);
  });
}

// --- Tout redessiner quand quelque chose change ---
function dessiner() {
  if (suspendu()) return;
  $("#alerte").hidden = monde.session; alerteRappels(); alerteFuseau(); majDefaire();
  majCouleur(); majApparence(); dessinerAjout(); dessinerDiscover(); dessinerToutes(); majFiche(); dessinerReglages(); majProjet(); dessinerTaches(); dessinerImages(); liens.dessine?.(); signaler();
}

function brancher() {
  brancherFeuilles(); brancherChoix(); brancherCouleur(); brancherApparence(); brancherPlanifier(); brancherTaches(); brancherVoir();
  // Barre du bas. Le bouton + ajoute là où l'on est : une tâche (avec la date ou le projet de l'écran), une idée depuis Idées.
  // Un appui long y note une idée depuis n'importe où.
  $("#barre").addEventListener("click", (e) => { const o = e.target.closest(".onglet"); if (o) aller(o.dataset.vers); });
  const centre = $("#centre"); let long = 0, avale = false;
  const lacher = () => clearTimeout(long);
  centre.addEventListener("pointerdown", () => { avale = false; lacher(); long = setTimeout(() => { avale = true; ouvrirAjout("idee"); }, 480); });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) centre.addEventListener(n, lacher);
  centre.addEventListener("contextmenu", (e) => e.preventDefault());
  centre.addEventListener("click", () => { if (avale) { avale = false; return; } if (ui.ecran === "idees") ouvrirAjout("idee"); else ouvrirAjout("tache", contexteCourant()); });
  // Ajout rapide
  $("#mode").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.mode !== ui.mode) { if (b.dataset.mode === "idee") { ui.contexte = {}; ui.force = {}; } choisirMode(b.dataset.mode); if (!ui.enr) champ().focus(); } });
  champ().addEventListener("input", () => { ui.avis = ""; majSaisie(); if (!$("#attente").hidden) dessinerAjout(); });
  champ().addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey || ui.mode === "tache") && !e.isComposing) { e.preventDefault(); garder(); } });
  proposees = completer(champ(), { zone: $("#champ-propose"), dansTexte: true, mot: () => motEtiquette()?.mot ?? null, choisir: (nom) => { const m = motEtiquette(); if (m) remplacerMot(champ(), m, nom, " "); majSaisie(); } });
  $("#champ-note").addEventListener("input", garderBrouillon);
  $("#champ-note").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); garder(); } });
  $("#garder").addEventListener("click", garder);
  $("#delais-noter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choisirDelai(Number(b.dataset.n)); });
  $("#compris").addEventListener("click", (e) => { const b = e.target.closest("[data-cle]"); if (!b) return; if (b.dataset.cle === "rappel") return aideRappel(); if (b.dataset.cle === "force:date") delete ui.force.date; else if (b.dataset.cle.startsWith("force:rappel:")) { const l = ui.force.rappels.v.filter((r) => "force:rappel:" + r !== b.dataset.cle); if (l.length) ui.force.rappels = { ...ui.force.rappels, v: l }; else delete ui.force.rappels; } else ui.sauf.add(b.dataset.cle); majSaisie(); champ().focus(); });
  $("#aides").addEventListener("click", (e) => { const r = e.target.closest("button")?.dataset.role; if (r === "date") aideDate(); else if (r === "rappel") aideRappel(); else if (r === "priorite") aidePriorite(); else if (r === "projet") aideProjet(); else if (r === "etiquette") aideEtiquette(); });
  $("#dicter").addEventListener("click", parler);
  $("#arreter").addEventListener("click", () => { if (ui.enr && ui.enr !== "demande") ui.enr.arreter(); });
  $("#abandon").addEventListener("click", async () => { if (ui.enr && ui.enr !== "demande") { await ui.enr.abandonner(); finEcoute(); prevenir("Enregistrement annulé."); champ().focus(); } });
  ajout().addEventListener("close", () => {
    ui.avis = ""; finRetraits("ajout"); if (ui.enr && ui.enr !== "demande") return void ui.enr.arreter();   // fermer en parlant : l'enregistrement est gardé
    if (commence()) { garderBrouillon(); dire("Brouillon gardé.", { actions: [{ nom: "Reprendre", faire: () => ouvrirAjout(ui.mode) }] }); }
  });
  const surLigne = (e) => { if (surVocale(e)) return; const l = e.target.closest(".ligne[data-id]"); if (l) ouvrirFiche(l.dataset.id); const x = e.target.closest("[data-tache]"); if (x) ouvrirTache(x.dataset.tache); };
  $("#recents").addEventListener("click", surLigne); $("#defile").addEventListener("click", surLigne);
  // Idées
  for (const b of $$("#vues-idees button")) b.addEventListener("click", () => voir(b.dataset.vue));
  for (const b of $$(".defaire")) b.addEventListener("click", () => { if (defaire()) dire("Geste annulé"); });
  brancherDiscover();
  $("#vu-noter").addEventListener("click", () => ouvrirAjout("idee"));
  $("#chercher").addEventListener("input", (e) => { ui.cherche = e.target.value; dessinerToutes(); });
  $("#filtres").addEventListener("click", (e) => { const b = e.target.closest("[data-filtre]"); if (b) { ui.filtre = b.dataset.filtre; dessinerToutes(); } });
  $("#vers-corbeille").addEventListener("click", () => { ui.corbeille = !ui.corbeille; $("#defile").scrollTop = 0; dessinerToutes(); });
  // Fiche
  const fiche = $("#fiche");
  fiche.addEventListener("close", () => { if (!ideeEnVolet()) rangerTexte(); });
  // À droite d'un grand écran : le texte part dès qu'on s'arrête d'écrire, et en quittant le champ.
  $("#fiche-texte").addEventListener("input", () => { hauteurTexte(); clearTimeout(minuterieTexte); if (ideeEnVolet()) minuterieTexte = setTimeout(garderTexte, 900); });
  $("#fiche-texte").addEventListener("blur", () => { if (!ideeEnVolet()) return; garderTexte(); const i = monde.idees.get(ui.fiche); if (i && !$("#fiche-texte").value.trim() && !imagesIdee(i.id).length) $("#fiche-texte").value = i.texte; });
  $("#fiche-ok").addEventListener("click", () => fermerFeuille(fiche));
  $("#fiche-projet").addEventListener("click", () => choisirProjet(ui.fiche));
  $("#delais-fiche").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) depuisFiche("delai", { n: Number(b.dataset.n) }); });
  $("#fiche-revoir").addEventListener("click", () => depuisFiche("revoir", {}, "Elle est de retour."));
  $("#fiche-tache").addEventListener("click", () => { const id = ui.fiche; if (!id) return; rangerTexte(); fiche.close(); enTache(id); });
  $("#fiche-voir-tache").addEventListener("click", () => { const i = ui.fiche && monde.idees.get(ui.fiche), x = i && tacheDe(i); if (x) { fiche.close(); ouvrirTache(x.id); } });
  $("#fiche-jeter").addEventListener("click", () => depuisFiche("corbeille", {}, "Dans la corbeille"));
  $("#fiche-remettre").addEventListener("click", () => depuisFiche("restaurer", {}, "Remise dans les idées"));
  $("#fiche-effacer").addEventListener("click", (e) => { if (ui.armeEffacer) return depuisFiche("effacer", {}, "Effacée pour de bon"); ui.armeEffacer = true; e.currentTarget.textContent = "Touche encore pour effacer"; clearTimeout(delaiEffacer); delaiEffacer = setTimeout(desarmer, 3500); });
  // Réglages et fiche d'un projet
  const reglages = $("#reglages");
  for (const b of $$(".ouvrir-reglages")) b.addEventListener("click", ouvrirReglages);
  brancherRappels(); brancherRappeler(); brancherFuseau(); brancherAgendas(); $("#rappels-defaut").addEventListener("click", ouvrirRappelParDefaut);
  $("#export-texte").addEventListener("click", () => exporter("texte")); $("#export-json").addEventListener("click", () => exporter("json")); brancherImporter();
  $("#projet-parent").addEventListener("click", choisirParent);
  $("#projet-actif").addEventListener("click", () => { if (projetOuvert) { projetOuvert.actif = !projetOuvert.actif; majProjet(); } });
  $("#projet-favori").addEventListener("click", () => { if (projetOuvert) { projetOuvert.favori = !projetOuvert.favori; majProjet(); } });
  $("#projet-oter").addEventListener("click", () => { const id = projetOuvert?.id; if (!id) return; projetOuvert = null; $("#projet").close(); liens.supprimerProjet?.(id); });
  $("#projet-ok").addEventListener("click", garderProjet);
  for (const z of [$("#projet-nom"), $("#projet-mots")]) z.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); garderProjet(); } });
  $("#projet").addEventListener("close", projetFerme); surBaisser($("#projet"), baisserProjet);
  brancherSortie(); brancherVersion(); brancherIa(); brancherVeille(); surGeste(() => Date.now() < ui.gel || enGeste());
  document.addEventListener("keydown", (e) => { if (toucheDiscover(e)) e.preventDefault(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { recaler(); dessiner(); } });
  // Le contour de sélection ne sert qu'au clavier : il apparaît à la première touche de navigation, et s'efface au premier toucher ou clic.
  const racine = document.documentElement;
  document.addEventListener("keydown", (e) => { if (e.key === "Tab" || e.key.startsWith("Arrow")) racine.dataset.clavier = ""; }, true);
  document.addEventListener("pointerdown", () => { delete racine.dataset.clavier; }, true);
  // iPhone, app posée sur l'écran d'accueil : après le clavier, une rotation ou un retour dans l'app, la page peut rester décalée vers le
  // haut et laisser un vide sous la barre du bas. On la remet à sa place.
  document.addEventListener("focusout", () => setTimeout(recaler, 60));
  addEventListener("orientationchange", () => setTimeout(recaler, 300)); addEventListener("pageshow", recaler);
  window.visualViewport?.addEventListener("resize", () => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) recaler(); });
}
function recaler() { if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } }
function choisirProjet(id) {
  const i = monde.idees.get(id); if (!i || i.etat !== "active") return;
  ouvrirChoix({ actuel: projetDe(i.projet)?.id || "", garde: i.projet }, (projet) => retenir(agir("projet", id, { projet })));
}

// Une nouvelle version : le service worker la télécharge en entier puis prend la main ; l'app se recharge au prochain retour,
// jamais sous les doigts. Le texte en cours d'écriture est gardé (brouillon).
function versions() {
  if (!("serviceWorker" in navigator)) return;
  let neuve = false; const avait = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (avait) neuve = true; });
  navigator.serviceWorker.register("/sw.js").then((reg) => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") return void reg.update().catch(() => {});
      const g = ordi() ? [garderTextes(), garderTexte()].filter(Boolean) : [];   // ce qui est écrit dans le volet de droite d'abord
      if (neuve && !ui.enr && !modale()) Promise.all(g.map(ecrit)).then(() => location.reload());   // rechargée pendant que l'app est à l'arrière-plan
    });
  }).catch(() => {});
}

Object.assign(liens, { ouvrirFiche, garderTexte, images: dessinerImages, hauteurTexte, majSaisie, tacheCommencee: () => ui.mode === "tache" && (ecritDeja() || Object.keys(ui.force).length > 0), enIdee: () => { ui.contexte = {}; ui.force = {}; choisirMode("idee"); }, jeterIdee: (id) => { retenir(agir("corbeille", id)); dire("Dans la corbeille", { actions: [ANNULER] }); }, ouvrirAjout, ouvrirReglages, ouvrirProjet, aller, dessiner, surVocale, vocales: () => monde.audios.map(ligneVocale).join("") });
brancher(); brancherOrdi();
try { champ().value = localStorage.getItem("brouillon") || ""; $("#champ-note").value = suiteDuBrouillon().note || ""; } catch {}
voir("discover"); aller("auj");
// L'adresse « …/#tache » ou « …/#idee » (un raccourci de l'iPhone) ouvre l'app sur l'ajout rapide, même si elle était déjà ouverte.
const selonAdresse = () => { if (location.hash === "#tache") ouvrirAjout("tache", contexteCourant()); else if (location.hash === "#idee") ouvrirAjout("idee"); else rappelTouche(); };
selonAdresse(); window.addEventListener("hashchange", selonAdresse);
surChangement(dessiner);
surDictee((t) => dire(ditAjoutee(t), { actions: [{ nom: "Ouvrir", faire: () => ouvrirTache(t.id) }] }));
ouvrirImages().then(() => { dessiner(); montrerSaisie(); });
ouvrir().then(veillerRappels);
versions();
