// Accès par un code unique, choisi au premier écran (code.js). Le cookie contient une date de fin signée avec le code : changer le code déconnecte
// tous les appareils. 8 codes refusés en 15 minutes depuis une même connexion internet (200 toutes connexions réunies), et il faut attendre.
import { bonCode } from "./code.js";
const AN = 365 * 86400, NOM = "__Host-idees", ESSAIS = 8, EN_TOUT = 200, ATTENTE = 15 * 60000;
const enc = new TextEncoder(), hexa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export const pret = (env) => typeof env.CODE === "string" && env.CODE.length >= 24;
export async function empreinte(env, texte) {
  const cle = await crypto.subtle.importKey("raw", enc.encode("idees|" + env.CODE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hexa(await crypto.subtle.sign("HMAC", cle, enc.encode(texte)));
}
export function egal(a, b) { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; }

export async function cookie(env, t = Date.now()) {
  const fin = Math.floor(t / 1000) + AN;
  return `${NOM}=${fin}.${await empreinte(env, "session|" + fin)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${AN}`;
}
export const SORTIE = `${NOM}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// Secondes restantes de la session, ou 0
export async function session(req, env, t = Date.now()) {
  const m = (req.headers.get("Cookie") || "").match(/(?:^|;\s*)__Host-idees=(\d{10})\.([a-f0-9]{64})(?:;|$)/);
  if (!m || !pret(env)) return 0;
  const reste = Number(m[1]) - Math.floor(t / 1000);
  return reste > 0 && reste <= AN && egal(m[2], await empreinte(env, "session|" + m[1])) ? reste : 0;
}
export const aRenouveler = (reste) => reste < AN - 30 * 86400;

// Une connexion internet : l'adresse IPv4, ou les 64 premiers bits d'une adresse IPv6, même écrite en abrégé (« 2001:db8::1 »).
export function connexion(ip) { if (!ip.includes(":")) return ip; const [a, b] = ip.toLowerCase().split("::"), d = a ? a.split(":") : [], f = b ? b.split(":") : []; return (b === undefined ? d : [...d, ...Array(Math.max(0, 8 - d.length - f.length)).fill("0"), ...f]).slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":"); }
// Compteurs par quart d'heure. `quoi` sépare les usages ; avec `req`, chaque connexion internet a le sien. L'adresse elle-même n'est pas gardée.
async function cleEssai(env, req, quoi) {
  const ip = req ? req.headers.get("CF-Connecting-IP") || "local" : "";
  return (await empreinte(env, `essai|${quoi}|${connexion(ip)}`)).slice(0, 32);
}
export async function tropDEssais(env, req, quoi, max, t = Date.now()) {
  const { n } = await env.BASE.prepare("INSERT INTO essais (cle, n, fin) VALUES (?1, 1, ?2) ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN fin < ?3 THEN 1 ELSE n + 1 END, fin = CASE WHEN fin < ?3 THEN ?2 ELSE fin END RETURNING n")
    .bind(await cleEssai(env, req, quoi), t + ATTENTE, t).first();
  return n > max;
}

// → "oui" | "non" | "trop"
export async function essayer(req, env, code, t = Date.now()) {
  if (await tropDEssais(env, req, "code", ESSAIS, t)) return "trop";
  if (await tropDEssais(env, null, "code", EN_TOUT, t)) return "trop";
  if (!(await bonCode(env, code))) return "non";
  await env.BASE.prepare("DELETE FROM essais WHERE cle IN (?1, ?2)").bind(await cleEssai(env, req, "code"), await cleEssai(env, null, "code")).run();
  return "oui";
}
export const menage = (env, t = Date.now()) => env.BASE.prepare("DELETE FROM essais WHERE fin < ?").bind(t).run();
