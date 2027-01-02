// La version de l'app et sa marque. `npm run version` écrit d'abord le numéro de package.json dans public/app/main.js (Réglages, tout en bas),
// puis fait deux choses, dans cet ordre :
// 1. la marque : le nom de l'app et ses icônes (marque.json) sont écrits partout où ils servent : la page de l'app, la page du code, la page
//    d'installation, un manifeste par icône (public/manifestes/), la liste des icônes (public/app/icones.js, apparence.js), les fichiers
//    gardés hors connexion. Le nom et les icônes se changent donc à un seul endroit, marque.json (les dessins sont
//    dans outils/icones/). L'adresse d'une image et d'un manifeste porte son empreinte (/icone-blanc-liste-180-xxxxxxxx.png) :
//    un iPhone garde longtemps ce qu'il a lu sous une adresse, une nouvelle adresse l'oblige à le relire. Les adresses d'avant
//    (/icone-180.png, /manifest.webmanifest) restent servies, avec l'icône choisie dans les Réglages (src/worker.js).
// 2. la version : l'empreinte de tous les fichiers de public/ (sauf sw.js lui-même), écrite dans public/sw.js ; c'est ce changement qui
//    fait télécharger la nouvelle version par les téléphones.
// Les tests vérifient que les deux sont à jour.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RACINE = dirname(dirname(fileURLToPath(import.meta.url))), PUBLIC = join(RACINE, "public"), SW = join(PUBLIC, "sw.js");
const fichiers = (d) => readdirSync(d).sort().flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? fichiers(f) : n.startsWith(".") ? [] : [f]; });
export const liste = () => fichiers(PUBLIC).filter((f) => f !== SW).map((f) => "/" + relative(PUBLIC, f).split("\\").join("/"));
export function empreinte() { const h = createHash("sha256"); for (const f of fichiers(PUBLIC)) if (f !== SW) { h.update(relative(PUBLIC, f)); h.update(readFileSync(f)); } return h.digest("hex").slice(0, 12); }
export const inscrite = () => readFileSync(SW, "utf8").match(/const VERSION = "([^"]*)";/)?.[1];
export const coque = () => JSON.parse(readFileSync(SW, "utf8").match(/const COQUE = (\[[^\]]*\]);/)[1]);

// --- La marque ---
const html = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), signer = (x) => createHash("sha256").update(x).digest("hex").slice(0, 8);
export function marque() {
  const m = JSON.parse(readFileSync(join(RACINE, "marque.json"), "utf8")), nom = m.nom, court = m.nomCourt || m.nom;
  const icones = [m.icone, ...Object.keys(m.icones).filter((id) => id !== m.icone)].map((id) => {   // celle d'office d'abord
    const adresse = (n) => `/icone-${id}-${n}-${signer(readFileSync(join(PUBLIC, "icones", `${id}-${n}.png`)))}.png`, i180 = adresse(180), i512 = adresse(512);
    const manifeste = JSON.stringify({ name: nom, short_name: court, lang: "fr", start_url: "/", scope: "/", display: "standalone", background_color: "#000000", theme_color: "#000000",
      icons: [{ src: i180, sizes: "180x180", type: "image/png" }, { src: i512, sizes: "512x512", type: "image/png", purpose: "any" }] }, null, 2) + "\n";
    return { id, nom: m.icones[id], dessin: `outils/icones/${id}.svg`, i180, i512, texte: manifeste, manifeste: `/manifeste-${id}-${signer(manifeste)}.webmanifest` };   // un navigateur peut garder un manifeste un jour entier : une nouvelle adresse l'oblige à lire le nouveau nom
  });
  return { nom, court, icones };
}
// Le numéro dit dans les Réglages, lu dans package.json (le seul endroit où on l'écrit) : « 6.6 » pour 6.6.0, mais « 6.6.1 ».
export const numero = (v = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")).version) => v.replace(/^(\d+\.\d+)\.0$/, "$1");
// Ce que chaque fichier doit contenir : [chemin, texte attendu].
export function marques() {
  const m = marque(), [une] = m.icones, nom = html(m.nom), court = html(m.court), lire = (f) => readFileSync(join(RACINE, f), "utf8");
  const page = (s) => s.replace(/<title>[^<]*<\/title>/, `<title>${nom}</title>`).replace(/(name="apple-mobile-web-app-title" content=")[^"]*"/, `$1${court}"`).replace(/<h1>[^<]*<\/h1>/, `<h1>${nom}</h1>`);
  // La page dit son empreinte, le code sait laquelle il attend (public/app/accord.js).
  const nue = page(lire("public/index.html")).replace(/(rel="(?:icon|apple-touch-icon)" href=")[^"]*"/g, `$1${une.i180}"`).replace(/(rel="manifest" href=")[^"]*"/, `$1${une.manifeste}"`).replace(/ data-page="[^"]*"/, ' data-page=""'), accord = signer(nue);
  return [
    ["public/index.html", nue.replace(' data-page=""', ` data-page="${accord}"`)],
    ["public/app/accord.js", lire("public/app/accord.js").replace(/const PAGE = "[^"]*"/, `const PAGE = "${accord}"`)],
    ["public/app/main.js", lire("public/app/main.js").replace(/const NUMERO = "[^"]*"/, `const NUMERO = "${numero()}"`)],
    ["src/connexion.html", page(lire("src/connexion.html"))], ["src/installer.html", page(lire("src/installer.html"))],
    ...m.icones.map((i) => [`public/manifestes/${i.id}.webmanifest`, i.texte]),
    ["public/app/icones.js", `// Les icônes de l'app, celle d'office d'abord. Fichier écrit par \`npm run version\` d'après marque.json : ne pas le modifier à la main.\nexport const ICONES = ${JSON.stringify(m.icones.map(({ id, nom, i180, i512, manifeste }) => ({ id, nom, i180, i512, manifeste })), null, 2)};\nexport const iconeValide = (v) => ICONES.some((i) => i.id === v);\n`],
    ["public/app/apparence.js", lire("public/app/apparence.js").replace(/const ICONES = \[.*\];/, `const ICONES = ${JSON.stringify(m.icones.map((i) => [i.id, i.nom, i.i180, i.manifeste]))};`)],
    ["public/sw.js", lire("public/sw.js").replace(/"\/icone-[^"]*\.png"(?:, "\/icone-[^"]*\.png")*/, m.icones.map((i) => `"${i.i180}"`).join(", "))],
  ];
}
const dit = (f) => { try { return readFileSync(join(RACINE, f), "utf8"); } catch { return null; } };   // un fichier que la marque écrit en entier peut manquer
export const marqueAJour = () => marques().filter(([f, s]) => dit(f) !== s).map(([f]) => f);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [f, s] of marques()) if (dit(f) !== s) { writeFileSync(join(RACINE, f), s); console.log(`marque : ${f}`); }
  const v = empreinte(), s = readFileSync(SW, "utf8");
  if (inscrite() !== v) writeFileSync(SW, s.replace(/const VERSION = "[^"]*";/, `const VERSION = "${v}";`));
  console.log(`version ${v}`);
}
