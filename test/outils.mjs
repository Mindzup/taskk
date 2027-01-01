// Fausse base D1 en mémoire (node:sqlite), faux dossier de fichiers et fausse IA : les tests ne touchent ni Cloudflare ni le réseau.
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { nouvelles } from "../outils/cles-rappels.mjs";
import { enB64 } from "../src/pousser.js";
import { empreinteDuCode } from "../src/code.js";
import { PROJETS_ESSAI } from "./projets-essai.mjs";

registerHooks({ load(url, ctx, suite) {   // comme la règle Text de wrangler.jsonc
  if (url.endsWith(".html")) return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(readFileSync(new URL(url), "utf8"))}` };
  return suite(url, ctx);
} });

// La base telle que l'installation la crée, puis la même avec les projets inventés des essais.
export const baseNeuve = () => readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8")).join("\n");
export const migrations = () => baseNeuve() + PROJETS_ESSAI;
class Requete {
  constructor(base, sql, v = []) { Object.assign(this, { base, sql, v }); }
  bind(...v) { return new Requete(this.base, this.sql, v); }
  executer() { if (this.base.panne) throw new Error("base en panne"); this.base.journal.push(this.sql); return { results: this.base.db.prepare(this.sql).all(...this.v).map((l) => ({ ...l })) }; }
  async all() { return this.executer(); }
  async run() { return this.executer(); }
  async first() { return this.executer().results[0] ?? null; }
}
export class FausseD1 {
  constructor(sql) { this.db = new DatabaseSync(":memory:"); this.db.exec(sql); this.journal = []; }
  prepare(sql) { return new Requete(this, sql); }
  async batch(l) { return l.map((r) => r.executer()); }
  lignes(table) { return this.db.prepare(`SELECT * FROM ${table}`).all().map((l) => ({ ...l })); }
  photo() { return JSON.stringify(["idees", "projets", "journal", "essais", "taches", "filtres", "sections", "reglages", "abonnements", "envois", "reperes", "images", "images_taches", "images_octets", "agendas", "acces_ia", "acces", "liens"].map((t) => [t, this.lignes(t)])); }
}
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", png: "image/png", woff2: "font/woff2", webmanifest: "application/manifest+json" };
export const fichiers = { vus: [], async fetch(req) {   // comme le dossier public/ chez Cloudflare : « / » rend index.html
  const chemin = new URL(req.url).pathname; this.vus.push(chemin);
  const f = new URL("../public" + (chemin === "/" ? "/index.html" : chemin), import.meta.url);
  if (chemin.includes("..") || chemin === "/index.html" || !existsSync(f) || chemin.endsWith("/") && chemin !== "/") return new Response("Not found", { status: 404 });
  return new Response(readFileSync(f), { headers: { "Content-Type": TYPES[chemin.split(".").pop()] || TYPES.html, ETag: '"essai"' } });
} };
export const CODE = "code-d-essai-seulement-pour-les-tests-0123456789";
// L'accès comme après le premier écran : un secret du Worker, et l'empreinte du code dans la base.
export const CLE = "cle-d-essai-sans-valeur-0123456789abcdef";
const SEL = "sel-d-essai", EMPREINTE = await empreinteDuCode({ CLE }, SEL, CODE);
export const ACCES_ESSAI = `INSERT INTO acces (id, sel, empreinte, prenom, maj) VALUES ('code', '${SEL}', '${EMPREINTE}', 'Léa', 1);\n`;
export const CLES = await nouvelles();   // des clés d'envoi de notifications, neuves à chaque fois
export function monde(ia, sql = migrations() + ACCES_ESSAI) {
  const appels = [];
  return { CLE, CODE: `${CLE}|${EMPREINTE}`, ...CLES, BASE: new FausseD1(sql), FICHIERS: { ...fichiers, vus: [] }, appelsIA: appels,
    IA: { async run(modele, entree) { appels.push({ modele, ...entree, audio: entree.audio.length }); if (ia instanceof Error) throw ia; return ia ?? { text: " Une idée dictée. ", transcription_info: { duration: 3.2, duration_after_vad: 3.1 } }; } } };
}
export const SITE = "https://idees.exemple";
export const appel = (worker, env, chemin, { cookie, corps, json, octets, ...o } = {}) => worker.fetch(new Request(SITE + chemin, {
  redirect: "manual", method: corps || json || octets ? "POST" : "GET", ...o,
  headers: { ...(corps || json || octets || o.method === "POST" ? { Origin: SITE } : {}), ...(json ? { "Content-Type": "application/json" } : corps ? { "Content-Type": "application/x-www-form-urlencoded" } : octets ? { "Content-Type": "audio/mp4" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...o.headers },
  body: json ? JSON.stringify(json) : corps ? new URLSearchParams(corps) : octets,
}), env);
export async function entrer(worker, env) {
  const r = await appel(worker, env, "/connexion", { corps: { code: CODE } });
  return r.headers.get("Set-Cookie").split(";")[0];
}
let n = 0;
export const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
export const paris = (texte) => Date.parse(texte);   // écrire l'heure avec son décalage : "2027-03-20T23:30:00+01:00"
// Un faux téléphone : ses clés, et de quoi lire ce qu'il reçoit (l'inverse de src/pousser.js, écrit à part).
export async function telephone(nom = "un", service = "https://web.push.apple.com/") {
  const P256 = { name: "ECDH", namedCurve: "P-256" }, enc = new TextEncoder();
  const c = await crypto.subtle.generateKey(P256, true, ["deriveBits"]), pub = new Uint8Array(await crypto.subtle.exportKey("raw", c.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));
  return { endpoint: service + nom, abonnement: { endpoint: service + nom, keys: { p256dh: enB64(pub), auth: enB64(auth) } },
    async lire(corps) {
      const b = new Uint8Array(corps), sel = b.slice(0, 16), leur = b.slice(21, 86), commun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", leur, P256, false, []) }, c.privateKey, 256));
      const base = await hkdf(auth, commun, Buffer.concat([enc.encode("WebPush: info\0"), pub, leur]), 32), k = await crypto.subtle.importKey("raw", await hkdf(sel, base, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]);
      const clair = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: await hkdf(sel, base, enc.encode("Content-Encoding: nonce\0"), 12) }, k, b.slice(86))); if (clair.at(-1) !== 2) throw new Error("fin de message absente"); return JSON.parse(new TextDecoder().decode(clair.slice(0, -1)));
    } };
}
