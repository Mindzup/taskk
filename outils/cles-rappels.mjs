// Les clés d'envoi des notifications (VAPID) : créées par l'installation, posées dans les secrets du Worker, jamais affichées ni écrites
// sur l'ordinateur. Elles ne sont jamais remplacées : tous les appareils devraient alors réactiver les rappels.
import { enB64 } from "../src/pousser.js";

export async function nouvelles() {
  const c = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { RAPPELS_PUBLIQUE: enB64(await crypto.subtle.exportKey("raw", c.publicKey)), RAPPELS_PRIVEE: (await crypto.subtle.exportKey("jwk", c.privateKey)).d };
}
