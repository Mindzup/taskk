// Les tâches, cœur de l'app : Aujourd'hui (retards en tête), À venir (le calendrier de calendrier.js, et la liste jour par jour sous le
// mois d'un iPhone), Parcourir (recherche, boîte de réception, filtres et étiquettes, terminées, favoris) et sa page Projets, où ils se
// gèrent ; un projet et ses sections ; les gestes d'une ligne
// (glisser à droite = terminer, à gauche = planifier, appui long = ranger ou menu) ; la sélection de plusieurs tâches ; la fiche d'une
// tâche ; l'éditeur de filtres écrits. Les règles sont dans taches.js, la feuille des dates dans planifier.js.
import { heureLocale, jourLocal, normaliser, plus } from "./regles.js";
import { deplierRdvs, lignesRdv, rdvAuj } from "./agendas.js";
import { TRIS, aFaire, chercher, compteFiltre, enfants, entre, etiquetteConnue, etiquettes, faite, faitesDuJour, appliquerTache, libelleCreneau, libelleDuree, libelleHeure, libelleJour, libelleLong, libelleRepete, requete, sectionsDe, texteDeRegle, titreEtNote, vueAVenir, vueAgenda, vueAujourdhui, vueBoite, vueHistorique, vueRequete, vueSections, vueTerminees } from "./taches.js";
import { agir, monde, numero, rafraichir, reglerProjet } from "./base.js";
import { $, $$, ajuster, ANNULER, arbre, calme, demanderNom, dire, fermerFeuille, h, icone, liens, modale, montrer, nomDemande, nomIdee, ordi, ouvrirChoix, ouvrirFeuille, ouvrirMenu, projetDe, retenir, surBaisser, suspendu, ui } from "./ui.js";
import { completer, motAvantCurseur, remplacerMot } from "./etiquettes.js";
import { libelleDate, planifier } from "./planifier.js";
import { accorder } from "./repetitions.js";
import { ouvrirRepete } from "./repeter.js";
import { panneauHeure } from "./heure.js";
import { cloche, ligneRappel, ouvrirRappel } from "./rappeler.js";
import { ancre, brancherCalendrier, calOccupe, calendrierAuj, dessinerCalendrier, etatCalendrier, titrePeriode } from "./calendrier.js";

// Une tâche en préparation (une idée qu'on transforme) : elle n'existe encore que dans la fiche. Les mêmes lignes la règlent, rien ne part
// avant « Ajouter ». { t : la tâche, idee, texte : celui de l'idée, suite : ce qu'on fait une fois validée, change, valide }
let neuve = null;
const laTache = (id) => (neuve && neuve.t.id === id ? neuve.t : monde.taches.get(id));
function modifier(id, champs) {
  if (neuve?.t.id === id) { neuve.t = appliquerTache(neuve.t, { type: "t.modifier", sur: id, champs, t: Date.now() }, monde.projets) || neuve.t; neuve.change = true; garderPreparee(); majTache(); return null; }
  const g = agir("t.modifier", id, { champs }); retenir(g); return g;
}
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const sommet = () => ui.pile[ui.pile.length - 1] || null;
const cleVue = (p = sommet()) => (p ? `${p.genre}:${p.id || p.nom || ""}` : ui.tvue);
const options = () => ui.options[cleVue()] || {};
function regler(o) { ui.options[cleVue()] = { ...options(), ...o }; try { localStorage.setItem("vues", JSON.stringify(ui.options)); } catch {} dessinerTaches(); }
const contexteRequete = () => ({ projets: monde.projets, sections: monde.sections });

// --- Libellés d'une tâche ---
// « Demain 9:00 · P1 · Papioca » : ce qu'on dit d'une tâche en une ligne (bulle, liste de l'ajout rapide).
export function resume(t, auj = jourLocal()) {
  return [libelleDate({ jour: t.jour, heure: t.heure, duree: t.duree, repete: t.repete }, auj), t.priorite < 4 ? "P" + t.priorite : "", projetDe(t.projet)?.nom || "", ...t.etiquettes.map((e) => "@" + e)].filter(Boolean).join(" · ");
}
// La bulle après un ajout.
export const ditAjoutee = (t, auj = jourLocal()) => (t.heure ? `Ajoutée · ${[t.jour ? libelleJour(t.jour, auj, true) : "", libelleHeure(t.heure)].filter(Boolean).join(" ")}` : ["Ajoutée", resume(t, auj)].filter(Boolean).join(" · "));
export const ligneTacheRecente = (t) => `<li><button type="button" class="ligne" data-tache="${t.id}"><span class="l1">${h(t.titre)}</span><span class="l2 coupe">${h(["Tâche", resume(t)].filter(Boolean).join(" · "))}</span></button></li>`;
// La petite ligne grise d'une tâche, des mots séparés par « · » : un retard d'abord (« En retard · Hier », à la couleur), la priorité
// (« P1 » à la couleur), le jour, le projet, le rythme, les sous-tâches, les étiquettes. L'heure, elle, se lit à droite de la ligne.
const enRetard = (t, auj, o = {}) => !!t.jour && t.jour < auj && t.etat === "active" && !o.histo;
function meta(t, { auj, sansJour, sansProjet, histo, sousRetard, finie }) {
  const m = monde.taches, s = [], sous = enfants(m, t.id), tard = enRetard(t, auj, { histo }), pri = t.priorite < 4 ? `<span class="pri p${t.priorite}">P${t.priorite}</span>` : "";
  if (histo && t.etat === "active") s.push(`<span>Prochaine : ${h(libelleJour(t.jour, auj, true).toLowerCase())}</span>`);
  else if (t.etat === "faite" && faite(t, m)) finie || s.push(`<span>Terminée ${libelleJour(jourLocal(t.faite), auj).toLowerCase()}</span>`);
  else {
    if (tard) s.push((sousRetard ? "" : '<span class="tard">En retard</span>') + `<span class="tard">${libelleJour(t.jour, auj, true)}</span>`);
    if (pri) s.push(pri);
    if (t.jour && !sansJour && !tard) s.push(`<span>${libelleJour(t.jour, auj, true)}</span>`);
  }
  if (t.heure && t.duree && t.etat === "active" && !histo) s.push(`<span>${libelleDuree(t.duree)}</span>`);
  if (t.projet && !sansProjet && projetDe(t.projet)) s.push(`<span>${h(projetDe(t.projet).nom)}</span>`);
  if (t.repete && !histo) s.push(`<span>${icone("repete", "trait mini")}${h(libelleRepete(t.repete).toLowerCase())}</span>`);
  if (sous.length) s.push(`<span>${sous.filter((e) => faite(e, m)).length}/${sous.length} sous-tâche${sous.length > 1 ? "s" : ""}</span>`);
  if (t.etiquettes.length) s.push(`<span>${h(t.etiquettes.map((e) => "@" + e).join(" "))}</span>`);
  return s.join("");
}
// Une ligne. En sélection, le rond dit si la tâche est choisie ; dans l'historique, une tâche répétée est montrée cochée, sans pouvoir la recocher.
const aDroite = (t) => { const c = cloche(t); return t.heure || c ? `<span class="heure">${c}${libelleHeure(t.heure)}</span>` : ""; };   // l'heure à droite ; la cloche à sa gauche, sans décaler les heures entre elles
function ligne(t, o = {}) {
  const f = faite(t, monde.taches), sel = ui.selection, choisie = !!sel?.has(t.id), passee = o.histo && t.etat === "active", coche = sel ? choisie : f || passee, auj = jourLocal();
  const heure = o.finie ? `<span class="heure" aria-label="faite à ${libelleHeure(heureLocale(t.faite))}">${libelleHeure(heureLocale(t.faite))}</span>` : f || passee ? "" : aDroite(t);
  return `<li data-id="${t.id}"${choisie ? ' class="choisie"' : ""}${o.finie ? " data-finie" : passee ? " data-passee" : ""}><span class="fond-glisse" aria-hidden="true"><b>Terminer</b><b>Planifier</b></span><div class="tache${t.parent && o.retrait ? " fille" : ""}${f || passee ? " faite" : ""}${enRetard(t, auj, o) ? " retard" : ""}"><button type="button" class="coche p${t.priorite}" role="checkbox" aria-checked="${coche}" aria-label="${sel ? "Sélectionner" : passee && !o.finie ? "Ouvrir" : f || o.finie ? "Remettre à faire" : "Terminer"} : ${h(t.titre)}">${icone("coche")}</button><button type="button" class="corps" data-role="ouvrir"><span class="titre">${h(t.titre)}</span><span class="meta">${meta(t, { auj, ...o })}</span>${heure}</button></div></li>`;
}
const lignes = (l, o) => l.map((t) => ligne(t, o)).join("");
const liste = (html, range = "", groupe = "") => `<ul class="taches"${range ? ` data-range="${range}"` : ""} data-groupe="${h(groupe)}">${html}</ul>`;
const entete = (nom, { groupe = "", classe = "", html = "", compte } = {}) => `<li class="entete ${classe}" data-groupe="${h(groupe)}"><h2>${h(nom)}${compte === undefined ? "" : `<span class="compte">${compte}</span>`}</h2>${html}</li>`;
const enteteSection = (s, n) => `<li class="entete de-section${s.replie ? " replie" : ""}" data-groupe="section:${s.id}" data-section="${s.id}"><button type="button" class="replier" data-role="replier" aria-expanded="${!s.replie}">${icone("bas")}<h2>${h(s.nom)}</h2><span class="compte">${n}</span></button><button type="button" class="rond" data-role="menu-section" aria-label="Options de la section ${h(s.nom)}">${icone("plus-loin")}</button></li>`;
const titreSection = (nom, bouton = "") => `<h2 class="section">${h(nom)}${bouton}</h2>`;
const vide = (titre, suite = "") => `<div class="vide"><h1>${h(titre)}</h1>${suite ? `<p>${h(suite)}</p>` : ""}</div>`;
// Une ligne qui ouvre une page. `suite` : un chevron la termine (les entrées de Parcourir), après son compte s'il y en a un.
const rang = (cle, corps, compte, classe = "", suite = false) => `<li><button type="button" class="ligne${classe}" data-pousse="${h(cle)}">${corps}${suite ? `<span class="compte avec">${compte || ""}${icone("suite", "trait fin")}</span>` : compte ? `<span class="compte">${compte}</span>` : ""}</button></li>`;

