// Lire un agenda au format iCal (Google Agenda, en lecture seule) : règles pures, sans écran ni réseau. C'est l'appareil qui lit, morceau par
// morceau ; le serveur ne fait que passer le fichier (src/agendas.js). Journées entières, plusieurs jours, répétitions avec leurs dates
// annulées ou déplacées, fuseaux : un rendez-vous garde l'heure de son fuseau à lui, et se montre à celle du compte (fuseau.js).
import { DOFFICE, decalage, fuseau, fuseauValide, heureLocale, instantLocal, jourLocal, nomSur } from "./fuseau.js";

export const AGENDAS = 4, AGENDA_MAX = 15e6;   // combien au plus, et le poids d'un fichier, en octets
const JOUR = 864e5, MIN = 60e3, PASSE = 400 * JOUR, LOIN = Date.UTC(2100, 0, 1) / JOUR, PAR_JOUR = 200, JS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const num = (jour) => Date.parse(jour + "T00:00:00Z") / JOUR, ecrit = (n) => new Date(n * JOUR).toISOString().slice(0, 10);
const semaine = (n) => (((n + 3) % 7) + 7) % 7;   // 0 = lundi
const duMois = (a, m) => Date.UTC(a, m, 1) / JOUR;   // le numéro du 1er du mois (m de 0 à 11, ou au-delà)
const texteDe = (v) => v.replace(/\\([\\;,nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));
// Google met parfois un peu de HTML dans une description : il n'en reste que le texte.
const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
const nu = (s) => (!/[<&]/.test(s) ? s : s.replace(/<a\b[^<>]*?href="([^"<>]*)"[^<>]*>([\s\S]*?)<\/a>/gi, (_, u, t) => (t.includes(u) || !/^https?:/.test(u) ? t : `${t} ${u}`)).replace(/<br\s*\/?>|<\/(?:p|div|li|h\d)>/gi, "\n").replace(/<\/?[a-z][^<>]*>/gi, "").replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENTITES[e]));
// Seule une description contient du HTML (« Revue <Projet B> » est un titre) ; coupée avant d'être lue : un texte énorme venu d'une invitation ne fige rien.
const propre = (s, max, html = false) => (html ? nu(texteDe(s.slice(0, 8000))) : texteDe(s.slice(0, 8000))).replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

// --- Le fichier, ligne par ligne ---
const quand = (v, par) => {
  const m = v.trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/); if (!m || Number.isNaN(Date.parse(`${m[1]}-${m[2]}-${m[3]}`)) || m[4] > "23" || m[5] > "59") return null;
  const jour = `${m[1]}-${m[2]}-${m[3]}`; return m[4] === undefined ? { jour } : { jour, heure: `${m[4]}:${m[5]}`, z: m[6] ? "UTC" : par.match(/;TZID=(?:"([^"]*)"|([^;:]*))/i)?.slice(1).find(Boolean) || null };
};
const duree = (v) => { const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/); return !m || m[1] === "-" ? 0 : (Number(m[2] || 0) * 7 + Number(m[3] || 0)) * 1440 + Number(m[4] || 0) * 60 + Number(m[5] || 0); };
const avance = (v) => { const m = v.match(/^([+-])(\d\d)(\d\d)/); return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0; };
export function lecteurIcal(t = Date.now()) {
  let reste = "", ligne = null, ev = null, vt = null, ob = null, dedans = 0, nom = "", zone = null, ouvert = false, fini = false; const bruts = [], zones = new Map();
  const traiter = (l) => {
    const k = l.search(/[:;]/); if (k < 0) return; const cle = l.slice(0, k).toUpperCase();
    if (cle === "BEGIN") { const q = l.slice(k + 1).trim().toUpperCase(); if (q === "VCALENDAR") ouvert = true; else if (q === "VEVENT") ev = { ex: [], rd: [] }; else if (q === "VTIMEZONE") vt = { obs: [] }; else if (vt && (q === "STANDARD" || q === "DAYLIGHT")) vt.obs.push((ob = {})); else if (ev) dedans++; return; }
    if (cle === "END") { const q = l.slice(k + 1).trim().toUpperCase(); if (q === "VCALENDAR") fini = true; else if (q === "VEVENT") { if (ev?.de) bruts.push(ev); ev = null; dedans = 0; } else if (q === "VTIMEZONE") { if (vt?.id) zones.set(vt.id, vt); vt = null; } else if (ob && !ev) ob = null; else if (ev && dedans) dedans--; return; }
    if (dedans) return;   // un rappel de Google, dans un rendez-vous : il s'en charge
    let par = "", v; { let d = k, cite = false; while (d < l.length && (cite || l[d] !== ":")) { if (l[d] === '"') cite = !cite; d++; } par = l.slice(k, d); v = l.slice(d + 1); }
    if (ev) switch (cle) {
      case "UID": ev.u = v.trim(); return; case "SUMMARY": ev.t = v; return; case "LOCATION": ev.l = v; return; case "DESCRIPTION": ev.d = v; return; case "STATUS": ev.annule = /^CANCELLED/i.test(v); return;
      case "DTSTART": ev.de = quand(v, par); return; case "DTEND": ev.a = quand(v, par); return; case "DURATION": ev.n = duree(v.trim()); return; case "SEQUENCE": ev.seq = Number(v) || 0; return;
      case "RRULE": ev.r = v.trim(); return; case "RECURRENCE-ID": ev.rid = quand(v, par); return; case "X-GOOGLE-CONFERENCE": if (/^https:\/\//.test(v)) ev.v = v.trim().slice(0, 500); return;
      case "EXDATE": case "RDATE": for (const x of v.split(",")) { const q = quand(x.split("/")[0], par); if (q) ev[cle === "EXDATE" ? "ex" : "rd"].push(q); } return;
      case "ATTENDEE": if (/;PARTSTAT=DECLINED/i.test(par)) (ev.refus ||= []).push(v.replace(/^mailto:/i, "").trim().toLowerCase()); return;
      default: return;
    }
    if (ob) { if (cle === "TZOFFSETTO") ob.a = avance(v.trim()); else if (cle === "DTSTART") ob.mois ||= Number(v.slice(4, 6)); else if (cle === "RRULE") ob.mois = Number(v.match(/BYMONTH=(\d+)/i)?.[1]) || ob.mois; return; }   // Outlook écrit 1601-01-01 partout : le vrai mois est dans la règle
    if (vt) { if (cle === "TZID") vt.id = v.trim(); else if (cle === "X-LIC-LOCATION") vt.lieu = v.trim(); return; }
    if (cle === "X-WR-CALNAME") nom = propre(v, 80); else if (cle === "X-WR-TIMEZONE") zone = v.trim();
  };
  const lignes = (l) => { for (let x of l) { if (x.endsWith("\r")) x = x.slice(0, -1); if (x[0] === " " || x[0] === "\t") { if (ligne !== null && ligne.length < 60000) ligne += x.slice(1); } else { if (ligne) traiter(ligne); ligne = x; } } };
  return {
    ajouter(texte) { const l = (reste + texte).split("\n"); reste = l.pop(); if (ligne === null && l.length) l[0] = l[0].replace(/^\ufeff/, ""); lignes(l); return bruts.length; },
    // Rend { nom, rdv }, ou null si ce n'est pas un agenda entier (coupé en route, page d'erreur).
    finir() { const e = this.etapes(); for (;;) { const { done, value } = e.next(); if (done) return value; } },
    // Le même travail, qui s'arrête tous les cent rendez-vous : l'appareil peut laisser l'écran répondre entre deux.
    *etapes() { lignes([reste]); if (ligne) traiter(ligne); ligne = null; reste = ""; return ouvert && fini ? { nom, rdv: yield* ranger(bruts, zones, zone, nom.toLowerCase(), t) } : null; },
  };
}
export function lireIcal(texte, t) { const l = lecteurIcal(t); l.ajouter(texte); return l.finir(); }

// Un fuseau au nom inconnu (« Romance Standard Time ») : celui que dit sa fiche dans le fichier, sinon un fuseau courant aux mêmes heures.
const COURANTS = ["Europe/Paris", "Europe/London", "Europe/Athens", "Europe/Istanbul", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Halifax", "America/Sao_Paulo", "Africa/Cairo", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok", "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney", "Australia/Brisbane", "Pacific/Auckland", "UTC"];
function trouverZone(id, zones, t) {
  if (!id) return null; if (fuseauValide(id)) return nomSur(id); const f = zones.get(id), lieu = f?.lieu || id.match(/[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/)?.[0]; if (lieu && fuseauValide(lieu)) return nomSur(lieu); if (!f?.obs.length) return null;
  const a = new Date(t).getUTCFullYear(), l = [...f.obs].sort((x, y) => x.mois - y.mois), a_ = (mois) => ([...l].reverse().find((x) => x.mois <= mois) || l[l.length - 1]).a, hiver = a_(1.5), ete = a_(7);
  return COURANTS.find((z) => decalage(Date.UTC(a, 0, 20), z) === hiver * MIN && decalage(Date.UTC(a, 6, 20), z) === ete * MIN) || null;
}

// --- Ranger : ce qui se garde d'un rendez-vous, petit ---
// { u, t titre, l lieu, d description, v visio, j: 1 (journée entière), s: début écrit, z: son fuseau, n: durée en minutes (en jours si j),
//   r: la répétition, x: [dates annulées ou déplacées], p: [dates ajoutées] }
function* ranger(bruts, zones, zone, moi, t) {
  const su = new Map(), deZone = (z) => { if (!z) return null; if (!su.has(z)) su.set(z, trouverZone(z, zones, t)); return su.get(z); }, base = deZone(zone);
  const zoneDe = (q) => (q.z === "UTC" ? "UTC" : q.z ? deZone(q.z) || base : null);   // ni fuseau ni « Z » : l'heure là où l'on est
  const ms = (q, z = zoneDe(q)) => instantLocal(q.jour, q.heure || "00:00", z || fuseau());
  // Le même rendez-vous peut revenir plusieurs fois dans le fichier : la plus récente des versions compte.
  const uniques = new Map(); let faits = 0; const cleDe = (e) => `${e.u || `${e.t}|${e.de.jour}${e.de.heure}`}|${e.rid ? (e.rid.heure ? ms(e.rid) : e.rid.jour) : ""}`; for (const e of bruts) { if (++faits % 100 === 0) yield; const c = cleDe(e), a = uniques.get(c); if (!a || (e.seq || 0) >= (a.seq || 0)) uniques.set(c, e); }
  const deplacees = new Map(); for (const e of uniques.values()) if (e.rid && e.u) { if (!deplacees.has(e.u)) deplacees.set(e.u, []); deplacees.get(e.u).push(e.rid); }
  const rdv = [], vieux = (e) => !e.r && !e.rd.length && num(e.de.jour) < (t - PASSE) / JOUR - 2 && (e.a ? num(e.a.jour) < (t - PASSE) / JOUR - 2 : (e.n || 0) < 1440);   // fini depuis longtemps, à coup sûr : rien à calculer
  for (const e of uniques.values()) {
    if (e.r || ++faits % 100 === 0) yield; if (vieux(e)) continue; try { const x = un(e); if (x && derniere(x) >= t - PASSE) rdv.push(x); } catch {}   // un rendez-vous illisible ne fait pas perdre les autres
  }
  return rdv;
  function un(e) {
    if (e.annule || (moi && e.refus?.includes(moi))) return null; const entier = !e.de.heure, z = entier ? null : zoneDe(e.de), x = { u: e.u || "", t: propre(e.t || "", 300) || "Sans titre", s: entier ? e.de.jour : `${e.de.jour}T${e.de.heure}` };
    if (entier) { x.j = 1; x.n = Math.max(1, e.a ? num(e.a.jour) - num(e.de.jour) : Math.round((e.n || 1440) / 1440)); } else { if (z) x.z = z; x.n = Math.max(0, e.a ? Math.round((ms(e.a, e.a.heure && e.a.z ? zoneDe(e.a) : z) - ms(e.de, z)) / MIN) : e.n || 0); }
    if (e.l) { const l = propre(e.l, 300); if (l) x.l = l; } if (e.d) { const d = propre(e.d, 3000, true); if (d) x.d = d; } if (e.v) x.v = e.v;
    const cles = (l) => l.map((q) => (entier || !q.heure ? q.jour : zoneDe(q) ? ms(q) : `${q.jour}T${q.heure}`));   // sans fuseau : l'heure écrite, juste partout
    if (!e.rid) {
      if (e.r) { const r = regle(e.r, x, base); if (r) x.r = r; if (e.rd.length) x.p = e.rd.map((q) => (entier ? q.jour : q.heure ? `${jourLocal(ms(q), z || fuseau())}T${heureLocale(ms(q), z || fuseau())}` : `${q.jour}T${e.de.heure}`)); }
      else if (e.rd.length) x.p = e.rd.map((q) => (entier ? q.jour : q.heure ? `${jourLocal(ms(q), z || fuseau())}T${heureLocale(ms(q), z || fuseau())}` : `${q.jour}T${e.de.heure}`));
      if (x.r) x.n = Math.min(x.n, 366 * (entier ? 1 : 1440));   // une invitation piégée (cent ans, chaque jour) ne fige pas l’app
      if (x.r || x.p) { const l = cles([...e.ex, ...(deplacees.get(e.u) || [])]); if (l.length) x.x = l; }
    }
    return x;
  }
}
const derniere = (x) => { if (x.r && x.r.fin === undefined) return Infinity; const j = Math.max(num(x.s.slice(0, 10)), x.r?.fin ?? 0, ...(x.p || []).map((p) => num(p.slice(0, 10)))); return (j + 1) * JOUR + (x.j ? x.n * JOUR : x.n * MIN); };

// --- Les répétitions ---
// { f: D|W|M|Y, i: tous les combien, jd: [[rang, jour 0-6]], jm: [jours du mois], m: [mois], pos: [rangs gardés], sem: premier jour de la semaine, fin: dernier jour possible }
// Une règle que Google n'écrit pas (toutes les heures, par numéro de semaine) : on ne montre que la première fois, plutôt que des dates fausses.
function regle(texte, x, base) {
  const o = Object.fromEntries(texte.toUpperCase().split(";").map((p) => p.split("="))), nombres = (s) => (s ? s.split(",").map(Number).filter((n) => Number.isInteger(n) && n !== 0) : undefined), f = { DAILY: "D", WEEKLY: "W", MONTHLY: "M", YEARLY: "Y" }[o.FREQ];
  if (!f || o.BYWEEKNO || o.BYYEARDAY || /,/.test(o.BYHOUR || "") || /,/.test(o.BYMINUTE || "")) return null;
  const r = { f, i: Math.max(1, Number(o.INTERVAL) || 1) };
  if (o.BYDAY) { r.jd = o.BYDAY.split(",").map((s) => { const m = s.match(/^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/); return m && [Number(m[1] || 0), JS.indexOf(m[2])]; }).filter(Boolean); if (!r.jd.length) delete r.jd; }
  for (const [c, n] of [["jm", "BYMONTHDAY"], ["m", "BYMONTH"], ["pos", "BYSETPOS"]]) { const l = nombres(o[n]); if (l?.length) r[c] = l; } if (o.WKST && JS.indexOf(o.WKST) > 0) r.sem = JS.indexOf(o.WKST);
  const d0 = num(x.s.slice(0, 10)), fins = [];
  if (o.UNTIL) {
    const q = quand(o.UNTIL, ""); if (q) { if (!q.heure) fins.push(num(q.jour)); else { const z = x.j ? base || DOFFICE : x.z || fuseau(), ms = q.z ? instantLocal(q.jour, q.heure, "UTC") : null, jour = ms === null ? q.jour : jourLocal(ms, z), heure = ms === null ? q.heure : heureLocale(ms, z); fins.push(num(jour) - (!x.j && x.s.slice(11) > heure ? 1 : 0)); } }
  }
  if (o.COUNT) { let n = Math.min(20000, Number(o.COUNT) || 1), der = d0; for (const d of dates(r, d0)) { der = d; if (--n <= 0 || d > LOIN) break; } fins.push(der); }
  if (fins.length) r.fin = Math.min(...fins); return r;
}
const longueur = (a, m) => duMois(a, m + 1) - duMois(a, m);
function duRang(jd, premier, n) {   // les « 2e mardi », « dernier vendredi » d'un mois ou d'une année (n jours à partir de `premier`)
  const l = []; for (const [rang, j] of jd) { const p = premier + ((j - semaine(premier) + 7) % 7), combien = Math.floor((premier + n - 1 - p) / 7) + 1; if (!rang) for (let k = 0; k < combien; k++) l.push(p + 7 * k); else { const k = rang > 0 ? rang - 1 : combien + rang; if (k >= 0 && k < combien) l.push(p + 7 * k); } } return l;
}
function dansMois(r, a, m, jourDebut) {
  const premier = duMois(a, m), n = longueur(a, m);
  if (r.jm) { const l = r.jm.map((j) => (j > 0 ? j : n + 1 + j)).filter((j) => j >= 1 && j <= n).map((j) => premier + j - 1); if (!r.jd) return l; const ok = new Set(duRang(r.jd, premier, n)); return l.filter((d) => ok.has(d)); }
  return r.jd ? duRang(r.jd, premier, n) : jourDebut <= n ? [premier + jourDebut - 1] : [];
}
// Les jours où ça tombe, dans l'ordre, à partir du premier (d0) ; `depuis` saute d'un coup à la bonne période, sans relire les années passées.
function* dates(r, d0, depuis = d0) {
  const D = new Date(d0 * JOUR), a0 = D.getUTCFullYear(), m0 = D.getUTCMonth(), j0 = D.getUTCDate(), bon = (d) => !r.m || r.m.includes(new Date(d * JOUR).getUTCMonth() + 1), fin = r.fin ?? Infinity, pas = r.i;
  const E = new Date(Math.max(d0, depuis) * JOUR), lundi = d0 - ((semaine(d0) - (r.sem || 0) + 7) % 7), ecart = { D: Math.max(0, depuis - d0), W: Math.max(0, Math.floor((depuis - lundi) / 7)), M: (E.getUTCFullYear() - a0) * 12 + E.getUTCMonth() - m0, Y: E.getUTCFullYear() - a0 }[r.f];
  for (let k = Math.floor(ecart / pas), vides = 0; vides < 1500; k++) {
    let l; const n = k * pas;
    if (r.f === "D") { const d = d0 + n; l = bon(d) && (!r.jd || r.jd.some(([, j]) => j === semaine(d))) && (!r.jm || dansMois({ jm: r.jm }, new Date(d * JOUR).getUTCFullYear(), new Date(d * JOUR).getUTCMonth()).includes(d)) ? [d] : []; if (d > fin) return; }
    else if (r.f === "W") { const w = lundi + 7 * n; if (w > fin) return; l = (r.jd ? r.jd.map(([, j]) => j) : [semaine(d0)]).map((j) => w + ((j - (r.sem || 0) + 7) % 7)).filter(bon); }
    else if (r.f === "M") { const a = a0 + Math.floor((m0 + n) / 12), m = (m0 + n) % 12; if (duMois(a, m) > fin) return; l = !r.m || r.m.includes(m + 1) ? dansMois(r, a, m, j0) : []; }
    else { const a = a0 + n; if (duMois(a, 0) > fin) return; l = r.m ? r.m.flatMap((m) => dansMois(r, a, m - 1, j0)) : r.jm ? ((ok) => Array.from({ length: 12 }, (_, m) => dansMois({ jm: r.jm }, a, m, j0)).flat().filter((d) => !ok || ok.has(d)))(r.jd && new Set(duRang(r.jd, duMois(a, 0), duMois(a + 1, 0) - duMois(a, 0)))) : r.jd ? duRang(r.jd, duMois(a, 0), duMois(a + 1, 0) - duMois(a, 0)) : dansMois({}, a, m0, j0); }
    l = [...new Set(l)].sort((x, y) => x - y); if (r.pos) l = [...new Set(r.pos.map((p) => l[p > 0 ? p - 1 : l.length + p]))].filter((d) => d !== undefined).sort((x, y) => x - y);
    vides = l.length ? 0 : vides + 1; for (const d of l) { if (d > fin) return; if (d >= d0) yield d; }
  }
}
// Les fois d'un rendez-vous qui touchent [de, a[ : des instants, ou des numéros de jour pour une journée entière.
function fois(x, de, a) {
  const d0 = num(x.s.slice(0, 10)), heure = x.s.slice(11), z = x.z || fuseau(), duree = x.n * MIN, l = new Set();
  if (x.j) { const u = num(jourLocal(de)), v = num(jourLocal(a - 1)), prendre = (d) => { if (d <= v && d + x.n > u && !x.x?.includes(ecrit(d))) l.add(d); }; if (x.r) { for (const d of dates(x.r, d0, u - x.n)) { if (d > v) break; prendre(d); } } else if (!x.x?.includes(x.s)) prendre(d0); for (const p of x.p || []) prendre(num(p)); return [...l]; }
  const prendre = (jour, h) => { const ms = instantLocal(jour, h, z); if (ms < a && (ms + duree > de || ms >= de) && !x.x?.some((k) => k === ms || k === jour || k === `${jour}T${h}`)) l.add(ms); };
  if (x.r) { const v = num(jourLocal(a, z)) + 1; for (const d of dates(x.r, d0, num(jourLocal(de - duree, z)) - 1)) { if (d > v) break; prendre(ecrit(d), heure); } } else prendre(x.s.slice(0, 10), heure);
  for (const p of x.p || []) prendre(p.slice(0, 10), p.slice(11)); return [...l];
}
// Ce qui se montre, jour par jour, dans le fuseau du compte : Map jour → [{ r, a, jour, entier, heure, debut, fin, ms, k, sur }], dans l'ordre.
// Moins d'un jour : un créneau, coupé à minuit s'il passe la nuit. Un jour ou plus : en haut, avec les journées entières (jour `k` sur `sur`).
export function rdvDuJour(agendas, du, au) {
  const jours = new Map(), de = instantLocal(du), a = instantLocal(ecrit(num(au) + 1)), poser = (jour, v) => { if (jour < du || jour > au) return; if (!jours.has(jour)) jours.set(jour, []); const l = jours.get(jour); if (l.length < PAR_JOUR) l.push({ ...v, jour }); }, mn = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  for (const { id, rdv } of agendas) for (const r of rdv) for (const f of fois(r, de, a)) {
    if (r.j) { for (let d = Math.max(f, num(du)); d < f + r.n && d <= num(au); d++) poser(ecrit(d), { r, a: id, ms: f, entier: true, k: d - f + 1, sur: r.n }); continue; }
    const fin = f + r.n * MIN, j1 = jourLocal(f), j2 = jourLocal(Math.max(f, fin - 1)), h1 = heureLocale(f), sur = num(j2) - num(j1) + 1;
    if (r.n >= 1440) { for (let d = Math.max(num(j1), num(du)); d <= num(j2) && d <= num(au); d++) poser(ecrit(d), { r, a: id, ms: f, entier: true, k: d - num(j1) + 1, sur }); continue; }
    const h2 = heureLocale(fin); if (sur === 1) poser(j1, { r, a: id, ms: f, heure: h1, debut: mn(h1), fin: jourLocal(fin) === j1 ? Math.max(mn(h1), mn(h2)) : 1440, k: 1, sur });
    else { poser(j1, { r, a: id, ms: f, heure: h1, debut: mn(h1), fin: 1440, k: 1, sur }); poser(j2, { r, a: id, ms: f, heure: "00:00", debut: 0, fin: mn(h2), k: 2, sur }); }
  }
  for (const l of jours.values()) l.sort((x, y) => Number(!!y.entier) - Number(!!x.entier) || (x.debut ?? 0) - (y.debut ?? 0) || (y.fin ?? 0) - (x.fin ?? 0) || x.r.t.localeCompare(y.r.t, "fr"));
  return jours;
}
export const finRdv = (v) => (v.r.j ? null : v.ms + v.r.n * MIN);   // l'instant où il se termine ; une journée entière n'en a pas
