// A live voice conversation with Lola over WebRTC.
// 1. Our server (/api/voice-session) checks the sign-in and returns a voice key that lasts a minute.
// 2. The phone connects its mic and speaker straight to OpenAI with that key.
// 3. Lola's tool calls arrive on the data channel; the app runs them and sends the result back.
import { supabase } from "../supabase";
import { runTool } from "./actions";
import { openingPrompt } from "./tools";
import { langName } from "../langs.js";

export const MAX_SESSION_MS = 4 * 60 * 1000; // a conversation ends itself after 4 minutes
const IDLE_MS = 45 * 1000;                     // or after 45 seconds of nobody talking
export const CONNECT_MS = 15 * 1000;           // a call that hasn't connected by now won't
export const BLIP_MS = 5 * 1000;               // a dropped connection gets this long to come back

// One audio context, made inside the tap (phones only let a tap start sound): it measures the
// mic for the level meter and plays the "your turn" chime.
let tapCtx = null;

export class VoiceError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Call this inside the tap that starts the conversation: phones only let a page play sound
// that a tap unlocked. Without it the first words come out after the speaker wakes up.
export function unlockSpeaker() {
  try { tapCtx = tapCtx || new (window.AudioContext || window.webkitAudioContext)(); tapCtx.resume?.(); } catch { tapCtx = null; }
  const audio = document.createElement("audio");
  audio.autoplay = true;
  audio.setAttribute("playsinline", "");
  try { const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch { /* no sound yet is fine */ }
  return audio;
}

export function canTalk() {
  return typeof window !== "undefined" && !!window.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
}

// "Your turn": two soft notes and a short buzz, the first time she hands over to you in a call
export function turnCue() {
  try { navigator.vibrate?.(30); } catch { /* no vibration */ }
  const ctx = tapCtx; if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    [[660, 0], [880, 0.11]].forEach(([f, at]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(0.07, t0 + at + 0.02); g.gain.linearRampToValueAtTime(0, t0 + at + 0.1);
      o.connect(g).connect(ctx.destination); o.start(t0 + at); o.stop(t0 + at + 0.12);
    });
  } catch { /* no sound */ }
}

