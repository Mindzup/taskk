// « Quelque chose a changé ? » : le repère du serveur, ce qui le fait bouger, et le rythme des questions. Le ménage de chaque nuit.
import assert from "node:assert/strict";
import test from "node:test";
import { appel, entrer, id, monde } from "./outils.mjs";
import { chaqueMinute } from "../src/rappels.js";
const { default: worker } = await import("../src/worker.js");

const json = async (r) => (await r).json(), depart = async () => { const env = monde(), c = await entrer(worker, env); return { env, c, neuf: async () => (await json(appel(worker, env, "/api/neuf", { cookie: c }))).r, etat: () => json(appel(worker, env, "/api/etat", { cookie: c })), poste: (chemin, corps) => json(appel(worker, env, chemin, { cookie: c, json: corps })) }; };
const creer = (titre) => ({ op: id(), sur: id(), type: "t.creer", titre, t: Date.now(), v: 64 });

test("le repère : le même tant que rien ne bouge, celui de la lecture entière, et refusé sans connexion", async () => {
  const { env, neuf, etat } = await depart(), a = await neuf(); assert.match(a, /^\d+\.\d+$/); assert.equal(await neuf(), a); assert.equal((await etat()).repere, a); assert.equal(await neuf(), a);
  env.BASE.journal.length = 0; await neuf(); assert.equal(env.BASE.journal.length, 2, "l'accès, puis le repère"); assert.equal((await appel(worker, env, "/api/neuf")).status, 401);
});
test("un geste, un projet, un agenda ou un accès font bouger le repère", async () => {
  const { neuf, poste } = await depart(); let avant = await neuf(); const bouge = async (quoi) => { const r = await neuf(); assert.notEqual(r, avant, quoi); avant = r; };
  await poste("/api/gestes", { gestes: [creer("Un")] }); await bouge("geste"); await poste("/api/projet", { nom: "Maison" }); await bouge("projet"); await poste("/api/ia", { nom: "Essai", droit: "lire" }); await bouge("accès"); await poste("/api/ia", { couper: "tout" }); await bouge("coupé");
  await poste("/api/projet", {}); assert.equal(await neuf(), avant, "un refus ne change rien");
});
test("la réponse aux gestes dit si l'appareil est à jour sans tout relire ; sinon il relit", async () => {
  const { env, neuf, poste } = await depart(), avant = await neuf(), r = await poste("/api/gestes", { gestes: [creer("Un"), creer("Deux")] }); assert.deepEqual(r.repere, [avant, await neuf()]);
  const g = creer("Trois"); await poste("/api/gestes", { gestes: [g] }); const ici = await neuf(), deja = await poste("/api/gestes", { gestes: [g] }); assert.deepEqual(deja.repere, [ici, ici]);   // déjà reçu : rien de neuf
  const vrai = env.BASE.batch.bind(env.BASE); let une = true; env.BASE.batch = async (l) => { const x = await vrai(l); if (une && l.some((q) => /INSERT OR IGNORE INTO journal/.test(q.sql))) { une = false; env.BASE.db.exec("INSERT INTO journal (op, idee, type, t, recu) VALUES ('ailleurs', 'x', 't.modifier', 1, 1)"); } return x; };
  assert.equal((await poste("/api/gestes", { gestes: [creer("Quatre")] })).repere, null);   // un autre a écrit au même moment
});
test("le rythme : 3 secondes pendant une minute, puis jusqu'à 10 ; deux appareils ouverts toute la journée", async () => {
  globalThis.document ??= { visibilityState: "visible", addEventListener() {} }; const { ELAN, LENT, VIF, suivant } = await import("../public/app/veille.js"); let d = VIF; for (let k = 0; k < 5; k++) assert.equal((d = suivant(d, 0)), VIF); const suite = []; for (let k = 0; k < 8; k++) suite.push((d = suivant(d, ELAN))); assert.ok(suite.every((x, k) => !k || x >= suite[k - 1])); assert.equal(d, LENT); assert.equal(suivant(d, 0), VIF);
  const jour = 864e5 / LENT; assert.equal(jour * 2, 17280);
});
test("le ménage de chaque nuit : les images retirées depuis 30 jours et celles d'une idée disparue s'en vont, les autres restent", async () => {
  const env = monde(), N = Date.UTC(2027, 1, 10, 3, 0, 20), J = 864e5, ids = [id(), id(), id(), id()], idee = id(); env.BASE.db.exec(`INSERT INTO idees (id, texte, cree, attend, passages, etat, source, maj) VALUES ('${idee}', 'Une idée', 1, 0, 0, 'active', 'clavier', 1)`);
  for (const [k, ote, de] of [[0, N - 31 * J, idee], [1, N - 20 * J, idee], [2, null, idee], [3, null, id()]]) env.BASE.db.exec(`INSERT INTO images (id, idee, l, h, ordre, cree, ote, maj) VALUES ('${ids[k]}', '${de}', 1, 1, 1, 1, ${ote}, 1); INSERT INTO images_octets (id, petite, grande) VALUES ('${ids[k]}', 'a', 'b')`);
  const restent = () => ids.map((x, k) => (env.BASE.lignes("images").some((l) => l.id === x) && env.BASE.lignes("images_octets").some((l) => l.id === x) ? k : "")).join("");
  const vrai = Date.now; try { const a = (t) => { Date.now = () => t; return chaqueMinute(env, 0, async () => {}); }; await a(N - 60e3); assert.equal(restent(), "0123"); await a(N); assert.equal(restent(), "12"); } finally { Date.now = vrai; }
});
