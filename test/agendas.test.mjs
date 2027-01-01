// Google Agenda en lecture seule : lire le format iCal (journées entières, plusieurs jours, répétitions, exceptions, fuseaux), puis le
// serveur : l'adresse secrète n'en sort jamais, il ne lit que Google, et il ne fait que passer le fichier.
import assert from "node:assert/strict";
import test from "node:test";
import { appel, entrer, id, monde } from "./outils.mjs";
import { AGENDAS, AGENDA_MAX, lecteurIcal, lireIcal, rdvDuJour } from "../public/app/ical.js";
import { avecFuseau } from "../public/app/fuseau.js";
import { adresseAgenda } from "../src/agendas.js";
const { default: worker } = await import("../src/worker.js");
const T = Date.parse("2027-01-15T10:00:00Z"), cal = (...l) => ["BEGIN:VCALENDAR", "PRODID:-//Google Inc//Google Calendar 70.9054//EN", "VERSION:2.0", "X-WR-CALNAME:Essai", "X-WR-TIMEZONE:Europe/Paris", ...l, "END:VCALENDAR", ""].join("\r\n");
const ev = (o) => ["BEGIN:VEVENT", ...(Array.isArray(o) ? o : Object.entries(o).map(([k, v]) => `${k}${/^[;:]/.test(v) ? "" : ":"}${v}`)), "END:VEVENT"].join("\r\n");
const voir = (texte, du, au, f = "Europe/Paris") => avecFuseau(f, () => [...rdvDuJour([{ id: "a", rdv: lireIcal(texte, T).rdv }], du, au)].sort(([a], [b]) => a.localeCompare(b)).flatMap(([j, l]) => l.map((v) => `${j.slice(5)} ${v.entier ? `jour ${v.k}/${v.sur}` : `${v.heure}+${v.fin - v.debut}`} ${v.r.t}`)));
const P = (s) => `;TZID=Europe/Paris:${s}`;