// --- Les vues : chacune rend [html, tâches montrées] ---
// Ce que l'ajout rapide reprend de l'écran d'où l'on vient : la date d'Aujourd'hui ou du jour choisi, le projet ouvert, l'étiquette ouverte.
export function contexteCourant() {
  const p = sommet(), auj = jourLocal();
  if (ui.ecran !== "taches") return {};
  if (p) return p.genre === "projet" ? { projet: p.id } : p.genre === "etiquette" ? { etiquettes: [p.nom] } : {};
  return ui.tvue === "auj" ? { jour: auj } : ui.tvue === "avenir" ? { jour: ancre() > auj ? ancre() : auj } : {};
}
function vueAuj() {
  const m = monde.taches, auj = jourLocal(), v = vueAujourdhui(m), tri = options().tri === "priorite", jour = tri ? [...v.jour].sort(TRIS.priorite) : v.jour, tout = [...v.retard, ...jour];
  const faites = ui.selection ? "" : blocFaites(faitesDuJour(m));
  const rdvs = rdvAuj();
  if (!tout.length && faites) return [faites + rdvs + journeeFinie(vueAVenir(m)[0]?.jour, auj), tout];
  if (!tout.length) { const suite = vueAVenir(m)[0]; return [rdvs + vide(rdvs ? "Aucune tâche aujourd’hui." : "Rien pour aujourd’hui.", suite ? `Prochaine tâche : ${libelleJour(suite.jour, auj).toLowerCase()}.` : aFaire(m).length ? "Rien n’est daté pour aujourd’hui." : ordi() ? (auDoigt() ? "« Ajouter » en crée une." : "La touche N ajoute une tâche.") : "Le bouton + ajoute une tâche."), tout]; }
  const html = (v.retard.length ? entete("En retard", { groupe: "retard", classe: "retard", html: '<button type="button" data-role="reporter-tout">Reporter</button>' }) + lignes(v.retard, { sousRetard: true }) + entete("Aujourd’hui", { groupe: "jour:" + auj, compte: jour.length }) : "") + lignes(jour, { sansJour: true });
  return [rdvs + liste(html, tri ? "" : "jour", "jour:" + auj) + faites, tout];
}
// Ce qui est déjà fait aujourd'hui, en une petite ligne grise, repliée. Un toucher la déplie sur place. Tout en bas tant qu'il reste une
// tâche ; juste sous la rangée de points quand la journée est finie.
const blocFaites = (l) => (l.length ? `<button type="button" class="faites-jour" data-role="faites" aria-expanded="${!!ui.faites}">${l.length} terminée${l.length > 1 ? "s" : ""}${icone("bas")}</button>${ui.faites ? liste(lignes(l, { finie: true, histo: true, sansJour: true })) : ""}` : "");
function deplierFaites() {
  ui.faites = !ui.faites; dessinerTaches(); const b = $(".faites-jour"), l = b?.nextElementSibling; if (!ui.faites || !l) return;
  // Dépliée sous la ligne, qui reste sous le doigt. Tout en bas de l'écran, la liste monte juste assez pour montrer trois tâches, et un
  // second toucher au même endroit ne tombe pas sur l'une d'elles.
  const manque = l.getBoundingClientRect().top + Math.min(l.offsetHeight, 190) - ($("#barre").getBoundingClientRect().top || innerHeight); if (manque <= 0) return;
  avale = Date.now() + 500; $("#t-defile").scrollBy({ top: manque, behavior: calme() ? "auto" : "smooth" });
}
// La journée finie : tout est fait, et au moins une tâche l'a été aujourd'hui. Le soleil se couche sur une ligne fine (style.css). Chaque dessin de l'écran refait ces éléments : `coucher` leur dit où en est l'animation, pour qu'elle ne joue qu'une fois.
const journeeFinie = (jour, auj) => `<div class="fini"><svg class="horizon" viewBox="0 0 220 220" aria-hidden="true"><clipPath id="au-dessus"><rect width="220" height="124"/></clipPath><g clip-path="url(#au-dessus)"><circle class="astre" cx="110" cy="124" r="46"/></g><line class="sol" x1="18" y1="124" x2="202" y2="124"/><line class="reflet" x1="72" y1="136" x2="148" y2="136" opacity=".55"/><line class="reflet" x1="83" y1="147" x2="137" y2="147" opacity=".38"/><line class="reflet" x1="94" y1="158" x2="126" y2="158" opacity=".24"/><line class="reflet" x1="103" y1="169" x2="117" y2="169" opacity=".14"/></svg><h2>À demain.</h2>${jour ? `<p>Prochaine tâche ${/^\d/.test(libelleJour(jour, auj)) ? "le " : ""}${libelleJour(jour, auj).toLowerCase()}</p>` : ""}</div>`;
const COUCHER = 2000; let couche = null;   // couche : { jour, debut }, la journée finie déjà montrée ; rien tant qu'il reste une tâche
function coucher(zone, jour) {
  const f = $(".fini", zone); if (!f) { couche = null; return; }
  if (couche?.jour !== jour) couche = { jour, debut: performance.now() };
  const passe = performance.now() - couche.debut; if (passe < COUCHER) { f.style.setProperty("--passe", `${-Math.round(passe)}ms`); f.classList.add("se-couche"); }
}
const auDoigt = () => matchMedia("(pointer: coarse)").matches;   // une tablette couchée : pas de clavier à citer
function vueAvenir() {
  const auj = jourLocal(), v = vueAgenda(monde.taches, Date.now(), 7, ui.cal.jour), plusJour = (j) => `<button type="button" class="rond" data-role="ajouter-jour" data-jour="${j}" aria-label="Ajouter une tâche ${h(libelleJour(j, auj).toLowerCase())}">${icone("plus")}</button>`;
  const rdvs = (jour) => { const l = ui.selection ? "" : lignesRdv(jour); return l && `<li class="rdvs" data-groupe="jour:${jour}">${l}</li>`; };
  const html = (v.retard.length ? entete("En retard", { groupe: "retard", classe: "retard", html: '<button type="button" data-role="reporter-tout">Reporter</button>' }) + lignes(v.retard, { sousRetard: true }) : "")
    + v.jours.map((j) => entete((j.jour === auj ? "Aujourd’hui · " : "") + libelleLong(j.jour, auj), { groupe: "jour:" + j.jour, classe: j.liste.length || rdvs(j.jour) ? "" : "creux", html: plusJour(j.jour) }) + rdvs(j.jour) + lignes(j.liste, { sansJour: true })).join("");
  return [liste(html, "jour", "jour:" + v.debut), [...v.retard, ...v.jours.flatMap((j) => j.liste)]];
}
function vueDeProjet(projet) {   // projet vide = la boîte de réception
  const m = monde.taches, o = options(), tri = TRIS[o.tri] ? o.tri : undefined;
  const groupes = projet ? vueSections(m, projet, monde.sections, tri) : [{ section: null, liste: vueBoite(m, tri) }], tout = groupes.flatMap((g) => g.liste);
  const faites = o.faites ? vueTerminees(m).filter((t) => (t.projet || null) === projet && !t.parent) : [];
  if (!tout.length && groupes.length < 2 && !faites.length) return [projet ? vide("Rien ici.", ordi() ? (auDoigt() ? "« Ajouter » en met une dans ce projet." : "La touche N ajoute une tâche à ce projet.") : "Le bouton + ajoute une tâche à ce projet.") : vide("Boîte vide.", "Les tâches sans projet arrivent ici."), tout];
  const corps = groupes.map((g) => (g.section ? enteteSection(g.section, g.liste.filter((t) => !t.parent).length) : "") + (g.section?.replie ? "" : lignes(g.liste, { sansProjet: true, retrait: true }))).join("");
  return [liste(corps, tri ? "" : "projet", "section:") + (faites.length ? liste(entete("Terminées", { compte: faites.length }) + lignes(faites, { sansProjet: true })) : ""), tout];
}
function vueDeFiltre(p) {
  const f = p.genre === "filtre" ? monde.filtres.get(p.id) : null, v = vueRequete(monde.taches, p.genre === "etiquette" ? { t: "@" + p.nom } : f ? f.regle : {}, contexteRequete()), tout = v.listes.flatMap((x) => x.liste);
  if (v.erreur) return [vide("Filtre à corriger.", v.erreur), []];
  if (!tout.length) return [vide("Rien pour ce filtre."), []];
  return [liste(v.listes.map((x) => (x.titre ? entete(x.titre, { compte: x.liste.length, classe: "ecrit" }) : "") + lignes(x.liste)).join("")), tout];
}
function vueDesFaites() {
  const v = vueHistorique(monde.taches), auj = jourLocal();
  if (!v.length) return [vide("Rien de terminé.", "Les tâches cochées arrivent ici."), []];
  return [liste(v.map((j) => entete(libelleJour(j.jour, auj), { compte: j.liste.length }) + lignes(j.liste, { histo: true, sansJour: true })).join("")), v.flatMap((j) => j.liste)];
}
function vueFiltres() {
  const m = monde.taches, c = contexteRequete(), filtres = [...monde.filtres.values()].sort((a, b) => a.ordre - b.ordre), noms = etiquettes(m);
  return [titreSection("Filtres") + `<ul class="lignes">${filtres.map((f) => rang("filtre:" + f.id, `<span class="l1">${h(f.nom)}</span>`, compteFiltre(m, f.regle, c))).join("")}<li><button type="button" class="ligne" data-role="nouveau-filtre">${icone("plus")}<span class="l1">Nouveau filtre</span></button></li></ul>`
    + titreSection("Étiquettes") + (noms.length ? `<ul class="lignes">${noms.map((e) => rang("etiquette:" + e.nom, `<span class="l1">@${h(e.nom)}</span>`, e.compte)).join("")}</ul>` : '<p class="petit rien">Écris @nom dans une tâche pour créer une étiquette.</p>'), []];
}
// Chercher : un mot cherche dans les tâches, les projets et les idées ; un filtre écrit (« p1 & #papioca ») marche aussi.
function vueRecherche(q) {
  const m = monde.taches, nq = normaliser(q), requeteDite = /[&|]|^[#@/!]|^p[1-4]$/i.test(q.trim()) ? vueRequete(m, { t: q }, contexteRequete()) : null;
  if (requeteDite && !requeteDite.erreur) { const l = requeteDite.listes.flatMap((x) => x.liste); return [l.length ? liste(lignes(l)) : `<p class="petit rien">Rien pour « ${h(q)} ».</p>`, l]; }
  const l = chercher(m, q, monde.projets), projets = monde.projets.filter((p) => p.actif && normaliser(p.nom).includes(nq)), idees = nq ? [...monde.idees.values()].filter((i) => i.etat !== "corbeille" && normaliser(i.texte).includes(nq)).sort((a, b) => b.cree - a.cree).slice(0, 30) : [];
  if (!l.length && !projets.length && !idees.length) return [`<p class="petit rien">Rien pour « ${h(q)} ».</p>`, l];
  return [(projets.length ? titreSection("Projets") + `<ul class="lignes">${projets.map((p) => rang("projet:" + p.id, `<span class="l1">${h(p.nom)}</span>`)).join("")}</ul>` : "")
    + (l.length ? titreSection("Tâches") + liste(lignes(l)) : "")
    + (idees.length ? titreSection("Idées") + `<ul class="lignes">${idees.map((i) => `<li><button type="button" class="ligne" data-idee="${i.id}"><span class="l1">${h(nomIdee(i))}</span><span class="l2 coupe">${h(i.etat === "tache" ? "Idée devenue une tâche" : "Idée")}${projetDe(i.projet) ? " · " + h(projetDe(i.projet).nom) : ""}</span></button></li>`).join("")}</ul>` : ""), l];
}
// Parcourir : une page courte. La recherche, quatre entrées, puis les projets favoris. Les projets se gèrent sur leur page.
function vueParcourir() {
  const q = ui.tq.trim(), m = monde.taches; if (q) return vueRecherche(q);
  const parProjet = new Map(); for (const t of aFaire(m)) if (!t.parent) parProjet.set(t.projet || "", (parProjet.get(t.projet || "") || 0) + 1);
  const vocales = liens.vocales?.() || "", actifs = monde.projets.filter((p) => p.actif), favoris = actifs.filter((p) => p.favori);
  const enregistres = vocales ? titreSection("Enregistrements en attente") + `<ul class="lignes">${vocales}</ul>` : "";
  // Sur un grand écran, la boîte, les filtres et les projets sont déjà dans la barre de gauche : il reste à chercher, et deux pages.
  if (ordi()) return [`<ul class="lignes">${rang("terminees:", `${icone("taches")}<span class="l1">Terminées</span>`, 0, "", true)}${rang("projets:", `${icone("dossier")}<span class="l1">Ranger les projets</span>`, actifs.length, "", true)}</ul>` + enregistres, []];
  return [`<ul class="lignes">${rang("boite:", `${icone("boite")}<span class="l1">Boîte de réception</span>`, parProjet.get(""), "", true)}${rang("filtres:", `${icone("filtre")}<span class="l1">Filtres et étiquettes</span>`, 0, "", true)}${rang("terminees:", `${icone("taches")}<span class="l1">Terminées</span>`, 0, "", true)}${rang("projets:", `${icone("dossier")}<span class="l1">Projets</span>`, actifs.length, "", true)}</ul>`
    + enregistres
    + (favoris.length ? titreSection("Favoris") + `<ul class="lignes">${favoris.map((p) => rang("projet:" + p.id, `<span class="l1">${h(p.nom)}</span>`, parProjet.get(p.id))).join("")}</ul>` : ""), []];
}
// Projets : la page où ils se gèrent. Chaque projet dit ce qu'il contient ; ses sous-projets sont dessous, en retrait ; ceux en sommeil
// sont à part, repliés. Le bouton « … » ouvre ses actions (favori, monter, descendre, sommeil, modifier, supprimer).
function vueProjets() {
  const nt = new Map(), ni = new Map();
  for (const t of aFaire(monde.taches)) if (t.projet && !t.parent) nt.set(t.projet, (nt.get(t.projet) || 0) + 1);
  for (const i of monde.idees.values()) if (i.etat === "active" && i.projet) ni.set(i.projet, (ni.get(i.projet) || 0) + 1);
  const detail = (p) => [nt.get(p.id) ? pluriel(nt.get(p.id), "tâche") : "", ni.get(p.id) ? pluriel(ni.get(p.id), "idée") : ""].filter(Boolean).join(" · ") || "Vide";
  const lp = ({ p, n }) => `<li class="ligne-projet${n ? " fille" : ""}" data-pid="${h(p.id)}"><button type="button" class="ligne" data-pousse="projet:${h(p.id)}"><span class="l1">${h(p.nom)}${p.favori ? icone("etoile-la", "trait etoile") : ""}</span><span class="l2 coupe">${detail(p)}</span></button><button type="button" class="rond" data-role="menu-projet" data-projet="${h(p.id)}" aria-label="Options du projet ${h(p.nom)}">${icone("plus-loin")}</button></li>`;
  const actifs = arbre(monde.projets.filter((p) => p.actif)), sommeil = monde.projets.filter((p) => !p.actif);
  return [`<ul class="lignes">${actifs.map(lp).join("")}<li><button type="button" class="ligne" data-role="nouveau-projet">${icone("plus")}<span class="l1">Nouveau projet</span></button></li></ul>`
    + (sommeil.length ? `<ul class="lignes"><li class="entete${ui.sommeil ? "" : " replie"}"><button type="button" class="replier" data-role="replier-sommeil" aria-expanded="${ui.sommeil}">${icone("bas")}<h2>En sommeil</h2><span class="compte">${sommeil.length}</span></button></li>${ui.sommeil ? sommeil.map((p) => lp({ p, n: 0 })).join("") : ""}</ul>` : ""), []];
}
// Les projets ne vivent que sur le serveur : sans réseau, rien ne change et l'app le dit.
async function reglerLeProjet(corps, dit = "") { try { await reglerProjet(corps); if (dit) dire(dit); return true; } catch { dire("Non enregistré : pas de réseau."); return false; } }
export function menuProjet(id) {
  const p = projetDe(id); if (!p) return;
  const freres = monde.projets.filter((x) => x.actif === p.actif && (p.actif ? (x.parent || null) === (p.parent || null) : true)), k = freres.findIndex((x) => x.id === id);
  const echanger = (autre) => { const ids = monde.projets.map((x) => x.id), a = ids.indexOf(id), b = ids.indexOf(autre.id); ids[a] = autre.id; ids[b] = id; reglerLeProjet({ ordre: ids }); };
  ouvrirMenu(p.nom, [
    { nom: p.favori ? "Retirer des favoris" : "Mettre en favori", icone: p.favori ? "etoile-la" : "etoile", faire: () => reglerLeProjet({ id, favori: !p.favori }) },
    { nom: "Modifier", icone: "crayon", faire: () => liens.ouvrirProjet?.(id) },
    k > 0 && { nom: "Monter", icone: "haut", faire: () => echanger(freres[k - 1]) },
    k < freres.length - 1 && { nom: "Descendre", icone: "descendre", faire: () => echanger(freres[k + 1]) },
    { nom: p.actif ? "Mettre en sommeil" : "Réveiller", icone: "boite", faire: () => reglerLeProjet({ id, actif: !p.actif }, p.actif ? "Projet en sommeil." : "Projet réveillé.") },
    { nom: "Supprimer", icone: "corbeille", faire: () => supprimerProjet(id) },
  ]);
}
// Ranger les projets à la main : un appui long sur un projet, puis on le porte. Un projet emporte ses sous-projets ; un sous-projet se
// range parmi ceux du même projet. Le nouvel ordre s'affiche tout de suite, et revient si le réseau manque.
let tenu = null;
function lacherProjet() {
  const g = tenu; tenu = null; if (!g) return; clearTimeout(g.minuterie);
  for (const b of g.blocs || []) for (const l of b.lis) { l.classList.remove("porte", "bouge"); l.style.transform = ""; }
}
function prendreProjet() {
  const g = tenu, p = g && projetDe(g.id); if (!p || !g.li.isConnected || !p.actif) return lacherProjet();
  const lis = [...g.li.parentElement.children], li = (id) => lis.find((l) => l.dataset.pid === id), actifs = monde.projets.filter((x) => x.actif), mere = actifs.some((x) => x.id === p.parent) ? p.parent : null;
  const racine = (x) => !actifs.some((y) => y.id === x.parent), freres = actifs.filter((x) => (mere ? x.parent === mere : racine(x)));
  g.blocs = freres.map((x) => { const l = [x.id, ...(mere ? [] : actifs.filter((y) => y.parent === x.id).map((y) => y.id))].map(li).filter(Boolean), haut = l[0].offsetTop, fin = l[l.length - 1]; return { id: x.id, lis: l, haut, h: fin.offsetTop + fin.offsetHeight - haut }; });
  g.k = g.vers = g.blocs.findIndex((b) => b.id === p.id); avale = Date.now() + 500; if (g.blocs.length < 2) return lacherProjet();
  g.mode = "porte"; g.blocs.forEach((b, k) => b.lis.forEach((l) => l.classList.add(k === g.k ? "porte" : "bouge")));
  try { g.li.setPointerCapture(g.pid); } catch {}
}
function porterProjet(y) {
  const g = tenu, moi = g.blocs[g.k], dy = y - g.y0, centre = moi.haut + moi.h / 2 + dy; let vers = g.k;
  for (const l of moi.lis) l.style.transform = `translateY(${dy}px)`;
  g.blocs.forEach((b, k) => {
    if (k === g.k) return; const milieu = b.haut + b.h / 2, saute = k < g.k ? centre < milieu : centre > milieu;
    if (saute) vers = k < g.k ? Math.min(vers, k) : Math.max(vers, k);
    for (const l of b.lis) l.style.transform = saute ? `translateY(${k < g.k ? moi.h : -moi.h}px)` : "";
  });
  g.vers = vers;
}
function poserProjet() {
  const g = tenu, { k, vers, blocs } = g; lacherProjet(); avale = Date.now() + 500; if (vers === k) return;
  const suite = blocs.map((b) => b.id); suite.splice(vers, 0, suite.splice(k, 1)[0]);
  // Les frères se partagent les mêmes places, dans leur nouvel ordre ; tous les autres projets gardent la leur.
  const avant = monde.projets, places = avant.map((p, i) => (suite.includes(p.id) ? i : -1)).filter((i) => i >= 0), apres = [...avant];
  suite.forEach((id, i) => { apres[places[i]] = projetDe(id); });
  monde.projets = apres; dessinerTaches();
  reglerLeProjet({ ordre: apres.map((p) => p.id) }).then((ok) => { if (!ok) { monde.projets = avant; dessinerTaches(); } });
}
function brancherProjets(zone) {
  zone.addEventListener("pointerdown", (e) => {
    lacherProjet(); const li = e.target.closest(".ligne-projet"); if (!li || e.button > 0 || e.target.closest(".rond")) return;
    tenu = { li, id: li.dataset.pid, x0: e.clientX, y0: e.clientY, pid: e.pointerId, mode: null }; tenu.minuterie = setTimeout(prendreProjet, 420);
  });
  zone.addEventListener("pointermove", (e) => { const g = tenu; if (!g || e.pointerId !== g.pid) return; if (g.mode) return porterProjet(e.clientY); if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 8) lacherProjet(); });
  zone.addEventListener("pointerup", () => { if (tenu?.mode) poserProjet(); else lacherProjet(); });
  zone.addEventListener("pointercancel", lacherProjet);
  zone.addEventListener("touchmove", (e) => { if (tenu?.mode) e.preventDefault(); }, { passive: false });
  zone.addEventListener("contextmenu", (e) => { if (e.target.closest(".ligne-projet")) e.preventDefault(); });
}
// Supprimer un projet ne supprime ni ses tâches ni ses idées : la feuille dit où elles vont, et demande de confirmer.
export function supprimerProjet(id) {
  const p = projetDe(id); if (!p) return;
  const nt = [...monde.taches.values()].filter((t) => t.projet === id && t.etat !== "supprimee" && !t.parent).length, ni = [...monde.idees.values()].filter((i) => i.projet === id && i.etat !== "corbeille").length, nf = monde.projets.filter((x) => x.parent === id).length;
  const note = [nt ? `${pluriel(nt, "tâche")} ${nt > 1 ? "vont" : "va"} dans la boîte de réception` : "", ni ? `${pluriel(ni, "idée")} ${ni > 1 ? "restent" : "reste"}, sans projet` : "", nf ? `${pluriel(nf, "sous-projet")} ${nf > 1 ? "restent" : "reste"}` : ""].filter(Boolean).join(", ");
  ouvrirMenu(`Supprimer « ${p.nom} » ?`, [
    { nom: "Supprimer le projet", icone: "corbeille", faire: async () => { if (!(await reglerLeProjet({ id, supprimer: true }))) return; ui.pile = ui.pile.filter((x) => !(x.genre === "projet" && x.id === id)); await rafraichir(); dire("Projet supprimé."); dessinerTaches(); } },
    { nom: "Garder le projet", icone: "fermer", faire: () => {} },
  ], note ? note[0].toUpperCase() + note.slice(1) + "." : "Ce projet est vide.");
}
function contenu() {
  const p = sommet();
  if (!p) return ui.tvue === "auj" ? vueAuj() : ui.tvue === "avenir" ? vueAvenir() : vueParcourir();
  return p.genre === "projet" ? vueDeProjet(p.id) : p.genre === "boite" ? vueDeProjet(null) : p.genre === "terminees" ? vueDesFaites() : p.genre === "filtres" ? vueFiltres() : p.genre === "projets" ? vueProjets() : vueDeFiltre(p);
}

