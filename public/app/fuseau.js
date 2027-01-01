// Le fuseau horaire du compte : règles pures, les mêmes sur le téléphone et le serveur. Une tâche garde l'heure écrite (« 9 h » reste 9 h) ;
// c'est l'instant qui se calcule ici, dans le fuseau choisi. Il est gardé avec les réglages du compte (`reglages.fuseau`, rien = d'office).
// Un seul fuseau vaut à la fois, posé par base.js dès que les réglages changent ; le serveur l'emploie le temps d'un calcul (`avecFuseau`).
export const DOFFICE = "Europe/Paris";   // un compte d'avant la version 6.2, qui n'en a pas encore ; depuis, le premier écran écrit celui de l'appareil

// Des noms récents qu'un appareil un peu ancien ne connaît pas : même heure, sous un nom connu partout.
const CONNUS = { "Europe/Kyiv": "Europe/Kiev", "Pacific/Kanton": "Pacific/Enderbury", "America/Ciudad_Juarez": "America/Denver", "America/Coyhaique": "America/Punta_Arenas", "Asia/Qostanay": "Asia/Almaty" };
const FORME = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/, formats = new Map();
export const nomSur = (z) => (Object.hasOwn(CONNUS, z) ? CONNUS[z] : z);
function format(z) {
  let f = formats.get(z); if (f) return f;
  f = new Intl.DateTimeFormat("en-GB", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (formats.size > 300) formats.clear(); formats.set(z, f); return f;
}
export function fuseauValide(z) { if (typeof z !== "string" || z.length > 50 || !FORME.test(z)) return false; try { return !!format(nomSur(z)); } catch { return false; } }

let ici = DOFFICE;
export const voulu = (z) => (z === ici ? z : fuseauValide(z) ? nomSur(z) : DOFFICE);   // un nom que cet appareil ne connaît pas : le fuseau d'office
export const fuseau = () => ici;
export function poserFuseau(z) { ici = voulu(z); }
// Le temps d'un calcul, sans attente au milieu : deux demandes servies ensemble ne se mélangent pas.
export function avecFuseau(z, f) { const avant = ici; ici = voulu(z); try { return f(); } finally { ici = avant; } }

// L'avance d'un fuseau sur l'heure universelle à un instant, en millisecondes. Elle ne change qu'à un quart d'heure rond : une réponse vaut
// pour tout le quart d'heure, et se garde (le calcul par le système est lent, et le serveur n'a que quelques millisecondes).
const QUART = 9e5, sues = new Map();
export function decalage(ms, z = ici) {
  let m = sues.get(z); if (!m) { if (sues.size > 300) sues.clear(); sues.set(z, (m = new Map())); }
  const q = Math.floor(ms / QUART); let d = m.get(q); if (d !== undefined) return d;
  const p = {}; for (const x of format(z).formatToParts(new Date(q * QUART))) p[x.type] = Number(x.value);
  d = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - q * QUART; if (m.size > 5000) m.clear(); m.set(q, d); return d;
}
decalage(0, DOFFICE);   // la première date coûte une douzaine de millisecondes au système : payées au chargement, pas pendant une demande
// La même heure, lisible comme si elle était universelle : pour les formats de date (`timeZone: "UTC"`).
export const enLocal = (ms) => new Date(Number(ms) + decalage(Number(ms)));
export const jourLocal = (ms = Date.now(), z = ici) => new Date(ms + decalage(ms, z)).toISOString().slice(0, 10);
export const heureLocale = (ms = Date.now(), z = ici) => new Date(ms + decalage(ms, z)).toISOString().slice(11, 16);
// L'instant d'un jour et d'une heure écrits (« 2027-03-28 », « 14:30 »). Une heure qui n'existe pas (2 h 30 le jour du passage à l'heure
// d'été) glisse d'autant ; une heure qui existe deux fois vaut la première.
export function instantLocal(jour, heure = "00:00", z = ici) {
  const t = Date.parse(`${jour}T${heure}:00Z`), a = decalage(t - 864e5, z), b = decalage(t + 864e5, z);   // avant et après un changement d'heure, s'il y en a un ce jour-là
  return decalage(t - a, z) === a ? t - a : decalage(t - b, z) === b ? t - b : t - a;
}
export const minuitLocal = (jour, z = ici) => instantLocal(jour, "00:00", z);   // le début du jour ; là où l'heure d'été commence à minuit, 1 h

// Cet appareil. Ce qui compte est l'heure qu'il donne, pas son nom : à Bruxelles ou à Madrid, l'heure est celle de Paris.
export function fuseauAppareil() { try { return nomSur(new Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return null; } }
// Maintenant et dans six mois : Tunis et Paris ne se suivent que l'hiver.
export const memeHeure = (a, b, ms = Date.now()) => [ms, ms + 182 * 864e5].every((x) => decalage(x, a) === decalage(x, b));
