// Les notifications sur cet appareil : les accepter, les arrêter, en envoyer une pour essayer (Réglages), dire quand elles se sont arrêtées
// (une ligne en haut de l'app), et ouvrir la tâche dont on touche la notification. Quand une tâche prévient : rappeler.js et moments.js.
// Sur un iPhone, cela ne marche que dans l'app posée sur l'écran d'accueil, après un toucher (règle d'Apple).
import { monde, relancer, surChangement } from "./base.js";
import { $, $$, dire, fermerFeuilles, liens, ui } from "./ui.js";

const pomme = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const appareil = () => { const u = navigator.userAgent; return /iPhone|iPod/.test(u) ? "iPhone" : /iPad/.test(u) || pomme() ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows|Linux/.test(u) ? "PC" : "Autre"; };
const posee = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const possible = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const voulu = (v) => { try { if (v === undefined) return localStorage.getItem("rappels") === "oui"; if (v) localStorage.setItem("rappels", "oui"); else localStorage.removeItem("rappels"); } catch {} return !!v; };
const octets = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const delai = (p, ms) => Promise.race([p, new Promise((_, non) => setTimeout(() => non(new Error("trop long")), ms))]);
async function demander(chemin, corps) {
  const r = await fetch("/api/rappels" + chemin, corps ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : {});
  if (!r.ok) throw new Error(String(r.status)); return r.json();
}

// etat : regarde, ailleurs (iPhone, hors de l'écran d'accueil), impossible, refuse, eteint, actif, arrete (l'adresse d'envoi est morte)
let etat = "regarde", cle = null, mot = "", echec = false, occupe = false, vuLe = 0, aOuvrir = null;   // vuLe : dernière vérification ; aOuvrir : la tâche d'une notification touchée
const MOTS = {
  ailleurs: "Ouvre l’app depuis l’écran d’accueil de l’iPhone pour les activer.", impossible: "Ce navigateur ne reçoit pas de notifications.",
  arrete: "Les rappels se sont arrêtés sur cet appareil.",
};
const motRefuse = () => (pomme() ? `Notifications refusées. Dans l’app Réglages de l’iPhone : Notifications → ${document.title} → Autoriser les notifications.` : "Notifications refusées. À autoriser dans les réglages du navigateur, pour ce site.");
const dis = (texte, rate = false) => { mot = texte; echec = rate; };
const cause = (e) => (navigator.onLine === false || e instanceof TypeError ? "Pas de réseau." : e?.message === "401" ? "Connexion expirée : ferme l’app et rouvre-la." : "");

