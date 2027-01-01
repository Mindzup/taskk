// Rappels : les appareils qui reçoivent les notifications, ce qui leur est envoyé, et le passage de chaque minute (scheduled, voir
// worker.js) qui prévient des tâches. Un envoi est une ligne dans `envois`, rangée puis prise avant de partir : jamais deux fois le même.
// Quand une tâche prévient, et ce que dit la notification : public/app/moments.js, les mêmes règles que sur le téléphone.
import { empreinte, menage } from "./acces.js";
import { menageImages } from "./images.js";
import { SORTES } from "./gestes.js";
import { clesPosees, deB64, preparerEnvoi } from "./pousser.js";
import { AVANT_MAX, aFaire, rappelsPropres } from "../public/app/taches.js";
import { JOUR, SANS_HEURE, annonce, momentsDe, rappelsDe } from "../public/app/moments.js";
import { avecFuseau, decalage } from "../public/app/fuseau.js";
import { jourLocal, plus } from "../public/app/regles.js";

const MINUTE = 60e3, TARD = 10 * MINUTE, TOURS = 25, SIGNER = 3, VALABLE = 4 * 3600, GARDE = 30 * 864e5, ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HOTES = /^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$|^(?:[a-z0-9-]+\.)*notify\.windows\.com$/;
const APPAREILS = ["iPhone", "iPad", "Mac", "PC", "Android"];
const acces = async (env) => (await empreinte(env, "rappels")).slice(0, 24);
const numero = async (endpoint) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)))].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");

// Seuls les services d'envoi connus sont acceptés : le serveur n'écrit jamais ailleurs. (HOTE_ESSAI n'existe que sur le Mac, pour les essais.)
function adresse(env, endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1500) return null; let u; try { u = new URL(endpoint); } catch { return null; }
  return (u.protocol === "https:" && !u.port && HOTES.test(u.hostname)) || (env.HOTE_ESSAI && u.origin === env.HOTE_ESSAI) ? endpoint : null;
}
const lire = async (env, endpoint) => (adresse(env, endpoint) ? env.BASE.prepare("SELECT * FROM abonnements WHERE id = ?").bind(await numero(endpoint)).first() : null);
const mort = (env, id, raison) => env.BASE.prepare("UPDATE abonnements SET etat = 'expire', raison = ?2 WHERE id = ?1 AND etat = 'actif'").bind(id, raison || null).run();

export const cleRappels = (env) => ({ cle: clesPosees(env) ? env.RAPPELS_PUBLIQUE.trim() : null });

// L'appareil se présente : quand on active (activer: true), puis à chaque ouverture des réglages. Rend son état : actif, arrete ou expire.
export async function presenter(env, c, site, t = Date.now()) {
  const a = c?.abonnement, endpoint = adresse(env, a?.endpoint), p = deB64(a?.keys?.p256dh || ""), s = deB64(a?.keys?.auth || "");
  if (!clesPosees(env) || !endpoint || p.length !== 65 || p[0] !== 4 || s.length !== 16) return null;
  const id = await numero(endpoint), quoi = APPAREILS.includes(c.appareil) ? c.appareil : "Autre";
  return env.BASE.prepare(`INSERT INTO abonnements (id, endpoint, p256dh, auth, site, acces, appareil, cree, vu) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
    ON CONFLICT(id) DO UPDATE SET p256dh = ?3, auth = ?4, site = ?5, acces = ?6, appareil = ?7, vu = ?8, raison = CASE WHEN ?9 THEN NULL ELSE raison END, etat = CASE WHEN ?9 THEN 'actif' ELSE etat END RETURNING etat`)
    .bind(id, endpoint, a.keys.p256dh, a.keys.auth, site, await acces(env), quoi, t, c.activer === true ? 1 : 0).first();
}
export async function arreter(env, c) {
  const abo = await lire(env, c?.endpoint); if (!abo) return { etat: "arrete" };
  await env.BASE.batch([env.BASE.prepare("UPDATE abonnements SET etat = 'arrete' WHERE id = ?").bind(abo.id), env.BASE.prepare("UPDATE envois SET etat = 'remplace', moment = NULL WHERE abonnement = ? AND etat = 'attend'").bind(abo.id)]);
  return { etat: "arrete" };
}