test("un rendez-vous, une journée entière, plusieurs jours, une nuit", () => {
  const c = cal(ev({ UID: "1", DTSTART: P("20270115T143000"), DTEND: P("20270115T153000"), SUMMARY: "Dentiste" }), ev({ UID: "2", DTSTART: ";VALUE=DATE:20270115", DTEND: ";VALUE=DATE:20270116", SUMMARY: "Férié" }), ev({ UID: "3", DTSTART: ";VALUE=DATE:20270114", DTEND: ";VALUE=DATE:20270118", SUMMARY: "Salon" }),
    ev({ UID: "4", DTSTART: "20270115T220000Z", DTEND: "20270116T013000Z", SUMMARY: "Nuit" }), ev({ UID: "5", DTSTART: P("20270116T100000"), DTEND: P("20270118T090000"), SUMMARY: "Séminaire" }), ev({ UID: "6", DTSTART: P("20270115T080000"), SUMMARY: "Sans fin" }), ev({ UID: "7", DTSTART: P("20270115T200000"), DTEND: P("20270116T000000"), SUMMARY: "Soirée" }));
  assert.deepEqual(voir(c, "2027-01-15", "2027-01-16"), ["01-15 jour 1/1 Férié", "01-15 jour 2/4 Salon", "01-15 08:00+0 Sans fin", "01-15 14:30+60 Dentiste", "01-15 20:00+240 Soirée", "01-15 23:00+60 Nuit", "01-16 jour 3/4 Salon", "01-16 jour 1/3 Séminaire", "01-16 00:00+150 Nuit"]);
  assert.deepEqual(voir(c, "2027-01-19", "2027-01-20"), []);
});
test("le texte : lignes repliées, accents, signes, HTML, sans titre ; les rappels de Google sont laissés de côté", () => {
  const long = "Réunion « été » ; " + "é".repeat(60), c = cal(["BEGIN:VEVENT", "UID:1", `DTSTART${P("20270115T090000")}`, "DURATION:PT1H30M", "SUMMARY:" + long.slice(0, 30).replace(";", "\\;"), " " + long.slice(30), "LOCATION:1\\, rue du Lac\\nParis", "DESCRIPTION:<b>Ordre</b><br>1 &amp; 2 <a href=\"https://exemple.fr/a\">plan</a>", "X-GOOGLE-CONFERENCE:https://meet.google.com/abc", "BEGIN:VALARM", "DESCRIPTION:This is an event reminder", "SUMMARY:non", "END:VALARM", "END:VEVENT"].join("\r\n"), ev({ UID: "2", DTSTART: P("20270115T110000") }));
  const [a, b] = lireIcal(c, T).rdv; assert.equal(a.t, long); assert.equal(a.l, "1, rue du Lac\nParis"); assert.equal(a.d, "Ordre\n1 & 2 plan https://exemple.fr/a"); assert.equal(a.n, 90); assert.equal(a.v, "https://meet.google.com/abc"); assert.equal(b.t, "Sans titre");
  // Coupé n'importe où, le fichier se lit pareil.
  for (const pas of [1, 7, 64]) { const l = lecteurIcal(T); for (let k = 0; k < c.length; k += pas) l.ajouter(c.slice(k, k + pas)); assert.deepEqual(l.finir(), lireIcal(c, T)); }
});
test("répétitions : dates annulées, déplacées, fin par date ou par nombre, ajoutées", () => {
  const serie = (o) => ({ UID: "s", DTSTART: P("20270104T090000"), DTEND: P("20270104T093000"), SUMMARY: "Point", ...o });
  const c = cal(ev(serie({ RRULE: "FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270127T080000Z", EXDATE: P("20270111T090000") })), ev({ UID: "s", "RECURRENCE-ID": P("20270113T090000"), DTSTART: P("20270114T160000"), DTEND: P("20270114T170000"), SUMMARY: "Point déplacé" }), ev({ UID: "s", "RECURRENCE-ID": P("20270120T090000"), DTSTART: P("20270120T090000"), DTEND: P("20270120T093000"), STATUS: "CANCELLED", SUMMARY: "Point" }));
  assert.deepEqual(voir(c, "2027-01-01", "2027-02-28"), ["01-04 09:00+30 Point", "01-06 09:00+30 Point", "01-14 16:00+60 Point déplacé", "01-18 09:00+30 Point", "01-25 09:00+30 Point", "01-27 09:00+30 Point"]);
  assert.deepEqual(voir(cal(ev(serie({ RRULE: "FREQ=DAILY;COUNT=3", RDATE: P("20270120T100000") }))), "2027-01-01", "2027-02-28"), ["01-04 09:00+30 Point", "01-05 09:00+30 Point", "01-06 09:00+30 Point", "01-20 10:00+30 Point"]);
  assert.deepEqual(voir(cal(ev({ UID: "j", DTSTART: ";VALUE=DATE:20200229", DTEND: ";VALUE=DATE:20200301", RRULE: "FREQ=YEARLY", SUMMARY: "Anniversaire" })), "2027-01-01", "2028-12-31"), ["02-29 jour 1/1 Anniversaire"]);
  assert.deepEqual(voir(cal(ev({ UID: "j", DTSTART: ";VALUE=DATE:20270104", DTEND: ";VALUE=DATE:20270106", RRULE: "FREQ=WEEKLY", EXDATE: ";VALUE=DATE:20270111", SUMMARY: "Garde" })), "2027-01-05", "2027-01-19"), ["01-05 jour 2/2 Garde", "01-18 jour 1/2 Garde", "01-19 jour 2/2 Garde"]);
  assert.deepEqual(voir(cal(ev(serie({ RRULE: "FREQ=MONTHLY;BYDAY=-1FR", DTSTART: P("20270129T090000"), DTEND: P("20270129T100000") }))), "2027-02-01", "2027-04-30"), ["02-26 09:00+60 Point", "03-26 09:00+60 Point", "04-30 09:00+60 Point"]);
  assert.deepEqual(voir(cal(ev(serie({ RRULE: "FREQ=HOURLY" }))), "2027-01-01", "2027-02-28"), ["01-04 09:00+30 Point"], "une règle inconnue : la première fois seulement");
  assert.deepEqual(voir(cal(ev(serie({ SEQUENCE: "1", SUMMARY: "Ancien" })), ev(serie({ SEQUENCE: "3", SUMMARY: "Nouveau" }))), "2027-01-01", "2027-02-28"), ["01-04 09:00+30 Nouveau"]);
});
test("fuseaux et changements d'heure : chacun garde l'heure de son fuseau, montrée à celle du compte", () => {
  const ny = cal(ev({ UID: "n", DTSTART: ";TZID=America/New_York:20270301T100000", DTEND: ";TZID=America/New_York:20270301T110000", RRULE: "FREQ=WEEKLY", SUMMARY: "Appel" }));
  assert.deepEqual(voir(ny, "2027-03-01", "2027-04-06"), ["03-01 16:00+60 Appel", "03-08 16:00+60 Appel", "03-15 15:00+60 Appel", "03-22 15:00+60 Appel", "03-29 16:00+60 Appel", "04-05 16:00+60 Appel"], "trois semaines par an, New York n'est qu'à cinq heures de Paris");
  assert.deepEqual(voir(ny, "2027-03-01", "2027-03-03", "Asia/Tokyo"), ["03-02 00:00+60 Appel"]); assert.deepEqual(voir(cal(ev({ UID: "p", DTSTART: P("20270327T093000"), DTEND: P("20270327T103000"), RRULE: "FREQ=DAILY;COUNT=3", SUMMARY: "Paris" })), "2027-03-26", "2027-03-31"), ["03-27 09:30+60 Paris", "03-28 09:30+60 Paris", "03-29 09:30+60 Paris"]);
  assert.deepEqual(voir(cal(ev({ UID: "f", DTSTART: "20270115T090000", DTEND: "20270115T100000", SUMMARY: "Flottant" })), "2027-01-15", "2027-01-15", "Asia/Dubai"), ["01-15 09:00+60 Flottant"]);
  assert.deepEqual(voir(cal(ev({ UID: "v", DTSTART: P("20270115T100000"), DTEND: ";TZID=America/New_York:20270115T123000", SUMMARY: "Vol" })), "2027-01-15", "2027-01-15"), ["01-15 10:00+510 Vol"]);
  const outlook = cal("BEGIN:VTIMEZONE\r\nTZID:Romance Standard Time\r\nBEGIN:STANDARD\r\nDTSTART:16010101T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nRRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nRRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE", ev({ UID: "o", DTSTART: ";TZID=Romance Standard Time:20270715T090000", DTEND: ";TZID=Romance Standard Time:20270715T100000", SUMMARY: "Outlook" }));
  assert.deepEqual(voir(outlook, "2027-07-15", "2027-07-15", "UTC"), ["07-15 07:00+60 Outlook"]);
});
test("ce qui n'est pas un agenda entier est refusé ; les invitations déclinées et le passé lointain ne se gardent pas", () => {
  assert.equal(lireIcal("<html>non</html>", T), null); assert.equal(lireIcal(cal(ev({ UID: "1", DTSTART: P("20270115T090000") })).replace("END:VCALENDAR", ""), T), null); assert.deepEqual(lireIcal(cal(), T), { nom: "Essai", rdv: [] });
  const c = cal(ev(["UID:1", `DTSTART${P("20270115T090000")}`, "ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=DECLINED;CN=Moi:mailto:moi@exemple.fr", "SUMMARY:Décliné"]), ev(["UID:2", `DTSTART${P("20270115T090000")}`, "ATTENDEE;PARTSTAT=DECLINED;CN=Autre:mailto:autre@exemple.fr", "SUMMARY:Gardé"]), ev({ UID: "3", DTSTART: P("20200115T090000"), SUMMARY: "Vieux" }), ev({ UID: "4", DTSTART: P("20200115T090000"), RRULE: "FREQ=WEEKLY;COUNT=5", SUMMARY: "Vieille série" })).replace("CALNAME:Essai", "CALNAME:moi@exemple.fr");
  assert.deepEqual(lireIcal(c, T).rdv.map((r) => r.t), ["Gardé"]);
  for (const mauvais of ["BEGIN:VEVENT\r\nDTSTART:nimporte\r\nSUMMARY:x\r\nEND:VEVENT", "BEGIN:VEVENT\r\nSUMMARY:x\r\nEND:VEVENT", ev({ UID: "z", DTSTART: P("20270115T090000"), RRULE: "FREQ=DAILY;INTERVAL=0;BYMONTH=13;UNTIL=x" }), "END:VEVENT\r\nEND:VALARM", "::::"]) assert.ok(lireIcal(cal(mauvais), T)); assert.deepEqual(voir(cal(ev({ UID: "z", DTSTART: P("20270130T090000"), RRULE: "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30" })), "2027-01-01", "2028-12-31"), [], "une règle qui ne tombe jamais s'arrête");
});