// --- L'écran ---
// Sous le titre d'Aujourd'hui : la date en entier, puis un point par tâche du jour. Plein : faite. Cerclé de la couleur : en retard.
// Cerclé de gris : à faire. Au-delà de dix, les neuf premiers et le reste en chiffres.
const DATE_ENTIERE = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const dateEntiere = (jour) => { const s = DATE_ENTIERE.format(new Date(jour + "T12:00:00Z")).replace(/ 1 /, " 1er "); return s[0].toUpperCase() + s.slice(1); };
function dessinerPoints(montrer) {
  const zone = $("#t-points"), m = monde.taches, auj = jourLocal(), v = vueAujourdhui(m);
  const faites = faitesDuJour(m).length, l = [...Array(faites).fill("f"), ...v.retard.map(() => "r"), ...v.jour.map(() => "")];
  zone.hidden = !montrer || !l.length; if (zone.hidden) { zone.textContent = ""; return; }
  const vus = l.length > 10 ? l.slice(0, 9) : l;
  zone.innerHTML = vus.map((c) => `<i${c ? ` class="${c}"` : ""}></i>`).join("") + (l.length > vus.length ? `<span>+${l.length - vus.length}</span>` : "");
  zone.disabled = !faites; zone.setAttribute("aria-expanded", String(!!ui.faites && faites > 0));   // la rangée déplie aussi ce qui est fait
  zone.setAttribute("aria-label", [faites ? pluriel(faites, "faite") : "", v.retard.length ? `${v.retard.length} en retard` : "", v.jour.length ? `${v.jour.length} à faire` : ""].filter(Boolean).join(", "));
}
let dernier = "";
const TITRES = { auj: "Aujourd’hui", avenir: "À venir", parcourir: "Parcourir", boite: "Boîte de réception", terminees: "Terminées", filtres: "Filtres et étiquettes", projets: "Projets" };
export function dessinerTaches() {
  if (suspendu()) return; majTache();
  if (ui.ecran !== "taches" || Date.now() < ui.gel || doigt?.mode || tenu?.mode || calOccupe()) return;   // une coche s'anime, une ligne, un projet ou une tâche du calendrier est porté : on redessine juste après
  ui.pile = ui.pile.filter((p) => (p.genre !== "projet" || projetDe(p.id)) && (p.genre !== "filtre" || monde.filtres.get(p.id)));
  const p = sommet(), auj = jourLocal(), sel = ui.selection, genre = p ? p.genre : ui.tvue, cal = genre === "avenir" ? etatCalendrier() : null;
  const [html, montrees] = cal && !cal.liste ? ["", []] : contenu();
  if (sel) for (const id of [...sel]) if (!montrees.some((t) => t.id === id)) sel.delete(id);
  const titre = $("#t-titre"), n = montrees.filter((t) => !faite(t, monde.taches) && !(t.parent && ["projet", "boite"].includes(genre))).length, actifs = monde.projets.filter((x) => x.actif).length;
  titre.textContent = sel ? (sel.size ? pluriel(sel.size, "sélectionnée") : "Sélectionner") : genre === "projet" ? projetDe(p.id).nom : genre === "filtre" ? monde.filtres.get(p.id).nom : genre === "etiquette" ? "@" + p.nom : genre === "parcourir" && ordi() ? "Rechercher" : TITRES[genre];
  $("#t-sous").textContent = sel ? "" : genre === "auj" ? dateEntiere(auj) : genre === "avenir" ? titrePeriode() : genre === "projets" ? pluriel(actifs, "projet") : ["projet", "boite", "filtre", "etiquette"].includes(genre) && n ? `${n} à faire` : "";
  dessinerPoints(genre === "auj" && !sel);
  $("#t-retour").hidden = !p || !!sel || (ordi() && ui.pile.length < 2); $("#t-fini").hidden = !sel; $("#t-reglages").hidden = !!p || ui.tvue !== "parcourir" || !!sel;
  $("#t-menu").hidden = !!sel || ["parcourir", "filtres", "terminees", "projets"].includes(genre); for (const b of $$("#taches .defaire")) b.hidden = !!sel;
  // À venir : le calendrier. Sous le mois d'un iPhone, la liste jour par jour ; ailleurs, le calendrier prend toute la place.
  const app = $("#app"); if (cal) app.dataset.cal = cal.vue; else delete app.dataset.cal;
  $("#cal").hidden = !cal; $("#cal-barre").hidden = !cal || !!sel; $("#cal-auj").hidden = !cal || !!sel; $("#t-defile").hidden = !!cal && !cal.liste;
  if (cal) dessinerCalendrier();
  $("#t-recherche").hidden = genre !== "parcourir";
  $("#taches").dataset.genre = genre;
  $("#barre").hidden = !!sel; $("#selection").hidden = !sel; for (const b of $$("#selection button")) b.disabled = !sel?.size;
  const zone = $("#t-liste"), cle = cleVue() + "|" + (genre === "avenir" ? ui.cal.jour || "" : "");
  zone.classList.toggle("selection", !!sel); zone.innerHTML = html; if (genre === "auj") coucher(zone, auj);
  if (cle !== dernier) { dernier = cle; $("#t-defile").scrollTop = 0; zone.classList.remove("entre"); void zone.offsetWidth; zone.classList.add("entre"); }
  liens.dessine?.();
}
const glisse = (px) => $("#t-liste").style.setProperty("--de", px + "px");
// Changer d'onglet : la liste de départ de l'onglet. Toucher l'onglet où l'on est déjà : retour à sa racine, puis en haut.
export function voirTaches(vue, meme = false) {
  const ordre = ["auj", "avenir", "parcourir"]; quitterSelection(false);
  if (meme) { if (ui.pile.length) { glisse(-18); ui.pile = []; } else { if (vue === "avenir") calendrierAuj(); $("#t-defile").scrollTo({ top: 0, behavior: calme() ? "auto" : "smooth" }); } }
  else { glisse(ordre.indexOf(vue) >= ordre.indexOf(ui.tvue) ? 14 : -14); ui.tvue = vue; ui.pile = []; }
  if (ui.tq && vue !== "parcourir") { ui.tq = ""; $("#t-chercher").value = ""; }
  dessinerTaches();
}
// Une page ouverte d'un coup depuis la barre de gauche (grand écran) : un projet, la boîte, un filtre, une étiquette.
export function ouvrirPage(p) { quitterSelection(false); glisse(0); ui.tvue = "parcourir"; ui.pile = [p]; if (ui.tq) { ui.tq = ""; $("#t-chercher").value = ""; } liens.aller("parcourir", true); }
function pousser(p) { quitterSelection(false); glisse(18); ui.pile.push(p); dessinerTaches(); }
function retour() { glisse(-18); ui.pile.pop(); dessinerTaches(); }

