// Le code d'accès et le lien du premier écran. L'installation met en ligne une app sans code et un secret tiré au hasard (CLE), que
// personne ne lit. Le code est choisi dans l'app, depuis un lien qui ne sert qu'une fois et qui expire ; ni l'IA qui installe ni la base ne
// le connaissent : la base garde son empreinte, inutilisable sans CLE. « Code oublié » est un nouveau lien, créé depuis le compte Cloudflare.
import { ID_REGLAGES, couleurValide } from "../public/app/couleur.js";
import { DOFFICE, fuseauValide, nomSur } from "../public/app/fuseau.js";
import { egal } from "./acces.js";
import { reglerProjet } from "./gestes.js";

const enc = new TextEncoder(), hexa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const CODE_MIN = 8, CODE_MAX = 200, PROJETS_MAX = 12;
export const cleValide = (env) => typeof env.CLE === "string" && env.CLE.length >= 32;
const LIRE = "SELECT sel, empreinte, prenom FROM acces WHERE id = 'code'", gardes = new WeakMap();

async function sceller(cle, texte) {
  const k = await crypto.subtle.importKey("raw", enc.encode(cle), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hexa(await crypto.subtle.sign("HMAC", k, enc.encode(texte)));
}
export const empreinteDuCode = (env, sel, code) => sceller(env.CLE, `code|${sel}|${String(code).trim()}`);
export const empreinteDuLien = async (jeton) => hexa(await crypto.subtle.digest("SHA-256", enc.encode("lien|" + jeton)));

// L'environnement avec sa clé de signature : CODE = CLE et l'empreinte du code. Changer de code déconnecte donc tous les appareils et arrête
// leurs rappels (acces.js, rappels.js). Sans code choisi, CODE manque : l'app reste fermée. `garde` : pour les fichiers de l'app, une
// lecture de moins d'une minute suffit ; les données, elles, relisent toujours l'accès.
export async function ouvrir(env, garde = 0, t = Date.now()) {
  const { CODE, ...suite } = env; if (!cleValide(env)) return suite;
  let g = gardes.get(env.BASE);
  if (!g || t - g.t >= garde) { try { const ligne = await env.BASE.prepare(LIRE).first(); g = { ligne, t }; if (ligne) gardes.set(env.BASE, g); else gardes.delete(env.BASE); } catch (e) { if (!g || !garde) throw e; } }   // base muette : les fichiers de l'app s'ouvrent encore
  return g.ligne ? { ...suite, CODE: `${env.CLE}|${g.ligne.empreinte}`, SEL: g.ligne.sel, EMPREINTE: g.ligne.empreinte, PRENOM: g.ligne.prenom || "" } : suite;
}
export const bonCode = async (env, code) => egal(await empreinteDuCode(env, env.SEL, code), env.EMPREINTE);

// Trop court, ou de ceux qu'on essaie en premier : rien ne protège l'app à part lui. Un mot seul (avec ou sans chiffres), une date ou un
// numéro de téléphone sont dans toutes les listes : il en faut deux, ou 14 caractères.
const PLAT = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), SUITES = ["01234567890123456789", "98765432109876543210", "abcdefghijklmnopqrstuvwxyz", "azertyuiopqsdfghjklmwxcvbn", "qwertyuiopasdfghjklzxcvbnm", "qwertzuiopasdfghjklyxcvbnm"];
const COURANTS = /^(?:(?:mon)?(?:motdepasse|password|passw0rd|code(?:dacces)?|taskk|azerty|qwerty|qwertz|bonjour|soleil|jetaime|iloveyou|admin|administrateur|bienvenue|welcome|cloudflare|amour)+[0-9]{0,4}|p?ssw[o0]rd[0-9]*|1q2w3e4r(?:5t)?|q1w2e3r4(?:t5)?|1a2z3e4r(?:5t)?|a1z2e3r4(?:t5)?|1qaz2wsx(?:3edc)?|zaq12wsx|a1b2c3d4(?:e5)?)$/;
const SEUL = /^(?:\p{L}+\d*|\d+\p{L}*)[!?.*]*$/u, FACILE = "Trop facile à deviner. Deux mots, par exemple.";
export function refusDuCode(code) {
  const c = String(code ?? "").trim(), p = PLAT(c);
  if (c.length < CODE_MIN) return `Au moins ${CODE_MIN} caractères.`; if (c.length > CODE_MAX) return "Code trop long.";
  if (new Set(c).size < 4 || SUITES.some((s) => p.length > 3 && s.includes(p)) || COURANTS.test(p)) return FACILE;
  if ((c.length < 14 && SEUL.test(c)) || (p.length < 14 && /^\d+$/.test(p))) return FACILE;
  return "";
}

