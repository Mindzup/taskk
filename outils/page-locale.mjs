// La page ouverte sur cet ordinateur à la fin : un QR code pour l'iPhone, un bouton pour continuer ici. Le lien du premier écran n'est écrit
// que là (et pas dans la conversation avec l'IA) : il ouvre l'app une seule fois, et expire.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enSvg, qr } from "./qr.mjs";
import { RACINE } from "./wrangler.mjs";

const DOSSIER = join(RACINE, ".taskk"), PAGE = join(DOSSIER, "ouvrir.html");
export const oublierPage = () => rmSync(PAGE, { force: true });
export function ecrirePage(adresse, { oubli = false, heures = 24 } = {}) {
  mkdirSync(DOSSIER, { recursive: true });
  const police = readFileSync(join(RACINE, "public", "app", "geist.woff2")).toString("base64"), icone = readFileSync(join(RACINE, "public", "icones", "blanc-liste-180.png")).toString("base64");
  writeFileSync(PAGE, `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer"><title>Taskk</title><style>
@font-face{font-family:Geist;font-weight:100 900;src:url(data:font/woff2;base64,${police}) format("woff2")}
:root{color-scheme:light dark;--fond:#fafafa;--encre:#0f0f0f;--doux:#525252;--filet:#dedede}@media(prefers-color-scheme:dark){:root{--fond:#000;--encre:#fbfbfb;--doux:#aaa;--filet:#262626}}
*{box-sizing:border-box;margin:0}body{min-height:100vh;display:grid;place-items:center;padding:32px 20px;background:var(--fond);color:var(--encre);font:500 17px/1.3 Geist,-apple-system,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:340px}.i{width:72px;height:72px;border-radius:17px;display:block;margin-bottom:22px;box-shadow:0 0 0 1px var(--filet)}h1{font-size:28px;line-height:34px;font-weight:560;letter-spacing:-.025em}
p{margin-top:6px;font-size:15px;line-height:20px;font-weight:400;letter-spacing:0;color:var(--doux);text-wrap:pretty}svg{display:block;width:100%;margin:26px 0 18px;border-radius:22px;box-shadow:0 0 0 1px var(--filet)}
a{display:grid;place-items:center;height:54px;border-radius:27px;background:var(--encre);color:var(--fond);font-weight:600;text-decoration:none}a:focus-visible{outline:2px solid var(--encre);outline-offset:3px}
@media(min-width:800px){main{max-width:720px;display:grid;grid-template-columns:1fr 340px;column-gap:72px;row-gap:28px}main>:first-child{align-self:end}svg{margin:0;grid-area:1/2/span 2}}</style>
<main><div><img class="i" alt="" src="data:image/png;base64,${icone}"><h1>${oubli ? "Nouveau code" : "Taskk est en ligne"}</h1><p>Scannez avec l’appareil photo de votre téléphone.</p></div>${enSvg(qr(adresse), 3)}<div class="s"><a href="${adresse}">Ouvrir sur cet ordinateur</a><p style="margin-top:16px">Ce lien marche ${heures} heures, jusqu’à ce que le code soit choisi. Ne le partagez pas.</p></div></main></html>\n`, { mode: 0o600 });
  return PAGE;
}
export function ouvrirFichier(f) {
  const [c, a] = process.platform === "darwin" ? ["open", [f]] : process.platform === "win32" ? ["explorer.exe", [f]] : ["xdg-open", [f]];
  return new Promise((ok) => { try { const p = spawn(c, a, { stdio: "ignore", detached: true }); p.on("error", () => ok(false)); p.on("spawn", () => { p.unref(); ok(true); }); } catch { ok(false); } });
}
