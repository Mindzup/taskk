// Le compte Cloudflare de la personne : la connexion (par wrangler, dans le navigateur, sans clé à copier) et les quelques appels que
// wrangler ne sait pas faire. Le jeton reste en mémoire : il n'est ni affiché ni écrit.
import { wrangler } from "./wrangler.mjs";

const API = (process.env.CLOUDFLARE_API_BASE_URL || "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
let jeton = "";
export const enJson = (t) => { const k = String(t).search(/[[{]/); try { return JSON.parse(String(t).slice(k)); } catch { return null; } };

// Les comptes ouverts sur cet ordinateur : [{ id, name }], ou null si personne n'est connecté.
export async function comptes() {
  const r = await wrangler(["whoami", "--json"], { max: 60000 }), d = enJson(r.sortie); if (r.code || !d || d.loggedIn === false) return null;
  const t = enJson((await wrangler(["auth", "token", "--json"], { max: 60000 })).sortie); if (!t?.token) return null; jeton = t.token;
  return (d.accounts || []).map(({ id, name }) => ({ id, name }));
}
// Ouvre la page « Autoriser » de Cloudflare et attend le clic (deux minutes au plus, c'est la limite de wrangler). Seulement les droits dont
// Taskk se sert : lire le compte, mettre en ligne un programme, gérer sa base. `complete` : tous ceux que wrangler demande d'habitude.
const DROITS = ["account:read", "user:read", "workers:write", "workers_scripts:write", "d1:write", "ai:write"];
export const connecter = async (sansOuvrir, complete) => (await wrangler(["login", ...(sansOuvrir ? ["--browser=false"] : []), ...(complete ? [] : ["--scopes", ...DROITS])], { voir: true, max: 150000 })).code === 0;

export class Refus extends Error { constructor(chemin, statut, erreurs) { super(erreurs.map((e) => `${e.message} (${e.code})`).join(" ; ") || `réponse ${statut}`); Object.assign(this, { chemin, statut, codes: erreurs.map((e) => e.code) }); } }
export async function api(methode, chemin, corps) {
  let r, d = null; for (let k = 0; ; k++) {
    try { r = await fetch(API + chemin, { method: methode, headers: { Authorization: "Bearer " + jeton, ...(corps ? { "Content-Type": "application/json" } : {}) }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(30000) }); } catch (e) { if (k < 2) { await new Promise((ok) => setTimeout(ok, 1500)); continue; } throw new Error("Cloudflare ne répond pas : " + (e?.cause?.code || e.message)); }
    d = await r.json().catch(() => null); if ((r.status === 429 || r.status >= 500) && k < 2 && methode === "GET") { await new Promise((ok) => setTimeout(ok, 2000)); continue; } break;
  }
  if (!r.ok || !d?.success) throw new Refus(chemin, r.status, d?.errors || []);
  return d.result;
}
// La base, par l'API : une requête et ses valeurs, rend les lignes.
export const requete = async (compte, base, sql, params = []) => (await api("POST", `/accounts/${compte}/d1/database/${base}/query`, { sql, params }))[0]?.results || [];

// L'adresse du compte, « quelque-chose.workers.dev ». Un compte neuf n'en a pas : elle est créée, avec un nom au hasard.
export async function sousDomaine(compte) {
  try { const s = (await api("GET", `/accounts/${compte}/workers/subdomain`))?.subdomain; if (s) return { nom: s, neuf: false }; } catch (e) { if (!(e instanceof Refus) || !(e.codes.includes(10007) || e.statut === 404)) throw e; }
  for (let k = 0; k < 5; k++) {
    const nom = "app-" + [...crypto.getRandomValues(new Uint8Array(6))].map((x) => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");
    try { return { nom: (await api("PUT", `/accounts/${compte}/workers/subdomain`, { subdomain: nom }))?.subdomain || nom, neuf: true }; } catch (e) { if (!(e instanceof Refus) || k === 4 || !(e.statut === 409 || e.codes.includes(10031) || e.codes.includes(10036))) throw e; }   // déjà pris : un autre
  }
}
