// Version 5 : la durée d'une tâche, les heures écrites, le calendrier (prochaines fois, chevauchements, heure d'été, minuit),
// Discover qui ne cache plus rien en feuilletant, la page Projets (favori, ordre, suppression sans rien perdre).
import assert from "node:assert/strict";
import test from "node:test";
import { dans, instantLocal, jourLocal, plus } from "../public/app/regles.js";
import { DUREE_AFFICHEE, appliquerTache, casesMois, cotes, creneau, heureDe, heuresUtiles, jourPourHeure, libelleCreneau, libelleDuree, lire, lireDuree, lireHeure, lundiDe, minutesDe, prochainesFois, vueCalendrier } from "../public/app/taches.js";
import { appel, entrer, id, monde, paris } from "./outils.mjs";
const { default: worker } = await import("../src/worker.js");

const envoyer = async (env, c, gestes) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes } }); return [r.status, await r.json()]; };
const etat = async (env, c) => (await (await appel(worker, env, "/api/etat", { cookie: c })).json());
const projet = async (env, c, corps) => { const r = await appel(worker, env, "/api/projet", { cookie: c, json: corps }); return [r.status, await r.json()]; };
const T = paris("2026-12-31T10:36:00+01:00");   // un jeudi
const creer = (plusOp = {}, t = T) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t, ...plusOp }, []);
const modifier = (x, champs, t = T) => appliquerTache(x, { op: id(), sur: x.id, type: "t.modifier", champs, t }, []);

test("durée : facultative, de 5 minutes à 24 heures, jamais sans heure ; annuler la rend", () => {
  assert.equal(creer({ jour: "2027-01-04", heure: "14:00", duree: 60 }).duree, 60); assert.equal(creer({ jour: "2027-01-04", heure: "14:00" }).duree, null);
  for (const faux of [0, 4, -30, 1441, 12.5, "60", null, NaN]) assert.equal(creer({ jour: "2027-01-04", heure: "14:00", duree: faux }).duree, null, String(faux));
  assert.equal(creer({ jour: "2027-01-04", duree: 60 }).duree, null); assert.equal(creer({ duree: 60 }).duree, null);   // pas de durée sans heure
  const x = creer({ jour: "2027-01-04", heure: "14:00", duree: 90 });
  assert.equal(modifier(x, { duree: 30 }).duree, 30); assert.equal(modifier(x, { duree: null }).duree, null); assert.equal(modifier(x, { titre: "Autre" }).duree, 90);
  assert.equal(modifier(x, { heure: null }).duree, null); assert.equal(modifier(x, { jour: null }).duree, null); assert.equal(modifier(x, { heure: "09:00" }).duree, 90);
  const avant = { jour: x.jour, heure: x.heure, duree: 90 }, change = modifier(x, { heure: "16:00", duree: 15 });
  assert.equal(appliquerTache(change, { op: id(), sur: x.id, type: "t.annuler", cible: id(), t: T }, [], avant).duree, 90);
  const ancienne = { ...x }; delete ancienne.duree;   // une tâche d'avant la version 5, sans le champ
  assert.equal(modifier(ancienne, { titre: "Renommée" }).duree, null);
  assert.equal(libelleDuree(15), "15 min"); assert.equal(libelleDuree(60), "1 h"); assert.equal(libelleDuree(90), "1 h 30"); assert.equal(libelleDuree(125), "2 h 05"); assert.equal(libelleDuree(null), "");
  assert.equal(libelleCreneau("14:00", 60), "14:00 à 15:00"); assert.equal(libelleCreneau("09:30", null), "9:30"); assert.equal(libelleCreneau("23:30", 60), "23:30 à 0:30"); assert.equal(libelleCreneau(null, 60), "");
});

