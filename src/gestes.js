// Lecture et écriture des idées, des tâches, des filtres, des sections et des réglages du compte. Tous les changements arrivent sous forme de gestes
// (public/app/regles.js, public/app/taches.js) : chacun porte un numéro unique, rangé dans le journal avec l'état d'avant.
// Un geste déjà reçu n'est jamais appliqué une deuxième fois. Dans le journal, la colonne « idee » porte le numéro de ce
// que le geste touche : une idée, une tâche, un filtre, une section ou la ligne des réglages.
import { IMAGE_OTEE, PHOTO_IDEE, appliquer, appliquerImage, avecRepere, reporterAttentes, sorte, valide, visee } from "../public/app/regles.js";
import { avecFuseau } from "../public/app/fuseau.js";
import { PHOTO_TACHE, appliquerFiltre, appliquerSection, appliquerTache } from "../public/app/taches.js";
import { appliquerReglage } from "../public/app/couleur.js";
import { listeAgendas } from "./agendas.js";
import { direIa, resumeIa } from "./ia.js";
import { TOUTES, jeter } from "./images.js";

const FUTUR = 5 * 60000, PASSE = 90 * 864e5, MAX_GESTES = 100, GARDE = 120 * 864e5;
const json = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
export const lireProjet = (p) => { const mots = json(p.mots, []); return { id: p.id, nom: p.nom, mots: Array.isArray(mots) ? mots : [], ordre: p.ordre, actif: !!p.actif, parent: p.parent || null, favori: !!p.favori }; };
export const PROJETS = "SELECT id, nom, mots, ordre, actif, parent, favori FROM projets ORDER BY ordre, nom";
// Le repère « quelque chose a changé ? » : le dernier rang du journal, et le compte de ce qui change sans passer par lui. Une ligne lue dans
// chaque table. Un appareil qui a déjà ce repère n'a rien à relire.
export const REPERE = "SELECT (SELECT MAX(rowid) FROM journal) AS j, (SELECT valeur FROM reperes WHERE cle = 'neuf') AS n";
const direRepere = (l) => `${l?.j || 0}.${l?.n || 0}`;
export const lireRepere = async (env) => direRepere(await env.BASE.prepare(REPERE).first());
export const bouger = (env) => env.BASE.prepare("INSERT INTO reperes (cle, valeur) VALUES ('neuf', 1) ON CONFLICT(cle) DO UPDATE SET valeur = valeur + 1").run();
const photo = (x, champs) => Object.fromEntries(champs.map((c) => [c, x[c] ?? null]));

