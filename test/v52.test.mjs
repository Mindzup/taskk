// Version 5.2 : les étiquettes proposées, une idée découpée en titre et description, les tâches terminées du jour, remettre à faire une tâche répétée.
import assert from "node:assert/strict";
import test from "node:test";
import { instantLocal, jourLocal, plus } from "../public/app/regles.js";
import { appliquerTache, etiquetteConnue, faitesDuJour, proposerEtiquettes, titreEtNote, vueAujourdhui } from "../public/app/taches.js";
import { appel, entrer, id, monde, paris } from "./outils.mjs";
const { default: worker } = await import("../src/worker.js");
const T = paris("2027-01-13T10:00:00+01:00"), AUJ = "2027-01-13";
const creer = (o = {}, t = T) => appliquerTache(null, { op: id(), sur: id(), type: "t.creer", titre: "Une tâche", t, ...o }, []);
const geste = (x, type, t = T, o = {}, avant) => appliquerTache(x, { op: id(), sur: x.id, type, t, ...o }, [], avant);
const le = (jour, heure = "10:00") => instantLocal(jour, heure);
const avec = (...l) => l.map((e) => creer({ etiquettes: [].concat(e) }));

test("étiquettes proposées : celles qui commencent, puis celles qui contiennent, les plus utilisées en tête", () => {
  const l = avec("tel", "tel", "tel", "atelier", "atelier", "atelier", "atelier", "télévision", "client-vip", "client-vip", "été"), p = (q, o) => proposerEtiquettes(l, q, o);
  assert.deepEqual(p("").liste, ["atelier", "tel", "client-vip", "télévision", "été"].slice(0, 5).sort((a, b) => p("").liste.indexOf(a) - p("").liste.indexOf(b))); assert.deepEqual(p("").liste.slice(0, 3), ["atelier", "tel", "client-vip"]); assert.equal(p("").neuve, "");
  assert.deepEqual(p("te").liste.slice(0, 3), ["tel", "télévision", "atelier"]); assert.equal(p("te").neuve, "te"); assert.equal(p("te").exacte, false);
  assert.deepEqual(p("VIP").liste, ["client-vip"], "contient, sans majuscule"); assert.deepEqual(p("ETE").liste, ["été"], "sans accent"); assert.equal(p("ETE").neuve, "", "« ETE » existe déjà : jamais de doublon");
  assert.deepEqual([p("Tel").neuve, p("Tel").exacte], ["", true]); assert.equal(p("@tél").neuve, "");
  assert.deepEqual(p("", { posees: ["tel", "atelier"] }).liste[0], "client-vip", "celles déjà posées ne sont plus proposées"); assert.deepEqual([p("tel", { posees: ["tel"] }).neuve, p("tel", { posees: ["tel"] }).liste.includes("tel")], ["", false]);
  assert.deepEqual([p("tel", { plusLongues: true }).liste, p("tel", { plusLongues: true }).exacte], [["télévision"], true], "écrite en entier : seulement celles qui la prolongent"); assert.deepEqual(p("Été", { plusLongues: true }).liste, []);
  assert.equal(p("", { max: 2 }).liste.length, 2); assert.equal(p("Zoo du parc").liste.length, 0); assert.equal(p("Zoo du parc").neuve, etiquetteConnue([], "Zoo du parc"));
  assert.equal(p(" ").neuve, ""); assert.equal(p("@").neuve, ""); assert.deepEqual(proposerEtiquettes([], "").liste, []);
  assert.equal(proposerEtiquettes(new Map(l.map((t) => [t.id, t])), "te").liste[0], "tel", "la Map du téléphone aussi");
});
test("une étiquette écrite autrement reprend celle qui existe", () => {
  const l = avec("tel", "client-vip", "été"); assert.equal(etiquetteConnue(l, "TÉL"), "tel"); assert.equal(etiquetteConnue(l, "@Client VIP"), "client-vip"); assert.equal(etiquetteConnue(l, "ete"), "été"); assert.equal(etiquetteConnue(l, "Neuve"), "neuve"); assert.equal(etiquetteConnue(l, "  "), "");
});
test("idée → tâche : première phrase en titre, le reste en description, aucun mot perdu", () => {
  const mots = (s) => s.replace(/…/g, " ").match(/[\p{L}\p{N}]+/gu) || [];
  const cas = ["Appeler le comptable", "Refaire la page. Mettre en haut les trois questions. Garder le quiz.", "Titre\nLa suite\nEncore", "Une phrase sans fin ".repeat(20), "Tester un coffret à 89 $ ! Et un autre ?", "M. Dupont rappelle", "https://exemple.fr/une/adresse/tres/longue", "Voir 3.5 % de marge", "a".repeat(400)];
  for (const texte of cas) { const [titre, note] = titreEtNote(texte); assert.ok(titre && titre.length <= 141, titre); if (note !== texte.trim()) assert.equal([...mots(titre), ...mots(note)].join(""), mots(texte).join(""), texte.slice(0, 40)); else assert.deepEqual(mots(note), mots(texte)); }
  assert.deepEqual(titreEtNote("Appeler le comptable"), ["Appeler le comptable", ""]); assert.deepEqual(titreEtNote("Titre\nLa suite"), ["Titre", "La suite"]);
});
test("terminées du jour : tâches et répétées faites aujourd'hui, compte égal aux points", () => {
  const simple = geste(creer({ jour: AUJ }), "t.cocher"), hier = geste(creer({ jour: AUJ }), "t.cocher", le("2027-01-12")), sansDate = geste(creer(), "t.cocher"), rep = geste(creer({ jour: AUJ, repete: { u: "j", n: 1 } }), "t.cocher"), reste = creer({ jour: AUJ });
  const l = [simple, hier, sansDate, rep, reste]; assert.deepEqual(faitesDuJour(l, T).map((t) => t.id).sort(), [simple.id, sansDate.id, rep.id].sort());
  assert.equal(faitesDuJour(l, le("2027-01-14", "00:01")).length, 0, "minuit à Paris : la liste repart de zéro"); assert.equal(vueAujourdhui(l, T).jour.length, 1);
});
test("remettre à faire une tâche répétée : elle revient à sa date d'avant", () => {
  const x = creer({ jour: AUJ, heure: "08:30", repete: { u: "s", n: 1 }, rj: 3 }), f = geste(x, "t.cocher"); assert.equal(f.jour, "2027-01-20"); assert.deepEqual(f.prec, { jour: AUJ, faite: null, rj: 3 });
  const r = geste(f, "t.decocher"); assert.deepEqual([r.jour, r.heure, r.fois, r.faite, r.rj, r.prec, r.etat], [AUJ, "08:30", 0, null, 3, null, "active"]);
  assert.equal(geste(x, "t.decocher"), undefined, "jamais cochée : rien à remettre");
  const vieux = { ...f, prec: null }; assert.deepEqual([geste(vieux, "t.decocher").jour, geste(vieux, "t.decocher").fois], [AUJ, 0], "cochée par une version d'avant, sans la date gardée : elle revient à aujourd'hui");
  const deux = geste(f, "t.cocher", le("2027-01-20")), un = geste(deux, "t.decocher", le("2027-01-20", "11:00")); assert.deepEqual([un.jour, un.fois], ["2027-01-20", 1]);
});
test("serveur : la date d'avant voyage et se garde ; un téléphone d'avant n'est pas gêné", async () => {
  const env = monde(), c = await entrer(worker, env), a = id(), t = Date.now(), auj = jourLocal(t), envoyer = async (g) => { const r = await appel(worker, env, "/api/gestes", { cookie: c, json: { gestes: g } }); return [r.status, await r.json()]; };
  let [s, d] = await envoyer([{ op: id(), sur: a, type: "t.creer", titre: "Arroser", jour: auj, repete: { u: "j", n: 2 }, t }, { op: id(), sur: a, type: "t.cocher", t: t + 1 }]); assert.equal(s, 200); assert.deepEqual(d.refus, []);
  let e = await (await appel(worker, env, "/api/etat", { cookie: c })).json(); assert.equal(e.taches[0].jour, plus(auj, 2)); assert.equal(e.taches[0].prec.jour, auj);
  const g = { op: id(), sur: a, type: "t.decocher", t: t + 2 }; [s, d] = await envoyer([g]); assert.equal(d.taches[0].jour, auj); assert.equal(d.taches[0].fois, 0); const photo = env.BASE.photo(); await envoyer([g]); assert.equal(env.BASE.photo(), photo, "renvoyé : rien ne bouge");
  [s, d] = await envoyer([{ op: id(), sur: a, type: "t.annuler", cible: g.op, t: t + 3 }]); assert.equal(d.taches[0].jour, plus(auj, 2), "annuler la remise : de nouveau terminée"); assert.equal(d.taches[0].fois, 1);
  assert.equal(JSON.parse(await (await appel(worker, env, "/api/export?format=json", { cookie: c })).text()).taches.length, 1);
});