test("ajout rapide : « 12h-13h », « de 14h à 15h30 », « 45 min » ; une durée seule reste dans le titre", () => {
  const l = (s) => lire(s, { t: T });
  let r = l("Déjeuner Camille demain 12h-13h"); assert.deepEqual([r.titre, r.jour, r.heure, r.duree], ["Déjeuner Camille", "2027-01-01", "12:00", 60]);
  r = l("Réunion lundi de 14h à 15h30"); assert.deepEqual([r.titre, r.heure, r.duree], ["Réunion", "14:00", 90]);
  r = l("Sport 18h–19h15"); assert.deepEqual([r.titre, r.heure, r.duree], ["Sport", "18:00", 75]);
  r = l("Appel 9:00-9:30 p1"); assert.deepEqual([r.titre, r.heure, r.duree, r.priorite], ["Appel", "09:00", 30, 1]);
  r = l("Courir demain 7h 45 min"); assert.deepEqual([r.titre, r.heure, r.duree], ["Courir", "07:00", 45]);
  r = l("Atelier vendredi à 10h pendant 2h"); assert.deepEqual([r.titre, r.heure, r.duree], ["Atelier", "10:00", 120]);
  r = l("Relire le contrat demain matin 30 minutes"); assert.deepEqual([r.titre, r.heure, r.duree], ["Relire le contrat", "09:00", 30]);
  r = l("Cuire le riz 10 min"); assert.deepEqual([r.titre, r.heure, r.duree], ["Cuire le riz 10 min", null, null]);   // pas d'heure : ce n'est pas une durée de tâche
  r = l("Rendez-vous 15h-14h demain"); assert.equal(r.duree, null); assert.equal(r.heure, "15:00");   // une fin avant le début n'est pas un créneau
  r = l("Fête demain 22h-24h"); assert.deepEqual([r.heure, r.duree], ["22:00", 120]);
  r = l("Appeler Paul demain 9h"); assert.deepEqual([r.titre, r.heure, r.duree], ["Appeler Paul", "09:00", null]);   // comme avant
  const c = l("Déjeuner demain 12h-13h").compris.find((x) => x.genre === "heure"); assert.equal(c.v, "12:00"); assert.equal(c.duree, 60);
  assert.equal(l("Déjeuner demain 12h-13h", ).compris.length, 2);
  assert.equal(lire("Déjeuner demain 12h-13h", { t: T, sauf: new Set([c.cle]) }).heure === "12:00" && lire("Déjeuner demain 12h-13h", { t: T, sauf: new Set([c.cle]) }).duree === 60, false);   // refusé d'un toucher : plus de créneau
});

test("heure tapée au clavier : « 14h30 », « 1430 », « 9 » ; tâche sans date qui reçoit une heure", () => {
  for (const [dit, lu] of [["14h30", "14:30"], ["14:30", "14:30"], ["1430", "14:30"], ["930", "09:30"], ["9", "09:00"], ["9h", "09:00"], ["09", "09:00"], ["14 30", "14:30"], ["14.30", "14:30"], ["0h15", "00:15"], ["23h59", "23:59"], [" 7H05 ", "07:05"], ["midi", "12:00"], ["minuit", "00:00"], ["9h5", "09:05"], ["18 heures", "18:00"]]) assert.equal(lireHeure(dit), lu, dit);
  for (const faux of ["", "24", "25h", "1260", "9h60", "abc", "14h30m", "12345", "-3"]) assert.equal(lireHeure(faux), null, faux);
  assert.equal(jourPourHeure("14:00", T), "2026-12-31"); assert.equal(jourPourHeure("09:00", T), "2027-01-01"); assert.equal(jourPourHeure("10:36", T), "2027-01-01"); assert.equal(jourPourHeure("10:37", T), "2026-12-31");
  // Les heures en un toucher : toujours 9:00, 12:00, 14:00, 18:00 ; pour aujourd'hui, la prochaine demi-heure en plus.
  assert.deepEqual(heuresUtiles("2026-12-31", T), ["09:00", "11:00", "12:00", "14:00", "18:00"]); assert.deepEqual(heuresUtiles("2027-01-02", T), ["09:00", "12:00", "14:00", "18:00"]);
  assert.deepEqual(heuresUtiles("2026-12-31", paris("2026-12-31T13:40:00+01:00")), ["09:00", "12:00", "14:00", "18:00"]); assert.deepEqual(heuresUtiles("2026-12-31", paris("2026-12-31T23:40:00+01:00")), ["09:00", "12:00", "14:00", "18:00"]);
  assert.deepEqual(heuresUtiles("2026-12-31", paris("2026-12-31T08:10:00+01:00")), ["08:30", "09:00", "12:00", "14:00", "18:00"]);
  for (const [texte, mn] of [["45", 45], ["45 min", 45], ["90mn", 90], ["1h30", 90], ["1 h 30", 90], ["2h", 120], ["2 heures", 120], ["1,5 h", 90], ["0.5h", 30], ["5", 5], ["24h", 1440]]) assert.equal(lireDuree(texte), mn, texte);
  for (const faux of ["", "3", "abc", "25h", "1441", "1h75x", "-30"]) assert.equal(lireDuree(faux), null, faux);
  assert.equal(minutesDe("14:30"), 870); assert.equal(heureDe(870), "14:30"); assert.equal(heureDe(1440 + 30), "00:30");
});

