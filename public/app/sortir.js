// Se déconnecter : l'appareil oublie tout, et le serveur lui retire sa connexion. D'abord le serveur : sans réseau, rien n'est effacé et l'app le dit,
// sinon elle s'ouvrirait de nouveau toute seule au retour du réseau. Ce qui n'est pas encore parti (un changement, une image, une dictée, un
// texte commencé) ne se perd jamais en silence : l'app le dit, demande, et le garde sur l'appareil jusqu'à la prochaine connexion.
import { $, liens, montrer, tenir } from "./ui.js";
import { visee, sorte } from "./regles.js";
import { ecrit, monde, oublier, prise, relancer } from "./base.js";
import { arreterRappels, regarderRappels, sonneIci } from "./rappels.js";
import { garderTextes } from "./vues-taches.js";

const BROUILLONS = ["brouillon", "brouillon-mode", "brouillon-suite", "preparees"], auPlus = (ms, p) => Promise.race([p.catch(() => {}), new Promise((ok) => setTimeout(ok, ms))]);
const compte = (n, un, des) => (n ? [`${n} ${n > 1 ? des : un}`] : []);
function commence() { try { const s = JSON.parse(localStorage.getItem("brouillon-suite") || "{}"); return !!(localStorage.getItem("brouillon")?.trim() || s?.note?.trim() || localStorage.getItem("preparees")); } catch { return false; } }
async function reste() {
  return [...compte(new Set(monde.gestes.filter((g) => sorte(g) !== "image" || g.type !== "i.poser").map(visee)).size, "changement", "changements"), ...compte(await prise.restent().catch(() => 0), "image", "images"),
    ...compte(monde.audios.length, "dictée", "dictées"), ...(commence() ? ["1 texte commencé"] : [])].join(", ");
}
const SANS = "Pas de réseau : tu es encore connecté. Réessaie plus tard."; let demande = false;
// Les autres onglets sortent aussi : sinon l'un d'eux réécrirait sur l'appareil ce qu'il lit encore. Ce qu'on y écrivait est rangé d'abord.
const canal = typeof BroadcastChannel === "function" ? new BroadcastChannel("idees-sortie") : null;
if (canal) canal.onmessage = async () => { await ranger().catch(() => {}); monde.session = false; await oublier().catch(() => {}); location.replace("/connexion"); };
const ranger = () => Promise.all([garderTextes(), liens.garderTexte?.()].filter(Boolean).map(ecrit));
function dire(texte, encore = false) { const mot = $("#sortir-mot"); demande = encore; mot.textContent = texte; mot.hidden = !texte; $("#synchro").hidden = !!texte; $("#sortir button").textContent = encore ? "Se déconnecter quand même" : "Se déconnecter"; if (texte) { tenir($("#reglages")); montrer($("#sortir button")); } }
async function sortir() {
  await ranger();
  await auPlus(8000, relancer(true)); if (monde.session && monde.horsLigne) return dire(SANS);   // les derniers changements partent avant
  const l = await reste(); if (l && !demande) return dire(`Pas encore envoyé : ${l}. Tout reste sur cet appareil jusqu’à ta prochaine connexion.`, true);
  const sonnait = sonneIci(); await auPlus(4000, arreterRappels());
  if (monde.session) { const r = await fetch("/deconnexion", { method: "POST" }).catch(() => null); if (!r || (!r.ok && r.status !== 401)) { if (sonnait) regarderRappels(); return dire(sonnait ? "Pas de réseau : tu es encore connecté, mais les rappels sont éteints ici. Réactive-les plus haut, ou réessaie." : SANS); } }
  monde.session = false; await oublier(); canal?.postMessage("sorti");
  if (!l) { for (const z of document.querySelectorAll("#champ, #champ-note")) z.value = ""; try { for (const k of BROUILLONS) localStorage.removeItem(k); } catch {} }
  // L'app gardée pour s'ouvrir sans réseau part aussi ; elle se réinstalle à la prochaine connexion.
  try { for (const k of await caches.keys()) await caches.delete(k); await (await navigator.serviceWorker?.getRegistration())?.unregister(); } catch {}
  location.replace("/connexion");
}
export function brancherSortie() {
  $("#sortir").addEventListener("submit", async (e) => { e.preventDefault(); const b = $("#sortir button"); if (b.disabled) return; b.disabled = true; $("#sortir-mot").hidden = true; try { await sortir(); } finally { b.disabled = false; } });
  $("#reglages").addEventListener("close", () => dire(""));
  addEventListener("pageshow", (e) => { if (e.persisted && !monde.session) location.reload(); });   // « Retour » après être sorti : la page gardée en mémoire ne se montre pas
}
