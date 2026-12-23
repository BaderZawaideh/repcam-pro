import {measure,CONFIG,RepCounter} from './pose.js';
const BONES=[[11,13],[13,15],[12,14],[14,16],[11,12],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[24,26],[26,28],[28,30],[30,32]];
export class Camera {
 constructor(video,canvas,callbacks){this.video=video;this.canvas=canvas;this.cb=callbacks;this.model=null;this.modelDelegate=null;this.loading=null;this.stream=null;this.epoch=0;this.frame=0;this.lastVideo=-1;this.lastFrame=-Infinity;this.item=null;this.counter=null;this.running=false;}
 async getModel(cpuOnly=false){
  if(this.model)return this.model;
  if(!this.loading)this.loading=(async()=>{
   const {PoseLandmarker,FilesetResolver}=await import('./vendor/vision_bundle.mjs');
   const fileset=await FilesetResolver.forVisionTasks('./vendor/wasm');
   const make=delegate=>PoseLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:'./vendor/pose_landmarker_full.task',delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6});
   if(!cpuOnly){try{this.model=await make('GPU');this.modelDelegate='GPU';}catch{}}if(!this.model){this.model=await make('CPU');this.modelDelegate='CPU';}return this.model;
  })().finally(()=>{this.loading=null;});
  return this.loading;
 }
 setItem(item){this.item=item;this.counter=CONFIG[item?.tracking]&&item.kind==='reps'?new RepCounter(CONFIG[item.tracking]):null;}
 reset(){this.counter?.reset();}
 async start(facing){
  this.stop();const token=this.epoch;
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Open using HTTPS in Safari or the local Windows launcher for camera permissions.');
   this.cb.status('Requesting camera permission…');
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:640},height:{ideal:480}},audio:false});
   if(token!==this.epoch){stream.getTracks().forEach(t=>t.stop());return;}
   this.stream=stream;this.video.muted=true;this.video.playsInline=true;this.video.srcObject=stream;
   stream.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(token===this.epoch){this.stop();this.cb.error('Camera disconnected. Continue manually or reconnect.');}}));
   await this.video.play();this.cb.status('Loading local pose model…');
   await this.getModel();if(token!==this.epoch)return;
   this.running=true;this.lastVideo=-1;this.lastFrame=-Infinity;this.cb.status('Camera ready. Follow the positioning guide.');this.loop();
  }catch(e){if(token!==this.epoch)return;this.stop();this.cb.error(e.name==='NotAllowedError'?'Camera permission denied. Allow access in browser settings or use manual mode.':e.name==='NotFoundError'?'No camera found. Use manual mode.':e.name==='NotReadableError'?'Camera busy or unavailable. Close other camera apps.':('Camera/model could not start: '+e.message));}
 }
 stop(){this.epoch++;this.running=false;cancelAnimationFrame(this.frame);this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.video.srcObject=null;this.canvas.getContext('2d').clearRect(0,0,this.canvas.width,this.canvas.height);this.reset();}
 loop(){
  if(!this.running)return;
  const now=performance.now(),v=this.video;
  if(now-this.lastFrame>=65&&v.readyState>=2&&v.currentTime!==this.lastVideo&&v.videoWidth){
   this.lastFrame=now;this.lastVideo=v.currentTime;
   try{
    const w=v.videoWidth,h=v.videoHeight;if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
    const lm=this.model.detectForVideo(v,now).landmarks?.[0];this.draw(lm,w,h);
    const item=this.item;
    if(!item?.tracking){this.cb.status(lm?'Pose visible · manual exercise':'Manual exercise');}
    else {
     const m=measure(item.tracking,lm,w,h,item.side,item.dumbbells,this.counter?.locked);
     if(!this.cb.isActive()){this.reset();this.cb.status(m.valid?'Position visible · start when ready':m.cue);}
     else if(this.counter){const result=this.counter.feed(m,now);this.cb.status((m.valid&&result.value?result.value.map(x=>item.tracking==='calf'?x.toFixed(2):Math.round(x)+'°').join(' / ')+' · ':'')+result.cue);if(result.count)this.cb.rep();}
     else this.cb.status(m.valid?'Position visible · timer is manual':m.cue);
    }
   }catch(e){
    if(this.modelDelegate==='GPU'){this.recoverCPU();return;}
    this.stop();this.cb.error('Pose detection interrupted. Continue manually. '+e.message);return;
   }
  }
  this.frame=requestAnimationFrame(()=>this.loop());
 }
 async recoverCPU(){
  const token=this.epoch;this.running=false;this.reset();this.cb.status('Graphics acceleration failed. Switching to CPU…');
  try{try{this.model?.close();}catch{}this.model=null;this.modelDelegate=null;await this.getModel(true);if(token!==this.epoch)return;this.running=true;this.lastVideo=-1;this.lastFrame=-Infinity;this.cb.status('CPU tracking ready. Return to the starting position.');this.loop();}
  catch(e){if(token!==this.epoch)return;this.stop();this.cb.error('Pose engine unavailable on this device. Continue manually. '+e.message);}
 }
 draw(lm,w,h){
  const c=this.canvas.getContext('2d');c.clearRect(0,0,w,h);if(!lm)return;
  const visible=p=>p&&(p.visibility??0)>=.55&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  c.lineWidth=Math.max(2,w/200);c.lineCap='round';c.strokeStyle='#74e5ba';c.fillStyle='#eafff3';
  for(const [a,b] of BONES){if(!visible(lm[a])||!visible(lm[b]))continue;c.beginPath();c.moveTo(lm[a].x*w,lm[a].y*h);c.lineTo(lm[b].x*w,lm[b].y*h);c.stroke();}
  for(const i of new Set(BONES.flat()))if(visible(lm[i])){c.beginPath();c.arc(lm[i].x*w,lm[i].y*h,Math.max(3,w/160),0,Math.PI*2);c.fill();}
 }
}
