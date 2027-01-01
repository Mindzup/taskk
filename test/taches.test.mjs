// Les tâches : récurrences (fins de mois, 29 février, retards, changement d'heure), sous-tâches d'une tâche répétée,
// lecture du français et ses pièges, vues, filtres, et le serveur (envoi répété, annuler, idée → tâche).
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { appliquer, instantLocal, jourLocal, plus, valide } from "../public/app/regles.js";
import { aFaire, appliquerFiltre, appliquerSection, appliquerTache, chercher, compteFiltre, enfants, entre, etiquettes, faite, libelleJour, libelleRepete, lire, premiere, regleValide, requete, sectionsDe, suivante, texteDeRegle, vueAVenir, vueAgenda, vueAujourdhui, vueBoite, vueFiltre, vueHistorique, vueProjet, vueRequete, vueSections, vueTerminees } from "../public/app/taches.js";
import { appel, entrer, id, migrations, monde, paris } from "./outils.mjs";
const { default: worker } = await import("../src/worker.js");

const PROJETS = (() => { const db = new DatabaseSync(":memory:"); db.exec(migrations()); return db.prepare("SELECT * FROM projets ORDER BY ordre").all().map((p) => ({ ...p, mots: JSON.parse(p.mots), actif: !!p.actif })); })();
const T = paris("2027-01-13T10:00:00+01:00");   // un mercredi
const creer = (plusOp = {}, t = T) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t, ...plusOp }, PROJETS);
const geste = (x, type, t = T, plusOp = {}, avant) => appliquerTache(x, { op: id(), sur: x.id, type, t, ...plusOp }, PROJETS, avant);
const le = (jour, heure = "10:00") => instantLocal(jour, heure);

