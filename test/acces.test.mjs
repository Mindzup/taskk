// L'accès : le premier écran, le lien à usage unique, le code oublié, ce qu'un inconnu peut voir ou essayer.
import assert from "node:assert/strict";
import test from "node:test";
import { ACCES_ESSAI, CODE, SITE, appel, baseNeuve, entrer, id, monde } from "./outils.mjs";
import { empreinteDuLien, fuseauDuDebut, refusDuCode } from "../src/code.js";
import { connexion, cookie } from "../src/acces.js";
const { default: worker } = await import("../src/worker.js");
const H = 3600e3, LIEN = "jeton-d-essai-0123456789abcdefghijklmnop", BON = "caravane-bleue-27";
const neuf = () => monde(undefined, baseNeuve()), ajouter = async (env, jeton = LIEN, fin = Date.now() + H) => { env.BASE.db.prepare("INSERT INTO liens (jeton, cree, fin) VALUES (?, 1, ?)").run(await empreinteDuLien(jeton), fin); return jeton; };
const poster = async (env, json, plus = {}) => { const r = await appel(worker, env, "/bienvenue", { json, ...plus }); return { statut: r.status, cookie: r.headers.get("Set-Cookie")?.split(";")[0], ...(await r.json()) }; };
const etat = async (env, c) => { const r = await appel(worker, env, "/api/etat", { cookie: c }); return r.status === 200 ? r.json() : r.status; };

