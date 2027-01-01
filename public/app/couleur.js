// Les réglages du compte. La couleur d'accent : ce qui presse (retard, priorité 1, rangée de points du jour, enregistrement). Elle se choisit dans les réglages.
// Règles pures, les mêmes sur le téléphone et le serveur. Une couleur est le nom d'une pastille (« rouge ») ou une couleur libre (« #rrggbb »).
// Chacune a deux teintes : une pour le fond noir, une pour le fond clair. Toutes deux tiennent au moins 4,5:1 sur leur fond (petit texte
// lisible) ; une couleur libre trop pâle ou trop foncée est éclaircie ou foncée, sans changer de teinte, jusqu'à ce seuil.
import { fuseauValide, nomSur } from "./fuseau.js";
import { iconeValide } from "./icones.js";
import { rappelsPropres } from "./taches.js";

export const FOND_SOMBRE = "#000000", FOND_CLAIR = "#fafafa", SEUIL = 4.5;
export const ID_REGLAGES = "00000000-0000-4000-8000-000000000001";   // le numéro de la ligne des réglages du compte (une seule)

// --- sRGB ↔ OKLCH (Björn Ottosson) ---
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const rvb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
export const hexValide = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
export function versOklch(hex) {
  const [r, g, b] = rvb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b2 = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, b2), (Math.atan2(b2, a) * 180) / Math.PI];
}
function lineaire(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
// Une couleur que l'écran ne sait pas montrer garde sa clarté et sa teinte ; seule sa vivacité baisse.
export function versHex(L, C, h) {
  const dans = (c) => lineaire(L, c, h).every((v) => v >= -0.0005 && v <= 1.0005);
  let c = C; if (!dans(c)) { let bas = 0, haut = C; for (let k = 0; k < 24; k++) { c = (bas + haut) / 2; if (dans(c)) bas = c; else haut = c; } c = bas; }
  return "#" + lineaire(Math.min(1, Math.max(0, L)), c, h).map((v) => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, "0")).join("");
}
// --- Contraste (WCAG) ---
export const luminance = (hex) => { const [r, g, b] = rvb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// La couleur la plus proche de celle demandée qui se lit sur ce fond : on ne touche qu'à sa clarté.
export function lisible(hex, fond, seuil = SEUIL) {
  if (contraste(hex, fond) >= seuil) return hex.toLowerCase();
  const [L, C, h] = versOklch(hex), vers = luminance(fond) < 0.18 ? 1 : 0; let pres = L, loin = vers;
  for (let k = 0; k < 24; k++) { const milieu = (pres + loin) / 2; if (contraste(versHex(milieu, C, h), fond) >= seuil) loin = milieu; else pres = milieu; }
  return versHex(loin, C, h);
}

// --- Les pastilles : sept couleurs de même tenue, le rouge de Matrice d'abord. [nom de code, nom dit, clarté, vivacité, teinte, et si besoin la
// couleur dont part la teinte du mode clair] : le rouge de l'icône claire, et un jaune un peu plus chaud, qui foncé resterait kaki. ---
export const COULEURS = [["rouge", "Rouge", 0.66, 0.23, 28, "#f01f2e"], ["orange", "Orange", 0.74, 0.17, 55], ["jaune", "Jaune", 0.84, 0.16, 92, versHex(0.6, 0.16, 82)], ["vert", "Vert", 0.76, 0.19, 148], ["bleu", "Bleu", 0.7, 0.16, 250], ["violet", "Violet", 0.68, 0.2, 300], ["rose", "Rose", 0.72, 0.2, 352]]
  .map(([id, nom, L, C, h, clair]) => ({ id, nom, hex: versHex(L, C, h), clair: clair || versHex(L, C, h) }));
export const DEFAUT = "rouge";
export const couleurValide = (v) => COULEURS.some((c) => c.id === v) || hexValide(v);
export const hexDe = (v) => (hexValide(v) ? v.toLowerCase() : (COULEURS.find((c) => c.id === v) || COULEURS[0]).hex);
// Les deux teintes d'une couleur : { sombre, clair }.
export function teintes(v) { const hex = hexDe(v); return { sombre: lisible(hex, FOND_SOMBRE), clair: lisible(COULEURS.find((c) => c.hex === hex)?.clair || hex, FOND_CLAIR) }; }

// --- L'apparence : automatique (suit l'appareil), claire ou noire. Rien = automatique. ---
export const modeValide = (v) => v === "auto" || v === "clair" || v === "sombre";

// --- Le geste « r.poser » : { sur: ID_REGLAGES, couleur, rappels, icone, mode, fuseau, agenda : ce qui change }. Ce qui n'est pas dit ne bouge pas (un vieux
// téléphone n'envoie que la couleur). `rappels` : le rappel par défaut des tâches qui ont une heure (null = à l'heure). `icone` : l'une de
// icones.js (null = celle d'office). `fuseau` : un nom comme « Asia/Dubai » (fuseau.js). `agenda` : « auj » ou « cache », les
// rendez-vous de Google Agenda dans Aujourd'hui. Rend les réglages d'après, ou undefined. ---
export function appliquerReglage(reglages, op) {
  if (op.type !== "r.poser" || op.sur !== ID_REGLAGES) return undefined; 
  const avant = { couleur: null, rappels: null, icone: null, mode: null, fuseau: null, agenda: null, ...reglages }, s = { id: ID_REGLAGES, couleur: avant.couleur, rappels: avant.rappels, icone: avant.icone, mode: avant.mode, fuseau: avant.fuseau, agenda: avant.agenda };
  if (couleurValide(op.couleur)) s.couleur = hexValide(op.couleur) ? op.couleur.toLowerCase() : op.couleur;
  if ("rappels" in op) s.rappels = op.rappels === null ? null : rappelsPropres(op.rappels)?.filter((r) => typeof r === "number") ?? s.rappels;
  if (iconeValide(op.icone)) s.icone = op.icone; if (modeValide(op.mode)) s.mode = op.mode; if (fuseauValide(op.fuseau)) s.fuseau = nomSur(op.fuseau); if (op.agenda === "auj" || op.agenda === "cache") s.agenda = op.agenda;
  return s.couleur === avant.couleur && s.icone === avant.icone && s.mode === avant.mode && s.fuseau === avant.fuseau && s.agenda === avant.agenda && JSON.stringify(s.rappels) === JSON.stringify(avant.rappels) ? undefined : s;
}
