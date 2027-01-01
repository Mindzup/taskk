// Les vrais rappels, côté serveur : à la minute, une seule fois, jamais pour une tâche faite, déplacée ou supprimée, ni pour une heure déjà passée.
import assert from "node:assert/strict";
import test from "node:test";
import { SITE, appel, entrer, id, monde, paris, telephone } from "./outils.mjs";
import { chaqueMinute, passage } from "../src/rappels.js";
import { ID_REGLAGES } from "../public/app/couleur.js";
const { default: worker } = await import("../src/worker.js");
const JOUR = "2027-01-13", T = paris("2027-01-13T08:00:00+01:00"), a = (h, jour = JOUR, z = "+01:00") => paris(`${jour}T${h}:00${z}`), MN = 60e3;

function service(t, repondre = () => new Response(null, { status: 201 })) { const recus = []; t.mock.method(globalThis, "fetch", async (url, o) => { recus.push({ url: String(url), h: new Headers(o.headers), corps: o.body }); return repondre(recus.length, String(url)); }); return recus; }
async function pose(t, noms = ["un"], debut = T) {
  t.mock.timers.enable({ apis: ["Date"], now: debut }); const env = monde(), c = await entrer(worker, env), tels = [];
  for (const n of noms) { const tel = await telephone(n); tels.push(tel); assert.equal((await appel(worker, env, "/api/rappels", { cookie: c, json: { abonnement: tel.abonnement, appareil: "iPhone", activer: true } })).status, 200); }
  const geste = async (...l) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: l.map((g) => ({ op: id(), t: Date.now(), ...g })) } }); assert.equal(r.status, 200); return r.json(); };
  const aller = async (ms) => { t.mock.timers.setTime(ms); return passage(env, ms); };
  const chaque = async (de, vers) => { for (let ms = de; ms <= vers; ms += MN) await aller(ms); };   // un passage par minute
  return { env, c, tels, geste, aller, chaque, creer: async (o) => { const k = id(); await geste({ sur: k, type: "t.creer", titre: "Appeler Paul", jour: JOUR, ...o }); return k; }, dits: (recus) => Promise.all(recus.map(async (r) => (await tels.find((x) => x.endpoint === r.url).lire(r.corps)).notification)) };
}
const jouees = (n) => n.map((x) => `${x.title} | ${x.body}`);

