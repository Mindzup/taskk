// L'import depuis Todoist : lecture des fichiers, des dates en français et en anglais, rien de perdu, rien de doublé.
// Les fichiers d'essai (test/exemples-todoist/) sont inventés.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import { comparer, gestes, lireCsv, lireDate, lireFichiers, lireProjet, lireZip, nomDuProjet, numeroDe } from "../public/app/todoist.js";
import { appliquerSection, appliquerTache } from "../public/app/taches.js";
import { ID } from "../public/app/regles.js";
import { avecFuseau } from "../public/app/fuseau.js";

const T = Date.parse("2027-01-01T10:00:00Z"), ICI = new URL("./exemples-todoist/", import.meta.url);   // un vendredi
const noms = readdirSync(ICI).filter((f) => f.endsWith(".csv")), exemples = () => noms.map((nom) => ({ nom, octets: new Uint8Array(readFileSync(new URL(encodeURIComponent(nom), ICI))), date: T }));
// Un ZIP comme en écrit un serveur : chaque fichier serré, la table à la fin.
function zip(fichiers, { serre = true } = {}) {
  const corps = [], table = []; let place = 0;
  for (const { nom, octets } of fichiers) {
    const n = Buffer.from(nom), d = serre ? deflateRawSync(octets) : Buffer.from(octets), a = Buffer.alloc(30), b = Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50, 0); a.writeUInt16LE(serre ? 8 : 0, 8); a.writeUInt32LE(d.length, 18); a.writeUInt32LE(octets.length, 22); a.writeUInt16LE(n.length, 26);
    b.writeUInt32LE(0x02014b50, 0); b.writeUInt16LE(serre ? 8 : 0, 10); b.writeUInt16LE((10 << 11) | (30 << 5), 12); b.writeUInt16LE((46 << 9) | (12 << 5) | 20, 14); b.writeUInt32LE(d.length, 20); b.writeUInt32LE(octets.length, 24); b.writeUInt16LE(n.length, 28); b.writeUInt32LE(place, 42);
    corps.push(a, n, d); table.push(b, n); place += 30 + n.length + d.length;
  }
  const t = Buffer.concat(table), fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(fichiers.length, 8); fin.writeUInt16LE(fichiers.length, 10); fin.writeUInt32LE(t.length, 12); fin.writeUInt32LE(place, 16);
  return new Uint8Array(Buffer.concat([...corps, t, fin]));
}
// Joue l'import comme le téléphone : projets créés, gestes appliqués aux règles de l'app.
function jouer(lus, m) {
  for (const p of lus) {
    if (!p.lignes.some((l) => l.pris && l.etat !== "deja")) continue;
    if (p.neuf) m.projets.push({ id: "p" + m.projets.length, nom: p.nom, mots: [], actif: true, parent: null });
    const projet = p.boite ? null : m.projets.find((x) => x.nom === p.nom).id;
    for (const [type, id, c] of gestes(p, { projet, sections: m.sections, taches: m.taches, t: T })) {
      const op = { op: numeroDe("op" + id + type), sur: id, type, t: T, v: 54, ...c }, [carte, f] = type[0] === "s" ? [m.sections, appliquerSection] : [m.taches, appliquerTache];
      const x = f(carte.get(id) || null, op, m.projets); if (x) carte.set(id, x);
    }
  }
}
const vide = () => ({ projets: [], taches: new Map(), sections: new Map() });
const d = (s, langue = "fr", ref) => { const x = lireDate(s, { langue, t: T, ref }); return x && [x.jour, x.heure, x.repete, x.doute]; };

test("CSV : guillemets, virgules, retours à la ligne, points-virgules, marque de début", () => {
  assert.deepEqual(lireCsv('a,b\n"x, y","il dit ""oui"""\n"deux\nlignes",\n'), [["a", "b"], ["x, y", 'il dit "oui"'], ["deux\nlignes", ""]]);
  assert.deepEqual(lireCsv("\uFEFFa;b\r\n1,5;2\r\n"), [["a", "b"], ["1,5", "2"]]);
  assert.equal(nomDuProjet("sauvegarde/Courses [6XGgm6PHrGgMpCFX].csv"), "Courses"); assert.equal(nomDuProjet("Courses (1).csv"), "Courses"); assert.equal(nomDuProjet("Idées [v2].csv"), "Idées [v2]");
});

