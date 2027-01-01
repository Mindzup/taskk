// Les accès donnés à une IA (Claude Code, Codex, Cursor…) : les créer, les reconnaître, les couper, et annuler ce qu'une IA a changé.
// La clé (256 bits tirés au hasard) est montrée une seule fois ; seule son empreinte est gardée. Elle n'ouvre que /mcp (mcp.js), jamais l'app.
import { empreinte } from "./acces.js";
import { SORTES, recevoir } from "./gestes.js";
import { ID, sorte } from "../public/app/regles.js";
import { aDefaire } from "../public/app/changements.js";

export const ACCES = 10, PAR_MINUTE = 60, PAR_JOUR = 2000, MINUTE = 60e3, JOUR = 864e5, PAGE = 200;
const FORME = /^taskk_[A-Za-z0-9_-]{43}$/;
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const neuve = () => "taskk_" + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const repere = async (env) => (await empreinte(env, "ia|code")).slice(0, 16);

// À qui est cette clé ? Compte la demande et note l'heure, en une seule écriture. Rend l'accès, { trop: secondes } ou null.
export async function reconnaitre(env, entete, t = Date.now()) {
  const cle = /^Bearer +(\S+)$/i.exec(entete || "")?.[1]; if (!cle || !FORME.test(cle)) return null;   // pas la forme d'une clé : la base n'est même pas lue
  const a = await env.BASE.prepare(`UPDATE acces_ia SET vu = ?2, n = CASE WHEN fin <= ?2 THEN 1 ELSE n + 1 END, fin = CASE WHEN fin <= ?2 THEN ?2 + ${MINUTE} ELSE fin END, nj = CASE WHEN finj <= ?2 THEN 1 ELSE nj + 1 END, finj = CASE WHEN finj <= ?2 THEN ?2 + ${JOUR} ELSE finj END WHERE empreinte = ?1 AND coupe IS NULL RETURNING id, nom, droit, n, fin, nj, finj`).bind(await sha(cle), t).first();
  if (!a) return null; const fin = a.nj > PAR_JOUR ? a.finj : a.n > PAR_MINUTE ? a.fin : 0;
  return fin ? { trop: Math.max(1, Math.ceil((fin - t) / 1000)) } : { id: a.id, nom: a.nom, droit: a.droit };
}

const LISTE = "SELECT id, nom, droit, cree, vu FROM acces_ia WHERE coupe IS NULL ORDER BY cree, id";
export const resumeIa = "SELECT (SELECT COUNT(*) FROM acces_ia WHERE coupe IS NULL) AS n, (SELECT group_concat(DISTINCT repere) FROM acces_ia WHERE coupe IS NULL) AS reperes, EXISTS (SELECT 1 FROM journal WHERE acces IS NOT NULL) AS fait";
// Ce que l'app en sait à chaque lecture : combien d'accès, si une IA a déjà changé quelque chose, et si le code d'accès a changé depuis.
export async function direIa(env, l) { return { n: l?.n || 0, fait: !!l?.fait, code: !!l?.n && l.reperes !== (await repere(env)) }; }
const tout = async (env, plus = {}) => { const [l, r] = await env.BASE.batch([env.BASE.prepare(LISTE), env.BASE.prepare(resumeIa)]); return [200, { acces: l.results, ia: await direIa(env, r.results[0]), ...plus }]; };
const non = (erreur, statut = 400) => [statut, { erreur }];

// { nom, droit } crée · { couper: id } ou { couper: "tout" } · { garder: true } : le code a changé, les accès restent · { annuler: lot }
export async function reglerIa(env, c, t = Date.now()) {
  if (!c || typeof c !== "object") return non("Envoi illisible.");
  if (c.couper !== undefined) {
    if (c.couper !== "tout" && !(typeof c.couper === "string" && ID.test(c.couper))) return non("Accès inconnu.", 404);
    await env.BASE.prepare(`UPDATE acces_ia SET coupe = ?1, empreinte = NULL WHERE coupe IS NULL${c.couper === "tout" ? "" : " AND id = ?2"}`).bind(...(c.couper === "tout" ? [t] : [t, c.couper])).run();
    await env.BASE.prepare("DELETE FROM acces_ia WHERE coupe IS NOT NULL AND id NOT IN (SELECT acces FROM journal WHERE acces IS NOT NULL)").run(); return tout(env);   // un accès coupé ne reste que pour dire qui a fait quoi
  }
  if (c.garder === true) { await env.BASE.prepare("UPDATE acces_ia SET repere = ? WHERE coupe IS NULL").bind(await repere(env)).run(); return tout(env); }
  if (c.annuler !== undefined) return typeof c.annuler === "string" && ID.test(c.annuler) ? annulerLot(env, c.annuler, t) : non("Changement inconnu.", 404);
  const nom = String(c.nom ?? "").replace(/\s+/g, " ").trim().slice(0, 40); if (!nom) return non("Donne un nom à cet accès."); if (!["lire", "modifier"].includes(c.droit)) return non("Choisis ce que l’IA peut faire.");
  const cle = neuve(), id = crypto.randomUUID();
  const pris = await env.BASE.prepare("INSERT INTO acces_ia (id, nom, droit, empreinte, repere, cree) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM acces_ia WHERE coupe IS NULL) < ?7 RETURNING id").bind(id, nom, c.droit, await sha(cle), await repere(env), t, ACCES).first();
  return pris ? tout(env, { cle, neuf: id }) : non(`${ACCES} accès au plus. Coupes-en un d’abord.`, 409);
}
export const lireIa = (env) => tout(env);

