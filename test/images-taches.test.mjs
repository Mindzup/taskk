// Les images des tâches (version 6.6) : ajouter, la limite, l'accès, annuler, effacer, répéter, sans réseau, et la base d'avant.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { FausseD1, appel, entrer, id, monde as serveur } from "./outils.mjs";
import { IMAGES_AU_PLUS, IMAGE_OTEE, appliquerImage } from "../public/app/regles.js";
import { menageImages } from "../src/images.js";
const { default: worker } = await import("../src/worker.js");
const envoyer = async (env, c, gestes) => (await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } })).json();
const lire = async (env, c) => (await appel(worker, env, "/api/etat", { cookie: c })).json();
const g = (type, p) => ({ op: id(), type, t: Date.now(), ...p }), poser = (sur, de) => g("i.poser", { sur, idee: de, l: 40, h: 30 });
const b64 = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 67, ...Array(65).fill(3), 0xff, 0xda, 0, 4, 1, 1, ...Array.from({ length: n }, (_, k) => (k * 7) & 127), 0xff, 0xd9]).toString("base64");
const deposer = async (env, cookie, im, n = 900) => (await appel(worker, env, "/api/image/" + im, { cookie, method: "POST", octets: b64(200) + "\n" + b64(n), headers: { "Content-Type": "text/plain" } })).status;
const ids = (l) => l.map((x) => x.id), vivantes = (l, de) => ids(l.filter((x) => x.idee === de && !x.ote));

