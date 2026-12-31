const legacy = {
 A:312.6,B:346.7,C:384.6,D:426.6,E:473.2,F:524.8,G:582.1,H:645.7,
 J:716.1,K:794.3,L:881.0,M:977.2,P:1083.9,Q:1202.3,R:1333.5,S:1479.1
};
const expanded = {
 ...legacy,T:329.2,U:365.2,V:405.0,W:449.3,X:498.3,Y:552.7,Z:613.1,
 "1":680.0,"2":754.2,"3":836.6,"4":927.9,"5":1029.2,
 "6":1141.6,"7":1266.2,"8":1404.4,"9":1557.8
};
const $ = id => document.getElementById(id);
let audioCtx = null;
let activeNodes = [];
let stopTimer = null;
let playing = false;
let generationId = 0;

const selectors = [0,1,2,3].map(i => $("c"+i));
function table(){ return $("standard").value === "legacy" ? legacy : expanded; }
function code(){ return selectors.map(s => s.value); }

function populate(){
 const keys = Object.keys(table());
 selectors.forEach((s,i) => {
  const old = s.value;
  s.innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join("");
  s.value = keys.includes(old) ? old : keys[i];
 });
 update();
}
function update(){
 const c = code(), t = table();
 $("codeview").textContent = c[0]+c[1]+"-"+c[2]+c[3];
 $("freqview").textContent = c.map(x => `${x} ${t[x].toFixed(1)} Hz`).join(" · ");
 const valid = new Set(c).size === 4;
 $("play").disabled = !valid || playing;
 if (!valid) $("status").textContent = "A SELCAL code must contain four different characters.";
}
function setStatus(message){ $("status").textContent = message; }

function stopPlayback(message){
 generationId++;
 if(stopTimer){ clearTimeout(stopTimer); stopTimer = null; }
 activeNodes.forEach(node => {
  try { if (typeof node.stop === "function") node.stop(); } catch(e) {}
  try { if (typeof node.disconnect === "function") node.disconnect(); } catch(e) {}
 });
 activeNodes = [];
 playing = false;
 $("stop").disabled = true;
 $("test").disabled = false;
 update();
 if(message) setStatus(message);
}

/*
 * iOS PWA resilience:
 * - create/recreate AudioContext only from a user gesture;
 * - resume a context that iOS suspended;
 * - verify it actually reached "running";
 * - recreate a closed or persistently suspended context;
 * - keep a tiny silent oscillator running briefly to unlock the audio path.
 */
async function prepareAudioFromGesture(){
 const AudioContextClass = window.AudioContext || window.webkitAudioContext;
 if(!AudioContextClass) throw new Error("Web Audio is not supported by this browser.");

 if(!audioCtx || audioCtx.state === "closed"){
  audioCtx = new AudioContextClass({latencyHint:"interactive"});
 }
 if(audioCtx.state !== "running"){
  await audioCtx.resume();
 }
 if(audioCtx.state !== "running"){
  try { await audioCtx.close(); } catch(e) {}
  audioCtx = new AudioContextClass({latencyHint:"interactive"});
  await audioCtx.resume();
 }
 if(audioCtx.state !== "running"){
  throw new Error("The iPhone audio system is not ready. Tap Enable / test audio and try again.");
 }

 // Start and stop a near-silent oscillator while still in the user-initiated flow.
 const unlockOsc = audioCtx.createOscillator();
 const unlockGain = audioCtx.createGain();
 unlockGain.gain.setValueAtTime(0.00001, audioCtx.currentTime);
 unlockOsc.frequency.value = 440;
 unlockOsc.connect(unlockGain);
 unlockGain.connect(audioCtx.destination);
 unlockOsc.start();
 unlockOsc.stop(audioCtx.currentTime + 0.035);
 unlockOsc.onended = () => { try { unlockOsc.disconnect(); unlockGain.disconnect(); } catch(e) {} };
 return audioCtx;
}

function schedulePair(ctx, frequencies, start, duration, peak){
 const master = ctx.createGain();
 master.gain.setValueAtTime(0, start);
 master.gain.linearRampToValueAtTime(peak, start + 0.012);
 master.gain.setValueAtTime(peak, start + duration - 0.015);
 master.gain.linearRampToValueAtTime(0, start + duration);
 master.connect(ctx.destination);
 activeNodes.push(master);

 frequencies.forEach(frequency => {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, start);
  osc.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
  osc.onended = () => { try { osc.disconnect(); } catch(e) {} };
  activeNodes.push(osc);
 });
}

async function playSequence(pairs, successMessage){
 if(playing) stopPlayback();
 const myId = ++generationId;
 try{
  setStatus("Preparing audio…");
  const ctx = await prepareAudioFromGesture();
  if(myId !== generationId) return;

  const duration = Number($("duration").value) / 1000;
  const gap = Number($("gap").value) / 1000;
  const peak = Number($("volume").value) / 100 * 0.42;
  const start = ctx.currentTime + 0.12;

  playing = true;
  $("play").disabled = true;
  $("test").disabled = true;
  $("stop").disabled = false;
  setStatus("Playing audio through device output…");

  schedulePair(ctx, pairs[0], start, duration, peak);
  schedulePair(ctx, pairs[1], start + duration + gap, duration, peak);

  stopTimer = setTimeout(() => {
   if(myId !== generationId) return;
   activeNodes.forEach(node => { try { node.disconnect(); } catch(e) {} });
   activeNodes = [];
   playing = false;
   stopTimer = null;
   $("stop").disabled = true;
   $("test").disabled = false;
   update();
   setStatus(successMessage || "Sequence complete.");
  }, (duration * 2 + gap) * 1000 + 300);
 }catch(error){
  stopPlayback();
  setStatus(error && error.message ? error.message : "Audio could not start. Tap Enable / test audio and try again.");
 }
}

$("play").addEventListener("click", () => {
 const c = code(), t = table();
 if(new Set(c).size !== 4) return;
 playSequence([[t[c[0]],t[c[1]]],[t[c[2]],t[c[3]]]], "SELCAL sequence complete.");
});

$("stop").addEventListener("click", () => stopPlayback("Playback stopped."));

$("test").addEventListener("click", () => {
 const c = code(), t = table();
 // This is the same two-pair output, explicitly initiated to re-enable iOS audio.
 playSequence([[t[c[0]],t[c[1]]],[t[c[2]],t[c[3]]]], "Audio test complete. If you heard both pulses, audio is ready.");
});

$("standard").addEventListener("change", populate);
selectors.forEach(s => s.addEventListener("change", update));
$("volume").addEventListener("input", () => $("voltext").textContent = $("volume").value+"%");
$("duration").addEventListener("input", () => $("durationText").textContent = Number($("duration").value).toLocaleString()+" ms");
$("gap").addEventListener("input", () => $("gapText").textContent = $("gap").value+" ms");

// iOS can suspend audio while the PWA is backgrounded or the screen is locked.
// Do not try to resume automatically: iOS generally requires a fresh user gesture.
document.addEventListener("visibilitychange", () => {
 if(document.hidden && playing) stopPlayback("App was backgrounded. Tap Generate or Enable / test audio when you return.");
 if(!document.hidden && audioCtx && audioCtx.state !== "running") {
  setStatus("Audio was paused by iOS. Tap Enable / test audio once to reactivate sound.");
 }
});
window.addEventListener("pageshow", () => {
 if(audioCtx && audioCtx.state !== "running") {
  setStatus("Tap Enable / test audio once if the speaker is silent.");
 }
});
window.addEventListener("pagehide", () => {
 if(playing) stopPlayback();
});

populate();
if("serviceWorker" in navigator){
 window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