test("récurrences : jour, semaine, jours choisis, tous les N", () => {
  assert.equal(suivante({ u: "j", n: 1 }, "2027-01-13", "2027-01-13"), "2027-01-14");
  assert.equal(suivante({ u: "j", n: 3 }, "2027-01-13", "2027-01-13"), "2027-01-16");
  assert.equal(suivante({ u: "s", n: 1 }, "2027-01-13", "2027-01-13"), "2027-01-20");
  assert.equal(suivante({ u: "s", n: 2 }, "2027-01-13", "2027-01-13"), "2027-01-27");
  assert.equal(suivante({ u: "s", n: 1, js: [1, 4] }, "2027-01-11", "2027-01-11"), "2027-01-14");   // lundi et jeudi : lundi → jeudi
  assert.equal(suivante({ u: "s", n: 1, js: [1, 4] }, "2027-01-14", "2027-01-14"), "2027-01-18");   // jeudi → lundi
  assert.equal(suivante({ u: "s", n: 1, js: [1, 2, 3, 4, 5] }, "2027-01-15", "2027-01-15"), "2027-01-18");   // vendredi → lundi
  assert.equal(suivante({ u: "s", n: 2, js: [1, 4] }, "2027-01-11", "2027-01-11"), "2027-01-14");   // une semaine sur deux : jeudi de la même semaine…
  assert.equal(suivante({ u: "s", n: 2, js: [1, 4] }, "2027-01-14", "2027-01-14"), "2027-01-25");   // …puis le lundi deux semaines après
  assert.equal(suivante({ u: "s", n: 1, js: [7] }, "2027-01-17", "2027-01-17"), "2027-01-24");
});
test("récurrences : fins de mois, 29 février, année", () => {
  let j = "2027-01-31"; const vus = [];
  for (let k = 0; k < 5; k++) { j = suivante({ u: "m", n: 1, jm: 31 }, j, j); vus.push(j); }
  assert.deepEqual(vus, ["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"]);   // « le 31 » ne glisse pas vers le 28
  assert.equal(suivante({ u: "m", n: 1, jm: 31 }, "2028-01-31", "2028-01-31"), "2028-02-29");
  assert.equal(suivante({ u: "m", n: 1, jm: 30 }, "2027-01-30", "2027-01-30"), "2027-02-28"); assert.equal(suivante({ u: "m", n: 1, jm: 30 }, "2027-02-28", "2027-02-28"), "2027-03-30");
  assert.equal(suivante({ u: "m", n: 1 }, "2027-01-15", "2027-01-15"), "2027-02-15");   // sans jour fixé : le jour de la date
  assert.equal(suivante({ u: "m", n: 3, jm: 1 }, "2027-11-01", "2027-11-01"), "2028-02-01");
  assert.equal(suivante({ u: "m", n: 1, jm: 15 }, "2027-12-15", "2027-12-15"), "2028-01-15");
  assert.equal(suivante({ u: "a", n: 1, mo: 2, jm: 29 }, "2028-02-29", "2028-02-29"), "2029-02-28");   // né un 29 février
  assert.equal(suivante({ u: "a", n: 1, mo: 2, jm: 29 }, "2029-02-28", "2029-02-28"), "2030-02-28"); assert.equal(suivante({ u: "a", n: 1, mo: 2, jm: 29 }, "2031-02-28", "2031-02-28"), "2032-02-29");
  assert.equal(suivante({ u: "a", n: 1 }, "2027-03-03", "2027-03-03"), "2028-03-03"); assert.equal(suivante({ u: "a", n: 2, mo: 12, jm: 31 }, "2027-12-31", "2027-12-31"), "2029-12-31");
});
test("récurrences : en retard, en avance, et « à partir du jour où je coche »", () => {
  assert.equal(suivante({ u: "j", n: 1 }, "2027-01-01", "2027-01-13"), "2027-01-14");   // 12 jours de retard : une seule fois, demain
  assert.equal(suivante({ u: "j", n: 3 }, "2027-01-01", "2027-01-13"), "2027-01-16");   // la série 1, 4, 7, 10, 13, 16 est gardée
  assert.equal(suivante({ u: "s", n: 1, js: [1] }, "2027-01-04", "2027-01-13"), "2027-01-18");   // lundi manqué, coché mercredi de la semaine suivante
  assert.equal(suivante({ u: "s", n: 2 }, "2027-01-01", "2027-01-30"), "2027-02-12");   // une semaine sur deux : la parité des semaines est gardée
  assert.equal(suivante({ u: "m", n: 1, jm: 15 }, "2026-10-15", "2027-01-13"), "2027-01-15"); assert.equal(suivante({ u: "m", n: 1, jm: 15 }, "2026-10-15", "2027-01-15"), "2027-02-15");
  assert.equal(suivante({ u: "a", n: 1, mo: 3, jm: 3 }, "2024-03-03", "2027-01-13"), "2027-03-03");
  assert.equal(suivante({ u: "j", n: 1 }, "2027-01-20", "2027-01-13"), "2027-01-21");   // cochée en avance : la fois d'après
  assert.equal(suivante({ u: "s", n: 1, js: [1] }, "2027-01-18", "2027-01-13"), "2027-01-25");
  assert.equal(suivante({ u: "j", n: 3, coche: true }, "2027-01-01", "2027-01-13"), "2027-01-16"); assert.equal(suivante({ u: "s", n: 2, coche: true }, "2027-01-01", "2027-01-13"), "2027-01-27");
  assert.equal(suivante({ u: "m", n: 3, coche: true }, "2027-01-01", "2027-11-30"), "2028-02-29"); assert.equal(suivante({ u: "a", n: 1, coche: true }, "2027-01-01", "2028-02-29"), "2029-02-28");
  assert.equal(premiere({ u: "s", n: 1, js: [1, 4] }, "2027-01-13"), "2027-01-14"); assert.equal(premiere({ u: "s", n: 1, js: [3] }, "2027-01-13"), "2027-01-13"); assert.equal(premiere({ u: "m", n: 1, jm: 5 }, "2027-01-13"), "2027-02-05");
  assert.equal(premiere({ u: "m", n: 1, jm: 31 }, "2027-02-13"), "2027-02-28"); assert.equal(premiere({ u: "a", n: 1, mo: 1, jm: 5 }, "2027-01-13"), "2028-01-05"); assert.equal(premiere({ u: "j", n: 2 }, "2027-01-13"), "2027-01-13");
  assert.equal(regleValide({ u: "x" }), null); assert.deepEqual(regleValide({ u: "s", n: 0, js: [9, 1, 1, "a"], jm: 4, truc: 1 }), { u: "s", n: 1, js: [1] });
});
test("cocher une tâche répétée : elle reste à faire à sa prochaine date, heure gardée, changement d'heure sans effet", () => {
  let x = creer({ jour: "2027-03-26", heure: "08:30", repete: { u: "j", n: 1 } });
  for (const [quand, attendu] of [["2027-03-26", "2027-03-27"], ["2027-03-27", "2027-03-28"], ["2027-03-28", "2027-03-29"], ["2027-03-29", "2027-03-30"]]) {   // le 28 mars 2027, passage à l'heure d'été
    x = geste(x, "t.cocher", le(quand, "09:00")); assert.equal(x.jour, attendu); assert.equal(x.heure, "08:30"); assert.equal(x.etat, "active");
  }
  assert.equal(x.fois, 4);
  let y = creer({ jour: "2027-10-30", heure: "23:30", repete: { u: "j", n: 1 } });   // cochée tard le soir, puis le jour du retour à l'heure d'hiver (31 octobre)
  y = geste(y, "t.cocher", le("2027-10-30", "23:45")); assert.equal(y.jour, "2027-10-31"); y = geste(y, "t.cocher", le("2027-10-31", "02:30")); assert.equal(y.jour, "2027-11-01");
  y = geste(y, "t.cocher", Date.parse("2027-10-31T22:59:59Z")); assert.equal(y.jour, "2027-11-02", "23 h 59 à Paris le 31 : c'est encore le 31, la date prévue était le 1er, la suivante est le 2");
  const z = geste(creer({ repete: { u: "s", n: 1 } }), "t.cocher", le("2027-01-13")); assert.equal(z.jour, "2027-01-20", "répétée sans date : comptée depuis aujourd'hui");
  const simple = geste(creer({ jour: "2027-01-13" }), "t.cocher"); assert.equal(simple.etat, "faite"); assert.equal(simple.faite, T); assert.equal(geste(simple, "t.cocher"), undefined);
  assert.equal(geste(simple, "t.decocher").etat, "active"); assert.equal(geste(simple, "t.decocher").faite, null);
});
test("sous-tâches d'une tâche répétée : remises à faire quand la tâche revient", () => {
  let mere = creer({ titre: "Bilan du mois", jour: "2027-01-31", repete: { u: "m", n: 1, jm: 31 } });
  let a = creer({ titre: "Relevés", parent: mere.id }), b = creer({ titre: "TVA", parent: mere.id });
  a = geste(a, "t.cocher", T, { tour: mere.fois });
  const tout = () => [mere, a, b];
  assert.equal(faite(a, tout()), true); assert.deepEqual(aFaire(tout()).map((x) => x.titre), ["Bilan du mois", "TVA"]);
  mere = geste(mere, "t.cocher", le("2027-01-31")); assert.equal(mere.jour, "2027-02-28"); assert.equal(mere.fois, 1);
  assert.equal(faite(a, tout()), false, "la sous-tâche cochée au tour d'avant est de nouveau à faire"); assert.deepEqual(aFaire(tout()).map((x) => x.titre).sort(), ["Bilan du mois", "Relevés", "TVA"]);
  a = geste(a, "t.cocher", le("2027-02-27"), { tour: mere.fois }); assert.equal(faite(a, tout()), true); assert.equal(a.tour, 1);
  const avant = { ...mere }; mere = geste(mere, "t.cocher", le("2027-02-28")); assert.equal(faite(a, tout()), false);
  mere = geste(mere, "t.annuler", le("2027-02-28"), {}, avant); assert.equal(mere.fois, 1); assert.equal(mere.jour, "2027-02-28"); assert.equal(faite(a, tout()), true, "annuler le retour de la mère rend sa coche à la sous-tâche");
  // Tâche simple : cochée, ses sous-tâches ne sont plus à faire ; supprimée aussi.
  let m2 = creer({ titre: "Mère" }); const s2 = creer({ titre: "Fille", parent: m2.id });
  assert.equal(aFaire([m2, s2]).length, 2); m2 = geste(m2, "t.cocher"); assert.equal(aFaire([m2, s2]).length, 0); m2 = geste(m2, "t.decocher"); assert.equal(aFaire([m2, s2]).length, 2);
  m2 = geste(m2, "t.supprimer"); assert.equal(aFaire([m2, s2]).length, 0); m2 = geste(m2, "t.remettre"); assert.equal(m2.etat, "active"); assert.equal(enfants([m2, s2], m2.id).length, 1);
});
test("créer et modifier : valeurs permises seulement", () => {
  const x = creer({ titre: "  Appeler   Paul ", note: "a\r\n\r\n\r\n\r\nb  ", projet: "papioca", jour: "2027-02-30", heure: "25:00", priorite: 7, etiquettes: ["@Tel", "tel", " à faire ", "x".repeat(50), 3], repete: { u: "s", js: [1] }, ordre: 5, parent: "nimporte", idee: "nimporte" });
  assert.equal(x.titre, "Appeler Paul"); assert.equal(x.note, "a\n\nb"); assert.equal(x.projet, "papioca"); assert.equal(x.jour, null); assert.equal(x.heure, null); assert.equal(x.priorite, 4);
  assert.deepEqual(x.etiquettes, ["tel", "à-faire", "x".repeat(30), "3"]); assert.deepEqual(x.repete, { u: "s", n: 1, js: [1] }); assert.equal(x.parent, null); assert.equal(x.idee, null); assert.equal(x.ordre, 5);
  assert.equal(creer({ titre: "   " }), undefined); assert.equal(creer({ projet: "inconnu" }).projet, null); assert.equal(creer({ heure: "09:00" }).heure, null, "pas d'heure sans jour");
  const y = geste(x, "t.modifier", T, { champs: { jour: "2027-01-20", heure: "9:00", titre: "", priorite: 1, truc: 1, etat: "faite", fois: 9 } });
  assert.equal(y.jour, "2027-01-20"); assert.equal(y.heure, null); assert.equal(y.titre, "Appeler Paul"); assert.equal(y.priorite, 1); assert.equal(y.etat, "active"); assert.equal(y.fois, 0); assert.equal(y.truc, undefined);
  assert.equal(geste(x, "t.modifier", T, { champs: {} }), undefined); assert.equal(geste(geste(y, "t.modifier", T, { champs: { heure: "09:00" } }), "t.modifier", T, { champs: { jour: null } }).heure, null);
  assert.equal(geste(x, "t.modifier", T, { champs: { parent: x.id } }).parent, null, "jamais sa propre mère");
  assert.ok(valide({ op: id(), sur: id(), type: "t.creer", t: 1 })); assert.ok(!valide({ op: id(), idee: id(), type: "t.creer", t: 1 })); assert.ok(!valide({ op: id(), sur: id(), type: "t.annuler", t: 1 })); assert.ok(!valide({ op: id(), sur: id(), type: "t.exploser", t: 1 }));
  assert.ok(valide({ op: id(), idee: id(), type: "tache", tache: id(), t: 1 })); assert.ok(!valide({ op: id(), idee: id(), type: "tache", t: 1 }));
});
test("lecture du français : dates, heures, priorité, projet, étiquettes", () => {
  const l = (texte, t = T, sauf) => { const r = lire(texte, { projets: PROJETS, t, sauf }); return [r.titre, r.jour, r.heure, r.repete && libelleRepete(r.repete), r.priorite, r.projet, r.etiquettes.join(" ")].map((v) => v ?? "").join(" | "); };
  for (const [texte, attendu] of [
    ["Appeler Paul demain à 9h p1 #papioca @tel", "Appeler Paul | 2027-01-14 | 09:00 |  | 1 | papioca | tel"],
    ["Appeler Paul demain 9h", "Appeler Paul | 2027-01-14 | 09:00 |  | 4 |  | "],
    ["Payer l'URSSAF le 15", "Payer l'URSSAF | 2027-01-15 |  |  | 4 |  | "],
    ["Payer l'URSSAF le 5", "Payer l'URSSAF | 2027-02-05 |  |  | 4 |  | "],
    ["Rendez-vous le 31", "Rendez-vous | 2027-01-31 |  |  | 4 |  | "],
    ["Réunion 15/01 14:30 #la fougère", "Réunion | 2027-01-15 | 14:30 |  | 4 | la-fougere | "],
    ["Réunion le 3/2 à 14h", "Réunion | 2027-02-03 | 14:00 |  | 4 |  | "],
    ["Déclaration 12/01", "Déclaration | 2028-01-12 |  |  | 4 |  | "],
    ["Voyage 1er mars 2028", "Voyage | 2028-03-01 |  |  | 4 |  | "],
    ["Voyage le 3 janvier", "Voyage | 2028-01-03 |  |  | 4 |  | "],
    ["Relancer JonDo lundi", "Relancer JonDo | 2027-01-18 |  |  | 4 |  | "],
    ["Relancer JonDo mercredi", "Relancer JonDo | 2027-01-20 |  |  | 4 |  | "],
    ["Rdv dentiste lundi en huit à 14h", "Rdv dentiste | 2027-01-25 | 14:00 |  | 4 |  | "],
    ["dans 2 semaines relancer JonDo", "Relancer JonDo | 2027-01-27 |  |  | 4 |  | "],
    ["Bilan dans un mois", "Bilan | 2027-02-13 |  |  | 4 |  | "],
    ["ce soir sortir les poubelles", "Sortir les poubelles | 2027-01-13 | 19:00 |  | 4 |  | "],
    ["Courses demain soir à 20h30", "Courses | 2027-01-14 | 20:30 |  | 4 |  | "],
    ["Courses après-demain", "Courses | 2027-01-15 |  |  | 4 |  | "],
    ["#beaujardin article arrosoir vendredi matin", "Article arrosoir | 2027-01-15 | 09:00 |  | 4 | beau-jardin | "],
    ["Factures fin de mois", "Factures | 2027-01-31 |  |  | 4 |  | "],
    ["Ranger l'étagère ce week-end", "Ranger l'étagère | 2027-01-16 |  |  | 4 | coin-lecture | "],
    ["Préparer la semaine prochaine", "Préparer | 2027-01-18 |  |  | 4 |  | "],
    ["Poster le reel à midi", "Poster le reel | 2027-01-13 | 12:00 |  | 4 |  | "],
    ["Poster le reel 9h", "Poster le reel | 2027-01-14 | 09:00 |  | 4 |  | "],
    ["Appel 8h du soir", "Appel | 2027-01-13 | 20:00 |  | 4 |  | "],
    ["Appeler Paul demain à 9 heures 30 priorité 2", "Appeler Paul | 2027-01-14 | 09:30 |  | 2 |  | "],
    ["Appeler le comptable demain à neuf heures", "Appeler le comptable | 2027-01-14 | 09:00 |  | 4 |  | "],   // dit à la voix
    ["Rendez-vous lundi à dix-sept heures trente", "Rendez-vous | 2027-01-18 | 17:30 |  | 4 |  | "],
    ["Train vendredi huit heures moins le quart", "Train | 2027-01-15 | 07:45 |  | 4 |  | "],
    ["Dîner samedi à huit heures du soir", "Dîner | 2027-01-16 | 20:00 |  | 4 |  | "],
    ["Fermer à vingt et une heures", "Fermer | 2027-01-13 | 21:00 |  | 4 |  | "],
    ["Relire deux heures le contrat", "Relire deux heures le contrat |  |  |  | 4 |  | "],   // une durée, pas une heure
    ["Messe de minuit", "Messe de minuit |  |  |  | 4 |  | "],
    ["Coffret : commander un exemplaire demain 9h", "Coffret : commander un exemplaire | 2027-01-14 | 09:00 |  | 4 |  | "],   // en français, l'espace avant « : » reste
    ["Rappeler Paul demain ?", "Rappeler Paul ? | 2027-01-14 |  |  | 4 |  | "],
    ["Acheter du pain demain, puis du lait", "Acheter du pain, puis du lait | 2027-01-14 |  |  | 4 |  | "],
    ["Nouvelle affiche pour le client", "Nouvelle affiche pour le client |  |  |  | 4 | papioca | "],
    ["Écrire à Léa @Mail @à_faire p3", "Écrire à Léa |  |  |  | 3 |  | mail à_faire"],
    ["Photos #papi", "Photos |  |  |  | 4 | papioca | "],
    ["Appeler", "Appeler |  |  |  | 4 |  | "],
  ]) assert.equal(l(texte), attendu, texte);
  assert.equal(l("Sport tous les lundis et jeudis 18h30"), "Sport | 2027-01-14 | 18:30 | Chaque lundi et jeudi | 4 |  | ");
  assert.equal(l("Vérifier pubs tous les jours ouvrés à 9 heures"), "Vérifier pubs | 2027-01-14 | 09:00 | Chaque jour ouvré | 4 |  | ".replace("2027-01-14", "2027-01-13"));
  assert.equal(l("Loyer tous les 5"), "Loyer | 2027-02-05 |  | Le 5 de chaque mois | 4 |  | "); assert.equal(l("Loyer le 1er de chaque mois"), "Loyer | 2027-02-01 |  | Le premier jour de chaque mois | 4 |  | ");
  assert.equal(l("Bilan chaque fin de mois"), "Bilan | 2027-01-31 |  | Le dernier jour de chaque mois | 4 |  | "); assert.equal(l("Anniversaire maman chaque 3 mars"), "Anniversaire maman | 2027-03-03 |  | Chaque année, le 3 mars | 4 |  | ");
  assert.equal(l("Arroser tous les 3 jours !"), "Arroser | 2027-01-13 |  | Revient 3 jours après l’avoir faite | 4 |  | "); assert.equal(l("Coiffeur toutes les 6 semaines après coche"), "Coiffeur | 2027-01-13 |  | Revient 6 semaines après l’avoir faite | 4 |  | ");
  assert.equal(l("un lundi sur deux réunion"), "Réunion | 2027-01-18 |  | Un lundi sur deux | 4 |  | "); assert.equal(l("Impôts tous les ans le 15 mai"), "Impôts | 2027-05-15 |  | Chaque année, le 15 mai | 4 |  | ");
  assert.equal(l("Sauvegarde chaque semaine"), "Sauvegarde | 2027-01-13 |  | Chaque semaine | 4 |  | "); assert.equal(l("Marché tous les samedis à 10h"), "Marché | 2027-01-16 | 10:00 | Chaque samedi | 4 |  | ");
  // Refuser une lecture : le texte reste dans le titre
  const r = lire("Appeler le 15", { projets: PROJETS, t: T }); assert.deepEqual(r.compris.map((c) => [c.cle, c.texte]), [["jour:le 15", "le 15"]]); assert.equal(r.titre, "Appeler");
  assert.equal(l("Appeler le 15", T, new Set(["jour:le 15"])), "Appeler le 15 |  |  |  | 4 |  | "); assert.equal(l("Appeler le 15 demain"), "Appeler le 15 | 2027-01-14 |  |  | 4 |  | ", "une seule date : la première comprise, le reste reste dans le titre");
  assert.equal(l("Appeler Paul demain 9h p1", T, new Set(["heure:9h", "priorite:p1"])), "Appeler Paul 9h p1 | 2027-01-14 |  |  | 4 |  | ");
  assert.equal(l("Nouvelle affiche", T, new Set(["projet:mot"])), "Nouvelle affiche |  |  |  | 4 |  | ");
});
test("lecture du français : les pièges", () => {
  const l = (texte, t = T) => { const r = lire(texte, { projets: PROJETS, t }); return [r.titre, r.jour, r.heure, r.repete && libelleRepete(r.repete)].map((v) => v ?? "").join(" | "); };
  assert.equal(l("Bilan tous les 15 jours"), "Bilan | 2027-01-13 |  | Toutes les 2 semaines", "« tous les 15 jours » : une semaine sur deux");
  assert.equal(l("Loyer tous les 15"), "Loyer | 2027-01-15 |  | Le 15 de chaque mois", "« tous les 15 » : le 15 du mois");
  for (const texte of ["Courir 2h", "10h de route à prévoir", "Barre Mars à acheter", "24/7 support", "Mardi gras déguisement", "Partager 1/2 pizza", "Acheter 15 mètres de câble", "Répondre au mail de p12", "Le 3e étage", "Le 15e anniversaire", "Envoyer à paul@exemple.fr", "Lire le #1 des ventes", "Payer le 40", "Jeu de la mer", "Tous ensemble", "Sam vient dîner", "Prendre le 3 pièces", "Changer 3 ampoules", "Regarder 20h30 de vidéos"])
    assert.equal(l(texte), `${texte} |  |  | `, texte);
  assert.equal(l("Après-midi piscine"), "Après-midi piscine |  |  | ");   // pas « midi »
  assert.equal(l("Appeler à 2h"), "Appeler | 2027-01-14 | 02:00 | ");   // « à » : une heure, déjà passée aujourd'hui
  assert.equal(l("Rappeler le 31", paris("2027-02-10T10:00:00+01:00")), "Rappeler | 2027-03-31 |  | ", "pas de 31 en février : le prochain mois qui en a un");
  assert.equal(l("Rappeler le 29/02", paris("2027-01-10T10:00:00+01:00")), "Rappeler | 2027-02-28 |  | ");
  assert.equal(l("Appeler demain", Date.parse("2027-03-27T23:30:00Z")), "Appeler | 2027-03-29 |  | ", "à 0 h 30 à Paris le 28 mars, demain est le 29");
  assert.equal(l("Appeler aujourd'hui", Date.parse("2027-10-30T22:30:00Z")), "Appeler | 2027-10-31 |  | ");
  assert.equal(l("Sport lundi", paris("2027-01-18T08:00:00+01:00")), "Sport | 2027-01-25 |  | ", "« lundi », dit un lundi : lundi prochain");
  assert.equal(l("Rendre le dossier 23:59"), "Rendre le dossier | 2027-01-13 | 23:59 | "); assert.equal(l("Appeler 25h"), "Appeler 25h |  |  | "); assert.equal(l("Réunion 14:75"), "Réunion 14:75 |  |  | ");
  assert.equal(l("demain"), " | 2027-01-14 |  | ");
  assert.equal(lire("x".repeat(900), { projets: PROJETS, t: T }).titre.length, 500);
});
test("vues : aujourd'hui (retards en tête), à venir, boîte, projet, terminées, recherche, étiquettes, filtres", () => {
  const a = creer({ titre: "En retard p1", jour: "2027-01-10", priorite: 1 }), b = creer({ titre: "Très en retard", jour: "2027-01-02" }), c = creer({ titre: "Auj 14h", jour: "2027-01-13", heure: "14:00" }), d = creer({ titre: "Auj 9h", jour: "2027-01-13", heure: "09:00" });
  const e = creer({ titre: "Auj p2", jour: "2027-01-13", priorite: 2, etiquettes: ["tel"] }), f = creer({ titre: "Auj", jour: "2027-01-13", projet: "papioca" }), g = creer({ titre: "Demain", jour: "2027-01-14", projet: "papioca", etiquettes: ["tel", "mail"] });
  const h = creer({ titre: "Plus tard", jour: "2027-02-01" }), i = creer({ titre: "Sans date", note: "relancer le fournisseur" }), j = geste(creer({ titre: "Faite", jour: "2027-01-13" }), "t.cocher"), k = geste(creer({ titre: "Supprimée", jour: "2027-01-13" }), "t.supprimer");
  const sub = creer({ titre: "Sous-tâche datée", parent: i.id, jour: "2027-01-13", priorite: 3 }), tout = [a, b, c, d, e, f, g, h, i, j, k, sub];
  const v = vueAujourdhui(tout, T); assert.deepEqual(v.retard.map((x) => x.titre), ["Très en retard", "En retard p1"]); assert.deepEqual(v.jour.map((x) => x.titre), ["Auj 9h", "Auj 14h", "Auj p2", "Sous-tâche datée", "Auj"]);
  assert.deepEqual(vueAVenir(tout, T).map((x) => [x.jour, x.liste.length]), [["2027-01-14", 1], ["2027-02-01", 1]]);
  assert.deepEqual(vueAujourdhui(tout, Date.parse("2027-01-13T22:59:59Z")).retard.length, 2); assert.equal(vueAujourdhui(tout, Date.parse("2027-01-13T23:00:00Z")).retard.length, 7, "à minuit, heure de Paris, les tâches du jour passent en retard");
  assert.deepEqual(vueBoite(tout).map((x) => x.titre), ["En retard p1", "Très en retard", "Auj 14h", "Auj 9h", "Auj p2", "Plus tard", "Sans date", "Sous-tâche datée"]);
  assert.deepEqual(vueProjet(tout, "papioca").map((x) => x.titre), ["Auj", "Demain"]); assert.deepEqual(vueTerminees(tout).map((x) => x.titre), ["Faite"]);
  assert.deepEqual(chercher(tout, "FOURNISSEUR", PROJETS).map((x) => x.titre), ["Sans date"]); assert.deepEqual(chercher(tout, "papioca", PROJETS).length, 2); assert.deepEqual(chercher(tout, "tel", PROJETS).length, 2); assert.equal(chercher(tout, "supprimee", PROJETS).length, 0); assert.equal(chercher(tout, "faite", PROJETS)[0].titre, "Faite");
  assert.deepEqual(etiquettes(tout), [{ nom: "mail", compte: 1 }, { nom: "tel", compte: 2 }]);
  assert.deepEqual(vueFiltre(tout, { p: [1, 2] }, T).map((x) => x.titre), ["En retard p1", "Auj p2"]); assert.deepEqual(vueFiltre(tout, { e: ["tel"], pr: ["papioca"] }, T).map((x) => x.titre), ["Demain"]);
  assert.deepEqual(vueFiltre(tout, { q: "retard" }, T).length, 2); assert.equal(vueFiltre(tout, { q: "sans" }, T).length, 1); assert.equal(vueFiltre(tout, { q: "7j" }, T).length, 8); assert.equal(vueFiltre(tout, { pr: [""] }, T).length, 8); assert.equal(vueFiltre(tout, {}, T).length, 10);
  // Ranger à la main : une place entre deux voisines
  const haut = geste(i, "t.modifier", T, { champs: { ordre: entre(null, a.ordre) } }); assert.equal(vueBoite([haut, ...tout.filter((x) => x !== i)])[0].titre, "Sans date"); assert.ok(entre(1, 2) > 1 && entre(1, 2) < 2); assert.ok(entre(5, null) > 5);
  assert.equal(libelleJour("2027-01-13", "2027-01-13"), "Aujourd’hui"); assert.equal(libelleJour("2027-01-14", "2027-01-13"), "Demain"); assert.equal(libelleJour("2027-01-12", "2027-01-13"), "Hier"); assert.equal(libelleJour("2027-01-18", "2027-01-13"), "Lundi");
  assert.equal(libelleJour("2027-02-01", "2027-01-13"), "1er févr."); assert.equal(libelleJour("2028-01-05", "2027-01-13"), "5 janv. 2028"); assert.equal(libelleJour("2027-01-02", "2027-01-13"), "2 janv.");
  assert.equal(libelleJour("2027-01-11", "2026-12-30"), "11 janv."); assert.equal(libelleJour("2026-12-28", "2027-01-03"), "28 déc."); assert.equal(libelleJour("2027-11-02", "2026-12-30"), "2 nov. 2027");   // l'année ne s'écrit que loin
  assert.deepEqual(appliquerFiltre(null, { sur: "x", type: "f.poser", nom: "  Urgent ", regle: { p: [1, 9], q: "zz", e: ["@Tel"] }, t: 5 }), { id: "x", nom: "Urgent", regle: { p: [1], e: ["tel"], pr: [], q: "" }, ordre: 5 });
  assert.equal(appliquerFiltre(null, { sur: "x", type: "f.poser", nom: " ", t: 5 }), undefined); assert.equal(appliquerFiltre({ id: "x" }, { type: "f.oter" }), null); assert.equal(appliquerFiltre(null, { type: "f.oter" }), undefined);
});
test("une idée devient une tâche, et en revient", () => {
  const idee = appliquer(null, { op: id(), idee: id(), type: "creer", texte: "Coffret domino", t: T }, PROJETS), tache = id();
  const liee = appliquer(idee, { op: id(), idee: idee.id, type: "tache", tache, t: T }, PROJETS); assert.equal(liee.etat, "tache"); assert.equal(liee.tache, tache);
  assert.equal(appliquer(liee, { op: id(), idee: idee.id, type: "tache", tache: id(), t: T }, PROJETS), undefined); assert.equal(appliquer(liee, { op: id(), idee: idee.id, type: "passer", t: T }, PROJETS), undefined);
  const revenue = appliquer(liee, { op: id(), idee: idee.id, type: "restaurer", t: T }, PROJETS); assert.equal(revenue.etat, "active"); assert.equal(revenue.tache, null);
  const annulee = appliquer(liee, { op: id(), idee: idee.id, type: "annuler", cible: id(), t: T }, PROJETS, { texte: idee.texte, projet: idee.projet, par: idee.par, attend: idee.attend, passages: 0, etat: "active" });   // un « avant » de l'ancienne version, sans le champ tache
  assert.equal(annulee.etat, "active"); assert.equal(annulee.tache, null);
});

