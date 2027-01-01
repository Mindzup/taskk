// La commande à coller : l'adresse de cette installation et sa clé, sur Mac comme sur Windows.
import assert from "node:assert/strict";
import test from "node:test";
import { pourCetOrdinateur } from "../public/app/ia-windows.js";
const U = "https://taskk.exemple.org/mcp", C = "taskk_" + "aB3_-".repeat(8) + "xyz", MAC = { nom: "X", blocs: () => [["Commande", "mac"]], etapes: ["a", "b", "c"] };
test("Windows : une commande PowerShell par IA, avec la bonne adresse et la clé ; ailleurs, rien ne change", () => {
  for (const ia of ["claude", "codex", "cursor"]) {
    const w = pourCetOrdinateur(MAC, ia, true), [[quoi, texte]] = w.blocs(U, C); assert.equal(quoi, "Commande"); assert.equal(texte.split(U).length, 2); assert.equal(texte.split(C).length, 2); assert.ok(!/[\n’“”]|\/dev\/null|~\//.test(texte), ia); assert.match(w.etapes[1], /PowerShell/); assert.equal(w.etapes.length, 3);
    assert.equal(pourCetOrdinateur(MAC, ia, false), MAC);
  }
  assert.equal(pourCetOrdinateur(MAC, "autre", true), MAC);   // l'adresse et la clé, à coller dans l'IA
});
