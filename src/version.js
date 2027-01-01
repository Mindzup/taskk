// « Une version plus récente existe » : le numéro lu dans le package.json publié sur GitHub, une fois par jour au plus, quand une personne
// connectée ouvre l'app (worker.js). On n'en garde qu'un nombre, dans la table des repères ; aucun texte venu de GitHub ne va plus loin.
// L'app ne se met jamais à jour seule : c'est l'IA de la personne qui le fait, depuis son ordinateur (AGENTS.md, « Mettre à jour »).
import paquet from "../package.json" with { type: "json" };

const HOTE = "raw.githubusercontent.com", CHEMIN = "/Mindzup/taskk/main/package.json", JOUR = 864e5, DELAI = 4000, MAX = 20000;
const NUMERO = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/, REPONSE = /^HTTP\/1\.[01] 200 [\s\S]*?\r\n\r\n([\s\S]*)$/;
// « 6.5.0 » ↔ 6005000 : se compare, et se range comme un nombre. Tout autre texte donne 0.
export const enNombre = (v) => { const m = typeof v === "string" && v.match(NUMERO); return m ? m[1] * 1e6 + m[2] * 1e3 + Number(m[3]) : 0; };
export const enTexte = (n) => [Math.floor(n / 1e6), Math.floor(n / 1e3) % 1e3, n % 1e3].join(".");
const numero = (texte) => { try { return enNombre(JSON.parse(texte).version); } catch { return 0; } };

// La demande est écrite à la main, sans fetch() : Cloudflare ajoute à chaque fetch() le nom du compte (en-tête « CF-Worker »), et GitHub
// saurait alors quelles adresses ont Taskk. Ici, ces quatre lignes partent, et rien d'autre. Une redirection n'est pas suivie.
export const DEMANDE = `GET ${CHEMIN} HTTP/1.1\r\nHost: ${HOTE}\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n`;
async function demander(env, delai = DELAI) {
  const { connect } = await import("cloudflare:sockets"), essai = env.HOTE_ESSAI && new URL(env.HOTE_ESSAI);   // HOTE_ESSAI n'existe que sur un ordinateur, pour les essais
  const prise = connect(essai ? { hostname: essai.hostname, port: Number(essai.port) } : { hostname: HOTE, port: 443 }, { secureTransport: essai ? "off" : "on" });
  for (const p of [prise.opened, prise.closed]) p?.catch(() => {});
  let garde; const tard = new Promise((ok) => { garde = setTimeout(ok, delai, 0); });
  const lire = async () => {
    const e = prise.writable.getWriter(); await e.write(new TextEncoder().encode(DEMANDE));
    const l = prise.readable.getReader(), mots = new TextDecoder(); let recu = "", poids = 0;
    for (;;) {
      const { done, value } = await l.read(); if (done) return 0; if ((poids += value.byteLength) > MAX) return 0;
      recu += mots.decode(value, { stream: true }); if (recu.length > 12 && !/^HTTP\/1\.[01] 200 /.test(recu)) return 0;
      const n = numero(recu.match(REPONSE)?.[1]); if (n) return n;   // le fichier est entier dès qu'il se lit
    }
  };
  try { return await Promise.race([lire(), tard]); } finally { clearTimeout(garde); Promise.resolve(prise.close()).catch(() => {}); }
}
// { ici: la version en ligne sur ce compte, neuve: la dernière publiée, seulement si elle est plus récente }.
// Le jour est pris avant de demander : deux appareils en même temps, ou une panne, ne donnent jamais un deuxième essai le même jour.
export async function versions(env, t = Date.now(), delai) {
  const pris = await env.BASE.prepare("INSERT INTO reperes (cle, valeur) VALUES ('version-demandee', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1 WHERE valeur <= ?2 RETURNING valeur").bind(t, t - JOUR).first();
  const lue = pris ? await demander(env, delai).catch(() => 0) : 0;
  if (lue) await env.BASE.prepare("INSERT INTO reperes (cle, valeur) VALUES ('version', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1").bind(lue).run();
  const n = lue || (await env.BASE.prepare("SELECT valeur FROM reperes WHERE cle = 'version'").first())?.valeur || 0;
  return { ici: paquet.version, ...(n > enNombre(paquet.version) && { neuve: enTexte(n) }) };
}
