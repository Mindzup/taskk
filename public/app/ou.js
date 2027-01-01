// Où l'on est : la ligne « Fuseau » des Réglages et sa feuille (chercher une ville ou un pays), et la question posée une fois quand cet
// appareil n'est pas à l'heure du compte (« Tu es à l'heure de Dubaï. »). Rien ne change sans un toucher. Les règles : fuseau.js.
import { fuseau, fuseauAppareil, fuseauValide, heureLocale, memeHeure } from "./fuseau.js";
import { VILLES, chercherVille, deVille, nomFuseau, villesRangees } from "./villes.js";
import { libelleHeure } from "./taches.js";
import { ID_REGLAGES } from "./couleur.js";
import { agir, monde } from "./base.js";
import { $, dire, h, icone, ordi, ouvrirFeuille } from "./ui.js";

const refuse = (v) => { try { if (v === undefined) return localStorage.getItem("fuseau-non"); if (v) localStorage.setItem("fuseau-non", v); else localStorage.removeItem("fuseau-non"); } catch {} return null; };
const poser = (z) => { if (z !== fuseau()) agir("r.poser", ID_REGLAGES, { fuseau: z }); };
// Le fuseau de cet appareil, s'il donne une autre heure que celle du compte. (« UTC » : un navigateur qui cache où il est.)
const ailleurs = (compte = fuseau()) => { const z = fuseauAppareil(); return z && !/^(?:Etc\/|UTC|GMT)/.test(z) && fuseauValide(z) && !memeHeure(z, compte) ? z : null; };

// --- La question, en haut de l'app : une fois par voyage. De retour à l'heure du compte, le refus est oublié. ---
export function alerteFuseau() {
  const b = $("#alerte-fuseau"); if (!monde.lu) { b.hidden = true; return; }   // le fuseau du compte d'abord, lu au serveur : il a pu changer sur un autre appareil
  const z = ailleurs(); if (!z && refuse()) refuse("");
  b.hidden = !z || refuse() === z || !$("#alerte").hidden; if (!b.hidden) $("span", b).textContent = `Tu es à l’heure ${deVille(nomFuseau(z))}`;
}
function accepter() {
  const z = ailleurs(), avant = fuseau(); if (!z) return alerteFuseau();
  poser(z); dire(`Tout est à l’heure ${deVille(nomFuseau(z))}.`, { temps: 6000, actions: [{ nom: "Annuler", faire: () => { refuse(z); poser(avant); } }] });
}

// --- Réglages : la ligne, et la feuille pour choisir ---
export const majFuseau = () => { $("#fuseau-v").textContent = nomFuseau(fuseau()); };
const ligne = ({ ville, pays, fuseau: z }, choisie, note = pays) => `<li><button type="button" class="ligne${choisie ? " choisi" : ""}" data-fuseau="${h(z)}"${choisie ? ' aria-current="true"' : ""}><span class="l1">${h(ville)}</span><span class="valeur">${choisie ? icone("coche", "trait fin") : ""}${libelleHeure(heureLocale(Date.now(), z))}</span><span class="l2">${h(note)}</span></button></li>`;
const tete = (z) => VILLES.find((v) => v.fuseau === z && v.tete) || { ville: nomFuseau(z), pays: "", fuseau: z };
function dessinerVilles() {
  const q = $("#fuseau-ville").value.trim(), z = fuseau(), la = ailleurs(), trouvees = q ? chercherVille(q) : [];
  $("#fuseau-liste").innerHTML = q ? trouvees.map((v) => ligne(v, v.fuseau === z)).join("") : [ligne(tete(z), true), la ? ligne(tete(la), false, "Cet appareil") : "", ...villesRangees().filter((v) => !v.tete || (v.fuseau !== z && v.fuseau !== la)).map((v) => ligne(v, false))].join("");
  $("#fuseau-rien").hidden = !q || trouvees.length > 0;
}
function ouvrirFuseau() { const d = $("#fuseau"), z = $("#fuseau-ville"); z.value = ""; dessinerVilles(); ouvrirFeuille(d); d.scrollTop = 0; if (ordi()) z.focus(); }
function choisir(z) { const la = ailleurs(z); if (la) refuse(la); poser(z); $("#fuseau").close(); }   // choisi à la main, même loin d'ici : l'app ne redemande pas
export function brancherFuseau() {
  $("#fuseau-ligne").addEventListener("click", ouvrirFuseau); const champ = $("#fuseau-ville");
  champ.addEventListener("input", dessinerVilles);
  champ.addEventListener("keydown", (e) => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); const b = champ.value.trim() && $("#fuseau-liste button"); if (b) choisir(b.dataset.fuseau); });
  $("#fuseau-liste").addEventListener("click", (e) => { const b = e.target.closest("[data-fuseau]"); if (b) choisir(b.dataset.fuseau); });
  $("#alerte-fuseau").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.fait === "changer") return accepter(); refuse(ailleurs() || ""); alerteFuseau(); });
}
