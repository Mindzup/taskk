// Baisser une feuille en la tirant vers le bas, comme dans une app d'iPhone. On la prend par son en-tête (la poignée), ou par son contenu
// quand il est déjà tout en haut ; elle suit le doigt et le voile s'éclaircit. Lâchée assez bas ou assez vite, elle se ferme comme
// par OK ; sinon elle revient. Le reste du temps, rien ne change : le contenu défile, les boutons se touchent, le texte se sélectionne.
const PRISE = 8;            // le doigt a bougé d'autant avant que la feuille le suive : un toucher qui tremble reste un toucher
const LOIN = 140, PART = 0.3;                // assez bas : en pixels, ou en part de la hauteur de la feuille
const ELAN = { tete: [0.4, 16], contenu: [0.8, 60] };   // assez vite : pixels par milliseconde, et chemin déjà fait ; par le contenu, un petit geste vif ne ferme rien
const BORD = 14;            // le bord de l'écran reste à l'iPhone
const APPUI = 350;          // un doigt resté posé sélectionne du texte : il ne tire pas la feuille

// Tout ce qui défile entre l'élément touché et la feuille est-il en haut ?
function enHaut(el, d) {
  for (let x = el; x && x !== d.parentElement; x = x.parentElement) if (x.scrollTop > 0) return false;
  return true;
}
const horsFeuille = (d, x, y) => { const b = d.getBoundingClientRect(); return x < b.left || x > b.right || y < b.top || y > b.bottom; };

// `libre` : faux sur un grand écran, où une fenêtre ne se baisse pas. `fermer` : ce que fait la feuille une fois baissée. `calme` : « Réduire les animations » est demandé.
export function tirer(d, { fermer, calme, libre = () => true }) {
  let g = null, vu = null, avale = 0, minuterie = 0;
  const s = d.style;
  const propre = () => { clearTimeout(minuterie); s.transform = s.transition = ""; s.removeProperty("--clair"); delete d.dataset.tire; };
  function prendre(cible, x, y, souris) {
    if (g || !libre() || !d.open || d.dataset.tire === "part" || d.classList.contains("sort") || horsFeuille(d, x, y)) return;
    const tete = !!cible.closest?.(".tete-feuille"); if (souris && !tete) return;
    if (!tete) {
      const actif = document.activeElement; if (cible === actif && /INPUT|TEXTAREA/.test(cible.tagName)) return;   // le doigt place le curseur
      if (!enHaut(cible, d) || (getSelection()?.isCollapsed === false && getSelection().toString())) return;
    }
    if (!souris && (x < BORD || x > innerWidth - BORD)) return;
    g = { x, y, t: performance.now(), tete, suit: false, dy: 0, traces: [] };
  }
  // Rend vrai quand la feuille suit le doigt : le geste n'appartient plus au défilement.
  function suivre(x, y) {
    if (!g) return false; const dx = x - g.x, dy = y - g.y, t = performance.now();
    if (!g.suit) {
      if (dy < -PRISE || (Math.abs(dx) > PRISE && Math.abs(dx) > dy)) { g = null; return false; }   // il fait défiler, ou il glisse de côté
      if (!g.tete && t - g.t > APPUI) { g = null; return false; }
      if (dy < PRISE) return false;
      g.suit = true; g.h = d.offsetHeight; clearTimeout(minuterie); d.dataset.posee = ""; d.dataset.tire = "suit"; s.transition = "none";
    }
    g.dy = Math.max(0, dy - PRISE); g.traces.push([t, y]); while (g.traces.length > 2 && t - g.traces[0][0] > 90) g.traces.shift();
    s.transform = `translateY(${g.dy.toFixed(1)}px)`; s.setProperty("--clair", String(Math.max(0, 1 - g.dy / g.h).toFixed(3)));
    return true;
  }
  function lacher(annule) {
    const p = g; g = null; if (!p?.suit) return; avale = Date.now() + 350;
    const [t0, y0] = p.traces[0], [t1, y1] = p.traces[p.traces.length - 1], arrete = performance.now() - t1 > 90, v = arrete || t1 === t0 ? 0 : (y1 - y0) / (t1 - t0), [vite, chemin] = p.tete ? ELAN.tete : ELAN.contenu;
    const oui = !annule && ((p.dy > Math.min(LOIN, p.h * PART) && v > -0.1) || (v > vite && p.dy > chemin));   // un doigt qui remonte au dernier moment change d'avis
    if (!oui) {
      if (calme()) return propre();
      d.dataset.tire = "revient"; s.transition = "transform .3s var(--sortie)"; s.transform = "translateY(0)"; s.setProperty("--clair", "1");
      minuterie = setTimeout(propre, 320); return;
    }
    // Comme OK : le clavier se referme et ce qui est écrit dans un champ est pris, puis la feuille s'en va, puis elle enregistre.
    const actif = document.activeElement; if (d.contains(actif)) actif.blur();
    const fin = () => { fermer(); if (d.open) d.close(); };
    if (calme()) return fin();
    const reste = Math.max(0, Math.max(innerHeight, document.documentElement.offsetHeight) - (d.getBoundingClientRect().top - p.dy)), duree = Math.round(Math.max(120, Math.min(240, (reste - p.dy) / Math.max(v, 1.6))));
    d.dataset.tire = "part"; s.transition = `transform ${duree}ms cubic-bezier(.3, .4, .5, 1)`; s.transform = `translateY(${Math.round(reste)}px)`; s.setProperty("--clair", "0");
    minuterie = setTimeout(fin, duree + 10);
  }

  // Au doigt. L'élément touché peut être redessiné en route (une synchronisation arrive) : ses événements ne remontent plus, on l'écoute aussi.
  const bouge = (e) => { if (e === vu) return; vu = e; if (e.touches.length > 1) return g?.suit ? undefined : void (g = null); const t = e.touches[0]; if (suivre(t.clientX, t.clientY) && e.cancelable) e.preventDefault(); };
  const leve = (e) => { if (e === vu) return; vu = e; const suivait = g?.suit; lacher(e.type === "touchcancel"); if (suivait && e.cancelable) e.preventDefault(); };
  d.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) return; const t = e.touches[0], el = e.target; prendre(el, t.clientX, t.clientY, false); if (!g || el === d) return;
    const fini = (x) => { leve(x); el.removeEventListener("touchmove", bouge); el.removeEventListener("touchend", fini); el.removeEventListener("touchcancel", fini); };
    el.addEventListener("touchmove", bouge, { passive: false }); el.addEventListener("touchend", fini); el.addEventListener("touchcancel", fini);
  }, { passive: true });
  d.addEventListener("touchmove", bouge, { passive: false }); d.addEventListener("touchend", leve); d.addEventListener("touchcancel", leve);
  // À la souris, par l'en-tête seulement.
  d.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) prendre(e.target, e.clientX, e.clientY, true); });
  addEventListener("pointermove", (e) => { if (g && e.pointerType === "mouse" && suivre(e.clientX, e.clientY)) getSelection()?.removeAllRanges(); });
  addEventListener("pointerup", (e) => { if (g && e.pointerType === "mouse") lacher(false); });
  // Le bouton sous le doigt ne se déclenche pas quand on lâche la feuille.
  d.addEventListener("click", (e) => { if (Date.now() < avale) { e.preventDefault(); e.stopPropagation(); } }, true);
  d.addEventListener("close", () => { g = null; propre(); delete d.dataset.posee; });
  return propre;   // remet la feuille à sa place (elle se rouvre pendant qu'elle partait)
}
