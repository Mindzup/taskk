// Réglages : s'il existe une version plus récente, une ligne en haut avec la phrase à dire à son IA. Le numéro écrit tout en bas est celui du
// code chargé sur l'appareil (NUMERO, dans main.js) : un téléphone pas encore à jour montre l'ancien.
// Rien d'autre ne le signale, et rien ne se met à jour d'ici. Le serveur demande à GitHub, pas l'app : src/version.js.
import { monde, surChangement } from "./base.js";
import { $, tenir } from "./ui.js";

const courte = (v) => v.replace(/^(\d+\.\d+)\.0$/, "$1");   // « 6.5 », mais « 6.5.1 »
let demandee = false, enCours = false;
export async function demanderVersion() {
  if (enCours || !monde.session) return; enCours = true;
  try {
    const r = await fetch("/api/version"), d = r.ok && (await r.json()); if (!d) return;
    $("#reglage-version").hidden = !d.neuve; if (d.neuve) $("#version-neuve").textContent = `Version ${courte(d.neuve)} disponible`; tenir($("#reglages"));
  } catch {} finally { enCours = false; }   // pas de réseau : ce qui était écrit reste
}
async function copier() {
  const b = $("#version-copier"), p = $("#version-phrase"), dit = "Copier la phrase pour mon IA";
  try { await navigator.clipboard.writeText(p.textContent); b.textContent = "Copié"; setTimeout(() => { b.textContent = dit; }, 2500); } catch { getSelection().selectAllChildren(p); }   // refusé par le navigateur : la phrase est choisie, prête à copier
}
export function brancherVersion() {
  $("#version-copier").addEventListener("click", copier);
  surChangement(() => { if (!demandee && monde.lu) { demandee = true; demanderVersion(); } });   // dès l'ouverture de l'app : l'avis est déjà là quand on ouvre les Réglages
}
