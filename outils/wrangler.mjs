// L'outil de Cloudflare, celui installé dans node_modules par `npm ci` : toujours la même version, sous Mac, Linux et Windows.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const RACINE = dirname(dirname(fileURLToPath(import.meta.url))), WRANGLER = join(RACINE, "node_modules", "wrangler", "bin", "wrangler.js");
export const calme = (plus = {}) => ({ ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", NO_COLOR: "1", FORCE_COLOR: "0", WRANGLER_WRITE_LOGS: "false", ...plus });   // pas de journal sur le disque : il garderait le lien de la sauvegarde

// Lance wrangler et rend { code, sortie, erreur }. `entree` : un texte donné par l'entrée, jamais par la ligne de commande (les secrets).
// `voir` : la personne voit tout (la connexion à Cloudflare).
export function wrangler(args, { entree, voir = false, env = {}, max = 300000 } = {}) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, ["--no-warnings", WRANGLER, ...args], { cwd: RACINE, env: calme(env), stdio: [entree === undefined ? (voir ? "inherit" : "ignore") : "pipe", voir ? "inherit" : "pipe", voir ? "inherit" : "pipe"], windowsHide: true });
    let sortie = "", erreur = ""; p.stdout?.on("data", (d) => (sortie += d)); p.stderr?.on("data", (d) => (erreur += d));
    const couper = () => p.kill(); process.once("exit", couper); p.once("close", () => process.off("exit", couper));
    const fin = setTimeout(() => p.kill(), max); p.on("error", (e) => { clearTimeout(fin); ok({ code: 1, sortie, erreur: erreur + e.message }); }); p.on("close", (code) => { clearTimeout(fin); ok({ code: code ?? 1, sortie, erreur }); });
    if (entree !== undefined) p.stdin.end(entree);
  });
}
