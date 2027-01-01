// Les fuseaux horaires : une heure écrite reste la même partout, c'est l'instant qui change. Tous les fuseaux connus du système, les
// changements d'heure, les deux côtés de la ligne de changement de date ; puis le serveur : rappels jamais deux fois, jamais en rafale.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { appel, entrer, id, monde, telephone } from "./outils.mjs";
import { DOFFICE, avecFuseau, decalage, enLocal, fuseau, fuseauValide, heureLocale, instantLocal, jourLocal, memeHeure, minuitLocal, nomSur, poserFuseau } from "../public/app/fuseau.js";
import { VILLES, chercherVille, deVille, nomFuseau } from "../public/app/villes.js";
import { appliquer, avecRepere, dans, plus, reporterAttentes } from "../public/app/regles.js";
import { appliquerTache, faitesDuJour, lire, vueAujourdhui } from "../public/app/taches.js";
import { SANS_HEURE, annonce, instantDe, momentsDe } from "../public/app/moments.js";
import { ID_REGLAGES, appliquerReglage } from "../public/app/couleur.js";
import { enTexte, nomFichier } from "../src/export.js";
import { SORTES } from "../src/gestes.js";
import { passage } from "../src/rappels.js";
const { default: worker } = await import("../src/worker.js");
const z = (s) => Date.parse(s), MN = 60e3, H = 60 * MN, TOUS = Intl.supportedValuesOf("timeZone");

