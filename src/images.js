// Les images des idées : rangées dans la base, écrites en base64, une ligne par image (D1 accepte 2 Mo par ligne). En texte plutôt qu'en
// octets bruts : le Worker les passe telles quelles, presque sans calcul, et c'est l'appareil qui les décode. Offre gratuite : 500 Mo par base.
import { IMAGE_OTEE, POIDS_IMAGE, POIDS_PETITE, blocs } from "../public/app/regles.js";
// Une base gratuite pleine refuserait aussi les tâches : les images s'arrêtent avant, à 450 Mo. Avec l'offre payante (10 Go), ce nombre peut monter.
export const PLACE = 450e6;
const long = (octets) => Math.ceil(octets / 3) * 4;
export const MAX_ENVOI = long(POIDS_IMAGE) + long(POIDS_PETITE) + 1;

// Un JPEG, pas trop lourd, et sans ce que l'appareil photo y cache (lieu, date, modèle) ? Le début suffit à le dire.
export function bonne(b64, max) {
  if (b64.length < 100 || b64.length > long(max) || b64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return false;
  const tete = atob(b64.slice(0, 16384)), l = blocs(Uint8Array.from(tete, (c) => c.charCodeAt(0))); return !!l && !l.some((b) => b.cache);
}
// L'image arrive : « petite, retour à la ligne, grande ». Son geste (i.poser) est déjà passé : sans lui, elle est refusée. Reçue deux fois, elle ne compte qu'une.
export async function garderImage(env, id, corps) {
  if (corps.length > MAX_ENVOI) return [413, { erreur: "Image trop lourde." }];
  const k = corps.indexOf("\n"), petite = corps.slice(0, k), grande = corps.slice(k + 1); if (k < 0 || !bonne(petite, POIDS_PETITE) || !bonne(grande, POIDS_IMAGE)) return [415, { erreur: "Image refusée." }];
  const { results: [x], meta } = await env.BASE.prepare("SELECT poids FROM images WHERE id = ?").bind(id).all(); if (!x) return [404, { erreur: "Image inconnue.", inconnue: true }];
  if (x.poids === null && meta?.size_after > PLACE) return [413, { erreur: "Plus de place pour les images.", plein: true }];
  const poids = (grande.length / 4) * 3 - (grande.endsWith("==") ? 2 : grande.endsWith("=") ? 1 : 0);
  if (x.poids === null) await env.BASE.batch([env.BASE.prepare("INSERT OR IGNORE INTO images_octets (id, petite, grande) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM images WHERE id = ?1)").bind(id, petite, grande), env.BASE.prepare("UPDATE images SET poids = ?2, maj = ?3 WHERE id = ?1 AND poids IS NULL").bind(id, poids, Date.now())]);
  return [200, { id, poids: x.poids ?? poids }];
}
// Chaque jour (rappels.js) : une image retirée depuis plus de 30 jours, ou dont l'idée n'existe plus, quitte la base pour de bon.
export const menageImages = (env, t = Date.now()) => { const quoi = "ote < ?1 OR idee NOT IN (SELECT id FROM idees)"; return env.BASE.batch([`DELETE FROM images_octets WHERE id IN (SELECT id FROM images WHERE ${quoi})`, `DELETE FROM images WHERE ${quoi}`].map((x) => env.BASE.prepare(x).bind(t - IMAGE_OTEE))); };
export async function lireImage(env, id, petite) {
  const l = await env.BASE.prepare(`SELECT ${petite ? "petite" : "grande"} AS b FROM images_octets WHERE id = ?`).bind(id).first(); return l?.b || null;
}