test("sans rien régler : prévient à l'heure, une seule fois, et ouvre la tâche", async (t) => {
  const recus = service(t), m = await pose(t), k = await m.creer({ heure: "14:30", projet: "papioca" }); await m.chaque(a("14:20"), a("14:29")); assert.equal(recus.length, 0);
  await m.chaque(a("14:30"), a("14:45")); assert.equal(recus.length, 1); const [n] = await m.dits(recus), [e] = m.env.BASE.lignes("envois");
  assert.equal(n.title, "Appeler Paul"); assert.equal(n.body, "14:30 · Papioca"); assert.equal(n.navigate, `${SITE}/#rappel=${e.id}&tache=${k}`); assert.equal(recus[0].h.get("TTL"), "14400"); assert.equal(e.etat, "envoye"); assert.equal(e.tache, k); assert.ok(!JSON.stringify(e).includes("Paul"), "le texte de la tâche ne reste pas dans les envois");
});
test("plusieurs rappels, aucun, sans heure à 9 h, un instant précis, un autre défaut", async (t) => {
  const recus = service(t), m = await pose(t); await m.creer({ titre: "A", heure: "14:30", rappels: [0, 5, 60] }); await m.creer({ titre: "B", heure: "14:30", rappels: [] }); await m.creer({ titre: "C", rappels: [0] }); await m.creer({ titre: "D", jour: "2027-01-14", rappels: [1440] }); await m.creer({ titre: "E" }); await m.creer({ titre: "F", jour: null, rappels: ["2027-01-13T10:15"] });
  await m.chaque(a("08:55"), a("14:35")); const n = await m.dits(recus); assert.deepEqual([jouees(n).slice(0, 2).sort(), ...jouees(n).slice(2)], [["C | Aujourd’hui", "D | Demain"], "F | Rappel", "A | Dans 1 h · 14:30", "A | Dans 5 min · 14:30", "A | 14:30"]);   // C et D partent à la même minute, dans un ordre ou l'autre
  assert.equal(new Set(n.map((x) => x.tag)).size, 6, "« 5 min avant » puis « à l'heure » sonnent tous les deux");
  await m.creer({ titre: "G", heure: "16:00" }); await m.geste({ sur: ID_REGLAGES, type: "r.poser", rappels: [10] }); await m.geste({ sur: ID_REGLAGES, type: "r.poser", couleur: "violet" }); await m.chaque(a("15:45"), a("16:05")); assert.deepEqual(jouees((await m.dits(recus)).slice(6)), ["G | Dans 10 min · 16:00"], "le défaut change, un vieux téléphone qui change la couleur n'y touche pas");
  await m.creer({ titre: "H", heure: "17:00" }); await m.geste({ sur: ID_REGLAGES, type: "r.poser", rappels: [] }); await m.chaque(a("16:45"), a("17:05")); assert.equal(recus.length, 7, "défaut « Aucun »");
});
test("faite, supprimée, déplacée, modifiée : jamais l'ancien rappel, et le nouveau une fois", async (t) => {
  const recus = service(t), m = await pose(t), [f, s, d, r] = [await m.creer({ titre: "Faite", heure: "10:00" }), await m.creer({ titre: "Supprimée", heure: "10:00" }), await m.creer({ titre: "Déplacée", heure: "10:00" }), await m.creer({ titre: "Renommée", heure: "10:00" })];
  await m.chaque(a("09:50"), a("09:58")); await m.geste({ sur: f, type: "t.cocher" }, { sur: s, type: "t.supprimer" }, { sur: d, type: "t.modifier", champs: { heure: "10:20" } }, { sur: r, type: "t.modifier", champs: { titre: "Autre nom" } }); await m.chaque(a("09:59"), a("10:30"));
  assert.deepEqual(jouees(await m.dits(recus)), ["Autre nom | 10:00", "Déplacée | 10:20"]);
  await m.geste({ sur: d, type: "t.modifier", champs: { heure: "10:35" } }); await m.geste({ sur: d, type: "t.modifier", champs: { heure: "10:20" } }); await m.chaque(a("10:31"), a("10:40")); assert.equal(recus.length, 2, "remise à une heure déjà dite : rien de plus");
});
test("tâche répétée : chaque fois une fois ; faite en avance, elle se tait jusqu'à la suivante", async (t) => {
  const recus = service(t), m = await pose(t), k = await m.creer({ titre: "Arroser", heure: "09:00", repete: { u: "j", n: 1 }, rappels: [0, 1440] });
  await m.chaque(a("08:58"), a("09:02")); await m.geste({ sur: k, type: "t.cocher" }); await m.chaque(a("09:03"), a("09:06")); assert.deepEqual(jouees(await m.dits(recus)), ["Arroser | 09:00".replace("09", "9")]);   // la veille de demain, 9:00, est déjà passée
  await m.aller(a("08:30", "2027-01-14")); await m.geste({ sur: k, type: "t.cocher" }); await m.chaque(a("08:55", "2027-01-14"), a("09:05", "2027-01-14")); assert.deepEqual(jouees((await m.dits(recus)).slice(1)), ["Arroser | Demain 9:00"], "faite en avance : seulement la veille de la prochaine fois");
  await m.chaque(a("08:58", "2027-01-15"), a("09:02", "2027-01-15")); assert.equal(recus.length, 3);
});
test("heure déjà passée : rien, ni pour une tâche créée après coup, ni en activant les rappels plus tard, ni au tout premier passage", async (t) => {
  const recus = service(t), m = await pose(t, []); await m.creer({ heure: "07:59" }); await m.creer({ heure: "08:05" }); await m.chaque(T, a("08:20")); assert.equal(recus.length, 0);
  const tel = await telephone("tard"); m.tels.push(tel); await appel(worker, m.env, "/api/rappels", { cookie: m.c, json: { abonnement: tel.abonnement, appareil: "iPhone", activer: true } }); await m.creer({ heure: "08:10" }); await m.chaque(a("08:21"), a("08:30")); assert.equal(recus.length, 0);
  const n = await pose2(t); assert.equal(n, 0);
  async function pose2(t2) { const e = monde(), c = await entrer(worker, e), u = await telephone("premier"); await appel(worker, e, "/api/rappels", { cookie: c, json: { abonnement: u.abonnement, appareil: "iPhone", activer: true } }); await appel(worker, e, "/api/gestes", { cookie: c, json: { gestes: [{ op: id(), sur: id(), type: "t.creer", titre: "Ce matin", jour: JOUR, heure: "08:25", t: T }] } }); await passage(e, a("08:31")); return e.BASE.lignes("envois").length; }
});
test("un passage manqué est rattrapé ; au-delà de dix minutes, non", async (t) => {
  const recus = service(t), m = await pose(t); await m.creer({ titre: "Un", heure: "10:00" }); await m.creer({ titre: "Deux", heure: "11:00" }); await m.aller(a("09:58")); await m.aller(a("10:04")); assert.equal(recus.length, 1);
  await m.aller(a("10:50")); await m.aller(a("11:11")); await m.chaque(a("11:12"), a("11:15")); assert.equal(recus.length, 1);
  await m.creer({ titre: "Trois", heure: "12:00" }); await m.aller(a("11:59")); const vrai = m.env.BASE.batch.bind(m.env.BASE); let casse = true; m.env.BASE.batch = async (l) => { if (casse) throw new Error("base en panne"); return vrai(l); }; t.mock.method(console, "error", () => {});
  await m.aller(a("12:00")); casse = false; await m.aller(a("12:01")); assert.equal(recus.length, 2, "base en panne une minute : le rappel part à la suivante");
});
test("deux appareils : chacun le sien, une fois, même si des passages se croisent ; une adresse morte n'empêche pas l'autre", async (t) => {
  const recus = service(t, (n, url) => new Response(null, { status: url.endsWith("/mort") ? 410 : 201 })), m = await pose(t, ["un", "deux", "mort"]); await m.creer({ heure: "10:00" }); await m.aller(a("09:59"));
  t.mock.timers.setTime(a("10:00")); await Promise.all([passage(m.env, a("10:00")), passage(m.env, a("10:00")), passage(m.env, a("10:00") + 900)]); await m.chaque(a("10:01"), a("10:05"));
  assert.deepEqual(recus.map((r) => r.url.split("/").pop()).sort(), ["deux", "mort", "un"]); assert.deepEqual(m.env.BASE.lignes("abonnements").map((x) => x.etat).sort(), ["actif", "actif", "expire"]);
  await m.creer({ heure: "10:10" }); await m.chaque(a("10:09"), a("10:11")); assert.equal(recus.length, 5);
});
test("service en panne : retenté chaque minute sous la même étiquette ; faite entre-temps, il ne part plus", async (t) => {
  let code = 503; const recus = service(t, () => new Response(null, { status: code })), m = await pose(t), k = await m.creer({ titre: "Un", heure: "10:00" }); await m.chaque(a("09:59"), a("10:01")); code = 201; await m.chaque(a("10:02"), a("10:05"));
  const n = await m.dits(recus); assert.equal(recus.length, 3); assert.equal(new Set(n.map((x) => x.tag)).size, 1); assert.equal(m.env.BASE.lignes("envois")[0].etat, "envoye"); assert.ok(k);
  code = 503; const j = await m.creer({ titre: "Deux", heure: "10:10" }); await m.chaque(a("10:09"), a("10:10")); await m.geste({ sur: j, type: "t.cocher" }); code = 201; await m.chaque(a("10:11"), a("10:13")); assert.equal(recus.length, 4); assert.equal(m.env.BASE.lignes("envois").find((x) => x.tache === j).etat, "remplace");
});
test("sous-tâches : prévenues comme les autres, sauf si la tâche mère est faite ou supprimée", async (t) => {
  const recus = service(t), m = await pose(t), mere = await m.creer({ titre: "Mère", jour: null }); await m.creer({ titre: "Fille", parent: mere, heure: "10:00" }); await m.creer({ titre: "Fille 2", parent: mere, heure: "11:00" }); await m.chaque(a("09:59"), a("10:01")); assert.deepEqual(jouees(await m.dits(recus)), ["Fille | 10:00"]);
  await m.geste({ sur: mere, type: "t.cocher" }); await m.chaque(a("10:59"), a("11:01")); assert.equal(recus.length, 1);
});
test("changements d'heure : à l'heure de la montre, une seule fois, même quand 2 h 30 existe deux fois", async (t) => {
  const recus = service(t), m = await pose(t, ["un"], paris("2027-03-27T12:00:00+01:00")); await m.creer({ titre: "Été", jour: "2027-03-28", heure: "09:00", rappels: [0, 1440] }); await m.creer({ titre: "Hiver", jour: "2027-10-31", heure: "02:30" }); await m.chaque(paris("2027-03-28T08:58:00+02:00"), paris("2027-03-28T09:02:00+02:00")); assert.deepEqual(jouees(await m.dits(recus)), ["Été | 9:00"]);
  await m.chaque(paris("2027-10-31T01:55:00+02:00"), paris("2027-10-31T03:05:00+01:00")); assert.equal(recus.length, 2);
});
test("à la minute pleine : le passage attend, puis lit les tâches telles qu'elles sont à ce moment-là", async (t) => {
  const recus = service(t), m = await pose(t), f = await m.creer({ titre: "Faite à la dernière seconde", heure: "10:00" }); await m.creer({ titre: "À l'heure", heure: "10:00" }); await m.aller(a("09:59")); t.mock.timers.setTime(a("09:59") + 28e3); let attendu = 0;
  await chaqueMinute(m.env, a("09:59"), async (ms) => { attendu = ms; assert.equal(recus.length, 0); t.mock.timers.setTime(a("10:00") - 3e3); await m.geste({ sur: f, type: "t.cocher" }); t.mock.timers.setTime(a("10:00")); }); assert.equal(attendu, 32e3); assert.deepEqual(jouees(await m.dits(recus)), ["À l'heure | 10:00"]);
});
test("les gestes : annuler rend l'ancien rappel ; l'état et la sauvegarde le portent ; les vieux envois s'en vont, un par jour suffit", async (t) => {
  const recus = service(t), m = await pose(t), k = await m.creer({ heure: "10:00", rappels: [5] }), op = id(); await m.geste({ op, sur: k, type: "t.modifier", champs: { rappels: [] } }); const lu = async () => (await (await appel(worker, m.env, "/api/etat", { cookie: m.c })).json()).taches.find((x) => x.id === k).rappels; assert.deepEqual(await lu(), []);
  await m.geste({ sur: k, type: "t.annuler", cible: op }); assert.deepEqual(await lu(), [5]); assert.ok((await (await appel(worker, m.env, "/api/export?format=json", { cookie: m.c })).text()).includes('"rappels": "[5]"')); await m.chaque(a("09:54"), a("09:56")); assert.equal(recus.length, 1);
  await m.aller(paris("2027-02-20T00:59:00+01:00")); assert.equal(m.env.BASE.lignes("envois").length, 1); await m.aller(paris("2027-02-20T01:00:00+01:00")); assert.equal(m.env.BASE.lignes("envois").length, 0);
});
test("base en panne pendant l'envoi : rien n'est perdu, le rappel part à la minute suivante, une seule fois", async (t) => {
  const recus = service(t), m = await pose(t); await m.creer({ titre: "Un", heure: "10:00" }); await m.aller(a("09:59")); t.mock.method(console, "error", () => {});
  const vrai = m.env.BASE.prepare.bind(m.env.BASE); let panne = null; m.env.BASE.prepare = (x) => { if (panne?.test(x)) throw new Error("base en panne"); return vrai(x); };
  let k = 0; for (const quoi of [/FROM abonnements WHERE id/, /FROM jetons/, /SET etat = 'part'/]) { panne = quoi; await m.aller(a("10:0" + k++)); assert.equal(recus.length, 0, String(quoi)); assert.equal(m.env.BASE.lignes("envois")[0].etat, "attend", String(quoi)); }
  panne = null; await m.chaque(a("10:03"), a("10:09")); assert.equal(recus.length, 1); assert.equal(m.env.BASE.lignes("envois")[0].etat, "envoye");
});
test("signature refusée : une neuve à la minute suivante ; toujours refusée, il s'arrête et le dit", async (t) => {
  let code = 403; const recus = service(t, () => new Response(null, { status: code })), m = await pose(t); t.mock.method(console, "error", () => {}); await m.creer({ titre: "Un", heure: "10:00" }); await m.chaque(a("09:59"), a("10:00")); code = 201; await m.chaque(a("10:01"), a("10:03"));
  assert.equal(recus.length, 2); assert.notEqual(recus[0].h.get("Authorization"), recus[1].h.get("Authorization")); assert.equal(m.env.BASE.lignes("envois")[0].etat, "envoye");
  code = 403; await m.creer({ titre: "Deux", heure: "10:10" }); await m.chaque(a("10:09"), a("10:18")); assert.equal(recus.length, 5); assert.equal(m.env.BASE.lignes("envois")[1].etat, "refuse"); assert.equal(m.env.BASE.lignes("abonnements")[0].etat, "actif");
});
test("l'heure retirée : « 5 min avant » se tait, « la veille » reste, à 9 h", async (t) => {
  const recus = service(t), m = await pose(t), k = await m.creer({ titre: "Un", jour: "2027-01-14", heure: "10:00", rappels: [5, 1440] }); await m.geste({ sur: k, type: "t.modifier", champs: { heure: null } }); await m.chaque(a("08:58"), a("09:02")); await m.chaque(a("08:55", "2027-01-14"), a("10:05", "2027-01-14"));
  assert.deepEqual(jouees(await m.dits(recus)), ["Un | Demain"]);
});
