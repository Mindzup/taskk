// Les règles sensibles : date « revoir le », « Passer » qui ne cache plus rien, annuler, ordre des cartes, mots-clés.
import assert from "node:assert/strict";
import test from "node:test";
import { DELAIS, JOURS, REPOS, aVoir, appliquer, causeDuRepos, classer, dans, ecart, jourLocal, minuitLocal, plus, plusTard, prochaine, propre, valide } from "../public/app/regles.js";
import { id, migrations, paris } from "./outils.mjs";
import { DatabaseSync } from "node:sqlite";

const PROJETS = (() => { const db = new DatabaseSync(":memory:"); db.exec(migrations()); return db.prepare("SELECT * FROM projets ORDER BY ordre").all().map((p) => ({ ...p, mots: JSON.parse(p.mots), actif: !!p.actif })); })();
const creer = (texte, t, plusOp = {}) => appliquer(null, { op: id(), idee: id(), type: "creer", texte, t, ...plusOp }, PROJETS);
const geste = (idee, type, t, plusOp = {}, avant) => appliquer(idee, { op: id(), idee: idee.id, type, t, ...plusOp }, PROJETS, avant);

test("jours de Paris : minuit existe et tombe juste, hiver, été et jours de changement d'heure", () => {
  assert.equal(jourLocal(paris("2027-01-10T23:59:59+01:00")), "2027-01-10"); assert.equal(jourLocal(paris("2027-01-11T00:00:00+01:00")), "2027-01-11");
  assert.equal(jourLocal(paris("2027-07-10T23:59:59+02:00")), "2027-07-10"); assert.equal(jourLocal(Date.parse("2027-07-10T22:00:00Z")), "2027-07-11");
  assert.equal(minuitLocal("2027-01-15"), Date.parse("2027-01-14T23:00:00Z")); assert.equal(minuitLocal("2027-07-15"), Date.parse("2027-07-14T22:00:00Z"));
  assert.equal(minuitLocal("2027-03-28"), Date.parse("2027-03-27T23:00:00Z"));   // passage à l'heure d'été à 2 h : minuit est encore en heure d'hiver
  assert.equal(minuitLocal("2027-03-29"), Date.parse("2027-03-28T22:00:00Z"));
  assert.equal(minuitLocal("2027-10-31"), Date.parse("2027-10-30T22:00:00Z"));   // retour à l'heure d'hiver à 3 h : minuit est encore en heure d'été
  assert.equal(minuitLocal("2027-11-01"), Date.parse("2027-10-31T23:00:00Z"));
  for (let j = "2027-01-01"; j < "2028-01-03"; j = plus(j, 1)) { const m = minuitLocal(j); assert.ok(Number.isFinite(m), j); assert.equal(jourLocal(m), j); assert.equal(jourLocal(m - 1), plus(j, -1)); }
  assert.equal(plus("2027-02-28", 1), "2027-03-01"); assert.equal(plus("2028-02-28", 1), "2028-02-29"); assert.equal(plus("2027-12-31", 30), "2028-01-30"); assert.equal(ecart("2027-03-20", "2027-04-03"), 14);
});

test("+14 : cachée 14 jours pleins, heure de Paris, même à travers le changement d'heure", () => {
  const t = paris("2027-03-20T23:30:00+01:00"), i = geste(creer("Une idée", t - 5000), "delai", t, { n: 14 });   // le 28 mars tombe entre les deux
  assert.equal(i.attend, paris("2027-04-03T00:00:00+02:00")); assert.equal(jourLocal(i.attend), "2027-04-03");
  for (const quand of ["2027-03-20T23:31:00+01:00", "2027-03-21T09:00:00+01:00", "2027-03-28T03:30:00+02:00", "2027-04-02T23:59:59+02:00"]) assert.equal(aVoir([i], paris(quand)).length, 0, quand);
  assert.equal(aVoir([i], paris("2027-04-03T00:00:00+02:00")).length, 1); assert.equal(aVoir([i], paris("2027-04-03T08:00:00+02:00")).length, 1);
  // le lendemain du geste, il reste 13 jours à attendre : « mis la veille un +14, pas revu avant 14 jours »
  assert.equal(ecart(jourLocal(paris("2027-03-21T10:00:00+01:00")), jourLocal(i.attend)), 13);
  const a = geste(creer("Autre", 1), "delai", paris("2027-10-20T12:00:00+02:00"), { n: 14 }); assert.equal(a.attend, paris("2027-11-03T00:00:00+01:00"));   // retour à l'heure d'hiver entre les deux
  const juste = geste(creer("Tard", 1), "delai", paris("2027-03-21T00:30:00+01:00"), { n: 14 }); assert.equal(jourLocal(juste.attend), "2027-04-04");   // après minuit, c'est déjà le jour suivant
});