// Ce que l'iPhone reçoit. « web_push: 8030 » : la forme déclarative d'Apple (iOS 18.4 et après), affichée par le système lui-même ; les
// autres navigateurs lisent les mêmes champs dans sw.js. Toucher la notification ouvre `navigate`.
const messageDEssai = (abo, id) => ({ web_push: 8030, notification: { title: "Essai réussi", body: "Touche pour ouvrir l’app.", lang: "fr", tag: id, navigate: `${abo.site}/#rappel=${id}`, silent: false } });

// La minute pleine qui vient, à 40 secondes au moins : de quoi verrouiller le téléphone. L'app dit l'heure exacte.
export const dansUneMinute = (t) => Math.ceil((t + 40e3) / MINUTE) * MINUTE;
export async function essai(env, c, t = Date.now()) {
  const abo = await lire(env, c?.endpoint); if (!clesPosees(env) || !abo) return null; if (abo.etat !== "actif") return { etat: abo.etat };
  const id = crypto.randomUUID(), du = c.minute === true ? dansUneMinute(t) : t;
  await env.BASE.batch([env.BASE.prepare("UPDATE envois SET etat = 'remplace' WHERE abonnement = ? AND etat = 'attend' AND sorte = 'essai'").bind(abo.id), env.BASE.prepare("INSERT INTO envois (id, abonnement, sorte, du) VALUES (?1, ?2, 'essai', ?3)").bind(id, abo.id, du)]);
  if (c.minute === true) return { etat: "prevu", du };
  const r = await envoyer(env, id, t); return { etat: r?.etat || "refuse", du, statut: r?.statut || 0 };
}
export async function ouvert(env, c, t = Date.now()) {
  if (typeof c?.id !== "string" || !ID.test(c.id)) return null;
  await env.BASE.prepare("UPDATE envois SET ouvert = ?2 WHERE id = ?1 AND ouvert IS NULL").bind(c.id, t).run(); return { ok: true };
}