// --- Le menu d'une liste : trier, afficher les terminées, sections, sélectionner ---
const NOMS_TRI = { main: "À la main", date: "Date", priorite: "Priorité", nom: "Nom" };
function menuTri() {
  const o = options(), auj = ui.tvue === "auj" && !sommet(), choix = auj ? [["", "Par défaut"], ["priorite", "Priorité"]] : [["", NOMS_TRI.main], ["date", NOMS_TRI.date], ["priorite", NOMS_TRI.priorite], ["nom", NOMS_TRI.nom]];
  ouvrirMenu("Trier", choix.map(([k, nom]) => ({ nom, choisi: (o.tri || "") === k, faire: () => regler({ tri: k }) })));
}
function menuListe() {
  const p = sommet(), genre = p ? p.genre : ui.tvue, o = options(), projet = genre === "projet", range = projet || genre === "boite", avenir = genre === "avenir", [, montrees] = avenir && !etatCalendrier().liste ? ["", []] : contenu();
  ouvrirMenu("Options", [
    projet && { nom: "Ajouter une section", icone: "section", faire: () => demanderNom({ titre: "Nouvelle section", lieu: "Nom de la section" }, (nom) => agir("s.poser", numero(), { projet: p.id, nom })) },
    (range || genre === "auj") && { nom: "Trier", icone: "tri", etat: genre === "auj" ? (o.tri === "priorite" ? "Priorité" : "Par défaut") : NOMS_TRI[o.tri] || NOMS_TRI.main, faire: menuTri },
    (range || avenir) && { nom: "Tâches terminées", icone: "taches", etat: o.faites ? "Affichées" : "Masquées", faire: () => regler({ faites: !o.faites }) },
    montrees.length && { nom: "Sélectionner des tâches", icone: "selection", faire: () => { ui.selection = new Set(); dessinerTaches(); } },
    genre === "filtre" && { nom: "Modifier le filtre", icone: "crayon", faire: () => ouvrirFiltre(p.id) },
    projet && { nom: "Modifier le projet", icone: "crayon", faire: () => liens.ouvrirProjet?.(p.id) },
  ]);
}
function menuSection(id) {
  const s = monde.sections.get(id); if (!s) return; const l = sectionsDe(monde.sections, s.projet), k = l.findIndex((x) => x.id === id);
  ouvrirMenu(s.nom, [
    { nom: "Renommer", icone: "crayon", faire: () => demanderNom({ titre: "Renommer la section", valeur: s.nom, lieu: "Nom de la section" }, (nom) => agir("s.poser", id, { nom })) },
    k > 0 && { nom: "Monter", icone: "haut", faire: () => agir("s.poser", id, { ordre: entre(l[k - 2]?.ordre ?? null, l[k - 1].ordre) }) },
    k < l.length - 1 && { nom: "Descendre", icone: "descendre", faire: () => agir("s.poser", id, { ordre: entre(l[k + 1].ordre, l[k + 2]?.ordre ?? null) }) },
    { nom: "Retirer la section", icone: "corbeille", faire: () => {   // ses tâches gardent sa trace : « Annuler » la repose telle quelle, et elles y reviennent
      agir("s.oter", id); dire("Section retirée, ses tâches restent.", { actions: [{ nom: "Annuler", faire: () => agir("s.poser", id, { projet: s.projet, nom: s.nom, ordre: s.ordre, replie: s.replie }) }] });
    } },
  ]);
}

