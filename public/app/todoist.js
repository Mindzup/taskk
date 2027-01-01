// Importer depuis Todoist : lire une sauvegarde (ZIP) ou des projets exportés (CSV), sans compte ni clé. Ici, seulement la lecture : ce
// fichier ne touche ni à l'écran ni à la base (voir importer.js). Règle unique : rien ne se perd en silence. Ce qui n'est pas compris
// (une date, une répétition, une ligne) est gardé tel quel dans la note de la tâche, et dit dans `doutes`.
// Taskk n'est pas affilié à Todoist ; le nom ne sert qu'à dire d'où vient le fichier.
import { ecart, heureLocale, instantLocal, jourLocal, normaliser, plus } from "./regles.js";
import { decalage, fuseauValide, nomSur } from "./fuseau.js";
import { faire, finDuMois, plusMois, premiere, regleValide } from "./repetitions.js";
import { LIMITE_NOTE, LIMITE_TITRE, MAX_ETIQUETTES, dureeValide, etiquette, jourValide, lire } from "./taches.js";

// --- Les fichiers ---
const TAILLE_MAX = 30e6;   // tout ce qu'une sauvegarde contient, une fois ouverte
// UTF-8 d'abord ; un fichier réenregistré par un tableur peut être dans l'ancien codage de Windows.
function texteDe(octets) { try { return new TextDecoder("utf-8", { fatal: true }).decode(octets); } catch { return new TextDecoder("windows-1252").decode(octets); } }
// La taille annoncée par un ZIP ne prouve rien : on compte ce qui sort, et on s'arrête à `max`.
async function deplier(octets, max) {
  if (typeof DecompressionStream === "undefined") throw new Error("zip");
  const sortie = new Blob([octets]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), l = []; let n = 0;
  for (;;) { const { done, value } = await sortie.read(); if (done) break; if ((n += value.length) > max) { sortie.cancel().catch(() => {}); throw new Error("taille"); } l.push(value); }
  const r = new Uint8Array(n); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r;
}
// Les fichiers d'un ZIP, lus depuis sa table (à la fin du fichier) : [{ nom, octets, date }]. Les dossiers et les fichiers cachés sont passés.
export async function lireZip(octets) {
  const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength); let f = octets.length - 22, total = 0; const l = [];
  while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error("zip");
  for (let n = v.getUint16(f + 10, true), i = v.getUint32(f + 16, true); n > 0; n--) {
    if (v.getUint32(i, true) !== 0x02014b50) throw new Error("zip");
    const mode = v.getUint16(i + 10, true), heure = v.getUint16(i + 12, true), jour = v.getUint16(i + 14, true), serre = v.getUint32(i + 20, true), plein = v.getUint32(i + 24, true);
    const nom = texteDe(octets.subarray(i + 46, i + 46 + v.getUint16(i + 28, true))), ici = v.getUint32(i + 42, true); i += 46 + v.getUint16(i + 28, true) + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
    if (nom.endsWith("/") || /(?:^|\/)(?:\.|__MACOSX\/)/.test(nom)) continue;
    if (total + plein > TAILLE_MAX) throw new Error("taille"); if (mode !== 0 && mode !== 8) throw new Error("zip");
    const d = ici + 30 + v.getUint16(ici + 26, true) + v.getUint16(ici + 28, true), corps = octets.subarray(d, d + serre);
    const ouvert = mode ? await deplier(corps, TAILLE_MAX - total) : corps; if ((total += ouvert.length) > TAILLE_MAX) throw new Error("taille");
    l.push({ nom, octets: ouvert, date: new Date(1980 + (jour >> 9), ((jour >> 5) & 15) - 1, jour & 31, heure >> 11, (heure >> 5) & 63).getTime() });
  }
  return l;
}
// Un tableau CSV : virgules, points-virgules ou tabulations, guillemets doublés, retours à la ligne dans une case.
export function lireCsv(texte) {
  const s = texte.replace(/^\uFEFF/, ""), tete = s.slice(0, (s.indexOf("\n") + 1 || s.length + 1) - 1), sep = [",", ";", "\t"].sort((a, b) => tete.split(b).length - tete.split(a).length)[0];
  const lignes = []; let ligne = [], c = "", cite = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (cite) { if (x !== '"') c += x; else if (s[i + 1] === '"') { c += x; i++; } else cite = false; }
    else if (x === '"' && !c) cite = true;
    else if (x === sep) { ligne.push(c); c = ""; }
    else if (x === "\n" || x === "\r") { if (x === "\r" && s[i + 1] === "\n") i++; ligne.push(c); lignes.push(ligne); ligne = []; c = ""; }
    else c += x;
  }
  if (c || ligne.length) { ligne.push(c); lignes.push(ligne); }
  return lignes;
}
// Le nom du projet, d'après celui du fichier : « Courses [6XGgm6PH].csv », « Courses (1).csv ».
export function nomDuProjet(fichier) { return fichier.normalize("NFC").split("/").pop().replace(/\.csv$/i, "").replace(/ \(\d+\)$/, "").replace(/ ?\[[A-Za-z0-9]{6,}\]$/, "").replace(/\s+/g, " ").trim(); }
const BOITES = new Set(["inbox", "boite de reception"]);

