// Google Agenda, en lecture seule. Le compte garde l'adresse secrète de chaque agenda ; elle ne quitte jamais le serveur : ni réponse, ni
// journal, ni export, ni message d'erreur. Le fichier, lui, ne fait que passer : l'appareil le lit (public/app/ical.js). Le serveur n'a
// que 10 ms de calcul par demande (offre gratuite), et un agenda de plusieurs années pèse plusieurs Mo.
import { AGENDAS, AGENDA_MAX } from "../public/app/ical.js";

const DELAI = 30e3, PASSAGE = 120e3, DEBUT = 65536, ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CHEMIN = /^\/calendar\/ical\/[^/]{3,300}\/(?:private-[0-9a-zA-Z]{8,80}|public)\/(?:basic|full)\.ics$/;
const MOTS = {
  adresse: "Ce n’est pas une adresse iCal de Google Agenda.", refus: "Google refuse cette adresse. Copie l’adresse secrète, en entier.", muet: "Google ne répond pas. Réessaie dans un moment.",
  lourd: "Cet agenda est trop lourd.", deja: "Cet agenda est déjà là.", trop: `${AGENDAS} agendas au plus.`, absent: "Agenda retiré.",
};
const non = (quoi, statut = 400) => [statut, { erreur: MOTS[quoi], quoi }];

// Seules les adresses d'agenda de Google sont lues, en https. (HOTE_ESSAI n'existe que sur le Mac, pour les essais.)
export function adresseAgenda(env, v) {
  if (typeof v !== "string" || v.length > 800) return null; let u; try { u = new URL(v.trim().replace(/^webcals?:/i, "https:")); } catch { return null; }
  if (env.HOTE_ESSAI && u.origin === env.HOTE_ESSAI) return u.href;
  return u.protocol === "https:" && u.hostname === "calendar.google.com" && !u.port && !u.username && !u.password && CHEMIN.test(u.pathname) ? "https://calendar.google.com" + u.pathname : null;
}
// Demande le fichier et attend son début. Une redirection n'est pas suivie : elle pourrait mener ailleurs. « identity » : sans compression
// entre Google et le serveur, rien à décompresser ici ; Cloudflare compresse ensuite vers l'appareil, hors de notre temps de calcul.
async function demander(adresse) {
  // Trente secondes pour répondre, deux minutes en tout : un gros agenda sur un réseau lent a le temps de passer.
  const arret = new AbortController(); let garde = setTimeout(() => arret.abort(), DELAI); const fini = () => clearTimeout(garde);
  let r; try { r = await fetch(adresse, { redirect: "manual", headers: { Accept: "text/calendar", "Accept-Encoding": "identity" }, signal: arret.signal }); } catch { fini(); return { quoi: "muet" }; }
  const jeter = (quoi) => { fini(); r.body?.cancel().catch(() => {}); return { quoi }; };
  if (r.status !== 200 || !r.body) return jeter(r.status >= 500 || r.status === 429 ? "muet" : "refus"); if (Number(r.headers.get("Content-Length") || 0) > AGENDA_MAX) return jeter("lourd");
  const l = r.body.getReader({ mode: "byob" }), debut = new Uint8Array(DEBUT);
  try { const un = await (l.readAtLeast ? l.readAtLeast(1024, debut) : l.read(debut, { min: 1024 })), tete = new TextDecoder().decode((un.value || new Uint8Array()).subarray(0, 8192)); if (!/^\ufeff?BEGIN:VCALENDAR/i.test(tete)) { fini(); l.cancel().catch(() => {}); return { quoi: "refus" }; } fini(); garde = setTimeout(() => arret.abort(), PASSAGE - DELAI); return { un, tete, fini, reste: () => { l.releaseLock(); return r.body; }, fermer: () => { fini(); l.cancel().catch(() => {}); } }; } catch { fini(); return { quoi: "muet" }; }
}
export const listeAgendas = "SELECT id, nom FROM agendas ORDER BY cree, id";
const liste = async (env) => (await env.BASE.prepare(listeAgendas).all()).results;
const nomPropre = (v) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 40);

// Ajouter { adresse, nom }, renommer { id, nom }, retirer { id, oter: true }. Rend [statut, réponse].
export async function reglerAgendas(env, c) {
  if (!c || typeof c !== "object") return non("adresse");
  if (c.id !== undefined) {
    if (typeof c.id !== "string" || !ID.test(c.id)) return non("absent", 404);
    if (c.oter === true) await env.BASE.prepare("DELETE FROM agendas WHERE id = ?").bind(c.id).run(); else if (nomPropre(c.nom)) await env.BASE.prepare("UPDATE agendas SET nom = ?2 WHERE id = ?1").bind(c.id, nomPropre(c.nom)).run();
    return [200, { agendas: await liste(env) }];
  }
  const adresse = adresseAgenda(env, c.adresse); if (!adresse) return non("adresse");
  const [deja, combien] = await env.BASE.batch([env.BASE.prepare("SELECT id FROM agendas WHERE adresse = ?").bind(adresse), env.BASE.prepare("SELECT COUNT(*) AS n FROM agendas")]);
  if (deja.results.length) return non("deja", 409); if (combien.results[0].n >= AGENDAS) return non("trop", 409);
  const r = await demander(adresse); if (r.quoi) return non(r.quoi, r.quoi === "muet" ? 502 : 400); r.fermer();   // l'adresse marche : son contenu sera lu ensuite, comme les autres fois
  const sien = r.tete.match(/^X-WR-CALNAME:(.*(?:\r?\n[ \t].*)*)/m)?.[1].replace(/\r?\n[ \t]/g, "").replace(/\\([\\;,])/g, "$1"), id = crypto.randomUUID();
  const pris = await env.BASE.prepare("INSERT OR IGNORE INTO agendas (id, nom, adresse, cree) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM agendas) < ?5 RETURNING id").bind(id, nomPropre(c.nom) || nomPropre(sien?.replace(/@.*$/, "")) || "Agenda", adresse, Date.now(), AGENDAS).first();
  return pris ? [200, { agendas: await liste(env), neuf: id }] : non("trop", 409);
}
// Le fichier d'un agenda, tel quel. Le début vérifié, la suite passe sans revenir dans notre code : 1 ms de calcul environ, quel que soit le
// poids. C'est l'appareil qui s'arrête à AGENDA_MAX ; la lecture chez Google s'arrête alors aussi. Rend [200, flux] ou [statut, { erreur }].
export async function passerAgenda(env, id) {
  const l = ID.test(id) && (await env.BASE.prepare("SELECT adresse FROM agendas WHERE id = ?").bind(id).first()); if (!l) return non("absent", 404);
  const r = await demander(l.adresse); if (r.quoi) return non(r.quoi, 502);
  const { readable, writable } = new (globalThis.IdentityTransformStream || TransformStream)(), e = writable.getWriter();
  (async () => {
    if (r.un.value?.byteLength) await e.write(r.un.value); e.releaseLock(); await r.reste().pipeTo(writable); r.fini();
  })().catch(() => { r.fermer(); });   // Google s'arrête en route, ou l'appareil est parti
  return [200, readable];
}
