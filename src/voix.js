// Voix : l'enregistrement du téléphone est transcrit par Whisper chez Cloudflare (Workers AI). Rien n'est gardé ici.
// Essais du 30/12/2026 : MP4/AAC, WebM/Opus et WAV passent ; 5 s de voix prennent 1 à 5 s, 2 minutes prennent 8 à 14 s.
const MODELE = "@cf/openai/whisper-large-v3-turbo";
export const MAX_OCTETS = 12 * 1024 * 1024;   // 2 minutes à 256 kbit/s font 3,6 Mo
// Sans filtre de silence, Whisper invente ces phrases sur un enregistrement vide. Le filtre est mis ; ceci est une deuxième barrière.
const INVENTE = /^(sous-titr(age|es)\b.*|merci d'avoir regard[ée].*)$/i, MOT = /[\p{L}\p{N}]/u;

// Cloudflare sait le faire d'un coup : vingt fois moins de calcul, ce qui compte sur un compte gratuit (10 ms par demande).
function base64(octets) { let s = ""; const o = new Uint8Array(octets); if (o.toBase64) return o.toBase64(); for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode.apply(null, o.subarray(i, i + 0x8000)); return btoa(s); }

// → { texte, duree } ; texte vide = rien entendu. Lève une erreur si le service ne répond pas : le téléphone garde alors l'audio.
export async function transcrire(env, octets, noms = [], prenom = "") {
  const r = await env.IA.run(MODELE, {
    audio: base64(octets), language: "fr", vad_filter: true,
    initial_prompt: `Note dictée${prenom && ` par ${prenom}`}.${noms.length ? ` Ses projets : ${noms.join(", ")}.` : ""}`,
  });
  const info = r?.transcription_info || {}, texte = String(r?.text ?? "").replace(/\s+/g, " ").trim();
  const vide = !MOT.test(texte) || info.duration_after_vad === 0 || INVENTE.test(texte);
  return { texte: vide ? "" : texte, duree: Number(info.duration) || 0 };
}