// --- Les dates ---
// Rend { jour, heure, repete, duree, doute } ; `doute` dit ce qui a été supposé ; null : pas compris.
// `t` : maintenant ; `ref` : la date du fichier, d'où se comptent « demain » et une date sans année.
const PLAT = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’ʼ]/g, "'").replace(/[\s\u00a0\u202f]+/g, " ").trim();
const SUPPOSE = { annee: "Année supposée", ordre: "Jour et mois à vérifier", debut: "Prochaine date à vérifier", fin: "Fin à vérifier", relatif: "Date comptée depuis le fichier", heure: "Heure à vérifier" };
// Une date sans année est de l'année du fichier, comme Todoist l'écrit ; trop loin de lui, c'est l'année voisine, et on le dit.
function sansAnnee(mo, j, ref) {
  const r = jourLocal(ref), a = Number(r.slice(0, 4)); if (j > finDuMois(2028, mo)) return null; const d = faire(a, mo, j);
  return Math.abs(ecart(r, d)) <= 300 ? { jour: d } : { jour: faire(ecart(r, d) > 0 ? a - 1 : a + 1, mo, j), doute: SUPPOSE.annee };
}
const date = (a, mo, j) => (mo >= 1 && mo <= 12 && j >= 1 && j <= finDuMois(a, mo) ? faire(a, mo, j) : null), an = (s) => (s.length === 2 ? 2000 + Number(s) : Number(s));
// « Après l'avoir faite » n'a de sens que pour un rythme sans jour fixe ; et un rythme sans jour fixe n'a pas de prochaine date dans le fichier.
function rythme(r, { coche, debut, fin, heure, duree, doute, t }) {
  const auj = jourLocal(t), fixe = r.js || r.jm || r.jl || r.rg, regle = regleValide({ ...r, ...(coche && !fixe ? { coche: true } : {}), ...(fin && !fin.pendant ? fin : {}) }); if (!regle) return null;
  const jour = premiere(regle, debut && debut > auj ? debut : auj), flou = !debut && (fixe ? regle.n > 1 && regle.u !== "j" : regle.u !== "j" || regle.n > 1); if (fin?.pendant) regle.jusqu = plus(jour, fin.pendant * fin.jours - 1);
  if (regle.jusqu && regle.jusqu < jour) return null;
  return { jour, heure, duree, repete: regle, doute: [doute, flou && SUPPOSE.debut, fin?.pendant && !debut && SUPPOSE.fin].filter(Boolean).join(" · ") || null };
}