test("plus rien n'est calculé à l'heure de Paris : un seul endroit la nomme, le fuseau d'office", () => {
  const ou = []; for (const d of ["../src/", "../public/app/"]) for (const f of readdirSync(new URL(d, import.meta.url)).filter((n) => n.endsWith(".js"))) for (const l of readFileSync(new URL(d + f, import.meta.url), "utf8").split("\n")) if (/Europe\/Paris|getTimezoneOffset|toLocale(?:Date|Time)String/.test(l)) ou.push(f);
  assert.deepEqual(ou, ["fuseau.js", "ical.js", "villes.js"]); assert.equal(fuseau(), DOFFICE);
  for (const f of ["discover", "main", "vues-taches"]) assert.ok(!/DateTimeFormat\((?![^)]*timeZone: "UTC")/.test(readFileSync(new URL(`../public/app/${f}.js`, import.meta.url), "utf8")), f);
});
test("chaque fuseau du système : l'heure écrite se retrouve, le jour commence à son début, aucune heure ne recule", () => {
  let n = 0;
  for (const f of TOUS) avecFuseau(f, () => {
    for (let j = "2027-01-01"; j < "2028-01-03"; j = plus(j, 1)) {
      const m = minuitLocal(j); assert.equal(jourLocal(m), j, f); assert.equal(jourLocal(m - 1), plus(j, -1), `${f} ${j} : la minute d'avant est la veille`);
      const change = decalage(m) !== decalage(minuitLocal(plus(j, 1))); let avant = m - 1;
      for (const h of change ? Array.from({ length: 96 }, (_, k) => `${String(k >> 2).padStart(2, "0")}:${String((k % 4) * 15).padStart(2, "0")}`) : ["09:00", "23:59"]) {
        const i = instantLocal(j, h); n++; if (!change) assert.equal(`${jourLocal(i)} ${heureLocale(i)}`, `${j} ${h}`, f); else { assert.ok(i >= avant || heureLocale(avant) > h, `${f} ${j} ${h}`); assert.ok(jourLocal(i) === j || (h >= "23:00" && heureLocale(i) < "01:00"), `${f} ${j} ${h}`); }   // à Nuuk, 23 h n'existe pas le 27 mars : 23 h 30 devient 0 h 30
        avant = i;
      }
    }
  });
  assert.ok(n > 3e5);
});
test("l'avance d'un fuseau ne change qu'à un quart d'heure rond, et se lit comme le système la dit", () => {
  for (const f of TOUS) {
    const F = new Intl.DateTimeFormat("sv-SE", { timeZone: f, dateStyle: "short", timeStyle: "short" }), vrai = (ms) => Date.parse(F.format(ms).replace(" ", "T") + "Z") - Math.floor(ms / MN) * MN;
    for (let t = z("2026-12-01T00:00:00Z"); t < z("2028-02-01T00:00:00Z"); t += 7 * 24 * H) {
      let a = t, b = t + 7 * 24 * H; if (vrai(a) === vrai(b)) continue; while (b - a > MN) { const m = Math.floor((a + b) / 2 / MN) * MN; if (vrai(m) === vrai(t)) a = m; else b = m; }
      assert.equal(b % (15 * MN), 0, f); for (const ms of [b - 1, b, b + 14 * MN]) assert.equal(decalage(ms, f), vrai(ms), `${f} ${new Date(ms).toISOString()}`);
    }
  }
});
test("heures qui n'existent pas, heures qui existent deux fois, demi-heures et quarts d'heure, ligne de changement de date", () => {
  const i = (f, j, h) => new Date(instantLocal(j, h, f)).toISOString().slice(0, 16);
  assert.equal(i("Europe/Paris", "2027-03-28", "02:30"), "2027-03-28T01:30", "2 h 30 n'existe pas : 3 h 30"); assert.equal(i("Europe/Paris", "2027-10-31", "02:30"), "2027-10-31T00:30", "deux fois 2 h 30 : la première");
  assert.equal(i("America/Toronto", "2027-03-14", "02:30"), "2027-03-14T07:30"); assert.equal(i("America/Toronto", "2027-11-07", "01:30"), "2027-11-07T05:30");
  assert.equal(i("Asia/Dubai", "2027-07-01", "09:00"), "2027-07-01T05:00"); assert.equal(i("Asia/Calcutta", "2027-01-15", "09:00"), "2027-01-15T03:30"); assert.equal(i("Asia/Katmandu", "2027-01-15", "09:00"), "2027-01-15T03:15"); assert.equal(i("America/St_Johns", "2027-01-15", "09:00"), "2027-01-15T12:30");
  assert.equal(i("Australia/Lord_Howe", "2027-10-03", "02:10"), "2027-10-02T15:40", "là-bas, l'heure d'été n'avance que de 30 minutes"); assert.equal(i("Pacific/Chatham", "2027-01-15", "09:00"), "2027-01-14T19:15");
  const t = z("2027-01-15T10:30:00Z"); assert.equal(jourLocal(t, "Pacific/Kiritimati"), "2027-01-16"); assert.equal(jourLocal(t, "Pacific/Pago_Pago"), "2027-01-14"); assert.equal(jourLocal(t, "Europe/Paris"), "2027-01-15");
  assert.equal(heureLocale(t, "Pacific/Kiritimati"), "00:30"); assert.equal(heureLocale(t, "Pacific/Pago_Pago"), "23:30"); assert.equal(enLocal(t).toISOString().slice(0, 16), "2027-01-15T11:30");
  assert.equal(i("America/Havana", "2027-11-07", "00:30"), "2027-11-07T04:30", "à Cuba, minuit et demi existe deux fois"); assert.equal(heureLocale(minuitLocal("2027-03-14", "America/Havana"), "America/Havana"), "01:00", "et le jour du passage à l'heure d'été commence à 1 h");
});
test("un nom de fuseau : reconnu, rendu lisible partout, refusé s'il est faux", () => {
  for (const f of ["Asia/Dubai", "America/Argentina/Buenos_Aires", "America/Port-au-Prince", "Europe/Kyiv", "UTC"]) assert.ok(fuseauValide(f), f);
  for (const f of ["", null, 3, "Mars/Olympus", "+02:00", "Asia/Dubai\n", "../../etc", "Europe/Paris'; DROP", "A".repeat(80), {}, "constructor"]) assert.ok(!fuseauValide(f), String(f));
  assert.equal(nomSur("Europe/Kyiv"), "Europe/Kiev"); poserFuseau("nimporte"); assert.equal(fuseau(), DOFFICE); poserFuseau(null); assert.equal(fuseau(), DOFFICE);
  assert.equal(avecFuseau("Asia/Dubai", () => fuseau()), "Asia/Dubai"); assert.throws(() => avecFuseau("Asia/Dubai", () => { throw new Error("x"); })); assert.equal(fuseau(), DOFFICE, "remis, même après une erreur");
  assert.ok(memeHeure("Europe/Paris", "Europe/Madrid")); assert.ok(!memeHeure("Europe/Paris", "Africa/Tunis", z("2027-07-01T00:00:00Z"))); assert.ok(!memeHeure("Europe/Paris", "Africa/Tunis", z("2027-01-01T00:00:00Z")), "l'hiver, la même heure, mais pas l'été");
});
test("les villes : toutes ont un fuseau valide, la recherche se fait par ville ou par pays, sans accent", () => {
  for (const v of VILLES) assert.ok(fuseauValide(v.fuseau), v.ville); const q = (s) => chercherVille(s).map((v) => v.ville);
  assert.equal(new Set(VILLES.filter((v) => v.tete).map((v) => v.fuseau)).size, VILLES.filter((v) => v.tete).length, "un fuseau, une ligne");
  assert.deepEqual(q("bali"), ["Bali"]); assert.equal(chercherVille("Bali")[0].fuseau, "Asia/Makassar"); assert.equal(q("dubai")[0], "Dubaï"); assert.ok(q("canada").includes("Vancouver")); assert.equal(q("new y")[0], "New York"); assert.deepEqual(q("zzz"), []); assert.deepEqual(q(" "), []);
  assert.equal(nomFuseau("Asia/Dubai"), "Dubaï"); assert.equal(nomFuseau("Asia/Kolkata"), "Delhi"); assert.equal(nomFuseau("Europe/Kyiv"), "Kiev"); assert.equal(nomFuseau("America/Indiana/Tell_City"), "Tell City"); for (const f of TOUS) assert.ok(nomFuseau(f), f);
  assert.deepEqual(["Dubaï", "Abidjan", "Le Caire", "La Havane", "Helsinki", "Hong Kong", "Yaoundé", "Îles Chatham"].map(deVille), ["de Dubaï", "d’Abidjan", "du Caire", "de La Havane", "d’Helsinki", "de Hong Kong", "de Yaoundé", "des Îles Chatham"]);
});
test("aujourd'hui, en retard, répétitions, ajout écrit, terminées, plus tard, export : tout suit le fuseau", () => {
  const t = z("2027-01-15T22:30:00Z"), creer = (o) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", t, titre: "Essai", ...o }), a = creer({ jour: "2027-01-15" }), b = creer({ jour: "2027-01-16", repete: { u: "j", n: 1 } });   // 23 h 30 à Paris, 2 h 30 le 16 à Dubaï, 17 h 30 à Montréal
  const vu = (f) => avecFuseau(f, () => { const v = vueAujourdhui([a, b], t); return [v.auj, v.retard.length, v.jour.length].join(" "); }); assert.equal(vu("Europe/Paris"), "2027-01-15 0 1"); assert.equal(vu("Asia/Dubai"), "2027-01-16 1 1"); assert.equal(vu("America/Toronto"), "2027-01-15 0 1");
  const dit = (f, s) => avecFuseau(f, () => { const l = lire(s, { t }); return [l.jour, l.heure].join(" "); }); assert.equal(dit("Europe/Paris", "Appeler demain 9h"), "2027-01-16 09:00"); assert.equal(dit("Asia/Dubai", "Appeler demain 9h"), "2027-01-17 09:00"); assert.equal(dit("America/Toronto", "Appeler 18h"), "2027-01-15 18:00"); assert.equal(dit("Europe/Paris", "Appeler 18h"), "2027-01-16 18:00", "18 h est passé à Paris");
  const coche = (f) => avecFuseau(f, () => appliquerTache(b, { op: id(), sur: b.id, type: "t.cocher", t }).jour); assert.equal(coche("Asia/Dubai"), "2027-01-17"); const faite = appliquerTache(a, { op: id(), sur: a.id, type: "t.cocher", t }); assert.equal(avecFuseau("Asia/Dubai", () => faitesDuJour([faite], t + 2 * H).length), 1); assert.equal(avecFuseau("Europe/Paris", () => faitesDuJour([faite], t + 2 * H).length), 0);
  assert.equal(new Date(avecFuseau("Asia/Dubai", () => dans(t, 7))).toISOString(), "2027-01-22T20:00:00.000Z"); assert.equal(new Date(dans(t, 7)).toISOString(), "2027-01-21T23:00:00.000Z");
  assert.match(avecFuseau("Asia/Dubai", () => nomFichier(t, "txt")), /2027-01-16\.txt$/); assert.match(avecFuseau("Asia/Dubai", () => enTexte({ idees: [], projets: [] }, t)), /16\/01\/2027/);
});
test("rappels : 9 h reste 9 h ; la veille, 5 min avant, un instant précis et une tâche sans heure aussi", () => {
  const t = { etat: "active", titre: "X", jour: "2027-03-28", heure: "09:00", rappels: [0, 5, 1440, "2027-03-27T18:30"] }, h = (f) => avecFuseau(f, () => momentsDe(t).map((m) => `${jourLocal(m.ms).slice(8)} ${heureLocale(m.ms)}`).join(", "));
  for (const f of ["Europe/Paris", "Asia/Dubai", "Asia/Katmandu", "America/St_Johns", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Australia/Lord_Howe"]) { assert.equal(h(f), "27 09:00, 27 18:30, 28 08:55, 28 09:00", f); avecFuseau(f, () => { assert.equal(heureLocale(instantDe({ jour: "2027-03-28" }, 0)), SANS_HEURE); assert.equal(annonce(t, 0, instantDe(t, 0)).corps, "9:00"); }); }
});
test("idées remises à plus tard : elles reviennent le matin du même jour, là-bas ; une idée revenue ne se recache pas", () => {
  const t = z("2027-01-15T10:00:00Z"), i = (attend, o = {}) => ({ id: id(), texte: "x", etat: "active", attend, cree: t - 1e9, ...o }), a = i(dans(t, 7)), b = i(t - H), c = i(dans(t, 1)), d = i(t + 3 * MN), l = [a, b, c, d];
  const dubai = reporterAttentes(l, null, "Asia/Dubai", t); assert.deepEqual(dubai.map((x) => new Date(x.attend).toISOString().slice(0, 16)), ["2027-01-21T20:00", "2027-01-15T20:00"]); assert.deepEqual(reporterAttentes(dubai, "Asia/Dubai", "Europe/Paris", t).map((x) => x.attend), [a.attend, c.attend], "et retour : comme avant");
  assert.deepEqual(reporterAttentes(l, null, "Europe/Madrid", t), []); assert.deepEqual(reporterAttentes(l, "Europe/Paris", null, t), []);
  const revue = appliquer(a, { op: id(), idee: a.id, type: "revoir", t }); avecFuseau("America/Toronto", () => { const r = appliquer(revue, { op: id(), idee: a.id, type: "annuler", cible: id(), t: t + MN }, [], { attend: a.attend, etat: "active", texte: "x" }); assert.equal(r.attend, minuitLocal("2027-01-22"), "annuler, après le voyage : le matin aussi"); });
  const villes = ["Europe/Paris", "Asia/Dubai", "America/Vancouver", "Asia/Tokyo", "Pacific/Auckland", "Pacific/Apia", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Pacific/Honolulu"];
  for (const q of [z("2027-01-15T10:00:00Z"), z("2027-07-15T10:00:00Z")]) for (const de of villes) for (const f of villes) {   // remise à plus tard ici, « Annuler » là-bas, même à un jour d'écart
    const o = avecFuseau(de, () => ({ jour: jourLocal(dans(q, 7)), avant: avecRepere({ attend: dans(q, 7), etat: "active", texte: "x" }) })), r = avecFuseau(f, () => appliquer({ ...a, attend: q }, { op: id(), idee: a.id, type: "annuler", cible: id(), t: q + MN }, [], o.avant));
    assert.equal(r.attend, minuitLocal(o.jour, f), `${de} → ${f}`); assert.ok(!("fuseau" in r));
  }
  assert.deepEqual(reporterAttentes(l, null, "Nulle/Part", t), [], "un nom que cet appareil ne connaît pas : rien ne casse");
});
test("le geste : il garde le reste, refuse un faux nom ; un vieux téléphone n'y touche pas", () => {
  const op = (o) => ({ op: id(), sur: ID_REGLAGES, type: "r.poser", t: 1, ...o }), d = appliquerReglage({ couleur: "bleu", rappels: [5], icone: null, mode: "clair" }, op({ fuseau: "Asia/Dubai" }));
  assert.deepEqual(d, { id: ID_REGLAGES, couleur: "bleu", rappels: [5], icone: null, mode: "clair", fuseau: "Asia/Dubai", agenda: null }); assert.equal(appliquerReglage(d, op({ fuseau: "Asia/Dubai" })), undefined); assert.equal(appliquerReglage(d, op({ fuseau: "Nulle/Part" })), undefined); assert.equal(appliquerReglage(d, op({ couleur: "vert" })).fuseau, "Asia/Dubai"); assert.equal(appliquerReglage(null, op({ fuseau: "Europe/Kyiv" })).fuseau, "Europe/Kiev");
});

// --- Le serveur ---
async function pose(t, debut, repondre = () => 201) {
  t.mock.timers.enable({ apis: ["Date"], now: debut }); let envois = 0; t.mock.method(globalThis, "fetch", async (u, o) => { recus.push(o.body); return new Response(null, { status: repondre(++envois) }); }); t.mock.method(console, "error", () => {});
  const recus = [], env = monde(), c = await entrer(worker, env), tel = await telephone("un"); await appel(worker, env, "/api/rappels", { cookie: c, json: { abonnement: tel.abonnement, appareil: "iPhone", activer: true } });
  const geste = async (...l) => (await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: l.map((g) => ({ op: id(), t: Date.now(), ...g })) } })).json(), fuseauVers = (f) => geste({ sur: ID_REGLAGES, type: "r.poser", fuseau: f });
  const creer = async (o) => { const k = id(); await geste({ sur: k, type: "t.creer", titre: "Appeler", jour: "2027-01-15", ...o }); return k; };
  const chaque = async (de, a) => { for (let m = de; m <= a; m += MN) { t.mock.timers.setTime(m); await passage(env, m); } }, dits = () => Promise.all(recus.map(async (x) => { const { notification: n } = await tel.lire(x); return `${n.title} ${n.body}`; }));
  return { env, c, geste, fuseauVers, creer, chaque, dits, recus, etat: async () => (await appel(worker, env, "/api/etat", { cookie: c })).json() };
}
test("serveur : vers l'ouest, un rappel déjà sonné ne sonne pas une deuxième fois ; le suivant sonne à son heure là-bas", async (t) => {
  const m = await pose(t, z("2027-01-15T07:50:00Z")); await m.creer({ titre: "Neuf", heure: "09:00" }); await m.creer({ titre: "Onze", heure: "11:00" });
  await m.chaque(z("2027-01-15T07:55:00Z"), z("2027-01-15T08:05:00Z")); assert.deepEqual(await m.dits(), ["Neuf 9:00"]); await m.fuseauVers("America/Toronto");
  await m.chaque(z("2027-01-15T09:55:00Z"), z("2027-01-15T10:05:00Z")); assert.equal(m.recus.length, 1, "11 h à Paris : il n'est que 5 h à Montréal"); await m.chaque(z("2027-01-15T13:55:00Z"), z("2027-01-15T14:05:00Z")); assert.equal(m.recus.length, 1, "9 h à Montréal : déjà sonné à Paris");
  await m.chaque(z("2027-01-15T15:55:00Z"), z("2027-01-15T16:05:00Z")); assert.deepEqual(await m.dits(), ["Neuf 9:00", "Onze 11:00"]);
});
test("serveur : vers l'est, les rappels passés là-bas ne partent pas en rafale ; la ligne de changement de date non plus", async (t) => {
  const m = await pose(t, z("2027-01-15T06:00:00Z")); for (const h of ["08:00", "09:00", "10:00", "13:00"]) await m.creer({ titre: h, heure: h, rappels: [0, 5] }); await m.creer({ titre: "Hier", jour: "2027-01-14", heure: "20:00" }); await m.chaque(z("2027-01-15T06:00:00Z"), z("2027-01-15T06:03:00Z"));
  await m.fuseauVers("Asia/Tokyo"); await m.chaque(z("2027-01-15T06:04:00Z"), z("2027-01-15T06:30:00Z")); assert.equal(m.recus.length, 0, "15 h 04 à Tokyo : tout est passé, rien ne part");
  await m.fuseauVers("Pacific/Pago_Pago"); await m.chaque(z("2027-01-15T06:31:00Z"), z("2027-01-15T07:05:00Z")); assert.deepEqual(await m.dits(), ["Hier 20:00"], "là-bas, c'est encore la veille, 20 h");
  await m.fuseauVers("Pacific/Kiritimati"); await m.chaque(z("2027-01-15T07:06:00Z"), z("2027-01-15T07:30:00Z")); await m.fuseauVers("Europe/Paris"); await m.chaque(z("2027-01-15T07:31:00Z"), z("2027-01-15T09:05:00Z")); const d = await m.dits(); assert.equal(d.length, 5); assert.deepEqual(d.slice(1), ["09:00 Dans 5 min · 9:00", "09:00 9:00", "10:00 Dans 5 min · 10:00", "10:00 10:00"]);
});
test("serveur : un rappel qui n'est pas arrivé avant le voyage sonne quand même, une fois, à son heure là-bas", async (t) => {
  let panne = true; const m = await pose(t, z("2027-01-15T07:50:00Z"), () => (panne ? 503 : 201)); await m.creer({ titre: "Neuf", heure: "09:00" }); await m.chaque(z("2027-01-15T07:59:00Z"), z("2027-01-15T08:02:00Z")); const n = m.recus.length; assert.ok(n >= 1); assert.equal(m.env.BASE.lignes("envois")[0].etat, "attend");
  panne = false; await m.fuseauVers("America/Toronto"); await m.chaque(z("2027-01-15T08:03:00Z"), z("2027-01-15T08:20:00Z")); assert.equal(m.recus.length, n); assert.deepEqual(m.env.BASE.lignes("envois").map((e) => [e.etat, e.moment]), [["remplace", null]]);
  await m.chaque(z("2027-01-15T13:58:00Z"), z("2027-01-15T14:10:00Z")); assert.equal(m.recus.length, n + 1); assert.deepEqual(m.env.BASE.lignes("envois").map((e) => e.etat), ["remplace", "envoye"]);
});
test("serveur : le changement d'heure pendant la nuit, demi-heures et quarts d'heure : à la minute, une fois", async (t) => {
  const m = await pose(t, z("2027-03-27T20:00:00Z")); await m.creer({ titre: "Nuit", jour: "2027-03-28", heure: "02:30" }); await m.creer({ titre: "Matin", jour: "2027-03-28", heure: "09:00", rappels: [0, 1440] }); await m.chaque(z("2027-03-28T00:00:00Z"), z("2027-03-28T02:00:00Z")); assert.deepEqual(await m.dits(), ["Nuit 2:30"]); await m.chaque(z("2027-03-28T06:55:00Z"), z("2027-03-28T07:05:00Z")); assert.deepEqual(await m.dits(), ["Nuit 2:30", "Matin 9:00"]);
  await m.fuseauVers("Asia/Katmandu"); await m.creer({ titre: "Katmandou", jour: "2027-03-29", heure: "09:10" }); await m.chaque(z("2027-03-29T03:20:00Z"), z("2027-03-29T03:30:00Z")); assert.equal((await m.dits()).at(-1), "Katmandou 9:10"); assert.equal(m.env.BASE.lignes("envois").at(-1).du, z("2027-03-29T03:25:00Z"));
});
test("serveur : le réglage se garde, suit les idées remises à plus tard, l'historique et l'export ; envoyé deux fois, il ne change qu'une fois", async (t) => {
  const m = await pose(t, z("2027-01-15T22:30:00Z")), i = [id(), id(), id()]; await m.geste({ idee: i[0], type: "creer", texte: "Un", delai: 7 }, { idee: i[1], type: "creer", texte: "Deux" }, { idee: i[2], type: "creer", texte: "Trois", delai: 7 });
  const g = { op: id(), sur: ID_REGLAGES, type: "r.poser", fuseau: "Asia/Dubai", t: Date.now() }, r = await m.geste(g); assert.equal(r.reglages[0].fuseau, "Asia/Dubai"); assert.deepEqual(r.idees.map((x) => x.id).sort(), [i[0], i[2]].sort(), "les appareils reçoivent les nouvelles dates");
  const e = await m.etat(), de = (k) => new Date(e.idees.find((x) => x.id === k).attend).toISOString(); assert.equal(de(i[0]), "2027-01-21T20:00:00.000Z"); assert.equal(de(i[1]), "2027-01-15T22:30:00.000Z"); await m.geste(g); assert.deepEqual((await m.etat()).idees, e.idees);
  await m.geste({ idee: i[1], type: "delai", n: 1 }); assert.equal(new Date((await m.etat()).idees.find((x) => x.id === i[1]).attend).toISOString(), "2027-01-16T20:00:00.000Z", "demain, à Dubaï, c'est le 17");
  const txt = await appel(worker, m.env, "/api/export", { cookie: m.c }); assert.match(txt.headers.get("Content-Disposition"), /2027-01-16/); assert.match(await txt.text(), /export du 16\/01\/2027/); const j = await (await appel(worker, m.env, "/api/export?format=json", { cookie: m.c })).json(); assert.equal(j.reglages[0].fuseau, "Asia/Dubai"); assert.equal(fuseau(), DOFFICE, "rien ne déborde sur la demande suivante");
});
test("serveur : léger même avec deux mille idées et cinq cents tâches", async (t) => {
  const m = await pose(t, z("2027-01-15T07:50:00Z")), ins = m.env.BASE.db.prepare("INSERT INTO idees (id, texte, cree, attend, passages, etat, source, maj) VALUES (?, 'x', 1, ?, 0, 'active', 'clavier', 1)"), it = m.env.BASE.db.prepare("INSERT INTO taches (id, titre, note, jour, heure, priorite, etiquettes, ordre, etat, fois, tour, cree, maj) VALUES (?, 'x', '', ?, '09:15', 4, '[]', 1, 'active', 0, 0, 1, 1)");
  for (let k = 0; k < 2000; k++) ins.run(id(), minuitLocal(plus("2027-01-16", k % 90))); for (let k = 0; k < 500; k++) it.run(id(), plus("2027-01-15", k % 30)); const avant = m.env.BASE.journal.length; await m.fuseauVers("Asia/Dubai"); assert.ok(m.env.BASE.journal.length - avant < 15, "une seule écriture pour toutes les idées");
  const d = performance.now(); avecFuseau("Asia/Dubai", () => { for (let k = 0; k < 500; k++) momentsDe({ etat: "active", jour: plus("2027-01-15", k % 30), heure: "09:15" }); }); assert.ok(performance.now() - d < 60); assert.equal(m.env.BASE.lignes("idees").filter((x) => x.attend === minuitLocal("2027-01-16", "Asia/Dubai")).length, 23);
});