// --- Cocher : la donnée change tout de suite ; la ligne, elle, a le temps de montrer la coche avant de se refermer ---
const remettre = (id) => { retenir(agir("t.decocher", id)); dire("Remise à faire", { actions: [ANNULER] }); };
export function cocher(id, li) {
  const m = monde.taches, t = m.get(id); if (!t || t.etat === "supprimee") return;
  if (li?.hasAttribute("data-finie")) return remettre(id);
  if (faite(t, m)) { agir("t.decocher", id); return; }
  const mere = t.parent && m.get(t.parent), anime = li && !calme();
  if (anime) ui.gel = Date.now() + 640;
  const g = agir("t.cocher", id, { tour: mere ? mere.fois : 0 }); retenir(g);
  const apres = monde.taches.get(id);
  if (!modale()) dire(t.repete && apres?.etat === "faite" ? "Terminée : c’était la dernière fois" : t.repete && apres ? `Fait. Prochaine fois : ${libelleJour(apres.jour, jourLocal()).toLowerCase()}` : "Terminée", { actions: [ANNULER] });   // dans une fiche ouverte, la coche se voit : pas de bulle cachée dessous
  if (!anime) return;
  const reste = li.closest("#t-liste") ? contenu()[1].some((x) => x.id === id) : true, el = $(".tache", li);
  $(".coche", li).setAttribute("aria-checked", "true"); if (apres?.etat === "faite") el.classList.add("faite"); if (!reste) li.classList.add("part");
  setTimeout(() => { ui.gel = 0; dessinerTaches(); }, 650);
}
// Ce que la feuille des dates rend, appliqué à une tâche : seulement ce qui a changé.
function dater(id, v) {
  const t = laTache(id); if (!t) return; const c = {};
  if (v.jour !== t.jour) c.jour = v.jour; if (v.heure !== t.heure) c.heure = v.heure; if ((v.duree ?? null) !== (t.duree ?? null)) c.duree = v.duree ?? null; if (JSON.stringify(v.repete) !== JSON.stringify(t.repete)) c.repete = v.repete;
  if ("rappels" in v && JSON.stringify(v.rappels) !== JSON.stringify(t.rappels ?? null)) c.rappels = v.rappels;
  if (Object.keys(c).length) modifier(id, c);
}
const planifierTache = (id) => { const t = laTache(id); if (t) planifier({ jour: t.jour, heure: t.heure, duree: t.duree, repete: t.repete, rappels: t.rappels, titre: "Date" }, (v) => dater(id, v)); };
// La ligne « Répéter » du volet de droite : la même feuille que dans les dates ; la date devient la première qui convient.
export const repeterTache = (id) => { const t = laTache(id); if (t) ouvrirRepete(t.repete, t.jour, (r) => { const x = laTache(id); if (x) dater(id, { jour: r ? accorder(r, x.jour, jourLocal()) : x.jour, heure: x.heure, duree: x.duree, repete: r }); }); };
function planifierPlusieurs(ids, titre, apres) {
  planifier({ titre, seul: true }, ({ jour }) => {
    const l = ids.filter((id) => monde.taches.get(id) && monde.taches.get(id).jour !== jour); if (l.length) retenir(...l.map((id) => agir("t.modifier", id, { champs: { jour } })));
    apres?.(); if (l.length) dire(`${pluriel(l.length, "tâche")} ${jour ? "pour " + libelleJour(jour, jourLocal()).toLowerCase() : "sans date"}`, { actions: [ANNULER] });
  });
}
const reporterTout = () => { const l = vueAujourdhui(monde.taches).retard; if (l.length) planifierPlusieurs(l.map((t) => t.id), "Reporter les retards"); };
// Déplacer : vers un projet, et une de ses sections si on la choisit. Les sous-tâches suivent leur mère.
function deplacer(ids, apres) {
  const un = ids.length === 1 ? laTache(ids[0]) : null;
  ouvrirChoix({ titre: "Déplacer vers", sans: "Boîte de réception", actuel: un ? projetDe(un.projet)?.id || "" : "?", section: un?.section || null, garde: un?.projet, sections: monde.sections }, (projet, section) => {
    if (neuve && un === neuve.t) return modifier(un.id, { projet, section });
    const g = []; for (const id of ids) { const t = monde.taches.get(id); if (!t || t.parent) continue; if ((t.projet || null) === projet && (t.section || null) === section) continue; g.push(agir("t.modifier", id, { champs: { projet, section } }), ...enfants(monde.taches, id).map((e) => agir("t.modifier", e.id, { champs: { projet } }))); }
    if (g.length) retenir(...g); apres?.();
  });
}
const choisirPriorite = (actuelle, suite) => ouvrirMenu("Priorité", [1, 2, 3, 4].map((p) => ({ nom: "Priorité " + p, icone: "drapeau", choisi: p === actuelle, faire: () => suite(p) })));
function dupliquer(id) {
  const m = monde.taches, t = m.get(id); if (!t) return; const copie = numero(), champs = (x) => ({ titre: x.titre, note: x.note, projet: x.projet, section: x.section || null, jour: x.jour, heure: x.heure, duree: x.duree, repete: x.repete, priorite: x.priorite, etiquettes: x.etiquettes, rappels: x.rappels ?? null });
  retenir(agir("t.creer", copie, { ...champs(t), parent: t.parent, ordre: t.ordre + 0.5 }), ...enfants(m, id).filter((e) => !faite(e, m)).map((e) => agir("t.creer", numero(), { ...champs(e), parent: copie, ordre: e.ordre })));
  dire("Tâche dupliquée", { actions: [{ nom: "Ouvrir", faire: () => ouvrirTache(copie) }, ANNULER] });
}
export function supprimer(ids) { const g = ids.filter((id) => monde.taches.get(id)).map((id) => agir("t.supprimer", id)); if (!g.length) return; retenir(...g); dire(g.length > 1 ? `${g.length} tâches supprimées` : "Tâche supprimée", { actions: [ANNULER] }); }
// L'appui long sur une ligne, relâché sans bouger : le menu de la tâche.
export function menuTache(id) {
  const t = monde.taches.get(id); if (!t || t.etat === "supprimee") return; const finie = !sommet() && ui.tvue === "auj" && faitesDuJour(monde.taches).includes(t);
  ouvrirMenu(t.titre, [
    !finie && { nom: "Sélectionner", icone: "selection", faire: () => { ui.selection = new Set([id]); dessinerTaches(); } },
    { nom: "Planifier", icone: "calendrier", etat: t.jour ? libelleJour(t.jour, jourLocal(), true) : "", faire: () => planifierTache(id) },
    !t.parent && { nom: "Déplacer", icone: "dossier", etat: projetDe(t.projet)?.nom || "Boîte", faire: () => deplacer([id]) },
    { nom: "Priorité", icone: "drapeau", etat: "P" + t.priorite, faire: () => choisirPriorite(t.priorite, (p) => modifier(id, { priorite: p })) },
    { nom: "Dupliquer", icone: "copie", faire: () => dupliquer(id) },
    { nom: "Supprimer", icone: "corbeille", faire: () => supprimer([id]) },
  ]);
}

// --- Sélection de plusieurs tâches : une barre d'actions remplace la navigation ---
export function quitterSelection(redessiner = true) { if (!ui.selection) return; ui.selection = null; if (redessiner) dessinerTaches(); }
function surSelection(fait) {
  const ids = [...(ui.selection || [])], m = monde.taches; if (!ids.length) return;
  if (fait === "date") return planifierPlusieurs(ids, pluriel(ids.length, "tâche"), quitterSelection);
  if (fait === "projet") return deplacer(ids, quitterSelection);
  if (fait === "priorite") return choisirPriorite(0, (p) => { const l = ids.filter((id) => m.get(id)?.priorite !== p); if (l.length) retenir(...l.map((id) => agir("t.modifier", id, { champs: { priorite: p } }))); quitterSelection(); });
  if (fait === "etiquette") {
    const posees = ids.map((id) => m.get(id)?.etiquettes || []).reduce((a, b) => a.filter((e) => b.includes(e)));   // celles que toutes portent déjà
    return demanderNom({ titre: "Étiquette", lieu: "Nom de l’étiquette", etiquette: { posees } }, (nom) => {
      const e = etiquetteConnue(monde.taches, nom); if (!e) return; const l = ids.map((id) => monde.taches.get(id)).filter((t) => t && !t.etiquettes.includes(e));
      if (l.length) { retenir(...l.map((t) => agir("t.modifier", t.id, { champs: { etiquettes: [...t.etiquettes, e] } }))); }
      quitterSelection(); dire(l.length ? `@${e} · ${pluriel(l.length, "tâche")}` : `@${e} y était déjà`, { actions: l.length ? [ANNULER] : [] });
    });
  }
  if (fait === "terminer") { const l = ids.filter((id) => m.get(id) && !faite(m.get(id), m)); quitterSelection(false); if (l.length) { retenir(...l.map((id) => { const t = monde.taches.get(id), mere = t.parent && monde.taches.get(t.parent); return agir("t.cocher", id, { tour: mere ? mere.fois : 0 }); })); dire(l.length > 1 ? `${l.length} tâches terminées` : "Terminée", { actions: [ANNULER] }); } return dessinerTaches(); }
  if (fait === "supprimer") { quitterSelection(false); supprimer(ids); dessinerTaches(); }
}

