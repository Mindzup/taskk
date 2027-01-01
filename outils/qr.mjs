// Un QR code, sans bibliothèque (norme ISO 18004, octets, correction M, versions 1 à 10 : jusqu'à 213 caractères).
// qr(texte) → une grille de vrai/faux ; enSvg(grille) → l'image.
const PAR_BLOC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const REPERES = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const bitsDe = (v) => { let n = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; } return n; };

// Le corps à 256 éléments et la correction de Reed-Solomon.
const fois = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function diviseur(n) { const r = Array(n).fill(0); r[n - 1] = 1; let racine = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = fois(r[j], racine); if (j + 1 < n) r[j] ^= r[j + 1]; } racine = fois(racine, 2); } return r; }
function reste(octets, div) { const r = div.map(() => 0); for (const o of octets) { const f = o ^ r.shift(); r.push(0); div.forEach((c, i) => (r[i] ^= fois(c, f))); } return r; }

export function qr(texte) {
  const octets = [...new TextEncoder().encode(texte)];
  let v = 1; while (v <= 10 && octets.length > Math.floor(bitsDe(v) / 8) - PAR_BLOC[v] * BLOCS[v] - (v > 9 ? 3 : 2)) v++; if (v > 10) throw new Error("adresse trop longue pour un QR code");
  const tous = Math.floor(bitsDe(v) / 8), place = tous - PAR_BLOC[v] * BLOCS[v], bits = [], mettre = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
  mettre(4, 4); mettre(octets.length, v > 9 ? 16 : 8); for (const o of octets) mettre(o, 8); mettre(0, Math.min(4, place * 8 - bits.length)); mettre(0, (8 - (bits.length % 8)) % 8);
  const mots = []; for (let i = 0; i < bits.length; i += 8) mots.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0)); for (let p = 0xec; mots.length < place; p ^= 0xec ^ 0x11) mots.push(p);
  // Les blocs, entrelacés avec leur correction.
  const nb = BLOCS[v], courts = nb - (tous % nb), taille = Math.floor(tous / nb), div = diviseur(PAR_BLOC[v]), blocs = []; for (let i = 0, k = 0; i < nb; i++) { const d = mots.slice(k, k + taille - PAR_BLOC[v] + (i < courts ? 0 : 1)); k += d.length; blocs.push({ d, c: reste(d, div) }); }
  const suite = []; for (let i = 0; i <= taille; i++) for (const b of blocs) if (i < b.d.length) suite.push(b.d[i]); for (let i = 0; i < PAR_BLOC[v]; i++) for (const b of blocs) suite.push(b.c[i]);

  const n = v * 4 + 17, g = Array.from({ length: n }, () => Array(n).fill(false)), fixe = Array.from({ length: n }, () => Array(n).fill(false)), poser = (x, y, b) => { g[y][x] = !!b; fixe[y][x] = true; };
  for (let i = 0; i < n; i++) { poser(6, i, i % 2 === 0); poser(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) poser(x, y, d !== 2 && d !== 4); }
  const R = REPERES[v]; R.forEach((cy, i) => R.forEach((cx, j) => { if ((i === 0 && j === 0) || (i === 0 && j === R.length - 1) || (i === R.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) poser(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (masque) => {   // correction M = 0
    let r = masque; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((masque << 10) | r) ^ 0x5412, bit = (i) => (b >>> i) & 1;
    for (let i = 0; i <= 5; i++) poser(8, i, bit(i)); poser(8, 7, bit(6)); poser(8, 8, bit(7)); poser(7, 8, bit(8)); for (let i = 9; i < 15; i++) poser(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) poser(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) poser(8, n - 15 + i, bit(i)); poser(8, n - 8, 1);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const x = n - 11 + (i % 3), y = Math.floor(i / 3); poser(x, y, (b >>> i) & 1); poser(y, x, (b >>> i) & 1); } }
  let k = 0; for (let d = n - 1; d >= 1; d -= 2) { if (d === 6) d = 5; for (let t = 0; t < n; t++) for (let j = 0; j < 2; j++) { const x = d - j, y = ((d + 1) & 2) === 0 ? n - 1 - t : t; if (!fixe[y][x] && k < suite.length * 8) { g[y][x] = !!((suite[k >>> 3] >>> (7 - (k & 7))) & 1); k++; } } }

  // Le masque qui gêne le moins la lecture.
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const appliquer = (m) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixe[y][x] && M[m](x, y) === 0) g[y][x] = !g[y][x]; };
  const gene = () => {
    let s = 0, noirs = 0; const lignes = [...g, ...g.map((_, x) => g.map((l) => l[x]))];
    for (const l of lignes) { let c = 1; for (let i = 1; i <= n; i++) { if (i < n && l[i] === l[i - 1]) c++; else { if (c >= 5) s += c - 2; c = 1; } } const t = l.map((b) => (b ? 1 : 0)).join(""); for (let i = 0; i <= n - 11; i++) { const z = t.slice(i, i + 11); if (z === "10111010000" || z === "00001011101") s += 40; } }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (g[y][x]) noirs++; if (x && y && g[y][x] === g[y - 1][x] && g[y][x] === g[y][x - 1] && g[y][x] === g[y - 1][x - 1]) s += 3; }
    return s + Math.floor(Math.abs((noirs * 20) / (n * n) - 10)) * 10;
  };
  let mieux = 0, moins = Infinity; for (let m = 0; m < 8; m++) { appliquer(m); format(m); const s = gene(); if (s < moins) { moins = s; mieux = m; } appliquer(m); }
  appliquer(mieux); format(mieux); return g;
}
// Noir sur blanc avec sa marge : les appareils photo le lisent, même quand la page est noire.
export function enSvg(g, marge = 4) {
  const n = g.length + 2 * marge; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path fill="#000" d="${g.flatMap((l, y) => l.map((b, x) => (b ? `M${x + marge} ${y + marge}h1v1h-1z` : ""))).join("")}"/></svg>`;
}
