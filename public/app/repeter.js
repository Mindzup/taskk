// « Répéter » : une liste de propositions en un toucher, calculées sur la date de la tâche, puis « Personnaliser » pour tout le reste
// (tous les N, plusieurs jours, un numéro ou un rang dans le mois, une fin, compter depuis le jour où c'est fait). La phrase et les trois
// prochaines dates se lisent pendant qu'on choisit. Les règles sont dans repetitions.js, les mêmes que celles du serveur.
import { jourLocal } from "./regles.js";
import { accorder, ditDates, finDuMois, jourCourt, jourSemaine, libelleRepete, parties, propositionDe, propositions, regleValide, serrer } from "./repetitions.js";
import { $, $$, h, icone, montrer, ouvrirFeuille } from "./ui.js";
import { ENTETE_SEMAINE, casesDuMois, decaler, nomMois } from "./planifier.js";

// --- La liste ---
let regle = null, jour = null, suite = null;   // la règle en cours, la date de la tâche (ou null), et à qui rendre le choix
const auj = () => jourLocal(), base = () => jour || auj();
export function ouvrirRepete(r, date, f) { regle = regleValide(r); jour = date; suite = f; majListe(); ouvrirFeuille($("#repete")); }
function majListe() {
  const actuelle = propositionDe(regle, base()), libre = !!regle && !actuelle;
  const ligne = (cle, nom, dit, choisi, l2 = "") => `<li><button type="button" class="ligne${choisi ? " choisi" : ""}" data-choix="${cle}"${choisi ? ' aria-current="true"' : ""}><span class="l1">${nom}</span><span class="valeur">${h(dit)}</span>${choisi ? icone("coche", "trait fin") : ""}${l2 ? `<span class="l2 entier">${h(serrer(l2))}</span>` : ""}</button></li>`;
  $("#repete-choix").innerHTML = propositions(base()).map((p) => ligne(p.cle, p.nom, p.dit || (p.cle === "jour" ? "" : jourCourt(accorder(p.regle, jour, auj()))), p.cle === actuelle)).join("")
    + ligne("perso", "Personnaliser…", "", libre, libre ? libelleRepete(regle) : "") + (regle ? ligne("effacer", "Ne plus répéter", "", false) : "");
}
function rendre(r) { const f = suite; suite = null; $("#repete").close(); f?.(r); }