// --- Le serveur ---
const SECRET = "https://calendar.google.com/calendar/ical/essai%40exemple.org/private-0123adresseinventeepourlesessais/basic.ics", PUBLIC = "https://calendar.google.com/calendar/ical/fr.french%23holiday%40group.v.calendar.google.com/public/basic.ics";
test("seules les adresses iCal de Google sont lues", () => {
  for (const [v, r] of [[SECRET, SECRET], [`  ${SECRET}\n`, SECRET], [SECRET.replace("https", "webcal"), SECRET], [SECRET + "?x=1#y", SECRET], [PUBLIC, PUBLIC]]) assert.equal(adresseAgenda({}, v), r);
  for (const v of [null, 3, "", "bonjour", SECRET.replace("https", "http"), SECRET.replace("calendar.google.com/", "calendar.google.com.exemple.fr/"), SECRET.replace("calendar.google.com/", "calendar.google.com:8443/"), SECRET.replace("https://", "https://a:b@"), "https://exemple.fr/calendar/ical/x/public/basic.ics", "https://calendar.google.com/calendar/embed?src=a", "https://calendar.google.com/calendar/u/0/r", SECRET.replace("/private-", "/../../private-"), "file:///etc/passwd", "http://127.0.0.1/", SECRET + "x".repeat(900)]) assert.equal(adresseAgenda({}, v), null, String(v));
});
test("ajouter, lire, renommer, retirer ; l'adresse ne ressort nulle part", async (t) => {
  const env = monde(), c = await entrer(worker, env), dit = [], ics = cal(ev({ UID: "1", DTSTART: P("20270115T090000"), SUMMARY: "Point" })); let rep = () => new Response(ics); const vues = []; t.mock.method(console, "error", (...l) => dit.push(l.join(" ")));
  t.mock.method(globalThis, "fetch", async (u, o) => { vues.push([u, o.redirect]); return rep(); }); const regler = async (json) => { const r = await appel(worker, env, "/api/agendas", { cookie: c, json }); return [r.status, await r.json()]; };
  const [s, r] = await regler({ adresse: SECRET }); assert.equal(s, 200); assert.deepEqual(r.agendas, [{ id: r.neuf, nom: "Essai" }]); assert.deepEqual(vues, [[SECRET, "manual"]]);
  const f = await appel(worker, env, `/api/agenda/${r.neuf}`, { cookie: c }); assert.equal(f.status, 200); assert.equal(f.headers.get("Cache-Control"), "private, no-store"); assert.equal(await f.text(), ics);
  assert.equal((await regler({ adresse: SECRET }))[1].quoi, "deja"); assert.equal((await regler({ adresse: "https://exemple.fr/a.ics" }))[1].quoi, "adresse"); assert.equal(vues.length, 2, "une adresse refusée n'est jamais demandée");
  for (const [rr, quoi] of [[() => new Response(null, { status: 302, headers: { Location: "https://exemple.fr" } }), "refus"], [() => new Response("non", { status: 404 }), "refus"], [() => new Response("<html>connexion</html>"), "refus"], [() => new Response("x", { status: 500 }), "muet"], [() => { throw new Error(SECRET); }, "muet"], [() => new Response(ics, { headers: { "Content-Length": String(AGENDA_MAX + 1) } }), "lourd"]]) { rep = rr; const [q, x] = await regler({ adresse: PUBLIC }); assert.ok(q >= 400); assert.equal(x.quoi, quoi); const g = await appel(worker, env, `/api/agenda/${r.neuf}`, { cookie: c }); assert.equal(g.status, 502); assert.ok(!(await g.text()).includes("private-")); }
  rep = () => new Response(ics); for (let k = 1; k < AGENDAS; k++) assert.equal((await regler({ adresse: SECRET.replace("0123", `000${k}`), nom: `Agenda ${k}` }))[0], 200); assert.equal((await regler({ adresse: PUBLIC }))[1].quoi, "trop");
  assert.equal((await regler({ id: r.neuf, nom: "  Travail  " }))[1].agendas[0].nom, "Travail");
  const partout = (await Promise.all(["/api/etat", "/api/export", "/api/export?format=json"].map(async (u) => (await appel(worker, env, u, { cookie: c })).text()))).join("") + JSON.stringify([env.BASE.lignes("journal"), dit]); assert.ok(!partout.includes("private-") && !partout.includes("calendar.google.com")); assert.ok(partout.includes('"agendas":[{"id"'));
  assert.equal((await regler({ id: r.neuf, oter: true }))[1].agendas.length, AGENDAS - 1); assert.ok(!env.BASE.lignes("agendas").some((l) => l.adresse === SECRET), "retiré : l'adresse est effacée"); assert.equal((await appel(worker, env, `/api/agenda/${r.neuf}`, { cookie: c })).status, 404);
  for (const [u, o] of [["/api/agendas", { json: { adresse: SECRET } }], [`/api/agenda/${r.neuf}`, {}]]) assert.equal((await appel(worker, env, u, o)).status, 401, "sans code : rien");
});
test("un agenda passe entier ; l'appareil qui s'en va, ou qui le trouve trop lourd, arrête la lecture chez Google", async (t) => {
  const env = monde(), c = await entrer(worker, env), un = new TextEncoder().encode(cal(ev({ UID: "1", DTSTART: P("20270115T090000") })).replace("END:VCALENDAR\r\n", "")), bloc = new TextEncoder().encode(("X-REM:" + "a".repeat(90) + "\r\n").repeat(6000)); let lus = 0, arrete = false;
  t.mock.method(globalThis, "fetch", async () => { let k = 0; return new Response(new ReadableStream({ type: "bytes", pull(x) { const b = (k++ ? bloc : un).slice(); lus += b.length; x.enqueue(b); }, cancel() { arrete = true; } })); });
  const { neuf } = await (await appel(worker, env, "/api/agendas", { cookie: c, json: { adresse: SECRET } })).json(); lus = 0; arrete = false; const lourd = (await appel(worker, env, `/api/agenda/${neuf}`, { cookie: c })).body.getReader(); let n = 0; while (n <= AGENDA_MAX) n += (await lourd.read()).value.byteLength; await lourd.cancel(); for (let k = 0; k < 50 && !arrete; k++) await new Promise((ok) => setTimeout(ok, 10)); assert.ok(arrete); assert.ok(lus < AGENDA_MAX + 3e6, "rien ne se lit au-delà");
  arrete = false; const r = await appel(worker, env, `/api/agenda/${neuf}`, { cookie: c }), l = r.body.getReader(); await l.read(); await l.cancel(); for (let k = 0; k < 50 && !arrete; k++) await new Promise((ok) => setTimeout(ok, 10)); assert.ok(arrete);
});

