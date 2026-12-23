import {SIDES} from './exercises.js';
export const CONFIG = {
 pushup:{start:158,end:93,direction:-1,keys:['sh','el','wr','hp','kn','an'],cycle:650},
 kneePushup:{start:158,end:95,direction:-1,keys:['sh','el','wr','hp','kn'],cycle:650},
 squat:{start:160,end:105,direction:-1,keys:['sh','hp','kn','an'],cycle:650},
 curl:{start:150,end:67,direction:-1,keys:['sh','el','wr','hp'],cycle:600,bilateral:true},
 press:{start:107,end:155,direction:1,keys:['sh','el','wr','hp'],cycle:650,bilateral:true},
 row:{start:150,end:92,direction:-1,keys:['sh','el','wr','hp','kn'],cycle:600},
 legraise:{start:155,end:110,direction:-1,keys:['sh','hp','kn','an'],cycle:700},
 situp:{start:125,end:85,direction:-1,keys:['sh','hp','kn'],cycle:700},
 calf:{start:.055,end:.12,direction:1,keys:['sh','hp','he','ft','an'],cycle:600},
 hinge:{start:158,end:115,direction:-1,keys:['sh','hp','kn','an'],cycle:750},
 bridge:{start:135,end:158,direction:1,keys:['sh','hp','kn','an'],cycle:700},
 plank:{keys:['sh','hp','an','el']}
};
const confidence = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility??0)>=.65 && (p.presence??1)>=.65 && p.x>=.01 && p.x<=.99 && p.y>=.01 && p.y<=.99;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function angle(a,b,c){
 const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};
 const d=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);
 return d>1e-5?Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/d)))*180/Math.PI:null;
}
function single(kind,p){
 const a=(x,y,z)=>angle(p[x],p[y],p[z]);
 const torso=dist(p.sh,p.hp), horizontal=Math.abs(p.sh.y-p.hp.y)/Math.max(torso,1);
 if(torso<25) return {valid:false,cue:"Move closer so your torso is clearly visible."};
 let value, cue="";
 switch(kind){
 case 'pushup':case 'kneePushup': {
  const alignment=a('sh','hp',kind==='pushup'?'an':'kn');
  if(horizontal>.65 || alignment<150 || alignment==null) cue="Align shoulders, hips and legs; film from the side.";
  value=a('sh','el','wr'); break;
 }
 case 'squat':
  value=a('hp','kn','an');
  if(p.hp.y>=p.an.y || p.kn.y>=p.an.y || horizontal<.25) cue="Show a standing side view, with feet below hips.";
  break;
 case 'curl':
  value=a('sh','el','wr');
  if(Math.abs(p.el.x-p.sh.x)>torso*.55 || horizontal<.75 || p.el.y<p.sh.y) cue="Keep upper arms near your sides; stand upright.";
  break;
 case 'press':
  value=a('sh','el','wr');
  if(horizontal<.75 || p.wr.y>p.sh.y+torso*.25 || (value>145 && p.wr.y>p.sh.y-torso*.35)) cue="Keep wrists above shoulder level and press overhead.";
  break;
 case 'row':
  value=a('sh','el','wr');
  if(horizontal>.87 || a('sh','hp','kn')>155) cue="Hold a stable hip hinge and show the near arm.";
  break;
 case 'legraise':
  value=a('sh','hp','kn');
  if(horizontal>.45 || p.kn.y>p.hp.y+torso*.5 || a('hp','kn','an')<145) cue="Lie flat; keep legs comfortably straight and in view.";
  break;
 case 'situp':
  value=a('sh','hp','kn');
  if(p.kn.y>p.hp.y+torso*.65) cue="Film from the side with knees bent.";
  break;
 case 'calf':
  value=(p.ft.y-p.he.y)/torso;
  if(horizontal<.8 || Math.abs(p.ft.x-p.he.x)<torso*.08) cue="Show heel and toes from the side; stand tall.";
  break;
 case 'hinge':
  value=a('sh','hp','kn');
  if(a('hp','kn','an')<135 || p.hp.y>p.kn.y) cue="Keep a soft knee bend and hinge at the hips.";
  break;
 case 'bridge':
  value=a('sh','hp','kn');
  if(horizontal>.9 || a('hp','kn','an')>145 || p.an.y<p.kn.y) cue="Lie with bent knees and feet planted.";
  break;
 case 'plank':
  value=a('sh','hp','an');
  if(horizontal>.65 || value<155) cue="Aim for a steady shoulders–hips–ankles line.";
  break;
 }
 return {valid:!cue&&Number.isFinite(value),value,cue};
}
// Lock visible side for a whole valid cycle; a side change never joins two half-reps.
export function measure(kind,lm,w,h,side='auto',dumbbells=0,locked=null){
 const cfg=CONFIG[kind]; if(!cfg || !lm || !w || !h) return {valid:false,cue:"Get into view."};
 function get(s){
  const ids=SIDES[s], points=cfg.keys.map(k=>lm[ids[k]]);
  if(!points.every(confidence)) return null;
  const p=Object.fromEntries(cfg.keys.map(k=>[k,{x:lm[ids[k]].x*w,y:lm[ids[k]].y*h}]));
  // Side-on tasks: reject wide apparent shoulder/hip separation when both visible.
  if(!cfg.bilateral && confidence(lm[11]) && confidence(lm[12]) && confidence(lm[23]) && confidence(lm[24])){
   const t=dist(p.sh,p.hp), span=Math.max(Math.abs(lm[11].x-lm[12].x)*w,Math.abs(lm[23].x-lm[24].x)*w);
   if(span>t*.72) return {valid:false,cue:"Turn side-on to the camera.",score:0};
  }
  return {...single(kind,p),score:Math.min(...points.map(q=>q.visibility)),side:s};
 }
 if(cfg.bilateral && dumbbells===2){
  const l=get('left'),r=get('right');
  if(!l?.valid||!r?.valid) return {valid:false,cue:l?.cue||r?.cue||"Show both arms and your torso."};
  // Both must reach each endpoint, so use the slower arm for that endpoint.
  return {valid:true,value:[l.value,r.value],side:'both',cue:"Both arms visible."};
 }
 const candidates=(locked&&locked!=='both'?[locked]:side==='auto'?['left','right']:[side]).map(get).filter(Boolean);
 const best=candidates.sort((a,b)=>Number(b.valid)-Number(a.valid)||b.score-a.score)[0];
 return best||{valid:false,cue:"Required joints are hidden. Reposition the camera."};
}
export class RepCounter {
 constructor(config){this.config=config;this.lastCount=-Infinity;this.reset();}
 reset(){this.state='start';this.locked=null;this.smooth=null;this.lastValid=null;this.stableSince=null;this.cycleAt=null;}
 feed(sample,now){
  const c=this.config;
  if(!sample?.valid || (this.lastValid!==null && (now-this.lastValid>450 || now<this.lastValid)) || (this.locked&&sample.side&&sample.side!==this.locked)){
   this.reset();
   if(!sample?.valid) return {count:false,state:this.state,cue:sample?.cue||"Tracking lost. Return to start."};
  }
  this.lastValid=now;
  const vals=Array.isArray(sample.value)?sample.value:[sample.value];
  if(!vals.every(Number.isFinite)){this.reset();return {count:false,state:this.state,cue:"Tracking unclear."};}
  this.smooth=this.smooth&&this.smooth.length===vals.length?vals.map((v,i)=>this.smooth[i]*.25+v*.75):vals;
  const start=this.smooth.every(v=>c.direction===1?v<=c.start:v>=c.start);
  const end=this.smooth.every(v=>c.direction===1?v>=c.end:v<=c.end);
  if(this.state==='work'){if(start)this.cycleAt=null;else if(this.cycleAt===null)this.cycleAt=now;}
  const satisfied=this.state==='start'||this.state==='return'?start:end;
  if(!satisfied)this.stableSince=null;
  else if(this.stableSince===null)this.stableSince=now;
  let count=false;
  if(satisfied&&now-this.stableSince>=100){
   if(this.state==='start'){this.state='work';this.cycleAt=null;this.locked=sample.side||null;}
   else if(this.state==='work'){this.state='return';}
   else {
    if(this.cycleAt!==null&&now-this.cycleAt>=c.cycle && now-this.lastCount>=c.cycle){count=true;this.lastCount=now;}
    this.state='work';this.cycleAt=null;
   }
   this.stableSince=null;
  }
  return {count,state:this.state,value:this.smooth, cue:this.state==='start'?"Hold the starting position.":this.state==='work'?"Move to the working position.":"Return fully to the starting position."};
 }
}