// On n'écrit que ce qui change : deux appareils, ou une IA et la personne, qui changent en même temps deux choses différentes ne s'effacent rien.
const changes = (champs, s, x) => champs.filter((c) => JSON.stringify(s[c] ?? null) !== JSON.stringify(x?.[c] ?? null));
export const SORTES = {
  idee: {
    table: "idees", colonnes: "id, texte, cree, projet, par, attend, passages, etat, source, tache", champs: PHOTO_IDEE, lire: (l) => l,
    appliquer: (x, op, projets, avant) => appliquer(x, op, projets, avant),
    ecrire: (env, s, existe, t, x) => existe
      ? env.BASE.prepare(`UPDATE idees SET ${[...changes(SORTES.idee.champs, s, x).map((c) => `${c} = ?${SORTES.idee.champs.indexOf(c) + 2}`), "maj = ?9"].join(", ")} WHERE id = ?1`).bind(s.id, s.texte, s.projet, s.par, s.attend, s.passages, s.etat, s.tache ?? null, t)
      : env.BASE.prepare("INSERT OR IGNORE INTO idees (id, texte, cree, projet, par, attend, passages, etat, source, tache, maj) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)").bind(s.id, s.texte, s.cree, s.projet, s.par, s.attend, s.passages, s.etat, s.source, s.tache ?? null, t),
  },
  tache: {
    table: "taches", colonnes: "id, titre, note, projet, parent, jour, heure, repete, priorite, etiquettes, ordre, etat, faite, fois, tour, idee, cree, section, rj, duree, prec, rappels", champs: PHOTO_TACHE,
    lire: (l) => ({ ...l, repete: l.repete ? json(l.repete, null) : null, etiquettes: json(l.etiquettes, []), prec: l.prec ? json(l.prec, null) : null, rappels: l.rappels ? json(l.rappels, null) : null }),
    appliquer: (x, op, projets, avant) => appliquerTache(x, op, projets, avant),
    ecrire: (env, s, existe, t, x) => env.BASE.prepare(`INSERT INTO taches (id, titre, note, projet, parent, jour, heure, repete, priorite, etiquettes, ordre, etat, faite, fois, tour, idee, cree, maj, section, rj, duree, prec, rappels) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)
      ON CONFLICT(id) DO UPDATE SET ${["maj", ...changes(SORTES.tache.champs, s, x)].map((c) => `${c} = excluded.${c}`).join(", ")}`)
      .bind(s.id, s.titre, s.note, s.projet, s.parent, s.jour, s.heure, s.repete ? JSON.stringify(s.repete) : null, s.priorite, JSON.stringify(s.etiquettes), s.ordre, s.etat, s.faite, s.fois, s.tour, s.idee, s.cree, t, s.section ?? null, s.rj ?? null, s.duree ?? null, s.prec ? JSON.stringify(s.prec) : null, s.rappels ? JSON.stringify(s.rappels) : null),
  },
  filtre: {
    table: "filtres", colonnes: "id, nom, regle, ordre", champs: ["nom", "regle", "ordre"], lire: (l) => ({ id: l.id, nom: l.nom, regle: json(l.regle, {}), ordre: l.ordre }),
    appliquer: (x, op) => appliquerFiltre(x, op),
    ecrire: (env, s, existe, t) => env.BASE.prepare("INSERT INTO filtres (id, nom, regle, ordre, maj) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET nom = ?2, regle = ?3, maj = ?5").bind(s.id, s.nom, JSON.stringify(s.regle), s.ordre, t),
  },
  section: {
    table: "sections", colonnes: "id, projet, nom, ordre, replie", champs: ["nom", "ordre", "replie"], lire: (l) => ({ id: l.id, projet: l.projet, nom: l.nom, ordre: l.ordre, replie: !!l.replie }),
    appliquer: (x, op, projets) => appliquerSection(x, op, projets),
    ecrire: (env, s, existe, t) => env.BASE.prepare("INSERT INTO sections (id, projet, nom, ordre, replie, maj) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(id) DO UPDATE SET nom = ?3, ordre = ?4, replie = ?5, maj = ?6").bind(s.id, s.projet, s.nom, s.ordre, s.replie ? 1 : 0, t),
  },
  image: {   // l'image elle-même est dans images_octets (src/images.js), jamais lue ici
    table: TOUTES, colonnes: "id, idee, tache, l, h, ordre, cree, ote, poids", champs: ["ote"], lire: ({ tache, ...l }) => (tache ? { ...l, tache } : l),   // idées et tâches : deux tables, lues comme une seule
    appliquer: (x, op, projets, avant, autour) => appliquerImage(x, op, autour),
    ecrire: (env, s, existe, t) => existe
      ? env.BASE.prepare(`UPDATE ${s.tache ? "images_taches" : "images"} SET ote = ?2, maj = ?3 WHERE id = ?1`).bind(s.id, s.ote, t)
      : env.BASE.prepare(`INSERT OR IGNORE INTO ${s.tache ? "images_taches (id, tache" : "images (id, idee"}, l, h, ordre, cree, maj) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`).bind(s.id, s.idee, s.l, s.h, s.ordre, s.cree, t),
  },
  reglage: {   // une seule ligne : les réglages du compte, qui suivent d'un appareil à l'autre
    table: "reglages", colonnes: "id, couleur, rappels, icone, mode, fuseau, agenda", champs: ["couleur", "rappels", "icone", "mode", "fuseau", "agenda"], lire: (l) => ({ id: l.id, couleur: l.couleur, rappels: l.rappels ? json(l.rappels, null) : null, icone: l.icone, mode: l.mode, fuseau: l.fuseau, agenda: l.agenda }),
    appliquer: (x, op) => appliquerReglage(x, op),
    ecrire: (env, s, existe, t, x) => env.BASE.prepare(`INSERT INTO reglages (id, couleur, maj, rappels, icone, mode, fuseau, agenda) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(id) DO UPDATE SET ${["maj", ...changes(SORTES.reglage.champs, s, x)].map((c) => `${c} = excluded.${c}`).join(", ")}`).bind(s.id, s.couleur, t, s.rappels ? JSON.stringify(s.rappels) : null, s.icone ?? null, s.mode ?? null, s.fuseau ?? null, s.agenda ?? null),
  },
};