// --- Le serveur ---
const envoyer = async (env, c, gestes) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } }); return [r.status, await r.json()]; };
const etat = async (env, c) => (await (await appel(worker, env, "/api/etat", { cookie: c })).json());
test("serveur : tâches créées, modifiées, cochées ; un envoi répété ne compte qu'une fois", async () => {
  const env = monde(), c = await entrer(worker, env), a = id(), t = Date.now(), auj = jourLocal(t);
  const creerOp = { op: id(), sur: a, type: "t.creer", titre: "Arroser", jour: auj, heure: "08:00", repete: { u: "j", n: 2 }, priorite: 2, etiquettes: ["maison"], projet: "perso", t };
  const cocher = { op: id(), sur: a, type: "t.cocher", t: t + 1000 };
  let [s, d] = await envoyer(env, c, [creerOp, cocher]); assert.equal(s, 200); assert.equal(d.taches.length, 1); assert.equal(d.taches[0].jour, plus(auj, 2)); assert.equal(d.taches[0].fois, 1); assert.deepEqual(d.taches[0].repete, { u: "j", n: 2 }); assert.deepEqual(d.idees, []); assert.deepEqual(d.effacees, []);
  const photo = env.BASE.photo();
  for (let k = 0; k < 3; k++) { [s, d] = await envoyer(env, c, [creerOp, cocher]); assert.equal(s, 200); assert.equal(d.taches[0].fois, 1); assert.deepEqual(d.fait, [creerOp.op, cocher.op]); }
  assert.equal(env.BASE.photo(), photo, "trois envois de plus : rien n'a bougé dans la base"); assert.equal(env.BASE.lignes("taches").length, 1);
  [s, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.modifier", champs: { titre: "Arroser les plantes", jour: plus(auj, 5), etiquettes: [] }, t: t + 2000 }]);
  assert.equal(d.taches[0].titre, "Arroser les plantes"); assert.equal(d.taches[0].heure, "08:00"); assert.deepEqual(d.taches[0].etiquettes, []);
  const e = await etat(env, c); assert.equal(e.taches.length, 1); assert.equal(e.taches[0].priorite, 2); assert.deepEqual(e.filtres, []); assert.equal(e.idees.length, 0);
  // refusés : mal formés ; sans effet : tâche inconnue
  [s, d] = await envoyer(env, c, [{ op: id(), sur: "pas-un-numero", type: "t.creer", titre: "x", t }, { op: id(), sur: id(), type: "t.inconnu", t }, { op: id(), sur: id(), type: "t.cocher", t }, { op: id(), sur: id(), type: "t.creer", titre: "  ", t }]);
  assert.equal(d.refus.length, 2); assert.equal(d.fait.length, 2); assert.equal(env.BASE.lignes("taches").length, 1);
});
test("serveur : annuler une coche, supprimer et remettre, sous-tâches, filtres", async () => {
  const env = monde(), c = await entrer(worker, env), a = id(), b = id(), f = id(), t = Date.now(), auj = jourLocal(t), cocher = id(), suppr = id();
  let [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.creer", titre: "Mère", jour: plus(auj, -3), repete: { u: "s", n: 1 }, t }, { op: id(), sur: b, type: "t.creer", titre: "Fille", parent: a, t }, { op: id(), sur: b, type: "t.cocher", tour: 0, t }, { op: cocher, sur: a, type: "t.cocher", t }]);
  const mere = d.taches.find((x) => x.id === a), fille = d.taches.find((x) => x.id === b); assert.equal(mere.jour, plus(auj, 4)); assert.equal(mere.fois, 1); assert.equal(fille.etat, "faite"); assert.equal(faite(fille, d.taches), false);
  [, d] = await envoyer(env, c, [{ op: id(), sur: b, type: "t.cocher", tour: 1, t }]); assert.equal(faite(d.taches[0], [d.taches[0], mere]), true);
  [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.annuler", cible: cocher, t }]); assert.equal(d.taches[0].jour, plus(auj, -3)); assert.equal(d.taches[0].fois, 0);
  [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.annuler", cible: cocher, t }]); assert.equal(d.taches[0].fois, 0, "annuler deux fois le même geste : sans effet");
  [, d] = await envoyer(env, c, [{ op: id(), sur: b, type: "t.annuler", cible: cocher, t }]); assert.equal(d.taches[0].titre, "Fille", "le geste d'une autre tâche ne s'annule pas ici");
  [, d] = await envoyer(env, c, [{ op: suppr, sur: a, type: "t.supprimer", t }]); assert.equal(d.taches[0].etat, "supprimee"); assert.equal(aFaire((await etat(env, c)).taches).length, 0);
  [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.annuler", cible: suppr, t }]); assert.equal(d.taches[0].etat, "active");
  [, d] = await envoyer(env, c, [{ op: id(), sur: f, type: "f.poser", nom: "Urgent", regle: { p: [1], e: ["tel"] }, t }]); assert.deepEqual(d.filtres, [{ id: f, nom: "Urgent", regle: { p: [1], e: ["tel"], pr: [], q: "" }, ordre: d.filtres[0].ordre }]);
  [, d] = await envoyer(env, c, [{ op: id(), sur: f, type: "f.poser", nom: "Très urgent", regle: { p: [1] }, t: t + 5 }]); assert.equal((await etat(env, c)).filtres[0].nom, "Très urgent"); assert.equal((await etat(env, c)).filtres.length, 1);
  [, d] = await envoyer(env, c, [{ op: id(), sur: f, type: "f.oter", t }]); assert.deepEqual(d.filtresOtes, [f]); assert.equal((await etat(env, c)).filtres.length, 0);
  assert.ok(!/urgent/i.test(env.BASE.photo()), "le nom du filtre retiré a quitté la base, journal compris");
  // Effacer pour de bon : seulement une tâche déjà supprimée ; elle sort de la base, et son état d'avant sort du journal.
  [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.effacer", t }]); assert.deepEqual(d.tachesEffacees, [], "une tâche encore là ne s'efface pas"); assert.equal(env.BASE.lignes("taches").some((x) => x.id === a), true);
  [, d] = await envoyer(env, c, [{ op: id(), sur: a, type: "t.supprimer", t }, { op: id(), sur: a, type: "t.effacer", t }]); assert.deepEqual(d.tachesEffacees, [a]); assert.equal(d.taches.some((x) => x.id === a), false);
  assert.equal(env.BASE.lignes("taches").some((x) => x.id === a), false); assert.equal(env.BASE.lignes("journal").some((l) => l.idee === a && l.avant), false); assert.equal((await etat(env, c)).taches.some((x) => x.id === a), false);
  assert.equal(appliquerTache({ id: a, etat: "active" }, { type: "t.effacer", t }), undefined); assert.equal(appliquerTache({ id: a, etat: "supprimee" }, { type: "t.effacer", t }), null);
});
test("serveur : une idée devient une tâche avec son lien, et le téléphone resté sur l'ancienne version marche toujours", async () => {
  const env = monde(), c = await entrer(worker, env), idee = id(), tache = id(), t = Date.now(), lier = id();
  let [s, d] = await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "Coffret cadeau domino", t }, { op: id(), sur: tache, type: "t.creer", titre: "Coffret cadeau domino", projet: "domino-club", idee, t }, { op: lier, idee, type: "tache", tache, t }]);
  assert.equal(s, 200); assert.equal(d.idees[0].etat, "tache"); assert.equal(d.idees[0].tache, tache); assert.equal(d.taches[0].idee, idee); assert.equal(d.taches[0].projet, "domino-club");
  [s, d] = await envoyer(env, c, [{ op: id(), idee, type: "annuler", cible: lier, t }]); assert.equal(d.idees[0].etat, "active"); assert.equal(d.idees[0].tache, null);
  // Les gestes de la première version, tels que son téléphone les envoie : mêmes réponses qu'avant, plus des champs en plus.
  const vieux = id(); [s, d] = await envoyer(env, c, [{ op: id(), idee: vieux, type: "creer", texte: "Idée de l'ancienne version", source: "clavier", delai: 7, t }, { op: id(), idee: vieux, type: "passer", t: t + 1 }]);
  assert.equal(s, 200); for (const k of ["t", "fait", "refus", "idees", "effacees"]) assert.ok(k in d, k); assert.equal(d.idees[0].texte, "Idée de l'ancienne version"); assert.equal(d.fait.length, 2);
  const e = await etat(env, c); for (const k of ["t", "projets", "idees"]) assert.ok(k in e, k); assert.equal(e.idees.length, 2); assert.ok(e.idees.every((i) => "attend" in i && "passages" in i && "etat" in i));
  const x = await (await appel(worker, env, "/api/export", { cookie: c })).text(); assert.match(x, /# Tâches/); assert.match(x, /- \[ \] Coffret cadeau domino/); assert.match(x, /Idée de l'ancienne version/);
  const j = JSON.parse(await (await appel(worker, env, "/api/export?format=json", { cookie: c })).text()); assert.equal(j.version, 5); assert.deepEqual(j.sections, []); assert.equal(j.taches.length, 1); assert.equal(j.idees.length, 2); assert.ok(j.journal.length >= 6);
});

// --- Version 3 : sections, ordre du jour, agenda, historique, filtres écrits, sous-projets ---
test("sections : créer, renommer, replier, retirer ; une tâche y entre, en sort en changeant de projet", () => {
  const s1 = id(), poser = (x, plusOp = {}, sur = s1) => appliquerSection(x, { op: id(), sur, type: "s.poser", t: T, ...plusOp }, PROJETS);
  assert.equal(poser(null, { nom: "Santé", projet: "inconnu" }), undefined, "projet inconnu"); assert.equal(poser(null, { nom: "  ", projet: "perso" }), undefined, "sans nom");
  const s = poser(null, { nom: "  Santé  ", projet: "perso" }); assert.deepEqual(s, { id: s1, projet: "perso", nom: "Santé", ordre: T, replie: false });
  assert.equal(poser(s, { nom: "Santé" }), undefined, "rien ne change : pas de geste"); assert.equal(poser(s, { nom: "Maison", projet: "papioca" }).projet, "perso", "une section ne change pas de projet");
  assert.equal(poser(s, { replie: true }).replie, true); assert.equal(poser(s, { ordre: 5 }).ordre, 5); assert.equal(poser(s, { nom: "x".repeat(90) }).nom.length, 60);
  assert.equal(appliquerSection(s, { type: "s.oter", sur: s1, t: T }), null); assert.equal(appliquerSection(null, { type: "s.oter", sur: s1, t: T }), undefined);
  const autre = { id: id(), projet: "perso", nom: "Maison", ordre: 3, replie: false }; assert.deepEqual(sectionsDe([s, autre, { ...s, id: id(), projet: "papioca" }], "perso").map((x) => x.nom), ["Maison", "Santé"]);
  // la tâche
  const a = creer({ projet: "perso", section: s1 }); assert.equal(a.section, s1); assert.equal(creer({ section: s1 }).section, null, "pas de section sans projet"); assert.equal(creer({ projet: "perso", section: "pas-un-numero" }).section, null);
  assert.equal(geste(a, "t.modifier", T, { champs: { projet: "papioca" } }).section, null, "changer de projet fait quitter la section");
  assert.equal(geste(a, "t.modifier", T, { champs: { projet: "papioca", section: autre.id } }).section, autre.id); assert.equal(geste(a, "t.modifier", T, { champs: { section: null } }).section, null);
  const l = [a, creer({ projet: "perso", ordre: 1 }), creer({ projet: "perso", section: autre.id, ordre: 2 }), { ...creer({ ordre: 9 }), parent: a.id, projet: "perso" }, creer({ projet: "perso", section: id(), titre: "Orpheline" })];
  const v = vueSections(l, "perso", [s, autre]); assert.deepEqual(v.map((g) => g.section?.nom ?? null), [null, "Maison", "Santé"]);
  assert.deepEqual(v.map((g) => g.liste.length), [2, 1, 2], "hors section (dont celle dont la section n'existe plus), Maison, Santé avec la sous-tâche");
  assert.equal(v[2].liste[1].parent, a.id, "une sous-tâche suit sa mère dans sa section"); assert.equal(v[0].liste.some((t) => t.titre === "Orpheline"), true);
});
test("ordre du jour à la main, agenda d'À venir, historique des tâches faites", () => {
  const auj = jourLocal(T), a = creer({ titre: "A", jour: auj, heure: "09:00" }), b = creer({ titre: "B", jour: auj, priorite: 1 }), c = creer({ titre: "C", jour: auj });
  assert.deepEqual(vueAujourdhui([c, b, a], T).jour.map((x) => x.titre), ["A", "B", "C"], "sans rangement : l'heure, puis la priorité");
  const c2 = geste(c, "t.modifier", T, { champs: { rj: 1 } }), a2 = geste(a, "t.modifier", T, { champs: { rj: 2 } }), b2 = geste(b, "t.modifier", T, { champs: { rj: 3 } });
  assert.deepEqual(vueAujourdhui([a2, b2, c2], T).jour.map((x) => x.titre), ["C", "A", "B"], "rangé à la main");
  assert.equal(geste(c2, "t.modifier", T, { champs: { jour: plus(auj, 1) } }).rj, null, "changer de jour fait quitter la place choisie"); assert.equal(geste(c2, "t.modifier", T, { champs: { rj: "x" } }).rj, null);
  assert.equal(geste({ ...c2, repete: { u: "j", n: 1 } }, "t.cocher").rj, null, "une tâche répétée cochée repart sans place choisie");
  const retard = creer({ titre: "R", jour: plus(auj, -2) }), loin = creer({ titre: "L", jour: plus(auj, 20) }), demain = creer({ titre: "D", jour: plus(auj, 1) }), sans = creer({ titre: "S" });
  let v = vueAgenda([a, retard, loin, demain, sans], T); assert.deepEqual(v.retard.map((x) => x.titre), ["R"]); assert.equal(v.jours.length, 8, "sept jours même vides, puis les jours qui ont une tâche");
  assert.deepEqual(v.jours.map((j) => j.liste.length), [1, 1, 0, 0, 0, 0, 0, 1]); assert.equal(v.jours[0].jour, auj); assert.equal(v.jours[7].jour, plus(auj, 20));
  v = vueAgenda([a, retard, loin, demain], T, 7, plus(auj, 14)); assert.deepEqual(v.retard, [], "à partir d'un autre jour : pas de retards"); assert.equal(v.jours[0].jour, plus(auj, 14)); assert.equal(v.jours[6].liste[0].titre, "L");
  assert.equal(vueAgenda([a], T, 7, plus(auj, -5)).debut, auj, "pas avant aujourd'hui");
  const hier = T - 86400000, f1 = geste(creer({ titre: "F1" }), "t.cocher", hier), f2 = geste(creer({ titre: "F2" }), "t.cocher", T), rep = geste(creer({ titre: "Rep", jour: auj, repete: { u: "j", n: 1 } }), "t.cocher", T + 5), suppr = geste(geste(creer({ titre: "X" }), "t.cocher", T), "t.supprimer", T);
  const h = vueHistorique([f1, f2, rep, suppr, a]); assert.deepEqual(h.map((j) => [j.jour, j.liste.map((x) => x.titre)]), [[auj, ["Rep", "F2"]], [plus(auj, -1), ["F1"]]]);
});
test("filtres écrits : et, ou, sauf, parenthèses, listes ; les erreurs sont dites", () => {
  const auj = jourLocal(T), sec = { id: id(), projet: "perso", nom: "Santé", ordre: 1, replie: false }, projets = [...PROJETS, { id: "podcast", nom: "Podcast", mots: [], ordre: 99, actif: true, parent: "jazzduo" }], c = { projets, sections: [sec], t: T };
  const l = [creer({ titre: "a", priorite: 1, jour: auj, projet: "perso", etiquettes: ["tel"] }), creer({ titre: "b", priorite: 2, jour: plus(auj, 3), projet: "papioca" }), creer({ titre: "c", priorite: 4, jour: plus(auj, -1), etiquettes: ["urgent-client"] }),
    creer({ titre: "d", projet: "perso", section: sec.id }), { ...creer({ titre: "e facture", jour: plus(auj, 7), repete: { u: "s", n: 1 }, heure: "09:00" }), projet: "podcast" }, creer({ titre: "f", jour: plus(auj, 6), projet: "jazzduo", note: "avec la facture" })];
  const vus = (texte) => { const v = vueRequete(l, { t: texte }, c); assert.equal(v.erreur, undefined, texte + " : " + v.erreur); return v.listes.map((x) => x.liste.map((t) => t.titre[0]).sort().join("")).join(" / "); };
  for (const [texte, attendu] of [["p1", "a"], ["p1 | p2", "ab"], ["!p4", "ab"], ["(p1 | p2) & !#perso", "b"], ["aujourd'hui", "a"], ["Aujourd’hui | en retard", "ac"], ["demain", ""], ["sans date", "d"], ["7 jours", "abf"], ["8 jours", "abef"],
    ["#perso", "ad"], ["#Perso & /santé", "d"], ["/Santé", "d"], ["#boîte", "c"], ["#jazzduo", "f"], ["##jazzduo", "ef"], ["#jazz", "f"], ["@tel", "a"], ["@urg*", "c"], ["sans étiquette", "bdef"], ["récurrente", "e"], ["chercher: facture", "ef"],
    ["avant: demain", "ac"], ["après: demain", "bef"], ["sans heure & !sans date", "abcf"], ["tout", "abcdef"], ["p1, p2", "a / b"], ["p1 & @tel, sans date, #papioca | #perso", "a / d / abd"], ["today | overdue", "ac"], ["no date", "d"], [plus(auj, 3).split("-").reverse().slice(0, 2).join("/"), "b"]])
    assert.equal(vus(texte), attendu, texte);
  for (const [texte, motif] of [["p1 &", /manque un mot/], ["(p1 | p2", /parenthèse/], ["p1 p2 zz", /comprends pas « p1 p2 zz »/], ["#inconnu", /comprends pas/], ["/inconnue", /comprends pas/], ["", /Écris un filtre/], ["p1 ) p2", /fin/], ["avant: bientôt", /comprends pas/]])
    assert.match(requete(texte, c).erreur || "", motif, texte);
  assert.equal(compteFiltre(l, { t: "p1, #perso" }, c), 2, "une tâche dans deux listes ne compte qu'une fois"); assert.equal(compteFiltre(l, { t: "p1 &" }, c), 0);
  assert.equal(vueRequete([...l, geste(creer({ priorite: 1 }), "t.cocher")], { t: "p1" }, c).listes[0].liste.length, 1, "les tâches faites n'y sont pas");
  // Un filtre par pastilles de la version 2 : même résultat qu'avant, et il se réécrit pour l'éditeur.
  const ancien = { p: [1, 2], e: [], pr: ["perso", ""], q: "7j" }; assert.deepEqual(vueRequete(l, ancien, c).listes[0].liste.map((t) => t.titre), vueFiltre(l, ancien, T).map((t) => t.titre));
  assert.equal(texteDeRegle(ancien, projets), "(p1 | p2) & (en retard | 8 jours) & (#Perso | #boîte)"); assert.equal(texteDeRegle({}, projets), "tout"); assert.equal(texteDeRegle({ t: "p1 & @tel" }), "p1 & @tel");
  for (const r of [ancien, { p: [1], e: ["tel"], pr: [], q: "auj" }, { p: [], e: [], pr: ["papioca"], q: "retard" }, { p: [4], e: [], pr: [], q: "sans" }]) assert.deepEqual(vueRequete(l, { t: texteDeRegle(r, projets) }, c).listes[0].liste.map((t) => t.titre).sort(), vueFiltre(l, r, T).map((t) => t.titre).sort(), JSON.stringify(r));
  assert.deepEqual(appliquerFiltre(null, { op: id(), sur: id(), type: "f.poser", nom: "Écrit", regle: { t: "  p1 & @tel  " }, t: T }).regle, { p: [], e: [], pr: [], q: "", t: "p1 & @tel" });
});
test("lecture du français : « /section », seule ou avec son projet", () => {
  const s1 = { id: id(), projet: "perso", nom: "Santé", ordre: 1, replie: false }, s2 = { id: id(), projet: "papioca", nom: "Clients VIP", ordre: 2, replie: false }, s3 = { id: id(), projet: "jazzduo", nom: "Santé", ordre: 3, replie: false }, o = { projets: PROJETS, sections: [s1, s2, s3], t: T };
  let r = lire("Appeler le médecin /santé demain", { ...o, projet: "perso" }); assert.deepEqual([r.titre, r.projet, r.section, r.jour], ["Appeler le médecin", "perso", s1.id, plus(jourLocal(T), 1)]);
  r = lire("Relancer #papioca /clients vip p1", o); assert.deepEqual([r.titre, r.projet, r.section, r.priorite], ["Relancer", "papioca", s2.id, 1]);
  r = lire("Relancer /clients", o); assert.deepEqual([r.titre, r.projet, r.section], ["Relancer", "papioca", s2.id], "le début du nom suffit s'il n'y en a qu'une");
  r = lire("Courir /santé", o); assert.equal(r.section ?? null, null, "deux sections du même nom et pas de projet : on ne devine pas"); assert.equal(r.titre, "Courir /santé");
  r = lire("Courir #jazzduo /santé", o); assert.deepEqual([r.projet, r.section], ["jazzduo", s3.id]);
  r = lire("Lire https://exemple.fr/sante et 1/2 page", { ...o, projet: "perso" }); assert.equal(r.section ?? null, null, "une adresse ou une fraction n'est pas une section"); assert.equal(r.titre, "Lire https://exemple.fr/sante et 1/2 page");
  r = lire("Appeler /santé", { ...o, projet: "perso", sauf: new Set(["section:/sante"]) }); assert.equal(r.section ?? null, null, "lecture refusée d'un toucher"); assert.equal(r.titre, "Appeler /santé");
});
test("serveur : sections aller et retour, tâche rangée, sauvegarde ; un geste répété ne compte qu'une fois", async () => {
  const env = monde(), c = await entrer(worker, env), s1 = id(), a = id(), t = Date.now(), poser = { op: id(), sur: s1, type: "s.poser", nom: "Santé", projet: "perso", t };
  let [s, d] = await envoyer(env, c, [poser, { op: id(), sur: a, type: "t.creer", titre: "Médecin", projet: "perso", section: s1, rj: 2, t }]);
  assert.equal(s, 200); assert.deepEqual(d.sections, [{ id: s1, projet: "perso", nom: "Santé", ordre: t, replie: false }]); assert.equal(d.taches[0].section, s1); assert.equal(d.taches[0].rj, 2); assert.deepEqual(d.refus, []);
  const photo = env.BASE.photo(); [s, d] = await envoyer(env, c, [poser]); assert.deepEqual(d.fait, [poser.op]); assert.equal(env.BASE.photo(), photo, "renvoyé : rien ne bouge");
  [s, d] = await envoyer(env, c, [{ op: id(), sur: s1, type: "s.poser", nom: "Bien-être", replie: true, t: t + 1 }, { op: id(), sur: id(), type: "s.poser", nom: "Nulle part", projet: "inconnu", t }, { op: id(), sur: "pas-un-numero", type: "s.poser", nom: "x", projet: "perso", t }]);
  assert.equal(d.sections.length, 1); assert.equal(d.sections[0].nom, "Bien-être"); assert.equal(d.sections[0].replie, true); assert.equal(d.refus.length, 1);
  let e = await etat(env, c); assert.deepEqual(e.sections, [{ id: s1, projet: "perso", nom: "Bien-être", ordre: t, replie: true }]); assert.equal(e.taches[0].section, s1);
  let j = JSON.parse(await (await appel(worker, env, "/api/export?format=json", { cookie: c })).text()); assert.equal(j.version, 5); assert.equal(j.sections.length, 1); assert.equal(j.sections[0].nom, "Bien-être");
  [s, d] = await envoyer(env, c, [{ op: id(), sur: s1, type: "s.oter", t: t + 2 }]); assert.deepEqual(d.sectionsOtees, [s1]); e = await etat(env, c); assert.deepEqual(e.sections, []); assert.ok(!/Santé|Bien-être/.test(env.BASE.photo()), "le nom de la section retirée a quitté la base, journal compris");
  assert.equal(e.taches[0].etat, "active"); assert.equal(e.taches[0].projet, "perso", "la tâche reste dans le projet"); assert.equal(vueSections(e.taches, "perso", e.sections)[0].liste.length, 1, "et se montre hors section");
  [s, d] = await envoyer(env, c, [{ op: id(), sur: s1, type: "s.poser", nom: "Bien-être", projet: "perso", ordre: t, replie: false, t: t + 3 }]); e = await etat(env, c);
  assert.equal(e.sections.length, 1); assert.equal(vueSections(e.taches, "perso", e.sections)[1].liste.length, 1, "reposée telle quelle (Annuler) : ses tâches y reviennent");
});
test("serveur : sous-projets sur un seul niveau ; un téléphone d'avant, qui n'envoie pas « parent », n'y touche pas", async () => {
  const env = monde(), c = await entrer(worker, env), regler = async (json) => { const r = await appel(worker, env, "/api/projet", { cookie: c, json }); return [r.status, await r.json()]; }, de = (l, i) => l.projets.find((p) => p.id === i);
  let [s, d] = await regler({ nom: "Podcast", mots: ["podcast"], parent: "jazzduo" }); assert.equal(s, 200); assert.equal(de(d, "podcast").parent, "jazzduo"); assert.equal(de(d, "jazzduo").parent, null);
  [s, d] = await regler({ id: "podcast", nom: "Podcast", mots: ["podcast", "micro"], actif: true }); assert.equal(de(d, "podcast").parent, "jazzduo", "sans « parent » dans l'envoi : le parent reste"); assert.deepEqual(de(d, "podcast").mots, ["podcast", "micro"]);
  [s, d] = await regler({ id: "jazzduo", nom: "JazzDuo", mots: [], parent: "perso" }); assert.equal(de(d, "jazzduo").parent, null, "un projet qui a des sous-projets n'en devient pas un");
  [s, d] = await regler({ id: "papioca", nom: "Papioca", mots: [], parent: "podcast" }); assert.equal(de(d, "papioca").parent, null, "pas sous un sous-projet");
  [s, d] = await regler({ id: "papioca", nom: "Papioca", mots: [], parent: "papioca" }); assert.equal(de(d, "papioca").parent, null, "pas sous lui-même");
  [s, d] = await regler({ id: "papioca", nom: "Papioca", mots: [], parent: "inconnu" }); assert.equal(de(d, "papioca").parent, null);
  [s, d] = await regler({ id: "podcast", nom: "Podcast", mots: [], parent: null }); assert.equal(de(d, "podcast").parent, null, "« parent » vide : il redevient un projet de premier niveau");
  assert.equal((await etat(env, c)).projets.every((p) => "parent" in p), true);
});
