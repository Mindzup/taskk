// L'outil unique de Taskk. « node outils/taskk.mjs installer » fait tout ; « etat » dit où l'on en est.
// Chaque commande se relance sans risque : ce qui existe déjà est repris, rien n'est effacé, aucune clé n'est affichée.
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { sansAgendas } from "./copie.mjs";

const RACINE = dirname(dirname(fileURLToPath(import.meta.url))), ici = (...x) => join(RACINE, ...x), ETAT = ici(".taskk", "etat.json"), REGLAGE = ici("wrangler.compte.json"), HEURES = 24;
const DEPOT = process.env.TASKK_DEPOT || "https://github.com/Mindzup/taskk", WIN = process.platform === "win32";
const [demande = "aide", ...args] = process.argv.slice(2), commande = /^(?:-h|--?help|help)$/.test(demande) ? "aide" : demande, drapeau = (n) => args.includes("--" + n), valeur = (n) => { const k = args.indexOf("--" + n); return k >= 0 ? args[k + 1] : undefined; };
const dire = (...x) => console.log(...x), fait = (x) => dire("✓ " + x), pause = (t) => new Promise((ok) => setTimeout(ok, t));
class Arret extends Error { constructor(m, code = 1) { super(m); this.code = code; } }
const lireJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const etat = { compte: null, nom: null, base: null, adresse: null, versions: [], ...lireJson(ETAT) };
const garder = (plus = {}) => { Object.assign(etat, plus); mkdirSync(dirname(ETAT), { recursive: true }); writeFileSync(ETAT, JSON.stringify(etat, null, 2) + "\n"); };
const version = () => lireJson(ici("package.json"))?.version || "?";

const AIDE = `Taskk, version ${version()}

  installer        met Taskk en ligne sur votre compte Cloudflare, puis ouvre une page avec un QR code ; se relance sans risque
  etat             dit où l'on en est, sans rien changer
  mettre-a-jour    sauvegarde, récupère la nouvelle version, la teste, la met en ligne, vérifie
  publier          remet en ligne le dossier tel qu'il est (après une modification), avec une sauvegarde d'abord
  revenir          remet en ligne la version d'avant ; vos tâches et vos idées ne bougent pas
  sauvegarde       copie toute la base dans sauvegardes/
  code-oublie      ouvre une page avec un nouveau QR code, pour choisir un code (le premier, ou un autre)

  --compte <numéro ou identifiant>   quel compte Cloudflare, s'il y en a plusieurs
  --sans-ouvrir                      n'ouvre aucune fenêtre ; affiche l'adresse à ouvrir
  --autorisation-complete            redemande l'autorisation de Cloudflare, avec tous les droits habituels de son outil`;

