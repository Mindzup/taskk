// Essayer l'app sur votre ordinateur, sans compte Cloudflare : npm run essai. Ctrl-C arrête et efface la base d'essai.
//   npm run essai              → une app neuve : le premier écran, puis une app vide
//   npm run essai -- --rempli  → des projets inventés et un code d'essai affiché
import { ADRESSE, CODE, LIEN, demarrer, effacer, preparer } from "./local.mjs";
const rempli = process.argv.includes("--rempli"), tmp = await preparer(null, !rempli), serveur = await demarrer(tmp, "ignore");
console.log(`\nTaskk, sur cet ordinateur : ${ADRESSE}${rempli ? `\nCode d’essai (sans valeur en ligne) : ${CODE}` : `/bienvenue#${LIEN}`}\nRien n’est en ligne. La dictée demande un compte Cloudflare. Ctrl-C pour arrêter.\n`);
const finir = async () => { await serveur.arreter(); effacer(tmp); process.exit(0); };
process.on("SIGINT", finir); process.on("SIGTERM", finir);