test("calendrier : prochaines fois d'une tâche répétée, atténuées, jamais pour « après coche »", () => {
  const sport = creer({ titre: "Sport", jour: "2026-12-31", heure: "18:00", duree: 60, repete: { u: "s", n: 1, js: [1, 4, 6] } });
  assert.deepEqual(prochainesFois(sport, "2026-12-28", "2027-01-10"), ["2027-01-02", "2027-01-04", "2027-01-07", "2027-01-09"]);
  assert.deepEqual(prochainesFois(sport, "2027-01-04", "2027-01-05"), ["2027-01-04"]); assert.deepEqual(prochainesFois(sport, "2026-12-01", "2026-12-30"), []);
  assert.deepEqual(prochainesFois(creer({ jour: "2027-01-31", repete: { u: "m", n: 1 } }), "2027-02-01", "2027-04-30"), ["2027-02-28", "2027-03-28", "2027-04-28"]);   // comme en cochant : sans jour du mois écrit, la suite part de la dernière date
  assert.deepEqual(prochainesFois(creer({ jour: "2026-12-31", repete: { u: "j", n: 1, coche: true } }), "2026-12-28", "2027-01-10"), []);
  assert.deepEqual(prochainesFois(creer({ jour: "2026-12-31" }), "2026-12-28", "2027-01-10"), []);
  assert.equal(prochainesFois(creer({ jour: "2026-12-31", repete: { u: "j", n: 1 } }), "2027-01-01", "2028-12-31").length, 62);   // bornée
  const faite = appliquerTache(creer({ titre: "Envoyée", jour: "2026-12-30", heure: "15:00" }), { op: id(), sur: "x", type: "t.cocher", t: T }, []);
  const sansDate = appliquerTache(creer({ titre: "Sans date" }), { op: id(), sur: "x", type: "t.cocher", t: T }, []);
  const toutes = [sport, creer({ titre: "Journée", jour: "2026-12-31" }), creer({ titre: "Tôt", jour: "2026-12-31", heure: "09:00" }), faite, sansDate, creer({ titre: "Ailleurs", jour: "2027-02-01" }), creer({ titre: "Jamais" })];
  let v = vueCalendrier(toutes, "2026-12-28", "2027-01-03");
  assert.deepEqual(v.get("2026-12-31").map((x) => x.t.titre), ["Tôt", "Sport", "Journée"]); assert.deepEqual(v.get("2027-01-02").map((x) => [x.t.titre, !!x.fois]), [["Sport", true]]);
  assert.equal(v.has("2026-12-30"), false); assert.equal(v.has("2027-02-01"), false); assert.equal([...v.values()].flat().some((x) => x.t.titre === "Jamais"), false);
  v = vueCalendrier(toutes, "2026-12-28", "2027-01-03", { faites: true });
  assert.deepEqual(v.get("2026-12-30").map((x) => [x.t.titre, x.faite]), [["Envoyée", true]]); assert.ok(v.get("2026-12-31").some((x) => x.t.titre === "Sans date" && x.faite));
});

