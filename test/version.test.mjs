// « Une version plus récente existe » : une demande par jour, rien d'envoyé, et seulement un numéro qui revient.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { readFileSync } from "node:fs";
import { appel, entrer, monde } from "./outils.mjs";
registerHooks({ resolve: (s, ctx, suite) => (s === "cloudflare:sockets" ? { url: s, format: "module", shortCircuit: true } : suite(s, ctx)), load: (u, ctx, suite) => (u === "cloudflare:sockets" ? { format: "module", shortCircuit: true, source: "export const connect = (...a) => globalThis.prise(...a);" } : suite(u, ctx)) });
const { default: worker } = await import("../src/worker.js"), { DEMANDE, enNombre, enTexte, versions } = await import("../src/version.js");
const ICI = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version, JOUR = 864e5, page = (corps, tete = "200 OK") => `HTTP/1.1 ${tete}\r\nContent-Type: text/plain\r\n\r\n${corps}`, paquet = (version) => page(JSON.stringify({ name: "taskk", version }));
// Un faux GitHub : note où l'on appelle et ce qui est envoyé, puis répond en morceaux. `null` : ne répond jamais.
function github(reponse) {
  const vus = []; globalThis.prise = (ou, options) => {
    const v = { ou, options, envoye: "", ferme: false }; vus.push(v); if (reponse instanceof Error) throw reponse;
    return { opened: Promise.resolve(), closed: Promise.resolve(), close: async () => { v.ferme = true; }, writable: new WritableStream({ write(x) { v.envoye += new TextDecoder().decode(x); } }),
      readable: new ReadableStream({ start(c) { if (reponse === null) return; const o = new TextEncoder().encode(reponse); for (let k = 0; k < o.length; k += 700) c.enqueue(o.slice(k, k + 700)); c.close(); } }) };
  }; return vus;
}

test("version : seulement x.y.z, et 6.10 vient après 6.9", () => {
  for (const v of ["6.5.0", "0.0.1", "12.34.999"]) assert.equal(enTexte(enNombre(v)), v); assert.ok(enNombre("6.10.0") > enNombre("6.9.9"));
  for (const v of ["6.5", "v6.5.0", "6.5.0-beta", "6.5.0\n", " 6.5.0", "06.5.0", "6.5.1000", "<b>6.5.0</b>", "", null, 650, ["6.5.0"]]) assert.equal(enNombre(v), 0, String(v));
});
test("version : rien n'est demandé à GitHub pour un inconnu", async () => {
  const env = monde(), vus = github(paquet("99.0.0")); assert.equal((await appel(worker, env, "/api/version")).status, 401); assert.equal((await appel(worker, env, "/api/version", { json: {} })).status, 401); assert.equal(vus.length, 0);
  const r = await appel(worker, env, "/api/version", { cookie: await entrer(worker, env) }); assert.deepEqual(await r.json(), { ici: ICI, neuve: "99.0.0" }); assert.equal(vus.length, 1);
});
test("version : une demande par jour, à une adresse fixe, sans rien dire de l'installation", async () => {
  const env = monde(), vus = github(paquet("99.1.0")), t = Date.now(); const deux = await Promise.all([versions(env, t), versions(env, t)]); assert.ok(deux.some((x) => x.neuve === "99.1.0")); await versions(env, t + JOUR - 1); assert.equal(vus.length, 1);
  assert.deepEqual([vus[0].ou, vus[0].options, vus[0].ferme], [{ hostname: "raw.githubusercontent.com", port: 443 }, { secureTransport: "on" }, true]);
  assert.equal(vus[0].envoye, DEMANDE); assert.equal(DEMANDE, "GET /Mindzup/taskk/main/package.json HTTP/1.1\r\nHost: raw.githubusercontent.com\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n");
  github(paquet(ICI)); assert.deepEqual(await versions(env, t + JOUR), { ici: ICI }, "à jour : rien à dire"); github(paquet("1.0.0")); assert.deepEqual(await versions(env, t + 2 * JOUR), { ici: ICI });
});
test("version : panne, lenteur, redirection, réponse énorme ou bizarre : rien ne se voit, et pas d'autre essai ce jour-là", async () => {
  const long = page(JSON.stringify({ avant: "x".repeat(30000), version: "99.0.0" }));
  for (const r of [new Error("réseau"), null, "", page("", "404 Not Found"), paquet("99.0.0").replace("200 OK", "302 Found"), page("<html>"), paquet("99.0.0<script>"), page('{"version":{"a":1}}'), long]) {
    const env = monde(), vus = github(r); assert.deepEqual(await versions(env, 2 * JOUR, 50), { ici: ICI }); assert.deepEqual(await versions(env, 2 * JOUR + 60e3, 50), { ici: ICI }); assert.equal(vus.length, 1); assert.ok(!env.BASE.lignes("reperes").some((l) => l.cle === "version"));
  }
});