// Le français : le lecteur de l'app, s'il comprend tout. Ce que Todoist écrit autrement est d'abord remis dans ses mots.
const JOURS_COURTS = { lun: "lundi", mar: "mardi", mer: "mercredi", jeu: "jeudi", ven: "vendredi", sam: "samedi", dim: "dimanche" };
const MOIS_FR = "janv(?:ier)?|fevr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?", RANG_MOIS_FR = ["jan", "fev", "mar", "avr", "mai", "juin", "juil", "aou", "sep", "oct", "nov", "dec"];
const moisFr = (s) => RANG_MOIS_FR.findIndex((m) => s.startsWith(m)) + 1;
function francais(brut, { t, ref }) {
  let s = PLAT(brut).replace(/,/g, " ").replace(/ +/g, " "), doute = null, coche = false;
  const recurrent = /^(?:chaque|tous|toutes|tout|ch|apres \d|un \w+ sur |une \w+ sur |quotidien|hebdomadaire|mensuel|annuel|les? .+ (?:du|de chaque) mois$)/.test(s);
  if (!recurrent) {
    const m = s.match(new RegExp(`^(?:(?:${Object.keys(JOURS_COURTS).join("|")})[a-z]*\\.? )?(?:le )?(\\d{1,2})(?:er)? (${MOIS_FR})\\.?(?: (?!\\d{1,2} ?[h:])(\\d{4}))?(?: (.+))?$`)) || s.match(/^(?:le )?(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?(?: (.+))?$/);
    if (m) {
      const mo = Number(m[2]) || moisFr(m[2]), q = m[3] ? { jour: date(an(m[3]), mo, Number(m[1])) } : mo <= 12 ? sansAnnee(mo, Number(m[1]), ref) : null; if (!q?.jour) return null;
      const h = m[4] ? lire("demain " + m[4], { t, sauf: new Set(["projet:mot"]) }) : null; if (h && (h.titre || !h.heure)) return null;
      return { jour: q.jour, heure: h?.heure ?? null, duree: h?.duree ?? null, repete: null, doute: q.doute || null };
    }
  } else {
    if (/^\S+ ?!/.test(s) || s.startsWith("apres ")) coche = true;
    s = s.replace(/ ?!/, "").replace(/^ch /, "chaque ").replace(/^apres (\d+ \w+)$/, "tous les $1").replace(/^quotidien(?:nement)?/, "tous les jours").replace(/^hebdomadaire(?:ment)?/, "toutes les semaines").replace(/^mensuel(?:lement)?/, "tous les mois").replace(/^annuel(?:lement)?/, "tous les ans");
    s = s.replace(/\b(lun|mar|mer|jeu|ven|sam|dim)\b\.?/g, (x, j) => JOURS_COURTS[j]).replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (?=(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b)/g, "$1, ");
    s = s.replace(/^(?:tous les|chaque) (matin|apres-midi|soir)s?\b/, (x, m) => `tous les jours a ${{ matin: "9h", "apres-midi": "12h", soir: "19h" }[m]}`);
    s = s.replace(/^(?:chaque|tous les) (\d{1,2}(?:er)?(?: (?:et )?\d{1,2})+)(?= |$)/, (x, l) => `les ${l.split(/ (?:et )?/).join(", ")} du mois`);
    s = s.replace(/ (?:commencant|debutant|en commencant|a compter|a partir) (?:le |du |de )?/, " a partir du ").replace(/ (?:finissant|se terminant|jusqu'au|jusqu'a) (?:le )?/, " jusqu'au ");
  }
  const base = recurrent ? t : ref, l = lire(s, { t: base, sauf: new Set(["projet:mot"]) });
  if (l.titre || !l.jour || l.compris.some((c) => !["jour", "heure", "repete", "fin", "duree"].includes(c.genre)) || (recurrent && !l.repete)) return null;
  if (!l.repete) return { jour: l.jour, heure: l.heure, duree: l.duree, repete: null, doute: SUPPOSE.relatif };
  const { jusqu, reste, ...regle } = l.repete, debut = l.compris.some((c) => c.genre === "jour") ? l.jour : null; doute = l.compris.some((c) => c.genre === "fin" && /^(?:pendant|durant)/.test(c.texte)) && !debut ? SUPPOSE.fin : null;
  return rythme(regle, { coche, debut, fin: jusqu ? { jusqu } : reste ? { reste } : null, heure: l.heure, duree: l.duree, doute, t });
}

// L'anglais : Todoist écrit ainsi les dates d'un compte en anglais, et l'app ne le lit nulle part ailleurs.
const J_EN = "(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?", MOIS_EN = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const jourEn = (s) => ["mo", "tu", "we", "th", "fr", "sa", "su"].indexOf(s.slice(0, 2)) + 1, moisEn = (s) => ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(s.slice(0, 3)) + 1;
const NB_EN = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }, N_EN = `(\\d{1,3}|${Object.keys(NB_EN).join("|")})`, nbEn = (s) => NB_EN[s] ?? Number(s);
const RANGS_EN = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: -1 }, R_EN = `(${Object.keys(RANGS_EN).join("|")})`, UNITES_EN = { d: "j", w: "s", m: "m", y: "a" }, EN_JOURS = { d: 1, w: 7 };
const liste = (s) => s.split(/ ?(?:,|\/|&| and ) ?| /).filter(Boolean), deux = (n) => String(n).padStart(2, "0"), tout = (motif) => new RegExp(`^(?:${motif})$`);
function dateEn(s, ref) {
  s = s.replace(/^(?:on |the )+/, "").replace(new RegExp(`^${J_EN} (?=.*\\d)`), ""); let m;
  if (jourValide(s)) return { jour: s };
  const ecrite = (mo, j, a) => { const q = a ? { jour: date(Number(a), mo, Number(j)) } : sansAnnee(mo, Number(j), ref); return q?.jour ? q : null; };
  if ((m = s.match(tout(`${MOIS_EN} (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?`)))) return ecrite(moisEn(m[1]), m[2], m[3]);
  if ((m = s.match(tout(`(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MOIS_EN}(?: (\\d{4}))?`)))) return ecrite(moisEn(m[2]), m[1], m[3]);
  if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?$/))) {   // 01/27 ou 27/01 : l'ordre dépend d'un réglage du compte, absent du fichier
    const a = Number(m[1]), b = Number(m[2]), [mo, j] = a > 12 ? [b, a] : [a, b]; if (mo > 12) return null;
    const q = ecrite(mo, j, m[3] && String(an(m[3]))); return q && (a <= 12 && b <= 12 && a !== b ? { ...q, doute: [q.doute, SUPPOSE.ordre].filter(Boolean).join(" · ") } : q);
  }
  const auj = jourLocal(ref), dit = (jour) => ({ jour, doute: SUPPOSE.relatif }), ajoute = (u, n) => { const [a, mo, j] = auj.split("-").map(Number); return u === "d" ? plus(auj, n) : u === "w" ? plus(auj, 7 * n) : u === "m" ? faire(...plusMois(a, mo, n), j) : faire(a + n, mo, j); };
  if (/^tod(?:ay)?$/.test(s)) return dit(auj); if (/^tom(?:orrow)?$/.test(s)) return dit(plus(auj, 1)); if (s === "yesterday") return dit(plus(auj, -1));
  if ((m = s.match(tout(`(?:in |\\+)${N_EN} (day|week|month|year)s?`)))) return dit(ajoute(m[2][0], nbEn(m[1])));
  if ((m = s.match(tout(`(?:next |this )?${J_EN}`)))) return dit(premiere({ u: "s", n: 1, js: [jourEn(m[1])] }, plus(auj, 1)));
  return null;
}
function anglais(brut, { t, ref }) {
  let s = PLAT(brut).replace(/,(?! )/g, ", "), heure = null, doute = null, m; const oter = (motif, f) => { const x = s.match(motif); if (!x || f(x) === false) return; s = (s.slice(0, x.index) + " " + s.slice(x.index + x[0].length)).replace(/ +/g, " ").trim(); };
  // L'heure d'abord, où qu'elle soit dite.
  const poser = (h, mn, moitie) => { h = Number(h); mn = Number(mn || 0); if (moitie) { if (h < 1 || h > 12) return false; h = (h % 12) + (moitie === "pm" ? 12 : 0); } if (h > 23 || mn > 59) return false; heure = `${deux(h)}:${deux(mn)}`; };
  oter(/(?:(?:at|@) ?)?\b(\d{1,2})(?:[:.](\d{2}))? ?(am|pm)\b/, (x) => poser(x[1], x[2], x[3])); if (!heure) oter(/(?:(?:at|@) ?)?\b(\d{1,2}):(\d{2})(?::\d{2})?\b/, (x) => poser(x[1], x[2]));
  if (!heure) oter(/(?:at|@) ?(\d{1,2})\b(?![/.-])/, (x) => { if (poser(x[1]) !== false && Number(x[1]) < 12) doute = SUPPOSE.heure; });
  if (!heure) oter(/(?:\b(?:at|in the) )?\b(noon|midnight|morning|afternoon|evening|night)\b/, (x) => { heure = { noon: "12:00", midnight: "00:00", morning: "09:00", afternoon: "12:00", evening: "19:00", night: "22:00" }[x[1]]; });
  s = s.replace(/^tonight$/, () => { heure ??= "22:00"; return "today"; }).replace(/^(?:every|ev|each) ?!?$/, heure ? "$& day" : "$&").replace(/ ,/g, ",").replace(/[, ]+$/, "");
  if (heure && !s) return { jour: jourLocal(ref), heure, repete: null, duree: null, doute: SUPPOSE.relatif };
  const coche = /^(?:every|ev|each|daily|weekly|monthly|yearly|annually|quarterly) ?!/.test(s) || /^after /.test(s); s = s.replace(/^(\w+) ?!/, "$1").replace(/^after (?=\d)/, "every ").replace(/^(?:ev|each)\b/, "every");
  s = s.replace(/^(daily|weekly|monthly|yearly|annually|quarterly|biweekly)\b/, (x) => ({ daily: "every day", weekly: "every week", monthly: "every month", yearly: "every year", annually: "every year", quarterly: "every quarter", biweekly: "every 2 weeks" })[x]);
  if (!s.startsWith("every ")) { const q = dateEn(s.replace(/,/g, ""), ref); return q && { jour: q.jour, heure, duree: null, repete: null, doute: [q.doute, doute].filter(Boolean).join(" · ") || null }; }
  // Une répétition : son début et sa fin d'abord, puis son rythme.
  let debut = null, fin = null, faux = false; const le = (x) => { const q = dateEn(x.replace(/,/g, "").trim(), ref); if (!q) { faux = true; return null; } if (q.doute) doute = [doute, q.doute].filter(Boolean).join(" · "); return q.jour; };
  oter(new RegExp(`,? (?:for|lasting) ${N_EN} (day|week|month|year)s?$`), (x) => { const n = nbEn(x[1]), u = x[2][0]; fin = EN_JOURS[u] ? { pendant: n, jours: EN_JOURS[u] } : { pendant: 1, jours: ecart(jourLocal(t), (([a, mo, j]) => (u === "m" ? faire(...plusMois(a, mo, n), j) : faire(a + n, mo, j)))(jourLocal(t).split("-").map(Number))) }; });
  oter(/,? (?:until|till|ending|to) (.+?)(?=,? (?:starting|from|beginning) |$)/, (x) => { const jusqu = le(x[1].replace(/^on /, "")); if (jusqu) fin = { jusqu }; }); oter(/,? (?:starting|from|beginning) (.+)$/, (x) => { debut = le(x[1].replace(/^on /, "")); });
  if (faux) return null;
  const rendre = (r) => rythme({ n: 1, ...r }, { coche, debut, fin, heure, duree: null, doute, t }), n = (x) => (x === undefined ? 1 : x === "other" ? 2 : nbEn(x));
  s = s.slice(6).replace(/,? of (?:the|each|every) month$/, "").trim(); const PAS = `(?:(other|${N_EN.slice(1, -1)}) )?`, JL = `((?:${J_EN}(?:,? (?:and |& )?|,(?! )| ?\\/ ?|$))+)`, LESJOURS = (x) => liste(x).filter((y) => y !== "and").map(jourEn);
  const place = (rang, quoi) => { const rg = RANGS_EN[rang]; return /^(?:week|work|business) ?day/.test(quoi) ? { rg, jr: 0 } : /^day/.test(quoi) ? { jm: rg < 0 ? 31 : rg } : { rg, jr: jourEn(quoi) }; }, QUOI = `(days?|(?:week|work|business) ?days?|${J_EN.replace("(", "(?:")})`, Q = "(\\d{1,2})(?:st|nd|rd|th)?";
  if ((m = s.match(tout(`${PAS}(day|week|month|year|quarter)s?`)))) return rendre(m[2] === "quarter" ? { u: "m", n: 3 * n(m[1]) } : { u: UNITES_EN[m[2][0]], n: n(m[1]) });
  if (/^(?:week|work|working |business )days?$/.test(s)) return rendre({ u: "s", js: [1, 2, 3, 4, 5] }); if (/^weekends?$/.test(s)) return rendre({ u: "s", js: [6] });
  if ((m = s.match(tout(`${PAS}weeks? (?:on |, )?${JL}`)))) return rendre({ u: "s", n: n(m[1]), js: LESJOURS(m[2]) });
  if ((m = s.match(tout(`(other )?${JL}`)))) return rendre({ u: "s", n: m[1] ? 2 : 1, js: LESJOURS(m[2]) });
  if ((m = s.match(tout(`${R_EN} ${QUOI}`)))) return rendre({ u: "m", ...place(m[1], m[2]) });
  if ((m = s.match(tout(`${PAS}months? (?:on )?(?:the )?${R_EN} ${QUOI}`)))) return rendre({ u: "m", n: n(m[1]), ...place(m[2], m[3]) });
  if ((m = s.match(tout(`(?:the )?${R_EN} ${QUOI} (?:of|in) ${MOIS_EN}`)))) return rendre({ u: "a", mo: moisEn(m[3]), ...place(m[1], m[2]) });
  if ((m = s.match(tout(`(?:${PAS}months? (?:on )?)?(?:the )?((?:${Q}(?:,? (?:and |& )?|,(?! )|$))+)`)))) { const jl = liste(m[2]).filter((y) => y !== "and").map((y) => parseInt(y, 10)); return jl.every((x) => x >= 1 && x <= 31) ? rendre({ u: "m", n: n(m[1]), jl, num: true }) : null; }
  m = s.match(tout(`(?:year (?:on )?)?(?:the )?${Q} (?:of )?${MOIS_EN}`)); const u = m ? null : s.match(tout(`(?:year (?:on )?)?${MOIS_EN} ${Q}`)), mo = m ? moisEn(m[2]) : u ? moisEn(u[1]) : 0, j = Number(m ? m[1] : u?.[2]);
  return mo && j >= 1 && j <= finDuMois(2028, mo) ? rendre({ u: "a", mo, jm: j }) : null;
}
export function lireDate(brut, { langue = "", t = Date.now(), ref = t } = {}) {
  const s = String(brut ?? "").trim(); if (!s || s.length > 160) return null;   // plus long : ce n'est pas une date
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z)?)?$/);
  if (iso) { if (!jourValide(iso[1])) return null; const ms = iso[3] ? Date.parse(`${iso[1]}T${iso[2]}:00Z`) : 0; return { jour: ms ? jourLocal(ms) : iso[1], heure: ms ? heureLocale(ms) : iso[2] ?? null, duree: null, repete: null, doute: null }; }
  const lecteurs = /^en/i.test(langue) ? [anglais, francais] : [francais, anglais]; for (const f of lecteurs) { const l = f(s, { t, ref }); if (l) return l; }
  return null;
}