// --- Personnaliser ---
// Tout ce qui se choisit est gardé à part (`p`) : passer de Mois à Semaine puis revenir ne perd pas le jour choisi.
let p = null, touche = false, moisFin = "";
const UNITES = { j: ["Jour", "Jours"], s: ["Semaine", "Semaines"], m: ["Mois", "Mois"], a: ["Année", "Ans"] };
function ouvrirPerso() {
  const r = regle, d = base(), [, m, j] = parties(d), nu = r?.jm === 1 || (r?.jm === 31 && !r.num);   // « premier jour » et « dernier jour » sont des rangs, « le 15 » un numéro
  p = {
    u: r?.u || "s", n: r?.n || 1, js: r?.js ? [...r.js] : [jourSemaine(d)], rang: !!(r?.u === "m" && (r.rg || nu)), jl: r?.u === "m" ? r.jl || (r.jm && !nu ? [r.jm] : [j]) : [j],
    rg: r?.rg || (r?.jm === 31 ? -1 : 1), quoi: r?.rg ? r.jr : "j", an: r?.u === "a" && r.mo ? { mo: r.mo, ...(r.rg ? { rg: r.rg, jr: r.jr } : { jm: r.jm || 1 }) } : { mo: m, jm: j }, coche: !!r?.coche,
    fin: r?.jusqu ? "date" : r?.reste ? "fois" : "", jusqu: r?.jusqu || null, dite: !!r?.jusqu, reste: r?.reste || 5,   // dite : une date de fin choisie, à ne plus proposer
  };
  touche = false; majPerso(); ouvrirFeuille($("#perso"));
}
function reglePerso() {
  const r = { u: p.u, n: p.n, ...(p.coche ? { coche: true } : p.u === "s" ? { js: p.js } : p.u === "a" ? p.an : p.u !== "m" ? {} : !p.rang ? { jl: p.jl, num: true } : p.quoi === "j" ? { jm: p.rg < 0 ? 31 : p.rg } : { rg: p.rg, jr: p.quoi }) };
  const debut = accorder(r, jour, auj()); if (p.fin === "date") { const d = p.dite ? p.jusqu : finParDefaut(debut); if (d !== p.jusqu) { p.jusqu = d; moisFin = ""; } if (p.jusqu < debut) p.jusqu = debut; r.jusqu = p.jusqu; } if (p.fin === "fois") r.reste = p.reste;
  return { r: regleValide(r), debut };
}
const finParDefaut = (d) => { const [a, m] = parties(decaler(d.slice(0, 7), Math.max(3, p.u === "a" ? 36 * p.n : p.u === "m" ? 3 * p.n : p.u === "s" ? p.n : 0)) + "-01"); return `${a}-${String(m).padStart(2, "0")}-${finDuMois(a, m)}`; };   // la fin d'un mois, trois mois ou trois fois plus tard : assez loin pour voir la suite
function majPerso() {
  const { r, debut } = reglePerso(), presse = (s, f) => { for (const b of $$(s + " button")) b.setAttribute("aria-pressed", String(f(b))); };
  $("#perso-phrase").textContent = serrer(libelleRepete(r)); $("#perso-dates").textContent = serrer(ditDates(r, debut));
  $("#perso-tous").textContent = p.n === 1 ? "Chaque" : p.u === "s" ? "Toutes les" : "Tous les"; for (const b of $$("#perso-unite button")) b.textContent = UNITES[b.dataset.u][p.n === 1 ? 0 : 1]; $("#perso-n").textContent = p.n; $("#perso-moins").disabled = p.n <= 1; $("#perso-plus").disabled = p.n >= 99; $("#perso-n").setAttribute("aria-label", `${p.n} ${UNITES[p.u][p.n === 1 ? 0 : 1].toLowerCase()}`);
  presse("#perso-unite", (b) => b.dataset.u === p.u);
  $("#perso-jours").hidden = p.coche || p.u !== "s"; presse("#perso-jours", (b) => p.js.includes(Number(b.dataset.j)));
  $("#perso-mois").hidden = p.coche || p.u !== "m"; presse("#perso-place", (b) => (b.dataset.place === "rang") === p.rang);
  $("#perso-numeros").hidden = p.rang; presse("#perso-numeros", (b) => p.jl.includes(Number(b.dataset.q)));
  $("#perso-rang").hidden = !p.rang; $("#perso-ouvre").hidden = p.quoi !== 0; presse("#perso-rg", (b) => Number(b.dataset.rg) === p.rg); presse("#perso-quoi", (b) => b.dataset.quoi === String(p.quoi)); presse("#perso-quel", (b) => b.dataset.quoi === String(p.quoi));
  presse("#perso-depuis", (b) => (b.dataset.depuis === "fait") === p.coche);
  presse("#perso-fin", (b) => b.dataset.fin === p.fin); $("#perso-fois").hidden = p.fin !== "fois"; $("#perso-reste").textContent = `${p.reste} fois`; $("#perso-reste-moins").disabled = p.reste <= 1; $("#perso-reste-plus").disabled = p.reste >= 99;
  $("#perso-date").hidden = p.fin !== "date"; if (p.fin !== "date") return;
  if (!moisFin || moisFin < debut.slice(0, 7)) moisFin = p.jusqu.slice(0, 7);
  $("#perso-mois-nom").textContent = nomMois(moisFin); $("#perso-avant").disabled = moisFin <= debut.slice(0, 7); $("#perso-cases").innerHTML = ENTETE_SEMAINE + casesDuMois(moisFin, { choisi: p.jusqu, debut, points: new Map() });
}
export function brancherRepeter() {
  $("#repete-choix").addEventListener("click", (e) => {
    const c = e.target.closest("[data-choix]")?.dataset.choix; if (!c) return; if (c === "perso") return ouvrirPerso();
    rendre(c === "effacer" ? null : propositions(base()).find((x) => x.cle === c).regle);
  });
  $("#repete-ok").addEventListener("click", () => $("#repete").close()); $("#repete").addEventListener("close", () => { suite = null; });
  $("#perso-numeros").innerHTML = Array.from({ length: 31 }, (_, k) => `<button type="button" data-q="${k + 1}" aria-label="Le ${k ? k + 1 : "1er"}"><b>${k + 1}</b></button>`).join("");
  const sur = (s, f) => $(s).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled || !p) return; f(b); touche = true; majPerso(); });
  const bascule = (l, x) => (l.includes(x) ? (l.length > 1 ? l.filter((y) => y !== x) : l) : [...l, x].sort((a, b) => a - b));   // il en reste toujours un
  sur("#perso-unite", (b) => { p.u = b.dataset.u; }); sur("#perso-moins", () => { p.n--; }); sur("#perso-plus", () => { p.n++; });
  sur("#perso-jours", (b) => { p.js = bascule(p.js, Number(b.dataset.j)); }); sur("#perso-numeros", (b) => { p.jl = bascule(p.jl, Number(b.dataset.q)); });
  sur("#perso-place", (b) => { p.rang = b.dataset.place === "rang"; }); sur("#perso-rg", (b) => { p.rg = Number(b.dataset.rg); });
  for (const s of ["#perso-quoi", "#perso-quel"]) sur(s, (b) => { p.quoi = b.dataset.quoi === "j" ? "j" : Number(b.dataset.quoi); });
  sur("#perso-depuis", (b) => { p.coche = b.dataset.depuis === "fait"; });
  sur("#perso-fin", (b) => { p.fin = b.dataset.fin; moisFin = ""; if (p.fin) requestAnimationFrame(() => montrer($(p.fin === "date" ? "#perso-date" : "#perso-fois"))); });
  sur("#perso-reste-moins", () => { p.reste--; }); sur("#perso-reste-plus", () => { p.reste++; });
  $("#perso-avant").addEventListener("click", () => { moisFin = decaler(moisFin, -1); majPerso(); }); $("#perso-apres").addEventListener("click", () => { moisFin = decaler(moisFin, 1); majPerso(); });
  sur("#perso-cases", (b) => { p.jusqu = b.dataset.jour; p.dite = true; });
  $("#perso-ok").addEventListener("click", () => { if (!regle) touche = true; $("#perso").close(); });   // OK sur une tâche sans répétition : la phrase affichée est choisie
  // Baissée, elle rend ce qui a été touché, comme la feuille des dates. Ouverte pour voir, sans rien toucher, elle ne change rien.
  $("#perso").addEventListener("close", () => { if (!p) return; const { r } = reglePerso(); p = null; moisFin = ""; if (touche) rendre(r); });
}