test("une base neuve est vide : aucun projet, aucune tâche, aucune idée, aucun code", () => {
  const b = neuf().BASE; for (const t of ["idees", "projets", "journal", "essais", "taches", "filtres", "sections", "reglages", "abonnements", "envois", "jetons", "acces", "acces_ia", "liens"]) assert.equal(b.lignes(t).length, 0, t); assert.deepEqual(b.lignes("reperes").map((l) => ({ ...l })), [{ cle: "neuf", valeur: 0 }]);
});
test("avant le premier écran : tout est fermé, même avec un cookie ou un code deviné", async () => {
  const env = neuf(), faux = (await cookie({ ...env, CODE: env.CLE + "|" })).split(";")[0];
  for (const p of ["/", "/app/main.js", "/sw.js", "/connexion", "/index.html"]) for (const c of [undefined, faux]) { const r = await appel(worker, env, p, { cookie: c }); assert.equal(r.status, 303, p); assert.equal(r.headers.get("Location"), "/bienvenue"); }
  for (const p of ["/api/etat", "/api/export"]) assert.equal((await appel(worker, env, p, { cookie: faux })).status, 503); assert.equal((await appel(worker, env, "/connexion", { corps: { code: "" } })).status, 503); assert.equal((await appel(worker, env, "/api/gestes", { json: { gestes: [] }, cookie: faux })).status, 503);
  const r = await appel(worker, env, "/bienvenue"), s = await r.text(); assert.equal(r.status, 200); assert.doesNotMatch(s, /\{\{|undefined/); assert.match(r.headers.get("Cache-Control"), /no-store/); assert.match(r.headers.get("X-Robots-Tag"), /noindex/); assert.equal((s.match(/class="pastille /g) || []).length, 7); assert.doesNotMatch(s, / style="/);
  const fini = []; await worker.scheduled({ scheduledTime: Date.now() }, env, { waitUntil: (p) => fini.push(p) }); await Promise.all(fini); assert.equal(env.BASE.lignes("reperes").length, 1, "aucun passage tant que l'app n'est pas réglée");
});
test("premier écran : le code, le prénom, la couleur, les projets ; le lien ne sert qu'une fois", async () => {
  const env = neuf(), jeton = await ajouter(env); assert.deepEqual(await poster(env, { voir: true, jeton }), { statut: 200, cookie: undefined, etat: "neuf", pret: false, fuseau: { id: "Europe/Paris", nom: "Paris" } }, "un appareil muet, une connexion muette : le fuseau d'office, montré et modifiable");
  for (const [code, mot] of [["", /8 caractères/], ["court", /8 caractères/], ["12345678", /facile/], ["aaaaaaaaaa", /facile/], ["azertyuiop", /facile/], ["motdepasse1", /facile/], ["Taskk2027", /facile/], ["x".repeat(300) + "abc", /trop long/]]) { const r = await poster(env, { jeton, code }); assert.equal(r.statut, 400, code); assert.match(r.erreur, mot); }
  assert.equal(env.BASE.lignes("acces").length, 0); assert.equal((await poster(env, { voir: true, jeton })).etat, "neuf", "un code refusé n'use pas le lien");
  const r = await poster(env, { jeton, code: `  ${BON} `, prenom: " Léa\n<b>Martin ", couleur: "vert", projets: ["Boutique", " boutique ", "Boutique", "", "Maison & jardin", ...Array(30).fill(0).map((_, k) => "P" + k)] }); assert.equal(r.statut, 200); assert.match(r.cookie, /^__Host-idees=/);
  const d = await etat(env, r.cookie); assert.equal(d.reglages[0].couleur, "vert"); assert.equal(d.projets.length, 12); assert.deepEqual(d.projets[0], { id: "boutique", nom: "Boutique", mots: ["boutique"], ordre: 1, actif: true, parent: null, favori: false }); assert.equal(env.BASE.lignes("acces")[0].prenom, "Léa b Martin");
  const photo = env.BASE.photo(); assert.ok(!photo.includes(BON) && !photo.includes(jeton), "ni le code ni le lien ne sont dans la base");
  for (const c of [{ voir: true, jeton }, { jeton, code: "un-autre-code-99" }]) assert.notEqual((await poster(env, c)).etat, "neuf"); assert.equal((await poster(env, { jeton, code: "un-autre-code-99" })).statut, 410); assert.equal(env.BASE.photo(), photo, "un lien usé n'écrit rien");
  assert.equal((await appel(worker, env, "/connexion", { corps: { code: BON } })).headers.get("Location"), "/"); assert.equal((await appel(worker, env, "/")).headers.get("Location"), "/connexion");
});
test("premier écran : le fuseau est celui de l'appareil, sans question ; un nouveau code n'y touche pas", async () => {
  const env = neuf(), jeton = await ajouter(env), vu = async (fuseau) => (await poster(env, { voir: true, jeton, fuseau })).fuseau;
  assert.deepEqual(await vu("America/Montreal"), { id: "America/Montreal", nom: "Montréal" }); assert.deepEqual(await vu("Asia/Dubai"), { id: "Asia/Dubai", nom: "Dubaï" }); assert.deepEqual(await vu("Europe/Kyiv"), { id: "Europe/Kiev", nom: "Kiev" });
  for (const f of ["UTC", "Etc/GMT+4", "Nulle/Part", "<b>", 5, {}, null]) assert.equal((await vu(f)).id, "Europe/Paris", String(f)); assert.equal(fuseauDuDebut("UTC", "Indian/Reunion"), "Indian/Reunion", "un navigateur qui cache où il est : la connexion le dit"); assert.equal(fuseauDuDebut("Asia/Tokyo", "Indian/Reunion"), "Asia/Tokyo", "l'appareil d'abord");
  const page = await (await appel(worker, env, "/bienvenue")).text(); assert.match(page, /\["Asia\/Dubai","Dubaï",/); assert.ok(page.length < 40000);
  const r = await poster(env, { jeton, code: BON, fuseau: "America/Toronto" }), d = await etat(env, r.cookie); assert.deepEqual([d.reglages[0].fuseau, d.reglages[0].couleur], ["America/Toronto", null]);
  const oubli = await ajouter(env, "oubli-0123456789abcdefghijklmnopqrstuvw"); assert.equal((await poster(env, { voir: true, jeton: oubli, fuseau: "Asia/Tokyo" })).fuseau, undefined); const s = await poster(env, { jeton: oubli, code: "autre-caravane-9", fuseau: "Asia/Tokyo" }); assert.equal((await etat(env, s.cookie)).reglages[0].fuseau, "America/Toronto");
  const faux = neuf(), j = await ajouter(faux), q = await poster(faux, { jeton: j, code: BON, couleur: "vert", fuseau: "Nulle/Part" }); assert.deepEqual([(await etat(faux, q.cookie)).reglages[0].fuseau, (await etat(faux, q.cookie)).reglages[0].couleur], [null, "vert"]);
});
test("deux envois du même lien en même temps : un seul passe", async () => {
  const env = neuf(), jeton = await ajouter(env), l = await Promise.all(["premier-code-1", "second-code-22"].map((code) => poster(env, { jeton, code }))); assert.deepEqual(l.map((x) => x.statut).sort(), [200, 410]);
  const gagne = ["premier-code-1", "second-code-22"][l.findIndex((x) => x.statut === 200)]; assert.equal((await appel(worker, env, "/connexion", { corps: { code: gagne } })).headers.get("Location"), "/");
});
test("lien inconnu, mal formé, expiré, ou venu d'un autre site : refusé", async () => {
  const env = neuf(), vieux = await ajouter(env, "vieux-lien-0123456789abcdefghijklmnopqrs", Date.now() - 1); await ajouter(env);
  for (const jeton of [undefined, null, "", "court", 5, {}, [LIEN], LIEN + "x", LIEN.slice(1), vieux, await empreinteDuLien(LIEN)]) { assert.equal((await poster(env, { voir: true, jeton })).etat, "", String(jeton)); assert.equal((await poster(env, { jeton, code: BON })).statut, 410); }
  assert.equal((await appel(worker, env, "/bienvenue", { json: { jeton: LIEN, code: BON }, headers: { Origin: "https://autre.exemple" } })).status, 403); assert.equal((await appel(worker, env, "/bienvenue", { json: { jeton: LIEN, code: "x".repeat(9000) } })).status, 400); assert.equal(env.BASE.lignes("acces").length, 0);
  assert.equal((await appel(worker, { ...env, CLE: "" }, "/bienvenue", { json: { jeton: LIEN, code: BON } })).status, 503);
});
test("code oublié : un nouveau lien change le code, déconnecte tout, et ne touche à rien d'autre", async () => {
  const env = monde(), c = await entrer(worker, env); await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: [{ op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t: Date.now() }] } });
  const jeton = await ajouter(env); assert.deepEqual([(await poster(env, { voir: true, jeton })).etat, (await etat(env, c)).taches.length], ["code", 1], "le lien seul ne change rien");
  const r = await poster(env, { jeton, code: BON, prenom: "Autre", couleur: "rose", projets: ["Intrus"] }); assert.equal(r.statut, 200); assert.equal(await etat(env, c), 401, "l'ancien appareil est déconnecté"); const d = await etat(env, r.cookie); assert.deepEqual([d.taches.length, d.projets.length, d.reglages.length], [1, 25, 0]); assert.equal(env.BASE.lignes("acces")[0].prenom, "Léa");
  assert.equal((await appel(worker, env, "/connexion", { corps: { code: CODE } })).headers.get("Location"), "/connexion?non"); assert.match(await (await appel(worker, env, "/connexion?non")).text(), /Code oublié \?/); assert.doesNotMatch(await (await appel(worker, env, "/connexion")).text(), /Code oublié/);
});
test("deviner le code : 8 essais par connexion, 200 en tout, puis attendre", async () => {
  const env = monde(), essai = async (ip, code = "faux-code") => (await appel(worker, env, "/connexion", { corps: { code }, headers: { "CF-Connecting-IP": ip } })).headers.get("Location"); let non = 0;
  for (let k = 0; k < 40; k++) for (let n = 0; n < 9; n++) if ((await essai(`10.0.0.${k}`)) === "/connexion?non") non++; assert.equal(non, 200); assert.equal(await essai("99.1.1.1", CODE), "/connexion?trop");
  env.BASE.db.exec("UPDATE essais SET fin = 1"); assert.equal(await essai("99.1.1.1", CODE), "/");
});
test("base muette : l'app s'ouvre encore sur un appareil connecté, les données attendent, rien ne dit « à installer »", async () => {
  const env = monde(), c = await entrer(worker, env); assert.equal((await appel(worker, env, "/app/main.js", { cookie: c })).status, 200); env.BASE.panne = true;
  assert.equal((await appel(worker, env, "/app/main.js", { cookie: c })).status, 200); assert.equal((await appel(worker, env, "/api/etat", { cookie: c })).status, 503); assert.equal((await appel(worker, env, "/connexion")).status, 200); env.BASE.panne = false;
  const autre = monde(); autre.BASE.panne = true; assert.equal((await appel(worker, autre, "/")).status, 503);
});
test("le prénom sert à la dictée et à l'export ; sans lui, rien ne manque", async () => {
  for (const [sql, dicte, titre] of [[ACCES_ESSAI, /^Note dictée par Léa\./, /idées et tâches de Léa, export/], [ACCES_ESSAI.replace("'Léa'", "NULL"), /^Note dictée\.$/, /idées et tâches, export/], [ACCES_ESSAI.replace("Léa", "Émile"), /par Émile/, /tâches d’Émile, export/]]) {
    const env = monde(undefined, baseNeuve() + sql), c = await entrer(worker, env); await appel(worker, env, "/api/transcrire", { cookie: c, octets: new Uint8Array(2000) }); assert.match(env.appelsIA[0].initial_prompt, dicte); assert.match(await (await appel(worker, env, "/api/export", { cookie: c })).text(), titre);
  }
});
test("codes : ce qui passe et ce qui ne passe pas", () => {
  for (const c of [BON, "Mon chat dort", "x7Kp!29q", "été-à-la-plage", "20 ans déjà !"]) assert.equal(refusDuCode(c), "", c); for (const c of ["abcdefgh", "87654321", "password", "Azerty123", "mot de passe", "00000000", "aabbaabb"]) assert.notEqual(refusDuCode(c), "", c); assert.ok(SITE);
});
test("codes : un mot seul, une date, un numéro ou une suite connue sont refusés ; deux mots passent", () => {
  for (const c of ["marseille", "doudou123", "14071789", "14/07/1789", "0612345678", "06.12.34.56.78", "P@ssw0rd", "1q2w3e4r", "1qaz2wsx", "Nicolas2019!", "123soleil"]) assert.match(refusDuCode(c), /facile/, c);
  for (const c of ["tasse rouge", "k9fQz2Lw", "anticonstitutionnellement", "привет мир"]) assert.equal(refusDuCode(c), "", c);
});
test("connexion : une adresse IPv6 abrégée compte comme le même réseau ; un envoi énorme ou un message inconnu ne font rien", async () => {
  for (const ip of ["2001:db8::1", "2001:0db8:0000:0000:9:8:7:6", "2001:DB8:0:0:5::"]) assert.equal(connexion(ip), "2001:db8:0:0", ip); assert.equal(connexion("10.0.0.1"), "10.0.0.1"); assert.equal(connexion("2a01:e0a:12:3450:1::9"), "2a01:e0a:12:3450");
  const env = monde(); assert.equal((await appel(worker, env, "/connexion", { corps: { code: "x" }, headers: { "Content-Length": "60000000" } })).status, 413);
  for (const m of ["constructor", "__proto__", "toString", "x"]) assert.doesNotMatch(await (await appel(worker, env, "/connexion?" + m)).text(), /native code|\[object|class="non"/, m);
});
test("premier écran, base muette : une réponse claire, et le lien n'est pas usé", async () => {
  const env = neuf(), jeton = await ajouter(env); env.BASE.panne = true; const r = await poster(env, { jeton, code: BON }); assert.equal(r.statut, 503); assert.match(r.erreur, /Réessaie/); env.BASE.panne = false; assert.equal((await poster(env, { jeton, code: BON })).statut, 200);
});