function dessiner() {
  const b = $("#rappels-activer"), actif = etat === "actif";
  b.hidden = !(etat === "eteint" || etat === "arrete"); b.disabled = occupe || !cle; b.textContent = etat === "arrete" ? "Réactiver les rappels" : "Activer les rappels";
  $("#rappels-actifs").hidden = !actif; $("#rappels-essai").hidden = !actif; for (const x of ["#rappels-essai", "#rappels-bascule"]) $(x).disabled = occupe;
  const p = $("#rappels-mot"), avant = $(actif ? "#rappels-essai" : "#rappels-note"); if (p.previousElementSibling !== avant) avant.after(p);   // l'explication au-dessus du bouton « Activer » ; la réponse de l'essai sous son bouton
  p.textContent = mot || (etat === "refuse" ? motRefuse() : MOTS[etat] || ""); p.hidden = !p.textContent; p.classList.toggle("echec", !!mot && echec);
  $("#rappels-note").hidden = etat !== "eteint"; alerteRappels(); for (const x of $$(".eteints")) peindre(x); repeindre();
}
// Une ligne en haut de l'app quand les rappels acceptés sur cet appareil n'arrivent plus : arrêtés (à réactiver d'un toucher) ou refusés.
export function alerteRappels() {
  const b = $("#alerte-rappels"), oui = voulu() && (etat === "arrete" || etat === "refuse"); b.hidden = !oui || !$("#alerte").hidden; if (!oui) return;
  $("span", b).textContent = etat === "arrete" ? "Rappels arrêtés" : "Rappels refusés"; $("b", b).textContent = etat === "arrete" ? "Réactiver" : "Voir";
}
// Là où l'on règle un rappel (fiche, dates, ajout, feuille « Rappel »), une ligne dit que cet appareil ne préviendra pas, et le répare d'un
// toucher. `utile` : cette tâche a un rappel. Rien sur un ordinateur qui ne sait pas recevoir de notification.
const ici = () => (!possible() ? (pomme() && !posee() ? "ailleurs" : "impossible") : Notification.permission === "denied" ? "refuse" : !voulu() ? "eteint" : etat === "arrete" || Notification.permission !== "granted" ? "arrete" : "actif");
const DIT = { eteint: ["Notifications éteintes sur cet appareil", "Activer"], arrete: ["Rappels arrêtés sur cet appareil", "Réactiver"], refuse: ["Notifications refusées", "Voir"], ailleurs: ["Rappels : ouvre l’app depuis l’écran d’accueil", ""] };
function peindre(x) {
  const q = ici(), dit = DIT[q]; x.hidden = !x.dataset.utile || !dit; if (x.hidden) return; x.disabled = occupe || !dit[1];
  $("span", x).textContent = echec && mot ? mot : dit[0]; $("b", x).textContent = dit[1]; $("b", x).hidden = !dit[1]; if (!cle && dit[1]) avancer();
}
// Est-ce qu'un rappel sonnera ici ? Les cloches des listes le disent : barrées, sinon. Quand la réponse change, les listes se redessinent.
export const sonneIci = () => ici() === "actif"; let sonnait = null;
function repeindre() { const oui = sonneIci(); if (sonnait !== null && sonnait !== oui && monde.pret) liens.dessiner?.(); sonnait = oui; }
export function eteints(x, utile) { x.dataset.utile = utile ? "oui" : ""; peindre(x); }
let avance = null; const avancer = () => (avance ||= demander("").then((r) => { cle = r.cle; }).catch(() => { avance = null; }));   // la clé, lue d'avance : au toucher, tout va plus vite
async function reparer() {
  if (ici() === "refuse") return liens.ouvrirReglages(); await activer(); if (ici() === "refuse") liens.ouvrirReglages();   // les réglages disent où les autoriser
}
// À l'ouverture de l'app, puis une fois par heure au plus : l'adresse d'envoi de cet appareil est-elle toujours bonne ?
export function veillerRappels() { if (voulu() && Date.now() - vuLe > 3600e3 && !occupe) regarderRappels(); }
const abonnement = async () => { const reg = await navigator.serviceWorker.getRegistration(); return (await reg?.pushManager?.getSubscription()) || null; };

// À l'ouverture des réglages, et au retour dans l'app : où en est cet appareil. La clé est lue d'avance : au toucher, l'iPhone veut la demande tout de suite.
export async function regarderRappels(retour = false) {
  if (!retour) dis(""); vuLe = Date.now(); dessiner();
  if (!possible()) { etat = pomme() && !posee() ? "ailleurs" : "impossible"; return dessiner(); }
  if (Notification.permission === "denied") { dis(""); etat = "refuse"; return dessiner(); }
  try {
    const abo = voulu() ? await abonnement() : null; etat = !voulu() ? "eteint" : abo && Notification.permission === "granted" ? "actif" : "arrete"; dessiner();
    cle = (await demander("")).cle; if (!cle) { dis("Indisponible pour l’instant.", true); return dessiner(); }
    if (abo && etat === "actif" && (await demander("", { abonnement: abo.toJSON(), appareil: appareil() })).etat !== "actif") etat = "arrete";
  } catch (e) { if (etat !== "actif") dis(cause(e) || "Le serveur ne répond pas. Réessaie plus tard.", true); }
  dessiner();
}
async function pendant(f, rate) { if (occupe) return; occupe = true; dis(""); dessiner(); try { await f(); } catch (e) { dis(cause(e) || `${rate} Réessaie. (${/^\d+$/.test(e?.message) ? "code " + e.message : String(e?.name === "Error" ? e.message : e?.name || "erreur").slice(0, 40)})`, true); } finally { occupe = false; dessiner(); } }