test("règle : une image se pose sur une tâche, qui la dit ; celle d'une idée garde sa forme d'avant", () => {
  const p = poser(id(), id()), x = appliquerImage(null, p, { tache: true }); assert.equal(x.tache, p.idee); assert.equal(x.idee, p.idee); assert.ok(!("tache" in appliquerImage(null, p, { idee: true })));
  assert.equal(appliquerImage(null, p, {}), undefined); assert.equal(appliquerImage(null, p, { tache: true, nombre: IMAGES_AU_PLUS }), undefined);
});
test("serveur : ajoutée à une tâche, rangée à part, lisible seulement avec le code", async () => {
  const env = serveur(), c = await entrer(worker, env), t = id(), im = id(), perdue = id();
  const r = await envoyer(env, c, [g("t.creer", { sur: t, titre: "Une tâche" }), poser(im, t), poser(perdue, id())]); assert.equal(r.fait.length, 3); assert.deepEqual(r.images.map((x) => [x.id, x.idee, x.tache, x.poids]), [[im, t, t, null]]);
  assert.equal(await deposer(env, c, perdue), 404); assert.equal(await deposer(env, c, im), 200); assert.equal(await deposer(env, c, im, 1200), 200); assert.equal(env.BASE.lignes("images_octets").length, 1);
  assert.equal(env.BASE.lignes("images").length, 0); const [l] = env.BASE.lignes("images_taches"); assert.ok(l.tache === t && l.poids > 900);
  for (const q of ["", "?petite"]) { assert.equal((await appel(worker, env, `/api/image/${im}${q}`, { cookie: c })).status, 200); const x = await appel(worker, env, `/api/image/${im}${q}`); assert.equal(x.status, 401); assert.equal(await x.text(), '{"erreur":"Connecte-toi."}'); }
  assert.equal(await deposer(env, undefined, im), 401); assert.equal((await appel(worker, env, "/api/gestes", { json: { gestes: [poser(id(), t)] } })).status, 401); assert.equal(env.BASE.lignes("images_taches").length, 1);
});
test("serveur : la limite compte ensemble les images de la tâche et celles de son idée", async () => {
  const env = serveur(), c = await entrer(worker, env), i = id(), t = id();
  await envoyer(env, c, [g("creer", { idee: i, texte: "Une idée" }), ...Array.from({ length: 5 }, () => poser(id(), i)), g("t.creer", { sur: t, titre: "Née d'une idée", idee: i }), g("tache", { idee: i, tache: t })]);
  await envoyer(env, c, Array.from({ length: IMAGES_AU_PLUS }, () => poser(id(), t))); const e = await lire(env, c); assert.equal(vivantes(e.images, i).length, 5); assert.equal(vivantes(e.images, t).length, IMAGES_AU_PLUS - 5);
});
test("annuler : l'image retirée revient, la tâche supprimée revient avec ses images ; répétée, elle les garde d'une fois à l'autre", async () => {
  const env = serveur(), c = await entrer(worker, env), t = id(), [a, b] = [id(), id()];
  await envoyer(env, c, [g("t.creer", { sur: t, titre: "Arroser", jour: "2027-01-04", repete: { type: "jours", n: 1 } }), poser(a, t), poser(b, t)]); await deposer(env, c, a); await deposer(env, c, b);
  let r = await envoyer(env, c, [g("i.oter", { sur: a, idee: t })]); assert.ok(r.images[0].ote); assert.deepEqual(vivantes((await lire(env, c)).images, t), [b]); r = await envoyer(env, c, [g("i.remettre", { sur: a, idee: t })]); assert.equal(r.images[0].ote, null); assert.ok(r.images[0].poids > 0);
  const sup = g("t.supprimer", { sur: t }); await envoyer(env, c, [sup]); assert.equal(env.BASE.lignes("images_octets").length, 2); await envoyer(env, c, [g("t.annuler", { sur: t, cible: sup.op })]); let e = await lire(env, c); assert.equal(e.taches[0].etat, "active"); assert.deepEqual(vivantes(e.images, t), [a, b]);
  await envoyer(env, c, [g("t.cocher", { sur: t })]); e = await lire(env, c); assert.equal(e.taches.length, 1); assert.deepEqual(vivantes(e.images, t), [a, b]);
});
test("effacer pour de bon : la tâche emporte ses images et elles seules ; l'idée effacée laisse les siennes à la tâche", async () => {
  const env = serveur(), c = await entrer(worker, env), i = id(), t = id(), autre = id(), [ii, it, ia] = [id(), id(), id()];
  await envoyer(env, c, [g("creer", { idee: i, texte: "Une idée" }), poser(ii, i), g("t.creer", { sur: t, titre: "Née d'une idée", idee: i }), g("tache", { idee: i, tache: t }), poser(it, t), g("t.creer", { sur: autre, titre: "Autre" }), poser(ia, autre)]); for (const x of [ii, it, ia]) assert.equal(await deposer(env, c, x), 200);
  await envoyer(env, c, [g("restaurer", { idee: i }), g("corbeille", { idee: i }), g("effacer", { idee: i })]); let e = await lire(env, c); assert.deepEqual(ids(e.images).sort(), [it, ia].sort()); assert.equal(env.BASE.lignes("images_octets").length, 2);
  const r = await envoyer(env, c, [g("i.oter", { sur: it, idee: t }), g("i.remettre", { sur: it, idee: t }), g("t.supprimer", { sur: t }), g("t.effacer", { sur: t })]); assert.deepEqual(r.tachesEffacees, [t]); assert.deepEqual(r.images, []); assert.deepEqual(ids(env.BASE.lignes("images_taches")), [ia]); assert.deepEqual(ids(env.BASE.lignes("images_octets")), [ia]); assert.equal(await deposer(env, c, it), 404);
});
test("le ménage de chaque nuit : retirées depuis 30 jours ou sans tâche, elles partent ; les autres restent", async () => {
  const env = serveur(), c = await entrer(worker, env), t = id(), l = [id(), id(), id(), id()], N = Date.now(); await envoyer(env, c, [g("t.creer", { sur: t, titre: "Une tâche" }), ...l.map((x) => poser(x, t))]); for (const x of l) await deposer(env, c, x);
  env.BASE.db.exec(`UPDATE images_taches SET ote = ${N - IMAGE_OTEE - 1000} WHERE id = '${l[0]}'; UPDATE images_taches SET ote = ${N - 1000} WHERE id = '${l[1]}'; UPDATE images_taches SET tache = '${id()}' WHERE id = '${l[2]}'`);
  await menageImages(env, N); assert.deepEqual(ids(env.BASE.lignes("images_taches")), [l[1], l[3]]); assert.deepEqual(ids(env.BASE.lignes("images_octets")), [l[1], l[3]]);
});
test("export et sauvegarde : les images des tâches y sont", async () => {
  const env = serveur(), c = await entrer(worker, env), t = id(), im = id(); await envoyer(env, c, [g("t.creer", { sur: t, titre: "Une tâche", note: "Mot" }), poser(im, t)]); await deposer(env, c, im);
  assert.match(await (await appel(worker, env, "/api/export", { cookie: c })).text(), /- \[ \] Une tâche · 1 image\n  Mot/); const j = await (await appel(worker, env, "/api/export?format=json", { cookie: c })).json(); assert.deepEqual(j.images.map((x) => [x.id, x.tache]), [[im, t]]);
});
test("la base d'avant passe à la nouvelle forme sans qu'une ligne change", () => {
  const dossier = new URL("../migrations/", import.meta.url), l = readdirSync(dossier).filter((f) => f.endsWith(".sql")).sort(), k = l.findIndex((f) => /images_taches/.test(f)), sql = (x) => x.map((f) => readFileSync(new URL(f, dossier), "utf8")).join("\n"); assert.ok(k > 0);
  const base = new FausseD1(sql(l.slice(0, k))), [i, t, im] = [id(), id(), id()], tout = () => base.db.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE 'images_taches%' ORDER BY name").all().map((x) => [x.name, x.sql, / TABLE /i.test(x.sql) ? base.lignes(x.name) : null]);
  base.db.exec(`INSERT INTO idees (id, texte, cree, attend, passages, etat, source, maj) VALUES ('${i}', 'Une idée', 1, 0, 0, 'active', 'clavier', 1); INSERT INTO taches (id, titre, note, etiquettes, priorite, ordre, etat, fois, tour, cree, maj) VALUES ('${t}', 'Une tâche', '', '[]', 4, 1, 'active', 0, 0, 1, 1); INSERT INTO images (id, idee, l, h, ordre, cree, maj) VALUES ('${im}', '${i}', 1, 1, 1, 1, 1); INSERT INTO images_octets (id, petite, grande) VALUES ('${im}', 'a', 'b')`);
  const avant = JSON.stringify(tout()); base.db.exec(sql(l.slice(k))); assert.equal(JSON.stringify(tout()), avant); assert.deepEqual(base.lignes("images_taches"), []);
});
test("sans réseau : la tâche et son image se posent, se retirent et se remettent, puis partent une seule fois", async (t) => {
  const env = serveur(), c = await entrer(worker, env); let coupe = false; globalThis.document ??= { visibilityState: "visible", addEventListener() {} }; globalThis.addEventListener ??= () => {};
  t.mock.method(globalThis, "fetch", async (u, o = {}) => { if (coupe) throw new Error("coupé"); return appel(worker, env, u, { cookie: c, ...(o.body ? { json: JSON.parse(o.body) } : {}) }); });
  const { agir, ecrit, envoyer: partir, imagesSur, monde, ouvrir, rafraichir } = await import("../public/app/base.js"); await ouvrir(); await rafraichir(); coupe = true;
  const [i, ta, a, b, d] = [id(), id(), id(), id(), id()], faire = async (...x) => { await ecrit(agir(...x)); await partir(); }, p = (de) => ({ idee: de, l: 40, h: 30 });
  await faire("creer", i, { texte: "Une idée" }); await faire("i.poser", a, p(i)); await faire("t.creer", ta, { titre: "Née d'une idée", idee: i }); await faire("i.poser", b, p(ta)); await faire("i.poser", d, p(ta)); assert.deepEqual(ids(imagesSur(ta)), [a, b, d]); assert.deepEqual(ids(imagesSur(i)), [a]);
  await faire("i.oter", b, { idee: ta }); assert.deepEqual(ids(imagesSur(ta)), [a, d]); await faire("i.remettre", b, { idee: ta }); await faire("i.oter", d, { idee: ta }); assert.ok(monde.horsLigne); assert.equal(env.BASE.lignes("images_taches").length, 0);
  coupe = false; await partir(); await partir(); assert.equal(monde.gestes.length, 0); assert.deepEqual(ids(imagesSur(ta)), [a, b]); assert.deepEqual(env.BASE.lignes("images_taches").map((x) => [x.id, x.ote === null]), [[b, true], [d, false]]); await rafraichir(); assert.deepEqual(ids(imagesSur(ta)), [a, b]);
  await faire("t.supprimer", ta); await faire("t.effacer", ta); assert.ok(![...monde.images.values()].some((x) => x.idee === ta)); assert.deepEqual(ids([...monde.images.values()]), [a]);
});
