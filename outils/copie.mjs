// La copie de la base que l'on garde dans sauvegardes/ : tout, sauf les agendas Google. L'adresse secrète d'un agenda ouvre tout l'agenda ;
// elle n'a rien à faire dans un fichier. Octet par octet, morceau par morceau : une base pleine d'images pèse des centaines de Mo.
import { closeSync, openSync, readSync, writeSync } from "node:fs";
const AGENDAS = /^INSERT INTO ["'`[]?agendas["'`\]]?[\s(]/i, SECRET = /\/calendar\/ical\/[^\s/]+\/private-/;
// Écrit dans `vers` ce que contient `de`, moins les lignes de la table agendas. Rend `otes`, combien ont été enlevées, et `secret` : une
// adresse secrète y est-elle encore ?
export function sansAgendas(de, vers, taille = 4e6) {
  const a = openSync(de, "r"), b = openSync(vers, "w", 0o600), m = Buffer.alloc(taille); let reste = Buffer.alloc(0), otes = 0, secret = false;
  const ecrire = (x) => { secret ||= SECRET.test(x.includes("/calendar/ical/") ? x.toString("latin1") : ""); for (let k = 0; k < x.length; ) k += writeSync(b, x, k); };
  const agenda = (x) => x[0] === 73 && AGENDAS.test(x.subarray(0, 40).toString("latin1"));   // 73 : « I »
  try {
    for (let n; (n = readSync(a, m, 0, taille, null)) > 0; ) {
      const x = Buffer.concat([reste, m.subarray(0, n)]); let d = 0, garde = 0;   // ce qui se garde part d'un bloc ; seule une ligne à enlever le coupe
      for (let f; (f = x.indexOf(10, d)) >= 0; d = f + 1) if (agenda(x.subarray(d, f + 1))) { ecrire(x.subarray(garde, d)); garde = f + 1; otes++; }
      ecrire(x.subarray(garde, d)); reste = Buffer.from(x.subarray(d));
    }
    if (agenda(reste)) otes++; else ecrire(reste);
  } finally { closeSync(a); closeSync(b); }
  return { otes, secret };
}
