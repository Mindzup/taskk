// Une base gratuite fait 500 Mo. Les images s'arrêtent avant qu'elle soit pleine : les tâches et les idées, elles, s'enregistrent toujours.
import assert from "node:assert/strict";
import test from "node:test";
import { appel, entrer, id, monde } from "./outils.mjs";
import { PLACE } from "../src/images.js";
import { chaqueMinute } from "../src/rappels.js";
const { default: worker } = await import("../src/worker.js");
const bloc = (marque, n) => [0xff, marque, 0, n + 2, ...Array(n).fill(3)], jpeg = Buffer.from([0xff, 0xd8, ...bloc(0xdb, 65), 0xff, 0xda, 0, 4, 1, 1, ...Array(300).fill(9), 0xff, 0xd9]).toString("base64");

for (const [quoi, type, champ] of [["une idée", "creer", "idee"], ["une tâche", "t.creer", "sur"]]) test(`base presque pleine, image sur ${quoi} : elle attend sur l'appareil, le reste s'enregistre ; de la place, et elle passe`, async () => {
  const env = monde(), c = await entrer(worker, env), idee = id(), im = id(); let taille = PLACE + 1;
  const prepare = env.BASE.prepare.bind(env.BASE); env.BASE.prepare = (sql) => { const r = prepare(sql); if (!/^SELECT poids FROM /.test(sql)) return r; const lier = r.bind.bind(r); r.bind = (...v) => { const q = lier(...v), tout = q.all.bind(q); q.all = async () => ({ ...(await tout()), meta: { size_after: taille } }); return q; }; return r; };
  const gestes = async (...l) => (await (await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: l.map((g) => ({ op: id(), t: Date.now(), ...g })) } })).json()).refus.length;
  const deposer = async () => { const r = await appel(worker, env, "/api/image/" + im, { cookie: c, method: "POST", octets: `${jpeg}\n${jpeg}`, headers: { "Content-Type": "text/plain" } }); return [r.status, await r.json()]; };
  assert.equal(await gestes({ [champ]: idee, type, texte: "Le porteur", titre: "Le porteur" }, { sur: im, type: "i.poser", idee, l: 10, h: 10 }), 0);
  const [statut, r] = await deposer(); assert.equal(statut, 413); assert.equal(r.plein, true); assert.equal(env.BASE.lignes("images_octets").length, 0);
  assert.equal(await gestes({ sur: id(), type: "t.creer", titre: "Une tâche" }, { idee: id(), type: "creer", texte: "Une autre" }), 0); assert.equal(env.BASE.lignes("taches").length + env.BASE.lignes("idees").length, 3);
  taille = PLACE - 1; assert.equal((await deposer())[0], 200); taille = PLACE + 1; assert.equal((await deposer())[0], 200, "déjà là : une deuxième fois ne demande pas de place"); assert.equal(env.BASE.lignes("images_octets").length, 1);
});

test("le ménage de chaque nuit : les images retirées depuis 30 jours et celles d'une idée disparue s'en vont, les autres restent", async (t) => {
  const T = Date.parse("2027-01-10T12:00:00Z"); t.mock.timers.enable({ apis: ["Date"], now: T }); const env = monde(), c = await entrer(worker, env), idee = id(), seule = id(), im = [id(), id(), id(), id()];
  const gestes = async (...l) => (await (await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: l.map((g) => ({ op: id(), t: Date.now(), ...g })) } })).json()).refus.length;
  assert.equal(await gestes({ idee, type: "creer", texte: "Une idée" }, { idee: seule, type: "creer", texte: "Une autre" }, ...im.map((sur, k) => ({ sur, type: "i.poser", idee: k === 3 ? seule : idee, l: 10, h: 10 }))), 0);
  for (const x of im) assert.equal((await appel(worker, env, "/api/image/" + x, { cookie: c, method: "POST", octets: `${jpeg}\n${jpeg}`, headers: { "Content-Type": "text/plain" } })).status, 200);
  await gestes({ sur: im[0], type: "i.oter", idee }); t.mock.timers.setTime(T + 20 * 864e5); await gestes({ sur: im[1], type: "i.oter", idee }); await env.BASE.prepare("DELETE FROM idees WHERE id = ?").bind(seule).run();
  const restent = () => im.map((x, k) => (env.BASE.lignes("images_octets").some((l) => l.id === x) && env.BASE.lignes("images").some((l) => l.id === x) ? k : "")).join(""), nuit = async (iso) => { t.mock.timers.setTime(Date.parse(iso) + 20e3); await chaqueMinute(env, Date.parse(iso), async () => {}); };
  await nuit("2027-02-10T02:59:00Z"); assert.equal(restent(), "0123"); await nuit("2027-02-10T03:00:00Z"); assert.equal(restent(), "12"); await nuit("2027-03-05T03:00:00Z"); assert.equal(restent(), "2");
});