test("calendrier : les tâches qui se chevauchent se mettent côte à côte", () => {
  const c = (l) => cotes(l.map(([debut, fin]) => ({ debut, fin }))).map((x) => `${x.x}/${x.sur}`);
  assert.deepEqual(c([[540, 600]]), ["0/1"]); assert.deepEqual(c([]), []);
  assert.deepEqual(c([[840, 900], [840, 870]]), ["0/2", "1/2"]);
  assert.deepEqual(c([[540, 600], [600, 660]]), ["0/1", "0/1"]);   // bout à bout : pas de chevauchement
  assert.deepEqual(c([[540, 660], [570, 600], [600, 630], [700, 760]]), ["0/2", "1/2", "1/2", "0/1"]);
  assert.deepEqual(c([[600, 700], [540, 720], [610, 620], [710, 730]]), ["1/3", "0/3", "2/3", "1/3"]);
  assert.deepEqual(creneau({ heure: "14:00", duree: 60 }), { debut: 840, fin: 900 }); assert.deepEqual(creneau({ heure: "14:00", duree: null }), { debut: 840, fin: 840 + DUREE_AFFICHEE });
  assert.deepEqual(creneau({ heure: "09:00", duree: 5 }), { debut: 540, fin: 555 });   // jamais moins d'un quart d'heure à l'écran
});

test("calendrier : minuit et le passage à l'heure d'été ne déplacent rien", () => {
  assert.deepEqual(creneau({ heure: "23:30", duree: 120 }), { debut: 1410, fin: 1440 }); assert.deepEqual(creneau({ heure: "23:50", duree: null }), { debut: 1425, fin: 1440 }); assert.deepEqual(creneau({ heure: "00:00", duree: 30 }), { debut: 0, fin: 30 });
  // Dimanche 28 mars 2027 : à 2 h, il est 3 h. Une tâche garde son jour et son heure écrits ; la semaine garde ses sept jours.
  const ete = creer({ titre: "Changement d'heure", jour: "2027-03-28", heure: "02:30", duree: 60 }), soir = creer({ titre: "La veille", jour: "2027-03-27", heure: "23:30", duree: 60 }), chaque = creer({ titre: "Chaque jour", jour: "2027-03-26", heure: "08:00", repete: { u: "j", n: 1 } });
  const v = vueCalendrier([ete, soir, chaque], lundiDe("2027-03-28"), plus(lundiDe("2027-03-28"), 6));
  assert.equal(lundiDe("2027-03-28"), "2027-03-22"); assert.deepEqual(v.get("2027-03-28").map((x) => [x.t.titre, x.t.heure]), [["Changement d'heure", "02:30"], ["Chaque jour", "08:00"]]); assert.deepEqual(creneau(ete), { debut: 150, fin: 210 });
  assert.deepEqual(prochainesFois(chaque, "2027-03-27", "2027-03-29"), ["2027-03-27", "2027-03-28", "2027-03-29"]);
  assert.equal(v.get("2027-03-27").find((x) => x.t.titre === "La veille").jour, "2027-03-27"); assert.equal(instantLocal("2027-03-28", "03:30") - instantLocal("2027-03-28", "01:30"), 3600e3);   // l'heure qui manque
  assert.equal(modifier(ete, { heure: "03:00" }).jour, "2027-03-28"); assert.equal(jourLocal(instantLocal("2027-10-31", "02:30")), "2027-10-31");   // retour à l'heure d'hiver
  assert.equal(jourPourHeure("00:10", paris("2027-03-27T23:50:00+01:00")), "2027-03-28"); assert.equal(jourPourHeure("23:55", paris("2027-03-27T23:50:00+01:00")), "2027-03-27");
  const cases = casesMois("2027-03"); assert.equal(cases[0], "2027-03-01"); assert.equal(cases.length, 35); assert.equal(cases.at(-1), "2027-04-04");
  assert.equal(casesMois("2027-02").length, 28); assert.equal(casesMois("2027-05")[0], "2027-04-26"); assert.equal(casesMois("2027-05").length, 42); assert.equal(casesMois("2026-12")[0], "2026-11-30");
});

