import {EXERCISES,DEFAULT_IDS} from './exercises.js';
export const KEY='repcam.pro.v3', LEGACY_KEY='repcam.v1';
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const nonneg=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
export const dayKey=(time=Date.now())=>{const d=new Date(time);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
export const fmt=s=>{s=Math.max(0,Math.floor(s||0));return (s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
export const defaultRoutine=()=>({id:'default',name:'My home workout',items:DEFAULT_IDS.map(id=>({id,target:null,weight:null,dumbbells:null,side:'auto'}))});
export const makeStore=()=>({version:3,profiles:['Me'],current:'Me',sessions:[],legacy:[],custom:[],favorites:[],routines:[defaultRoutine()],selectedRoutine:'default',settings:{weight:10,theme:'system',sound:true,voice:false,camera:'user',restLight:45,restModerate:70,restDemanding:95},draft:null});
export const catalog=store=>[...EXERCISES,...store.custom];
export const makeItem=(e,over={},settings={weight:10})=>{
 const target=over.target==null?null:clamp(Math.round(nonneg(over.target)),1,e.kind==='time'?3600:500);
 return {id:e.id,name:e.name,group:e.group,difficulty:e.difficulty,kind:e.kind,tracking:e.tracking||null,section:e.section||'main',equipment:e.equipment,
 target,defaultTarget:e.target,weight:e.equipment==='Dumbbells'?clamp(nonneg(over.weight??settings.weight),0,100):0,
 dumbbells:e.equipment==='Dumbbells'?([1,2].includes(over.dumbbells)?over.dumbbells:(e.id==='goblet'?1:2)):0,
 side:['left','right','auto'].includes(over.side)?over.side:'auto',reps:0,autoReps:0,adjustedReps:0,activeMs:0,status:'pending'};
};
export function createSession(store,routine,now,wall=Date.now()){
 const byId=new Map(catalog(store).map(e=>[e.id,e]));
 const items=routine.items.filter(x=>byId.has(x.id)).map(x=>makeItem(byId.get(x.id),x,store.settings));
 if(!items.length)throw Error('Add at least one exercise.');
 return {id:uid(),profile:store.current,routine:routine.name,startedAt:wall,checkpointAt:wall,endedAt:null,phase:'ready',pausedFrom:null,phaseAt:now,index:0,items,rests:[],rest:null,activeMs:0,restMs:0,pausedMs:0,pushTarget:null,completed:false};
}
export function tick(s,now,wall=Date.now()){
 if(!s||s.phase==='done')return;
 const delta=Math.max(0,now-s.phaseAt);
 if(s.phase==='active'){s.activeMs+=delta;s.items[s.index].activeMs+=delta;}
 else if(s.phase==='rest'){const used=Math.min(delta,Math.max(0,s.rest.goalMs-s.rest.actualMs));s.restMs+=used;s.rest.actualMs+=used;s.pausedMs+=delta-used;}
 else s.pausedMs+=delta;
 s.phaseAt=now;s.checkpointAt=wall;
 if(s.phase==='rest'&&s.rest.actualMs>=s.rest.goalMs)endRest(s,now,wall);
}
export function recover(s,now,wall=Date.now()){
 if(!s||s.phase==='done')return null;
 // The most recent checkpoint contains measured time. Time away is paused.
 s.pausedMs+=Math.max(0,wall-(s.checkpointAt||wall));
 if(s.phase!=='paused'){s.pausedFrom=s.phase;s.phase='paused';}
 s.phaseAt=now;s.checkpointAt=wall;return s;
}
export function targetFor(s,item=s.items[s.index]){
 if(item.target!=null)return item.target;
 if(item.kind==='time')return item.defaultTarget;
 if(item.id==='pushups'&&s.pushTarget===null)return null;
 return s.pushTarget!==null?s.pushTarget:item.defaultTarget;
}
export function startExercise(s,now,wall){if(s.phase!=='ready')return false;tick(s,now,wall);s.phase='active';s.items[s.index].status='active';return true;}
export function pause(s,now,wall){if(!['active','rest','ready'].includes(s.phase))return false;tick(s,now,wall);s.pausedFrom=s.phase;s.phase='paused';return true;}
export function resume(s,now,wall){if(s.phase!=='paused')return false;tick(s,now,wall);s.phase=s.pausedFrom||'ready';s.pausedFrom=null;return true;}
export function adjust(s,delta,auto=false){
 if(!s||(!['active','paused','ready'].includes(s.phase))||(s.phase==='paused'&&s.pausedFrom==='rest'))return false;
 const item=s.items[s.index];if(item.kind!=='reps'||!Number.isFinite(delta))return false;
 if(auto&&s.phase!=='active')return false;
 const before=item.reps;item.reps=clamp(before+Math.trunc(delta),0,9999);
 if(auto)item.autoReps+=item.reps-before;else item.adjustedReps+=item.reps-before;
 return item.reps!==before;
}
export function suggestRest(item,sessions=[],settings={},profile){
 const base=({Light:settings.restLight??45,Moderate:settings.restModerate??70,Demanding:settings.restDemanding??95})[item.difficulty]??70;
 const effort=item.kind==='reps'?clamp((item.reps-12)*1.25,-10,20):clamp((item.activeMs/1000-30)*.3,-8,20);
 const duration=item.kind==='reps'?clamp((item.activeMs/1000-35)*.2,-5,15):0;
 const matching=sessions.filter(s=>s.completed&&(!profile||s.profile===profile)).slice().sort((a,b)=>b.endedAt-a.endedAt).flatMap(s=>(s.rests||[]).filter(r=>r.afterId===item.id&&r.actualMs>=15000).map(r=>({r,item:s.items[r.afterIndex]}))).slice(0,5);
 let adaptation=0;
 if(matching.length>=2){
  const avg=matching.reduce((a,b)=>a+b.r.actualMs/1000,0)/matching.length;
  adaptation=clamp((avg-base)*.2,-15,15);
  if(item.kind==='reps'){
   const prior=matching.filter(x=>x.item?.kind==='reps').map(x=>x.item.reps);
   if(prior.length>=2&&item.reps<prior.reduce((a,b)=>a+b,0)/prior.length*.85)adaptation+=5;
  }
 }
 return clamp(Math.round((base+effort+duration+adaptation)/5)*5,30,120);
}
export function endRest(s,now,wall){
 if(s.phase!=='rest')return false;
 s.rests.push(s.rest);s.rest=null;s.index++;s.phase='ready';s.phaseAt=now;s.checkpointAt=wall??Date.now();return true;
}
export function skipRest(s,now,wall){if(s.phase==='paused'&&s.pausedFrom==='rest')resume(s,now,wall);if(s.phase!=='rest')return false;tick(s,now,wall);return s.phase==='rest'?endRest(s,now,wall):true;}
export function restControl(s,action,now,wall){
 if(!(s.phase==='rest'||s.phase==='paused'&&s.pausedFrom==='rest'))return false;
 tick(s,now,wall);if(!s.rest)return false;
 if(action==='add')s.rest.goalMs+=15000;
 else if(action==='restart')s.rest.goalMs=s.rest.actualMs+s.rest.suggestedSeconds*1000;
 else if(Number.isFinite(action))s.rest.goalMs=s.rest.actualMs+clamp(action,1,600)*1000;
 return true;
}
export function finishExercise(s,now,wall,sessions,settings,skip=false){
 if(!['active','ready','paused'].includes(s.phase)||s.phase==='paused'&&s.pausedFrom==='rest')return false;
 tick(s,now,wall);const item=s.items[s.index];
 item.targetUsed=targetFor(s,item);
 item.status=skip?'skipped':'completed';
 if(!skip&&item.id==='pushups'&&s.pushTarget===null&&item.reps>0)s.pushTarget=item.reps;
 if(s.index===s.items.length-1){s.phase='done';s.completed=true;s.endedAt=wall??Date.now();return true;}
 if(skip){s.index++;s.phase='ready';return true;}
 const seconds=suggestRest(item,sessions,settings,s.profile);
 s.rest={afterIndex:s.index,afterId:item.id,suggestedSeconds:seconds,goalMs:seconds*1000,actualMs:0};
 s.phase='rest';s.pausedFrom=null;return true;
}
export function finishEarly(s,now,wall){
 tick(s,now,wall);
 if(s.rest){s.rests.push(s.rest);s.rest=null;}
 const item=s.items[s.index];if(item?.status==='active'){item.targetUsed=targetFor(s,item);item.status='completed';}
 for(const i of s.items)if(i.status==='pending')i.status='skipped';
 s.phase='done';s.endedAt=wall??Date.now();s.completed=false;return s;
}
export const elapsed=s=>s.activeMs+s.restMs+s.pausedMs;
export const totalReps=s=>s.items.filter(x=>x.kind==='reps').reduce((a,b)=>a+b.reps,0);
export function stats(sessions){
 const completed=sessions.filter(s=>s.completed),items=sessions.flatMap(s=>s.items.filter(i=>i.status==='completed')),repItems=items.filter(i=>i.kind==='reps'),rests=sessions.flatMap(s=>s.rests||[]);
 const sum=(arr,fn)=>arr.reduce((a,b)=>a+fn(b),0), avg=(arr,fn)=>arr.length?sum(arr,fn)/arr.length:null;
 return {count:sessions.length,completed:completed.length,totalReps:sum(sessions,totalReps),avgTotal:avg(sessions,elapsed),avgActive:avg(items,i=>i.activeMs),avgRest:avg(rests,r=>r.actualMs),avgReps:avg(repItems,i=>i.reps),fastest:completed.length?Math.min(...completed.map(elapsed)):null,longest:completed.length?Math.max(...completed.map(elapsed)):null,active:sum(sessions,s=>s.activeMs),rest:sum(sessions,s=>s.restMs),paused:sum(sessions,s=>s.pausedMs)};
}
export function periodSessions(sessions,period,now=Date.now()){
 const d=new Date(now);d.setHours(0,0,0,0);
 if(period==='week')d.setDate(d.getDate()-((d.getDay()+6)%7));
 if(period==='month')d.setDate(1);
 return sessions.filter(s=>period==='all'||(s.startedAt>=+d&&s.startedAt<=now));
}
const safeName=x=>typeof x==='string'&&x.trim()&&x.length<=80&&!['__proto__','constructor','prototype'].includes(x);
export function importLegacy(data){
 const out=[];if(!data||typeof data.days!=='object'||data.days===null)throw Error('Invalid original data.');
 const known=new Set(EXERCISES.map(x=>x.id));
 for(const [day,raw] of Object.entries(data.days)){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!raw||typeof raw!=='object')continue;
  const keys=Object.keys(raw);const mapped=keys.length&&keys.every(k=>known.has(k))?{[data.players?.[0]||'Me']:raw}:raw;
  for(const [player,exs] of Object.entries(mapped)){
   if(!safeName(player)||!exs||typeof exs!=='object')continue;
   for(const [id,e] of Object.entries(exs))if(known.has(id)&&e&&typeof e==='object')out.push({day,player,id,reps:Math.floor(nonneg(e.reps)),sets:Math.floor(nonneg(e.sets))});
  }
 }
 return out;
}
export function mergeLegacy(store,rows){
 const map=new Map(store.legacy.map(r=>[JSON.stringify([r.day,r.player,r.id]),r]));
 for(const r of rows){const key=JSON.stringify([r.day,r.player,r.id]);const old=map.get(key);if(!old||r.reps>old.reps||r.sets>old.sets)map.set(key,{...r,reps:Math.max(r.reps,old?.reps||0),sets:Math.max(r.sets,old?.sets||0)});if(!store.profiles.includes(r.player))store.profiles.push(r.player);}
 store.legacy=[...map.values()];return store;
}
export function parseLegacyCSV(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('Unclosed CSV quotation.');row.push(cell);if(row.some(Boolean))rows.push(row);
 if(rows.shift()?.map(x=>x.trim().toLowerCase()).join(',')!=='date,player,exercise,reps,sets')throw Error('Expected original RepCam CSV header.');
 const aliases={'Back rows':'row','Dumbbell press':'press','Leg raises':'legraise','Calf raises':'calf','Back extensions':'backext','Squats':'squats','Dumbbell curls':'curl'};
 const byName=new Map(EXERCISES.map(e=>[e.name,e.id]));
 return rows.map(([day,player,name,reps,sets])=>({day,player,id:aliases[name]||byName.get(name),reps:Math.floor(nonneg(reps)),sets:Math.floor(nonneg(sets))})).filter(r=>r.id&&safeName(r.player)&&/^\d{4}-\d{2}-\d{2}$/.test(r.day));
}
export function validateBackup(x){
 if(x?.version!==3||!Array.isArray(x.sessions)||!Array.isArray(x.profiles)||!x.profiles.length||!x.profiles.every(safeName)||!x.profiles.includes(x.current)||!Array.isArray(x.routines)||!x.routines.length||!Array.isArray(x.custom)||!Array.isArray(x.legacy)||!Array.isArray(x.favorites)||!x.settings||typeof x.settings!=='object')throw Error('Invalid RepCam Pro backup format.');
 const number=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const item=i=>i&&safeName(i.id)&&safeName(i.name)&&['reps','time'].includes(i.kind)&&number(i.reps)&&number(i.activeMs)&&number(i.autoReps)&&typeof i.adjustedReps==='number'&&Number.isFinite(i.adjustedReps)&&number(i.weight)&&number(i.dumbbells)&&['pending','active','completed','skipped'].includes(i.status);
 const rest=r=>r&&number(r.actualMs)&&number(r.goalMs)&&number(r.suggestedSeconds)&&Number.isInteger(r.afterIndex)&&safeName(r.afterId);
 const session=s=>s&&safeName(s.id)&&safeName(s.profile)&&number(s.startedAt)&&number(s.activeMs)&&number(s.restMs)&&number(s.pausedMs)&&Array.isArray(s.items)&&s.items.length>0&&s.items.every(item)&&Array.isArray(s.rests)&&s.rests.every(rest)&&typeof s.completed==='boolean';
 if(!x.sessions.every(s=>session(s)&&s.phase==='done'&&number(s.endedAt))||x.draft&&(!session(x.draft)||!['ready','active','rest','paused'].includes(x.draft.phase)||!number(x.draft.checkpointAt)||!Number.isInteger(x.draft.index)||!x.draft.items[x.draft.index]||(x.draft.phase==='rest'||x.draft.pausedFrom==='rest')&&!rest(x.draft.rest)))throw Error('Invalid session records.');
 if(!x.custom.every(e=>e&&safeName(e.id)&&safeName(e.name)&&['reps','time'].includes(e.kind)&&number(e.target)&&['Bodyweight','Dumbbells'].includes(e.equipment)&&['Light','Moderate','Demanding'].includes(e.difficulty)&&!e.tracking)||!x.routines.every(r=>r&&safeName(r.id)&&safeName(r.name)&&Array.isArray(r.items)&&r.items.every(i=>i&&safeName(i.id)))||!x.legacy.every(r=>r&&safeName(r.player)&&safeName(r.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.day)&&number(r.reps)&&number(r.sets)))throw Error('Invalid exercises, routines or original records.');
 return {...makeStore(),...x,settings:{...makeStore().settings,...x.settings}};
}