// --- Le compte, la base, l'app -----------------------------------------------------------------------------
function preparer() {
  const [a, b] = process.versions.node.split(".").map(Number); if (a < 22 || (a === 22 && b < 19)) throw new Arret(`Node ${process.versions.node} est trop ancien : il faut Node 22.19 ou plus récent (https://nodejs.org, version LTS).`);
  const voulue = lireJson(ici("package.json")).dependencies.wrangler, la = lireJson(ici("node_modules", "wrangler", "package.json"))?.version; if (la === voulue) return;
  dire("Préparation (une minute environ)…"); const r = spawnSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: RACINE, encoding: "utf8", shell: WIN });
  if (r.status) throw new Arret("npm n'a pas pu préparer le dossier :\n" + ((r.stdout || "") + (r.stderr || r.error?.message || "")).slice(-1500)); fait("Outils prêts");
}
let C;   // outils/compte.mjs, W : outils/wrangler.mjs, chargés une fois les dépendances là
let W;
async function connexion({ ouvrir = true } = {}) {
  C = await import("./compte.mjs"); W = (await import("./wrangler.mjs")).wrangler;
  const complete = drapeau("autorisation-complete"); let l = complete && ouvrir ? null : await C.comptes();
  if (!l) {
    if (!ouvrir) return null;
    dire("\nUne page Cloudflare s'ouvre dans le navigateur. Connectez-vous, puis cliquez sur « Autoriser ».\nVous avez deux minutes. Trop court, ou pas encore de compte ? Créez-le, confirmez l'e-mail reçu, puis relancez la même commande.\n(Les lignes en anglais viennent de l'outil officiel de Cloudflare.)\n");
    if (!(await C.connecter(drapeau("sans-ouvrir"), complete)) || !(l = await C.comptes())) throw new Arret("Cloudflare n'a pas reçu l'autorisation à temps. Rien n'est perdu : relancez la même commande et cliquez sur « Autoriser ».", 3);
  }
  if (!l.length) throw new Arret("Ce compte Cloudflare n'est pas encore utilisable. Ouvrez https://dash.cloudflare.com, confirmez votre adresse e-mail, puis relancez la même commande.");
  const voulu = valeur("compte"), choisi = voulu ? l.find((c) => c.id === voulu) || l[Number(voulu) - 1] : l.find((c) => c.id === etat.compte) || (l.length === 1 ? l[0] : null);
  if (!choisi) { if (!ouvrir) return null; throw new Arret(`Plusieurs comptes Cloudflare sont ouverts sur cet ordinateur. Lequel utiliser ?\n\n${l.map((c, k) => `  ${k + 1}. ${c.name}`).join("\n")}\n\nRelancez la même commande avec le numéro choisi, ainsi : --compte <numéro>`, 2); }
  if (etat.compte && etat.compte !== choisi.id) { Object.assign(etat, { nom: null, base: null, adresse: null, versions: [] }); }
  etat.compte = choisi.id; fait(`Compte Cloudflare : ${choisi.name}`); return choisi;
}
const c = (x = "") => `/accounts/${etat.compte}${x}`, sql = (q, v) => C.requete(etat.compte, etat.base.id, q, v);
const existe = async (chemin) => { try { return await C.api("GET", chemin); } catch (e) { if (e.statut === 404 || e.codes?.includes(10007) || e.codes?.includes(7404)) return null; throw e; } };
const liaisons = async (nom) => { const r = await existe(c(`/workers/scripts/${nom}/settings`)); return r && (r.bindings || []); };