test("serveur : un rappel en nouvel essai, puis un voyage : il ne se répète pas et ne fait pas taire le vrai", async (t) => {
  let panne = false; const m = await pose(t, z("2027-01-15T06:50:00Z"), () => (panne ? 503 : 201)); await m.creer({ titre: "Neuf", heure: "09:00", rappels: [0, 60] });
  await m.chaque(z("2027-01-15T06:59:00Z"), z("2027-01-15T07:05:00Z")); assert.equal(m.recus.length, 1); panne = true; await m.chaque(z("2027-01-15T07:59:00Z"), z("2027-01-15T08:02:00Z")); panne = false; const n = m.recus.length;
  await m.fuseauVers("Europe/London"); await m.chaque(z("2027-01-15T08:03:00Z"), z("2027-01-15T08:59:00Z")); assert.equal(m.recus.length, n, "« dans 1 h » a déjà sonné"); await m.chaque(z("2027-01-15T09:00:00Z"), z("2027-01-15T09:10:00Z")); assert.equal(m.recus.length, n + 1); assert.equal((await m.dits()).at(-1), "Neuf 9:00");
});
test("serveur : un rappel en nouvel essai dont la tâche a changé d'heure part avec les nouveaux mots, une fois", async (t) => {
  let panne = true; const m = await pose(t, z("2027-01-15T06:50:00Z"), () => (panne ? 503 : 201)), k = await m.creer({ titre: "Dix", heure: "10:00", rappels: [60] });
  await m.chaque(z("2027-01-15T07:59:00Z"), z("2027-01-15T08:01:00Z")); const n = m.recus.length; panne = false; await m.geste({ sur: k, type: "t.modifier", champs: { heure: "09:00", rappels: [0] } });
  await m.chaque(z("2027-01-15T08:02:00Z"), z("2027-01-15T08:10:00Z")); assert.equal(m.recus.length, n + 1); assert.equal((await m.dits()).at(-1), "Dix 9:00");
});
test("serveur : réponse perdue, puis le même geste : les idées déplacées reviennent encore ; deux réglages en même temps ne s'effacent pas", async (t) => {
  const m = await pose(t, z("2027-01-15T10:00:00Z")), i = id(), g = { op: id(), sur: ID_REGLAGES, type: "r.poser", fuseau: "Asia/Dubai" }; await m.geste({ idee: i, type: "creer", texte: "a", delai: 7 });
  const un = await m.geste(g), deux = await m.geste(g); assert.equal(un.idees.length, 1); assert.deepEqual(deux.idees, un.idees); assert.deepEqual(deux.reglages, un.reglages);
  const S = SORTES.reglage, x = (await m.etat()).reglages[0], ecrire = (o) => S.ecrire(m.env, { ...x, ...o }, true, Date.now(), x).run(); await ecrire({ fuseau: "Asia/Tokyo" }); await ecrire({ couleur: "vert" }); const r = (await m.etat()).reglages[0]; assert.equal(r.fuseau, "Asia/Tokyo"); assert.equal(r.couleur, "vert");
});