const attentes = async (env, t) => (await env.BASE.prepare(`SELECT ${SORTES.idee.colonnes} FROM idees WHERE attend > ?`).bind(t).all()).results;
const FUSEAU = "SELECT fuseau FROM reglages LIMIT 1";
// Le compte change de fuseau : les idées remises à plus tard reviennent le matin du même jour, là-bas. Une seule écriture, quel que soit leur nombre.
async function reporter(env, avant, apres, op, t, touche) {
  const results = await attentes(env, op.t), anciens = new Map(results.map((i) => [i.id, i.attend]));
  const changees = reporterAttentes(results, avant, apres, op.t); if (!changees.length) return [];
  for (const i of changees) touche.idee.set(i.id, i); const paires = JSON.stringify([...new Map(changees.map((i) => [anciens.get(i.id), i.attend]))]);
  return [env.BASE.prepare("UPDATE idees SET attend = (SELECT json_extract(value, '$[1]') FROM json_each(?1) WHERE json_extract(value, '$[0]') = attend), maj = ?2 WHERE attend IN (SELECT json_extract(value, '$[0]') FROM json_each(?1))").bind(paires, t)];
}
export async function projets(env) { return (await env.BASE.prepare(PROJETS).all()).results.map(lireProjet); }
// Tout ce que le téléphone garde : projets, idées, tâches (les terminées et supprimées depuis moins de 4 mois), filtres, sections, réglages, et ce qu'on sait des images (pas les images).
export async function etat(env, t = Date.now()) {
  const [re, p, i, ta, f, s, r, im, ag, ia] = await env.BASE.batch([
    env.BASE.prepare(REPERE),
    env.BASE.prepare(PROJETS), env.BASE.prepare(`SELECT ${SORTES.idee.colonnes} FROM idees ORDER BY cree`),
    env.BASE.prepare(`SELECT ${SORTES.tache.colonnes} FROM taches WHERE etat = 'active' OR parent IS NOT NULL OR maj > ?1 ORDER BY cree`).bind(t - GARDE), env.BASE.prepare(`SELECT ${SORTES.filtre.colonnes} FROM filtres ORDER BY ordre`),
    env.BASE.prepare(`SELECT ${SORTES.section.colonnes} FROM sections ORDER BY ordre`), env.BASE.prepare(`SELECT ${SORTES.reglage.colonnes} FROM reglages`),
    env.BASE.prepare(`SELECT ${SORTES.image.colonnes} FROM ${TOUTES} WHERE ote IS NULL OR ote > ?1`).bind(t - IMAGE_OTEE), env.BASE.prepare(listeAgendas), env.BASE.prepare(resumeIa),
  ]);
  return { t, repere: direRepere(re.results[0]), projets: p.results.map(lireProjet), idees: i.results, taches: ta.results.map(SORTES.tache.lire), filtres: f.results.map(SORTES.filtre.lire), sections: s.results.map(SORTES.section.lire), reglages: r.results.map(SORTES.reglage.lire), images: im.results.map(SORTES.image.lire), agendas: ag.results, ia: await direIa(env, ia.results[0]) };
}

