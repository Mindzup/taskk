// Règles communes au téléphone et au serveur : jours du compte, repos des idées, ordre de Discover, mots-clés.
// Le même fichier tourne des deux côtés : un geste fait hors connexion donne le même résultat une fois envoyé.
import { DOFFICE, fuseau, heureLocale, instantLocal, jourLocal, minuitLocal, voulu } from "./fuseau.js";
export { heureLocale, instantLocal, jourLocal, minuitLocal };   // dans le fuseau du compte (fuseau.js)
export const plus = (jour, n) => new Date(Date.parse(jour + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const ecart = (du, au) => Math.round((Date.parse(au + "T12:00:00Z") - Date.parse(du + "T12:00:00Z")) / 864e5);   // en jours, de jour à jour

export const DELAIS = [1, 7, 14, 30];   // les boutons +1 +7 +14 +30
export const JOURS = [1, 2, 3, 4, 5, 6, 7, 10, 14, 21, 30, 45, 60, 90];   // la roue « Choisir le nombre de jours » de Discover (depuis la version 5.6)
export const REPOS = [7, 14, 30];       // l'ancien « Passer » (versions 1 à 4) : 7 jours, puis 14, puis 30. Ne sert plus qu'à reconnaître ces repos dans l'historique.
export const LIMITE = 4000;             // caractères par idée
// L'idée revient le matin (minuit, dans le fuseau du compte) du jour situé n jours après le geste : +14 hier = cachée 14 jours.
export const dans = (t, n) => minuitLocal(plus(jourLocal(t), n));

export const normaliser = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim();
// Un projet gagne si l'un de ses mots-clés est dans le texte (mot entier, pluriel compris). Le mot le plus long l'emporte ;
// à égalité entre deux projets, on ne range pas : mieux vaut « Sans projet » qu'un mauvais projet.
export function classer(texte, projets) {
  const t = " " + normaliser(texte) + " "; let choix = null, score = 0, egalite = false;
  for (const p of projets || []) {
    if (!p.actif) continue; let s = 0;
    for (const mot of p.mots || []) { const m = normaliser(mot); if (m && (t.includes(` ${m} `) || t.includes(` ${m}s `) || t.includes(` ${m}x `))) s = Math.max(s, m.length); }
    if (s > score) { choix = p.id; score = s; egalite = false; } else if (s && s === score) egalite = true;
  }
  return egalite ? null : choix;
}

export const propre = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, LIMITE);
export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Cinq sortes de gestes : sur une idée (champ « idee », comme depuis la première version), sur une tâche, un filtre, une section ou les réglages (champ « sur »).
// « passer » reste un geste connu pour les téléphones restés sur une ancienne version : il est reçu, noté, et ne change plus rien.
export const TYPES = ["creer", "passer", "delai", "revoir", "texte", "projet", "corbeille", "restaurer", "effacer", "annuler", "tache"];
export const TYPES_TACHE = ["t.creer", "t.modifier", "t.cocher", "t.decocher", "t.supprimer", "t.remettre", "t.annuler", "t.effacer"];
export const TYPES_FILTRE = ["f.poser", "f.oter"];
export const TYPES_SECTION = ["s.poser", "s.oter"];   // les sections d'un projet (depuis la version 3)
export const TYPES_IMAGE = ["i.poser", "i.oter", "i.remettre"];   // les images d'une idée (depuis la version 6.1) ou d'une tâche (6.6) : « sur » est l'image, « idee » le numéro de l'idée ou de la tâche qui la porte
export const TYPES_REGLAGE = ["r.poser"];   // les réglages du compte : la couleur d'accent (depuis la version 4, voir couleur.js)
export const sorte = (op) => (TYPES.includes(op?.type) ? "idee" : TYPES_TACHE.includes(op?.type) ? "tache" : TYPES_FILTRE.includes(op?.type) ? "filtre" : TYPES_SECTION.includes(op?.type) ? "section" : TYPES_REGLAGE.includes(op?.type) ? "reglage" : TYPES_IMAGE.includes(op?.type) ? "image" : null);
export const visee = (op) => (sorte(op) === "idee" ? op.idee : op.sur);   // le numéro de l'idée, de la tâche, du filtre, de la section ou des réglages
export const FORME = 54;   // écrite dans chaque geste (`v`) : la version de l'app qui l'a fait. Sans elle, le geste vient d'une version d'avant la 5.4
export const valide = (op) => !!op && !!sorte(op) && ID.test(op.op) && ID.test(visee(op)) && Number.isFinite(op.t) && (!op.type.endsWith("annuler") || ID.test(op.cible)) && (op.type !== "tache" || ID.test(op.tache)) && (op.type !== "i.poser" || ID.test(op.idee));
export const PHOTO_IDEE = ["texte", "projet", "par", "attend", "passages", "etat", "tache"];   // ce qu'on garde d'une idée pour pouvoir annuler

// Annuler ce qu'une IA a changé ne ramène que ces champs-là (`champs`) ; sans cette liste, tout l'état d'avant revient.
export const seulement = (avant, champs) => (Array.isArray(champs) ? Object.fromEntries(Object.entries(avant).filter(([c]) => champs.includes(c))) : avant);

// Applique un geste à une idée. Rend la nouvelle idée, null si elle est effacée pour de bon, undefined si le geste ne change rien.
// « avant » est l'état d'avant le geste visé, pour « annuler ».
export function appliquer(idee, op, projets = [], avant) {
  const t = op.t;
  if (op.type === "creer") {
    const texte = propre(op.texte); if (idee || (!texte && !(op.images > 0))) return undefined;   // une idée peut n'avoir qu'une image
    const projet = classer(texte, projets);
    return { id: op.idee, texte, cree: t, projet, par: projet ? "mot" : null, attend: DELAIS.includes(op.delai) ? dans(t, op.delai) : t, passages: 0, etat: "active", source: op.source === "voix" ? "voix" : "clavier", tache: null };
  }
  if (!idee) return undefined;
  switch (op.type) {
    case "passer": return undefined;   // depuis la version 5, feuilleter Discover ne cache rien : une idée n'attend que si l'on choisit « Plus tard »
    case "revoir": return idee.etat !== "active" || idee.attend <= t ? undefined : { ...idee, attend: t };   // une idée remise à plus tard redevient visible tout de suite
    case "delai": return idee.etat !== "active" || !JOURS.includes(op.n) ? undefined : { ...idee, attend: dans(t, op.n) };
    case "texte": {   // améliorer le texte ne cache pas l'idée
      const texte = propre(op.texte); if ((!texte && !op.vide) || texte === idee.texte) return undefined;   // `vide` : elle a une image, son texte peut partir
      const projet = idee.par === "main" ? idee.projet : classer(texte, projets);
      return { ...idee, texte, passages: 0, projet, par: idee.par === "main" ? "main" : projet ? "mot" : null };
    }
    case "projet": { const projet = op.projet && projets.some((p) => p.id === op.projet) ? op.projet : null; return { ...idee, projet, par: "main" }; }
    case "corbeille": return idee.etat !== "active" ? undefined : { ...idee, etat: "corbeille" };
    case "restaurer": return idee.etat === "corbeille" ? { ...idee, etat: "active" } : idee.etat === "tache" ? { ...idee, etat: "active", tache: null } : undefined;
    case "tache": return idee.etat !== "active" ? undefined : { ...idee, etat: "tache", tache: op.tache };   // devenue une tâche : elle sort de Discover et garde le lien
    case "effacer": return idee.etat !== "corbeille" ? undefined : null;
    case "annuler": { if (!avant) return undefined; const { fuseau: de, ...entier } = avant, a = seulement(entier, op.champs); if (a.projet && projets.length && !projets.some((p) => p.id === a.projet)) a.projet = a.par = null; return { ...idee, ...(op.champs ? {} : { tache: null }), ...(reporterAttentes([a], de, fuseau(), t)[0] || a), id: idee.id, cree: idee.cree, source: idee.source }; }   // le fuseau a pu changer depuis
  }
  return undefined;
}
// Le compte change de fuseau : une idée remise « au 15 » revient toujours le matin du 15, là où l'on est. Rend celles qui changent ; une idée
// déjà revenue ne se recache jamais.
export function reporterAttentes(idees, avant, apres, t) {
  const de = voulu(avant), vers = voulu(apres), l = [];
  for (const i of idees) { if (!(i.attend > t)) continue; const j = jourLocal(i.attend, de); if (minuitLocal(j, de) === i.attend && minuitLocal(j, vers) !== i.attend) l.push({ ...i, attend: minuitLocal(j, vers) }); }
  return l;
}

// L'état d'avant un geste, gardé pour « Annuler », dit aussi dans quel fuseau ses dates sont écrites (rien = d'office).
export const avecRepere = (photo) => (fuseau() === DOFFICE ? photo : { ...photo, fuseau: fuseau() });

// --- Les images d'une idée ou d'une tâche ---
// L'appareil les réduit avant l'envoi (images.js) ; le serveur vérifie leur poids et que ce sont bien des JPEG (src/images.js).
export const IMAGES = 4;                 // par idée ou par tâche, à l'écran (une tâche née d'une idée : les siennes et celles de l'idée) ; le serveur en accepte un peu plus : deux appareils sans réseau ne se perdent rien
export const IMAGES_AU_PLUS = 12, POIDS_IMAGE = 400000, POIDS_PETITE = 24000;   // en octets
export const IMAGE_OTEE = 30 * 864e5;    // une image retirée reste là 30 jours, pour « Annuler »
// `autour` : l'idée existe-t-elle, sinon la tâche, et combien d'images a-t-elle déjà ? Même façon de répondre que `appliquer`. L'image d'une tâche
// porte son numéro deux fois : dans `idee`, comme toutes les autres (un appareil resté en 6.5 la lit sans se tromper), et dans `tache`.
export function appliquerImage(x, op, { idee = false, tache = false, nombre = 0 } = {}) {
  if (op.type === "i.poser") {
    const l = Math.round(op.l), h = Math.round(op.h); if (x || !(idee || tache) || nombre >= IMAGES_AU_PLUS || !(l > 0 && l <= 8000 && h > 0 && h <= 8000)) return undefined;
    return { id: op.sur, idee: op.idee, ...(idee ? {} : { tache: op.idee }), l, h, ordre: Number.isFinite(op.ordre) ? Math.round(op.ordre) : op.t, cree: op.t, ote: null, poids: null };
  }
  if (!x) return undefined;
  if (op.type === "i.oter") return x.ote ? undefined : { ...x, ote: op.t };
  return x.ote ? { ...x, ote: null } : undefined;   // i.remettre
}
export const imagesDe = (images, idee) => [...images].filter((x) => x.idee === idee && !x.ote).sort((a, b) => a.ordre - b.ordre || (a.id < b.id ? -1 : 1));
// Ce que l'appareil photo a écrit dans un JPEG (lieu, date, modèle) est dans des blocs à part, avant l'image. `nettoyer` rend le fichier sans
// eux ; il ne garde que le profil de couleur. Rend null si ce n'est pas un JPEG.
const CACHES = (m, o, i) => (m >= 0xe1 && m <= 0xef && m !== 0xe2 && m !== 0xee) || m === 0xfe || (m === 0xe2 && String.fromCharCode(...o.subarray(i + 4, i + 15)) !== "ICC_PROFILE");
export function blocs(o) {   // [{ marque, debut, fin, cache }] jusqu'à l'image elle-même ; null si ce n'est pas un JPEG
  if (!(o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff)) return null; const l = []; let i = 2;
  while (i + 4 <= o.length && o[i] === 0xff) {
    const marque = o[i + 1]; if (marque === 0xff) { i++; continue; } if (marque === 0xda) return Object.assign(l, { suite: i });
    const fin = i + 2 + (o[i + 2] << 8) + o[i + 3]; if (fin <= i + 3) return null; l.push({ marque, debut: i, fin, cache: CACHES(marque, o, i) }); i = fin;
  }
  return Object.assign(l, { suite: -1 });   // l'image commence plus loin que ce qui a été donné
}
export function nettoyer(octets) {
  const l = blocs(octets); if (!l || l.suite < 0) return null;
  const morceaux = [octets.subarray(0, 2), ...l.filter((b) => !b.cache).map((b) => octets.subarray(b.debut, b.fin)), octets.subarray(l.suite)], r = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let k = 0; for (const m of morceaux) { r.set(m, k); k += m.length; } return r;
}

// Discover : les idées actives qui ne sont pas remises à plus tard, celle qui attend depuis le plus longtemps d'abord.
const parAttente = (a, b) => a.attend - b.attend || a.cree - b.cree || (a.id < b.id ? -1 : 1);
export const aVoir = (idees, t = Date.now()) => idees.filter((i) => i.etat === "active" && i.attend <= t).sort(parAttente);
// Celles qui ont été remises à plus tard, la première à revenir d'abord.
export const plusTard = (idees, t = Date.now()) => idees.filter((i) => i.etat === "active" && i.attend > t).sort(parAttente);
// Réparer (version 5) : une idée cachée par un glissement ou par « Passer » doit redevenir visible ; celle qu'on a remise à plus tard
// lui-même (1, 7, 14, 30 jours ou un autre nombre de la roue) reste cachée. `gestes` : les gestes du journal sur cette idée ({ type, t, annule, avant }), du plus ancien au
// plus récent. Rend "visible" (rien à faire), "passer" (cachée par un glissement), "choisi" (remise à plus tard à la main) ou "doute".
export function causeDuRepos(idee, gestes, t = Date.now()) {
  if (idee.etat !== "active" || idee.attend <= t) return "visible";
  const dernier = [...gestes].reverse().find((g) => !g.annule && (g.type === "passer" || g.type === "delai" || g.type === "creer") && (g.type === "creer" || g.avant));
  if (!dernier) return "doute";
  if (dernier.type === "passer") return REPOS.some((n) => dans(dernier.t, n) === idee.attend) ? "passer" : "doute";
  return (dernier.type === "creer" ? DELAIS : JOURS).some((n) => dans(dernier.t, n) === idee.attend) ? "choisi" : "doute";
}
// La prochaine idée à revenir, quand il n'y a plus rien à voir.
export const prochaine = (idees, t = Date.now()) => idees.filter((i) => i.etat === "active" && i.attend > t).reduce((m, i) => (!m || i.attend < m.attend ? i : m), null);