test("+1, +7, +30 et délai choisi en notant ; un délai inconnu est ignoré", () => {
  const t = paris("2027-06-10T15:00:00+02:00"), i = creer("Idée", t);
  assert.deepEqual(DELAIS.map((n) => jourLocal(geste(i, "delai", t, { n }).attend)), ["2027-06-11", "2027-06-17", "2027-06-24", "2027-07-10"]);
  assert.deepEqual(JOURS.map((n) => ecart("2027-06-10", jourLocal(geste(i, "delai", t, { n }).attend))), JOURS);   // la roue des jours (5.6)
  for (const n of [0, 8, -1, 365, 2.5, "7", null]) assert.equal(geste(i, "delai", t, { n }), undefined, String(n));
  assert.equal(geste(i, "delai", paris("2027-06-10T23:59:00+02:00"), { n: 1 }).attend, paris("2027-06-11T00:00:00+02:00"));   // +1 à 23 h 59 : elle revient à minuit, c'est « demain »
  const cachee = creer("Pour plus tard", t, { delai: 7 }); assert.equal(cachee.attend, paris("2027-06-17T00:00:00+02:00")); assert.equal(aVoir([cachee], t + 6 * 864e5).length, 0);
  assert.equal(creer("Tout de suite", t).attend, t); assert.equal(aVoir([creer("Tout de suite", t)], t).length, 1); assert.equal(creer("Délai faux", t, { delai: 3 }).attend, t);
});

test("passer ne cache plus rien (version 5) ; seul « Plus tard » cache ; améliorer le texte ne cache pas", () => {
  const t = paris("2027-01-04T10:00:00+01:00"), i = creer("Une idée à mûrir", t);
  assert.equal(geste(i, "passer", t), undefined); assert.equal(geste({ ...i, passages: 2 }, "passer", t), undefined); assert.deepEqual(REPOS, [7, 14, 30]);
  for (const n of DELAIS) { const tard = geste(i, "delai", t, { n }); assert.equal(ecart(jourLocal(t), jourLocal(tard.attend)), n); assert.equal(aVoir([tard], t).length, 0); assert.equal(geste(tard, "passer", t), undefined); }
  const mieux = geste(i, "texte", t + 5000, { texte: "Une idée mûrie" }); assert.equal(mieux.attend, i.attend); assert.equal(aVoir([mieux], t + 5000).length, 1);
  assert.equal(geste(i, "texte", t, { texte: i.texte }), undefined); assert.equal(geste(i, "texte", t, { texte: "   " }), undefined);   // rien de changé, ou texte vidé : on garde l'idée telle quelle
  const tard = geste(i, "delai", t, { n: 30 }), revue = geste(tard, "revoir", t + 3600e3);   // « la voir quand même » : elle redevient visible tout de suite
  assert.equal(revue.attend, t + 3600e3); assert.equal(aVoir([revue], t + 3600e3).length, 1); assert.equal(geste(i, "revoir", t + 1), undefined); assert.equal(geste({ ...tard, etat: "corbeille" }, "revoir", t + 1), undefined);
  assert.equal(revue.texte, i.texte); assert.equal(revue.projet, i.projet);
});