test("ZIP : serré ou non, dossiers et fichiers cachés passés ; un fichier abîmé est refusé, pas avalé", async () => {
  const f = exemples(); for (const serre of [true, false]) { const l = await lireZip(zip([...f, { nom: "__MACOSX/x.csv", octets: new Uint8Array([1]) }], { serre })); assert.deepEqual(l.map((x) => x.nom), noms); assert.deepEqual(Buffer.from(l[0].octets), Buffer.from(f[0].octets)); assert.equal(new Date(l[0].date).getFullYear(), 2026); }
  const tout = await lireFichiers([{ nom: "sauvegarde.zip", octets: zip(f), date: T }], { t: T }); assert.equal(tout.projets.length, 3); assert.deepEqual(tout.refuses, []);
  const casse = zip(f).slice(0, 300); assert.equal((await lireFichiers([{ nom: "casse.zip", octets: casse, date: T }], { t: T })).refuses.length, 1);
  const autre = await lireFichiers([{ nom: "notes.csv", octets: new TextEncoder().encode("nom,prix\npomme,2"), date: T }], { t: T }); assert.equal(autre.projets.length, 0); assert.match(autre.refuses[0].raison, /Todoist/);
});

test("dates en français", () => {
  assert.deepEqual(d("27 janv. 2027"), ["2027-01-27", null, null, null]); assert.deepEqual(d("27 janv. 2027 14:00"), ["2027-01-27", "14:00", null, null]); assert.deepEqual(d("03/04/2027"), ["2027-04-03", null, null, null]); assert.deepEqual(d("2027-01-27"), ["2027-01-27", null, null, null]);
  assert.deepEqual(d("chaque lundi à 18h"), ["2027-01-04", "18:00", { u: "s", n: 1, js: [1] }, null]); assert.deepEqual(d("chaque lun., mer., ven."), ["2027-01-01", null, { u: "s", n: 1, js: [1, 3, 5] }, null]);
  assert.deepEqual(d("tous les derniers vendredis du mois"), ["2027-01-29", null, { u: "m", n: 1, rg: -1, jr: 5 }, null]); assert.deepEqual(d("chaque 2, 15, 27"), ["2027-01-02", null, { u: "m", n: 1, jl: [2, 15, 27] }, null]);
  assert.deepEqual(d("chaque! 3 jours")[2], { u: "j", n: 3, coche: true }); assert.deepEqual(d("chaque matin").slice(1, 3), ["09:00", { u: "j", n: 1 }]); assert.deepEqual(d("chaque jour jusqu'au 3 mars")[2], { u: "j", n: 1, jusqu: "2027-03-03" });
});

test("dates en anglais", () => {
  assert.deepEqual(d("Jan 27 2027 10:00", "en"), ["2027-01-27", "10:00", null, null]); assert.deepEqual(d("27 Jan", "en"), ["2027-01-27", null, null, null]); assert.deepEqual(d("every friday at 8pm", "en"), ["2027-01-01", "20:00", { u: "s", n: 1, js: [5] }, null]);
  assert.deepEqual(d("every mon, wed and fri", "en")[2], { u: "s", n: 1, js: [1, 3, 5] }); assert.deepEqual(d("every weekday", "en")[2], { u: "s", n: 1, js: [1, 2, 3, 4, 5] }); assert.deepEqual(d("every 3rd friday", "en")[2], { u: "m", n: 1, rg: 3, jr: 5 });
  assert.deepEqual(d("every 2, 15, 27", "en")[2], { u: "m", n: 1, jl: [2, 15, 27] }); assert.deepEqual(d("every last day", "en")[2], { u: "m", n: 1, jm: 31 }); assert.deepEqual(d("every 14 jan", "en")[2], { u: "a", n: 1, jm: 14, mo: 1 }); assert.deepEqual(d("every! 3 months", "en")[2], { u: "m", n: 3, coche: true });
  assert.deepEqual(d("every day from 10 may until 20 may", "en"), ["2027-05-10", null, { u: "j", n: 1, jusqu: "2027-05-20" }, null]); assert.deepEqual(d("every other week", "en")[2], { u: "s", n: 2 });
  assert.deepEqual(d("chaque lundi", "en")[2], { u: "s", n: 1, js: [1] }, "une langue mal dite n'empêche pas de lire");
});

test("ce qui est supposé est dit ; ce qui n'est pas compris n'est jamais inventé", () => {
  assert.match(d("every 2 weeks", "en")[3], /Prochaine date/); assert.match(d("every year", "en")[3], /Prochaine date/); assert.equal(d("every day", "en")[3], null);
  assert.match(d("03/04/2027", "en")[3], /Jour et mois/); assert.equal(d("03/25/2027", "en")[3], null); assert.match(d("27 déc.")[3], /Année/); assert.match(d("demain")[3], /fichier/);
  assert.equal(d("demain", "fr", Date.parse("2026-12-20T10:00:00Z"))[0], "2026-12-21"); assert.equal(d("27 déc.", "fr", Date.parse("2026-12-20T10:00:00Z"))[0], "2026-12-27", "sans année : celle du fichier");
  for (const [s, l] of [["every 14 jan, 14 apr", "en"], ["every 12 hours", "en"], ["toutes les 4 heures", "fr"], ["31 févr. 2027", "fr"], ["30 feb 2027", "en"], ["2027-02-30", "en"], ["patate", "fr"], ["every", "en"], ["jeden Montag", "de"]]) assert.equal(d(s, l), null, s);
});