// Applique une suite de gestes, dans l'ordre. Rend les gestes traités et ce qu'ils ont touché, dans l'état final.
// `ia` : { acces, lot, demande } quand c'est une IA qui les fait (outils-ia.js) ; jamais rempli par ce qu'un appareil envoie.
export async function recevoir(env, gestes, t = Date.now(), ia = null) {
  if (!Array.isArray(gestes) || gestes.length > MAX_GESTES) return null;
  const [pr, fu, re] = await env.BASE.batch([env.BASE.prepare(PROJETS), env.BASE.prepare(FUSEAU), env.BASE.prepare(REPERE)]), r0 = re.results[0], liste = pr.results.map(lireProjet), fait = [], refus = []; let coupe = false, fuseau = fu.results[0]?.fuseau ?? null, notes = 0;
  const touche = { idee: new Map(), tache: new Map(), filtre: new Map(), section: new Map(), reglage: new Map(), image: new Map() }, parti = { idee: new Set(), tache: new Set(), filtre: new Set(), section: new Set(), reglage: new Set(), image: new Set() };
  for (const g of gestes) {
    if (!valide(g)) { if (g && typeof g.op === "string") refus.push(g.op.slice(0, 36)); continue; }
    const op = { ...g, t: g.t > t + FUTUR || g.t < t - PASSE ? t : Math.round(g.t) };   // l'heure du geste vient du téléphone, dans des limites raisonnables
    const quoi = sorte(op), S = SORTES[quoi], id = visee(op), annule = op.type.endsWith("annuler");
    const [deja, ligne, cible, encore] = await env.BASE.batch([
      env.BASE.prepare("SELECT op FROM journal WHERE op = ?").bind(op.op),
      env.BASE.prepare(`SELECT ${S.colonnes} FROM ${S.table} WHERE id = ?`).bind(id),
      env.BASE.prepare("SELECT avant, annule, idee FROM journal WHERE op = ?").bind(annule ? op.cible : ""),
      ...(ia ? [env.BASE.prepare("SELECT id FROM acces_ia WHERE id = ? AND coupe IS NULL").bind(ia.acces)] : []),
    ]);
    if (ia && !encore.results.length) { coupe = true; break; }   // l'accès vient d'être coupé : la demande en cours s'arrête là
    const x = ligne.results[0] ? S.lire(ligne.results[0]) : null; fait.push(op.op);
    if (deja.results.length) { if (x) touche[quoi].set(id, x); if (op.type === "r.poser" && op.fuseau !== undefined) for (const i of await attentes(env, op.t)) touche.idee.set(i.id, i); continue; }   // déjà reçu, mais la réponse s'est perdue : les idées déplacées avec le fuseau repartent aussi
    const v = cible.results[0], avant = v && !v.annule && v.idee === id && v.avant ? JSON.parse(v.avant) : undefined;
    let autour; if (op.type === "i.poser" && !x) { const a = await env.BASE.prepare(`SELECT (SELECT COUNT(*) FROM idees WHERE id = ?1) AS idee, (SELECT COUNT(*) FROM taches WHERE id = ?1) AS tache, (SELECT COUNT(*) FROM ${TOUTES} WHERE ote IS NULL AND idee IN (?1, (SELECT idee FROM taches WHERE id = ?1))) AS nombre`).bind(op.idee).first(); autour = { idee: !!a.idee, tache: !!a.tache, nombre: a.nombre }; }
    const suite = avecFuseau(fuseau, () => S.appliquer(x, op, liste, avant, autour));
    notes++; const noter = env.BASE.prepare("INSERT OR IGNORE INTO journal (op, idee, type, t, avant, recu, acces, lot, demande) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)").bind(op.op, id, op.type, op.t, x && suite !== undefined && suite !== null ? JSON.stringify(quoi === "idee" ? avecFuseau(fuseau, () => avecRepere(photo(x, S.champs))) : photo(x, S.champs)) : null, t, ia?.acces ?? null, ia?.lot ?? null, ia?.demande ?? null);
    if (suite === undefined) { await noter.run(); if (x) touche[quoi].set(id, x); continue; }
    if (suite === null) {   // effacé pour de bon (idée, tâche, filtre ou section) : la ligne part, son texte sort aussi du journal, et elle quitte « Ce que l'IA a changé »
      await env.BASE.batch([env.BASE.prepare(`DELETE FROM ${S.table} WHERE id = ?`).bind(id), env.BASE.prepare("UPDATE journal SET avant = NULL, acces = NULL, lot = NULL, demande = NULL WHERE idee = ?").bind(id), noter,
        ...(quoi === "idee" || quoi === "tache" ? jeter((col) => `${col} = ?`).map((x) => env.BASE.prepare(x).bind(id)) : [])]);   // ses images avec elle
      if (quoi === "idee" || quoi === "tache") for (const [k, im] of touche.image) if (im.idee === id) touche.image.delete(k);
      touche[quoi].delete(id); parti[quoi].add(id); continue;
    }
    const ailleurs = quoi === "reglage" && suite.fuseau !== fuseau ? await reporter(env, fuseau, suite.fuseau, op, t, touche) : []; if (quoi === "reglage") fuseau = suite.fuseau;
    await env.BASE.batch([S.ecrire(env, suite, !!x, t, x), noter, ...ailleurs, ...(annule ? [env.BASE.prepare("UPDATE journal SET annule = 1 WHERE op = ?").bind(op.cible)] : []),
      ...(op.type === "i.oter" ? jeter(() => "ote < ?").map((x) => env.BASE.prepare(x).bind(t - IMAGE_OTEE)) : [])]);   // le ménage des images retirées depuis longtemps
    touche[quoi].set(id, suite); parti[quoi].delete(id);
  }
  // Rien d'autre que ces gestes n'a été écrit entre-temps : l'appareil qui avait le repère d'avant est à jour, sans tout relire.
  const r1 = await env.BASE.prepare(REPERE).first(), seul = (r1.j || 0) - (r0.j || 0) === notes && r1.n === r0.n;
  return { t, ...(coupe ? { coupe } : {}), repere: seul ? [direRepere(r0), direRepere(r1)] : null, fait, refus, idees: [...touche.idee.values()], effacees: [...parti.idee], taches: [...touche.tache.values()], tachesEffacees: [...parti.tache], filtres: [...touche.filtre.values()], filtresOtes: [...parti.filtre], sections: [...touche.section.values()], sectionsOtees: [...parti.section], reglages: [...touche.reglage.values()], images: [...touche.image.values()] };
}

