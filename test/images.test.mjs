// Les images des idées : les règles, ce que le serveur accepte, garde, rend et efface.
import assert from "node:assert/strict";
import test from "node:test";
import { appel, entrer, id, monde } from "./outils.mjs";
import { IMAGES_AU_PLUS, IMAGE_OTEE, POIDS_IMAGE, appliquer, appliquerImage, blocs, imagesDe, nettoyer, valide } from "../public/app/regles.js";
import { MAX_ENVOI } from "../src/images.js";
const { default: worker } = await import("../src/worker.js");
const envoyer = async (env, c, gestes) => (await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } })).json();
const lire = async (env, c) => (await appel(worker, env, "/api/etat", { cookie: c })).json();
const bloc = (marque, corps) => [0xff, marque, (corps.length + 2) >> 8, (corps.length + 2) & 255, ...corps], mots = (s) => [...Buffer.from(s, "latin1")];
// Un faux JPEG : les blocs voulus, puis l'image (du bruit).
const jpeg = (n = 600, ...plus) => Uint8Array.from([0xff, 0xd8, ...bloc(0xe0, mots("JFIF\0")), ...plus.flat(), ...bloc(0xdb, Array(65).fill(3)), 0xff, 0xda, 0, 4, 1, 1, ...Array.from({ length: n }, (_, k) => (k * 7) & 127), 0xff, 0xd9]);
const EXIF = bloc(0xe1, mots("Exif\0\0GPSLatitude-SECRET")), b64 = (o) => Buffer.from(o).toString("base64");
const deposer = async (env, c, im, grande = jpeg(900), petite = jpeg(200), plus = {}) => { const r = await appel(worker, env, "/api/image/" + im, { cookie: c, method: "POST", octets: typeof grande === "string" ? grande : b64(petite) + "\n" + b64(grande), headers: { "Content-Type": "text/plain" }, ...plus }); return [r.status, await r.json()]; };