test("un projet : sections, sous-tâches, commentaires, étiquettes, et rien de perdu", async () => {
  const { projets: [boite, courses, jardin] } = await lireFichiers(exemples(), { t: T });
  assert.equal(boite.boite, true); assert.match(boite.lignes[0].note, /Une ligne\r?\net une autre/); assert.equal(new Set(boite.lignes.map((l) => l.id)).size, 2, "deux tâches du même nom restent deux tâches"); assert.match(boite.restes[0], /Ligne inconnue/);
  const [cafe, sacs, frais] = courses.lignes; assert.equal(cafe.titre, "Acheter du café"); assert.deepEqual(cafe.etiquettes, ["magasin"]); assert.equal(cafe.priorite, 2); assert.equal(cafe.note, "Moulu, pas en grains"); assert.equal(sacs.parent, cafe.id); assert.equal(cafe.section, null);
  assert.equal(frais.titre, 'Fromage, beurre et "petits" yaourts'); assert.equal(frais.section, courses.sections[0].id); assert.match(frais.note, /Le marché ferme/);
  const par = Object.fromEntries(jardin.lignes.map((l) => [l.titre, l])), eau = par["Water the lemon tree"]; assert.match(eau.note, /https:\/\/example\.com\/lemon/); assert.deepEqual(eau.etiquettes, ["outside", "plants"]);
  assert.equal(par["Take a picture"].parent, eau.id); assert.ok(par["Take a picture"].doutes.length); assert.match(par["Order seeds"].note, /every 14 jan, 14 apr/); assert.match(par["Order seeds"].note, /Robin/); assert.deepEqual(par["Order seeds"].doutes, ["Date pas comprise"]);
  assert.equal(par["Meet the neighbours"].duree, 45); assert.equal(par["Renew the insurance"].jour, "2027-02-15"); assert.match(par["Renew the insurance"].note, /Date limite/); assert.match(par["Call the nursery"].note, /America\/Toronto/); assert.match(par["Call the nursery"].note, /plan\.pdf/);
  for (const p of [boite, courses, jardin]) for (const l of p.lignes) assert.match(l.id, ID);
  const un = (nom, suite = "") => ({ nom, octets: new TextEncoder().encode(`TYPE,CONTENT\ntask,Appeler${suite}`), date: T });
  const deux = (await lireFichiers([un("Divers [aaaaaa].csv"), un("Divers [bbbbbb].csv", "\ntask,Trier")], { t: T })).projets; assert.equal(new Set(deux.flatMap((p) => p.lignes.map((l) => l.id))).size, 3, "deux projets du même nom : chaque tâche garde son numéro");
  assert.equal((await lireFichiers([un("Divers [aaaaaa].csv"), un("Divers (1).csv")], { t: T })).projets.length, 1, "le même fichier choisi deux fois ne compte qu'une fois");
});

test("les fuseaux : « demain » et les heures suivent celui du compte ; une heure d'ailleurs est signalée, jamais décalée en silence", async () => {
  const tard = Date.parse("2027-01-15T22:30:00Z"), dit = (f, x) => avecFuseau(f, () => { const r = lireDate(x, { langue: "fr", t: tard, ref: tard }); return [r.jour, r.heure].join(" ").trim(); });   // le 15 au Québec, déjà le 16 à Dubaï
  assert.equal(dit("America/Toronto", "demain"), "2027-01-16"); assert.equal(dit("Asia/Dubai", "demain"), "2027-01-17"); assert.equal(dit("Asia/Dubai", "2027-01-20T08:00:00Z"), "2027-01-20 12:00"); assert.equal(dit("America/Toronto", "2027-01-20T08:00:00Z"), "2027-01-20 03:00"); assert.equal(dit("Asia/Dubai", "27 janv. 2027 14:00"), "2027-01-27 14:00", "une heure écrite reste la même");
  // Tout se lit d'un trait, sans attente, pour rester dans le fuseau demandé.
  const un = (zone, jour = "27 janv. 2027 14:00") => `TYPE,CONTENT,DATE,DATE_LANG,TIMEZONE\ntask,Appeler,${jour},fr,${zone}`, doutes = (compte, zone, jour) => avecFuseau(compte, () => lireProjet("Divers.csv", un(zone, jour), { t: T })).lignes[0].doutes;
  assert.deepEqual(doutes("America/Toronto", "America/Montreal"), []); assert.deepEqual(doutes("Europe/Brussels", "Europe/Paris"), []); assert.deepEqual(doutes("America/Toronto", "Europe/Paris"), ["Heure d’un autre fuseau"]); assert.deepEqual(doutes("Asia/Dubai", "Nulle/Part"), ["Heure d’un autre fuseau"]);
  assert.deepEqual(doutes("Africa/Tunis", "Europe/Paris"), [], "l'hiver, la même heure"); assert.deepEqual(doutes("Africa/Tunis", "Europe/Paris", "27 juil. 2027 14:00"), ["Heure d’un autre fuseau"], "pas l'été");
});