// onState("connecting" | "listening" | "thinking" | "speaking" | "ended", detail)
// onLine({ who: "lola" | "you", text }) · onLevel(0..1): how loud the mic is, for the meter
export async function startLola({ lang, scope, persona = "lola", brief, actions, onState, onLine, onLevel, audio = unlockSpeaker() }) {
  onState("connecting");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new VoiceError("signin");

  // mic first: if the person says no, we don't spend a session
  let mic;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { throw new VoiceError("mic"); }

  let res;
  try {
    res = await fetch("/api/voice-session", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ lang, scope, persona }),
    });
  } catch { mic.getTracks().forEach((t) => t.stop()); throw new VoiceError("offline"); }
  if (!res.ok) {
    mic.getTracks().forEach((t) => t.stop());
    throw new VoiceError(res.status === 429 ? "quota" : res.status === 401 ? "signin" : "server");
  }
  const { value: key } = await res.json();

  const pc = new RTCPeerConnection();
  let gotTrack = false, dcOpen = false, opened = false;
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0];
    try { const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch { /* autoplay */ }
    gotTrack = true; greet();
  };
  pc.addTrack(mic.getAudioTracks()[0], mic);
  const dc = pc.createDataChannel("oai-events");

  let ended = false, idleTimer = null, maxTimer = null, connectTimer = null, blipTimer = null;
  let speaking = false, closing = false, closeTimer = null, cued = false, meterStop = null;

  // the mic's loudness, ~15 times a second, so the screen can show it's hearing you
  if (onLevel && tapCtx) {
    try {
      const an = tapCtx.createAnalyser(); an.fftSize = 512;
      tapCtx.createMediaStreamSource(mic).connect(an);
      const buf = new Uint8Array(an.fftSize); let raf = 0, last = 0;
      const tick = (now) => {
        raf = requestAnimationFrame(tick);
        if (now - last < 66) return; last = now;
        an.getByteTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      };
      raf = requestAnimationFrame(tick);
      meterStop = () => { cancelAnimationFrame(raf); onLevel(0); };
    } catch { meterStop = null; }
  }
  const yourTurn = () => {
    onState("listening");
    if (!cued) { cued = true; turnCue(); }
  };
  const send = (ev) => { if (dc.readyState === "open") dc.send(JSON.stringify(ev)); };
  const end = (reason = "done") => {
    if (ended) return;
    ended = true;
    clearTimeout(idleTimer); clearTimeout(maxTimer); clearTimeout(closeTimer); clearTimeout(connectTimer); clearTimeout(blipTimer);
    meterStop?.();
    try { dc.close(); } catch { /* already closed */ }
    try { pc.close(); } catch { /* already closed */ }
    mic.getTracks().forEach((t) => t.stop());
    audio.srcObject = null;
    onState("ended", reason);
  };
  const idle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => finish("idle"), IDLE_MS); };
  maxTimer = setTimeout(() => finish("time"), MAX_SESSION_MS);

  // Hang up only once she has finished speaking (plus a moment for the last syllable to play),
  // so a goodbye is never cut off. Give up waiting after 12 s.
  function finish(reason = "done") {
    if (ended) return;
    if (!closing) { closing = reason; closeTimer = setTimeout(() => end(closing), 12000); }
    if (!speaking) { clearTimeout(closeTimer); closeTimer = setTimeout(() => end(closing), 1200); }
  }

  // Lola's first words wait until her voice can actually be heard: data channel open,
  // her audio arriving, and a short moment for the phone to switch to call audio.
  function greet() {
    if (opened || !dcOpen) return;
    if (!gotTrack) { setTimeout(() => { if (!opened) { gotTrack = true; greet(); } }, 1500); return; }
    opened = true;
    setTimeout(() => {
      onState("thinking");
      // A note in the conversation, not response.instructions: those would replace her whole setup
      // (language, persona, rules) for this reply, and she'd greet in English.
      note(openingPrompt({ brief, lang }));
      send({ type: "response.create" });
    }, 400);
  }

  // an instruction for the next reply, added as a system message (the user didn't say it)
  const note = (text) => send({ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text }] } });

  // tool calls: run them all, send the results, then let Lola carry on talking
  const handled = new Set();
  async function onResponseDone(r) {
    const output = r?.output || [];
    const calls = output.filter((o) => o.type === "function_call" && !handled.has(o.call_id));
    if (!calls.length) { if (closing) finish(closing); else if (!speaking) { yourTurn(); idle(); } return; }
    onState("thinking");
    let hangUp = false;
    for (const c of calls) {
      handled.add(c.call_id);
      if (c.name === "end_conversation") { hangUp = true; continue; }
      const out = await runTool(actions, c.name, c.arguments);
      send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: c.call_id, output: JSON.stringify(out) } });
    }
    if (ended) return;
    if (hangUp) {
      // she said goodbye in this reply: let it finish. If she didn't, ask for one short line first.
      const saidSomething = output.some((o) => o.type === "message");
      if (!saidSomething) { note(`Say one short goodbye sentence in ${langName(lang)} (or the language the user is speaking). Nothing else.`); send({ type: "response.create", response: { tool_choice: "none" } }); }
      finish("done");
      return;
    }
    send({ type: "response.create" });
  }

  dc.onmessage = (m) => {
    let ev; try { ev = JSON.parse(m.data); } catch { return; }
    switch (ev.type) {
      case "input_audio_buffer.speech_started": onState("listening", "hearing"); clearTimeout(idleTimer); break;
      case "input_audio_buffer.speech_stopped": onState("thinking"); break;
      case "output_audio_buffer.started":
        speaking = true; onState("speaking"); clearTimeout(idleTimer);
        // the goodbye started after we began to hang up: wait for it instead
        if (closing) { clearTimeout(closeTimer); closeTimer = setTimeout(() => end(closing), 12000); }
        break;
      case "output_audio_buffer.stopped":
        speaking = false;
        if (closing) finish(closing); else { yourTurn(); idle(); }
        break;
      case "conversation.item.input_audio_transcription.completed": if (ev.transcript?.trim()) onLine({ who: "you", text: ev.transcript.trim() }); break;
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done": if (ev.transcript?.trim()) onLine({ who: "lola", text: ev.transcript.trim() }); break;
      case "response.done": onResponseDone(ev.response); break;
      case "error": console.warn("lola:", ev.error?.message || ev); break;
      default: break;
    }
  };
  dc.onopen = () => { dcOpen = true; clearTimeout(connectTimer); greet(); };
  // "disconnected" is often a blip (Wi-Fi to mobile data, a weak signal) that heals by itself:
  // give it a few seconds. "failed" won't come back.
  pc.onconnectionstatechange = () => {
    const s = pc.connectionState;
    if (s === "connected") { clearTimeout(blipTimer); blipTimer = null; return; }
    if (s === "failed" || s === "closed") { end(opened ? "lost" : "failed"); return; }
    if (s === "disconnected" && !blipTimer) blipTimer = setTimeout(() => { if (pc.connectionState !== "connected") end("lost"); }, window.__lolaBlipMs || BLIP_MS);
  };
  // never sit on "Connecting…": if the line isn't up in time, say so
  connectTimer = setTimeout(() => { if (!dcOpen) end("failed"); }, window.__lolaConnectMs || CONNECT_MS);

  try {
    await pc.setLocalDescription(await pc.createOffer());
    const sdp = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST", body: pc.localDescription.sdp,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/sdp" },
    });
    if (!sdp.ok) throw new Error("sdp " + sdp.status);
    await pc.setRemoteDescription({ type: "answer", sdp: await sdp.text() });
  } catch (e) {
    console.warn("lola connect", e);
    end("failed");
    throw new VoiceError("connect");
  }

  // so the conversation can be ended from the app (End button, leaving the app)
  return {
    end: () => end("done"),            // the End button: stop now
    finish: () => finish("done"),       // after she's done talking
    mute: (on) => { mic.getAudioTracks().forEach((t) => { t.enabled = !on; }); },
  };
}