test("réparer : cachée par un glissement → à rendre visible ; remise à plus tard à la main → on n'y touche pas", () => {
  const t0 = paris("2026-12-20T10:00:00+01:00"), t = paris("2026-12-31T09:00:00+01:00"), i = creer("Une idée glissée", t0), avant = "{}";
  const cachee = (n, quand) => ({ ...i, attend: dans(quand, n) });
  assert.equal(causeDuRepos(i, [{ type: "creer", t: t0 }], t), "visible");
  assert.equal(causeDuRepos(cachee(14, t0 + 9 * 864e5), [{ type: "creer", t: t0 }, { type: "passer", t: t0 + 864e5, avant }, { type: "passer", t: t0 + 9 * 864e5, avant }], t), "passer");
  assert.equal(causeDuRepos(cachee(30, t0 + 864e5), [{ type: "creer", t: t0 }, { type: "delai", t: t0 + 864e5, avant }], t), "choisi");
  assert.equal(causeDuRepos(cachee(30, t0 + 864e5), [{ type: "creer", t: t0 }, { type: "delai", t: t0 + 864e5, avant }, { type: "passer", t: t0 + 2 * 864e5, avant: null }], t), "choisi");   // un « Passer » reçu sans effet ne compte pas
  assert.equal(causeDuRepos(cachee(14, t0 + 2 * 864e5), [{ type: "creer", t: t0 }, { type: "delai", t: t0 + 864e5, avant }, { type: "passer", t: t0 + 2 * 864e5, avant }], t), "passer");   // +30 choisi, puis un glissement par-dessus
  assert.equal(causeDuRepos(cachee(30, t0 + 864e5), [{ type: "creer", t: t0 }, { type: "delai", t: t0 + 864e5, avant }, { type: "passer", t: t0 + 2 * 864e5, avant, annule: 1 }], t), "choisi");   // glissement annulé
  assert.equal(causeDuRepos(cachee(14, t0), [{ type: "creer", t: t0 }], t), "choisi");   // notée avec « +14 »
  assert.equal(causeDuRepos(cachee(21, t0), [{ type: "creer", t: t0 }], t), "doute"); assert.equal(causeDuRepos(cachee(45, t0 + 864e5), [{ type: "creer", t: t0 }, { type: "delai", t: t0 + 864e5, avant }], t), "choisi"); assert.equal(causeDuRepos(cachee(14, t0), [], t), "doute");
  assert.deepEqual(plusTard([i, cachee(30, t0 + 864e5), cachee(14, t0 + 864e5)], t).map((x) => ecart(jourLocal(t0 + 864e5), jourLocal(x.attend))), [14, 30]);
});

test("annuler : l'idée retrouve son état d'avant (date, passages, texte, projet, corbeille)", () => {
  const t = paris("2027-05-03T09:00:00+02:00"), i = geste(creer("Un coffret domino", t), "delai", t, { n: 7 }), avant = { texte: i.texte, projet: i.projet, par: i.par, attend: i.attend, passages: i.passages, etat: i.etat };
  for (const [type, p] of [["delai", { n: 30 }], ["texte", { texte: "Tout autre chose" }], ["projet", { projet: "papioca" }], ["corbeille", {}]]) {
    const apres = geste(i, type, t + 1000, p); assert.notDeepEqual(apres, i, type); assert.deepEqual(geste(apres, "annuler", t + 2000, {}, avant), i, type);
  }
  assert.equal(geste(i, "annuler", t, {}, undefined), undefined);
});

test("corbeille : sortie de Discover, récupérable ; effacer seulement depuis la corbeille", () => {
  const t = 1e12, i = creer("À jeter", t), jetee = geste(i, "corbeille", t);
  assert.equal(aVoir([jetee], t + 1).length, 0); assert.equal(geste(i, "effacer", t), undefined); assert.equal(geste(jetee, "effacer", t), null);
  assert.deepEqual(geste(jetee, "restaurer", t), i); assert.equal(geste(i, "restaurer", t), undefined); assert.equal(geste(jetee, "corbeille", t), undefined);
});

test("ordre de Discover : celle qui attend depuis le plus longtemps d'abord", () => {
  const j = (s) => paris(s), neuve = (nom, quand) => ({ ...creer(nom, j(quand)), nom });
  const ancienne = neuve("ancienne", "2027-02-01T08:00:00+01:00"), matin = neuve("matin", "2027-02-10T09:00:00+01:00"), soir = neuve("soir", "2027-02-10T21:00:00+01:00");
  const revenue = { ...geste(neuve("revenue", "2027-01-01T08:00:00+01:00"), "delai", j("2027-02-03T12:00:00+01:00"), { n: 7 }), nom: "revenue" };   // revient le 10/02 à minuit
  const cachee = { ...geste(neuve("cachée", "2027-01-05T08:00:00+01:00"), "delai", j("2027-02-10T12:00:00+01:00"), { n: 14 }), nom: "cachée" };
  const jetee = { ...geste(neuve("jetée", "2027-01-02T08:00:00+01:00"), "corbeille", 1), nom: "jetée" };
  const tout = [soir, cachee, matin, jetee, revenue, ancienne], maintenant = j("2027-02-10T22:00:00+01:00");
  assert.deepEqual(aVoir(tout, maintenant).map((i) => i.nom), ["ancienne", "revenue", "matin", "soir"]);
  assert.deepEqual(aVoir(tout, j("2027-02-09T22:00:00+01:00")).map((i) => i.nom), ["ancienne"]); assert.equal(prochaine(tout, maintenant).nom, "cachée"); assert.equal(prochaine([ancienne], maintenant), null);
  assert.deepEqual(aVoir([...tout].reverse(), maintenant).map((i) => i.nom), ["ancienne", "revenue", "matin", "soir"]);   // même ordre quel que soit l'ordre d'arrivée
  const passee = geste(ancienne, "delai", maintenant, { n: 7 }); assert.deepEqual(aVoir([passee, revenue, matin, soir], maintenant).map((i) => i.nom), ["revenue", "matin", "soir"]);
});