// --- Doigt sur une ligne : à droite = terminer, à gauche = planifier ; appui long = porter la ligne (liste rangée à la main) ou ouvrir son menu ---
let doigt = null, avale = 0;
function lacherLigne() {
  const g = doigt; doigt = null; if (!g) return; clearTimeout(g.minuterie);
  if (g.mode === "glisse") { const el = $(".tache", g.li); el.classList.remove("tiree"); el.style.transform = ""; g.li.removeAttribute("data-sens"); g.li.style.removeProperty("--g"); }
  if (g.mode === "porte") { for (const l of g.lis) { l.classList.remove("porte", "bouge"); l.style.transform = ""; } }
}
function appuiLong() {
  const g = doigt; if (!g || g.mode) return; if (!g.li.isConnected) return lacherLigne(); avale = Date.now() + 400;
  if (!g.rangeable) { g.mode = "appui"; return; }
  g.mode = "porte"; g.lis = [...g.li.parentElement.children]; g.k = g.vers = g.lis.indexOf(g.li); g.hauteur = g.li.offsetHeight; g.hauts = g.lis.map((l) => l.offsetTop);
  for (const l of g.lis) l.classList.add(l === g.li ? "porte" : "bouge");
  try { g.li.setPointerCapture(g.pid); } catch {}
}
function porter(y) {
  const g = doigt, dy = y - g.y0, centre = g.hauts[g.k] + g.hauteur / 2 + dy; let vers = g.k;
  if (Math.abs(dy) > 6) g.bouge = true;
  g.li.style.transform = `translateY(${dy}px) scale(1.02)`;
  g.lis.forEach((l, k) => {
    if (k === g.k) return; const milieu = g.hauts[k] + l.offsetHeight / 2;
    if (k < g.k && centre < milieu) { l.style.transform = `translateY(${g.hauteur}px)`; vers = Math.min(vers, k); }
    else if (k > g.k && centre > milieu) { l.style.transform = `translateY(${-g.hauteur}px)`; vers = Math.max(vers, k); }
    else l.style.transform = "";
  });
  g.vers = vers;
}
// La ligne est posée : sa nouvelle place dit sa section (projet) ou son jour (Aujourd'hui, À venir), et son rang parmi ses voisines.
function poser() {
  const g = doigt; if (!g) return; const { k, vers, id, bouge } = g, lis = [...g.lis], range = g.li.parentElement.dataset.range, defaut = g.li.parentElement.dataset.groupe || ""; lacherLigne(); avale = Date.now() + 400;
  if (vers === k) { if (!bouge) menuTache(id); return dessinerTaches(); }
  lis.splice(k, 1); lis.splice(vers, 0, g.li);
  const est = (l) => l.classList.contains("entete"), m = monde.taches, t = m.get(id); if (!t) return dessinerTaches();
  let groupe = defaut, debut = vers, fin = vers;
  for (let i = vers - 1; i >= 0; i--) if (est(lis[i])) { groupe = lis[i].dataset.groupe; break; }
  while (debut > 0 && !est(lis[debut - 1])) debut--; while (fin < lis.length - 1 && !est(lis[fin + 1])) fin++;
  const ids = lis.slice(debut, fin + 1).map((l) => l.dataset.id).filter(Boolean), place = ids.indexOf(id);
  if (range === "projet" && groupe.startsWith("section:")) {
    const section = groupe.slice(8) || null, meme = (x) => { const o = m.get(x); return o && (o.parent || null) === (t.parent || null); }, champs = {}; let avant = null, apres = null;
    for (let i = place - 1; i >= 0; i--) if (meme(ids[i])) { avant = m.get(ids[i]).ordre; break; }
    for (let i = place + 1; i < ids.length; i++) if (meme(ids[i])) { apres = m.get(ids[i]).ordre; break; }
    champs.ordre = entre(avant, apres); if (!t.parent && (t.section || null) !== section) champs.section = section;
    modifier(id, champs);
  } else if (range === "jour" && groupe.startsWith("jour:")) {
    const jour = groupe.slice(5), gestes = [];
    ids.forEach((x, i) => { const o = m.get(x), rj = (i + 1) * 1000, c = {}; if (!o) return; if (x === id && o.jour !== jour) c.jour = jour; if (o.rj !== rj) c.rj = rj; if (Object.keys(c).length) gestes.push(agir("t.modifier", x, { champs: c })); });
    if (gestes.length) retenir(...gestes);
    if (t.jour !== jour) dire(`Reportée à ${libelleJour(jour, jourLocal()).toLowerCase()}`, { actions: [ANNULER] });
  }
  dessinerTaches();
}
function brancherDoigt(zone) {
  zone.addEventListener("pointerdown", (e) => {
    const li = e.target.closest(".taches > li[data-id]"); lacherLigne(); if (!li || e.button > 0 || ui.selection || e.target.closest(".coche") || Date.now() < ui.gel) return;
    const t = monde.taches.get(li.dataset.id); if (!t) return;
    doigt = { li, id: t.id, x0: e.clientX, y0: e.clientY, pid: e.pointerId, mode: null, glissable: !faite(t, monde.taches) && !li.hasAttribute("data-passee") && !li.hasAttribute("data-finie"), rangeable: !!li.parentElement.dataset.range && !ui.tq, souris: ordi() && e.pointerType === "mouse" };
    if (!doigt.souris) doigt.minuterie = setTimeout(appuiLong, 420);   // à la souris d'un ordinateur, la ligne se range dès qu'on la tire ; son menu est au clic droit
  });
  zone.addEventListener("pointermove", (e) => {
    const g = doigt; if (!g) return; const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (g.mode === "porte") return porter(e.clientY);
    if (g.mode === "appui") { if (Math.abs(dy) > 10 || Math.abs(dx) > 10) lacherLigne(); return; }
    if (!g.mode && g.souris) { if (Math.hypot(dx, dy) < 6) return; if (!g.rangeable) return lacherLigne(); appuiLong(); if (!doigt) return; g.bouge = true; return porter(e.clientY); }
    if (!g.mode) {
      if (g.glissable && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) { g.mode = "glisse"; clearTimeout(g.minuterie); try { g.li.setPointerCapture(g.pid); } catch {} $(".tache", g.li).classList.add("tiree"); }
      else if (Math.abs(dy) > 8 || Math.abs(dx) > 12) return lacherLigne();   // le doigt fait défiler la liste
      else return;
    }
    g.dx = Math.max(-140, Math.min(140, dx)); $(".tache", g.li).style.transform = `translateX(${g.dx}px)`; g.li.dataset.sens = g.dx > 0 ? "droite" : "gauche"; g.li.style.setProperty("--g", String(Math.min(1, Math.abs(g.dx) / 84)));
  });
  zone.addEventListener("pointerup", () => {
    const g = doigt; if (!g) return;
    if (g.mode === "porte") return poser();
    if (g.mode === "appui") { const id = g.id; lacherLigne(); avale = Date.now() + 400; return menuTache(id); }
    if (g.mode === "glisse") {
      avale = Date.now() + 400; const { dx, id, li } = g; lacherLigne();
      if (dx > 84) cocher(id, li); else if (dx < -84) planifierTache(id);
      return;
    }
    lacherLigne();
  });
  zone.addEventListener("pointercancel", () => { const porte = doigt?.mode === "porte"; lacherLigne(); if (porte) dessinerTaches(); });
  zone.addEventListener("touchmove", (e) => { if (doigt?.mode) e.preventDefault(); }, { passive: false });   // pendant un geste sur une ligne, la liste ne défile pas
  zone.addEventListener("contextmenu", (e) => { if (e.target.closest(".taches")) e.preventDefault(); });
}