test("image : le lieu, la date et le modèle de l'appareil quittent le fichier, l'image reste", () => {
  const icc = bloc(0xe2, [...mots("ICC_PROFILE\0"), 1, 1, 9]), sale = jpeg(300, EXIF, icc, bloc(0xfe, mots("commentaire")), bloc(0xed, mots("Photoshop"))), net = nettoyer(sale);
  assert.doesNotMatch(Buffer.from(net).toString("latin1"), /Exif|SECRET|commentaire|Photoshop/); assert.match(Buffer.from(net).toString("latin1"), /ICC_PROFILE/); assert.deepEqual(net, jpeg(300, icc)); assert.deepEqual(nettoyer(net), net);
  for (const faux of [new Uint8Array(0), Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 0]), jpeg().slice(0, 30)]) assert.equal(nettoyer(faux), null); assert.equal(blocs(Uint8Array.from([1, 2, 3])), null);
});
test("règles : une idée peut n'avoir qu'une image ; poser, retirer, remettre", () => {
  const t = Date.now(), g = (type, p) => ({ op: id(), sur: id(), type, t, ...p });
  assert.equal(appliquer(null, { type: "creer", idee: id(), texte: " ", t }), undefined); const i = appliquer(null, { type: "creer", idee: id(), texte: " ", images: 1, t }); assert.equal(i.texte, ""); assert.equal(i.projet, null);
  const j = { ...i, texte: "Mot" }; assert.equal(appliquer(j, { type: "texte", texte: "", t }), undefined); assert.equal(appliquer(j, { type: "texte", texte: "", vide: true, t }).texte, "");
  assert.ok(!valide(g("i.poser", {}))); assert.ok(valide(g("i.poser", { idee: id() }))); assert.ok(valide(g("i.oter", {})));
  const pose = g("i.poser", { idee: i.id, l: 1200.4, h: 900 }), ici = { idee: true, nombre: 0 }, x = appliquerImage(null, pose, ici); assert.deepEqual([x.l, x.h, x.ote, x.poids, x.ordre], [1200, 900, null, null, t]);
  assert.equal(appliquerImage(x, pose, ici), undefined); assert.equal(appliquerImage(null, pose, { idee: false }), undefined); assert.equal(appliquerImage(null, pose, { idee: true, nombre: IMAGES_AU_PLUS }), undefined); for (const l of [0, -3, NaN, 9000, "x"]) assert.equal(appliquerImage(null, { ...pose, l }, ici), undefined);
  const o = appliquerImage(x, g("i.oter")); assert.equal(o.ote, t); assert.equal(appliquerImage(o, g("i.oter")), undefined); assert.equal(appliquerImage(o, g("i.remettre")).ote, null); assert.equal(appliquerImage(x, g("i.remettre")), undefined); assert.equal(appliquerImage(null, g("i.oter")), undefined);
  assert.deepEqual(imagesDe([{ ...x, id: "b", ordre: 2 }, { ...x, id: "a", ordre: 1 }, o, { ...x, id: "c", idee: "autre" }], i.id).map((y) => y.id), ["a", "b"]);
});
test("serveur : l'image arrive après son geste, une seule fois ; elle n'est jamais dans la liste, ni lisible sans le code", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id(), im = id();
  assert.deepEqual(await deposer(env, c, im), [404, { erreur: "Image inconnue.", inconnue: true }]);
  const r = await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "", images: 1, t }, { op: id(), sur: im, type: "i.poser", idee, l: 40, h: 30, t }]); assert.equal(r.fait.length, 2); assert.equal(r.images.length, 1); assert.equal(r.images[0].poids, null); assert.equal(r.idees[0].texte, "");
  assert.equal((await appel(worker, env, "/api/image/" + im, { cookie: c })).status, 404);
  const un = jpeg(900), petite = jpeg(200); assert.deepEqual(await deposer(env, c, im, un, petite), [200, { id: im, poids: un.length }]); assert.deepEqual(await deposer(env, c, im, jpeg(1200)), [200, { id: im, poids: un.length }]); assert.equal(env.BASE.lignes("images_octets").length, 1);
  const g = await appel(worker, env, "/api/image/" + im, { cookie: c }); assert.equal(g.status, 200); assert.match(g.headers.get("Content-Type"), /text\/plain/); assert.match(g.headers.get("Cache-Control"), /no-store/); assert.equal(await g.text(), b64(un)); assert.equal(await (await appel(worker, env, `/api/image/${im}?petite`, { cookie: c })).text(), b64(petite));
  const lus = env.BASE.journal.length, e = await lire(env, c); assert.equal(e.images.length, 1); assert.equal(e.images[0].poids, un.length); assert.ok(!JSON.stringify(e).includes(b64(un).slice(20, 60))); assert.ok(env.BASE.journal.slice(lus).every((s) => !/images_octets/.test(s)), "la liste ne lit jamais les images");
  for (const chemin of [im, im + "?petite"]) { const x = await appel(worker, env, "/api/image/" + chemin); assert.equal(x.status, 401); assert.equal(await x.text(), '{"erreur":"Connecte-toi."}'); } assert.equal((await deposer(env, undefined, im))[0], 401);
  assert.equal((await deposer(env, c, im, un, petite, { headers: { Origin: "https://autre.exemple" } }).catch(() => [403]))[0], 403);
  for (const p of ["/api/image/", "/api/image/x", "/api/image/" + im.toUpperCase() + "/.."]) assert.equal((await appel(worker, env, p, { cookie: c })).status, 404, p);
});
test("serveur : type, poids et contenu caché vérifiés", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id(), im = id(); await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "Une idée", t }, { op: id(), sur: im, type: "i.poser", idee, l: 40, h: 30, t }]);
  const bon = b64(jpeg(200)), png = b64(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, ...Array(300).fill(1)])), html = b64(Buffer.from("<script>alert(1)</script>".repeat(20)));
  for (const corps of ["", bon, bon + "\n", "\n" + bon, `${bon}\n${png}`, `${png}\n${bon}`, `${bon}\n${html}`, `${bon}\n${bon}\n${bon}`, `${bon}\n${bon.slice(0, -1)}`, `${bon}\n${b64(jpeg(300, EXIF))}`, `${b64(jpeg(200, EXIF))}\n${bon}`, `${b64(jpeg(30000))}\n${bon}`]) assert.equal((await deposer(env, c, im, corps))[0], 415, corps.slice(0, 40));
  assert.equal((await deposer(env, c, im, jpeg(POIDS_IMAGE + 10)))[0], 415); assert.equal((await deposer(env, c, im, "A".repeat(MAX_ENVOI + 1)))[0], 413); assert.equal(env.BASE.lignes("images_octets").length, 0); assert.equal((await deposer(env, c, im, jpeg(POIDS_IMAGE - 200)))[0], 200);
});
test("serveur : effacer une idée efface ses images ; retirée, une image revient pendant 30 jours ; une idée inconnue n'en reçoit pas", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), a = id(), b = id(), [i1, i2, i3] = [id(), id(), id()], g = (type, p) => ({ op: id(), type, t, ...p });
  let r = await envoyer(env, c, [g("creer", { idee: a, texte: "Une" }), g("creer", { idee: b, texte: "Deux" }), g("i.poser", { sur: i1, idee: a, l: 9, h: 9 }), g("i.poser", { sur: i2, idee: b, l: 9, h: 9 }), g("i.poser", { sur: i3, idee: id(), l: 9, h: 9 })]); assert.equal(r.fait.length, 5); assert.deepEqual(r.images.map((x) => x.id), [i1, i2]);
  for (const x of [i1, i2]) await deposer(env, c, x);
  r = await envoyer(env, c, [g("i.oter", { sur: i2, idee: b })]); assert.ok(r.images[0].ote); assert.equal(env.BASE.lignes("images_octets").length, 2); r = await envoyer(env, c, [g("i.remettre", { sur: i2, idee: b })]); assert.equal(r.images[0].ote, null); assert.ok(r.images[0].poids > 0);
  r = await envoyer(env, c, [g("tache", { idee: a, tache: id() })]); assert.equal((await lire(env, c)).images.length, 2, "devenue une tâche, l'idée garde son image");
  r = await envoyer(env, c, [g("restaurer", { idee: a }), g("corbeille", { idee: a }), g("i.poser", { sur: id(), idee: a, l: 5, h: 5 }), g("effacer", { idee: a })]); assert.deepEqual(r.effacees, [a]); assert.deepEqual(r.images, []); assert.deepEqual(env.BASE.lignes("images").map((x) => x.id), [i2]); assert.deepEqual(env.BASE.lignes("images_octets").map((x) => x.id), [i2]); assert.equal((await deposer(env, c, i1))[0], 404);
  await envoyer(env, c, [g("i.oter", { sur: i2, idee: b })]); env.BASE.db.exec(`UPDATE images SET ote = ${t - IMAGE_OTEE - 1000}`); assert.equal((await lire(env, c)).images.length, 0); const i4 = id(); await envoyer(env, c, [g("i.poser", { sur: i4, idee: b, l: 5, h: 5 }), g("i.oter", { sur: i4, idee: b })]); assert.deepEqual(env.BASE.lignes("images").map((x) => x.id), [i4]); assert.equal(env.BASE.lignes("images_octets").length, 0);
});
test("export : le texte dit combien d'images, la sauvegarde les nomme ; la connexion interdit toujours le reste", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), a = id(), im = id(); await envoyer(env, c, [{ op: id(), idee: a, type: "creer", texte: "", images: 1, t }, { op: id(), sur: im, type: "i.poser", idee: a, l: 9, h: 9, t }]); await deposer(env, c, im);
  const x = await (await appel(worker, env, "/api/export", { cookie: c })).text(); assert.match(x, /- \(sans texte\)\n  notée le [\d/]+, 1 image\n/); const j = await (await appel(worker, env, "/api/export?format=json", { cookie: c })).json(); assert.deepEqual(j.images.map((y) => y.id), [im]); assert.equal(j.version, 5);
  const csp = (await appel(worker, env, "/", { cookie: c })).headers.get("Content-Security-Policy"); assert.match(csp, /img-src 'self' data: blob:;/); assert.match(csp, /default-src 'none'/);
});
