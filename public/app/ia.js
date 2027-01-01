// Connecter une IA (Claude Code, Codex, Cursor…) : créer un accès, montrer une seule fois ce qu'il faut coller, couper, et voir ou annuler ce
// qu'une IA a changé. La clé ne reste nulle part sur l'appareil : elle quitte la page avec sa feuille. Le serveur : src/ia.js, src/mcp.js.
import { sorte } from "./regles.js";
import { raconter } from "./changements.js";
import { pourCetOrdinateur } from "./ia-windows.js";
import { ilYA } from "./agendas.js";
import { monde, poserIa, ranger, surChangement, surOubli } from "./base.js";
import { $, $$, fermerFeuille, h, liens, montrer, ordi, ouvrirFeuille, ouvrirMenu, tenir } from "./ui.js";

const DROITS = { modifier: "Lecture et modification", lire: "Lecture seule" };
const PEUT = { modifier: "Elle peut voir, ajouter, modifier et supprimer tes tâches et tes idées. Tout se voit et s’annule dans Taskk.", lire: "Elle peut voir tes tâches et tes idées, sans rien changer." };
const ESSAI = "« Qu’ai-je à faire aujourd’hui dans Taskk ? »", TERMINAL = "Ouvre l’app Terminal, colle, puis appuie sur Entrée.";
const IAS = {
  claude: { nom: "Claude Code", blocs: (u, c) => [["Commande", `claude mcp remove taskk --scope user 2>/dev/null; claude mcp add --transport http --scope user taskk ${u} --header "Authorization: Bearer ${c}"`]], etapes: ["Copie la commande.", TERMINAL, `Ouvre Claude Code et demande : ${ESSAI}`] },
  codex: { nom: "Codex", blocs: (u, c) => [["Commande", `(umask 077; f=~/.codex/config.toml; mkdir -p ~/.codex; codex mcp remove taskk >/dev/null 2>&1; if grep -qs '^ *\\[mcp_servers\\.taskk' "$f"; then echo "Taskk est déjà dans $f : enlève ce bloc, puis recommence."; else printf '\\n[mcp_servers.taskk]\\nurl = "${u}"\\nhttp_headers = { "Authorization" = "Bearer ${c}" }\\n' >> "$f" && chmod 600 "$f" && echo "C’est fait."; fi)`]], etapes: ["Copie la commande.", TERMINAL, `Ouvre Codex et demande : ${ESSAI}`] },
  cursor: { nom: "Cursor", blocs: (u, c) => [["Commande", `osascript -l JavaScript -e 'const a=Application.currentApplication();a.includeStandardAdditions=true;const t=a.doShellScript("mkdir -p ~/.cursor; cat ~/.cursor/mcp.json 2>/dev/null || true"),d=t.trim()?JSON.parse(t):{};d.mcpServers=d.mcpServers||{};d.mcpServers.taskk={url:"${u}",headers:{Authorization:"Bearer ${c}"}};const q=String.fromCharCode(39);a.doShellScript("umask 077; printf %s "+q+JSON.stringify(d,null,2).split(q).join(q+"\\\\"+q+q)+q+" > ~/.cursor/mcp.json && chmod 600 ~/.cursor/mcp.json");"C’est fait."'`]], etapes: ["Copie la commande.", TERMINAL, `Relance Cursor et demande : ${ESSAI}`] },   // ajoute Taskk à sa configuration sans toucher au reste ; un fichier illisible n'est pas écrasé
  autre: { nom: "", blocs: (u, c) => [["Adresse", u], ["Clé", c]], etapes: ["Dans ton IA, ajoute un serveur MCP à distance avec cette adresse.", "Colle la clé là où elle demande une « clé d’API » ou un « jeton Bearer »."] },
};
let acces = null, choix = "claude", droit = "modifier", cree = false, neuf = null, copie = false, deplie = false;   // neuf : { nom, blocs, cle }, le temps de sa feuille

