// Le micro. Un enregistrement de 2 minutes au plus, en MP4/AAC sur iPhone (WebM ailleurs), avec le niveau sonore en direct.
// Le micro est rendu 45 s après le dernier enregistrement, ou dès que l'app passe à l'arrière-plan : l'iPhone redemande
// l'autorisation à chaque ouverture de l'app, autant ne pas la redemander entre deux idées dictées coup sur coup.
export const MAX = 120;
const FORMATS = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
let flux = null, relache = 0, cours = null;

export const possible = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const vivant = () => flux && flux.getAudioTracks().some((p) => p.readyState === "live");
function rendre() { clearTimeout(relache); if (flux) for (const p of flux.getTracks()) p.stop(); flux = null; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { if (cours) cours.arreter().then(rendre); else rendre(); } });

// Lève une erreur dont le nom dit pourquoi : NotAllowedError (refusé), NotFoundError (pas de micro), absent (navigateur trop ancien).
export async function ecouter({ surNiveau, surTemps, surFin }) {
  if (!possible()) throw Object.assign(new Error("micro absent"), { name: "absent" });
  if (cours) return cours;
  clearTimeout(relache);
  if (!vivant()) flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const type = FORMATS.find((f) => MediaRecorder.isTypeSupported(f)) || "";
  let enr; try { enr = new MediaRecorder(flux, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000 }); } catch { enr = new MediaRecorder(flux); }
  const morceaux = [], debut = performance.now(); let jete = false, fini = false, image = 0, tic = 0, son = null, fort = 0;
  enr.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
  try {   // niveau sonore : pour l'image seulement, l'enregistrement marche sans
    const Ctx = window.AudioContext || window.webkitAudioContext; son = new Ctx(); son.resume?.().catch(() => {});
    const analyse = son.createAnalyser(), tampon = new Uint8Array(512); analyse.fftSize = 512; son.createMediaStreamSource(flux).connect(analyse);
    const mesurer = () => { analyse.getByteTimeDomainData(tampon); let s = 0; for (const v of tampon) s += (v - 128) * (v - 128); const n = Math.min(1, Math.sqrt(s / tampon.length) / 42); fort = Math.max(fort, n); surNiveau?.(n); image = requestAnimationFrame(mesurer); };
    mesurer();
  } catch { son = null; }
  const finir = () => new Promise((ok) => {
    if (fini) return ok(); fini = true;
    cancelAnimationFrame(image); clearInterval(tic); son?.close?.().catch(() => {}); cours = null;
    relache = setTimeout(rendre, 45000);
    enr.onstop = async () => {
      const duree = (performance.now() - debut) / 1000;
      if (!jete) { const blob = new Blob(morceaux, { type: enr.mimeType || type || "audio/mp4" }); surFin?.({ octets: await blob.arrayBuffer(), type: blob.type.split(";")[0], duree, fort: son ? fort : null }); }
      ok();
    };
    try { enr.stop(); } catch { enr.onstop(); }
  });
  for (const p of flux.getAudioTracks()) p.onended = () => finir();   // l'iPhone a repris le micro (appel, autre app) : on garde ce qui est pris
  enr.start(1000);
  tic = setInterval(() => { const s = (performance.now() - debut) / 1000; surTemps?.(s); if (s >= MAX) finir(); }, 200);
  cours = { arreter: finir, abandonner: () => { jete = true; return finir(); } };
  return cours;
}
