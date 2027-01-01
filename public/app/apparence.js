// L'apparence, posée avant le premier dessin (script lu dans l'en-tête de la page, avant les styles) : le mode (automatique, clair, noir) et
// l'icône choisie, d'après ce que ce téléphone a gardé. Aucun éclair de l'autre mode à l'ouverture, même sans réseau. main.js rappelle
// poser() dès que les réglages du compte disent autre chose. Automatique : suit l'iPhone, même s'il change pendant que l'app est ouverte.
(() => {
  // Les icônes [nom de code, nom dit, image, manifeste], la première est celle d'office : ligne écrite par `npm run version` (marque.json).
  const ICONES = [["rond-coche","Rond coché","/icone-rond-coche-180-c6260496.png","/manifeste-rond-coche-d19736d9.webmanifest"],["blanc-liste","Liste, fond clair","/icone-blanc-liste-180-4bcd61ef.png","/manifeste-blanc-liste-11361ed5.webmanifest"],["blanc-rond","Coche, fond clair","/icone-blanc-rond-180-d0c4a444.png","/manifeste-blanc-rond-c8723527.webmanifest"],["noir-rond","Coche, fond noir","/icone-noir-rond-180-6d5eec30.png","/manifeste-noir-rond-9a739277.webmanifest"],["noir-liste","Liste, fond noir","/icone-noir-liste-180-abc8f48e.png","/manifeste-noir-liste-aa401b2d.webmanifest"]];
  const FOND = { clair: "#fafafa", sombre: "#000000" };   // les mêmes que dans style.css et couleur.js (un essai le vérifie)
  const racine = document.documentElement, claire = matchMedia("(prefers-color-scheme: light)"), tous = (s) => document.head.querySelectorAll(s);
  const garde = (cle, v) => { try { if (v === undefined) return localStorage.getItem(cle); localStorage.setItem(cle, v); } catch {} return null; };
  const bonMode = (v) => (v === "clair" || v === "sombre" ? v : "auto"), bonneIcone = (v) => ICONES.find((i) => i[0] === v) || ICONES[0];
  let mode = bonMode(garde("mode")), icone = bonneIcone(garde("icone"));
  function teinter() {
    const m = mode === "auto" ? (claire.matches ? "clair" : "sombre") : mode; if (racine.dataset.mode === m) return;
    racine.dataset.mode = m;
    for (const x of tous('meta[name="theme-color"]')) x.content = FOND[m];
    for (const x of tous('meta[name="color-scheme"]')) x.content = m === "clair" ? "light" : "dark";
  }
  // L'onglet, l'icône et le nom que Safari propose pour l'écran d'accueil. Un lien remplacé en entier : certains navigateurs ne relisent pas une adresse changée sur place.
  function iconer() {
    for (const [s, adresse] of [['link[rel="icon"]', icone[2]], ['link[rel="apple-touch-icon"]', icone[2]], ['link[rel="manifest"]', icone[3]]]) for (const x of tous(s)) if (x.getAttribute("href") !== adresse) { const n = x.cloneNode(); n.setAttribute("href", adresse); x.replaceWith(n); }
  }
  claire.addEventListener("change", teinter);
  window.apparence = {
    get mode() { return mode; }, get icone() { return icone[0]; }, icones: ICONES,
    poser(m, i) {   // garde le choix pour la prochaine ouverture, et l'applique tout de suite
      m = bonMode(m); i = bonneIcone(i);
      if (m !== mode) { mode = m; garde("mode", m); teinter(); } if (i !== icone) { icone = i; garde("icone", i[0]); iconer(); }
    },
  };
  teinter(); iconer();
})();