// --- Les numéros ---
// Le même fichier donne toujours les mêmes numéros : relancer l'import retrouve ce qui est déjà là au lieu de le doubler. Ils ne servent
// qu'à cela (pas de secret), d'où un simple mélange de quatre nombres, écrit comme les autres numéros de l'app.
export function numeroDe(cle) {
  const h = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x6a09e667];
  for (const c of new TextEncoder().encode(cle)) for (let k = 0; k < 4; k++) h[k] = Math.imul(h[k] ^ (c + k * 131), [0x01000193, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f][k]) ^ (h[(k + 1) & 3] >>> 13);
  const x = h.map((n, k) => { n ^= h[(k + 2) & 3] >>> 15; n = Math.imul(n ^ (n >>> 16), 0x85ebca6b); n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0).toString(16).padStart(8, "0"); }).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-${"89ab"[parseInt(x[16], 16) & 3]}${x.slice(17, 20)}-${x.slice(20, 32)}`;
}

// --- Un projet ---
const LIEN = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
// « Appeler [la mairie](https://…) **vite** @tel » : le titre en clair, l'adresse en note, les étiquettes à part.
function titreDe(contenu) {
  const adresses = [], etiquettes = []; let s = contenu.replace(LIEN, (x, mots, url) => { if (mots !== url) { adresses.push(url); return mots; } return url; }).replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2");
  s = s.replace(/(?<!\S)@(\S+)/gu, (x, mot) => { const e = etiquette(mot.replace(/[,;.!?)]+$/, "")); if (!e || etiquettes.length >= MAX_ETIQUETTES) return x; if (!etiquettes.includes(e)) etiquettes.push(e); return ""; });
  return { titre: s.replace(/^\s*\* /, "").replace(/\s+/g, " ").trim(), adresses, etiquettes };
}
// Un commentaire ; une pièce jointe y est écrite comme un objet, dont on garde le nom et l'adresse.
const commentaire = (s) => String(s).replace(/\[\[file (\{.*?\})\s*\]\]/gs, (x, j) => { try { const f = JSON.parse(j); return ["Pièce jointe :", f.file_name, f.file_url].filter(Boolean).join(" "); } catch { return x; } }).trim();
const PRIORITES = { 1: 1, 2: 2, 3: 3, 4: 4 };

// Un fichier CSV : { nom, boite, sections: [{ id, nom }], lignes, restes }. Une ligne : { id, parent, section, titre, note, jour, heure, duree,
// repete, priorite, etiquettes, doutes }. restes : les lignes du fichier que l'app ne sait pas ranger, en clair.
export function lireProjet(nom, texte, { t = Date.now(), ref = t, vus = new Map() } = {}) {
  const table = lireCsv(texte), tete = (table[0] || []).map((c) => c.trim().toUpperCase()), col = (c) => tete.indexOf(c), p = { nom, boite: BOITES.has(normaliser(nom)), sections: [], lignes: [], restes: [] };
  if (col("TYPE") < 0 || col("CONTENT") < 0) return null;
  const cle = p.boite ? "inbox" : normaliser(nom) || nom, unique = (x) => { const k = `todoist|${cle}|${x}`, n = (vus.get(k) || 0) + 1; vus.set(k, n); return numeroDe(`${k}|${n}`); };   // vus : commun à tous les fichiers lus ensemble, car deux projets peuvent porter le même nom
  let section = null, pere = null, derniere = null; const duProjet = [];
  for (const l of table.slice(1)) {
    const v = (c) => (col(c) < 0 ? "" : String(l[col(c)] ?? "").trim()), type = v("TYPE").toLowerCase(), contenu = v("CONTENT"); if (!l.some((x) => x.trim()) || /^(?:meta)?$/.test(type) && /^[a-z_]+=\S*$/i.test(l.find((x) => x.trim() && x.trim().toLowerCase() !== "meta") || "a=")) continue;   // « view_style=board » : l'affichage du projet, sans contenu
    if (type === "section" && contenu) { section = { id: unique(`section|${contenu}`), nom: contenu.replace(/\s+/g, " ").slice(0, 60) }; p.sections.push(section); pere = derniere = null; if (v("DESCRIPTION")) p.restes.push(`${contenu} : ${v("DESCRIPTION")}`); continue; }
    if (type === "note") { const c = commentaire(contenu); if (c) (derniere ? derniere.suite : duProjet).push(derniere ? `Commentaire : ${c}` : c); continue; }
    if (type !== "task" || !contenu) { p.restes.push(l.filter((x) => x.trim()).join(" · ")); continue; }
    const doutes = [], suite = [], niveau = Math.max(1, Number(v("INDENT")) || 1), lu = titreDe(contenu), sous = niveau > 1 && !!pere; let titre = lu.titre || contenu;
    if (v("DESCRIPTION")) suite.push(v("DESCRIPTION").replace(LIEN, (x, mots, url) => (mots === url ? url : `${mots} (${url})`))); if (titre.length > LIMITE_TITRE) { suite.unshift(titre); titre = titre.slice(0, LIMITE_TITRE - 1) + "…"; doutes.push("Titre coupé, entier dans la note"); } suite.push(...lu.adresses);
    if (niveau > 2 && sous) doutes.push("Était une sous-tâche de sous-tâche"); if (niveau > 1 && !pere) doutes.push("Sous-tâche sans sa tâche");
    const brut = v("DATE"), limite = v("DEADLINE"), q = { langue: v("DATE_LANG"), t, ref }; let d = lireDate(brut, q);
    if (brut && !d) { doutes.push("Date pas comprise"); suite.push(`Date dans Todoist : ${brut}`); } else if (d?.doute) { doutes.push(d.doute); suite.push(`Date dans Todoist : ${brut}`); }
    if (limite) { const x = brut ? null : lireDate(limite, { ...q, langue: v("DEADLINE_LANG") }); if (x && !x.repete) { d = x; doutes.push("Date limite prise comme date"); } suite.push(`Date limite : ${limite}`); }
    const fuseau = v("TIMEZONE"); if (d?.heure && fuseau && !memeHeure(fuseau, d.jour, t)) { doutes.push("Heure d’un autre fuseau"); suite.push(`Fuseau dans Todoist : ${fuseau}`); }
    const mn = Number(v("DURATION")) || 0, unite = v("DURATION_UNIT").toLowerCase(), duree = d?.heure ? dureeValide(d.duree) ?? (mn && !/^day/.test(unite) && unite !== "none" ? dureeValide(mn) : null) : null; if (mn && !duree && unite !== "none") suite.push(`Durée : ${mn} ${/^day/.test(unite) ? (mn > 1 ? "jours" : "jour") : "min"}`);
    if (v("RESPONSIBLE")) suite.push(`Responsable : ${v("RESPONSIBLE").replace(/ ?\(\d+\)$/, "")}`);
    const x = { id: unique(`${sous ? pere.cle : ""}>${contenu}`), cle: contenu, parent: sous ? pere.id : null, section: sous ? pere.section : section?.id ?? null, titre, note: "", jour: d?.jour ?? null, heure: d?.heure ?? null, duree, repete: d?.repete ?? null, priorite: PRIORITES[v("PRIORITY")] ?? 4, etiquettes: lu.etiquettes, doutes, suite };
    p.lignes.push(x); derniere = x; if (!sous) pere = x;
  }
  if (duProjet.length) p.lignes.push({ id: unique("note du projet"), cle: "", parent: null, section: null, titre: `Commentaires du projet ${p.boite ? "" : nom}`.trim(), jour: null, heure: null, duree: null, repete: null, priorite: 4, etiquettes: [], doutes: ["Commentaires du projet"], suite: duProjet });
  for (const { suite, cle: _, ...x } of p.lignes.splice(0)) {
    let note = suite.join("\n\n"); if (note.length > LIMITE_NOTE) { p.restes.push(`${x.titre} : ${note.slice(LIMITE_NOTE - 1)}`); note = note.slice(0, LIMITE_NOTE - 1) + "…"; x.doutes.push("Note trop longue, coupée"); }
    p.lignes.push({ ...x, note });
  }
  return p;
}
// À l'instant de cette tâche, l'heure est-elle la même dans ce fuseau et dans celui du compte ? (Bruxelles, Madrid et Berlin : oui.)
function memeHeure(fuseau, jour, t) { if (!fuseauValide(fuseau)) return false; const ms = jour ? instantLocal(jour, "12:00") : t; return decalage(ms) === decalage(ms, nomSur(fuseau)); }

// Les fichiers choisis, ZIP ou CSV, dans l'ordre : { projets, refuses: [{ nom, raison }] }.
// fichiers : [{ nom, octets, date }] ; date : celle du fichier, pour les dates sans année.
export async function lireFichiers(fichiers, { t = Date.now() } = {}) {
  const projets = [], refuses = [], csv = [], vus = new Map(), faits = new Set();
  for (const f of fichiers) {
    if (f.octets.length > TAILLE_MAX) { refuses.push({ nom: f.nom, raison: "fichier trop lourd" }); continue; }
    if (f.octets[0] !== 0x50 || f.octets[1] !== 0x4b) { csv.push(f); continue; }
    try { csv.push(...(await lireZip(f.octets))); } catch (e) { refuses.push({ nom: f.nom, raison: e.message === "taille" ? "fichier trop lourd" : "ce ZIP ne s’ouvre pas. Ouvre-le sur ton ordinateur et choisis les fichiers CSV" }); }
  }
  for (const f of csv.sort((a, b) => a.nom.localeCompare(b.nom, "fr"))) {
    const ref = f.date > Date.UTC(2010, 0) && f.date < t + 864e5 ? f.date : t, nom = nomDuProjet(f.nom) || "Todoist", texte = texteDe(f.octets), cle = `${normaliser(nom)}|${texte}`; if (faits.has(cle)) continue; faits.add(cle);   // le même fichier choisi deux fois
    const p = /\.csv$/i.test(f.nom) || fichiers.includes(f) ? lireProjet(nom, texte, { t, ref, vus }) : null; if (p) projets.push(p); else refuses.push({ nom: f.nom.split("/").pop(), raison: "ce n’est pas un export de Todoist" });
  }
  return { projets: projets.sort((a, b) => b.boite - a.boite), refuses };
}

// --- Ce que l'app a déjà ---
// Le projet de l'app où ira un projet lu (le même nom), ou null s'il est à créer. `etat` de chaque ligne : « neuve », « deja » (importée avant),
// « otee » (importée puis supprimée ici), « jumelle » (une tâche à faire du même nom, dans le même projet).
export const NOM_PROJET = 40;
export const projetPour = (p, projets) => (p.boite ? null : projets.find((x) => normaliser(x.nom) === normaliser(p.nom.slice(0, NOM_PROJET))) || null);
export function comparer(projetsLus, { taches, projets }) {
  const noms = new Map(); for (const x of taches.values()) if (x.etat === "active") noms.set(`${x.projet ?? ""}|${normaliser(x.titre) || x.titre}`, x);
  for (const p of projetsLus) {
    const la = projetPour(p, projets); p.vers = la?.id ?? null; p.neuf = !p.boite && !la;
    for (const l of p.lignes) { const x = taches.get(l.id); l.etat = x ? (x.etat === "supprimee" ? "otee" : "deja") : !p.neuf && noms.has(`${p.vers ?? ""}|${normaliser(l.titre) || l.titre}`) ? "jumelle" : "neuve"; }
    const par = new Map(p.lignes.map((l) => [l.id, l])); for (const l of p.lignes) { const m = par.get(l.parent); l.pris = l.etat === "neuve" && (!m || m.pris || m.etat === "deja"); }
  }
  return projetsLus;
}
// Les gestes qui ajoutent les lignes prises d'un projet, dans l'ordre du fichier. projet : son numéro dans l'app ; connue : l'étiquette
// telle que l'app l'écrit déjà.
export function gestes(p, { projet = null, sections = new Map(), taches = new Map(), t = Date.now(), connue = (e) => e } = {}) {
  const prises = p.lignes.filter((l) => l.pris && l.etat !== "deja"), l = [], lieux = new Map(), existantes = [...sections.values()].filter((s) => s.projet === projet);
  let rang = Math.max(0, ...existantes.map((s) => s.ordre)); rang = rang || t;
  for (const s of projet ? p.sections : []) {
    if (!prises.some((x) => x.section === s.id)) continue;
    const la = existantes.find((x) => x.id === s.id) || existantes.find((x) => normaliser(x.nom) === normaliser(s.nom)); lieux.set(s.id, la?.id ?? s.id);
    if (!la) l.push(["s.poser", s.id, { projet, nom: s.nom, ordre: (rang += 1000) }]);
  }
  const la = new Set([...taches.keys(), ...prises.map((x) => x.id)]);
  prises.forEach((x, k) => {
    if (x.etat === "otee") { l.push(["t.remettre", x.id, {}]); return; }
    l.push(["t.creer", x.id, { titre: x.titre, note: x.note, projet, parent: x.parent && la.has(x.parent) ? x.parent : null, section: lieux.get(x.section) ?? null, jour: x.jour, heure: x.heure, duree: x.duree, repete: x.repete, priorite: x.priorite, etiquettes: [...new Set(x.etiquettes.map(connue))], rappels: null, ordre: t + k }]);
  });
  return l;
}
