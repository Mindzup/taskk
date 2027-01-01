// La sauvegarde sur l'ordinateur : tout y est, sauf l'adresse secrète des agendas Google.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sansAgendas } from "../outils/copie.mjs";
test("les agendas sont enlevés, le reste est au caractère près, quelle que soit la coupe des morceaux", () => {
  const d = mkdtempSync(join(tmpdir(), "taskk-copie-")), a = join(d, "a.sql"), b = join(d, "b.sql"), image = `INSERT INTO "images_octets" VALUES('1','${"A1b2".repeat(5000)}');\n`;
  const avant = `PRAGMA defer_foreign_keys=TRUE;\nCREATE TABLE agendas (id TEXT);\nINSERT INTO "taches" VALUES('1','Écrire à Léa\r\nINSERT et agendas 🌿\u2028fin');\n${image}`, secret = `INSERT INTO "agendas" ("id","nom","adresse","cree") VALUES('1','Perso','https://calendar.google.com/calendar/ical/x/private-abcdefgh/basic.ics',1);\n`, sec2 = "INSERT INTO agendas VALUES('2','Été','https://calendar.google.com/calendar/ical/y/private-abcdefgh/basic.ics',2);", apres = `INSERT INTO "agendas_autres" VALUES('x');\n`;
  try {
    for (const taille of [7, 64, 1000, 4e6]) for (const [texte, voulu, n] of [[avant + secret + apres + sec2, avant + apres, 2], [secret + avant, avant, 1], [avant + apres, avant + apres, 0], [avant + sec2 + "\n", avant, 1]]) {
      writeFileSync(a, texte); assert.deepEqual(sansAgendas(a, b, taille), { otes: n, secret: false }); assert.equal(readFileSync(b, "utf8"), voulu); assert.ok(!readFileSync(b, "utf8").includes("private-")); if (process.platform !== "win32") assert.equal(statSync(b).mode & 0o777, 0o600);
    }
    // Une adresse restée ailleurs (notée dans une idée, ou une copie écrite autrement) : la sauvegarde la garde, et le dit.
    writeFileSync(a, avant + `INSERT INTO "idees" VALUES('1','https://calendar.google.com/calendar/ical/x/private-abcdefgh/basic.ics');\n`); for (const taille of [7, 4e6]) assert.deepEqual(sansAgendas(a, b, taille), { otes: 0, secret: true });
  } finally { rmSync(d, { recursive: true, force: true }); }
});
