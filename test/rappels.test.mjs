// Rappels, l'essai : chiffrement et signature conformes aux normes, un envoi part une fois et une seule, au bon moment, au bon appareil.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { SITE, appel, entrer, id, monde, telephone } from "./outils.mjs";
import { chiffrer, deB64, enB64, signature } from "../src/pousser.js";
import { dansUneMinute, passage } from "../src/rappels.js";
const { default: worker } = await import("../src/worker.js");
const P256 = { name: "ECDH", namedCurve: "P-256" }, enc = new TextEncoder();
const cleDe = async (pub, d) => { const p = deB64(pub), x = enB64(p.slice(1, 33)), y = enB64(p.slice(33)); return { publicKey: await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y, ext: true }, P256, true, []), privateKey: await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y, d, ext: true }, P256, true, ["deriveBits"]) }; };

// Le service d'envoi (Apple) est remplacé : aucune notification ne sort des tests.
function service(t, repondre = () => new Response(null, { status: 201 })) { const recus = []; t.mock.method(globalThis, "fetch", async (url, o) => { recus.push({ url: String(url), h: new Headers(o.headers), corps: o.body }); return repondre(recus.length); }); return recus; }
const poster = async (env, c, chemin, json) => { const r = await appel(worker, env, "/api/rappels" + chemin, { cookie: c, json }); return [r.status, await r.json()]; };
async function pose(nom) { const env = monde(), c = await entrer(worker, env), tel = await telephone(nom); assert.deepEqual(await poster(env, c, "", { abonnement: tel.abonnement, appareil: "iPhone", activer: true }), [200, { etat: "actif" }]); return { env, c, tel }; }
const envois = (env) => env.BASE.lignes("envois");

