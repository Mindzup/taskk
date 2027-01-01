// Quand une tâche prévient : à l'heure par défaut, avant, la veille, un instant précis ; changements d'heure, tâches sans heure ; les mots ; l'écriture libre.
import assert from "node:assert/strict";
import test from "node:test";
import { instantLocal } from "../public/app/regles.js";
import { CHOIX, annonce, commeDefaut, instantDe, libelleRappel, lireRappel, momentsDe, rappelsDe, resumeRappels } from "../public/app/moments.js";
import { appliquerTache, instantValide, lire, rappelsPropres } from "../public/app/taches.js";
import { appliquerReglage, ID_REGLAGES } from "../public/app/couleur.js";
import { id, paris } from "./outils.mjs";
const T = paris("2027-01-13T10:00:00+01:00"), AUJ = "2027-01-13", t = (o = {}) => ({ titre: "Appeler", jour: "2027-01-15", heure: "14:30", etat: "active", rappels: null, ...o });
const heures = (x, d) => momentsDe(x, d).map((m) => new Date(m.ms).toISOString().slice(0, 16));

test("par défaut : à l'heure de la tâche ; sans heure, rien ; aucun = aucun", () => {
  assert.deepEqual(heures(t()), ["2027-01-15T13:30"]); assert.deepEqual(heures(t({ heure: null })), []); assert.deepEqual(heures(t({ rappels: [] })), []);
  assert.deepEqual(heures(t(), [10]), ["2027-01-15T13:20"], "le rappel par défaut des réglages"); assert.deepEqual(heures(t(), []), [], "réglé sur Aucun"); assert.deepEqual(heures(t({ etat: "supprimee" })), []);
});
test("avant, plusieurs, un instant précis ; deux rappels au même moment n'en font qu'un", () => {
  assert.deepEqual(heures(t({ rappels: [0, 5, 60, 1440, "2027-01-14T18:00"] })), ["2027-01-14T13:30", "2027-01-14T17:00", "2027-01-15T12:30", "2027-01-15T13:25", "2027-01-15T13:30"]);
  assert.deepEqual(heures(t({ rappels: [0, "2027-01-15T14:30"] })), ["2027-01-15T13:30"]); assert.deepEqual(heures(t({ jour: null, heure: null, rappels: [0, 1440, "2027-01-14T18:00"] })), ["2027-01-14T17:00"], "sans date : seulement l'instant précis");
});
test("sans heure : 9 h, le jour même ou la veille", () => {
  assert.deepEqual(heures(t({ heure: null, rappels: [0] })), ["2027-01-15T08:00"]); assert.deepEqual(heures(t({ heure: null, rappels: [1440] })), ["2027-01-14T08:00"]);
  assert.deepEqual(rappelsDe(t({ heure: null, rappels: [0, 5, 60, 1440, 1500] })), [0, 1440], "l'heure retirée : « 5 min avant » se tait"); assert.deepEqual(rappelsDe(t({ heure: null, rappels: [5] })), []);
});
test("changements d'heure : la veille garde l'heure de la montre ; une heure avant reste une heure", () => {
  const ete = t({ jour: "2027-03-28", heure: "09:00", rappels: [1440] }); assert.equal(instantDe(ete, 1440), instantLocal("2027-03-27", "09:00")); assert.equal(instantDe(ete, 0) - instantDe(ete, 1440), 23 * 3600e3);
  const hiver = t({ jour: "2027-10-31", heure: "09:00" }); assert.equal(instantDe(hiver, 0) - instantDe(hiver, 1440), 25 * 3600e3); assert.equal(instantDe(hiver, 0) - instantDe(hiver, 60), 3600e3);
  assert.equal(instantDe(t({ jour: "2027-03-28", heure: "03:30" }), 60), instantLocal("2027-03-28", "03:30") - 3600e3); assert.ok(Number.isFinite(instantDe(t({ jour: "2027-03-28", heure: "02:30" }), 0)), "une heure qui n'existe pas ce jour-là a quand même un instant");
  assert.equal(instantDe(t({ rappels: [1500] }), 1500), instantLocal("2027-01-14", "14:30") - 3600e3);
});
test("valeurs permises seulement, rangées, six au plus ; null reste « par défaut »", () => {
  assert.equal(rappelsPropres(null), null); assert.equal(rappelsPropres("x"), null); assert.deepEqual(rappelsPropres([]), []);
  assert.deepEqual(rappelsPropres([60, 0, 60, -5, 1.5, 99999, "2027-01-14T18:00", "2027-02-30T10:00", "2027-01-14 18:00", null, {}]), [0, 60, "2027-01-14T18:00"]); assert.equal(rappelsPropres([1, 2, 3, 4, 5, 6, 7, 8]).length, 6);
  for (const x of ["2027-01-14T24:00", "2027-1-14T10:00", "", 5]) assert.equal(instantValide(x), false, String(x));
  assert.equal(commeDefaut([0], t()), true); assert.equal(commeDefaut([5], t()), false); assert.equal(commeDefaut([5], t(), [5]), true); assert.equal(commeDefaut([], t({ heure: null })), true); assert.equal(commeDefaut([0], t({ heure: null })), false);
});
test("les gestes : créer, modifier, garder ; un vieux téléphone n'y touche pas ; réglage par défaut", () => {
  const creer = (o) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t: T, ...o }, []), modifier = (x, champs) => appliquerTache(x, { op: id(), sur: x.id, type: "t.modifier", champs, t: T }, []);
  const x = creer({ jour: AUJ, heure: "14:30" }); assert.equal(x.rappels, null); const y = modifier(x, { rappels: [5, 0] }); assert.deepEqual(y.rappels, [0, 5]); assert.deepEqual(modifier(y, { titre: "Autre" }).rappels, [0, 5]); assert.deepEqual(modifier(y, { rappels: [] }).rappels, []); assert.equal(modifier(y, { rappels: null }).rappels, null);
  assert.deepEqual(creer({ jour: AUJ, rappels: [1440] }).rappels, [1440]); const r = creer({ jour: AUJ, heure: "09:00", repete: { u: "j", n: 1 }, rappels: [10, "2027-01-13T08:00", "2027-02-13T08:00"] }), f = appliquerTache(r, { op: id(), sur: r.id, type: "t.cocher", t: T }, []);
  assert.equal(f.jour, "2027-01-14"); assert.deepEqual(heures(f).slice(0, 2), ["2027-01-13T07:00", "2027-01-14T07:50"], "répétée : les rappels suivent la prochaine date");
  const op = (o) => ({ op: id(), sur: ID_REGLAGES, type: "r.poser", t: T, ...o }); assert.deepEqual(appliquerReglage(null, op({ rappels: [15] })), { id: ID_REGLAGES, couleur: null, rappels: [15], icone: null, mode: null, fuseau: null, agenda: null }); const a = appliquerReglage(null, op({ couleur: "violet" })), b = appliquerReglage(a, op({ rappels: [] }));
  assert.deepEqual([b.couleur, b.rappels], [a.couleur, []]); assert.deepEqual(appliquerReglage(b, op({ couleur: "bleu" })).rappels, [], "changer la couleur garde le rappel"); assert.equal(appliquerReglage(b, op({ rappels: [] })), undefined);
});
test("les mots : courts, et justes sans heure", () => {
  const x = t(), s = t({ heure: null }); assert.deepEqual(CHOIX.map((r) => libelleRappel(r, x, AUJ)), ["À l’heure", "5 min avant", "15 min avant", "30 min avant", "1 h avant", "1 jour avant"]);
  assert.deepEqual([90, 120, 2880, 10080, 20160].map((r) => libelleRappel(r, x, AUJ)), ["1 h 30 avant", "2 h avant", "2 jours avant", "1 semaine avant", "2 semaines avant"]); assert.deepEqual([0, 1440, 2880].map((r) => libelleRappel(r, s, AUJ)), ["Le jour même, 9:00", "La veille, 9:00", "2 jours avant, 9:00"]);
  assert.match(libelleRappel("2027-01-14T18:00", x, AUJ), /^Demain 18:00$/); assert.equal(resumeRappels([], x), "Aucun"); assert.equal(resumeRappels([0, 60], x, AUJ), "À l’heure +1");
});
test("la notification dit la tâche, quand, et le projet", () => {
  const x = t(), a = (r, o = x, p = "Papioca") => annonce(o, r, instantDe(o, r), p); assert.deepEqual(a(0), { titre: "Appeler", corps: "14:30 · Papioca" }); assert.equal(a(5).corps, "Dans 5 min · 14:30 · Papioca"); assert.equal(a(60, x, "").corps, "Dans 1 h · 14:30"); assert.equal(a(1440).corps, "Demain 14:30 · Papioca");
  assert.equal(a(0, t({ heure: null }), "").corps, "Aujourd’hui"); assert.equal(a(1440, t({ heure: null }), "").corps, "Demain"); assert.equal(annonce(t({ jour: null, heure: null }), "2027-01-14T18:00", instantLocal("2027-01-14", "18:00")).corps, "Rappel"); assert.ok(annonce(t({ titre: "x".repeat(500) }), 0, T).titre.length <= 180);
});
test("l'écriture libre : « 2 h avant », « la veille », « demain 18h » ; les erreurs sont dites", () => {
  const x = t(), l = (s, o = x) => lireRappel(s, o, T); for (const [s, r] of [["2 h avant", 120], ["45 min", 45], ["1h30 avant", 90], ["une heure et demie avant", 90], ["trois jours avant", 4320], ["2 semaines avant", 20160], ["la veille", 1440], ["à l’heure", 0], ["demain 18h", "2027-01-14T18:00"], ["le 14 à 9h", "2027-01-14T09:00"], ["demain", "2027-01-14T09:00"], ["8h", "2027-01-15T08:00"], ["2h", 120], ["8 h avant", 480], ["18h30", "2027-01-15T18:30"], ["une demi-heure avant", 30], ["demi-heure", 30], ["un quart d'heure avant", 15], ["trois quarts d’heure avant", 45], ["la veille à 18h", "2027-01-14T18:00"], ["la veille au soir", "2027-01-14T19:00"], ["1 jour avant à 9h30", "2027-01-14T09:30"], ["6h", 360], ["7h", "2027-01-15T07:00"], ["24h", 1440], ["48 h", 2880]]) assert.deepEqual(l(s), { r }, s);
  for (const s of ["bonjour", "aujourd'hui 8h", "90 jours avant", "", "tous les lundis", "10", "1h avant et 5 min avant", "2 h avant à 9h"]) { assert.equal(l(s).r, undefined, s); assert.equal(typeof l(s).erreur, "string"); } assert.match(l("aujourd'hui 8h").erreur, /passé/);
  assert.match(l("5 min", t({ heure: null })).erreur, /Sans heure/); assert.deepEqual(l("2 jours avant", t({ heure: null })), { r: 2880 }); assert.match(l("5 min", t({ jour: null, heure: null })).erreur, /date/); assert.deepEqual(l("demain 18h", t({ jour: null, heure: null })), { r: "2027-01-14T18:00" });
  const defaut = (s) => lireRappel(s, { jour: AUJ, heure: "09:00", repete: null }, T, true); assert.deepEqual([defaut("2 h avant"), defaut("3 jours avant"), defaut("à l'heure")], [{ r: 120 }, { r: 4320 }, { r: 0 }], "le rappel par défaut"); for (const s of ["la veille à 18h", "demain 18h", "8h", "bonjour"]) assert.match(defaut(s).erreur, /Écris plutôt « 2 h avant »/, s);
  const rep = { repete: { u: "s", n: 1, js: [5] } }; assert.deepEqual(l("la veille à 18h", t(rep)), { r: 1230 }, "répétée : un délai, qui la suit"); assert.match(l("la veille à 18h", t({ ...rep, heure: null })).erreur, /en jours/); assert.match(l("demain 18h", t({ repete: { u: "j", n: 1 } })).erreur, /répétée/); assert.deepEqual(l("2 h avant", t({ repete: { u: "j", n: 1 } })), { r: 120 });
});
test("l'ajout rapide : « rappel 1h avant », « sans rappel »", () => {
  const l = (s) => lire(s, { t: T }); let r = l("Appeler Paul demain 14h30 rappel 1h avant"); assert.deepEqual([r.titre, r.heure, r.jour, r.rappels], ["Appeler Paul", "14:30", "2027-01-14", [60]]);
  r = l("Appeler Paul demain 14h rappel 5 min avant rappel la veille"); assert.deepEqual([r.titre, r.heure, r.duree, r.rappels], ["Appeler Paul", "14:00", null, [5, 1440]]); r = l("Dormir demain 22h sans rappel"); assert.deepEqual([r.titre, r.rappels], ["Dormir", []]);
  assert.equal(l("Appeler Paul demain 14h").rappels, null); r = l("Envoyer le rappel de cotisation demain"); assert.deepEqual([r.titre, r.rappels], ["Envoyer le rappel de cotisation", null]); r = l("Rappeler Paul 1h avant le train"); assert.equal(r.rappels, null);
});
test("l'ajout rapide : les tournures courantes, à la voix comme au clavier", () => {
  for (const [s, r] of [["rappel 30 min", [30]], ["rappel 1h", [60]], ["rappel une demi-heure avant", [30]], ["rappel un quart d'heure avant", [15]], ["avec un rappel 1 jour avant et 1h avant", [60, 1440]], ["rappel 1 jour avant, 1h avant", [60, 1440]], ["rappel 1h et 5 min avant", [5, 60]], ["rappel 24h avant", [1440]], ["rappelle-moi 1h avant", [60]], ["préviens-moi la veille", [1440]], ["rappel la veille à 18h", ["2027-01-17T18:00"]], ["rappel 2 jours avant à 9h30", ["2027-01-16T09:30"]], ["Rappel à l'heure et rappel 1h avant p1", [0, 60]]]) {
    const l = lire("Dentiste lundi 14h " + s, { t: T }); assert.deepEqual([l.titre, l.jour, l.heure, l.duree, l.rappels], ["Dentiste", "2027-01-18", "14:00", null, r], s);
  }
  const l = lire("Rappel la veille : appeler Paul lundi 14h #x", { t: T }); assert.deepEqual([l.titre, l.rappels], ["Appeler Paul #x", [1440]]);
  assert.deepEqual(lire("Yoga tous les lundis 9h rappel la veille à 18h", { t: T }).rappels, [900], "répétée : un délai, qui la suit");
});
test("l'ajout rapide : « rappel » dans un titre reste dans le titre, mot pour mot", () => {
  for (const s of ["Envoyer un rappel 2 jours avant la fin du contrat", "Créer l'email de rappel 2 jours avant la livraison", "Faire un rappel la veille du mariage", "Rappel à l'heure d'hiver : changer les horloges", "Préparer SMS de rappel la veille", "Séquence emails : rappel 1 jour avant et rappel 1h avant", "Rappelle-moi une heure avant le train de prendre mon billet", "Me rappeler 2 jours avant de confirmer l'hôtel", "Vérifier les rappels 2 jours avant", "Appeler Paul rappel la veille", "Relancer les clients sans rappel", "Rappel vaccin 1 semaine avant le départ"]) { const l = lire(s, { t: T }); assert.deepEqual([l.titre, l.jour, l.rappels], [s, null, null], s); }
  for (const [s, titre] of [["Programmer le rappel 30 min avant le webinaire demain 14h", "Programmer le rappel 30 min avant le webinaire"], ["Rappel de vaccin demain 14h", "Rappel de vaccin"], ["Rappeler Paul demain 14h", "Rappeler Paul"], ["Voiture sans rappel constructeur demain 14h", "Voiture sans rappel constructeur"]]) { const l = lire(s, { t: T }); assert.deepEqual([l.titre, l.jour, l.heure, l.duree, l.rappels], [titre, "2027-01-14", "14:00", null, null], s); }
  let l = lire("Appel Paul rappel 1h avant", { t: T }); assert.equal(l.rappels, null); l = lire("Appel Paul rappel 1h avant", { t: T, ecran: { jour: AUJ, heure: "15:00" } }); assert.deepEqual([l.titre, l.rappels], ["Appel Paul", [60]], "la date vient de l'écran");
  l = lire("Appel Paul lundi rappel 1h avant", { t: T }); assert.deepEqual([l.titre, l.rappels], ["Appel Paul rappel 1h avant", null], "sans heure, « 1h avant » ne veut rien dire : c'est laissé, bien visible"); l = lire("Appel Paul lundi rappel la veille", { t: T }); assert.deepEqual([l.titre, l.rappels], ["Appel Paul", [1440]]);
  l = lire("Appel Paul rappel la veille à 18h", { t: T, choisie: { jour: "2027-01-20", heure: null, repete: null } }); assert.deepEqual([l.titre, l.rappels], ["Appel Paul", ["2027-01-19T18:00"]], "la date choisie dans la feuille l'emporte");
  l = lire("Dentiste lundi 14h rappel 1 jour avant et 1h avant", { t: T, sauf: new Set(["rappel:et 1h avant"]) }); assert.deepEqual([l.titre, l.rappels], ["Dentiste et 1h avant", [1440]], "une pastille retirée : ses mots reviennent au titre, l'autre rappel reste");
});
