// Voir arriver les changements faits ailleurs (une IA, un autre appareil) pendant que l'app est à l'écran. Une question minuscule revient :
// « quelque chose a changé ? ». Toutes les 3 secondes pendant la minute qui suit un toucher ou un changement, puis de moins en moins
// souvent, jusqu'à 10 secondes. Rien quand l'app est cachée. Tout n'est relu que si la réponse est oui, et jamais pendant qu'un doigt
// est posé, qu'une liste défile ou qu'une ligne s'anime. Ce qui s'écrit est protégé par chaque écran (majFiche, reprendreTextes).
import { monde, rafraichir, regarder, relancer } from "./base.js";

export const VIF = 3000, LENT = 10000, ELAN = 60e3;
export const suivant = (delai, calmeDepuis) => (calmeDepuis < ELAN ? VIF : Math.min(LENT, Math.round(delai * 1.25)));
const gestes = new Set(); export const surGeste = (f) => gestes.add(f);   // chaque écran dit s'il est en plein geste ou en pleine animation
let doigts = 0, pose = 0, defile = 0, bouge = Date.now(), minuterie = 0, delai = VIF, tour = null;
const visible = () => document.visibilityState === "visible";
const occupe = () => (doigts && Date.now() - pose < 20e3) || Date.now() - defile < 250 || [...gestes].some((f) => f());   // un doigt dont la fin s'est perdue ne bloque pas pour toujours
const libre = async () => { while (occupe()) await new Promise((ok) => setTimeout(ok, 120)); };

const planifier = (ms) => { clearTimeout(minuterie); if (visible()) minuterie = setTimeout(veiller, ms); };
function veiller() {
  if (!visible() || tour) return tour; clearTimeout(minuterie);
  return (tour = (async () => {
    if (!monde.pret || !monde.session || navigator.onLine === false) return;
    if ((await regarder()) !== "oui") return; if (monde.horsLigne) return relancer(true);   // le réseau est revenu : ce qui attendait part aussi
    await libre(); if (visible() && (await rafraichir(libre))) bouge = Date.now();
  })().catch(() => {}).finally(() => { tour = null; delai = suivant(delai, Date.now() - bouge); planifier(delai); }));
}
// Un toucher après un moment de calme : on redemande tout de suite, puis au rythme vif.
function toucher() { const calme = Date.now() - bouge > ELAN; bouge = Date.now(); if (calme && delai > VIF) { delai = VIF; planifier(200); } }

export function brancherVeille() {
  const o = { capture: true, passive: true };
  // La fin d'un toucher s'écoute sur ce qu'il touchait : redessiné entre-temps, l'élément a quitté la page et la page ne l'entend plus.
  const fin = (e) => { doigts = e.touches.length; };
  document.addEventListener("touchstart", (e) => { doigts = e.touches.length; pose = Date.now(); toucher(); for (const n of ["touchend", "touchcancel"]) e.target.addEventListener(n, fin, { passive: true, once: true }); }, o);
  document.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") { doigts = 1; pose = Date.now(); } toucher(); }, o);
  document.addEventListener("pointermove", (e) => { if (doigts) pose = Date.now(); if (e.pointerType !== "touch" && doigts && !e.buttons) doigts = 0; }, o);
  for (const n of ["pointerup", "pointercancel"]) document.addEventListener(n, (e) => { if (e.pointerType !== "touch") doigts = 0; }, o);
  document.addEventListener("keydown", toucher, o); document.addEventListener("scroll", () => { defile = Date.now(); }, o);
  const revenir = () => { if (!visible()) return clearTimeout(minuterie); bouge = Date.now(); delai = VIF; veiller(); };
  document.addEventListener("visibilitychange", revenir); addEventListener("focus", revenir); addEventListener("online", revenir); planifier(VIF);
}