async function demander(chemin, corps) {
  const r = await fetch(chemin, corps ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : {}).catch(() => null), d = await r?.json().catch(() => null);
  if (!r?.ok || !d) throw new Error(!r ? "Pas de réseau." : r.status === 401 ? "Connexion expirée : ferme l’app et rouvre-la." : d?.erreur || "Réessaie dans un moment."); return d;
}
const mot = (ou, texte, mal = true) => { const p = $(ou); p.textContent = texte; p.hidden = !texte; p.classList.toggle("echec", mal); tenir(p.closest("dialog")); };
const suivre = (d) => { if (d.acces) acces = d.acces; if (d.ia) poserIa(d.ia); maj(); };
const regler = (corps) => demander("/api/ia", corps).then((d) => { mot("#ia-mot", ""); suivre(d); tenir($("#ia")); }, (e) => mot("#ia-mot", e.message));

// --- Réglages, et la feuille « Connecter une IA » ---
let pose = "", propose = "";   // propose : le nom écrit d'office
export function maj() {
  const n = monde.ia?.n || 0; $("#ia-v").textContent = n ? (monde.ia.code ? "À vérifier" : `${n} accès`) : "Ajouter"; $("#ia-changes-ligne").hidden = !monde.ia?.fait; if (!$("#ia").open) return;
  const l = acces || [], html = l.map((a) => `<li class="ligne"><span class="l1">${h(a.nom)}</span><span class="l2 coupe">${DROITS[a.droit]} · ${a.vu ? "utilisée " + ilYA(a.vu) : "jamais utilisée"}</span><button type="button" class="lien" data-couper="${h(a.id)}" aria-label="Couper ${h(a.nom)}">Couper</button></li>`).join(""); if (html !== pose) $("#ia-liste").innerHTML = pose = html;
  $("#ia-liste").hidden = !l.length; $("#ia-code").hidden = !(monde.ia?.code && l.length); $("#ia-tout").hidden = l.length < 2 || !$("#ia-code").hidden; $("#ia-neuf").hidden = !l.length; const ouvert = !l.length || deplie; $("#ia-form").hidden = !acces || !ouvert || l.length >= 10; $("#ia-autre").hidden = !l.length || deplie || l.length >= 10;
  for (const b of $$("#ia-choix button")) b.setAttribute("aria-pressed", String(b.dataset.ia === choix)); for (const b of $$("#ia-droit button")) b.setAttribute("aria-pressed", String(b.dataset.droit === droit));
  $("#ia-peut").textContent = PEUT[droit]; $("#ia-ou").hidden = ordi(); const b = $("#ia-creer"); b.disabled = cree; b.textContent = cree ? "Un instant…" : "Créer l’accès";
}
const lire = () => demander("/api/ia").then((d) => { suivre(d); tenir($("#ia")); }, (e) => mot("#ia-mot", e.message));
function ouvrir() { deplie = false; pose = ""; mot("#ia-mot", ""); nommer("claude"); ouvrirFeuille($("#ia")); maj(); tenir($("#ia")); lire(); }
function nommer(ia) { const z = $("#ia-nom"), d = Object.values(IAS).some((x) => x.nom === z.value.trim()); choix = ia; if (d || propose === z.value || !z.value.trim()) { const pris = (acces || []).map((a) => a.nom); let n = IAS[ia].nom; for (let k = 2; n && pris.includes(n); k++) n = `${IAS[ia].nom} ${k}`; z.value = propose = n; } maj(); }
async function creer() {
  const z = $("#ia-nom"), nom = z.value.trim(); if (cree) return; if (!nom) { mot("#ia-mot", "Donne un nom à cet accès."); return z.focus(); }
  cree = true; mot("#ia-mot", ""); maj();
  try { const d = await demander("/api/ia", { nom, droit }); deplie = false; z.value = ""; suivre(d); z.blur(); montrerCle(nom, d.cle); } catch (e) { mot("#ia-mot", e.message); } finally { cree = false; maj(); tenir($("#ia")); }
}
function couper(id) {
  const a = acces?.find((x) => x.id === id); if (!a) return;
  ouvrirMenu(a.nom, [{ nom: "Couper maintenant", icone: "fermer", faire: () => regler({ couper: id }) }], "Cette IA ne pourra plus rien voir ni changer. Ce qu’elle a fait reste.");
}
const toutCouper = () => ouvrirMenu("Tous les accès", [{ nom: "Tout couper maintenant", icone: "fermer", faire: () => regler({ couper: "tout" }) }], "Plus aucune IA ne pourra voir ni changer tes tâches et tes idées.");