test("serveur : la durée est gardée, rendue, exportée ; un téléphone d'avant qui modifie la tâche ne l'efface pas", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), sur = id();
  let [s, r] = await envoyer(env, c, [{ op: id(), sur, type: "t.creer", titre: "Déjeuner", jour: "2027-01-04", heure: "12:00", duree: 60, t }]); assert.equal(s, 200); assert.equal(r.taches[0].duree, 60);
  assert.equal((await etat(env, c)).taches[0].duree, 60);
  [s, r] = await envoyer(env, c, [{ op: id(), sur, type: "t.modifier", champs: { titre: "Déjeuner avec Camille", heure: "12:30" }, t: t + 1 }]); assert.equal(r.taches[0].duree, 60);   // l'ancienne app n'envoie jamais « duree »
  const change = { op: id(), sur, type: "t.modifier", champs: { duree: 90 }, t: t + 2 }; [s, r] = await envoyer(env, c, [change]); assert.equal(r.taches[0].duree, 90);
  [s, r] = await envoyer(env, c, [{ op: id(), sur, type: "t.annuler", cible: change.op, t: t + 3 }]); assert.equal(r.taches[0].duree, 60);
  [s, r] = await envoyer(env, c, [{ op: id(), sur: id(), type: "t.creer", titre: "Sans durée", jour: "2027-01-04", heure: "09:00", t }]); assert.equal(r.taches[0].duree, null);
  const j = JSON.parse(await (await appel(worker, env, "/api/export?format=json", { cookie: c })).text()); assert.equal(j.version, 5); assert.equal(j.taches.find((x) => x.id === sur).duree, 60);
  assert.match(await (await appel(worker, env, "/api/export", { cookie: c })).text(), /Déjeuner avec Camille · 04\/01\/2027 12:30 \(1 h\)/);
});

test("serveur : « Passer » venu d'un téléphone resté en arrière est reçu et ne cache plus rien ; « revoir » rend visible", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), idee = id();
  await envoyer(env, c, [{ op: id(), idee, type: "creer", texte: "Une idée feuilletée", t }]); const depart = (await etat(env, c)).idees[0];
  const vieux = [{ op: id(), idee, type: "passer", t: t + 1000 }, { op: id(), idee, type: "passer", t: t + 2000 }];
  let [s, r] = await envoyer(env, c, vieux); assert.equal(s, 200); assert.deepEqual(r.fait, vieux.map((g) => g.op)); assert.deepEqual(r.refus, []); assert.deepEqual(r.idees[0], depart);
  assert.deepEqual((await etat(env, c)).idees[0], depart); assert.equal(env.BASE.lignes("journal").filter((l) => l.type === "passer" && l.avant === null).length, 2);
  [s, r] = await envoyer(env, c, [{ op: id(), idee, type: "annuler", cible: vieux[0].op, t: t + 3000 }]); assert.deepEqual(r.idees[0], depart);   // l'ancienne app « annule » son Passer : rien à défaire
  const tard = { op: id(), idee, type: "delai", n: 14, t: t + 4000 }; [s, r] = await envoyer(env, c, [tard]); assert.equal(r.idees[0].attend, dans(t + 4000, 14));
  [s, r] = await envoyer(env, c, [{ op: id(), idee, type: "passer", t: t + 5000 }]); assert.equal(r.idees[0].attend, dans(t + 4000, 14));   // ne touche pas non plus à un « Plus tard » choisi
  const revoir = { op: id(), idee, type: "revoir", t: t + 6000 }; [s, r] = await envoyer(env, c, [revoir]); assert.equal(r.idees[0].attend, t + 6000); assert.equal(r.idees[0].texte, depart.texte);
  [s, r] = await envoyer(env, c, [revoir, { op: id(), idee, type: "revoir", t: t + 7000 }]); assert.equal(r.idees[0].attend, t + 6000);   // déjà visible : rien ne bouge
  [s, r] = await envoyer(env, c, [{ op: id(), idee, type: "annuler", cible: revoir.op, t: t + 8000 }]); assert.equal(r.idees[0].attend, dans(t + 4000, 14));
});

