// Le rouleau de Discover, sans écran : où se place chaque idée sur le cylindre, les points de droite, et la recherche. Fonctions pures,
// essayées par test/rouleau.test.mjs ; discover.js les dessine.
export const borner = (x, a, b) => Math.max(a, Math.min(b, x));
export const modulo = (a, n) => ((a % n) + n) % n;
export const RECUL = 760;          // la distance de l'œil au rouleau, en pixels (`perspective` dans style.css)
export const CRAN = 38;            // l'angle entre deux idées courtes, en degrés
const RAD = Math.PI / 180, ESSAIS = Array.from({ length: 11 }, (_, k) => k / 10);

// Où l'œil voit le bord d'une idée de hauteur h, posée à l'angle a sur un cylindre de rayon R (sens : -1 son haut, 1 son bas).
export function bord(a, h, R, sens) {
  const r = a * RAD, y = R * Math.sin(r) + sens * h / 2 * Math.cos(r), z = R * (Math.cos(r) - 1) - sens * h / 2 * Math.sin(r);
  return (y * RECUL) / (RECUL - z);
}
// `loin` : la distance au centre, en idées. En s'éloignant, une idée longue se replie sur deux lignes (0 : entière, 1 : repliée) et pâlit :
// la voisine se devine sans attirer l'œil. Tout près du centre, rien ne bouge.
export const VOISINE = 0.2;
export const repli = (loin) => borner((loin - 0.12) / 0.7, 0, 1);
export const clarte = (loin) => (loin < 1 ? 1 - (1 - VOISINE) * borner(loin / 0.85, 0, 1) : VOISINE * borner(1 - (loin - 1) * 0.6, 0.3, 1));
// L'angle entre deux idées qui se suivent, A puis B : [quand A est au centre, quand B y est], et entre les deux il glisse de l'un à l'autre.
// Assez grand pour qu'elles ne se touchent jamais. hA, hB : leurs hauteurs entières ; pA, pB : repliées. À 88°, la voisine est derrière le
// rouleau : une idée très longue occupe l'écran seule, mais se voit, repliée, quand l'autre est au centre.
export function cran(hA, hB, R, pA = hA, pB = hB, vide = 22) {
  const haute = (h, p, loin) => h + (p - h) * repli(loin), c = [CRAN, CRAN];
  const libre = (t) => { const a = c[0] + (c[1] - c[0]) * t; return Math.max(1 - t, t) * a >= 86 || bord((1 - t) * a, haute(hB, pB, 1 - t), R, -1) - bord(-t * a, haute(hA, pA, t), R, 1) >= vide; };
  for (const [t, k] of [[0, 0], [1, 1]]) while (c[k] < 88 && !libre(t)) c[k] += 2;
  for (let t; (t = ESSAIS.find((x) => !libre(x) && (c[0] < 88 || c[1] < 88))) !== undefined; ) { const k = (t <= 0.5 && c[0] < 88) || c[1] >= 88 ? 0 : 1; c[k] = Math.min(88, c[k] + 2); }
  return c;
}
// L'angle où se trouve la position `place` (un entier) quand le rouleau en est à `cur`. À partir de trois idées, il tourne en boucle.
export function graduer(hauteurs, R, repliees = hauteurs) {
  const n = hauteurs.length, boucle = n > 2, c = hauteurs.map((h, i) => (boucle || i < n - 1 ? cran(h, hauteurs[(i + 1) % n], R, repliees[i], repliees[(i + 1) % n]) : [CRAN, CRAN]));
  return (place, cur) => {
    if (!n) return 0; const f = Math.floor(cur), pas = (j) => { const [a, b] = boucle || (j >= 0 && j < n - 1) ? c[modulo(j, n)] : [CRAN, CRAN]; return a + (b - a) * borner(cur - j, 0, 1); };
    let angle = -(cur - f) * pas(f); for (let j = f; j < place; j++) angle += pas(j); for (let j = f - 1; j >= place; j--) angle -= pas(j); return angle;
  };
}
// L'écart entre l'idée i et le centre, en idées. En boucle, par le chemin le plus court.
export const distance = (i, cur, n) => (n > 2 ? modulo(i - cur + n / 2, n) - n / 2 : i - cur);
// Sept points au plus ; ceux du bord rétrécissent quand il en reste d'autres derrière.
export function points(k, total) {
  if (total < 2) return []; const v = Math.min(total, 7), d = borner(k - 3, 0, total - v);
  return Array.from({ length: v }, (_, i) => (i + d === k ? "la" : (i === 0 && d > 0) || (i === v - 1 && d + v < total) ? "petit" : ""));
}

export const insecable = (t) => t.replace(/ (?=[:;!?»])/g, "\u00a0").replace(/« /g, "«\u00a0");   // un « : » ne passe jamais seul à la ligne

// --- Chercher : ni les accents ni les majuscules ne comptent, chaque mot tapé doit s'y trouver. ---
function plat(t) {   // le texte à plat, et pour chaque lettre sa place dans le vrai texte
  let s = ""; const ou = [];
  for (let i = 0; i < t.length; i++) for (const x of t[i].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[’ʼ]/g, "'").replace(/\s/g, " ")) { s += x; ou.push(i); }
  return { s, ou };
}
// Rend null si l'idée ne convient pas, sinon les passages trouvés dans son texte : [[début, fin], …]. `autour` : le nom de son projet.
export function trouver(texte, demande, autour = "") {
  const mots = plat(demande).s.split(" ").filter(Boolean); if (!mots.length) return [];
  const t = plat(texte), a = plat(autour).s, l = [], tout = mots.join(" "), e = t.s.indexOf(tout); if (e >= 0) return [[t.ou[e], t.ou[e + tout.length - 1] + 1]];   // tels quels, à la suite
  for (const m of mots) { const debut = (" " + t.s).indexOf(" " + m), k = debut >= 0 ? debut : t.s.indexOf(m); if (k >= 0) l.push([t.ou[k], t.ou[k + m.length - 1] + 1]); else if (!a.includes(m)) return null; }
  l.sort((x, y) => x[0] - y[0]); const r = [];
  for (const [d, f] of l) { const p = r[r.length - 1]; if (p && d <= p[1]) p[1] = Math.max(p[1], f); else r.push([d, f]); }
  return r;
}
// Un texte long commence un peu avant le premier mot trouvé : [morceau, trouvé ?], … dans l'ordre.
export function morceaux(texte, passages) {
  let d = 0; const l = [];
  if (passages.length && passages[0][0] > 80) { const e = texte.lastIndexOf(" ", passages[0][0] - 30); d = e > 0 ? e + 1 : passages[0][0]; l.push(["… ", false]); }
  for (const [a, b] of passages) { if (a > d) l.push([texte.slice(d, a), false]); l.push([texte.slice(a, b), true]); d = b; }
  if (d < texte.length) l.push([texte.slice(d), false]); return l;
}
// « vendredi 1 janvier » s'écrit « vendredi 1er janvier ».
export const premier = (date) => date.replace(/(^|\s)1(?=\s)/, "$11er");