// --- Ce que les IA ont changé ---
// Un geste, ce qu'était la chose avant (`avant`) et ce qu'elle est devenue (`apres` : l'état d'avant le geste suivant, rien = son état d'aujourd'hui).
const GESTES = `SELECT j.rowid AS rang, j.op, j.idee AS id, j.type, j.recu, j.avant, j.annule, j.acces, j.lot, (SELECT x.avant FROM journal x WHERE x.idee = j.idee AND x.rowid > j.rowid AND x.avant IS NOT NULL ORDER BY x.rowid LIMIT 1) AS apres FROM journal j`;
// La personne a-t-elle touché à cette chose, à ses sous-tâches ou à ses images après l'IA ? Ses « Annuler », et ce qu'elle a elle-même annulé, ne comptent pas.
const TOUCHEE = "SELECT 1 FROM journal y WHERE y.rowid > ?2 AND y.acces IS NULL AND NOT COALESCE(y.annule, 0) AND y.type NOT LIKE '%annuler' AND (y.idee = ?1 OR y.idee IN (SELECT id FROM taches WHERE parent = ?1) OR y.idee IN (SELECT id FROM images WHERE idee = ?1) OR y.idee IN (SELECT id FROM images_taches WHERE tache = ?1)) LIMIT 1";
const json = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const lireGeste = (l) => ({ op: l.op, id: l.id, type: l.type, avant: json(l.avant), apres: json(l.apres) });
// Les plus récents d'abord, par demande. `avant` : la suite de la liste, à partir de ce rang.
export async function changements(env, avant = 0) {
  const [g, a] = await env.BASE.batch([env.BASE.prepare(`${GESTES} WHERE j.acces IS NOT NULL AND j.rowid < ?1 ORDER BY j.recu DESC, j.rowid DESC LIMIT ${PAGE + 1}`).bind(avant > 0 ? avant : Number.MAX_SAFE_INTEGER), env.BASE.prepare("SELECT id, nom FROM acces_ia")]);
  const noms = new Map(a.results.map((x) => [x.id, x.nom])), lots = new Map(), plein = g.results.length > PAGE;
  for (const l of g.results) { if (!lots.has(l.lot)) lots.set(l.lot, { lot: l.lot, t: l.recu, nom: noms.get(l.acces) || "IA", annule: false, rang: l.rang, gestes: [] }); const x = lots.get(l.lot); x.annule ||= !!l.annule; x.rang = Math.min(x.rang, l.rang); x.gestes.unshift(lireGeste(l)); }
  const liste = [...lots.values()]; if (plein && liste.length > 1) liste.pop();   // la dernière demande est peut-être coupée en deux : elle viendra avec la suite
  return { liste, suite: plein ? Math.min(...liste.map((x) => x.rang)) : 0 };
}
// Annuler une demande entière. Seul ce que l'IA a changé revient, et seulement si personne n'y a touché depuis : ce qu'on a fait après à la main reste.
export async function annulerLot(env, lot, t = Date.now()) {
  const { results } = await env.BASE.prepare(`${GESTES} WHERE j.lot = ?1 AND j.acces IS NOT NULL ORDER BY j.rowid DESC`).bind(lot).all(); if (!results.length) return non("Changement inconnu.", 404);
  if (results.some((l) => l.annule)) return [200, { deja: true }];
  for (const l of results) if (["creer", "t.creer", "corbeille", "t.supprimer", "restaurer", "t.remettre", "t.decocher"].includes(l.type) && (await env.BASE.prepare(TOUCHEE).bind(l.id, l.rang).first())) return [200, { rien: true, reste: true }];   // ajoutée, jetée ou ramenée par l'IA, puis reprise à la main : elle est à la personne
  const gestes = []; let reste = false;
  for (const l of results) {
    const s = sorte({ type: l.type }), S = SORTES[s], x = await env.BASE.prepare(`SELECT ${S.colonnes} FROM ${S.table} WHERE id = ?`).bind(l.id).first(), d = aDefaire(s, lireGeste(l), x && S.lire(x)); if (d.reste) reste = true;
    if (d.geste) gestes.push({ op: crypto.randomUUID(), [s === "idee" ? "idee" : "sur"]: l.id, t, v: 64, ...d.geste });
  }
  const r = gestes.length ? await recevoir(env, gestes, t) : {}; if (gestes.length) await env.BASE.prepare("UPDATE journal SET annule = 1 WHERE lot = ?").bind(lot).run();
  return [200, { ...r, rien: !gestes.length, reste }];
}