test("un texte piégé ne fige rien, un titre garde ses chevrons, un rendez-vous illisible ne perd pas les autres", () => {
  const t0 = performance.now(), piege = lireIcal(cal(ev({ UID: "1", DTSTART: P("20270115T090000"), SUMMARY: "Revue <Projet B>", DESCRIPTION: '<a href="'.repeat(6000) }), ev({ UID: "2", DTSTART: P("20270115T100000"), SUMMARY: "Deux", DESCRIPTION: "<a".repeat(25000) }), ev({ UID: "3", DTSTART: P("20270115T250000"), SUMMARY: "Illisible" }), ev({ UID: "4", DTSTART: P("20270115T110000"), SUMMARY: "Quatre", DESCRIPTION: 'Voir <a href="https://exemple.fr/x">la page</a><br>Fin' })), T);
  assert.ok(performance.now() - t0 < 300, "trop long"); assert.deepEqual(piege.rdv.map((r) => r.t), ["Revue <Projet B>", "Deux", "Quatre"]); assert.equal(piege.rdv[2].d, "Voir la page https://exemple.fr/x\nFin");
});
test("une invitation piégée (cent ans chaque jour, ou des milliers de fois très rares) ne fige ni la lecture, ni l'écran", () => {
  const l = [...Array(30)].flatMap((_, k) => [ev({ UID: "a" + k, DTSTART: ";VALUE=DATE:16000101", DTEND: ";VALUE=DATE:20900101", RRULE: "FREQ=DAILY", SUMMARY: "Sans fin" }), ev({ UID: "b" + k, DTSTART: P("20270101T080000"), DTEND: P("20270101T090000"), RRULE: "FREQ=DAILY;BYMONTH=2;BYMONTHDAY=29;COUNT=20000", SUMMARY: "Rare" })]);
  const t0 = performance.now(), jours = rdvDuJour([{ id: "a", rdv: lireIcal(cal(...l), T).rdv }], "2027-01-01", "2027-02-11"); assert.ok(performance.now() - t0 < 4000, "trop long"); assert.equal(jours.size, 42); for (const j of jours.values()) assert.equal(j.length, 200);
  assert.deepEqual(voir(cal(ev({ UID: "c", DTSTART: P("20240229T080000"), DTEND: P("20240229T090000"), RRULE: "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29;COUNT=3", SUMMARY: "Rare" })), "2028-02-01", "2028-03-01"), ["02-29 08:00+60 Rare"]);
});
test("sans fuseau, une date annulée le reste partout", () => {
  const c = cal(ev({ UID: "f", DTSTART: "20270111T090000", DTEND: "20270111T100000", RRULE: "FREQ=DAILY;COUNT=3", EXDATE: "20270112T090000", SUMMARY: "Flottant" })); for (const z of ["Europe/Paris", "Asia/Tokyo"]) assert.deepEqual(voir(c, "2027-01-10", "2027-01-15", z).map((x) => x.slice(0, 11)), ["01-11 09:00", "01-13 09:00"]);
});
test("un gros fichier traverse le serveur sans une lettre changée ; coupé chez Google, l'appareil le voit", async (t) => {
  const env = monde(), c = await entrer(worker, env), gros = cal(...Array.from({ length: 4000 }, (_, k) => ev({ UID: `g${k}`, DTSTART: P("20270115T090000"), SUMMARY: `Été ${k} 🌿` }))), o = new TextEncoder().encode(gros); let casse = false;
  t.mock.method(globalThis, "fetch", async () => { let d = 0; return new Response(new ReadableStream({ type: "bytes", pull(x) { if (casse && d > 2e5) return x.error(new Error("coupé")); const b = o.slice(d, (d += 7001)); if (b.length) x.enqueue(b); else { x.close(); x.byobRequest?.respond(0); } } })); });
  const { neuf } = await (await appel(worker, env, "/api/agendas", { cookie: c, json: { adresse: SECRET } })).json(), lire = async () => (await appel(worker, env, `/api/agenda/${neuf}`, { cookie: c })).text(); assert.equal(await lire(), gros); casse = true; await assert.rejects(lire());
});