test("mots-clés : mot entier, sans accent ni majuscule, pluriel, le plus long gagne, doute = sans projet", () => {
  const c = (t) => classer(t, PROJETS);
  for (const [texte, projet] of [
    ["Coffret cadeau DOMINO avec tapis assorti", "domino-club"], ["pour papioca : une affiche courte", "papioca"], ["Nouvelle collection de pivoines roses", "la-fougere"], ["Idée Fougere : des bouquets fins", "la-fougere"],
    ["Comparer l'arrosoir en zinc", "beau-jardin"], ["Un guide taille de haie", "beau-jardin"], ["beaujardin, vidéo tournage sur les brouettes", "beau-jardin"], ["Vidéo de TOURNAGE sur le montage", "jazzduo"],
    ["Tabouret en noyer", "maison-tilleul"], ["Article sur les Porte-Clés ronds", "gravure-minute"], ["Une étagère sous-pente pas chère", "coin-lecture"], ["Cadenas sur le logbook", "carnet-de-bord"], ["Carnet de bord : ajouter la météo", "carnet-de-bord"],
    ["Tirages de vacances pour Malle Voyageur", "photo-nomade"], ["MinuteurBleu : outil chrono", "minuteur-bleu"], ["Le Phare, nouveau niveau", "le-phare"],
    ["Appeler le plombier", null], ["", null], ["Une affichette", null], ["Des lampions hauts", null], ["Détente au soleil", null], ["Le parasol de la terrasse", null], ["Message pour Camille", null],
    ["Une affiche sur une pivoine", null],   // deux projets à égalité (7 lettres chacun) : on ne tranche pas
  ]) assert.equal(c(texte), projet, texte);
  const reveil = PROJETS.map((p) => (p.id === "parasol" ? { ...p, actif: true } : p)); assert.equal(classer("Le parasol de la terrasse", reveil), "parasol");
  assert.equal(PROJETS.filter((p) => p.actif).length, 18); assert.deepEqual(PROJETS.filter((p) => p.actif).slice(-2).map((p) => p.nom), ["Perso", "Nouveau projet"]);
});

test("créer et corriger : projet trouvé seul, choix fait à la main jamais écrasé, texte nettoyé", () => {
  const t = 1e12, i = creer("  Pack domino à 249 $  \r\n\r\n\r\n\r\n suite  ", t); assert.equal(i.texte, "Pack domino à 249 $\n\n suite"); assert.equal(i.projet, "domino-club"); assert.equal(i.par, "mot"); assert.equal(i.source, "clavier");
  assert.equal(creer("   ", t), undefined); assert.equal(creer("x".repeat(5000), t).texte.length, 4000); assert.equal(creer("Dictée", t, { source: "voix" }).source, "voix"); assert.equal(propre(null), "");
  const libre = creer("Une idée libre", t); assert.equal(libre.projet, null); assert.equal(libre.par, null);
  const corrige = geste(libre, "texte", t, { texte: "Une idée pour Papioca" }); assert.equal(corrige.projet, "papioca"); assert.equal(corrige.par, "mot");
  const choisi = geste(i, "projet", t, { projet: "perso" }); assert.deepEqual([choisi.projet, choisi.par], ["perso", "main"]);
  assert.equal(geste(choisi, "texte", t, { texte: "Pack tabouret" }).projet, "perso");   // le choix fait à la main reste
  assert.deepEqual([geste(i, "projet", t, { projet: null }).projet, geste(i, "projet", t, { projet: "inconnu" }).projet, geste(i, "projet", t, { projet: null }).par], [null, null, "main"]);
  assert.equal(appliquer(i, { op: id(), idee: i.id, type: "creer", texte: "doublon", t }, PROJETS), undefined);   // une idée déjà là n'est jamais recréée
});

test("un geste mal formé est refusé", () => {
  const bon = { op: id(), idee: id(), type: "passer", t: 1e12 }; assert.ok(valide(bon)); assert.ok(valide({ ...bon, type: "annuler", cible: id() }));
  for (const g of [null, {}, { ...bon, op: "x" }, { ...bon, idee: "1; DROP TABLE idees" }, { ...bon, type: "vider" }, { ...bon, t: "hier" }, { ...bon, t: NaN }, { ...bon, type: "annuler" }, { ...bon, type: "annuler", cible: "x" }]) assert.ok(!valide(g), JSON.stringify(g));
});
