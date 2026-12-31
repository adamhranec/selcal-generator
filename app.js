const legacy = {
 A:312.6,B:346.7,C:384.6,D:426.6,E:473.2,F:524.8,G:582.1,H:645.7,
 J:716.1,K:794.3,L:881.0,M:977.2,P:1083.9,Q:1202.3,R:1333.5,S:1479.1
};
const expanded = {
 ...legacy,
 T:329.2,U:365.2,V:405.0,W:449.3,X:498.3,Y:552.7,Z:613.1,
 "1":680.0,"2":754.2,"3":836.6,"4":927.9,"5":1029.2,
 "6":1141.6,"7":1266.2,"8":1404.4,"9":1557.8
};
const $ = id => document.getElementById(id);
let audioCtx = null, activeNodes = [], stopTimer = null, playing = false;
const selectors = [0,1,2,3].map(i=>$("c"+i));
function table(){return $("standard").value==="legacy"?legacy:expanded}
function code(){return selectors.map(s=>s.value)}
function populate(){
 const keys=Object.keys(table());
 selectors.forEach((s,i)=>{
  const old=s.value;
  s.innerHTML=keys.map(k=>`<option value="${k}">${k}</option>`).join("");
  s.value=keys.includes(old)?old:keys[i];
 });
 update();
}
function update(){
 const c=code(), t=table();
 $("codeview").textContent=c[0]+c[1]+"-"+c[2]+c[3];
 $("freqview").textContent=c.map(x=>`${x} ${t[x].toFixed(1)} Hz`).join(" · ");
 const unique=new Set(c).size===4;
 $("play").disabled=!unique||playing;
 $("test").disabled=playing;
 $("status").textContent=unique?"":"A SELCAL code must contain four different characters.";
}
function cleanup(){
 if(stopTimer)clearTimeout(stopTimer);
 activeNodes.forEach(n=>{try{n.stop()}catch(e){}});
 activeNodes=[];playing=false;
 $("stop").disabled=true;$("play").disabled=false;$("test").disabled=false;
 update();
}
function tonePair(freqs,start,duration,gainValue){
 const ctx=audioCtx, master=ctx.createGain();
 master.gain.setValueAtTime(0,start);
 master.gain.linearRampToValueAtTime(gainValue,start+0.008);
 master.gain.setValueAtTime(gainValue,start+duration-0.012);
 master.gain.linearRampToValueAtTime(0,start+duration);
 master.connect(ctx.destination);
 freqs.forEach(f=>{
  const osc=ctx.createOscillator();osc.type="sine";osc.frequency.setValueAtTime(f,start);
  osc.connect(master);osc.start(start);osc.stop(start+duration+0.005);activeNodes.push(osc);
 });
 activeNodes.push(master);
}
async function runSequence(freqPairs){
 try{
  if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==="suspended")await audioCtx.resume();
  const duration=Number($("duration").value)/1000,gap=Number($("gap").value)/1000;
  const gain=Number($("volume").value)/100*0.42;
  const start=audioCtx.currentTime+0.08;
  playing=true;$("play").disabled=true;$("test").disabled=true;$("stop").disabled=false;
  $("status").textContent="Playing audio through device output…";
  tonePair(freqPairs[0],start,duration,gain);
  tonePair(freqPairs[1],start+duration+gap,duration,gain);
  stopTimer=setTimeout(()=>{activeNodes=[];playing=false;$("stop").disabled=true;update();$("status").textContent="Sequence complete.";},(duration*2+gap)*1000+180);
 }catch(e){cleanup();$("status").textContent="Audio could not start. Tap Generate again and check silent mode/volume.";}
}
$("play").addEventListener("click",()=>{
 const c=code(),t=table();if(new Set(c).size!==4)return;
 runSequence([[t[c[0]],t[c[1]]],[t[c[2]],t[c[3]]]]);
});
$("stop").addEventListener("click",()=>{cleanup();$("status").textContent="Stopped.";});
$("test").addEventListener("click",()=>{
 const c=code(),t=table();
 runSequence([[t[c[0]],t[c[1]]],[t[c[2]],t[c[3]]]]);
});
$("standard").addEventListener("change",populate);
selectors.forEach(s=>s.addEventListener("change",update));
$("volume").addEventListener("input",()=>$("voltext").textContent=$("volume").value+"%");
$("duration").addEventListener("input",()=>$("durationText").textContent=Number($("duration").value).toLocaleString()+" ms");
$("gap").addEventListener("input",()=>$("gapText").textContent=$("gap").value+" ms");
populate();
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