test("chiffrement : l'exemple de la norme (RFC 8291, annexe A), octet pour octet", async () => {
  const cles = await cleDe("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
  const r = await chiffrer("When I grow up, I want to be a watermelon", { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" }, { sel: deB64("DGv6ra1nlYgDCS1FRnbzlw"), cles });
  assert.equal(enB64(r), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});
test("signature : valable pour ce service, 12 heures, réutilisée tant qu'il lui reste plus d'une heure", async () => {
  const env = monde(), t = Date.now(), j = await signature(env, "https://web.push.apple.com", SITE, t), [e, p, s] = j.split("."), dit = (x) => JSON.parse(new TextDecoder().decode(deB64(x)));
  assert.deepEqual(dit(e), { typ: "JWT", alg: "ES256" }); assert.deepEqual(dit(p), { aud: "https://web.push.apple.com", exp: Math.floor((t + 12 * 3600e3) / 1000), sub: SITE });
  const cle = await crypto.subtle.importKey("raw", deB64(env.RAPPELS_PUBLIQUE), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, cle, deB64(s), enc.encode(e + "." + p)));
  assert.equal(await signature(env, "https://web.push.apple.com", SITE, t + 10 * 3600e3), j); assert.notEqual(await signature(env, "https://web.push.apple.com", SITE, t + 11.5 * 3600e3), j); assert.notEqual(await signature(env, "https://fcm.googleapis.com", SITE, t), j);
});
test("essai tout de suite : une notification, lisible par ce téléphone seul, qui ouvre l'app", async (t) => {
  const { env, c, tel } = await pose(), recus = service(t), [s, r] = await poster(env, c, "/essai", { endpoint: tel.endpoint }); assert.equal(s, 200); assert.equal(r.etat, "envoye"); assert.equal(recus.length, 1);
  const { url, h, corps } = recus[0], m = await tel.lire(corps), [e] = envois(env); assert.equal(url, tel.endpoint); assert.ok(corps.length < 4096);
  assert.equal(h.get("Content-Encoding"), "aes128gcm"); assert.equal(h.get("Urgency"), "high"); assert.equal(h.get("TTL"), "600"); assert.match(h.get("Authorization"), new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${env.RAPPELS_PUBLIQUE}$`));
  assert.equal(m.web_push, 8030); assert.equal(m.notification.navigate, `${SITE}/#rappel=${e.id}`); assert.ok(m.notification.title && m.notification.body); assert.equal(e.etat, "envoye"); assert.equal(e.statut, 201);
  assert.deepEqual(await poster(env, c, "/ouvert", { id: e.id }), [200, { ok: true }]); const vu = envois(env)[0].ouvert; assert.ok(vu > 0); await poster(env, c, "/ouvert", { id: e.id }); assert.equal(envois(env)[0].ouvert, vu);
});
test("essai dans une minute : une minute pleine, à 40 secondes au moins ; rien avant l'heure, une seule fois ensuite", async (t) => {
  const m = Date.parse("2026-12-31T10:00:00Z"); assert.equal(dansUneMinute(m), m + 60e3); assert.equal(dansUneMinute(m + 20e3), m + 60e3); assert.equal(dansUneMinute(m + 21e3), m + 120e3);
  const { env, c, tel } = await pose(), recus = service(t), [, r] = await poster(env, c, "/essai", { endpoint: tel.endpoint, minute: true }); assert.equal(r.etat, "prevu"); assert.equal(r.du % 60e3, 0); assert.ok(r.du - Date.now() >= 39e3 && r.du - Date.now() <= 100e3);
  assert.equal(await passage(env, r.du - 1), 0); assert.equal(recus.length, 0);
  await Promise.all([passage(env, r.du), passage(env, r.du), passage(env, r.du + 50)]); await passage(env, r.du + 60e3); assert.equal(recus.length, 1); assert.equal(envois(env)[0].etat, "envoye");
  await poster(env, c, "/essai", { endpoint: tel.endpoint, minute: true }); const [, r3] = await poster(env, c, "/essai", { endpoint: tel.endpoint, minute: true }); await passage(env, r3.du); assert.equal(recus.length, 2, "un nouvel essai remplace celui qui attendait");
});
test("le passage de chaque minute (scheduled) envoie ce qui est dû", async (t) => {
  const vrai = setTimeout; t.mock.method(globalThis, "setTimeout", (f, ms, ...a) => vrai(f, ms > 999 ? 0 : ms, ...a));   // la minute pleine arrive tout de suite
  const { env, c, tel } = await pose(), recus = service(t), [, r] = await poster(env, c, "/essai", { endpoint: tel.endpoint, minute: true }); let fini; await worker.scheduled({ scheduledTime: r.du, cron: "* * * * *" }, env, { waitUntil: (p) => (fini = p) }); await fini; assert.equal(recus.length, 1);
});
test("adresse morte : l'appareil passe en « expire », plus rien ne part, et il peut réactiver", async (t) => {
  const { env, c, tel } = await pose(), recus = service(t, () => new Response('{"reason":"Unregistered"}', { status: 410 })); assert.equal((await poster(env, c, "/essai", { endpoint: tel.endpoint }))[1].etat, "expire");
  assert.deepEqual(await poster(env, c, "", { abonnement: tel.abonnement, appareil: "iPhone" }), [200, { etat: "expire" }]); assert.deepEqual(await poster(env, c, "/essai", { endpoint: tel.endpoint }), [200, { etat: "expire" }]); assert.equal(recus.length, 1);
  const neuf = await telephone("neuf"); assert.equal((await poster(env, c, "", { abonnement: neuf.abonnement, appareil: "iPhone", activer: true }))[1].etat, "actif");
});
test("service en panne : nouvel essai chaque minute, dix minutes durant, jamais après", async (t) => {
  const { env, c, tel } = await pose(), recus = service(t, () => new Response(null, { status: 503 })), [, r] = await poster(env, c, "/essai", { endpoint: tel.endpoint }); assert.equal(r.etat, "attend");
  const t0 = envois(env)[0].du; for (let k = 1; k <= 14; k++) await passage(env, t0 + k * 60e3); assert.equal(recus.length, 11); assert.equal(envois(env)[0].etat, "perime");
  await poster(env, c, "/essai", { endpoint: tel.endpoint, minute: true }); await passage(env, Date.now() + 20 * 60e3); assert.equal(recus.length, 11); assert.equal(envois(env)[1].etat, "perime");
});
test("arrêter, ou changer le code d'accès : plus rien ne part", async (t) => {
  const a = await pose(), recus = service(t), [, r] = await poster(a.env, a.c, "/essai", { endpoint: a.tel.endpoint, minute: true }); assert.deepEqual(await poster(a.env, a.c, "/arret", { endpoint: a.tel.endpoint }), [200, { etat: "arrete" }]); await passage(a.env, r.du); assert.equal(recus.length, 0);
  assert.equal((await poster(a.env, a.c, "/essai", { endpoint: a.tel.endpoint }))[1].etat, "arrete");
  const b = await pose("deux"), [, r2] = await poster(b.env, b.c, "/essai", { endpoint: b.tel.endpoint, minute: true }); b.env.CODE = "un-tout-autre-code-d-acces-0123456789"; await passage(b.env, r2.du); assert.equal(recus.length, 0);
});
test("refusés : sans connexion, autre site, adresse d'envoi inconnue, clés fausses, clés absentes du serveur", async (t) => {
  const recus = service(t), env = monde(), c = await entrer(worker, env), tel = await telephone();
  assert.equal((await appel(worker, env, "/api/rappels")).status, 401); for (const p of ["", "/essai", "/arret", "/ouvert"]) { assert.equal((await appel(worker, env, "/api/rappels" + p, { json: {} })).status, 401); assert.equal((await appel(worker, env, "/api/rappels" + p, { cookie: c, json: {}, headers: { Origin: "https://ailleurs.exemple" } })).status, 403); }
  for (const e of ["https://exemple.org/x", "http://web.push.apple.com/x", "https://web.push.apple.com.exemple.org/x", "https://push.apple.com:8443/x", "https://localhost/x", "x", null]) assert.equal((await poster(env, c, "", { abonnement: { ...tel.abonnement, endpoint: e }, activer: true }))[0], 400, String(e));
  assert.equal((await poster(env, c, "", { abonnement: { endpoint: tel.endpoint, keys: { p256dh: "AAAA", auth: "AAAA" } }, activer: true }))[0], 400); for (const [p, j] of [["/essai", { endpoint: tel.endpoint }], ["/ouvert", { id: "x" }], ["/autre", {}]]) assert.equal((await poster(env, c, p, j))[0], 400);
  delete env.RAPPELS_PRIVEE; assert.deepEqual(await (await appel(worker, env, "/api/rappels", { cookie: c })).json(), { cle: null }); assert.equal((await poster(env, c, "", { abonnement: tel.abonnement, activer: true }))[0], 400); assert.equal(await passage(env), 0);
  assert.equal(recus.length, 0); assert.equal(env.BASE.lignes("abonnements").length, 0);
});
test("rien de privé ne sort : ni la clé privée, ni l'adresse d'envoi, dans l'export ou l'état ; idées et tâches intactes", async (t) => {
  service(t); const { env, c, tel } = await pose(), k = id(); await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: [{ op: id(), sur: k, type: "t.creer", titre: "Essai", t: Date.now() }] } }); const avant = JSON.stringify(env.BASE.lignes("taches")); await poster(env, c, "/essai", { endpoint: tel.endpoint });
  const dits = await Promise.all(["/api/etat", "/api/export", "/api/export?format=json", "/api/rappels"].map(async (p) => (await appel(worker, env, p, { cookie: c })).text())); for (const d of dits) for (const secret of [env.RAPPELS_PRIVEE, tel.endpoint, tel.abonnement.keys.auth]) assert.ok(!d.includes(secret));
  assert.equal(JSON.stringify(env.BASE.lignes("taches")), avant);
});
test("sw.js : la notification est toujours montrée, et la toucher ramène l'app ou l'ouvre", async () => {
  const code = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), oreilles = {}, montrees = [], ouvertes = []; let fenetres = [];
  const self = { addEventListener: (n, f) => (oreilles[n] = f), registration: { showNotification: async (titre, o) => montrees.push({ titre, ...o }) }, clients: { matchAll: async () => fenetres, openWindow: async (a) => ouvertes.push(a) } };
  vm.runInNewContext(code, { self, location: new URL(SITE + "/sw.js"), URL, console, caches: {}, fetch: null }); const jouer = async (n, e) => { let p; oreilles[n]({ waitUntil: (x) => (p = x), ...e }); await p; };
  const message = { notification: { title: "Un titre", body: "Un mot", tag: "k", navigate: SITE + "/#rappel=k" } };
  await jouer("push", { data: { json: () => message } }); assert.equal(montrees[0].titre, "Un titre"); assert.equal(montrees[0].data.adresse, SITE + "/#rappel=k"); assert.match(montrees[0].icon, /^\/icone-/);
  await jouer("push", { data: null }); assert.equal(montrees[1].titre, "Rappel", "un message illisible est montré quand même"); await jouer("push", { notification: {}, data: { json: () => message } }); assert.equal(montrees.length, 2, "déjà montrée par l'iPhone : pas deux fois");
  let fermee = 0; const touche = { notification: { data: { adresse: SITE + "/#rappel=k" }, close: () => fermee++ } }; await jouer("notificationclick", touche); assert.deepEqual(ouvertes, [SITE + "/#rappel=k"]);
  const dits = []; fenetres = [{ focus: async () => fenetres[0], postMessage: (m) => dits.push(m) }]; await jouer("notificationclick", touche); assert.equal(dits[0].adresse, SITE + "/#rappel=k"); assert.equal(ouvertes.length, 1); assert.equal(fermee, 2);
});
