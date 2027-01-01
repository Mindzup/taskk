// Envoyer une notification à un appareil : la norme Web Push, sans bibliothèque (chiffrement RFC 8291 et 8188, signature RFC 8292).
// Le texte est chiffré pour cet appareil seulement : ni Apple ni Google ne peuvent le lire. Clés : secrets RAPPELS_PUBLIQUE et RAPPELS_PRIVEE.
const enc = new TextEncoder(), HEURE = 3600e3;
export const enB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deB64 = (s) => { try { return Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(0); } };
const coller = (...l) => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of l) { r.set(x, k); k += x.length; } return r; };
const P256 = { name: "ECDH", namedCurve: "P-256" };
async function hkdf(sel, cle, info, n) { const k = await crypto.subtle.importKey("raw", cle, "HKDF", false, ["deriveBits"]); return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, k, n * 8)); }

export const clesPosees = (env) => deB64(env.RAPPELS_PUBLIQUE || "").length === 65 && deB64(env.RAPPELS_PRIVEE || "").length === 32;

// Le corps chiffré (aes128gcm). `essai` : sel et clés imposés, pour vérifier avec l'exemple de la norme.
export async function chiffrer(texte, { p256dh, auth }, essai) {
  const lui = deB64(p256dh), sel = essai?.sel || crypto.getRandomValues(new Uint8Array(16)), nous = essai?.cles || (await crypto.subtle.generateKey(P256, true, ["deriveBits"]));
  const publique = new Uint8Array(await crypto.subtle.exportKey("raw", nous.publicKey)), sienne = await crypto.subtle.importKey("raw", lui, P256, false, []);
  const commun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: sienne }, nous.privateKey, 256));
  const base = await hkdf(deB64(auth), commun, coller(enc.encode("WebPush: info\0"), lui, publique), 32);
  const cle = await crypto.subtle.importKey("raw", await hkdf(sel, base, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]), nonce = await hkdf(sel, base, enc.encode("Content-Encoding: nonce\0"), 12);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cle, coller(enc.encode(texte), new Uint8Array([2]))));
  return coller(sel, new Uint8Array([0, 0, 16, 0, 65]), publique, chiffre);
}

// La signature (jeton VAPID), une par service d'envoi, valable 12 heures et gardée dans la base.
export async function signature(env, origine, site, t = Date.now()) {
  const garde = await env.BASE.prepare("SELECT jeton FROM jetons WHERE origine = ?1 AND fin > ?2").bind(origine, t + HEURE).first(); if (garde) return garde.jeton;
  const p = deB64(env.RAPPELS_PUBLIQUE), jwk = { kty: "EC", crv: "P-256", x: enB64(p.slice(1, 33)), y: enB64(p.slice(33)), d: env.RAPPELS_PRIVEE.trim(), ext: true };
  const cle = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), fin = t + 12 * HEURE;
  const dit = [{ typ: "JWT", alg: "ES256" }, { aud: origine, exp: Math.floor(fin / 1000), sub: site }].map((x) => enB64(enc.encode(JSON.stringify(x)))).join(".");
  const jeton = dit + "." + enB64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, enc.encode(dit)));
  await env.BASE.prepare("INSERT INTO jetons (origine, jeton, fin) VALUES (?1, ?2, ?3) ON CONFLICT(origine) DO UPDATE SET jeton = ?2, fin = ?3").bind(origine, jeton, fin).run();
  return jeton;
}

// Prépare l'envoi de `message` (un objet) à un appareil : tout ce qui peut manquer avant de partir (la base, la signature) manque ici. Rend
// de quoi l'envoyer, une fois. L'envoi rend { etat, statut, raison } :
// "envoye" (accepté par le service), "expire" (adresse morte, il faut réactiver), "refuse" (notre faute), "attend" (à retenter).
export async function preparerEnvoi(env, abo, message, options, t = Date.now()) {
  const origine = new URL(abo.endpoint).origin, jeton = await signature(env, origine, abo.site, t), corps = await chiffrer(JSON.stringify(message), abo); return () => partir(env, abo, origine, jeton, corps, options);
}
async function partir(env, abo, origine, jeton, corps, { ttl = 3600, sujet } = {}) {
  let r; try {
    r = await fetch(abo.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000), body: corps, headers: { Authorization: `vapid t=${jeton}, k=${env.RAPPELS_PUBLIQUE.trim()}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: "high", ...(sujet ? { Topic: sujet } : {}) } });
  } catch (e) { return { etat: "attend", statut: 0, raison: String(e?.name || "réseau").slice(0, 60) }; }
  if (r.status >= 200 && r.status < 300) return { etat: "envoye", statut: r.status, raison: "" };
  const dit = (await r.text().catch(() => "")).slice(0, 400), raison = (dit.match(/"reason"\s*:\s*"([A-Za-z]{1,40})"/) || [])[1] || "";
  if (r.status === 404 || r.status === 410 || raison === "VapidPkHashMismatch") return { etat: "expire", statut: r.status, raison };
  if (r.status === 429 || r.status >= 500) return { etat: "attend", statut: r.status, raison };
  if (r.status === 401 || r.status === 403) await env.BASE.prepare("DELETE FROM jetons WHERE origine = ?").bind(origine).run().catch(() => {});   // une signature refusée ne resservira pas
  return { etat: "refuse", statut: r.status, raison };
}