test("relancer l'import ne double rien ; une tâche supprimée ou du même nom n'est pas reprise sans accord", async () => {
  const m = vide(), lire = async () => comparer((await lireFichiers(exemples(), { t: T })).projets, m); let lus = await lire();
  assert.ok(lus.flatMap((p) => p.lignes).every((l) => l.pris)); jouer(lus, m); const n = m.taches.size; assert.equal(n, lus.flatMap((p) => p.lignes).length); assert.equal(m.projets.length, 2); assert.equal(m.sections.size, 2);
  for (const t of m.taches.values()) if (t.parent) assert.equal(m.taches.get(t.parent).projet, t.projet);
  lus = await lire(); assert.ok(lus.flatMap((p) => p.lignes).every((l) => l.etat === "deja" && !l.pris)); jouer(lus, m); assert.equal(m.taches.size, n); assert.equal(m.projets.length, 2);
  const x = [...m.taches.values()].find((t) => t.titre === "Order seeds"); m.taches.set(x.id, { ...x, etat: "supprimee" }); lus = await lire(); const l = lus.flatMap((p) => p.lignes).find((y) => y.id === x.id); assert.equal(l.etat, "otee"); assert.equal(l.pris, false);
  l.pris = true; jouer(lus, m); assert.equal(m.taches.get(x.id).etat, "active"); assert.equal(m.taches.size, n);
  const a = vide(); a.taches.set("1", { id: "1", titre: "ranger le garage", projet: null, etat: "active" }); const b = comparer((await lireFichiers(exemples(), { t: T })).projets, a)[0]; assert.ok(b.lignes.every((y) => y.etat === "jumelle" && !y.pris));
});

test("un gros projet se lit vite ; un titre ou une note trop longs sont gardés", () => {
  const tete = "TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,DATE,DATE_LANG\n", t0 = performance.now(), p = lireProjet("Gros", tete + Array.from({ length: 1500 }, (_, k) => `task,Tâche ${k},,4,1,every mon at 9:00,en`).join("\n"), { t: T });
  assert.equal(p.lignes.length, 1500); assert.equal(new Set(p.lignes.map((l) => l.id)).size, 1500); assert.ok(performance.now() - t0 < 3000);
  const long = "mot ".repeat(200).trim(), q = lireProjet("Long", `${tete}task,${long},${"x".repeat(5000)},4,1,,fr`, { t: T }); assert.ok(q.lignes[0].titre.length <= 500); assert.ok(q.lignes[0].note.startsWith(long)); assert.ok(q.lignes[0].doutes.length >= 2); assert.equal(q.restes.length, 1);
});
test("fichiers piégés : une date sans fin et un ZIP qui ment sur sa taille s'arrêtent tout de suite", async () => {
  const t = performance.now(); for (const s of ["every 1, 1", "every mon, mon", "chaque lundi, lundi", "every 1, ".repeat(2)]) assert.equal(lireDate(s + ", 1".repeat(40) + " x", { langue: "en" }), null); assert.ok(performance.now() - t < 500, "lecture trop lente");
  assert.deepEqual(lireDate("every 1, 15", { langue: "en" }).repete.jl, [1, 15]);
  const corps = deflateRawSync(Buffer.alloc(40e6)), nom = Buffer.from("a.csv"), loc = Buffer.alloc(30), cen = Buffer.alloc(46), fin = Buffer.alloc(22); loc.writeUInt16LE(5, 26); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(corps.length, 20); cen.writeUInt32LE(10, 24); cen.writeUInt16LE(5, 28); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(35 + corps.length, 16);
  await assert.rejects(lireZip(new Uint8Array(Buffer.concat([loc, nom, corps, cen, nom, fin]))), /taille/);
});