test("serveur : projets en favori, rangés à la main, mis en sommeil, supprimés sans perdre ni tâche ni idée", async () => {
  const env = monde(), c = await entrer(worker, env), t = Date.now(), tache = id(), fille = id(), idee = id(), section = id();
  let [s, r] = await projet(env, c, { nom: "ESSAI Atelier", mots: ["atelier-essai"] }); assert.equal(s, 200); const atelier = r.projets.find((p) => p.nom === "ESSAI Atelier"); assert.equal(atelier.favori, false);
  [s, r] = await projet(env, c, { nom: "ESSAI Sous-atelier", mots: [], parent: atelier.id }); const sous = r.projets.find((p) => p.nom === "ESSAI Sous-atelier"); assert.equal(sous.parent, atelier.id);
  await envoyer(env, c, [{ op: id(), sur: section, type: "s.poser", projet: atelier.id, nom: "ESSAI Section", t }, { op: id(), sur: tache, type: "t.creer", titre: "ESSAI Poncer", projet: atelier.id, section, t }, { op: id(), sur: fille, type: "t.creer", titre: "ESSAI Vernir", projet: sous.id, t }, { op: id(), idee, type: "creer", texte: "ESSAI idée pour l'atelier-essai", t }]);
  let d = await etat(env, c); assert.equal(d.idees[0].projet, atelier.id); assert.equal(d.taches.find((x) => x.id === tache).section, section);
  [s, r] = await projet(env, c, { id: atelier.id, favori: true }); assert.equal(s, 200); assert.equal(r.projets.find((p) => p.id === atelier.id).favori, true); assert.equal(r.projets.find((p) => p.id === atelier.id).nom, "ESSAI Atelier");
  [s, r] = await projet(env, c, { id: atelier.id, nom: "ESSAI Atelier bois", mots: ["atelier-essai"], actif: true, parent: null }); assert.equal(r.projets.find((p) => p.id === atelier.id).favori, true);   // la fiche (ou une ancienne app) n'envoie pas « favori » : il reste
  [s, r] = await projet(env, c, { id: atelier.id, actif: false }); assert.deepEqual([r.projets.find((p) => p.id === atelier.id).actif, r.projets.find((p) => p.id === atelier.id).favori], [false, true]);
  [s, r] = await projet(env, c, { id: atelier.id, actif: true, favori: false }); assert.deepEqual([r.projets.find((p) => p.id === atelier.id).actif, r.projets.find((p) => p.id === atelier.id).favori], [true, false]);
  [s] = await projet(env, c, { id: atelier.id }); assert.equal(s, 400); [s] = await projet(env, c, { id: "nexiste-pas", favori: true }); assert.equal(s, 400); [s] = await projet(env, c, { id: "nexiste-pas", supprimer: true }); assert.equal(s, 400);
  // rangés à la main : les cités d'abord, dans l'ordre donné ; les autres gardent leur ordre, à la suite
  const avant = (await etat(env, c)).projets.map((p) => p.id);
  [s, r] = await projet(env, c, { ordre: [atelier.id, "perso", "nexiste-pas", "perso", 12] }); assert.equal(s, 200);
  assert.deepEqual(r.projets.map((p) => p.id), [atelier.id, "perso", ...avant.filter((x) => x !== atelier.id && x !== "perso")]); assert.deepEqual(r.projets.map((p) => p.ordre), r.projets.map((_, k) => k + 1));
  // supprimé : les tâches vont dans la boîte de réception, l'idée reste sans projet, le sous-projet remonte, rien n'est perdu
  const compte = () => [env.BASE.lignes("taches").length, env.BASE.lignes("idees").length], n = compte();
  [s, r] = await projet(env, c, { id: atelier.id, supprimer: true }); assert.equal(s, 200); assert.equal(r.projets.some((p) => p.id === atelier.id), false); assert.equal(r.projets.find((p) => p.id === sous.id).parent, null);
  d = await etat(env, c); assert.deepEqual(compte(), n); assert.equal(d.projets.length, 26);
  const x = d.taches.find((y) => y.id === tache); assert.deepEqual([x.titre, x.projet, x.section, x.etat], ["ESSAI Poncer", null, null, "active"]); assert.equal(d.taches.find((y) => y.id === fille).projet, sous.id);
  assert.deepEqual([d.idees[0].texte, d.idees[0].projet, d.idees[0].etat], ["ESSAI idée pour l'atelier-essai", null, "active"]); assert.equal(d.sections.length, 0); assert.ok(!env.BASE.photo().includes("ESSAI Section"));
  [s] = await projet(env, c, { id: atelier.id, supprimer: true }); assert.equal(s, 400);
  [s, r] = await envoyer(env, c, [{ op: id(), sur: tache, type: "t.modifier", champs: { projet: atelier.id }, t: t + 9 }]); assert.equal(r.taches[0].projet, null);   // un geste tardif vers le projet disparu : boîte de réception
});
