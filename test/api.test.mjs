// Le serveur : rien sans le code, un geste envoyé deux fois ne compte qu'une fois, annuler, voix, export.
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { CODE, SITE, appel, entrer, id, monde } from "./outils.mjs";
import { aRenouveler, connexion, cookie, session } from "../src/acces.js";
import { jourLocal } from "../public/app/regles.js";
import { coque, empreinte, inscrite, liste, marque, marqueAJour, numero } from "../outils/version.mjs";
import { ID_REGLAGES } from "../public/app/couleur.js";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const { default: worker } = await import("../src/worker.js");
const demande = (c) => new Request(SITE, { headers: { Cookie: c } });
const envoyer = async (env, c, gestes) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } }); return [r.status, await r.json()]; };
const lire = async (env, c) => (await (await appel(worker, env, "/api/etat", { cookie: c })).json());

test("sans connexion : pages → code, données → 401, aucun fichier de l'app, aucune idée lue", async () => {
  const env = monde(); env.BASE.db.exec(`INSERT INTO idees (id, texte, cree, attend, maj) VALUES ('${id()}', 'SECRET-DE-QUELQU-UN', 1, 1, 1)`); const lus = env.BASE.journal.length;
  for (const p of ["/", "/?x=1", "/index.html", "/app/main.js", "/app/ui.js", "/app/base.js", "/app/voix.js", "/app/regles.js", "/app/taches.js", "/app/style.css", "/app/couleur.js", "/app/geist.woff2", "/app/geist-ext.woff2", "/licence-geist.txt", "/app.js", "/sw.js", "/admin", "/deconnexion", "//", "/%2e%2e/", "/public/app.js"]) {
    const r = await appel(worker, env, p); assert.equal(r.status, 303, p); assert.equal(r.headers.get("Location"), "/connexion"); assert.equal(await r.text(), "");
    assert.equal(await (await appel(worker, env, p, { method: "HEAD" })).text(), "");
  }
  for (const p of ["/api/etat", "/api/etat/", "/api/export", "/api/export?format=json", "/api/gestes", "/api/transcrire", "/api/projet", "/api/"]) assert.deepEqual([(await appel(worker, env, p)).status, await (await appel(worker, env, p)).text()], [401, '{"erreur":"Connecte-toi."}'], p);
  for (const p of ["/", "/api/gestes", "/api/transcrire", "/api/projet", "/deconnexion", "/api/etat"]) { const r = await appel(worker, env, p, { json: { gestes: [{ op: id(), idee: id(), type: "creer", texte: "intrus", t: Date.now() }] } }); assert.equal(r.status, 401, p); assert.equal(await r.text(), '{"erreur":"Connecte-toi."}'); }
  assert.equal((await appel(worker, env, "/api/transcrire", { octets: new Uint8Array(100) })).status, 401); assert.equal(env.appelsIA.length, 0);
  for (const m of ["PUT", "DELETE", "PATCH", "OPTIONS"]) assert.equal((await appel(worker, env, "/api/etat", { method: m })).status, 405);
  const c = await (await appel(worker, env, "/connexion")).text(); assert.doesNotMatch(c, /SECRET|\{\{|domino|Papioca/i); assert.match(c, /<html lang="fr">/); assert.match(c, /Code d’accès/);
  const pi = await (await appel(worker, env, "/installer")).text(); assert.doesNotMatch(pi, /SECRET|\{\{|domino|Papioca/i); assert.match(pi, /Sur l’écran d’accueil/);
  for (const sql of env.BASE.journal.slice(lus)) assert.ok(["SELECT icone, mode FROM reglages WHERE id = ?1", "SELECT sel, empreinte, prenom FROM acces WHERE id = 'code'"].includes(sql), "sans connexion, on ne lit que l'accès, et l'icône et le mode choisis"); assert.equal(env.BASE.lignes("idees").length, 1); assert.deepEqual(env.FICHIERS.vus, []);
  for (const p of ["/manifest.webmanifest", "/icone-180.png", "/apple-touch-icon.png", "/robots.txt", "/geist.woff2"]) { const r = await appel(worker, env, p); assert.equal(r.status, 200, p); assert.doesNotMatch(await r.text(), /SECRET/); }
});
test("connexion : une adresse IPv6 abrégée compte comme l'entière, envoi énorme et adresse bizarre refusés", async () => {
  for (const ip of ["2001:db8::1", "2001:0db8:0000:0000:9:8:7:6", "2001:DB8:0:0:5::"]) assert.equal(connexion(ip), "2001:db8:0:0", ip); assert.equal(connexion("10.0.0.1"), "10.0.0.1"); assert.equal(connexion("2a01:e0a:12:3450:1::9"), "2a01:e0a:12:3450"); assert.equal(connexion("::1"), "0:0:0:0");
  const env = monde(); assert.equal((await appel(worker, env, "/connexion", { corps: { code: CODE }, headers: { "Content-Length": "6000" } })).status, 413);
  for (const q of ["constructor", "__proto__", "toString", "autre"]) assert.doesNotMatch(await (await appel(worker, env, "/connexion?" + q)).text(), /native code|\[object|class="non"/, q);
});

test("connexion : bon code, mauvais code, 8 essais puis attente", async () => {
  const env = monde(), r = await appel(worker, env, "/connexion", { corps: { code: ` ${CODE} ` } }), c = r.headers.get("Set-Cookie");
  assert.equal(r.headers.get("Location"), "/"); for (const x of ["__Host-idees=", "HttpOnly", "Secure", "SameSite=Lax", "Path=/", "Max-Age=31536000"]) assert.ok(c.includes(x), x); assert.ok(!c.includes(CODE));
  const essai = async (ip, code = "faux") => { const x = await appel(worker, env, "/connexion", { corps: { code }, headers: { "CF-Connecting-IP": ip } }); return x.headers.get("Location") + (x.headers.get("Set-Cookie") ? " cookie" : ""); };
  for (let i = 0; i < 8; i++) assert.equal(await essai("1.2.3.4"), "/connexion?non"); assert.equal(await essai("1.2.3.4"), "/connexion?trop");
  assert.equal(await essai("1.2.3.4", CODE), "/connexion?trop"); assert.equal(await essai("5.6.7.8", CODE), "/ cookie"); assert.equal(await essai("9.9.9.9", ""), "/connexion?non");
  assert.ok(!env.BASE.photo().includes("1.2.3.4"));
  env.BASE.db.exec("UPDATE essais SET fin = 1"); assert.equal(await essai("1.2.3.4", CODE), "/ cookie");
  for (const [q, texte] of [["non", "Code refusé."], ["trop", "Trop d’essais. Réessaie dans 15 minutes."]]) assert.ok((await (await appel(worker, env, "/connexion?" + q)).text()).includes(texte));
});
test("cookie : faux, modifié, expiré, ou signé avec un ancien code → refusé", async () => {
  const env = monde(), bon = (await cookie(env)).split(";")[0]; assert.ok(await session(demande(bon), env) > 0); assert.ok(await session(demande("a=1; " + bon + "; b=2"), env) > 0);
  const [fin, sig] = bon.split("=")[1].split(".");
  for (const c of [`__Host-idees=${Number(fin) + 1}.${sig}`, `__Host-idees=${fin}.${"0".repeat(64)}`, `__Host-idees=${fin}.`, "__Host-idees=", `x__Host-idees=${fin}.${sig}`, `__Host-autre=${fin}.${sig}`]) assert.equal(await session(demande(c), env), 0, c);
  assert.equal(await session(demande((await cookie(env, Date.now() - 366 * 864e5)).split(";")[0]), env), 0); assert.equal(await session(demande(bon), { ...env, CODE: CODE + "x" }), 0);
  assert.ok(aRenouveler(300 * 86400)); assert.ok(!aRenouveler(350 * 86400));
  for (const cle of [undefined, "", "court"]) for (const p of ["/", "/api/etat", "/connexion"]) assert.equal((await appel(worker, { ...monde(), CLE: cle }, p)).status, 503);
});
test("un envoi venu d'un autre site est refusé, même connecté", async () => {
  const env = monde(), c = await entrer(worker, env);
  for (const Origin of ["https://autre.exemple", "null"]) assert.equal((await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: [] }, headers: { Origin } })).status, 403);
  assert.equal((await worker.fetch(new Request(SITE + "/api/gestes", { method: "POST", headers: { Cookie: c }, body: "{}" }), env)).status, 403); assert.equal(env.BASE.lignes("idees").length, 0);
});
test("connecté : l'app et ses fichiers, avec les en-têtes de sûreté", async () => {
  const env = monde(), c = await entrer(worker, env);
  for (const p of ["/", "/app/main.js", "/app/ui.js", "/app/vues-taches.js", "/app/base.js", "/app/voix.js", "/app/regles.js", "/app/taches.js", "/app/style.css", "/app/couleur.js", "/app/geist.woff2", "/app/geist-ext.woff2", "/sw.js"]) {
    const r = await appel(worker, env, p, { cookie: c }); assert.equal(r.status, 200, p); assert.match(r.headers.get("Cache-Control"), /private, no-cache/); assert.match(r.headers.get("X-Robots-Tag"), /noindex/);
    const csp = r.headers.get("Content-Security-Policy"); assert.match(csp, /script-src 'self'; style-src 'self'/); assert.match(csp, /font-src 'self'/); assert.doesNotMatch(csp, /unsafe/); assert.match(r.headers.get("Permissions-Policy"), /microphone=\(self\)/);
  }
  const page = await (await appel(worker, env, "/", { cookie: c })).text(); assert.match(page, /<html lang="fr" data-page="[0-9a-f]{8}">/); assert.doesNotMatch(page, / style="|<style|onclick=/);   // rien que la politique de sécurité bloquerait
  for (const p of ["/nexiste-pas.js", "/index.html", "/api/nexiste-pas", "/../wrangler.jsonc"]) assert.equal((await appel(worker, env, p, { cookie: c })).status, 404, p);
  const e = await appel(worker, env, "/api/etat", { cookie: c }); assert.match(e.headers.get("Cache-Control"), /no-store/); const d = await e.json(); assert.equal(d.idees.length, 0); assert.equal(d.projets.length, 25); assert.deepEqual(d.projets[0].mots, ["fougère", "pivoine", "bouquet", "pot d'argile"]);
  const s = await appel(worker, env, "/deconnexion", { cookie: c, corps: { a: 1 } }); assert.match(s.headers.get("Set-Cookie"), /Max-Age=0/);
});
test("envoi répété : jamais de doublon, jamais de geste appliqué deux fois", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id(), creer = { op: id(), idee, type: "creer", texte: "Un tapis de domino", t }, passer = { op: id(), idee, type: "delai", n: 7, t };
  let [s, r] = await envoyer(env, c, [creer]); assert.equal(s, 200); assert.deepEqual(r.fait, [creer.op]); assert.equal(r.idees[0].projet, "domino-club"); assert.equal(r.idees[0].cree, t);
  for (let k = 0; k < 3; k++) { [s, r] = await envoyer(env, c, [creer]); assert.deepEqual(r.fait, [creer.op]); assert.equal(r.idees[0].texte, "Un tapis de domino"); }   // réponse perdue, le téléphone renvoie
  [s, r] = await envoyer(env, c, [{ ...creer, op: id(), texte: "Un autre texte" }]); assert.equal(r.idees[0].texte, "Un tapis de domino");   // même idée, autre numéro de geste
  assert.equal(env.BASE.lignes("idees").length, 1);
  [s, r] = await envoyer(env, c, [passer]); const revient = r.idees[0].attend; assert.ok(revient > t);
  [s, r] = await envoyer(env, c, [creer, passer, passer]); assert.equal(r.idees[0].attend, revient); assert.deepEqual(r.fait, [creer.op, passer.op, passer.op]);
  assert.equal((await lire(env, c)).idees.length, 1); assert.equal(env.BASE.lignes("journal").length, 3);
});
test("une file de gestes faits hors connexion arrive dans l'ordre, avec l'heure du geste", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now() - 3 * 864e5, idee = id();   // notée il y a 3 jours, sans réseau
  const [s, r] = await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "Brouillon", t, source: "voix" }, { op: id(), idee, type: "texte", texte: "Offre express pour Papioca", t: t + 1000 }, { op: id(), idee, type: "projet", projet: "perso", t: t + 2000 }, { op: id(), idee, type: "delai", n: 7, t: t + 3000 }]);
  assert.equal(s, 200); assert.equal(r.fait.length, 4); const i = r.idees[0]; assert.deepEqual([i.texte, i.projet, i.par, i.source, i.cree], ["Offre express pour Papioca", "perso", "main", "voix", t]);
  assert.equal(jourLocal(i.attend), jourLocal(t + 7 * 864e5 + 3000 > 0 ? Date.parse(jourLocal(t + 3000) + "T12:00:00Z") + 7 * 864e5 : 0));   // 7 jours après le geste, pas après l'envoi
  const [, futur] = await envoyer(env, c, [{ op: id(), idee: id(), type: "creer", texte: "Horloge déréglée", t: Date.now() + 40 * 864e5 }]); assert.ok(Math.abs(futur.idees[0].cree - Date.now()) < 5000);
});
test("annuler, corbeille, effacer pour de bon", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id(), g = (type, p = {}) => ({ op: id(), idee, type, t, ...p });
  await envoyer(env, c, [g("creer", { texte: "Une idée fragile" })]); const depart = (await lire(env, c)).idees[0];
  const passer = g("delai", { n: 7 }), jeter = g("corbeille"); let [, r] = await envoyer(env, c, [passer]); assert.notEqual(r.idees[0].attend, depart.attend);
  const annule = g("annuler", { cible: passer.op }); [, r] = await envoyer(env, c, [annule]); assert.deepEqual(r.idees[0], depart);
  [, r] = await envoyer(env, c, [annule, g("annuler", { cible: passer.op })]); assert.deepEqual(r.idees[0], depart);   // annuler deux fois ne change plus rien
  [, r] = await envoyer(env, c, [jeter]); assert.equal(r.idees[0].etat, "corbeille"); [, r] = await envoyer(env, c, [g("annuler", { cible: jeter.op })]); assert.equal(r.idees[0].etat, "active");
  [, r] = await envoyer(env, c, [g("annuler", { cible: id() }), { ...g("annuler", { cible: jeter.op }), idee: id() }]); assert.equal(r.idees.length, 1); assert.deepEqual(r.idees[0], depart);   // geste inconnu, ou d'une autre idée
  [, r] = await envoyer(env, c, [g("effacer")]); assert.equal((await lire(env, c)).idees.length, 1);   // pas dans la corbeille : rien ne s'efface
  [, r] = await envoyer(env, c, [g("corbeille"), g("effacer")]); assert.deepEqual(r.effacees, [idee]); assert.deepEqual(r.idees, []); assert.equal((await lire(env, c)).idees.length, 0);
  assert.ok(!env.BASE.photo().includes("fragile"));   // le texte a quitté la base, journal compris
  [, r] = await envoyer(env, c, [g("passer")]); assert.equal(r.fait.length, 1); assert.deepEqual(r.idees, []);
});
test("envois illisibles ou mal formés : refusés sans rien casser", async () => {
  const env = monde(), c = await entrer(worker, env), bon = { op: id(), idee: id(), type: "creer", texte: "Gardée quand même", t: Date.now() };
  for (const corps of ["{", "[]", '{"gestes":"x"}', "null"]) assert.equal((await appel(worker, env, "/api/gestes", { cookie: c, method: "POST", body: corps, headers: { "Content-Type": "application/json" } })).status, 400, corps);
  assert.equal((await envoyer(env, c, Array.from({ length: 101 }, () => bon)))[0], 400);
  const [s, r] = await envoyer(env, c, [{ op: "x", idee: "y", type: "creer" }, { ...bon, op: id(), idee: "'; DROP TABLE idees; --" }, bon, { op: id(), idee: id(), type: "creer", texte: "   ", t: Date.now() }]);
  assert.equal(s, 200); assert.equal(r.refus.length, 2); assert.equal(r.fait.length, 2); assert.deepEqual(r.idees.map((i) => i.texte), ["Gardée quand même"]); assert.equal(env.BASE.lignes("idees").length, 1);
});
test("voix : texte rendu, silence reconnu, panne signalée, audio jamais gardé", async () => {
  let env = monde(), c = await entrer(worker, env), r = await appel(worker, env, "/api/transcrire", { cookie: c, octets: new Uint8Array(2000).fill(7) });
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { texte: "Une idée dictée.", duree: 3.2 });
  const a = env.appelsIA[0]; assert.equal(a.modele, "@cf/openai/whisper-large-v3-turbo"); assert.equal(a.language, "fr"); assert.equal(a.vad_filter, true); assert.match(a.initial_prompt, /Papioca.*Maison Tilleul/); assert.doesNotMatch(a.initial_prompt, /Parasol/); assert.ok(a.audio > 2000);
  assert.ok(!env.BASE.photo().includes("dictée"));
  for (const reponse of [{ text: "", transcription_info: { duration: 6, duration_after_vad: 0 } }, { text: " Sous-titrage ST' 501", transcription_info: { duration: 6, duration_after_vad: 6 } }, { text: ". . .", transcription_info: { duration: 6 } }, { text: "Merci d'avoir regardé cette vidéo !" }, {}]) {
    env = monde(reponse); c = await entrer(worker, env); r = await appel(worker, env, "/api/transcrire", { cookie: c, octets: new Uint8Array(500) }); assert.equal(r.status, 200); assert.equal((await r.json()).texte, "", JSON.stringify(reponse));
  }
  env = monde(new Error("3040: capacity temporarily exceeded")); c = await entrer(worker, env); r = await appel(worker, env, "/api/transcrire", { cookie: c, octets: new Uint8Array(500) });
  assert.equal(r.status, 502); assert.deepEqual(await r.json(), { erreur: "La transcription n’a pas répondu." });
  assert.equal((await appel(worker, env, "/api/transcrire", { cookie: c, method: "POST", body: new Uint8Array(0) })).status, 400);
  assert.equal((await appel(worker, env, "/api/transcrire", { cookie: c, octets: new Uint8Array(12 * 1024 * 1024 + 1) })).status, 413);
});
test("export : texte lisible et sauvegarde complète", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), a = id(), b = id(), d = id();
  await envoyer(env, c, [{ op: id(), idee: a, type: "creer", texte: "Coffret domino\navec tapis", t }, { op: id(), idee: b, type: "creer", texte: "Apprendre le piano", t, delai: 30 }, { op: id(), idee: d, type: "creer", texte: "Idée jetée", t }, { op: id(), idee: d, type: "corbeille", t }]);
  let r = await appel(worker, env, "/api/export", { cookie: c }), x = await r.text(); assert.match(r.headers.get("Content-Disposition"), /attachment; filename="Taskk-\d{4}-\d\d-\d\d\.txt"/); assert.match(r.headers.get("Content-Type"), /text\/plain/);
  assert.match(x, /## Domino Club \(1\)\n\n- Coffret domino\n  avec tapis\n  notée le \d\d\/\d\d\/\d{4}\n/); assert.match(x, /## Sans projet \(1\)\n\n- Apprendre le piano\n  notée le .*, revient le \d\d\/\d\d\/\d{4}/); assert.match(x, /## Corbeille \(1\)\n\n- Idée jetée/); assert.doesNotMatch(x, /undefined|null|NaN/);
  r = await appel(worker, env, "/api/export?format=json", { cookie: c }); x = JSON.parse(await r.text()); assert.match(r.headers.get("Content-Disposition"), /\.json"/); assert.equal(x.idees.length, 3); assert.equal(x.projets.length, 25); assert.equal(x.journal.length, 4);
  assert.match(await (await appel(worker, monde(), "/api/export", { cookie: await entrer(worker, monde()) })).text(), /Aucune idée pour l'instant\./);
});
test("réglages des projets : mots-clés, sommeil, nouveau projet", async () => {
  const env = monde(), c = await entrer(worker, env), regler = async (corps) => { const r = await appel(worker, env, "/api/projet", { cookie: c, json: corps }); return [r.status, (await r.json()).projets]; };
  let [s, l] = await regler({ id: "parasol", nom: "Parasol Rouge", mots: [" Parasol ", "balancelle", "balancelle", ""], actif: true }); assert.equal(s, 200); const v = l.find((p) => p.id === "parasol"); assert.deepEqual([v.actif, v.mots], [true, ["parasol", "balancelle"]]);
  [s, l] = await regler({ nom: "Jardin  d'hiver", mots: ["serre"] }); const j = l.find((p) => p.nom === "Jardin d'hiver"); assert.equal(j.id, "jardin-d-hiver"); assert.equal(j.ordre, 26); assert.equal(l.length, 26);
  [s, l] = await regler({ id: "papioca", nom: "Papioca", mots: ["papioca"], actif: false }); assert.equal(l.find((p) => p.id === "papioca").actif, false);
  for (const corps of [{ nom: "" }, { id: "inconnu", nom: "X" }, null]) assert.equal((await regler(corps).catch(() => [400]))[0], 400);
  const [, r] = await envoyer(env, c, [{ op: id(), idee: id(), type: "creer", texte: "Un balancelle de serre", t: Date.now() }]); assert.equal(r.idees[0].projet, "parasol");   // « balancelle » est plus long que « serre »
});
test("le code du téléphone se lit sans erreur de syntaxe (une seule faute et l'app ne s'ouvre plus)", () => {
  for (const f of [...liste().filter((x) => x.endsWith(".js")), "/sw.js"]) {
    const r = spawnSync(process.execPath, ["--check", fileURLToPath(new URL("../public" + f, import.meta.url))]);
    assert.equal(r.status, 0, f + " : " + String(r.stderr).split("\n").slice(0, 5).join(" "));
  }
});
test("version : les Réglages disent le numéro de package.json, écrit dans le code du téléphone", () => {
  assert.deepEqual(["6.6.0", "6.6.1", "6.10.0", "7.0.0"].map((v) => numero(v)), ["6.6", "6.6.1", "6.10", "7.0"]);
  assert.ok(readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8").includes(`const NUMERO = "${numero()}";`), "lance `npm run version`");
});
test("marque : le nom et les cinq icônes viennent de marque.json, partout ; chaque adresse porte une empreinte", async () => {
  assert.deepEqual(marqueAJour(), [], "lance `npm run version` : le nom ou une icône a changé");
  const m = marque(), [une] = m.icones, lire = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"), court = `name="apple-mobile-web-app-title" content="${m.court}"`;
  assert.deepEqual(m.icones.map((i) => i.id), ["rond-coche", "blanc-liste", "blanc-rond", "noir-rond", "noir-liste"], "le rond coché d'office"); assert.equal(new Set(m.icones.flatMap((i) => [i.i180, i.i512, i.manifeste])).size, 15);
  for (const f of ["public/index.html", "src/connexion.html", "src/installer.html"]) { const s = lire(f); assert.ok(s.includes(`<title>${m.nom}</title>`) && s.includes(court), f); assert.doesNotMatch(s, /"\/icone-180|manifest\.webmanifest|status-bar-style/, f + " : ancienne adresse, ou réglage de barre d'état qu'Apple demande de retirer"); }
  const app = lire("public/index.html"); assert.ok(app.includes(`<link rel="apple-touch-icon" href="${une.i180}">`) && app.includes(`<link rel="manifest" href="${une.manifeste}">`));
  const env = monde();
  for (const i of m.icones) {
    assert.ok(coque().includes(i.i180), i.id + " : gardée hors connexion"); assert.ok(existsSync(new URL("../" + i.dessin, import.meta.url)), i.dessin);
    const r = await appel(worker, env, i.manifeste), man = JSON.parse(await r.text()); assert.match(r.headers.get("Cache-Control"), /no-cache/); assert.equal(man.name, m.nom); assert.equal(man.short_name, m.court); assert.equal(man.start_url, "/"); assert.deepEqual(man.icons.map((x) => x.src), [i.i180, i.i512]);
    for (const [a, n] of [[i.i180, 180], [i.i512, 512]]) { const x = await appel(worker, env, a); assert.equal(x.status, 200, a); assert.equal(x.headers.get("Content-Type"), "image/png"); assert.deepEqual(Buffer.from(await x.arrayBuffer()), readFileSync(new URL(`../public/icones/${i.id}-${n}.png`, import.meta.url))); }
    assert.equal((await appel(worker, env, `/icone-${i.id}-180-00000000.png`)).status, 200, "l'adresse d'une autre version rend l'image d'aujourd'hui");
  }
  for (const a of ["/icone-180-zzzzzzzz.png", "/icone-autre-180-00000000.png", "/manifeste-autre-00000000.webmanifest", "/icones/blanc-liste-180.png", "/manifestes/blanc-liste.webmanifest"]) assert.equal((await appel(worker, env, a)).status, 303, a + " reste derrière le code");
});
test("icône et mode choisis : la page du code, la page d'installation et les anciennes adresses les montrent, sans connexion et sans rien d'autre", async () => {
  const m = marque(), env = monde(), c = await entrer(worker, env), t = Date.now(), lire = async (p) => (await appel(worker, env, p)).text(), image = async (p) => Buffer.from(await (await appel(worker, env, p)).arrayBuffer());
  const anciennes = ["/icone-180.png", "/icone-180-92af31e1.png", "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png", "/favicon.ico"], dessin = (id, n = 180) => readFileSync(new URL(`../public/icones/${id}-${n}.png`, import.meta.url));
  const voir = async (i, mode) => {
    for (const p of ["/connexion", "/installer"]) {
      const s = await lire(p); for (const x of [`<link rel="icon" href="${i.i180}">`, `<link rel="apple-touch-icon" href="${i.i180}">`, `<link rel="manifest" href="${i.manifeste}">`, `<img src="${i.i180}"`]) assert.ok(s.includes(x), p + " " + x); assert.doesNotMatch(s, /\{\{|undefined/);
      const fonds = [...s.matchAll(/name="theme-color" content="(#\w+)"( media)?/g)].map((x) => x[1] + (x[2] || "")).join(" "); assert.equal(fonds, { auto: "#fafafa media #000000 media", clair: "#fafafa", sombre: "#000000" }[mode], p); assert.ok(s.includes({ auto: "@media (prefers-color-scheme:light){", clair: "@media all{", sombre: "@media not all{" }[mode]), p);
    }
    for (const a of anciennes) assert.deepEqual(await image(a), dessin(i.id), a); assert.deepEqual(await image("/icone-512.png"), dessin(i.id, 512)); assert.deepEqual(JSON.parse(await lire("/manifest.webmanifest")).icons.map((x) => x.src), [i.i180, i.i512]); assert.deepEqual(JSON.parse(await lire("/manifest.webmanifest?v=800c6a79")).icons.map((x) => x.src), [i.i180, i.i512]);
  };
  await voir(m.icones[0], "auto"); assert.doesNotMatch(await lire("/connexion"), /localStorage/, "rien de choisi : rien à retenir");
  await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "violet", t }, { op: id(), sur: ID_REGLAGES, type: "r.poser", icone: "noir-rond", mode: "sombre", t: t + 1 }]); await voir(m.icones.find((i) => i.id === "noir-rond"), "sombre");
  const s = await lire("/connexion"); assert.ok(s.includes('localStorage.setItem("mode","sombre");localStorage.setItem("icone","noir-rond")')); assert.doesNotMatch(s, /violet|ad74ff/, "la couleur ne sort pas");
  await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", mode: "clair", t: t + 2 }]); await voir(m.icones.find((i) => i.id === "noir-rond"), "clair");
  await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", icone: "../secret", mode: "\"><script>", t: t + 3 }]); await voir(m.icones.find((i) => i.id === "noir-rond"), "clair"); assert.deepEqual((await (await appel(worker, env, "/api/etat", { cookie: c })).json()).reglages, [{ id: ID_REGLAGES, couleur: "violet", rappels: null, icone: "noir-rond", mode: "clair", fuseau: null, agenda: null }]);
  await envoyer(env, c, [{ op: id(), sur: ID_REGLAGES, type: "r.poser", couleur: "bleu", t: t + 4 }]); assert.deepEqual((await (await appel(worker, env, "/api/etat", { cookie: c })).json()).reglages, [{ id: ID_REGLAGES, couleur: "bleu", rappels: null, icone: "noir-rond", mode: "clair", fuseau: null, agenda: null }], "un téléphone d'avant ne parle que de la couleur : le reste ne bouge pas");
  env.BASE.panne = true; await voir(m.icones[0], "auto"); env.BASE.panne = false;   // base muette : l'icône d'office, et la page du code s'ouvre
});
test("version : sw.js porte l'empreinte des fichiers, et garde tous les fichiers que l'app charge", () => {
  assert.equal(inscrite(), empreinte(), "lance `npm run version` : un fichier de public/ a changé");
  const c = coque(), tous = liste();
  for (const f of tous.filter((x) => x.startsWith("/app/"))) assert.ok(c.includes(f), f + " manque dans COQUE");
  for (const f of c) assert.ok(f === "/" || tous.includes(f) || marque().icones.some((i) => i.i180 === f), f + " n'existe pas");
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8"), charges = [...page.matchAll(/<(?:link|script)[^>]*?(?:href|src)="(\/[^"#]+)"/g)].map((m) => m[1].split("?")[0]);
  for (const f of charges) assert.ok(c.includes(f) || f === marque().icones[0].manifeste, f + " est chargé par la page mais pas gardé");
  assert.ok(charges.includes("/app/apparence.js") && charges.indexOf("/app/apparence.js") < charges.indexOf("/app/style.css"), "le mode est posé avant les styles");
  for (const f of tous.filter((x) => x.endsWith(".js") && x !== "/app/main.js" && x !== "/app/apparence.js")) { const nom = f.split("/").pop(); assert.ok(tous.some((x) => x.endsWith(".js") && readFileSync(new URL("../public" + x, import.meta.url), "utf8").includes(`"./${nom}"`)), f + " n'est importé nulle part"); }
});
