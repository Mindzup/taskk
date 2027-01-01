// Le rouleau de Discover : des idées qui ne se touchent jamais, la boucle, les points, la recherche.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CRAN, VOISINE, bord, clarte, cran, distance, graduer, morceaux, points, premier, repli, trouver } from "../public/app/rouleau.js";

test("deux idées qui se suivent ne se touchent jamais, quelle que soit leur longueur, à toutes les hauteurs d'écran", () => {
  for (const R of [130, 180, 235, 300]) for (const a of [60, 95, 130, 200, 260, 330]) for (const b of [60, 95, 130, 200, 260, 330]) {
    if (Math.max(a, b) > 1.6 * R) continue; const c = cran(a, b, R);   // une idée n'est jamais plus haute (voir mesurer(), discover.js)
    assert.ok(c.every((x) => x >= CRAN && x <= 88));
    for (let t = 0; t <= 1; t += 0.05) { const e = c[0] + (c[1] - c[0]) * t, haut = (1 - t) * e, bas = -t * e; if (haut < 86 && bas > -86) assert.ok(bord(haut, b, R, -1) - bord(bas, a, R, 1) > 0, `R ${R}, ${a}/${b}, t ${t.toFixed(2)}`); }
  }
});
test("à partir de trois idées le rouleau tourne en boucle ; avec une ou deux, il a deux bouts", () => {
  const f = graduer([60, 200, 90], 235);
  for (const x of [-7.5, -1, 0.25, 2.75, 9]) for (let p = -3; p < 4; p++) assert.ok(Math.abs(f(p + 3, x + 3) - f(p, x)) < 1e-9);
  for (let x = -4; x < 4; x += 0.02) for (let p = -5; p < 5; p++) { assert.ok(f(p, x) < f(p + 1, x)); if (Math.abs(p - x) < 1) assert.ok(f(p, x + 0.02) < f(p, x) && f(p, x) - f(p, x + 0.02) < 5, `${p} ${x}`); } assert.ok(f(1, 1) === 0);
  assert.equal(distance(0, 2, 3), 1); assert.equal(distance(2, 0, 3), -1); assert.equal(distance(1, 0, 2), 1); assert.equal(distance(0, 1, 2), -1);
  const g = graduer([60, 60], 235); assert.ok(g(0, 0) === 0 && g(1, 0) === CRAN && g(0, 1) === -CRAN && g(0, -0.3) > 0 && g(1, 1.3) < 0); assert.equal(graduer([], 235)(0, 4), 0); assert.ok(graduer([80], 235)(0, 0) === 0);
});
test("sept points au plus, ceux du bord rétrécis quand il en reste ; aucun pour une seule idée", () => {
  assert.deepEqual(points(0, 1), []); assert.deepEqual(points(1, 2), ["", "la"]); assert.deepEqual(points(6, 7), ["", "", "", "", "", "", "la"]);
  assert.deepEqual(points(0, 12), ["la", "", "", "", "", "", "petit"]); assert.deepEqual(points(5, 12), ["petit", "", "", "la", "", "", "petit"]); assert.deepEqual(points(11, 12), ["petit", "", "", "", "", "", "la"]);
  for (let n = 2; n < 20; n++) for (let k = 0; k < n; k++) assert.equal(points(k, n).filter((x) => x === "la").length, 1);
});
test("chercher : ni accents ni majuscules, chaque mot compte, le projet aussi", () => {
  const dit = (t, q, p) => trouver(t, q, p)?.map(([a, b]) => t.slice(a, b));
  assert.deepEqual(dit("Créer une Boutique éphémère", "EPHEM"), ["éphém"]); assert.deepEqual(dit("Un cœur sur l’étui", "coeur l'etui"), ["cœur", "l’étui"]);
  assert.deepEqual(dit("Noël : e\u0301tui rouge", "étui noel"), ["Noël", "e\u0301tui".slice(0, 5)]); assert.deepEqual(dit("Une idée", "papioca", "Papioca"), []); assert.deepEqual(dit("Une idée", "idee papioca", "Papioca"), ["idée"]);
  assert.equal(trouver("Une idée", "zzz", "Papioca"), null); assert.equal(trouver("Une idée", "idee zzz"), null); assert.deepEqual(trouver("Une idée", "   "), []);
  assert.deepEqual(dit("chanson chanson", "chan chanson"), ["chanson"]);
  assert.deepEqual(dit("Idée de vidéo : de quoi parler", "IDEE de video"), ["Idée de vidéo"]); assert.deepEqual(dit("Idée : demain, la vidéo de Paul", "video de idee"), ["Idée", "de", "vidéo"]);   // un mot tapé se cherche d'abord au début d'un mot
  const long = "Un début de texte assez long, ".repeat(6) + "puis le tabouret à la fin", m = morceaux(long, trouver(long, "tabouret"));
  assert.equal(m[0][0], "… "); assert.ok(m.map(([x]) => x).join("").length < 80); assert.deepEqual(m.filter(([, x]) => x), [["tabouret", true]]); assert.deepEqual(morceaux("abc", []), [["abc", false]]);
});

test("le premier du mois s'écrit « 1er », les autres jours ne changent pas", () => {
  assert.equal(premier("vendredi 1 janvier"), "vendredi 1er janvier"); assert.equal(premier("1 janv."), "1er janv."); assert.equal(premier("lundi 11 janvier"), "lundi 11 janvier"); assert.equal(premier("jeudi 21 janvier"), "jeudi 21 janvier");
});

test("une voisine pâlit et se replie sans saut, et le centre ne bouge pas ; repliées, les idées ne se touchent toujours pas", () => {
  assert.equal(clarte(0), 1); assert.equal(repli(0), 0); assert.equal(repli(0.1), 0); assert.equal(repli(1), 1); assert.equal(clarte(1), VOISINE); assert.ok(VOISINE <= 0.25 && clarte(3) > 0);
  for (let l = 0; l < 3; l += 0.01) { assert.ok(clarte(l) >= clarte(l + 0.01) && clarte(l) - clarte(l + 0.01) < 0.02, `clarté ${l}`); assert.ok(repli(l + 0.01) >= repli(l) && repli(l + 0.01) - repli(l) < 0.02); }
  const [auCentre, voisine] = cran(414, 95, 265, 76, 95); assert.ok(auCentre > 80 && voisine < 50);   // une idée de quinze lignes se voit quand elle est voisine
  for (const R of [130, 235, 300]) for (const [a, pa] of [[60, 60], [130, 95], [330, 75]]) for (const [b, pb] of [[60, 60], [130, 95], [330, 75]]) {
    if (Math.max(a, b) > 1.6 * R) continue; const c = cran(a, b, R, pa, pb), h = (x, p, l) => x + (p - x) * repli(l); assert.ok(c.every((x) => x >= CRAN && x <= 88));
    for (let t = 0; t <= 1; t += 0.05) { const e = c[0] + (c[1] - c[0]) * t, haut = (1 - t) * e, bas = -t * e; if (haut < 86 && bas > -86) assert.ok(bord(haut, h(b, pb, 1 - t), R, -1) - bord(bas, h(a, pa, t), R, 1) > 0, `R ${R}, ${a}/${b}, t ${t.toFixed(2)}`); }
  }
});
