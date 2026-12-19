// Far-field voice: record the mic ourselves so we control gain and noise,
// stop when the person stops talking, and send the audio to /api/transcribe.
// The phone's built-in speech recognition is the fallback.
import { langName, appLang } from "./langs";

const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function canRecord() {
  return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && (window.AudioContext || window.webkitAudioContext));
}

// Starts recording. Returns { stop, done } where `done` resolves to { blob, mime, heard, ms }.
// - auto gain + noise suppression from the browser, then a boost and a compressor,
//   so quiet speech from a few metres away comes through at a usable level
// - ends after `silenceMs` of quiet once speech was heard, after `noSpeechMs` with no speech,
//   at `maxMs`, or when stop() is called
export function startRecorder({ maxMs = 12000, silenceMs = 1500, noSpeechMs = 6000, onLevel } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC(); // created in the tap, before any await, so it may start
  let stopRequested = false, manual = false, stopNow = () => { stopRequested = true; };

  const done = (async () => {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) { ctx.close().catch(() => {}); throw e; }
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});

    const src = ctx.createMediaStreamSource(stream);
    const boost = ctx.createGain(); boost.gain.value = 2.2;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -32; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    const dest = ctx.createMediaStreamDestination();
    src.connect(boost); boost.connect(comp); comp.connect(dest); comp.connect(analyser);

    const mime = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const rec = new MediaRecorder(dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start(250);

    // Level + voice activity: compare loudness with a slowly tracked noise floor
    const buf = new Float32Array(analyser.fftSize);
    const started = performance.now();
    let floor = 0.006, speechMs = 0, quietMs = 0, last = started, heard = false;
    await new Promise((resolve) => {
      let timer;
      const finish = () => { clearTimeout(timer); resolve(); };
      stopNow = finish;
      if (stopRequested) return finish();
      const tick = () => {
        const now = performance.now(), dt = now - last; last = now;
        analyser.getFloatTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const loud = rms > Math.max(0.02, floor * 3);
        if (!loud) floor = floor * 0.95 + rms * 0.05;
        onLevel?.(Math.min(1, rms * 5));
        if (loud) { speechMs += dt; quietMs = 0; if (speechMs > 180) heard = true; }
        else quietMs += dt;
        const age = now - started;
        if ((heard && quietMs > silenceMs) || (!heard && age > noSpeechMs) || age > maxMs) return finish();
        timer = setTimeout(tick, 50);
      };
      timer = setTimeout(tick, 50);
    });

    rec.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
    onLevel?.(0);
    const type = (rec.mimeType || mime || "audio/webm").split(";")[0];
    const ms = performance.now() - started;
    // a tap on the mic to finish means "that's it": send it if anything was recorded
    return { blob: new Blob(chunks, { type }), mime: type, heard: heard || (manual && speechMs > 0), ms };
  })();

  return { stop: () => { manual = true; stopNow(); }, done };
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

// What to tell the transcriber: the kind of list, the languages people mix, and familiar words
export function transcribePrompt(kind, words = []) {
  const what = { shopping: "a shopping list", travel: "a packing and travel to-do list", notes: "a note", expenses: "an expense with an amount",
    birthdays: "a birthday with a name and a date", ideas: "an idea" }[kind] || "a list";
  const base = `Someone dictating ${what} in a family list app, usually in ${langName(appLang())}; they may mix in Spanish, Catalan or English.`;
  const vocab = [...new Set(words.filter(Boolean))].slice(0, 40).join(", ");
  return (vocab ? `${base} Words they often use: ${vocab}.` : base).slice(0, 780);
}