// --- La clé, une seule fois. Elle est cachée à l'écran, et entière dans ce qu'on copie. ---
const cachee = (s) => s.replaceAll(neuf.cle, "taskk_••••••••");
function montrerCle(nom, cle) {
  const ia = pourCetOrdinateur(IAS[choix], choix); neuf = { nom, cle, blocs: ia.blocs(location.origin + "/mcp", cle) }; copie = false; $("#ia-cle-titre").textContent = nom;
  $("#ia-garde").textContent = `${choix === "autre" ? "La clé" : "Cette commande contient ta clé. Elle"} ne s’affichera plus : copie-la maintenant, ne la donne à personne.`; $("#ia-etapes").innerHTML = ia.etapes.map((e) => `<li>${h(e)}</li>`).join(""); mot("#ia-cle-mot", "");
  $("#ia-blocs").innerHTML = neuf.blocs.map(([quoi, texte], k) => `<div class="ia-bloc"><pre tabindex="0" aria-label="${quoi}">${h(cachee(texte))}</pre><button type="button" class="bouton fort" data-copier="${k}">Copier ${{ Commande: "la commande", Adresse: "l’adresse", "Clé": "la clé" }[quoi]}</button></div>`).join("");
  ouvrirFeuille($("#ia-cle")); tenir($("#ia-cle"));
}
async function copier(b) {
  const k = Number(b.dataset.copier), texte = neuf?.blocs[k]?.[1]; if (!texte) return; const dit = b.textContent;
  try { await navigator.clipboard.writeText(texte); copie ||= texte.includes(neuf.cle); b.textContent = "Copié"; setTimeout(() => { if (b.textContent === "Copié") b.textContent = dit; }, 2500); }
  catch { const z = b.parentElement.querySelector("pre"); z.textContent = texte; getSelection().selectAllChildren(z); copie = true; mot("#ia-cle-mot", "Copie refusée par le navigateur : copie le texte sélectionné toi-même."); }
}
function cleFermee() { const perdue = neuf && !copie && neuf.nom; neuf = null; $("#ia-blocs").textContent = ""; if (perdue && $("#ia").open) mot("#ia-mot", `Clé de « ${perdue} » pas copiée : coupe cet accès, puis crées-en un autre.`); }