// Retrouve l'installation, même si ce dossier a été perdu : la base s'appelle comme l'app, et l'app y est reliée.
async function retrouver() {
  const bases = await C.api("GET", c("/d1/database?per_page=100")), de = (nom) => bases.find((b) => b.name === nom);
  if (etat.nom && etat.base && bases.some((b) => b.uuid === etat.base.id)) return true;
  for (const nom of etat.nom ? [etat.nom] : ["taskk", "taskk-2", "taskk-3"]) {
    const b = de(nom); if (!b) continue; const l = await C.requete(etat.compte, b.uuid, "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('acces', 'taches', 'd1_migrations')");
    if (l.some((x) => x.name === "acces") && l.some((x) => x.name === "taches")) { Object.assign(etat, { nom, base: { id: b.uuid, nom } }); return true; }
  }
  return false;
}
async function creerBase() {
  if (await retrouver()) return fait("Base retrouvée, avec ce qu'elle contient");
  // Un nom libre : ni une base, ni une app déjà là sous ce nom (elle ne serait pas à nous).
  const bases = await C.api("GET", c("/d1/database?per_page=100")); let nom = "taskk";
  for (let k = 2; ; k++) { const b = bases.find((x) => x.name === nom), vide = b && !(await C.requete(etat.compte, b.uuid, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'")).length; if ((!b || vide) && !(await liaisons(nom))) { if (b) { Object.assign(etat, { nom, base: { id: b.uuid, nom } }); garder(); return fait("Base reprise là où elle en était"); } break; } if (k > 9) throw new Arret("Les noms taskk à taskk-9 sont déjà pris sur ce compte."); nom = `taskk-${k}`; }
  let europe = /^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Faroe))/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ""); let b;
  try { b = await C.api("POST", c("/d1/database"), { name: nom, ...(europe ? { jurisdiction: "eu" } : {}) }); } catch (e) { if (!europe || e.codes?.includes(7406)) throw e; europe = false; b = await C.api("POST", c("/d1/database"), { name: nom }); }
  garder({ nom, base: { id: b.uuid, nom } }); fait(`Base créée (${europe ? "données gardées dans l'Union européenne" : "à l'endroit choisi par Cloudflare, près d'ici : l'Union européenne n'est pas garantie"})`);
}
// wrangler.compte.json : wrangler.jsonc, plus les numéros du compte et de la base. Reste sur cet ordinateur (.gitignore).
function ecrireReglage(crons = true) {
  const r = JSON.parse(readFileSync(ici("wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, "")); Object.assign(r, { name: etat.nom, account_id: etat.compte }); Object.assign(r.d1_databases[0], { database_name: etat.base.nom, database_id: etat.base.id }); if (!crons) r.triggers.crons = [];
  writeFileSync(REGLAGE, JSON.stringify(r, null, 2) + "\n");
}
const AVEC = ["-c", "wrangler.compte.json"], fin = (r) => (r.sortie + "\n" + r.erreur).replace(/\u001b\[[0-9;]*m/g, "").replace(/https?:\/\/\S+\?\S+/g, "(adresse masquée)").trim().slice(-1500);
async function migrer() {
  const r = await W(["d1", "migrations", "apply", etat.base.nom, "--remote", ...AVEC], { env: { CI: "1" } }); if (r.code) throw new Arret("La base n'a pas pu être préparée. Rien n'est perdu, relancez la même commande.\n" + fin(r)); fait("Base à jour");
}
async function mettreEnLigne() {
  const sous = await C.sousDomaine(etat.compte); etat.adresse = `https://${etat.nom}.${sous.nom}.workers.dev`; if (sous.neuf) { etat.adresseNeuve = true; fait("Adresse workers.dev créée pour ce compte"); }
  const lancer = () => W(["deploy", ...AVEC], { env: { CI: "1" } }); ecrireReglage(); let r = await lancer();
  if (r.code && /cron|schedule|trigger/i.test(fin(r)) && /limit|exceed|maximum|too many/i.test(fin(r))) {
    ecrireReglage(false); r = await lancer(); etat.sansRappels = true; if (!r.code) dire("! Ce compte a déjà ses 5 passages programmés (la limite gratuite) : Taskk marche, mais sans notifications.\n  Supprimez un passage programmé d'un autre projet, puis relancez la même commande.");
  } else if (!r.code) delete etat.sansRappels;
  if (r.code) throw new Arret("La mise en ligne a échoué. Rien n'est perdu, relancez la même commande.\n" + fin(r));
  fait("App en ligne"); garder();
}
// Les secrets sont tirés au hasard ici et donnés par l'entrée, jamais par la ligne de commande ni dans un fichier. Un secret déjà posé
// n'est jamais remplacé : changer CLE obligerait à rechoisir le code, changer les autres couperait les notifications.
async function poserSecrets() {
  const noms = new Set(((await existe(c(`/workers/scripts/${etat.nom}/secrets`))) || []).map((s) => s.name)), plus = {};
  if (!noms.has("CLE")) plus.CLE = randomBytes(32).toString("base64url");
  if (!noms.has("RAPPELS_PUBLIQUE") || !noms.has("RAPPELS_PRIVEE")) Object.assign(plus, await (await import("./cles-rappels.mjs")).nouvelles());
  if (Object.keys(plus).length) { const r = await W(["secret", "bulk", ...AVEC], { entree: JSON.stringify(plus), env: { CI: "1" } }); if (r.code) throw new Arret("Les clés n'ont pas pu être posées. Relancez la même commande.\n" + Object.values(plus).reduce((t, v) => t.replaceAll(v, "•••"), fin(r))); }
  if (plus.CLE && (await sql("SELECT id FROM acces")).length) { etat.cleNeuve = true; garder(); }   // l'app avait été retirée du compte, pas la base : il faut rechoisir un code
  fait(Object.keys(plus).length ? "Clés créées (notifications comprises), jamais affichées" : "Clés déjà là");
}
async function noterVersion() {
  const d = await existe(c(`/workers/scripts/${etat.nom}/deployments`)).catch(() => null), id = d?.deployments?.[0]?.versions?.[0]?.version_id; if (!id || etat.versions.at(-1)?.id === id) return garder();
  garder({ versions: [...etat.versions, { id, version: version(), le: new Date().toISOString() }].slice(-10) });
}
// Interroge l'app comme un inconnu : rien ne doit sortir sans code. Une adresse neuve met parfois quelques minutes à répondre.
const SITE = () => process.env.TASKK_ESSAI_SITE || etat.adresse;
async function verifier(attente = Number(process.env.TASKK_ESSAI_ATTENTE) || (etat.adresseNeuve ? 180 : 60)) {
  const fin = Date.now() + attente * 1000, lire = (p, o) => fetch(SITE() + p, { redirect: "manual", signal: AbortSignal.timeout(10000), ...o }); let mal = "";
  for (let k = 0; k === 0 || Date.now() < fin; k++) {
    if (k) await pause(k < 4 ? 2000 : 5000);
    try {
      const [a, b, d] = await Promise.all([lire("/"), lire("/api/etat"), lire("/app/main.js")]);
      mal = ![303].includes(a.status) || !/^\/(bienvenue|connexion)$/.test(new URL(a.headers.get("location") || "/", SITE()).pathname) ? `la page d'accueil répond ${a.status}` : ![401, 503].includes(b.status) ? `les données répondent ${b.status}` : d.status !== 303 ? `les fichiers répondent ${d.status}` : "";
      if (!mal) { fait("Vérifié : l'app répond, et rien ne sort sans code"); delete etat.adresseNeuve; delete etat.muette; garder(); return true; }
    } catch (e) { mal = e?.cause?.code || e.message; }
  }
  dire(`! L'app est en ligne mais ne répond pas encore (${mal}).${etat.adresseNeuve ? " C'est normal pour un compte neuf : l'adresse s'active en quelques minutes." : ""}`); return false;
}
// Un lien pour choisir son code. La base n'en garde que l'empreinte ; les liens d'avant ne marchent plus.
async function nouveauLien() {
  const { empreinteDuLien } = await import("../src/code.js"), jeton = randomBytes(32).toString("base64url"), t = Date.now();
  await sql("DELETE FROM liens WHERE servi IS NULL OR fin < ?", [t]); await sql("INSERT INTO liens (jeton, cree, fin) VALUES (?, ?, ?)", [await empreinteDuLien(jeton), t, t + HEURES * 3600e3]); return `${etat.adresse}/bienvenue#${jeton}`;
}
const oublier = async () => (await sql("SELECT jeton FROM liens WHERE servi IS NULL AND fin > ?", [Date.now()]).catch(() => [1])).length || (await import("./page-locale.mjs")).oublierPage();   // le lien a servi ou expiré : sa page ne sert plus
async function montrer(lien, oubli) {
  const { ecrirePage, ouvrirFichier } = await import("./page-locale.mjs"), f = ecrirePage(lien, { oubli, heures: HEURES }), ouverte = !drapeau("sans-ouvrir") && (await ouvrirFichier(f));
  dire(`\nAdresse de l'app : ${etat.adresse}\n`);
  dire(ouverte ? "Une page s'ouvre sur cet ordinateur : scannez son QR code avec l'appareil photo du téléphone, ou cliquez sur « Ouvrir sur cet ordinateur ». Elle est dans ce fichier :" : "Ouvrez ce fichier dans un navigateur : il contient le QR code à scanner avec le téléphone.");
  dire(`  ${f}`);
  dire(oubli ? "Le nouveau code se choisit dans l'app. Les appareils déjà connectés devront l'entrer." : "Le code d'accès se choisit dans l'app, jamais ici ni dans une conversation.");
  dire(`Le QR code marche ${HEURES} heures, jusqu'à ce que le code soit choisi. Page fermée ? node outils/taskk.mjs code-oublie en ouvre une autre (le QR code d'avant s'éteint).`);
  if (drapeau("afficher-lien")) dire(`\nLien : ${lien}`);
}

// --- Les commandes -------------------------------------------------------------------------------------------
const COMMANDES = {
  async aide() { dire(AIDE); },
  async installer() {
    preparer(); await connexion(); await creerBase(); ecrireReglage(); await migrer(); await mettreEnLigne(); await poserSecrets(); const bon = await verifier(); await noterVersion(); noterFichiers();
    if (!bon && !etat.muette) { garder({ muette: true }); throw new Arret("Attendez deux minutes, puis relancez la même commande : elle affichera le QR code dès que l'app répond.", 4); }
    if (!bon) dire("! Toujours pas de réponse : ce réseau bloque peut-être les adresses workers.dev. Essayez depuis le téléphone, sans le Wi-Fi.");
    const code = (await sql("SELECT id FROM acces")).length; if (!code || etat.cleNeuve) { const l = await nouveauLien(); delete etat.cleNeuve; garder(); return montrer(l, !!code); }
    await oublier(); dire(`\nTaskk est déjà installée, et son code est choisi. Rien n'a été effacé.\n\nAdresse de l'app : ${etat.adresse}\nCode oublié ? node outils/taskk.mjs code-oublie`);
  },
  async etat() {
    preparer(); if (!(await connexion({ ouvrir: false }))) return dire("Pas encore connecté à Cloudflare.\nProchaine étape : node outils/taskk.mjs installer");
    if (!(await retrouver())) return dire("Taskk n'est pas encore sur ce compte.\nProchaine étape : node outils/taskk.mjs installer");
    const s = await C.sousDomaine(etat.compte); etat.adresse = `https://${etat.nom}.${s.nom}.workers.dev`; garder(); const bon = await verifier(5), code = (await sql("SELECT id FROM acces").catch(() => [])).length; if (code) await oublier();
    dire(`\nAdresse de l'app : ${etat.adresse}\nVersion de ce dossier : ${version()}${etat.versions.length ? `, en ligne : ${etat.versions.at(-1).version}` : ""}\nCode d'accès : ${code ? "choisi" : "pas encore choisi"}${etat.sansRappels ? "\nNotifications : arrêtées (limite de 5 passages programmés atteinte)" : ""}`);
    dire(`Prochaine étape : ${!bon ? "attendre quelques minutes puis relancer « etat » ; si rien ne change, node outils/taskk.mjs installer" : code ? "aucune" : "scanner le QR code et choisir le code d'accès. Page fermée ? node outils/taskk.mjs code-oublie en ouvre une autre"}`);
  },
  async sauvegarde() { preparer(); await connexion(); if (!(await retrouver())) throw new Arret("Aucune base à sauvegarder sur ce compte."); await sauver(); },
  async "code-oublie"() {
    preparer(); await connexion(); if (!(await retrouver())) throw new Arret("Taskk n'est pas sur ce compte : node outils/taskk.mjs installer"); const s = await C.sousDomaine(etat.compte); garder({ adresse: `https://${etat.nom}.${s.nom}.workers.dev` }); await montrer(await nouveauLien(), (await sql("SELECT id FROM acces")).length > 0);
  },
  async publier() {
    preparer(); await connexion(); if (!(await retrouver())) throw new Arret("Taskk n'est pas encore sur ce compte : node outils/taskk.mjs installer");
    if (!drapeau("suite")) await sauver(); spawnSync(process.execPath, [ici("outils", "version.mjs")], { cwd: RACINE });
    const r = spawnSync(process.execPath, ["--no-warnings", "--test", ...readdirSync(ici("test")).filter((f) => f.endsWith(".test.mjs")).map((f) => `test/${f}`)], { cwd: RACINE, encoding: "utf8", maxBuffer: 5e7 }); if (r.status) throw new Arret("Les tests ne passent pas : rien n'a été mis en ligne, l'app en place continue de marcher.\n" + r.stdout.split("\n").filter((l) => /not ok|✖|Error/.test(l)).slice(0, 12).join("\n")); fait("Tests passés");
    ecrireReglage(); await migrer(); await mettreEnLigne(); await poserSecrets(); const bon = await verifier(); await noterVersion(); noterFichiers();
    dire(`\nVersion ${version()} en ligne : ${etat.adresse}\n${bon ? "Les téléphones la prennent à leur prochaine ouverture." : ""}Un souci ? node outils/taskk.mjs revenir`);
  },
  async "mettre-a-jour"() {
    preparer(); await connexion(); if (!(await retrouver())) throw new Arret("Taskk n'est pas encore sur ce compte : node outils/taskk.mjs installer");
    const avant = version(); await recuperer(); const apres = version(); fait(avant === apres ? "Dépôt relu : pas de version plus récente" : "Nouvelle version récupérée");
    if (avant === apres && etat.versions.at(-1)?.version === apres && !drapeau("quand-meme")) return dire(`\nTaskk est déjà à jour (version ${apres}).`); dire(`Version ${avant} → ${apres}`);
    const r = spawnSync(process.execPath, ["--no-warnings", ici("outils", "taskk.mjs"), "publier", ...(drapeau("sans-ouvrir") ? ["--sans-ouvrir"] : [])], { cwd: RACINE, stdio: "inherit" }); process.exitCode = r.status ?? 1;   // la suite (sauvegarde, tests, base, mise en ligne) est faite par la nouvelle version de cet outil
  },
  async revenir() {
    preparer(); await connexion(); if (!(await retrouver())) throw new Arret("Taskk n'est pas sur ce compte."); const v = etat.versions.at(-2); if (!v) throw new Arret("Aucune version d'avant n'est connue dans ce dossier. Elles sont aussi dans le tableau de bord Cloudflare : Workers, taskk, Deployments.");
    ecrireReglage(); const r = await W(["rollback", v.id, "--yes", "--message", "retour à la version d'avant", ...AVEC], { env: { CI: "1" } }); if (r.code) throw new Arret("Le retour en arrière a échoué, l'app n'a pas changé.\n" + fin(r));
    garder({ versions: etat.versions.slice(0, -1) }); fait(`Version ${v.version} (du ${v.le.slice(0, 10)}) remise en ligne`); await verifier(); dire("Vos tâches et vos idées n'ont pas bougé.");
  },
};
async function sauver() {
  mkdirSync(ici("sauvegardes"), { recursive: true }); chmodSync(ici("sauvegardes"), 0o700); ecrireReglage(); const f = `sauvegardes/taskk-${new Date().toLocaleString("sv").replace(/[ :]/g, "-")}.sql`;
  for (const n of readdirSync(ici("sauvegardes"))) if (n.endsWith(".sql.partiel")) rmSync(ici("sauvegardes", n), { force: true });   // reste d'une sauvegarde coupée net
  const brut = f + ".partiel"; let otes = 0, secret = false;   // la copie telle que Cloudflare la donne ; effacée dès que les adresses d'agenda en sont enlevées (outils/copie.mjs)
  const jeter = () => rmSync(ici(brut), { force: true }), couper = () => { jeter(); process.exit(130); }, SIGNAUX = ["SIGINT", "SIGTERM", "SIGHUP"];
  try {
    for (const s of SIGNAUX) process.once(s, couper); process.once("exit", jeter); writeFileSync(ici(brut), "", { mode: 0o600 }); const r = await W(["d1", "export", etat.base.nom, "--remote", "--skip-confirmation", "--output", brut, ...AVEC], { env: { CI: "1" } });
    if (r.code || !existsSync(ici(brut)) || !statSync(ici(brut)).size) throw new Arret("La sauvegarde a échoué : je m'arrête là, rien n'a changé.\n" + fin(r)); ({ otes, secret } = sansAgendas(ici(brut), ici(f)));
  } finally { jeter(); process.off("exit", jeter); for (const s of SIGNAUX) process.off(s, couper); }
  const [n] = await sql("SELECT (SELECT COUNT(*) FROM taches) AS taches, (SELECT COUNT(*) FROM idees) AS idees, (SELECT COUNT(*) FROM images_octets) AS images").catch(() => []), dit = (k, mot) => `${k} ${mot}${k > 1 ? "s" : ""}`;
  fait(`Sauvegarde${n ? ` (${[dit(n.taches, "tâche"), dit(n.idees, "idée"), dit(n.images, "image")].join(", ")})` : ""} : ${ici(f)}`);
  if (otes) dire("L'adresse secrète de vos agendas Google n'y est pas : après une remise depuis ce fichier, il faudrait les ajouter de nouveau.");
  if (secret) dire("! Ce fichier contient l'adresse secrète d'un agenda Google : ne le donnez à personne.");   // écrite dans une idée, ou l'export de Cloudflare a changé de forme
}

// --- Récupérer la nouvelle version ------------------------------------------------------------------------------
// Avec git (dossier cloné) : un simple « pull », jamais de mélange. Sans git : l'archive du dépôt, et l'empreinte des fichiers de la version en place
// (.taskk/fichiers.json, notée à l'installation puis à chaque mise à jour) dit si l'un d'eux a été modifié ici. Dans les deux cas, une modification faite ici arrête tout avant d'écraser.
const GARDES = new Set([".git", "node_modules", ".taskk", ".wrangler", "sauvegardes", "wrangler.compte.json", ".DS_Store"]), lister = (d, r = d) => readdirSync(d).filter((n) => !GARDES.has(n)).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? lister(f, r) : [relative(r, f).split("\\").join("/")]; });
const DOSSIERS = /^(?:public|src|migrations|outils|test|docs)\//, A_NOUS = (f) => DOSSIERS.test(f) || /^(?:README|AGENTS|CLAUDE|DESIGN|CREDITS|USAGE-PERSONNEL)\.md$|^(?:LICENSE|marque\.json|package(?:-lock)?\.json|wrangler\.jsonc|\.gitignore|\.gitattributes)$/.test(f);   // le reste est à la personne : ni suivi, ni effacé
const empreinte = (f) => createHash("sha256").update(readFileSync(f, "utf8").replace(/\r\n/g, "\n")).digest("hex"), EMPREINTES = ici(".taskk", "fichiers.json");
function noterFichiers(recus) { if (!recus && existsSync(EMPREINTES)) return; const l = recus || lister(RACINE).filter(A_NOUS); mkdirSync(dirname(EMPREINTES), { recursive: true }); writeFileSync(EMPREINTES, JSON.stringify(Object.fromEntries(l.map((f) => [f, empreinte(ici(f))])))); }
const git = (...a) => spawnSync("git", a, { cwd: RACINE, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
const MODIFIE = (l) => new Arret(`Des fichiers ont été modifiés dans ce dossier. Pour ne rien écraser, je m'arrête avant la mise à jour ; l'app en place continue de marcher.\n\n${l.slice(0, 15).map((f) => "  " + f).join("\n")}\n\nÀ l'IA : gardez ces changements de côté, récupérez la nouvelle version, remettez-les, puis lancez node outils/taskk.mjs publier (voir docs/mettre-a-jour.md).`);
async function recuperer() {
  if (existsSync(ici(".git")) && !git("--version").error && git("rev-parse", "--show-toplevel").status === 0 && git("remote").stdout.trim()) {
    const s = git("status", "--porcelain", "--untracked-files=no").stdout.split("\n").filter(Boolean); if (s.length) throw MODIFIE(s.map((l) => l.slice(3)));
    const r = git("pull", "--ff-only", "--quiet"); if (r.status) throw new Arret("git n'a pas pu récupérer la nouvelle version ; l'app en place continue de marcher.\n" + (r.stderr || "").slice(-800)); return noterFichiers(lister(RACINE).filter(A_NOUS));
  }
  const anciennes = lireJson(EMPREINTES) || {}, changes = Object.entries(anciennes).filter(([f, e]) => existsSync(ici(f)) && empreinte(ici(f)) !== e).map(([f]) => f); if (changes.length) throw MODIFIE(changes);
  const tmp = mkdtempSync(join(tmpdir(), "taskk-")); try {
    const r = await fetch(`${DEPOT.replace("https://github.com/", "https://codeload.github.com/")}/tar.gz/refs/heads/main`).catch((e) => ({ ok: false, status: e?.cause?.code || e.message })); if (!r.ok) throw new Arret(`La nouvelle version n'a pas pu être téléchargée (${r.status}) ; l'app en place continue de marcher.`);
    writeFileSync(join(tmp, "a.tar.gz"), Buffer.from(await r.arrayBuffer())); mkdirSync(join(tmp, "a")); const x = spawnSync("tar", ["-xzf", "a.tar.gz", "-C", "a"], { cwd: tmp, encoding: "utf8" }), d = readdirSync(join(tmp, "a"))[0];
    if (x.status || !d || lireJson(join(tmp, "a", d, "package.json"))?.name !== "taskk" || !existsSync(join(tmp, "a", d, "outils", "taskk.mjs"))) throw new Arret("L'archive téléchargée n'est pas celle de Taskk ; rien n'a changé.");
    const neufs = lister(join(tmp, "a", d)), miens = neufs.filter((f) => !(f in anciennes) && existsSync(ici(f)) && empreinte(ici(f)) !== empreinte(join(tmp, "a", d, f))); if (miens.length && Object.keys(anciennes).length) throw MODIFIE(miens);
    const copie = ici(".taskk", "version-precedente"); rmSync(copie, { recursive: true, force: true }); for (const f of lister(RACINE)) { mkdirSync(dirname(join(copie, f)), { recursive: true }); cpSync(ici(f), join(copie, f)); }   // l'ancien dossier, au cas où
    for (const f of neufs) { mkdirSync(dirname(ici(f)), { recursive: true }); cpSync(join(tmp, "a", d, f), ici(f)); } for (const f of Object.keys(anciennes)) if (!neufs.includes(f) && DOSSIERS.test(f)) rmSync(ici(f), { force: true }); noterFichiers(neufs);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

try { const f = Object.hasOwn(COMMANDES, commande) ? COMMANDES[commande] : null; if (!f) { dire(AIDE); process.exitCode = 1; } else await f(); }
catch (e) {
  const d = String(e?.message || e), mail = /verif(y|ied).*e-?mail|e-?mail.*verif/i.test(d) || e?.codes?.includes(10034); process.exitCode = e?.code && Number.isInteger(e.code) ? e.code : 1;
  console.error("\n" + (mail ? "Cloudflare attend que vous confirmiez votre adresse e-mail : ouvrez le message reçu de Cloudflare, cliquez sur le lien, puis relancez la même commande." : e instanceof Arret ? d : `Cloudflare a refusé une demande${e?.chemin ? ` (${e.chemin.replace(/[0-9a-f-]{32,36}/g, "…")})` : ""} : ${d}\nRien n'est perdu, relancez la même commande. Si cela recommence : docs/depannage.md`) + (/10000|authentication error|not authorized|permission/i.test(d) || e?.statut === 403 ? "\n\nL'autorisation donnée à Cloudflare ne suffit peut-être pas. Redemandez-la en ajoutant --autorisation-complete à la même commande." : ""));
}
