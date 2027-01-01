// Des projets inventés pour les essais : des noms avec accent, apostrophe, trait d'union, et quelques-uns en sommeil. L'app, elle, démarre
// sans aucun projet.
const P = [["la-fougere", "La Fougère", ["fougère", "pivoine", "bouquet", "pot d'argile"]], ["beau-jardin", "Beau Jardin", ["beau jardin", "beaujardin", "taille de haie", "arrosoir", "brouette"]],
  ["le-randonneur", "Le Randonneur", ["randonneur", "sentier"]], ["lampes-du-soir", "Lampes du Soir", ["lampadaire", "abat-jour"]], ["papioca", "Papioca", ["papioca", "affiche"]],
  ["photo-nomade", "Photo Nomade", ["photo nomade", "malle voyageur", "tirage"]], ["maison-tilleul", "Maison Tilleul", ["tilleul", "tabouret"]], ["domino-club", "Domino Club", ["domino"]],
  ["gravure-minute", "Gravure Minute", ["gravure", "cadres gravés", "porte-clés"]], ["jazzduo", "JazzDuo", ["jazzduo", "tournage"]], ["ateliers", "Ateliers", ["atelier", "stage"]],
  ["minuteur-bleu", "Minuteur Bleu", ["minuteurbleu", "vieux minuteur", "chrono"]], ["le-phare", "Le Phare", ["le phare", "boussole"]], ["coin-lecture", "Coin Lecture Sous-Pente", ["sous-pente", "étagère"]],
  ["tentes", "Tentes de Camp", ["tente"]], ["carnet-de-bord", "Carnet de bord", ["logbook", "carnet de bord"]], ["perso", "Perso", []], ["nouveau-projet", "Nouveau projet", []],
  ["vide-grenier", "Vide Grenier", ["brocante", "vide grenier"], 0], ["parasol", "Parasol Rouge", ["parasol"], 0], ["camille", "Camille", ["camille"], 0], ["chaine-de-recettes", "Chaîne De Recettes", ["recette du jour"], 0],
  ["potager-partage", "Potager Partagé", ["potager"], 0], ["chorale-du-jeudi", "Chorale Du Jeudi", ["chorale", "partition"], 0], ["archives", "Archives", [], 0]];
const q = (s) => "'" + s.replace(/'/g, "''") + "'";
export const PROJETS_ESSAI = "INSERT INTO projets (id, nom, mots, ordre, actif) VALUES\n" + P.map(([id, nom, mots, actif = 1], k) => `  (${q(id)}, ${q(nom)}, ${q(JSON.stringify(mots))}, ${k + 1}, ${actif})`).join(",\n") + ";\n";
