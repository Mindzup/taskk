// La couleur d'accent : sept pastilles et une couleur libre, chacune avec sa teinte du mode sombre et sa teinte du mode clair,
// toutes deux lisibles ; le geste r.poser, rangé avec les réglages du compte.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sorte, valide, visee } from "../public/app/regles.js";
import { COULEURS, DEFAUT, FOND_CLAIR, FOND_SOMBRE, ID_REGLAGES, SEUIL, appliquerReglage, contraste, couleurValide, hexDe, hexValide, lisible, teintes, versHex, versOklch } from "../public/app/couleur.js";
import { appel, entrer, id, monde } from "./outils.mjs";
const { default: worker } = await import("../src/worker.js");

const envoyer = async (env, c, gestes) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } }); return [r.status, await r.json()]; };
const etat = async (env, c) => (await (await appel(worker, env, "/api/etat", { cookie: c })).json());
const ecartTeinte = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const CSS = readFileSync(new URL("../public/app/style.css", import.meta.url), "utf8");

test("pastilles : sept couleurs, le rouge par défaut, chacune lisible en sombre et en clair (4,5:1)", () => {
  assert.equal(COULEURS.length, 7); assert.equal(COULEURS[0].id, DEFAUT); assert.equal(new Set(COULEURS.map((c) => c.hex)).size, 7);
  for (const c of COULEURS) {
    const t = teintes(c.id); assert.ok(hexValide(t.sombre) && hexValide(t.clair), c.id);
    assert.ok(contraste(t.sombre, FOND_SOMBRE) >= SEUIL, `${c.id} sombre : ${contraste(t.sombre, FOND_SOMBRE).toFixed(2)}`);
    assert.ok(contraste(t.clair, FOND_CLAIR) >= SEUIL, `${c.id} clair : ${contraste(t.clair, FOND_CLAIR).toFixed(2)}`);
    assert.equal(t.sombre, c.hex, c.id + " : en sombre, la pastille telle quelle");
    assert.ok(ecartTeinte(versOklch(t.clair)[2], versOklch(c.hex)[2]) < 12, c.id + " : la teinte claire reste de la même famille");
  }
});
test("les couleurs écrites dans la feuille de styles sont celles des règles (fonds, rouge de départ dans les deux modes)", () => {
  const t = teintes(DEFAUT);
  assert.ok(CSS.includes(`--accent: var(--accent-sombre, ${t.sombre})`), "rouge du mode sombre : " + t.sombre);
  assert.ok(CSS.includes(`--accent: var(--accent-clair, ${t.clair})`), "rouge du mode clair : " + t.clair);
  assert.ok(CSS.includes(`color-scheme: light; --fond: ${FOND_CLAIR}`) && CSS.includes("color-scheme: dark; --fond: #000;") && FOND_SOMBRE === "#000000"); assert.doesNotMatch(CSS, /prefers-color-scheme/, "le mode vient de data-mode, posé par apparence.js");
  assert.ok(readFileSync(new URL("../public/app/apparence.js", import.meta.url), "utf8").includes(`const FOND = { clair: "${FOND_CLAIR}", sombre: "${FOND_SOMBRE}" };`), "le même fond pour la barre d'état");
  for (const f of ["public/index.html", "src/connexion.html", "src/installer.html"]) { const s = readFileSync(new URL("../" + f, import.meta.url), "utf8"); assert.doesNotMatch(s, /dedfda/, f); }
  for (const i of ["blanc-liste", "blanc-rond"]) assert.ok(readFileSync(new URL(`../outils/icones/${i}.svg`, import.meta.url), "utf8").includes(`fill="${FOND_CLAIR}"`), i + " : exactement le blanc de l'app");
});
test("couleur libre : trop pâle ou trop foncée, elle est ajustée pour rester lisible, sans changer de teinte", () => {
  for (const hex of ["#000000", "#ffffff", "#ffff00", "#0a0a3c", "#fff0f5", "#101010", "#7f7f7f", "#00ff00", "#0000ff", "#ff00ff", "#3b2f2f", "#e6e6fa", "#123456", "#abcdef"]) {
    const t = teintes(hex);
    assert.ok(contraste(t.sombre, FOND_SOMBRE) >= SEUIL, `${hex} sombre → ${t.sombre}`); assert.ok(contraste(t.clair, FOND_CLAIR) >= SEUIL, `${hex} clair → ${t.clair}`);
    if (versOklch(hex)[1] > 0.05) for (const v of [t.sombre, t.clair]) if (versOklch(v)[1] > 0.03) assert.ok(ecartTeinte(versOklch(v)[2], versOklch(hex)[2]) < 16, `${hex} → ${v} : teinte gardée`);
  }
  assert.equal(teintes("#ff4138").sombre, "#ff4138", "déjà lisible : rien ne bouge"); assert.equal(lisible("#FF4138", FOND_SOMBRE), "#ff4138");
  for (let k = 0; k < 400; k++) {   // au hasard : jamais sous le seuil, toujours une couleur écrite en entier
    const hex = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"), t = teintes(hex);
    assert.ok(hexValide(t.sombre) && hexValide(t.clair) && contraste(t.sombre, FOND_SOMBRE) >= SEUIL && contraste(t.clair, FOND_CLAIR) >= SEUIL, hex);
  }
  assert.ok(hexValide(versHex(0.9, 0.4, 140)), "hors des couleurs possibles : ramenée dedans");
});
test("valeurs : un nom de pastille ou #rrggbb, rien d'autre ; une valeur inconnue retombe sur le rouge", () => {
  for (const v of ["rouge", "rose", "#12abEF"]) assert.ok(couleurValide(v), v);
  for (const v of ["", "noir", "#fff", "#12345g", "red; background:url(x)", null, 12, "#1234567", "var(--x)"]) assert.ok(!couleurValide(v), String(v));
  assert.equal(hexDe("inconnue"), COULEURS[0].hex); assert.equal(hexDe("#ABCDEF"), "#abcdef"); assert.deepEqual(teintes("inconnue"), teintes(DEFAUT));
});
test("geste r.poser : il vise la ligne des réglages, ne change rien s'il redit la même couleur ou une couleur fausse", () => {
  const op = { op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "bleu", t: 1 };
  assert.equal(sorte(op), "reglage"); assert.equal(visee(op), ID_REGLAGES); assert.ok(valide(op));
  assert.deepEqual(appliquerReglage(null, op), { id: ID_REGLAGES, couleur: "bleu", rappels: null, icone: null, mode: null, fuseau: null, agenda: null });
  assert.equal(appliquerReglage({ id: ID_REGLAGES, couleur: "bleu" }, op), undefined);
  assert.deepEqual(appliquerReglage({ id: ID_REGLAGES, couleur: "bleu" }, { ...op, couleur: "#12ABef" }), { id: ID_REGLAGES, couleur: "#12abef", rappels: null, icone: null, mode: null, fuseau: null, agenda: null });
  assert.deepEqual(appliquerReglage(null, { ...op, couleur: undefined, icone: "noir-rond" }), { id: ID_REGLAGES, couleur: null, rappels: null, icone: "noir-rond", mode: null, fuseau: null, agenda: null });
  assert.deepEqual(appliquerReglage({ id: ID_REGLAGES, couleur: "bleu", rappels: [5], icone: "noir-rond", mode: "clair" }, { ...op, couleur: undefined, mode: "auto" }), { id: ID_REGLAGES, couleur: "bleu", rappels: [5], icone: "noir-rond", mode: "auto", fuseau: null, agenda: null }, "on ne change que ce qui est dit");
  for (const faux of [{ icone: "liste" }, { icone: 3 }, { mode: "crème" }, { mode: null }]) assert.equal(appliquerReglage(null, { ...op, couleur: undefined, ...faux }), undefined);
  assert.equal(appliquerReglage(null, { ...op, couleur: "noir" }), undefined); assert.equal(appliquerReglage(null, { ...op, sur: id() }), undefined); assert.equal(appliquerReglage(null, { ...op, couleur: undefined }), undefined);
});
test("serveur : la couleur est enregistrée avec le compte, rendue à tous les appareils, jamais en double", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), poser = { op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "vert", t };
  let e = await etat(env, c); assert.deepEqual(e.reglages, [], "rien de choisi : le téléphone montre le rouge");
  let [s, d] = await envoyer(env, c, [poser]); assert.equal(s, 200); assert.deepEqual(d.fait, [poser.op]); assert.deepEqual(d.refus, []); assert.deepEqual(d.reglages, [{ id: ID_REGLAGES, couleur: "vert", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }]);
  const photo = env.BASE.photo(); [s, d] = await envoyer(env, c, [poser]); assert.deepEqual(d.fait, [poser.op]); assert.deepEqual(d.reglages, [{ id: ID_REGLAGES, couleur: "vert", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }]); assert.equal(env.BASE.photo(), photo, "geste renvoyé : rien ne bouge");
  const autre = await entrer(worker, env); e = await etat(env, autre); assert.deepEqual(e.reglages, [{ id: ID_REGLAGES, couleur: "vert", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }], "un autre appareil reçoit la couleur");
  [s, d] = await envoyer(env, autre, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "#AA33CC", t: t + 1 }]); assert.deepEqual(d.reglages, [{ id: ID_REGLAGES, couleur: "#aa33cc", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }]);
  [s, d] = await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "javascript:alert(1)", t: t + 2 }, { op: id(), sur: id(), type: "r.poser", couleur: "bleu", t: t + 2 }, { op: id(), sur: "reglages", type: "r.poser", couleur: "bleu", t: t + 2 }]);
  assert.equal(s, 200); assert.equal(d.refus.length, 1, "un numéro mal formé est refusé"); e = await etat(env, c); assert.deepEqual(e.reglages, [{ id: ID_REGLAGES, couleur: "#aa33cc", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }], "une couleur fausse ou une autre ligne : ignorées");
  assert.equal(env.BASE.lignes("reglages").length, 1, "une seule ligne de réglages");
  const j = JSON.parse(await (await appel(worker, env, "/api/export?format=json", { cookie: c })).text()); assert.equal(j.version, 5); assert.deepEqual(j.reglages, [{ id: ID_REGLAGES, couleur: "#aa33cc", rappels: null, icone: null, mode: null, fuseau: null, agenda: null }]);
});
test("serveur : choisir une couleur ne touche ni aux idées ni aux tâches, et un téléphone d'avant ne voit rien changer", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id(), tache = id();
  let [s, d] = await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "Une idée gardée", source: "clavier", t }, { op: id(), sur: tache, type: "t.creer", titre: "Une tâche gardée", t }]);
  const avant = await etat(env, c);
  [s, d] = await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "orange", t: t + 1 }]);
  assert.deepEqual(d.idees, []); assert.deepEqual(d.taches, []); for (const k of ["t", "fait", "refus", "idees", "effacees", "taches", "tachesEffacees", "filtres", "filtresOtes", "sections", "sectionsOtees"]) assert.ok(k in d, k);
  const apres = await etat(env, c); for (const k of ["projets", "idees", "taches", "filtres", "sections"]) assert.deepEqual(apres[k], avant[k], k);
});