// Où en est un lien : "neuf" (premier écran), "code" (code oublié), ou "" (inconnu, déjà servi ou expiré).
export async function etatDuLien(env, jeton, t = Date.now()) {
  if (typeof jeton !== "string" || !/^[A-Za-z0-9_-]{32,64}$/.test(jeton)) return "";
  const [l, a] = await env.BASE.batch([env.BASE.prepare("SELECT jeton FROM liens WHERE jeton = ?1 AND servi IS NULL AND fin > ?2").bind(await empreinteDuLien(jeton), t), env.BASE.prepare("SELECT id FROM acces WHERE id = 'code'")]);
  return !l.results.length ? "" : a.results.length ? "code" : "neuf";
}
// Le fuseau du premier écran : celui de l'appareil ; s'il le cache (« UTC »), celui que Cloudflare devine d'après la connexion.
export const fuseauDuDebut = (...l) => nomSur(l.find((z) => fuseauValide(z) && !/^(?:Etc\/|UTC|GMT)/.test(z)) ?? DOFFICE);
// Le lien est utilisé et le code posé d'un seul bloc : deux envois en même temps, un seul passe. Rend { erreur } ou { ok, neuf }.
export async function poserCode(env, c, t = Date.now()) {
  const etat = cleValide(env) ? await etatDuLien(env, c?.jeton, t) : ""; if (!etat) return { erreur: "Ce lien a déjà servi ou a expiré.", lien: true };
  const refus = refusDuCode(c.code); if (refus) return { erreur: refus };
  const neuf = etat === "neuf", lien = await empreinteDuLien(c.jeton), sel = crypto.randomUUID(), mots = (s, n) => String(s ?? "").replace(/[\p{C}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, n), BON = "FROM liens WHERE jeton = ?1 AND servi IS NULL AND fin > ?2";
  const r = await env.BASE.batch([
    env.BASE.prepare(`INSERT INTO acces (id, sel, empreinte, prenom, maj) SELECT 'code', ?3, ?4, ?5, ?2 ${BON} ON CONFLICT(id) DO UPDATE SET sel = ?3, empreinte = ?4, maj = ?2`).bind(lien, t, sel, await empreinteDuCode(env, sel, c.code), (neuf && mots(c.prenom, 40)) || null),
    ...(neuf ? [env.BASE.prepare(`INSERT INTO reglages (id, couleur, fuseau, maj) SELECT ?3, ?4, ?5, ?2 ${BON} ON CONFLICT(id) DO UPDATE SET couleur = COALESCE(?4, couleur), fuseau = COALESCE(?5, fuseau), maj = ?2`).bind(lien, t, ID_REGLAGES, couleurValide(c.couleur) ? c.couleur.toLowerCase() : null, fuseauValide(c.fuseau) ? nomSur(c.fuseau) : null)] : []),
    env.BASE.prepare("DELETE FROM essais"),
    env.BASE.prepare("UPDATE liens SET servi = ?2 WHERE jeton = ?1 AND servi IS NULL AND fin > ?2 RETURNING jeton").bind(lien, t),
  ]);
  if (!r.at(-1).results.length) return { erreur: "Ce lien a déjà servi ou a expiré.", lien: true };
  gardes.delete(env.BASE);
  // Les premiers projets, facultatifs. Le nom sert de mot-clé : « affiche pour Papioca » ira dans Papioca.
  if (neuf) for (const nom of [...new Set((Array.isArray(c.projets) ? c.projets : []).map((p) => mots(p, 40)).filter(Boolean))].slice(0, PROJETS_MAX)) await reglerProjet(env, { nom, mots: nom.length > 2 ? [nom] : [] }).catch(() => {});
  return { ok: true, neuf };
}
