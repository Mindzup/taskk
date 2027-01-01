// Les répétitions de la version 5.4 : places dans le mois (dernier jour, 2e mardi, premier jour ouvré), mois courts, années bissextiles,
// fin facultative, phrases, propositions, lecture du français ; et les règles d'avant, qui gardent leurs dates.
import assert from "node:assert/strict";
import test from "node:test";
import { instantLocal, plus } from "../public/app/regles.js";
import { accorder, apres, ditDates, libelleRepete, premiere, prochaines, propositionDe, propositions, regleAncienne, regleValide, serrer, suivante } from "../public/app/repetitions.js";
import { appliquerTache, faite, jourSemaine, lire, prochainesFois, vueCalendrier, vueHistorique } from "../public/app/taches.js";
import { id, paris } from "./outils.mjs";

const T = paris("2027-01-13T10:00:00+01:00"), AUJ = "2027-01-13";   // un mercredi
const creer = (plusOp = {}, t = T) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t, v: 54, ...plusOp }, []);
const geste = (x, type, t = T, plusOp = {}) => appliquerTache(x, { op: id(), sur: x.id, type, t, v: 54, ...plusOp }, []);
const le = (jour, heure = "10:00") => instantLocal(jour, heure);
const serie = (regle, jour, n) => { const l = []; for (let d = jour, k = 0; k < n; k++) l.push((d = suivante(regle, d, d))); return l; };