// Projets : changer le nom, les mots-clés, le sommeil ou le projet parent d'un projet, ou en ajouter un. Un seul niveau de sous-projets :
// un projet qui a des sous-projets ne peut pas en devenir un. Un envoi sans « parent » (téléphone resté sur une ancienne version) n'y touche pas.
// Depuis la version 5 : { ordre: [numéros] } range les projets à la main ; { id, favori } ou { id, actif } seuls (sans « nom ») ne changent
// que cela ; { id, supprimer: true } retire le projet sans rien perdre : ses tâches vont dans la boîte de réception, ses idées restent
// sans projet, ses sous-projets remontent d'un niveau, ses sections partent (une tâche qui en garde le numéro se lit « hors section »).
const cleProjet = (nom) => nom.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
export async function reglerProjet(env, c) {
  if (!c || typeof c !== "object") return null;
  if (Array.isArray(c.ordre)) {
    const liste = await projets(env), connus = new Set(liste.map((p) => p.id)), voulus = [...new Set(c.ordre.filter((id) => typeof id === "string" && connus.has(id)))];
    const suite = [...voulus, ...liste.filter((p) => !voulus.includes(p.id)).map((p) => p.id)];   // ceux qui ne sont pas cités gardent leur ordre, à la suite
    if (suite.length) await env.BASE.batch(suite.map((id, k) => env.BASE.prepare("UPDATE projets SET ordre = ?2 WHERE id = ?1").bind(id, k + 1)));
    return projets(env);
  }
  if (c.id && !("nom" in c)) {
    const liste = await projets(env), p = liste.find((x) => x.id === c.id); if (!p) return null;
    if (c.supprimer === true) {
      const t = Date.now();
      await env.BASE.batch([
        env.BASE.prepare("UPDATE taches SET projet = NULL, section = NULL, maj = ?2 WHERE projet = ?1").bind(p.id, t),
        env.BASE.prepare("UPDATE idees SET projet = NULL, par = NULL, maj = ?2 WHERE projet = ?1").bind(p.id, t),
        env.BASE.prepare("UPDATE projets SET parent = NULL WHERE parent = ?1").bind(p.id),
        env.BASE.prepare("UPDATE journal SET avant = NULL WHERE idee IN (SELECT id FROM sections WHERE projet = ?1)").bind(p.id),
        env.BASE.prepare("DELETE FROM sections WHERE projet = ?1").bind(p.id),
        env.BASE.prepare("DELETE FROM projets WHERE id = ?1").bind(p.id),
      ]);
      return projets(env);
    }
    if (typeof c.favori !== "boolean" && typeof c.actif !== "boolean") return null;
    await env.BASE.prepare("UPDATE projets SET favori = ?2, actif = ?3 WHERE id = ?1").bind(p.id, (typeof c.favori === "boolean" ? c.favori : p.favori) ? 1 : 0, (typeof c.actif === "boolean" ? c.actif : p.actif) ? 1 : 0).run();
    return projets(env);
  }
  const nom = String(c?.nom ?? "").replace(/\s+/g, " ").trim().slice(0, 40), mots = [...new Set((Array.isArray(c?.mots) ? c.mots : []).map((m) => String(m).replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 30);
  if (!nom) return null;
  const liste = await projets(env), ancien = c.id ? liste.find((p) => p.id === c.id) : null;
  if (c.id && !ancien) return null;
  const mere = "parent" in c ? liste.find((p) => p.id === c.parent && !p.parent && p.id !== c.id) : null;
  const parent = !("parent" in c) ? ancien?.parent ?? null : mere && !(ancien && liste.some((p) => p.parent === ancien.id)) ? mere.id : null;
  if (ancien) await env.BASE.prepare("UPDATE projets SET nom = ?2, mots = ?3, actif = ?4, parent = ?5, favori = ?6 WHERE id = ?1").bind(ancien.id, nom, JSON.stringify(mots), c.actif === false ? 0 : 1, parent, (typeof c.favori === "boolean" ? c.favori : ancien.favori) ? 1 : 0).run();
  else {
    let id = cleProjet(nom) || "projet"; while (liste.some((p) => p.id === id)) id += "-2";
    await env.BASE.prepare("INSERT INTO projets (id, nom, mots, ordre, actif, parent) VALUES (?1, ?2, ?3, ?4, 1, ?5)").bind(id, nom, JSON.stringify(mots), Math.max(0, ...liste.map((p) => p.ordre)) + 1, parent).run();
  }
  return projets(env);
}
