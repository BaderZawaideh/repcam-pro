const status=document.getElementById('offline-status');
const retry=document.getElementById('offline-retry');
const help=document.getElementById('install-help');
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(standalone)help.textContent='Installed on your device. Keep regular JSON backups.';
let registration;
async function setup(){
 retry.hidden=true;
 if(!isSecureContext||!('serviceWorker' in navigator)){status.textContent='Offline installation requires HTTPS or localhost.';return;}
 status.textContent='Preparing offline files (about 29 MB). Keep this screen open.';
 try{
  registration=await navigator.serviceWorker.register('./sw.js');
  const worker=registration.installing||registration.waiting||registration.active;
  if(worker&&worker.state!=='activated')await new Promise((resolve,reject)=>{const check=()=>{if(worker.state==='activated')resolve();if(worker.state==='redundant')reject(Error('Offline setup failed'));};worker.addEventListener('statechange',check);check();});
  const ready=await navigator.serviceWorker.ready;
  const channel=new MessageChannel();
  const result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Offline verification timed out')),15000);channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};ready.active.postMessage('verify-cache',[channel.port2]);});
  if(!result.complete)throw Error('Some offline files are missing');
  status.textContent='Offline files verified. You can train without internet on this device.';
 }catch(e){status.textContent='Offline setup incomplete. Connect to internet and retry. '+e.message;retry.hidden=false;}
}
retry.onclick=async()=>{if(registration)await registration.update().catch(()=>{});setup();};
setup();
let lock=null,pending=false;
async function syncWake(){
 const live=document.getElementById('workout-live');
 const wanted=!document.hidden&&!live.hidden&&!document.getElementById('page-workout').hidden;
 if(!wanted){if(lock){await lock.release().catch(()=>{});lock=null;}return;}
 if(!navigator.wakeLock||lock||pending)return;
 pending=true;try{const next=await navigator.wakeLock.request('screen');lock=next;next.addEventListener('release',()=>{if(lock===next)lock=null;});if(document.hidden||live.hidden)await next.release();}catch{}finally{pending=false;}
}
new MutationObserver(syncWake).observe(document.getElementById('workout-live'),{attributes:true,attributeFilter:['hidden']});
new MutationObserver(syncWake).observe(document.getElementById('page-workout'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',syncWake);document.addEventListener('click',syncWake);syncWake();
