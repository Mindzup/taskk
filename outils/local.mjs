// L'app sur cet ordinateur : une base neuve dans un dossier provisoire, le code d'essai des tests, aucune donnée personnelle.
// Rien ne sort de cet ordinateur (« --local ») : la dictée, qui passe par Cloudflare, n'y répond pas.
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export { CODE } from "../test/outils.mjs";
import { ACCES_ESSAI, CLE, CODE } from "../test/outils.mjs";
import { PROJETS_ESSAI } from "../test/projets-essai.mjs";
import { empreinteDuLien } from "../src/code.js";
import { WRANGLER, calme } from "./wrangler.mjs";
import { nouvelles } from "./cles-rappels.mjs";

const ICI = process.env.IDEES_CODE || dirname(dirname(fileURLToPath(import.meta.url))), W = ["--no-warnings", WRANGLER], npx = process.execPath;
export const PORT = Number(process.env.IDEES_PORT) || 8798, ADRESSE = `http://localhost:${PORT}`;
const CLES = await nouvelles();   // des clés d'envoi neuves à chaque essai ; les notifications partent vers HOTE_ESSAI, sur ce Mac
const env = calme({ CI: "1" });
export const LIEN = "lien-d-essai-sans-valeur-0123456789abcdef";   // celui du premier écran, pour une base neuve
const pause = (t) => new Promise((ok) => setTimeout(ok, t));
const repond = () => fetch(ADRESSE + "/robots.txt").then((r) => r.ok, () => false);

// IDEES_CODE : le dossier d'une autre version de l'app, pour la comparer à celle-ci (outils/identique.mjs).
// Crée la base d'essai (les migrations du projet) dans un dossier provisoire et rend ce dossier.
// Avec `modele` (un dossier déjà préparé), elle en part : les parties des parcours ont chacune leur base, créée une seule fois.
// `neuve` : comme juste après une installation (aucun projet, aucun code, le premier écran) ; sinon, les projets inventés et le code d'essai.
export async function preparer(modele, neuve = false) {
  const tmp = mkdtempSync(join(tmpdir(), "idees-essai-")); if (modele) { cpSync(modele, tmp, { recursive: true }); return tmp; }
  const jouer = (args) => new Promise((ok, ko) => { let t = ""; const p = spawn(npx, [...W, "d1", ...args, "--local", "--persist-to", tmp], { cwd: ICI, env, stdio: ["ignore", "ignore", "pipe"] }); p.stderr.on("data", (d) => (t += d)); p.on("exit", (c) => (c ? ko(new Error(t || "migrations : échec " + c)) : ok())); });
  await jouer(["migrations", "apply", "taskk"]);
  const graine = join(tmp, "graine.sql"); writeFileSync(graine, neuve ? `INSERT INTO liens (jeton, cree, fin) VALUES ('${await empreinteDuLien(LIEN)}', 1, 4102444800000);\n` : PROJETS_ESSAI + ACCES_ESSAI); await jouer(["execute", "taskk", "--yes", "--file", graine]);
  return tmp;
}
const tuer = (p, signal) => { try { if (process.platform === "win32") spawn("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); else process.kill(-p.pid, signal); } catch {} };   // avec ce qu'il a lancé
// Lance le Worker sur ce dossier. `arreter()` le coupe (la base reste dans le dossier), `effacer()` supprime le dossier.
export async function demarrer(tmp, journal = "ignore") {
  if (await repond()) throw new Error(`le port ${PORT} est déjà pris : arrête l'autre essai d'abord`);
  const dev = spawn(npx, [...W, "dev", "--port", String(PORT), "--inspector-port", String(PORT + 1000), "--ip", "127.0.0.1", "--persist-to", tmp, "--var", `CLE:${CLE}`, "--var", `RAPPELS_PUBLIQUE:${CLES.RAPPELS_PUBLIQUE}`, "--var", `RAPPELS_PRIVEE:${CLES.RAPPELS_PRIVEE}`, "--var", `HOTE_ESSAI:http://127.0.0.1:${PORT + 2000}`, "--local", "--show-interactive-dev-session=false"], { cwd: ICI, env, stdio: ["ignore", journal, "pipe"], detached: process.platform !== "win32" });
  let mort = false, plainte = ""; dev.stderr.on("data", (d) => { plainte = (plainte + d).slice(-600); if (journal === "inherit") process.stderr.write(d); }); dev.on("exit", () => (mort = true));
  for (let k = 0; k < 240 && !mort && !(await repond()); k++) await pause(250);
  if (mort || !(await repond())) { tuer(dev, "SIGKILL"); throw new Error("le Worker local n'a pas démarré : " + plainte.trim()); }
  return { async arreter() { if (mort) return; tuer(dev, "SIGTERM"); for (let k = 0; k < 40 && (!mort || (await repond())); k++) await pause(150); if (!mort) tuer(dev, "SIGKILL"); } };
}
export const effacer = (tmp) => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