// --- Fiche d'une tâche ---
const fiche = () => $("#tache");
let panneau = null, proposees = null;   // le panneau de l'heure ; les étiquettes proposées
const deplierHeure = (oui) => { $("#tache-heure").setAttribute("aria-expanded", String(oui)); $("#tache-heure-zone").hidden = !oui; };
let ouverteFinie = null;   // une tâche répétée ouverte depuis « terminées » : son rond parle de la fois qui vient d'être faite, pas de la prochaine
const finie = (t) => !!t && ouverteFinie === t.id && !!t.repete && !!t.faite && t.etat === "active" && jourLocal(t.faite) === jourLocal();
export function ouvrirTache(id, depuisFinies = false) {
  const t = monde.taches.get(id); if (!t || t.etat === "supprimee") return;
  if (enVolet() && ui.tache === id && !neuve) { ouverteFinie = depuisFinies ? id : null; return majTache(); }   // déjà à droite : ce qui est en train d'être écrit ne bouge pas
  if (ui.tache && ui.tache !== id) rangerTache();
  if (ui.tache !== id) { deplierHeure(false); panneau?.replier(); }
  ouverteFinie = depuisFinies ? id : null; montrerTache(t);
}
const enVolet = () => fiche().open && fiche().hasAttribute("data-volet");
function montrerTache(t) {
  ui.tache = t.id; montres = { titre: t.titre, note: t.note || "" }; $("#tache-titre").value = t.titre; $("#tache-note").value = t.note || ""; $("#tache-etiquette").value = ""; $("#tache-sous-ajout").elements.titre.value = "";
  majTache(); ouvrirFeuille(fiche()); ajuster($("#tache-titre")); ajuster($("#tache-note"));
}
// --- D'une idée à une tâche : la fiche s'ouvre préremplie, « Ajouter » crée la tâche. Refermée avant, l'idée n'a pas bougé et ce qui a été
// préparé attend dans le téléphone (localStorage, « preparees », une entrée par idée) : il revient à la prochaine ouverture. ---
const preparees = () => { try { return JSON.parse(localStorage.getItem("preparees") || "{}") || {}; } catch { return {}; } };
function poserPreparee(idee, v) {
  const o = preparees(); if (v) o[idee] = v; else delete o[idee];
  for (const id of Object.keys(o)) if (id !== idee && monde.idees.get(id)?.etat !== "active") delete o[id];
  try { if (Object.keys(o).length) localStorage.setItem("preparees", JSON.stringify(o)); else localStorage.removeItem("preparees"); } catch {}
}
const PREPARE = ["projet", "section", "jour", "heure", "duree", "rappels", "repete", "priorite", "etiquettes"];
const enPreparation = (n) => ({ texte: n.texte, titre: $("#tache-titre").value, note: $("#tache-note").value, ...Object.fromEntries(PREPARE.map((k) => [k, n.t[k]])) });
function garderPreparee() { if (neuve) poserPreparee(neuve.idee, enPreparation(neuve)); }
// L'idée a été réécrite depuis : son nouveau texte l'emporte, la date et le reste sont gardés, et ce qui avait été tapé dans la préparation
// (un titre, une description) passe à la fin de la description. Aucun mot ne se perd.
function reprise(texte, p) {
  const [titre, note] = titreEtNote(texte); if (!p) return [titre, note];
  const [t0, n0] = titreEtNote(p.texte), tapes = [p.titre?.trim() !== t0 ? p.titre : "", (p.note || "").trim() !== n0 ? p.note : ""].map((x) => (x || "").trim()).filter(Boolean);
  return [titre, [note, ...tapes].filter(Boolean).join("\n\n")];
}
liens.cleTache = () => (neuve ? neuve.idee : ui.tache) || "";   // à qui va une image ajoutée dans la fiche : la tâche, ou l'idée tant que sa tâche n'est pas créée (elle la montre ensuite)
export function preparerTache(idee, suite) {
  const i = monde.idees.get(idee); if (!i || i.etat !== "active") return; if (ui.tache) rangerTache();
  const p = preparees()[idee], meme = p?.texte === i.texte && p.titre?.trim(), [titre, note] = meme ? [p.titre, p.note] : reprise(i.texte || "Voir l’image", p);
  const t = appliquerTache(null, { type: "t.creer", sur: numero(), t: Date.now(), projet: i.projet, ...(p ? Object.fromEntries(PREPARE.map((k) => [k, p[k]])) : {}), titre, note, idee }, monde.projets); if (!t) return;
  neuve = { t, idee, texte: i.texte, suite, change: false, valide: false }; deplierHeure(false); panneau?.replier(); montrerTache(t);
}
// La fiche se ferme : « Ajouter » a été touché, la tâche est créée ; sinon ce qui a changé reste prêt, et la bulle propose de reprendre.
function rangerNeuve() {
  const n = neuve, titre = $("#tache-titre").value.replace(/\s+/g, " ").trim(), note = $("#tache-note").value.trim(), etat = enPreparation(n); neuve = null; ui.tache = null; liens.finRetraits?.(n.idee);
  if (n.valide && titre) { poserPreparee(n.idee, null); return n.suite({ ...n.t, titre, note }, () => poserPreparee(n.idee, etat)); }
  if (!n.change) return; poserPreparee(n.idee, etat);
  dire("Pas encore ajoutée.", { temps: 6500, actions: [{ nom: "Reprendre", faire: () => preparerTache(n.idee, n.suite) }] });
}
function majTache() {
  const d = fiche(), m = monde.taches, t = ui.tache && laTache(ui.tache); if (!ui.tache) return;
  if (!t || t.etat === "supprimee") { ui.tache = null; if (d.open) d.close(); return; }
  const auj = jourLocal(), f = faite(t, m) || finie(t), mere = t.parent && m.get(t.parent), lieu = mere || t, p = projetDe(lieu.projet), section = p && monde.sections.get(lieu.section);
  d.toggleAttribute("data-fille", !!t.parent); d.toggleAttribute("data-neuve", !!neuve); d.setAttribute("aria-label", neuve ? "Nouvelle tâche" : "Tâche");
  const ok = $("#tache-ok"); ok.textContent = neuve ? "Ajouter" : "OK"; ok.disabled = !!neuve && !$("#tache-titre").value.trim();
  const c = $("#tache-coche"); c.className = "coche p" + t.priorite; c.setAttribute("role", "checkbox"); c.setAttribute("aria-checked", String(f)); c.setAttribute("aria-label", f ? "Remettre à faire" : "Terminer la tâche");
  const l = $("#tache-lieu"); l.innerHTML = `${icone(p ? "dossier" : "boite")}<span>${h(p ? p.nom : "Boîte de réception")}${section && section.projet === p.id ? " / " + h(section.nom) : ""}</span>`; l.disabled = !!t.parent;
  const dv = $("#tache-date-v"), date = libelleDate({ jour: t.jour, repete: t.repete }, auj), hv = $("#tache-heure-v"); hv.textContent = t.heure ? libelleCreneau(t.heure, t.duree) : "Aucune"; hv.classList.toggle("mis", !!t.heure); panneau?.maj(); const tard = !!t.jour && t.jour < auj && !f; dv.textContent = (tard ? "En retard · " : "") + (date || "Aucune"); dv.classList.toggle("mis", !!date); $("#tache-date").classList.toggle("longue", dv.textContent.length > 28); dv.classList.toggle("tard", tard);
  if (ordi()) { dv.textContent = (tard ? "En retard · " : "") + (libelleDate({ jour: t.jour }, auj) || "Aucune"); liens.majVolet?.(t, { projet: p ? p.nom + (section && section.projet === p.id ? " / " + section.nom : "") : "Boîte de réception", repete: t.repete ? libelleRepete(t.repete) : "" }); }
  if (!neuve) reprendreTextes(t);
  for (const b of $$("#tache-priorite button")) b.setAttribute("aria-pressed", String(Number(b.dataset.p) === t.priorite));
  $("#tache-etiquettes").innerHTML = t.etiquettes.map((e) => `<button type="button" class="puce" data-ote="${h(e)}" aria-label="@${h(e)} : retirer">@${h(e)}${icone("fermer", "trait ote")}</button>`).join("");
  ligneRappel(t, $("#tache-rappel-v"), $("#tache-eteint"), auj);
  const filles = t.parent ? [] : enfants(m, t.id);
  $("#tache-sous").innerHTML = filles.map((e) => ligne(e, { sansProjet: true })).join(""); $("#tache-sous-titre").hidden = !filles.length;
  $("#tache-sous-compte").textContent = filles.length ? `${filles.filter((e) => faite(e, m)).length}/${filles.length}` : "";
  const lienMere = $("#tache-mere"); lienMere.hidden = !mere || mere.etat === "supprimee"; if (mere) $("span", lienMere).textContent = mere.titre;
  $("#tache-idee").hidden = !(t.idee && monde.idees.get(t.idee));
  liens.images?.();
}
function rangerTache() {   // en quittant la fiche : ce qui est encore dans un champ (heure, étiquette, sous-tâche), le titre et la description changés sont gardés ; un titre vidé est ignoré
  if (ui.tache) { panneau?.ranger(); mettreEtiquette(); if (!neuve) ajouterSous(); }
  if (neuve) return rangerNeuve();
  const id = ui.tache; ui.tache = null; garderTextes(id); if (id) liens.finRetraits?.(id); liens.dessine?.();
}
// Le titre et la description, gardés s'ils ont été changés ici. `montres` : ce que la fiche a montré. Une tâche changée ailleurs pendant ce
// temps (un autre appareil, « Annuler ») n'est pas écrasée par un texte que personne n'a touché.
let montres = null, minuterieTextes = 0; const titreEcrit = () => $("#tache-titre").value.replace(/\s+/g, " ").trim(), noteEcrite = () => $("#tache-note").value.trim();
export function garderTextes(id = ui.tache) {
  clearTimeout(minuterieTextes); const t = id && !neuve && monde.taches.get(id); if (!t || t.etat === "supprimee" || !montres) return null;
  const titre = titreEcrit(), note = noteEcrite(), champs = {};
  if (titre && titre !== t.titre && titre !== montres.titre) champs.titre = titre; if (note !== (t.note || "") && note !== montres.note.trim()) champs.note = note;
  montres = { titre: champs.titre ?? montres.titre, note: champs.note ?? montres.note };
  return Object.keys(champs).length ? modifier(id, champs) : null;
}
function reprendreTextes(t) {   // la fiche reste ouverte à droite : elle montre ce qui vient d'être changé ailleurs, sauf dans un champ où l'on écrit
  if (!montres) return; const z = $("#tache-titre"), n = $("#tache-note"), note = t.note || "";
  if (t.titre !== montres.titre && titreEcrit() === montres.titre) { z.value = montres.titre = t.titre; ajuster(z); }
  if (note !== montres.note && noteEcrite() === montres.note.trim()) { n.value = montres.note = note; ajuster(n); }
}
function mettreEtiquette() {
  const z = $("#tache-etiquette"), e = etiquetteConnue(monde.taches, (z.value.trim() && proposees?.marquee()) || z.value), t = laTache(ui.tache); z.value = ""; proposees?.fermer();   // la ligne marquée, sinon ce qui est écrit
  if (e && t && !t.etiquettes.includes(e)) modifier(t.id, { etiquettes: [...t.etiquettes, e] });
}
function ajouterSous() {
  const z = $("#tache-sous-ajout").elements.titre, titre = z.value.trim(), t = monde.taches.get(ui.tache); if (!titre || !t || t.parent || t.etat === "supprimee") return false;
  z.value = ""; retenir(agir("t.creer", numero(), { titre, parent: t.id, projet: t.projet })); return true;
}
function brancherFiche() {
  const d = fiche(), ici = () => laTache(ui.tache);
  d.addEventListener("close", () => { if (!enVolet()) rangerTache(); });   // rouverte à droite entre-temps : ouvrirTache a déjà tout rangé
  // À droite d'un grand écran, la fiche n'a pas de « OK » : ce qui est écrit part dès qu'on s'arrête, et en quittant le champ.
  const plusTard = () => { clearTimeout(minuterieTextes); if (enVolet()) minuterieTextes = setTimeout(garderTextes, 900); };
  for (const z of [$("#tache-titre"), $("#tache-note")]) { z.addEventListener("input", plusTard); z.addEventListener("blur", () => { if (!enVolet()) return; garderTextes(); const t = monde.taches.get(ui.tache); if (t && !titreEcrit()) { $("#tache-titre").value = t.titre; ajuster($("#tache-titre")); } }); }
  for (const id of ["tache-titre", "tache-note"]) $("#" + id).addEventListener("input", (e) => { ajuster(e.target); if (neuve) { neuve.change = true; garderPreparee(); $("#tache-ok").disabled = !$("#tache-titre").value.trim(); } });
  $("#tache-titre").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.target.blur(); } });
  $("#tache-ok").addEventListener("click", () => { if (neuve) neuve.valide = true; fermerFeuille(d); });
  $("#tache-coche").addEventListener("click", () => { const id = ui.tache; if (!id || neuve) return; const revient = finie(monde.taches.get(id));
    if (enVolet()) { garderTextes(); if (revient) remettre(id); else cocher(id, $(`#t-liste li[data-id="${id}"]`)); return; }   // à droite, la fiche reste ouverte
    rangerTache(); d.close(); if (revient) remettre(id); else cocher(id, null); });
  $("#tache-lieu").addEventListener("click", () => { const t = ici(); if (t && !t.parent) deplacer([t.id]); });
  $("#tache-date").addEventListener("click", () => { if (ui.tache) planifierTache(ui.tache); });
  // L'heure et la durée : le même panneau que dans la feuille des dates, déplié sous sa ligne. Chaque choix est enregistré tout de suite.
  panneau = panneauHeure($("#tache-heure-zone"), {
    valeur: () => { const t = ici(); return t ? { jour: t.jour, heure: t.heure, duree: t.duree } : {}; },
    poser: (v) => { const t = ici(); if (t) dater(t.id, { ...v, repete: t.repete }); },
  });
  $("#tache-rappel").addEventListener("click", () => { const t = ici(); if (t) ouvrirRappel(t, (rappels) => modifier(t.id, { rappels }), { heure: () => { if ($("#tache-heure-zone").hidden) $("#tache-heure").click(); } }); });
  $("#tache-heure").addEventListener("click", () => { const oui = $("#tache-heure-zone").hidden; deplierHeure(oui); if (oui) montrer($("#tache-heure-zone")); });
  $("#tache-priorite").addEventListener("click", (e) => { const b = e.target.closest("button"), t = ici(); if (b && t) modifier(t.id, { priorite: Number(b.dataset.p) }); });
  $("#tache-etiquettes").addEventListener("click", (e) => {
    const b = e.target.closest("button"), t = ici(); if (!b || !t) return;
    if (b.dataset.ote) modifier(t.id, { etiquettes: t.etiquettes.filter((x) => x !== b.dataset.ote) });
  });
  const zone = $("#tache-etiquette"); proposees = completer(zone, { zone: $("#tache-propose"), mot: () => zone.value, posees: () => ici()?.etiquettes || [], choisir: (nom) => { zone.value = nom; mettreEtiquette(); } });
  zone.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!zone.value.trim()) return zone.blur(); mettreEtiquette(); proposees.maj(); } });
  zone.addEventListener("blur", () => { if (!proposees.touchee()) mettreEtiquette(); });
  $("#tache-sous-ajout").addEventListener("submit", (e) => {
    e.preventDefault(); if (ajouterSous()) e.target.elements.titre.focus();
  });
  $("#tache-sous").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-id]"); if (!li) return;
    if (e.target.closest(".coche")) cocher(li.dataset.id, null); else ouvrirTache(li.dataset.id);
  });
  $("#tache-mere").addEventListener("click", () => { const t = ici(); if (t?.parent) ouvrirTache(t.parent); });
  $("#tache-idee").addEventListener("click", () => { const t = ici(); if (!t?.idee) return; d.close(); liens.ouvrirFiche(t.idee); });
  $("#tache-copie").addEventListener("click", () => { const id = ui.tache; if (!id) return; if (enVolet()) garderTextes(); else { rangerTache(); d.close(); } dupliquer(id); });
  $("#tache-jeter").addEventListener("click", () => { const id = ui.tache; if (!id) return; rangerTache(); d.close(); supprimer([id]); });
}