// Un envoi : tout est lu d'abord, puis il est pris (attend → part), puis il part. Deux passages en même temps ne peuvent pas prendre la même
// ligne. Une base en panne avant qu'il soit pris le laisse en attente : le passage suivant recommence, dix minutes durant.
async function envoyer(env, id, t) {
  const e = await env.BASE.prepare("SELECT * FROM envois WHERE id = ? AND etat = 'attend'").bind(id).first(); if (!e) return null;
  const finir = async (etat, statut = 0, de = "attend") => { await env.BASE.prepare("UPDATE envois SET etat = ?2, statut = ?3, moment = CASE WHEN ?5 THEN moment END WHERE id = ?1 AND etat = ?4").bind(id, etat, statut, de, etat === "envoye" || etat === "attend" ? 1 : 0).run(); return { etat, statut }; };
  const abo = await env.BASE.prepare("SELECT * FROM abonnements WHERE id = ? AND etat = 'actif'").bind(e.abonnement).first();
  if (!abo || abo.acces !== (await acces(env))) return finir("remplace");   // arrêté depuis, ou code d'accès changé
  if (t - e.du > TARD) return finir("perime");
  const message = e.sorte === "tache" ? await messageDeTache(env, abo, e) : messageDEssai(abo, id); if (!message) return finir("remplace");   // déplacée, terminée ou supprimée entre-temps
  const lettre = await preparerEnvoi(env, abo, message, { ttl: e.sorte === "tache" ? VALABLE : 600 }, t);   // téléphone éteint ou sans réseau : le service garde un rappel quatre heures
  const pris = await env.BASE.prepare("UPDATE envois SET etat = 'part', tours = tours + 1, parti = ?2 WHERE id = ?1 AND etat = 'attend' RETURNING tours").bind(id, t).first(); if (!pris) return null;
  const r = await lettre();
  if (r.etat === "expire") await mort(env, abo.id, r.raison || String(r.statut));
  if (r.etat === "refuse") console.error("rappel refusé :", r.statut, r.raison);
  const encore = r.etat === "attend" ? pris.tours < TOURS : r.etat === "refuse" && [401, 403].includes(r.statut) && pris.tours < SIGNER;   // signature refusée : la suivante sera neuve
  return finir(encore ? "attend" : r.etat === "attend" ? "perime" : r.etat, r.statut, "part");
}
// --- Les rappels des tâches ---
// Chaque passage lit les tâches telles qu'elles sont à cette minute-là : déplacée, terminée, supprimée ou modifiée, une tâche n'a rien à
// « annuler ». Il prend les rappels tombés depuis le passage d'avant (dix minutes au plus, si un passage a manqué), jamais plus vieux :
// une tâche créée pour une heure déjà passée ne prévient pas, et activer les notifications ne fait pas remonter les anciens rappels.
const TACHES = SORTES.tache.colonnes, lireTaches = (l) => new Map(l.map((x) => [x.id, SORTES.tache.lire(x)]));
const parDefaut = (l) => { try { return rappelsPropres(JSON.parse(l?.rappels || "null")) ?? undefined; } catch { return undefined; } };
const REGLAGE = "SELECT rappels, fuseau FROM reglages LIMIT 1";
// Un rappel tel qu'il est écrit : le même, quel que soit le fuseau. Changer de fuseau ne le fait donc pas sonner deux fois.
const moment = (t, r) => (typeof r === "string" ? r : `${t.jour}T${t.heure || ""}|${r}`);
// Un premier tri, sous `avecFuseau` : l'heure écrite, décalée comme à cet instant. L'instant exact, le calcul le plus lourd du passage, n'est
// cherché que pour les rappels qui peuvent tomber maintenant (trois heures de marge de chaque côté, pour les changements d'heure).
const MARGE = 180 * MINUTE, proche = (t, defaut, debut, fin) => { const a = decalage(fin); return rappelsDe(t, defaut).some((r) => { const ms = (typeof r === "string" ? Date.parse(r + "Z") : Date.parse(`${t.jour}T${t.heure || SANS_HEURE}Z`) - r * MINUTE) - a; return !(ms < debut - MARGE || ms > fin + MARGE); }); };
async function preparer(env, fin) {
  const [rep, reg, abos] = await env.BASE.batch(["SELECT valeur FROM reperes WHERE cle = 'rappels'", REGLAGE, "SELECT id FROM abonnements WHERE etat = 'actif'"].map((x) => env.BASE.prepare(x)));
  const debut = Math.max(rep.results[0]?.valeur ?? fin - MINUTE, fin - TARD), lignes = []; if (debut >= fin) return;
  if (abos.results.length) {
    // Celles dont un rappel peut tomber maintenant, et leur tâche mère : une sous-tâche se tait quand sa mère est faite ou supprimée.
    const reglage = reg.results[0], auj = avecFuseau(reglage?.fuseau, () => jourLocal(fin)), { results } = await env.BASE.prepare(`WITH visees AS (SELECT id, parent FROM taches WHERE jour BETWEEN ?1 AND ?2 AND etat != 'supprimee' AND (heure IS NOT NULL OR rappels IS NOT NULL) UNION SELECT id, parent FROM taches WHERE rappels LIKE '%T%' AND etat != 'supprimee')
      SELECT ${TACHES} FROM taches WHERE id IN (SELECT id FROM visees UNION SELECT parent FROM visees)`).bind(plus(auj, -1), plus(auj, AVANT_MAX / JOUR + 1)).all();
    const defaut = parDefaut(reglage);
    avecFuseau(reglage?.fuseau, () => { for (const t of aFaire(lireTaches(results))) if (proche(t, defaut, debut, fin)) for (const { ms, r } of momentsDe(t, defaut)) if (ms > debut && ms <= fin) for (const a of abos.results) lignes.push([a.id, ms, t.id, moment(t, r)]); });
  }
  // Rangés d'abord, avec le repère, envoyés ensuite. Deux clés uniques (appareil, tâche, et l'instant ou l'heure écrite) font qu'un rappel n'est rangé qu'une fois,
  // même si deux passages se croisent.
  await env.BASE.batch([...lignes.map(([abo, du, tache, dit]) => env.BASE.prepare("INSERT OR IGNORE INTO envois (id, abonnement, sorte, du, tache, cle, moment) VALUES (?1, ?2, 'tache', ?3, ?4, ?5, ?6)").bind(crypto.randomUUID(), abo, du, tache, `${abo}|${tache}|${du}`, dit)),
    env.BASE.prepare("INSERT INTO reperes (cle, valeur) VALUES ('rappels', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = MAX(valeur, ?1)").bind(fin),
    ...(fin % 864e5 === 0 ? [env.BASE.prepare("DELETE FROM envois WHERE du < ?1 AND etat != 'attend'").bind(fin - GARDE)] : [])]);   // une fois par jour : les vieux envois s'en vont
}
// La notification d'une tâche, relue juste avant de partir. Rien si elle ne prévient plus à cet instant. `tag` : un par rappel, pour qu'un
// second envoi du même le remplace, et que « 5 min avant » puis « à l'heure » sonnent tous les deux.
async function messageDeTache(env, abo, e) {
  const [l, reg, pr] = await env.BASE.batch([env.BASE.prepare(`SELECT ${TACHES} FROM taches WHERE id = ?1 OR id = (SELECT parent FROM taches WHERE id = ?1)`).bind(e.tache), env.BASE.prepare(REGLAGE), env.BASE.prepare("SELECT nom FROM projets WHERE id = (SELECT projet FROM taches WHERE id = ?1)").bind(e.tache)]);
  const t = aFaire(lireTaches(l.results)).find((x) => x.id === e.tache), dit = t && avecFuseau(reg.results[0]?.fuseau, () => { const l = momentsDe(t, parDefaut(reg.results[0])).filter((x) => x.ms === e.du), m = l.find((x) => moment(t, x.r) === e.moment) || l[0]; return m && { ...annonce(t, m.r, m.ms, pr.results[0]?.nom), ecrit: moment(t, m.r) }; }); if (!dit) return null;
  const { titre, corps, ecrit } = dit;
  // En attente d'un nouvel essai, et ce n'est plus le même rappel (fuseau ou tâche changés entre-temps) : il prend le nom de celui qu'il annonce, ou se tait si celui-là a déjà sonné.
  if (e.moment && e.moment !== ecrit && !(await env.BASE.prepare("UPDATE OR IGNORE envois SET moment = ?2 WHERE id = ?1 RETURNING id").bind(e.id, ecrit).first())) return null;
  return { web_push: 8030, notification: { title: titre, body: corps, lang: "fr", tag: `${t.id}-${e.du / MINUTE}`, navigate: `${abo.site}/#rappel=${e.id}&tache=${t.id}`, silent: false } };
}