// Les règles d'avant la 5.4, telles qu'elles étaient écrites en version 5.3 : la référence.
const avant = await (async () => { try { return await import("../sauvegardes/v5.3-code/public/app/taches.js"); } catch { return null; } })();
const ANCIENNES = []; for (const n of [1, 2, 3, 5, 12]) { ANCIENNES.push({ u: "j", n }, { u: "s", n }, { u: "m", n }, { u: "a", n }); for (const js of [[1], [5], [1, 4], [1, 2, 3, 4, 5], [6, 7]]) ANCIENNES.push({ u: "s", n, js }); for (const jm of [1, 5, 15, 28, 29, 30, 31]) ANCIENNES.push({ u: "m", n, jm }, { u: "a", n, mo: 2, jm }, { u: "a", n, mo: 12, jm }); }
for (const r of [...ANCIENNES]) ANCIENNES.push({ ...r, coche: true });
test("les règles d'avant gardent exactement leurs dates", { skip: !avant && "le code de la version 5.3 n'est pas dans ce dossier" }, () => {
  let vus = 0;
  for (const r of ANCIENNES) {
    assert.deepEqual(regleValide(r), avant.regleValide(r)); assert.deepEqual(regleAncienne(r), avant.regleValide(r));
    for (const depart of ["2026-12-31", "2027-02-28", "2027-03-28", "2028-01-31", "2028-02-29", "2027-10-31"]) {
      assert.equal(premiere(r, depart), avant.premiere(r, depart), `${JSON.stringify(r)} première depuis ${depart}`);
      for (let d = avant.premiere(r, depart), k = 0; k < 14; k++) {   // à l'heure, un jour en retard, quarante jours en retard
        for (const retard of [0, 1, 40]) { const c = plus(d, retard); assert.equal(suivante(r, d, c), avant.suivante(r, d, c), `${JSON.stringify(r)} après ${d}, coché ${retard} j plus tard`); vus++; }
        d = avant.suivante(r, d, d);
      }
    }
    for (const jour of ["2027-01-10", "2027-02-02", "2027-07-19"]) if (r.n === 1) assert.equal(suivante(r, jour, jour), avant.suivante(r, jour, jour), `${JSON.stringify(r)} date déplacée au ${jour}`);   // n > 1 : la 5.4 garde le rythme prévu, voir plus bas
    const x = { repete: r, jour: premiere(r, "2027-01-31") }; assert.deepEqual(prochainesFois(x, "2027-02-01", "2028-03-31"), avant.prochainesFois(x, "2027-02-01", "2028-03-31"), JSON.stringify(r));
  }
  assert.ok(vus > 10000);
});
test("dans le mois : le 31, le dernier jour, le 2e mardi, le dernier vendredi, les jours ouvrés", () => {
  const der = { u: "m", n: 1, jm: 31 }, t31 = { u: "m", n: 1, jm: 31, num: true };
  for (const r of [der, t31]) assert.deepEqual(serie(r, "2026-12-31", 6), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"]);
  assert.deepEqual(serie({ u: "m", n: 1, jm: 30 }, "2027-12-30", 3), ["2028-01-30", "2028-02-29", "2028-03-30"], "2028 est bissextile");
  const mardi2 = serie({ u: "m", n: 1, rg: 2, jr: 2 }, "2027-01-12", 24); assert.deepEqual(mardi2.slice(0, 3), ["2027-02-09", "2027-03-09", "2027-04-13"]); assert.ok(mardi2.every((d) => jourSemaine(d) === 2 && Number(d.slice(8)) >= 8 && Number(d.slice(8)) <= 14));
  const ven = serie({ u: "m", n: 1, rg: -1, jr: 5 }, "2027-01-29", 24); assert.deepEqual(ven.slice(0, 3), ["2027-02-26", "2027-03-26", "2027-04-30"]); assert.ok(ven.every((d) => jourSemaine(d) === 5 && plus(d, 7).slice(0, 7) !== d.slice(0, 7)));
  assert.deepEqual(serie({ u: "m", n: 1, rg: 1, jr: 0 }, "2027-01-01", 5), ["2027-02-01", "2027-03-01", "2027-04-01", "2027-05-03", "2027-06-01"], "le 1er mai 2027 est un samedi : lundi 3");
  assert.deepEqual(serie({ u: "m", n: 1, rg: -1, jr: 0 }, "2027-01-29", 4), ["2027-02-26", "2027-03-31", "2027-04-30", "2027-05-31"], "le 31 janvier 2027 est un dimanche, le 28 février aussi");
  for (const rg of [1, 2, 3, 4, -1]) for (let jr = 0; jr <= 7; jr++) { const l = serie({ u: "m", n: 1, rg, jr }, "2026-12-31", 60); assert.equal(new Set(l.map((d) => d.slice(0, 7))).size, 60, "une fois par mois, chaque mois"); }
  assert.deepEqual(serie({ u: "m", n: 1, jl: [1, 15] }, "2027-01-01", 4), ["2027-01-15", "2027-02-01", "2027-02-15", "2027-03-01"]); assert.deepEqual(serie({ u: "m", n: 1, jl: [30, 31] }, "2027-01-31", 3), ["2027-02-28", "2027-03-30", "2027-03-31"], "deux numéros sur le même jour en février : une seule fois");
  assert.deepEqual(serie({ u: "a", n: 1, mo: 11, rg: -1, jr: 5 }, "2026-11-27", 2), ["2027-11-26", "2028-11-24"]); assert.deepEqual(serie({ u: "a", n: 1, mo: 2, jm: 29 }, "2027-02-28", 2), ["2028-02-29", "2029-02-28"]);
});
test("une date déplacée à la main garde sa place dans la série", () => {
  const trois = { u: "m", n: 3, jm: 31 }; assert.equal(suivante(trois, "2027-02-01", "2027-02-01"), "2027-04-30", "le 31 janvier reporté d'un jour"); assert.equal(suivante(trois, "2027-01-29", "2027-01-29"), "2027-04-30", "avancé de deux jours"); assert.equal(suivante(trois, "2027-01-31", "2027-05-04"), "2027-07-31", "faite très en retard");
  assert.equal(suivante({ u: "m", n: 1, rg: -1, jr: 0 }, "2027-02-01", "2027-02-01"), "2027-02-26", "le dernier jour ouvré de janvier reporté au 1er février : celui de février n'est pas sauté");
  assert.equal(suivante({ u: "s", n: 2, js: [5] }, "2027-01-18", "2027-01-18"), "2027-01-29", "un vendredi sur deux, le 15 reporté au lundi 18"); assert.deepEqual(serie({ u: "s", n: 2, js: [5] }, "2027-01-14", 3), ["2027-01-29", "2027-02-12", "2027-02-26"], "le 15 avancé au jeudi 14 : le rythme ne se décale pas"); assert.equal(suivante({ u: "s", n: 2, js: [1] }, "2027-01-17", "2027-01-17"), "2027-02-01", "un lundi avancé au dimanche"); assert.equal(suivante({ u: "s", n: 2, js: [1, 4] }, "2027-01-13", "2027-01-13"), "2027-01-25", "le jeudi 14 avancé au mercredi");
  assert.equal(suivante({ u: "a", n: 2, mo: 12, jm: 31 }, "2027-01-01", "2027-01-01"), "2028-12-31");
});
test("choisir une répétition donne la première date qui convient", () => {
  assert.equal(accorder({ u: "m", n: 1, jm: 31 }, null, AUJ), "2027-01-31"); assert.equal(accorder({ u: "m", n: 1, jm: 1 }, null, AUJ), "2027-02-01"); assert.equal(accorder({ u: "j", n: 1 }, null, AUJ), AUJ); assert.equal(accorder({ u: "s", n: 1, js: [1, 2, 3, 4, 5] }, null, "2027-01-16"), "2027-01-18");
  assert.equal(accorder({ u: "m", n: 1, rg: 2, jr: 2 }, null, AUJ), "2027-02-09", "le 2e mardi de janvier était hier"); assert.equal(accorder({ u: "a", n: 1, mo: 1, jm: 13 }, null, AUJ), AUJ);
  assert.equal(accorder({ u: "m", n: 1, jm: 1 }, "2026-12-31", "2026-12-31"), "2027-01-01", "une date qui ne convient pas avance"); assert.equal(accorder({ u: "m", n: 1, jm: 31 }, "2027-01-31", AUJ), "2027-01-31", "une date qui convient reste");
  assert.equal(accorder({ u: "m", n: 1, jm: 5 }, "2027-01-05", AUJ), "2027-01-05", "en retard, mais juste : elle reste en retard"); assert.equal(accorder({ u: "m", n: 1, jm: 20 }, "2027-01-05", AUJ), "2027-01-20"); assert.equal(accorder({ u: "m", n: 1 }, "2027-01-05", AUJ), "2027-01-05");
});
test("la fin : jusqu'à une date, ou après N fois", () => {
  assert.deepEqual(apres({ u: "j", n: 1, jusqu: "2027-01-14" }, AUJ, AUJ), { jour: "2027-01-14", repete: { u: "j", n: 1, jusqu: "2027-01-14" } }); assert.equal(apres({ u: "j", n: 1, jusqu: "2027-01-14" }, "2027-01-14", "2027-01-14"), null);
  assert.deepEqual(prochaines({ u: "j", n: 1, reste: 2 }, AUJ), [AUJ, "2027-01-14"]); assert.deepEqual(prochaines({ u: "m", n: 1, jm: 31 }, "2027-01-31"), ["2027-01-31", "2027-02-28", "2027-03-31"]); assert.deepEqual(prochaines({ u: "j", n: 3, coche: true }, AUJ), [AUJ], "comptée depuis la coche : la suite n'est pas connue"); assert.deepEqual(prochaines(null, AUJ), []);
  let x = creer({ jour: AUJ, heure: "09:00", rappels: [0], repete: { u: "j", n: 1, reste: 3 } }); assert.deepEqual(prochainesFois(x, AUJ, "2027-02-01"), ["2027-01-14", "2027-01-15"], "le calendrier s'arrête avec elle");
  const depart = x; x = geste(x, "t.cocher"); assert.equal(x.jour, "2027-01-14"); assert.equal(x.repete.reste, 2); assert.equal(x.etat, "active"); assert.deepEqual(x.rappels, [0]);
  const rendue = geste(x, "t.decocher"); assert.equal(rendue.repete.reste, 3); assert.equal(rendue.jour, AUJ); assert.equal(rendue.fois, 0); assert.deepEqual(rendue.repete, depart.repete);
  x = geste(x, "t.cocher", le("2027-01-14")); assert.equal(x.repete.reste, 1); const fini = geste(x, "t.cocher", le("2027-01-15"));
  assert.equal(fini.etat, "faite"); assert.equal(fini.jour, "2027-01-15"); assert.equal(fini.faite, le("2027-01-15")); assert.equal(faite(fini, [fini]), true); assert.equal(geste(fini, "t.cocher"), undefined); assert.equal(vueHistorique([fini])[0].liste.length, 1); assert.equal([...vueCalendrier([fini], AUJ, "2027-03-01").values()].flat().length, 0);
  const revenue = geste(fini, "t.decocher"); assert.equal(revenue.etat, "active"); assert.equal(revenue.jour, "2027-01-15"); assert.equal(revenue.repete.reste, 1); assert.equal(revenue.faite, x.faite); assert.equal(geste(revenue, "t.cocher", le("2027-01-15")).etat, "faite");
  assert.equal(geste(geste(fini, "t.supprimer"), "t.remettre").etat, "faite", "sortie de la corbeille, elle reste terminée"); assert.equal(geste(geste(x, "t.supprimer"), "t.remettre").etat, "active");
  const juin = creer({ jour: "2027-06-30", repete: { u: "m", n: 1, jm: 31, jusqu: "2027-07-15" } }); assert.equal(geste(juin, "t.cocher", le("2027-06-30")).etat, "faite"); assert.equal(geste(creer({ jour: AUJ, repete: { u: "j", n: 1, jusqu: "2027-01-20" } }), "t.cocher", le("2027-02-03")).etat, "faite", "cochée après la fin");
  assert.equal(geste(creer({ jour: AUJ, repete: { u: "s", n: 2, coche: true, reste: 2 } }), "t.cocher").jour, "2027-01-27");
});
test("la dernière fois d'une sous-tâche, dans une tâche mère qui revient : un seul toucher", () => {
  let mere = creer({ jour: AUJ, repete: { u: "j", n: 1 } }); mere = geste(mere, "t.cocher"); mere = geste(mere, "t.cocher", le("2027-01-14"));
  const fille = creer({ parent: mere.id, jour: "2027-01-15", repete: { u: "j", n: 1, reste: 1 } }), f = geste(fille, "t.cocher", le("2027-01-15"), { tour: mere.fois });
  assert.equal(f.etat, "faite"); assert.equal(faite(f, [mere, f]), true, "terminée pour ce tour de la mère");
});
test("à l'écran, une date ne se coupe pas en deux", () => {
  assert.equal(serrer("Chaque jour, jusqu’au 20 avril 2027"), "Chaque jour, jusqu’au 20\u00a0avril\u00a02027"); assert.equal(serrer("lun. 1er mars · 2 fois · 31 déc. 2028"), "lun.\u00a01er\u00a0mars · 2 fois · 31\u00a0déc.\u00a02028"); assert.equal(lire(`Loyer ${serrer("jusqu’au 20 avril 2027 chaque jour")}`, { t: T }).repete.jusqu, "2027-04-20", "et l'app relit ces espaces");
});
test("les trois prochaines dates en une ligne", () => {
  assert.equal(ditDates({ u: "m", n: 1, jm: 31 }, "2026-12-31", "2026-12-31"), "jeu. 31 déc. · dim. 31 janv. · dim. 28 févr."); assert.equal(ditDates({ u: "a", n: 1, mo: 12, jm: 31 }, "2026-12-31", "2026-12-31"), "31 déc. 2026 · 31 déc. 2027 · 31 déc. 2028"); assert.equal(ditDates({ u: "j", n: 1, reste: 2 }, AUJ, AUJ), "mer. 13 janv. · jeu. 14 janv. · puis terminée");
  assert.equal(ditDates({ u: "j", n: 3, coche: true }, AUJ, AUJ), "mer. 13 janv. · puis selon le jour où c’est fait"); assert.equal(ditDates({ u: "j", n: 3, coche: true, reste: 1 }, AUJ, AUJ), "mer. 13 janv. · puis terminée"); assert.equal(ditDates(null, AUJ, AUJ), "");
});
test("changement d'heure : la répétition garde son heure", () => {
  let x = creer({ jour: "2027-03-26", heure: "02:30", repete: { u: "m", n: 1, rg: -1, jr: 7 } }); x = geste(x, "t.cocher", le("2027-03-26")); assert.equal(x.jour, "2027-03-28"); assert.equal(x.heure, "02:30"); x = geste(x, "t.cocher", le("2027-03-28", "03:30")); assert.equal(x.jour, "2027-04-25");
  let y = creer({ jour: "2027-10-31", heure: "02:30", repete: { u: "m", n: 1, jm: 31 } }); y = geste(y, "t.cocher", Date.parse("2027-10-31T00:30:00Z")); assert.equal(y.jour, "2027-11-30"); assert.equal(y.heure, "02:30");
});
test("un téléphone d'avant la 5.4 n'abîme pas une règle qu'il ne connaît pas", () => {
  const regle = { u: "m", n: 1, rg: -1, jr: 5, jusqu: "2027-12-31" }, x = creer({ jour: "2027-01-29", repete: regle }), vieux = { v: undefined };
  const y = geste(x, "t.modifier", T, { ...vieux, champs: { jour: "2027-01-30", repete: { u: "m", n: 1 } } }); assert.deepEqual(y.repete, regle); assert.equal(y.jour, "2027-01-30"); assert.equal(geste(x, "t.modifier", T, { ...vieux, champs: { repete: { u: "m", n: 1 } } }), undefined);
  assert.deepEqual(geste(x, "t.modifier", T, { ...vieux, champs: { repete: { u: "m", n: 2 } } }).repete, { u: "m", n: 2 }, "un vrai choix passe"); assert.equal(geste(x, "t.modifier", T, { ...vieux, champs: { repete: null } }).repete, null); assert.deepEqual(geste(creer({ jour: AUJ, repete: { u: "j", n: 1, reste: 4 } }), "t.modifier", T, { champs: { repete: { u: "j", n: 1 } } }).repete, { u: "j", n: 1 }, "la nouvelle app retire la fin");
});
test("une règle envoyée est nettoyée", () => {
  assert.deepEqual(regleValide({ u: "m", n: 1, rg: 5, jr: 2 }), { u: "m", n: 1 }); assert.deepEqual(regleValide({ u: "m", n: 1, rg: -1, jr: 8, jm: 4 }), { u: "m", n: 1, jm: 4 }); assert.deepEqual(regleValide({ u: "m", n: 1, rg: -1, jr: 5, jm: 4, jl: [1, 2], num: true, js: [1] }), { u: "m", n: 1, rg: -1, jr: 5 });
  assert.deepEqual(regleValide({ u: "m", n: 1, jl: [15, 1, 15, 40, "3"] }), { u: "m", n: 1, jl: [1, 15] }); assert.deepEqual(regleValide({ u: "m", n: 1, jl: [31] }), { u: "m", n: 1, jm: 31 }); assert.deepEqual(regleValide({ u: "m", n: 1, jm: 30, num: true }), { u: "m", n: 1, jm: 30 }); assert.deepEqual(regleValide({ u: "a", n: 1, rg: 1, jr: 1 }), { u: "a", n: 1 }, "sans mois, un rang ne veut rien dire");
  assert.deepEqual(regleValide({ u: "j", n: 1, jusqu: "2027-02-30", reste: 0 }), { u: "j", n: 1 }); assert.deepEqual(regleValide({ u: "j", n: 1, jusqu: "2027-02-28", reste: 4 }), { u: "j", n: 1, jusqu: "2027-02-28" });
});
const PHRASES = [
  [{ u: "j", n: 1 }, "Chaque jour"], [{ u: "j", n: 3 }, "Tous les 3 jours"], [{ u: "s", n: 1 }, "Chaque semaine"], [{ u: "s", n: 1, js: [4] }, "Chaque jeudi"], [{ u: "s", n: 1, js: [1, 2, 3, 4, 5] }, "Chaque jour ouvré"], [{ u: "s", n: 1, js: [1, 3, 5] }, "Chaque lundi, mercredi et vendredi"],
  [{ u: "s", n: 2, js: [1] }, "Un lundi sur deux"], [{ u: "s", n: 2, js: [1, 4] }, "Toutes les 2 semaines, le lundi et le jeudi"], [{ u: "s", n: 3, js: [6] }, "Toutes les 3 semaines, le samedi"], [{ u: "s", n: 2, js: [1, 2, 3, 4, 5] }, "Toutes les 2 semaines, du lundi au vendredi"], [{ u: "s", n: 6 }, "Toutes les 6 semaines"],
  [{ u: "m", n: 1 }, "Chaque mois"], [{ u: "m", n: 1, jm: 15 }, "Le 15 de chaque mois"], [{ u: "m", n: 1, jm: 31, num: true }, "Le 31 de chaque mois"], [{ u: "m", n: 1, jm: 31 }, "Le dernier jour de chaque mois"], [{ u: "m", n: 1, jm: 1 }, "Le premier jour de chaque mois"], [{ u: "m", n: 1, jl: [1, 15] }, "Le 1er et le 15 de chaque mois"],
  [{ u: "m", n: 1, rg: 2, jr: 2 }, "Le 2e mardi de chaque mois"], [{ u: "m", n: 1, rg: -1, jr: 5 }, "Le dernier vendredi de chaque mois"], [{ u: "m", n: 1, rg: 1, jr: 0 }, "Le premier jour ouvré de chaque mois"], [{ u: "m", n: 3, jm: 31 }, "Tous les 3 mois, le dernier jour"], [{ u: "m", n: 3, jm: 31, num: true }, "Tous les 3 mois, le 31"], [{ u: "m", n: 2, rg: -1, jr: 0 }, "Tous les 2 mois, le dernier jour ouvré"], [{ u: "m", n: 2, jl: [1, 15] }, "Tous les 2 mois, le 1er et le 15"],
  [{ u: "a", n: 1 }, "Chaque année"], [{ u: "a", n: 1, mo: 12, jm: 31 }, "Chaque année, le 31 décembre"], [{ u: "a", n: 2, mo: 3, jm: 1 }, "Tous les 2 ans, le 1er mars"], [{ u: "a", n: 1, mo: 11, rg: -1, jr: 5 }, "Chaque année, le dernier vendredi de novembre"], [{ u: "a", n: 1, mo: 4, rg: 1, jr: 1 }, "Chaque année, le premier lundi d’avril"],
  [{ u: "j", n: 3, coche: true }, "Revient 3 jours après l’avoir faite"], [{ u: "s", n: 1, coche: true }, "Revient une semaine après l’avoir faite"], [{ u: "m", n: 1, coche: true }, "Revient un mois après l’avoir faite"],
  [{ u: "j", n: 1, jusqu: "2027-06-30" }, "Chaque jour, jusqu’au 30 juin 2027"], [{ u: "s", n: 1, js: [1], reste: 5 }, "Chaque lundi, encore 5 fois"], [{ u: "m", n: 1, jm: 31, reste: 1 }, "Le dernier jour de chaque mois, une dernière fois"],
];
test("chaque règle se dit en une phrase, et l'app relit ses propres phrases", () => {
  for (const [regle, phrase] of PHRASES) {
    assert.equal(libelleRepete(regle), phrase); const r = lire(`Arroser ${phrase.toLowerCase()}`, { t: T }); assert.deepEqual(r.repete, regle, phrase); assert.equal(r.titre, "Arroser", phrase); assert.equal(r.jour, premiere(regle, AUJ), phrase); assert.equal(r.heure, null);
  }
});
test("lecture : les façons de le dire, à l'écrit et à la voix", () => {
  const l = (texte, t = T) => { const r = lire(texte, { t }); return `${r.titre} | ${r.jour ?? ""} | ${r.heure ?? ""} | ${r.repete ? libelleRepete(r.repete) : ""}`; };
  for (const [texte, attendu] of [
    ["Payer le loyer tous les derniers jours du mois", "Payer le loyer | 2027-01-31 |  | Le dernier jour de chaque mois"], ["Loyer tous les dernier jour mois", "Loyer | 2027-01-31 |  | Le dernier jour de chaque mois"], ["Loyer le dernier jour du mois à 9h", "Loyer | 2027-01-31 | 09:00 | Le dernier jour de chaque mois"],
    ["Loyer chaque 1er du mois", "Loyer | 2027-02-01 |  | Le premier jour de chaque mois"], ["Loyer chaque premier du mois", "Loyer | 2027-02-01 |  | Le premier jour de chaque mois"], ["Loyer tous les premiers du mois", "Loyer | 2027-02-01 |  | Le premier jour de chaque mois"], ["Loyer le premier jour de chaque mois", "Loyer | 2027-02-01 |  | Le premier jour de chaque mois"],
    ["Facture chaque dernier vendredi", "Facture | 2027-01-29 |  | Le dernier vendredi de chaque mois"], ["Facture tous les derniers vendredis du mois à 18h", "Facture | 2027-01-29 | 18:00 | Le dernier vendredi de chaque mois"], ["Réunion tous les deuxièmes mardis du mois", "Réunion | 2027-02-09 |  | Le 2e mardi de chaque mois"], ["Réunion chaque 3ème jeudi", "Réunion | 2027-01-21 |  | Le 3e jeudi de chaque mois"], ["Apéro chaque premier lundi", "Apéro | 2027-02-01 |  | Le premier lundi de chaque mois"],
    ["Point tous les jours ouvrés 9h", "Point | 2027-01-13 | 09:00 | Chaque jour ouvré"], ["Point chaque jour ouvré", "Point | 2027-01-13 |  | Chaque jour ouvré"], ["Paie chaque dernier jour ouvré", "Paie | 2027-01-29 |  | Le dernier jour ouvré de chaque mois"], ["Paie le premier jour ouvré du mois", "Paie | 2027-02-01 |  | Le premier jour ouvré de chaque mois"], ["Point tous les jours du lundi au vendredi", "Point | 2027-01-13 |  | Chaque jour ouvré"],
    ["TVA tous les 3 mois le 15", "TVA | 2027-01-15 |  | Tous les 3 mois, le 15"], ["TVA chaque mois le 31", "TVA | 2027-01-31 |  | Le 31 de chaque mois"], ["TVA tous les 31", "TVA | 2027-01-31 |  | Le 31 de chaque mois"], ["TVA chaque trimestre", "TVA | 2027-01-13 |  | Tous les 3 mois"], ["Virement le 1er et le 15 de chaque mois", "Virement | 2027-01-15 |  | Le 1er et le 15 de chaque mois"], ["Virement tous les 1er et 15 du mois", "Virement | 2027-01-15 |  | Le 1er et le 15 de chaque mois"],
    ["Impôts tous les ans le 15 mai", "Impôts | 2027-05-15 |  | Chaque année, le 15 mai"], ["Fête chaque dernier dimanche de mai", "Fête | 2027-05-30 |  | Chaque année, le dernier dimanche de mai"], ["Sport chaque semaine le lundi et le jeudi", "Sport | 2027-01-14 |  | Chaque lundi et jeudi"], ["Sport toutes les 2 semaines le lundi", "Sport | 2027-01-18 |  | Un lundi sur deux"], ["Vélo un jour sur deux", "Vélo | 2027-01-13 |  | Tous les 2 jours"], ["Ménage un week-end sur deux", "Ménage | 2027-01-16 |  | Un samedi sur deux"],
    ["Antibiotique tous les jours pendant 5 jours", "Antibiotique | 2027-01-13 |  | Chaque jour, jusqu’au 17 janvier 2027"], ["Kiné chaque lundi pendant 3 semaines", "Kiné | 2027-01-18 |  | Chaque lundi, jusqu’au 7 février 2027"], ["Cours chaque mardi à 18h jusqu'au 30 juin", "Cours | 2027-01-19 | 18:00 | Chaque mardi, jusqu’au 30 juin 2027"], ["Cours chaque mardi jusqu'à fin mars", "Cours | 2027-01-19 |  | Chaque mardi, jusqu’au 31 mars 2027"], ["Cours chaque mardi jusqu'au 05/03", "Cours | 2027-01-19 |  | Chaque mardi, jusqu’au 5 mars 2027"], ["Cours chaque mardi jusqu'en juin 2028", "Cours | 2027-01-19 |  | Chaque mardi, jusqu’au 30 juin 2028"], ["Cours chaque mardi encore 4 fois", "Cours | 2027-01-19 |  | Chaque mardi, encore 4 fois"],
    ["Cours chaque mardi à partir du 1er février", "Cours | 2027-02-02 |  | Chaque mardi"], ["Loyer le dernier jour du mois à partir de mars", "Loyer à partir de mars | 2027-01-31 |  | Le dernier jour de chaque mois"], ["Régime à partir de lundi", "Régime | 2027-01-18 |  | "], ["Payer le 5 du mois prochain", "Payer | 2027-02-05 |  | "], ["Dîner le premier samedi du mois prochain", "Dîner | 2027-02-06 |  | "], ["Bilan le dernier vendredi de mars", "Bilan | 2027-03-26 |  | "], ["Pompes tous les jours 5 fois", "Pompes 5 fois | 2027-01-13 |  | Chaque jour"],
    ["Regarder le premier épisode", "Regarder le premier épisode |  |  | "], ["Ranger le dernier carton", "Ranger le dernier carton |  |  | "], ["Relire le 2e chapitre", "Relire le 2e chapitre |  |  | "], ["Appeler le premier client", "Appeler le premier client |  |  | "], ["Écrire pendant 3 semaines", "Écrire pendant 3 semaines |  |  | "],
  ]) assert.equal(l(texte), attendu, texte);
  // Des titres ordinaires, qui ne sont pas des répétitions (relecture du 31/12/2026).
  for (const titre of ["Travailler une semaine sur un site", "Passer un jour sur 3 articles", "Passer une semaine sur deux projets", "Tous les premiers clients ont un cadeau", "Vérifier tous les 1ers prix", "Les premiers jours du mois sont calmes", "Bilan chaque dernier jour de la semaine", "Bilan chaque premier vendredi de l'année", "Bilan le premier lundi de chaque trimestre", "Offrir la livraison à partir du 1er achat", "Réduction à partir du 3 articles", "Point le 1er et le 3e lundi du mois",
    "Clôturer le dernier vendredi de l'année", "Raconter le premier jour de Léo", "Tous les 3 épisodes, faire une pause", "Analyser chaque trimestre de 2026", "Prolonger l'abonnement jusqu'au 30 juin", "Travailler jusqu'à 18h", "Médicament matin et soir pendant 5 jours", "Bilan le dernier week-end du mois"]) assert.equal(l(titre), `${titre} |  |  | `, titre);
  for (const [texte, attendu] of [
    ["Loyer le premier à 9h", "Loyer | 2027-02-01 | 09:00 | "], ["Loyer le premier p1", "Loyer | 2027-02-01 |  | "], ["Payer le loyer le premier chaque mois", "Payer le loyer | 2027-02-01 |  | Le premier jour de chaque mois"], ["Paie le 15 et le dernier jour du mois", "Paie | 2027-01-15 |  | Le 15 et le 31 de chaque mois"],
    ["Préparer les repas tous les dimanches pour 5 jours", "Préparer les repas pour 5 jours | 2027-01-17 |  | Chaque dimanche"], ["Partir en vacances chaque année pendant 2 semaines", "Partir en vacances pendant 2 semaines | 2027-01-13 |  | Chaque année"], ["Commander les croquettes tous les mois pour 3 mois", "Commander les croquettes pour 3 mois | 2027-01-13 |  | Chaque mois"],
    ["Sport chaque semaine le lundi soir", "Sport | 2027-01-18 | 19:00 | Chaque lundi"], ["Sport chaque lundi soir", "Sport | 2027-01-18 | 19:00 | Chaque lundi"], ["Sport chaque lundi soir à 20h", "Sport | 2027-01-18 | 20:00 | Chaque lundi"], ["Médicament chaque jour matin et soir", "Médicament matin et soir | 2027-01-13 |  | Chaque jour"],
    ["Cours chaque mardi à partir du 5 janvier jusqu'au 30 juin", "Cours | 2027-01-19 |  | Chaque mardi, jusqu’au 30 juin 2027"], ["Sport chaque mardi jusqu'à vendredi", "Sport jusqu'à vendredi | 2027-01-19 |  | Chaque mardi"], ["Garde une semaine sur deux", "Garde | 2027-01-13 |  | Toutes les 2 semaines"], ["Faire une semaine sur deux le ménage", "Faire le ménage | 2027-01-13 |  | Toutes les 2 semaines"],
    ["Payer la cantine le 5 du mois de mars", "Payer la cantine | 2027-03-05 |  | "], ["Déclaration avant le 5 du mois suivant", "Déclaration | 2027-02-05 |  | "], ["Bilan chaque dernier vendredi avant 18h", "Bilan | 2027-01-29 | 18:00 | Le dernier vendredi de chaque mois"],
  ]) assert.equal(l(texte), attendu, texte);
  const r = lire("Cours chaque mardi jusqu'au 30 juin", { t: T, sauf: new Set(["fin:jusqu'au 30 juin"]) }); assert.equal(r.repete.jusqu, undefined, "la fin se refuse à part"); assert.equal(r.titre, "Cours jusqu'au 30 juin"); assert.equal(r.jour, "2027-01-19", "et ne devient pas la date");
});
test("les propositions suivent la date de la tâche, et le choix en cours se reconnaît", () => {
  const noms = (jour) => propositions(jour).map((p) => `${p.nom}${p.dit ? " " + p.dit : ""}`);
  assert.deepEqual(noms("2026-12-31"), ["Chaque jour", "Chaque semaine le jeudi", "Chaque jour ouvré lun. à ven.", "Chaque mois le 31", "Premier jour du mois", "Dernier jour du mois", "Chaque année le 31 décembre"]); assert.deepEqual(noms("2027-02-01"), ["Chaque jour", "Chaque semaine le lundi", "Chaque jour ouvré lun. à ven.", "Premier jour du mois", "Dernier jour du mois", "Chaque année le 1er février"]);
  for (let d = "2027-01-01"; d < "2028-03-05"; d = plus(d, 1)) { const l = propositions(d); assert.equal(new Set(l.map((p) => JSON.stringify(p.regle))).size, l.length); for (const p of l) assert.equal(propositionDe(p.regle, d), p.cle); }
  assert.equal(propositionDe({ u: "s", n: 1 }, AUJ), "semaine", "une règle d'avant, sans jour écrit"); assert.equal(propositionDe({ u: "m", n: 1 }, AUJ), "mois"); assert.equal(propositionDe({ u: "a", n: 1 }, AUJ), "annee"); assert.equal(propositionDe({ u: "m", n: 1 }, "2027-01-31"), null); assert.equal(propositionDe({ u: "m", n: 1, rg: 2, jr: 2 }, AUJ), null); assert.equal(propositionDe({ u: "j", n: 1, reste: 3 }, AUJ), null); assert.equal(propositionDe(null, AUJ), null);
});