// --- Filtres écrits : un nom, une phrase (« p1 & #papioca »), et des pastilles qui l'écrivent à ta place ---
let edite = null;
export function ouvrirFiltre(id, repris) {   // repris : ce qui était écrit quand la feuille s'est refermée sans l'enregistrer
  const f = id && monde.filtres.get(id); edite = { id: f ? id : numero(), neuf: !f, arme: false };
  $("#filtre-nom").value = f ? f.nom : ""; $("#filtre-texte").value = f ? texteDeRegle(f.regle, monde.projets) : ""; $("#filtre-oter").textContent = "Supprimer ce filtre"; $("#filtre-oter").hidden = !f;
  const groupes = [["Priorité", ["p1", "p2", "p3", "p4"]], ["Date", ["aujourd’hui", "en retard", "7 jours", "sans date", "récurrente"]], ["Étiquettes", etiquettes(monde.taches).slice(0, 8).map((e) => "@" + e.nom)], ["Projets", ["#boîte", ...monde.projets.filter((p) => p.actif).map((p) => "#" + p.nom)]]];
  $("#filtre-aides").innerHTML = `<button type="button" class="puce plus" data-op="|">ou</button><button type="button" class="puce plus" data-op="!">sauf</button>` + groupes.filter(([, mots]) => mots.length).map(([nom, mots]) => `<span class="lab">${nom}</span>` + mots.map((x) => `<button type="button" class="puce" data-mot="${h(x)}">${h(x)}</button>`).join("")).join("");
  edite.avant = filtreEcrit(); if (repris) [$("#filtre-nom").value, $("#filtre-texte").value] = repris;
  majFiltre(); ouvrirFeuille($("#filtre"));
}
const filtreEcrit = () => JSON.stringify([$("#filtre-nom").value.trim(), $("#filtre-texte").value.trim()]);
function garderFiltre() {
  if (!edite) return false; const t = $("#filtre-texte").value.replace(/\s+/g, " ").trim(), { id } = edite; if (!t || requete(t, contexteRequete()).erreur) return false;
  edite = null; agir("f.poser", id, { nom: $("#filtre-nom").value.trim() || t.slice(0, 40), regle: { t } }); $("#filtre").close();
  if (sommet()?.genre === "filtre" && sommet().id === id) dessinerTaches(); else pousser({ genre: "filtre", id });
  return true;
}
function filtreFerme() {   // refermé sans enregistrer : rien de ce qui a été écrit ne se perd
  const o = edite, ecrit = filtreEcrit(); edite = null; if (!o || ecrit === o.avant || ecrit === '["",""]') return;
  dire("Filtre pas enregistré.", { actions: [{ nom: "Reprendre", faire: () => ouvrirFiltre(o.neuf ? null : o.id, JSON.parse(ecrit)) }] });
}
function majFiltre() {
  const t = $("#filtre-texte").value.trim(), zone = $("#filtre-lu"), c = contexteRequete(), q = t ? requete(t, c) : null;
  zone.classList.toggle("non", !!q?.erreur); $("#filtre-ok").disabled = !q || !!q.erreur;
  zone.textContent = !q ? "Écris ce que le filtre montre, ou touche les pastilles." : q.erreur ? q.erreur : pluriel(compteFiltre(monde.taches, { t }, c), "tâche") + (q.listes.length > 1 ? ` · ${q.listes.length} listes` : "");
}
function ecrireFiltre(mot, op) {
  const z = $("#filtre-texte"), v = z.value.trimEnd(), fin = /[&|!(,]$/.test(v), colle = /[!(]$/.test(v);
  if (op === "|") z.value = v && !fin ? v + " | " : z.value;
  else if (op === "!") z.value = !v ? "!" : fin ? v + (colle ? "" : " ") + "!" : v + " & !";
  else z.value = !v ? mot : fin ? v + (colle ? "" : " ") + mot : `${v} & ${mot}`;
  majFiltre();
}
function brancherFiltre() {
  $("#filtre-texte").addEventListener("input", majFiltre);
  $("#filtre-aides").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) ecrireFiltre(b.dataset.mot, b.dataset.op); });
  $("#filtre-ok").addEventListener("click", garderFiltre); $("#filtre").addEventListener("close", filtreFerme);
  surBaisser($("#filtre"), () => { if (edite && filtreEcrit() !== edite.avant && garderFiltre()) return; $("#filtre").close(); });   // baissée du doigt : comme « Enregistrer », si le filtre se comprend
  const z = $("#filtre-texte"), mot = () => motAvantCurseur(z, /@([^\s&|!(),@]*)$/u);
  completer(z, { zone: $("#filtre-propose"), creer: false, dansTexte: true, mot: () => mot()?.mot ?? null, choisir: (nom) => { const m = mot(); if (m) remplacerMot(z, m, nom); majFiltre(); } });
  $("#filtre-oter").addEventListener("click", (e) => {
    if (!edite) return;
    const moi = edite;   // le délai ne désarme que la feuille qui l'a lancé, pas un filtre ouvert ensuite
    if (!edite.arme) { edite.arme = true; e.currentTarget.textContent = "Touche encore pour supprimer"; setTimeout(() => { if (edite !== moi) return; edite.arme = false; $("#filtre-oter").textContent = "Supprimer ce filtre"; }, 3500); return; }
    const id = edite.id; edite = null; $("#filtre").close(); ui.pile = ui.pile.filter((p) => !(p.genre === "filtre" && p.id === id)); const f = monde.filtres.get(id); agir("f.oter", id); dire("Filtre supprimé", { actions: f ? [{ nom: "Annuler", faire: () => agir("f.poser", id, { nom: f.nom, regle: f.regle }) }] : [] });
  });
}

export function brancherTaches() {
  const zone = $("#t-liste");
  $("#t-retour").addEventListener("click", retour);
  $("#t-menu").addEventListener("click", menuListe);
  $("#t-fini").addEventListener("click", () => quitterSelection());
  $("#t-chercher").addEventListener("input", (e) => { ui.tq = e.target.value; dessinerTaches(); });
  $("#selection").addEventListener("click", (e) => { const b = e.target.closest("[data-fait]"); if (b && !b.disabled) surSelection(b.dataset.fait); });
  $("#t-points").addEventListener("click", deplierFaites);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") ui.faites = false; });   // repliées à chaque retour dans l'app
  const nom = $("#nom-champ");
  const proposeesNom = completer(nom, { zone: $("#nom-propose"), mot: () => (nomDemande()?.etiquette ? nom.value : null), posees: () => nomDemande()?.etiquette?.posees || [], choisir: (v) => { nom.value = v; $("#nom-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); } });
  $("#nom").addEventListener("submit", () => { const m = nomDemande()?.etiquette && proposeesNom.marquee(); if (m) nom.value = m; }, true);   // OK prend la ligne marquée, comme Entrée
  zone.addEventListener("click", (e) => {
    if (Date.now() < avale) return;
    if (liens.surVocale?.(e)) return;
    const li = e.target.closest(".taches > li[data-id]"), b = e.target.closest("button"); if (!b) return;
    if (li) {
      const id = li.dataset.id;
      if (ui.selection) { if (ui.selection.has(id)) ui.selection.delete(id); else ui.selection.add(id); return dessinerTaches(); }
      if (b.classList.contains("coche") && !li.hasAttribute("data-passee")) cocher(id, li); else ouvrirTache(id, li.hasAttribute("data-finie"));
      return;
    }
    const role = b.dataset.role;
    if (role === "reporter-tout") return reporterTout();
    if (role === "faites") return deplierFaites(); if (role === "rdvs") { deplierRdvs(b.dataset.jour); return dessinerTaches(); }
    if (role === "nouveau-filtre") return ouvrirFiltre(null);
    if (role === "nouveau-projet") return liens.ouvrirProjet?.(null);
    if (role === "menu-projet") return menuProjet(b.dataset.projet);
    if (role === "replier-sommeil") { ui.sommeil = !ui.sommeil; return dessinerTaches(); }
    if (role === "ajouter-jour") return liens.ouvrirAjout?.("tache", { jour: b.dataset.jour });
    if (role === "replier") { const s = monde.sections.get(b.closest("[data-section]").dataset.section); if (s) agir("s.poser", s.id, { replie: !s.replie }); return; }
    if (role === "menu-section") return menuSection(b.closest("[data-section]").dataset.section);
    if (b.dataset.idee) return liens.ouvrirFiche(b.dataset.idee);
    if (b.dataset.pousse) { const k = b.dataset.pousse.indexOf(":"), genre = b.dataset.pousse.slice(0, k), reste = b.dataset.pousse.slice(k + 1); if (ui.tq) { ui.tq = ""; $("#t-chercher").value = ""; } pousser(genre === "etiquette" ? { genre, nom: reste } : reste ? { genre, id: reste } : { genre }); }
  });
  brancherDoigt(zone); brancherProjets(zone); brancherCalendrier(); brancherFiche(); brancherFiltre();
  Object.assign(liens, { ouvrirTache, dessinerTaches, supprimerProjet });
}