// Le passage de chaque minute : les rappels tombés sont rangés, puis ce qui est dû part. Rend le nombre d'envois traités.
export async function passage(env, t = Date.now()) {
  if (!clesPosees(env)) return 0;
  await preparer(env, Math.floor(t / MINUTE) * MINUTE).catch((e) => console.error("rappels des tâches :", String(e?.message || e).slice(0, 200)));   // le repère n'a pas bougé : le passage suivant reprend
  const { results } = await env.BASE.prepare("SELECT id FROM envois WHERE etat = 'attend' AND du <= ? ORDER BY du LIMIT 50").bind(t).all();
  await Promise.all(results.map((x) => envoyer(env, x.id, t).catch((e) => console.error("rappel :", String(e?.message || e).slice(0, 200))))); return results.length;
}
// Cloudflare lance le passage à une seconde quelconque de la minute. Il rattrape d'abord ce qui aurait manqué, puis attend la minute pleine
// qui vient et prévient à ce moment-là, avec les tâches telles qu'elles sont alors : un rappel de 14:30 part à 14:30, pas vers 14:30:30.
// Un compte gratuit a 10 ms de calcul par passage : une seule lecture dit d'abord s'il y a quelque chose à rattraper. Aucun appareil à
// prévenir : on note seulement où l'on en est.
export async function chaqueMinute(env, prevu = 0, attendre = (ms) => new Promise((ok) => setTimeout(ok, ms))) {
  const t = Math.max(prevu, Date.now()), pleine = Math.floor(t / MINUTE) * MINUTE; if (env.HOTE_ESSAI) return void (await passage(env, t));   // sur cet ordinateur, les essais disent eux-mêmes l'heure
  if (pleine % 864e5 === 3 * 3600e3) await Promise.all([menageImages(env, t), menage(env, t)]).catch((e) => console.error("ménage :", String(e?.message || e).slice(0, 200)));   // chaque jour à 3:00, heure universelle
  const [rep, abo, du] = (await env.BASE.batch(["SELECT valeur AS x FROM reperes WHERE cle = 'rappels'", "SELECT 1 AS x FROM abonnements WHERE etat = 'actif' LIMIT 1", "SELECT 1 AS x FROM envois WHERE etat = 'attend' LIMIT 1"].map((x) => env.BASE.prepare(x)))).map((r) => r.results[0]?.x || 0);
  if (!abo && !du) return void (await env.BASE.prepare("INSERT INTO reperes (cle, valeur) VALUES ('rappels', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = MAX(valeur, ?1)").bind(pleine).run());
  if (rep < pleine || du) await passage(env, t);
  const minute = (Math.floor(Date.now() / MINUTE) + 1) * MINUTE; await attendre(minute - Date.now()); await passage(env, Math.max(minute, Date.now()));
}