const activer = () => pendant(async () => {
  const accord = await Notification.requestPermission();   // d'abord, dans le toucher même
  if (accord === "denied") { etat = "refuse"; return; } if (accord !== "granted") return;
  if (!cle && !(cle = (await demander("")).cle)) throw new Error("clé absente");
  const reg = await delai(navigator.serviceWorker.ready, 10000), vieux = await reg.pushManager.getSubscription(); if (vieux) { await demander("/arret", { endpoint: vieux.endpoint }).catch(() => {}); await vieux.unsubscribe(); }   // une adresse neuve, toujours ; l'ancienne ne sert plus : pas deux notifications
  const abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
  etat = (await demander("", { abonnement: abo.toJSON(), appareil: appareil(), activer: true })).etat; voulu(etat === "actif");
}, "Activation impossible.");
const essayer = () => pendant(async () => {
  const abo = await abonnement(); if (!abo) { etat = "arrete"; return; }
  const r = await demander("/essai", { endpoint: abo.endpoint });
  if (r.etat === "expire" || r.etat === "arrete") etat = "arrete";
  else if (r.etat === "envoye") dis("Notification envoyée.");
  else if (r.etat === "attend") dis("Pas encore partie : nouvel essai dans une minute.");
  else dis(`Envoi impossible. Réessaie. (code ${r.statut})`, true);
}, "Envoi impossible.");
// Arrêter, ou se déconnecter : l'appareil ne reçoit plus rien.
export async function arreterRappels() {
  if (!voulu()) return; voulu(false); const abo = await abonnement().catch(() => null); if (!abo) return;
  await demander("/arret", { endpoint: abo.endpoint }).catch(() => {}); await abo.unsubscribe().catch(() => {});
}

// Une notification touchée ouvre « …/#rappel=numéro&tache=numéro » : l'app ouvre la tâche, et le serveur note le toucher. Sans tâche, c'est un essai.
export function rappelTouche() {
  const m = location.hash.match(/^#rappel=([0-9a-f-]{36})(?:&tache=([0-9a-f-]{36}))?$/); if (!m) return;
  history.replaceState(null, "", location.pathname); demander("/ouvert", { id: m[1] }).catch(() => {});
  if (m[2]) { aOuvrir = m[2]; return void ouvrirLaTache(); }
  if ($("#reglages").open) { dis("Notification reçue."); dessiner(); } else dire("Notification reçue.");   // sous une feuille, la bulle ne se verrait pas
}
// La tâche s'ouvre dès que l'app a relu ce que le téléphone garde. Créée sur un autre appareil, elle arrive du serveur d'abord.
async function ouvrirLaTache() {
  if (!aOuvrir || !monde.pret) return; const id = aOuvrir; aOuvrir = null;
  if (!monde.taches.has(id)) await relancer(true); const t = monde.taches.get(id);
  if (!t || t.etat === "supprimee") return dire(t ? "Tâche supprimée." : monde.horsLigne ? "Pas de réseau." : "Tâche introuvable.");
  const ici = ui.tache === id && $("#tache").open; await fermerFeuilles(ici ? $("#tache") : null);   // chaque feuille garde ce qui y était écrit
  if (!ici) liens.ouvrirTache(id);   // déjà sous les yeux : la fiche reste telle quelle, avec ce qu'on y écrit
}
export function brancherRappels() {
  $("#rappels-activer").addEventListener("click", activer); for (const x of $$(".eteints")) x.addEventListener("click", reparer);
  $("#rappels-essai").addEventListener("click", essayer); surChangement(ouvrirLaTache);
  $("#alerte-rappels").addEventListener("click", async () => {
    if (etat === "refuse") { voulu(false); return liens.ouvrirReglages(); }   // les réglages disent où les autoriser
    if (!cle) return liens.ouvrirReglages(); await activer(); if (etat === "actif") dire("Rappels réactivés."); else if (mot || etat === "refuse") { const [m, e] = [mot, echec]; liens.ouvrirReglages(); dis(m, e); dessiner(); }
  });
  $("#rappels-bascule").addEventListener("click", () => pendant(async () => { await arreterRappels(); etat = "eteint"; }, "Arrêt impossible."));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible" || occupe) return; if ($("#reglages").open) regarderRappels(true); else veillerRappels(); });   // revenu des réglages de l'iPhone, ou après l'essai
  navigator.serviceWorker?.addEventListener("message", (e) => { const a = e.data?.adresse; if (typeof a === "string" && a.startsWith(location.origin + "/#")) location.hash = new URL(a).hash; });   // l'app était déjà ouverte
}