// --- Ce que l'IA a changé ---
let faits = [], poses = "", suite = 0, repere = null, enCours = new Set(); const mots = new Map();   // mots : ce que l'app répond, sur la ligne annulée
function dessinerFaits() {
  const d = { projets: monde.projets, sections: monde.sections };
  const html = faits.map((f) => {
    const dits = f.gestes.map((g) => { const s = sorte(g); return raconter(g, s, (s === "idee" ? monde.idees : monde.taches).get(g.id), d); }), un = dits[0], plus = dits.length - 1;
    const sous = f.gestes.slice(1).every((g) => g.type === "t.creer") && f.gestes[0].type === "t.creer", autres = !plus ? "" : sous ? `, avec ${plus} sous-tâche${plus > 1 ? "s" : ""}` : `, et ${plus} autre${plus > 1 ? "s changements" : " changement"}`;
    return `<li class="ligne"><div><span class="l1">${h(un.nom)}</span>${un.lignes.map((x, k) => `<span class="l2">${h(x)}${k ? "" : autres}</span>`).join("")}<span class="l2">${h(f.nom)} · ${ilYA(f.t)}</span>${f.mot ? `<span class="l2 dit" role="status">${h(f.mot)}</span>` : ""}</div>${f.annule ? '<span class="valeur">Annulé</span>' : `<button type="button" class="lien" data-annuler="${h(f.lot)}" aria-label="Annuler : ${h(un.nom)}"${enCours.has(f.lot) ? " disabled" : ""}>Annuler</button>`}</li>`;
  }).join(""); if (html !== poses) $("#ia-faits").innerHTML = poses = html;   // pareil : rien ne bouge sous le doigt
  $("#ia-faits-rien").hidden = !!faits.length || repere === null; $("#ia-faits-suite").hidden = !suite;
}
async function lireFaits(plus = false) {
  try { const r = monde.repere, d = await demander("/api/ia/changements" + (plus ? "?avant=" + suite : "")); for (const f of d.liste) f.mot = mots.get(f.lot); faits = plus ? [...faits, ...d.liste] : d.liste; suite = d.suite; repere = r || ""; dessinerFaits(); } catch (e) { mot("#ia-faits-mot", e.message); } tenir($("#ia-changes"));
}
function ouvrirFaits() { mots.clear(); faits = []; suite = 0; repere = null; $("#ia-faits").textContent = poses = ""; $("#ia-faits-rien").hidden = $("#ia-faits-suite").hidden = true; mot("#ia-faits-mot", ""); ouvrirFeuille($("#ia-changes")); lireFaits(); }
async function annuler(lot) {
  if (enCours.has(lot)) return; enCours.add(lot); mot("#ia-faits-mot", ""); dessinerFaits();
  try { const d = await demander("/api/ia", { annuler: lot }); if (d.fait) await ranger(d); const f = faits.find((x) => x.lot === lot); mots.set(lot, d.rien ? "Rien à annuler : tu y as déjà touché depuis." : d.reste ? "Annulé, sauf ce que tu as changé depuis." : ""); if (f) f.mot = mots.get(lot); enCours.delete(lot); if (!d.rien) { if (f) f.annule = true; if (faits.length <= 200) lireFaits(); } }
  catch (e) { mot("#ia-faits-mot", e.message); } finally { enCours.delete(lot); dessinerFaits(); }
}

export function brancherIa() {
  $("#ia-ligne").addEventListener("click", ouvrir); $("#ia-changes-ligne").addEventListener("click", ouvrirFaits); $("#ia-form").addEventListener("submit", (e) => { e.preventDefault(); creer(); });
  $("#ia-choix").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) nommer(b.dataset.ia); }); $("#ia-droit").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { droit = b.dataset.droit; maj(); } });
  $("#ia-autre").addEventListener("click", () => { deplie = true; mot("#ia-mot", ""); nommer("claude"); tenir($("#ia")); montrer($("#ia-creer")); });
  $("#ia-liste").addEventListener("click", (e) => { const b = e.target.closest("[data-couper]"); if (b) couper(b.dataset.couper); }); $("#ia-tout").addEventListener("click", toutCouper);
  $("#ia-code-couper").addEventListener("click", toutCouper); $("#ia-code-garder").addEventListener("click", () => regler({ garder: true }));
  $("#ia-blocs").addEventListener("click", (e) => { const b = e.target.closest("[data-copier]"); if (b) copier(b); }); $("#ia-cle-fini").addEventListener("click", () => fermerFeuille($("#ia-cle"))); $("#ia-cle").addEventListener("close", cleFermee);
  $("#ia-faits").addEventListener("click", (e) => { const b = e.target.closest("[data-annuler]"); if (b) annuler(b.dataset.annuler); }); $("#ia-faits-suite").addEventListener("click", () => lireFaits(true));
  surChangement(() => { maj(); if ($("#ia-changes").open && repere !== null && monde.repere && monde.repere !== repere && !enCours.size) { repere = monde.repere; if (faits.length <= 200) lireFaits(); } });
  surOubli(async () => { acces = neuf = null; faits = []; });
}
