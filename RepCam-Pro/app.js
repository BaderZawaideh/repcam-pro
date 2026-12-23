import {EXERCISES,GROUPS} from './exercises.js';
import {KEY,LEGACY_KEY,uid,clamp,nonneg,dayKey,fmt,makeStore,defaultRoutine,catalog,createSession,tick,recover,targetFor,startExercise,pause,resume,adjust,finishExercise,finishEarly,skipRest,restControl,elapsed,totalReps,stats,periodSessions,importLegacy,mergeLegacy,parseLegacyCSV,validateBackup} from './core.js';
import {Camera} from './camera.js';
const $=id=>document.getElementById(id), now=()=>performance.now(), wall=()=>Date.now();
const E=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const show=(id,on)=>$(id).hidden=!on;
const val=(id,value)=>{if(document.activeElement!==$(id))$(id).value=value??'';};
const msg=(text,err=false)=>{const box=$('global-message');box.textContent=text;box.classList.toggle('err',err);box.hidden=!text;};
const strTime=n=>n==null?'—':fmt(n/1000);
const dateLabel=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const safeName=s=>s&&s.trim()&&!['__proto__','prototype','constructor'].includes(s);
let store=makeStore(),storageOK=true,lastSavedRaw=null,conflict=false;
try{
 const raw=localStorage.getItem(KEY);lastSavedRaw=raw;
 if(raw){try{store=validateBackup(JSON.parse(raw));}catch(e){localStorage.setItem(KEY+'.corrupt.'+Date.now(),raw);msg('Previous Pro data was invalid. A raw copy was preserved locally; import a valid backup to recover.',true);}}
 const legacy=localStorage.getItem(LEGACY_KEY);
 if(legacy){try{mergeLegacy(store,importLegacy(JSON.parse(legacy)));}catch(e){msg('Original data could not be read. Use the original app CSV export.',true);}}
}catch(e){storageOK=false;msg('Browser storage is unavailable. Export a backup before closing this page.',true);}
let session=recover(store.draft,now(),wall()),page='workout',summarySession=null,camOn=false,audio=null,targetAnnounced=false,previousPhase=null;
const appStore=()=>{store.draft=session;return store;};
function save(){
 appStore();try{
 if(conflict||localStorage.getItem(KEY)!==lastSavedRaw){conflict=true;storageOK=false;msg('Another RepCam tab changed the saved data. This tab will not overwrite it. Export this tab’s JSON backup, close other RepCam tabs, then reload and import it.',true);return;}
 const nextRaw=JSON.stringify(store);localStorage.setItem(KEY,nextRaw);lastSavedRaw=nextRaw;if(!storageOK){storageOK=true;msg('Local saving is available again.');}}catch(e){storageOK=false;msg('Could not save locally. Export a JSON backup before closing.',true);}
}
const getRoutine=()=>store.routines.find(r=>r.id===store.selectedRoutine)||store.routines[0];
const getEx=id=>catalog(store).find(e=>e.id===id);
const personal=()=>store.sessions.filter(s=>s.profile===store.current);
const cur=()=>session?.items[session.index];
const isRest=()=>session&&(session.phase==='rest'||session.phase==='paused'&&session.pausedFrom==='rest');
const isPaused=()=>session?.phase==='paused';
const currentActive=()=>session?.phase==='active'&&page==='workout'&&!document.hidden;
const camera=new Camera($('video'),$('overlay'),{
 status:t=>{$('camera-status').textContent=t;if(camera.running){show('camera-empty',false);$('camera-toggle').textContent='Disable camera';}},
 error:t=>{camOn=false;show('camera-empty',true);$('camera-toggle').textContent='Enable camera';$('camera-status').textContent=t;msg(t,true);},
 isActive:currentActive,rep:()=>{if(adjust(session,1,true)){save();sound();renderCounter();}}
});
function stopCamera(){camera.stop();camOn=false;show('camera-empty',true);$('camera-toggle').textContent='Enable camera';$('camera-status').textContent='Manual mode';$('camera-stage').classList.remove('expanded');}
function resetCamera(){camera.setItem(cur());targetAnnounced=false;}
function unlockAudio(){try{if(store.settings.sound){audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}}catch{}}
function sound(high=false){
 if(!store.settings.sound||!audio||audio.state!=='running')return;
 try{const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=high?660:880;g.gain.setValueAtTime(.07,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.14);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.15);}catch{}
}
function voice(t){if(store.settings.voice&&window.speechSynthesis)try{const u=new SpeechSynthesisUtterance(t);const local=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith('en'));if(!local)return;u.voice=local;speechSynthesis.cancel();speechSynthesis.speak(u);}catch{}}
function setTheme(){const theme=store.settings.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):store.settings.theme;document.documentElement.dataset.theme=theme==='light'?'light':'dark';$('theme').textContent=theme==='dark'?'☼':'☾';}
function selectOptions(el,items,current){el.replaceChildren();for(const [value,label] of items){const op=E('option','',label);op.value=value;el.append(op);}el.value=current??'';}
function renderProfiles(){selectOptions($('profile'),store.profiles.map(p=>[p,p]),store.current);$('profile').disabled=!!session;}
function go(next){
 if(!['workout','routine','library','progress','settings'].includes(next))next='workout';
 if(page==='workout'&&next!=='workout'&&session){if(session.phase!=='paused'&&session.phase!=='done')pause(session,now(),wall());stopCamera();save();}
 page=next;for(const p of ['workout','routine','library','progress','settings'])show('page-'+p,p===page);
 document.querySelectorAll('.nav').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false');});
 $('page-title').textContent=({workout:'Workout',routine:'Routines',library:'Exercises',progress:'Progress',settings:'Settings & data'})[page];
 if(page==='workout')renderWorkout();else if(page==='routine')renderRoutine();else if(page==='library')renderLibrary();else if(page==='progress')renderProgress();else renderSettings();
 window.scrollTo({top:0,behavior:'instant'});
}
function btn(label,fn,cls='secondary',title){const b=E('button',cls,label);b.type='button';if(title){b.title=title;b.setAttribute('aria-label',title);}b.onclick=fn;return b;}
const symbols={Chest:'↗',Back:'↔',Legs:'⌁',Shoulders:'↑',Arms:'⌒',Core:'◇',Mobility:'≈'};
function metric(container,label,value){const d=E('div','metric');d.append(E('span','',label),E('strong','',value));container.append(d);}
function previewCard(ex,item){
 const d=E('article','exercise-card'),top=E('div','top');top.append(E('span','card-symbol',symbols[ex.group]||'•'),E('span','chip',ex.difficulty));d.append(top,E('h3','',ex.name),E('p','',ex.group+' · '+ex.equipment),E('p','',item.target!=null?item.target+(ex.kind==='time'?' sec':' reps'):ex.kind==='time'?ex.target+' sec':ex.id==='pushups'?'Open target · baseline':'Auto · push-up target'));
 return d;
}
function renderHome(){
 const r=getRoutine();$('home-routine-name').textContent=r.name+' · '+r.items.length+' exercises · one pass';
 const preview=$('routine-preview');preview.replaceChildren();
 for(const i of r.items){const ex=getEx(i.id);if(ex)preview.append(previewCard(ex,i));}
 if(!r.items.length)preview.append(E('p','muted','Your routine is empty. Add exercises from the library.'));
 $('start-workout').disabled=!r.items.length;
 const c=$('home-stats');c.replaceChildren();const st=stats(personal());metric(c,'Saved sessions',st.count);metric(c,'Total session reps',st.totalReps);metric(c,'Avg. elapsed',strTime(st.avgTotal));metric(c,'Avg. exercise time',strTime(st.avgActive));
}
function renderWorkout(){
 show('workout-home',!session&&!summarySession);show('workout-live',!!session);show('summary',!session&&!!summarySession);
 show('live-pill',!!session);renderProfiles();
 if(session)renderLive();else if(summarySession)renderSummary();else renderHome();
}
function renderCounter(){
 if(!session)return;
 const i=cur(),target=targetFor(session,i);
 const time=i.kind==='time';
 $('count-value').setAttribute('aria-live',time?'off':'polite');const rendered=String(time?fmt(i.activeMs/1000):i.reps);if($('count-value').textContent!==rendered)$('count-value').textContent=rendered;
 $('count-unit').textContent=time?'ACTIVE HOLD / TIME':'REPS COMPLETED';
 $('target-message').textContent=target===null?'Do your comfortable set; this becomes your baseline.':(time?'Target '+fmt(target):'Target '+target+' reps')+((time?i.activeMs/1000:i.reps)>=target?' · Target reached':'');
 $('camera-live-count').textContent=time?fmt(i.activeMs/1000):i.reps+' reps';
 show('count-buttons',!time);
 if(session.phase==='active'&&target!=null&&(time?i.activeMs/1000:i.reps)>=target&&!targetAnnounced){targetAnnounced=true;sound(true);voice('Target reached. Finish when ready.');}
}
function renderLive(){
 const s=session,i=cur(),ex=getEx(i.id)||i,rest=isRest(),paused=isPaused();
 if(camera.item!==i)resetCamera();
 $('session-label').textContent=s.routine+' · '+(rest?'REST':paused?'PAUSED':s.phase==='ready'?'PREPARE':'IN PROGRESS');
 $('current-name').textContent=rest?'Recovery time':i.name;
 const next=s.items[s.index+1];
 $('current-details').textContent=rest?'Next: '+(next?.name||'Finish'):i.group+' · '+i.difficulty+' · '+(i.dumbbells?i.dumbbells+' × '+i.weight+' kg':i.equipment);
 $('progress-text').textContent=(s.index+1)+' / '+s.items.length+' exercises';
 $('progress-fill').style.width=((s.index+(rest?1:0))/s.items.length*100)+'%';
 show('exercise-controls',!rest);show('rest-controls',!!rest);
 $('position').textContent=ex.camera||'Manual tracking.';
 $('target-muscles').textContent=ex.muscles||i.group;
 $('form-guide').textContent=ex.form||'Follow your chosen movement at a controlled, comfortable pace.';
 $('exercise-instructions').textContent=ex.instructions||'';
 $('phase-label').textContent=paused?'PAUSED':s.phase==='ready'?'READY':'ACTIVE';
 $('track-label').textContent=i.tracking?(i.kind==='time'?'Pose feedback':'Camera capable'):'Manual tracking';
 val('active-target',i.target);$('active-target').max=i.kind==='time'?3600:500;
 val('active-weight',i.weight);val('active-dumbbells',i.dumbbells||1);val('active-side',i.side);
 show('weight-controls',i.equipment==='Dumbbells');show('begin-exercise',s.phase==='ready'||paused&&!rest);$('begin-exercise').textContent=paused?'Resume workout':'Start exercise';
 show('finish-exercise',s.phase==='active'||paused&&s.pausedFrom==='active');show('pause-exercise',s.phase==='active');show('skip-exercise',!rest);
 $('rest-pause').textContent=paused?'Resume':'Pause';
 $('rest-reason').textContent=s.rest?'Suggested '+s.rest.suggestedSeconds+' sec based on exercise effort and past intervals. Adjust any time.':'';
 $('camera-toggle').disabled=false;
 renderCounter();renderSequence();renderClocks();
}
function renderSequence(){
 const c=$('sequence');c.replaceChildren();
 for(const [index,i] of session.items.entries()){
  const d=E('div','sequence-row '+(index===session.index?'current ': '')+i.status);d.append(E('span','num',i.status==='completed'?'✓':i.status==='skipped'?'–':index+1));
  const n=E('div','sequence-name');n.append(E('strong','',i.name),E('small','',i.status==='completed'? (i.kind==='time'?fmt(i.activeMs/1000):i.reps+' reps')+' · completed':i.status==='skipped'?'Skipped':i.kind==='time'?'Target '+fmt(targetFor(session,i)):targetFor(session,i)==null?'Baseline push-ups':i.target==null&&session.pushTarget==null&&session.items.slice(0,index).some(x=>x.id==='pushups'&&x.status!=='skipped'&&x.status!=='completed')?'Auto · awaiting push-up baseline':'Target '+targetFor(session,i)+' reps'));d.append(n);
  if(index===session.index)d.append(E('span','chip',isRest()?'Rest after':isPaused()?'Paused':session.phase==='ready'?'Ready':'Active'));
  else if(index===session.index+1)d.append(E('span','chip','Up next'));c.append(d);
 }
}
function renderClocks(){
 if(!session)return;
 $('live-timer').textContent=fmt(elapsed(session)/1000);$('active-time').textContent=fmt(session.activeMs/1000);$('rest-time').textContent=fmt(session.restMs/1000);$('paused-time').textContent=fmt(session.pausedMs/1000);
 if(session.rest){const r=session.rest,remain=Math.max(0,r.goalMs-r.actualMs);$('rest-count').textContent=fmt(Math.ceil(remain/1000));$('rest-ring').style.setProperty('--pct',(r.goalMs?remain/r.goalMs*100:0)+'%');}
 renderCounter();
}
function stepClock(){
 if(!session)return;
 const phase=session.phase,idx=session.index;tick(session,now(),wall());
 if(phase==='rest'&&session.phase==='ready'){sound(true);voice('Rest finished. Prepare for '+cur().name);resetCamera();save();if(page==='workout')renderLive();}
 else if(idx!==session.index){resetCamera();renderLive();}
 renderClocks();
}
function commitSession(){
 const s=session;if(!s)return;session=null;store.sessions.push(s);summarySession=s;stopCamera();save();renderWorkout();sound(true);voice('Workout saved.');
}
function finishCurrent(skip=false){
 if(!session)return;const oldIdx=session.index;
 if(!skip&&(session.phase==='ready'||session.phase==='paused'&&session.pausedFrom==='ready')){msg('Start the exercise before completing it.',true);return;}
 if(finishExercise(session,now(),wall(),store.sessions,store.settings,skip)){
  camera.reset();targetAnnounced=false;if(session.phase==='done'){commitSession();return;}
  if(oldIdx!==session.index)resetCamera();save();renderLive();
  if(session.phase==='rest')voice('Rest for '+session.rest.suggestedSeconds+' seconds.');
 }
}
function table(headers,rows){const wrap=E('div','table-wrap'),t=E('table'),head=E('thead'),tr=E('tr');headers.forEach(h=>{const th=E('th','',h);th.scope='col';tr.append(th);});head.append(tr);t.append(head);const b=E('tbody');for(const row of rows){const line=E('tr');row.forEach(c=>line.append(E('td','',c)));b.append(line);}t.append(b);wrap.append(t);return wrap;}
function detailTable(s){
 return table(['Exercise','Result','Target','Active','Weight','Auto / adjust','Status'],s.items.map(i=>[i.name,i.kind==='time'?fmt(i.activeMs/1000):i.reps+' reps',i.targetUsed==null?'—':i.kind==='time'?fmt(i.targetUsed):i.targetUsed,fmt(i.activeMs/1000),i.dumbbells?i.dumbbells+' × '+i.weight+' kg':'—',i.kind==='reps'?i.autoReps+' / '+(i.adjustedReps>=0?'+':'')+i.adjustedReps:'—',i.status]));
}
function renderSummary(){
 const s=summarySession,c=$('summary');c.replaceChildren();
 const hero=E('div','summary-hero');hero.append(E('span','eyebrow','SESSION SAVED'),E('h2','',s.completed?'Workout complete!':'Session saved'),E('p','',s.routine+' · '+dateLabel(s.endedAt)+' · '+s.items.filter(i=>i.status==='completed').length+' of '+s.items.length+' completed'));
 const actions=E('div','actions');actions.append(btn('Back to workout',()=>{summarySession=null;renderWorkout();},'primary'),btn('View progress',()=>go('progress')));hero.append(actions);c.append(hero);
 const metrics=E('div','metrics');metric(metrics,'Elapsed',strTime(elapsed(s)));metric(metrics,'Active',strTime(s.activeMs));metric(metrics,'Rest',strTime(s.restMs));metric(metrics,'Paused / setup',strTime(s.pausedMs));metric(metrics,'Total reps',totalReps(s));metric(metrics,'Push-up baseline',s.pushTarget??'—');c.append(metrics);
 const prior=personal().filter(x=>x.id!==s.id&&x.startedAt<=s.startedAt).sort((a,b)=>b.startedAt-a.startedAt)[0];
 const p=E('div','panel');p.append(E('h2','','Session breakdown'),detailTable(s));
 if(s.rests.length)p.append(E('h3','','Rest intervals'),table(['After','Suggested','Actual'],s.rests.map(r=>[s.items[r.afterIndex]?.name||r.afterId,r.suggestedSeconds+' sec',fmt(r.actualMs/1000)])));
 p.append(E('h3','','Compared with previous session'),E('p','muted',prior?('Reps: '+signed(totalReps(s)-totalReps(prior))+' · elapsed: '+signed(Math.round((elapsed(s)-elapsed(prior))/1000))+' s · active: '+signed(Math.round((s.activeMs-prior.activeMs)/1000))+' s. Different routines may not be directly comparable.'):'This is your first detailed workout. No prior session timing is available.'));c.append(p);
}
const signed=x=>x>0?'+'+x:String(x);
function renderRoutine(){
 const r=getRoutine();selectOptions($('routine-select'),store.routines.map(r=>[r.id,r.name]),r.id);val('routine-name',r.name);$('delete-routine').disabled=store.routines.length===1;
 const c=$('routine-list');c.replaceChildren();
 for(const [index,item] of r.items.entries()){
  const ex=getEx(item.id);if(!ex)continue;
  const row=E('div','sequence-row');row.append(E('div','num',index+1));const name=E('div','sequence-name');name.append(E('strong','',ex.name),E('small','',ex.group+' · '+(ex.section==='main'?'Main':ex.section==='warmup'?'Warm-up':'Cooldown')+' · '+(ex.kind==='time'?'seconds':'reps')));row.append(name);
  const controls=E('div','row-actions');const target=E('input');target.type='number';target.min='1';target.max=ex.kind==='time'?3600:500;target.placeholder='Auto';target.value=item.target??'';target.setAttribute('aria-label',ex.name+' target');target.onchange=()=>{item.target=target.value?clamp(Math.round(nonneg(target.value)),1,Number(target.max)):null;target.value=item.target??'';save();};controls.append(target);
  if(ex.equipment==='Dumbbells'){
   const w=E('input');w.type='number';w.min='0';w.max='100';w.step='.1';w.placeholder='kg each';w.value=item.weight??'';w.setAttribute('aria-label',ex.name+' dumbbell weight each');w.onchange=()=>{item.weight=w.value?clamp(nonneg(w.value),0,100):null;save();};
   const count=E('select');count.setAttribute('aria-label',ex.name+' dumbbell count');selectOptions(count,[['','Default'],['1','1 dumbbell'],['2','2 dumbbells']],String(item.dumbbells??''));count.onchange=()=>{item.dumbbells=count.value?Number(count.value):null;save();};
   const side=E('select');side.setAttribute('aria-label',ex.name+' working side');selectOptions(side,[['auto','Auto side'],['left','Left'],['right','Right']],item.side||'auto');side.onchange=()=>{item.side=side.value;save();};controls.append(w,count,side);
  }
  const up=btn('↑',()=>move(index,-1),'small','Move '+ex.name+' up');up.disabled=index===0;
  const down=btn('↓',()=>move(index,1),'small','Move '+ex.name+' down');down.disabled=index===r.items.length-1;
  controls.append(up,down,btn('×',()=>{r.items.splice(index,1);save();renderRoutine();},'small danger','Remove '+ex.name));row.append(controls);c.append(row);
 }
 if(!r.items.length)c.append(E('p','muted','No exercises yet. Add one from the library.'));
 function move(i,d){[r.items[i],r.items[i+d]]=[r.items[i+d],r.items[i]];save();renderRoutine();}
}
function renderLibrary(){
 const q=$('search').value.trim().toLowerCase(),group=$('group-filter').value,diff=$('difficulty-filter').value,eq=$('equipment-filter').value,section=$('section-filter').value,fav=$('favorites-filter').checked;
 const c=$('library-grid');c.replaceChildren();
 for(const ex of catalog(store).filter(e=> (!q||(e.name+' '+e.group+' '+e.instructions).toLowerCase().includes(q))&&(!group||e.group===group)&&(!diff||e.difficulty===diff)&&(!eq||e.equipment===eq)&&(!section||e.section===section)&&(!fav||store.favorites.includes(e.id)))){
  const card=E('article','exercise-card'),top=E('div','top');top.append(E('span','card-symbol',symbols[ex.group]||'•'),btn(store.favorites.includes(ex.id)?'★':'☆',()=>{store.favorites=store.favorites.includes(ex.id)?store.favorites.filter(x=>x!==ex.id):[...store.favorites,ex.id];save();renderLibrary();},'small', 'Toggle favorite '+ex.name));
  card.append(top,E('h3','',ex.name),E('p','',ex.group+' · '+ex.difficulty+' · '+ex.equipment));
  const chips=E('div','row');chips.append(E('span','chip '+(ex.tracking?'supported':''),ex.tracking?(ex.kind==='time'?'Pose cues':'Camera reps'):'Manual'),E('span','chip',ex.kind==='time'?ex.target+' sec':'Reps'));card.append(chips);
  const details=E('details');details.append(E('summary','','Instructions & form'),E('p','','Target muscles: '+(ex.muscles||ex.group)),E('p','',ex.instructions),E('p','',ex.form),E('p','',ex.camera));card.append(details);
  const a=E('div','actions');a.append(btn('+ Add to routine',()=>{getRoutine().items.push({id:ex.id,target:null,weight:null,dumbbells:null,side:'auto'});save();msg(ex.name+' added to '+getRoutine().name+'.');},'primary small'));
 const quick=btn('Quick set',()=>{if(session){msg('Finish or save your current session before starting a quick set.',true);return;}unlockAudio();session=createSession(store,{name:'Quick set · '+ex.name,items:[{id:ex.id,target:null,side:'auto'}]},now(),wall());summarySession=null;resetCamera();save();go('workout');},'small');a.append(quick);card.append(a);c.append(card);
 }
 if(!c.childElementCount)c.append(E('p','muted','No matching exercises.'));
}
function renderProgress(){
 const previousFilter=$('leaderboard-exercise').value;
 selectOptions($('leaderboard-exercise'),[['','All rep exercises'],...catalog(store).filter(e=>e.kind==='reps').map(e=>[e.id,e.name])],previousFilter);
 const sessions=periodSessions(personal(),$('period').value).sort((a,b)=>b.startedAt-a.startedAt);
 const st=stats(sessions),m=$('progress-stats');m.replaceChildren();metric(m,'Sessions',st.count);metric(m,'Completed routines',st.completed);metric(m,'Total reps',st.totalReps);metric(m,'Avg. elapsed',strTime(st.avgTotal));metric(m,'Avg. active / exercise',strTime(st.avgActive));metric(m,'Avg. rest interval',strTime(st.avgRest));metric(m,'Avg. reps / rep exercise',st.avgReps==null?'—':st.avgReps.toFixed(1));metric(m,'Fastest completed',strTime(st.fastest));metric(m,'Longest completed',strTime(st.longest));metric(m,'Total active',strTime(st.active));
 const trend=$('trend');trend.replaceChildren();
 if(!sessions.length)trend.append(E('p','muted','Complete a session to see your trend.'));
 else {
  const max=Math.max(1,...sessions.slice(0,14).map(elapsed)),leg=E('div','legend');
  for(const [key,label] of [['active','Active'],['rest','Rest'],['paused','Paused / setup']]){const t=E('span');t.append(E('i','bar-'+key),document.createTextNode(label));leg.append(t);}trend.append(leg);
  for(const s of sessions.slice(0,14).reverse()){const r=E('div','trend-row'),bar=E('div','trend-bar');r.append(E('span','',dayKey(s.startedAt)));for(const k of ['active','rest','paused']){const x=E('div','bar-'+k);x.style.width=s[k+'Ms']/max*100+'%';x.title=k+' '+strTime(s[k+'Ms']);bar.append(x);}r.append(bar,E('span','',strTime(elapsed(s))));trend.append(r);}
 }
 const repTrend=$('rep-trend');repTrend.replaceChildren();
 if(!sessions.length)repTrend.append(E('p','muted','No sessions to compare.'));
 else {const max=Math.max(1,...sessions.slice(0,14).map(totalReps));for(const s of sessions.slice(0,14).reverse()){const row=E('div','trend-row'),bar=E('div','trend-bar'),fill=E('div','bar-active');fill.style.width=totalReps(s)/max*100+'%';bar.append(fill);row.append(E('span','',dayKey(s.startedAt)),bar,E('span','',totalReps(s)+' reps'));repTrend.append(row);}}
 const records=new Map();for(const i of personal().flatMap(s=>s.items).filter(i=>i.status==='completed')){const value=i.kind==='reps'?i.reps:i.activeMs/1000;const prev=records.get(i.id);if(!prev||value>prev.value)records.set(i.id,{name:i.name,value,kind:i.kind,weight:i.dumbbells?i.dumbbells+' × '+i.weight+' kg':'—'});}
 $('records').replaceChildren(records.size?table(['Exercise','Best (all time)','Weight in that set'],[...records.values()].map(r=>[r.name,r.kind==='reps'?r.value+' reps':fmt(r.value),r.weight])):E('p','muted','No recorded exercises yet.'));
 const hist=$('history');hist.replaceChildren();
 for(const s of sessions){const d=E('details','history-item'),total=totalReps(s);d.append(E('summary','',dateLabel(s.startedAt)+' · '+s.routine+' · '+total+' reps · '+strTime(elapsed(s))+' · '+(s.completed?'Complete':'Ended early')),E('p','muted','Active '+strTime(s.activeMs)+' · Rest '+strTime(s.restMs)+' · Paused/setup '+strTime(s.pausedMs)),detailTable(s));if(s.rests.length)d.append(table(['After','Suggested','Actual'],s.rests.map(r=>[s.items[r.afterIndex]?.name||r.afterId,r.suggestedSeconds+' sec',strTime(r.actualMs)])));hist.append(d);}
 if(!sessions.length)hist.append(E('p','muted','No sessions in this period.'));
 const legacy=store.legacy.filter(r=>r.player===store.current).sort((a,b)=>b.day.localeCompare(a.day));
 $('legacy-history').replaceChildren(legacy.length?table(['Date','Exercise','Reps','Sets'],legacy.map(r=>[r.day,getEx(r.id)?.name||r.id,r.reps,r.sets])):E('p','muted','No original totals imported.'));
 const exerciseFilter=$('leaderboard-exercise').value;
 const filterPeriods=rows=>periodSessions(rows,$('period').value);
 const oldPeriod=filterPeriods(store.legacy.map(r=>({...r,startedAt:new Date(r.day+'T00:00:00').getTime()})));
 const selectedPeriod=filterPeriods(store.sessions);
 const all=store.profiles.map(p=>[p,selectedPeriod.filter(s=>s.profile===p).flatMap(s=>s.items).filter(i=>i.kind==='reps'&&(!exerciseFilter||i.id===exerciseFilter)).reduce((a,i)=>a+i.reps,0)+oldPeriod.filter(r=>r.player===p&&(!exerciseFilter||r.id===exerciseFilter)).reduce((a,r)=>a+r.reps,0)]).sort((a,b)=>b[1]-a[1]);
 $('leaderboard').replaceChildren(table(['Profile','Total reps'],all));
}
function renderSettings(){
 val('setting-weight',store.settings.weight);val('setting-theme',store.settings.theme);val('rest-light',store.settings.restLight);val('rest-moderate',store.settings.restModerate);val('rest-demanding',store.settings.restDemanding);$('setting-sound').checked=store.settings.sound;$('setting-voice').checked=store.settings.voice;
}
function download(filename,data,type){const a=E('a');a.download=filename;a.href=URL.createObjectURL(new Blob([data],{type}));document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);}
const csvCell=value=>'"'+String(value??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
function exportCSV(){
 const rows=[['record_type','session_id','profile','date','routine','exercise','unit','reps','automatic_reps','manual_adjustment','target','kg_each','dumbbells','exercise_active_seconds','rest_after_seconds','session_elapsed_seconds','session_active_seconds','session_rest_seconds','session_paused_seconds','status','original_sets']];
 for(const s of store.sessions)for(const [index,i] of s.items.entries())rows.push(['session',s.id,s.profile,new Date(s.startedAt).toISOString(),s.routine,i.name,i.kind,i.kind==='reps'?i.reps:'',i.kind==='reps'?i.autoReps:'',i.kind==='reps'?i.adjustedReps:'',i.targetUsed??'',i.weight,i.dumbbells,(i.activeMs/1000).toFixed(2),s.rests.filter(r=>r.afterIndex===index).reduce((a,r)=>a+r.actualMs/1000,0).toFixed(2),(elapsed(s)/1000).toFixed(2),(s.activeMs/1000).toFixed(2),(s.restMs/1000).toFixed(2),(s.pausedMs/1000).toFixed(2),i.status,'']);
 for(const r of store.legacy)rows.push(['original','',r.player,r.day,'',getEx(r.id)?.name||r.id,'reps',r.reps,'','','','','','','','','','','','original',r.sets]);
 download('repcam-workouts-'+dayKey()+'.csv',rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv');
}
function mergeBackup(b){
 const existing=new Set(store.sessions.map(s=>s.id));for(const s of b.sessions)if(!existing.has(s.id)){store.sessions.push(s);existing.add(s.id);}
 for(const p of b.profiles)if(!store.profiles.includes(p))store.profiles.push(p);
 mergeLegacy(store,b.legacy);
 for(const e of b.custom)if(!getEx(e.id))store.custom.push(e);
 for(const r of b.routines){
  const old=store.routines.find(x=>x.id===r.id);
  if(!old)store.routines.push(r);else if(JSON.stringify(old)!==JSON.stringify(r))store.routines.push({...r,id:uid(),name:(r.name+' (imported)').slice(0,80)});
 }
 store.favorites=[...new Set([...store.favorites,...b.favorites])];
 if(!session&&b.draft){session=recover(b.draft,now(),wall());resetCamera();}
 store.settings=b.settings;setTheme();renderProfiles();save();
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
document.querySelector('.brand').onclick=e=>{e.preventDefault();go('workout');};
$('theme').onclick=()=>{store.settings.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';setTheme();save();if(page==='settings')renderSettings();};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(store.settings.theme==='system')setTheme();});
$('profile').onchange=()=>{if(session)return;store.current=$('profile').value;summarySession=null;save();go(page);};
$('start-workout').onclick=()=>{unlockAudio();try{session=createSession(store,getRoutine(),now(),wall());summarySession=null;resetCamera();save();renderWorkout();}catch(e){msg(e.message,true);}};
$('begin-exercise').onclick=()=>{unlockAudio();if(isPaused())resume(session,now(),wall());else startExercise(session,now(),wall());camera.reset();save();renderLive();};
$('pause-exercise').onclick=()=>{pause(session,now(),wall());camera.reset();save();renderLive();};
$('finish-exercise').onclick=()=>finishCurrent();
$('skip-exercise').onclick=()=>{if(confirm('Skip this exercise and move to the next? Any recorded reps remain visible in the session.'))finishCurrent(true);};
$('finish-early').onclick=()=>{if(confirm('End the workout and save recorded activity? Unfinished exercises will be marked skipped.')){finishEarly(session,now(),wall());commitSession();}};
$('plus').onclick=()=>{unlockAudio();if(session.phase==='ready'){startExercise(session,now(),wall());renderLive();}if(adjust(session,1)){save();renderCounter();sound();}};
$('minus').onclick=()=>{if(adjust(session,-1)){save();renderCounter();}};
$('active-target').onchange=()=>{const i=cur();i.target=$('active-target').value?clamp(Math.round(nonneg($('active-target').value)),1,i.kind==='time'?3600:500):null;targetAnnounced=false;save();renderLive();};
$('target-auto').onclick=()=>{cur().target=null;targetAnnounced=false;save();renderLive();};
for(const [id,key] of [['active-weight','weight'],['active-dumbbells','dumbbells'],['active-side','side']])$(id).onchange=()=>{cur()[key]=key==='side'?$(id).value:key==='weight'?clamp(nonneg($(id).value),0,100):Number($(id).value);resetCamera();save();renderLive();};
$('rest-pause').onclick=()=>{unlockAudio();if(isPaused())resume(session,now(),wall());else pause(session,now(),wall());save();renderLive();};
$('rest-add').onclick=()=>{restControl(session,'add',now(),wall());save();renderLive();};
$('rest-restart').onclick=()=>{restControl(session,'restart',now(),wall());save();renderLive();};
$('rest-set').onclick=()=>{restControl(session,clamp(nonneg($('rest-override').value),1,600),now(),wall());save();renderLive();};
$('rest-skip').onclick=()=>{skipRest(session,now(),wall());resetCamera();save();renderLive();};
$('camera-toggle').onclick=async()=>{unlockAudio();if(camOn){stopCamera();return;}camOn=true;resetCamera();$('camera-toggle').textContent='Cancel camera';await camera.start($('facing').value);if(camera.running){show('camera-empty',false);$('camera-toggle').textContent='Disable camera';}else if(!camOn){$('camera-toggle').textContent='Enable camera';}};
$('facing').onchange=()=>{store.settings.camera=$('facing').value;save();if(camOn){stopCamera();$('camera-toggle').click();}};
$('mirror').onclick=()=>{const on=$('camera-stage').classList.toggle('mirrored');$('mirror').setAttribute('aria-pressed',String(on));};
$('fullscreen').onclick=()=>{$('camera-stage').classList.toggle('expanded');};document.addEventListener('keydown',e=>{if(e.key==='Escape')$('camera-stage').classList.remove('expanded');});
$('routine-select').onchange=()=>{store.selectedRoutine=$('routine-select').value;save();renderRoutine();};
$('save-name').onclick=()=>{const n=$('routine-name').value.trim();if(!safeName(n)){msg('Enter a valid routine name.',true);return;}getRoutine().name=n;save();renderRoutine();};
$('new-routine').onclick=()=>{const r={id:uid(),name:'New routine',items:[{id:'pushups',target:null,weight:null,dumbbells:null,side:'auto'}]};store.routines.push(r);store.selectedRoutine=r.id;save();renderRoutine();};
$('copy-routine').onclick=()=>{const source=getRoutine(),r=JSON.parse(JSON.stringify(source));r.id=uid();r.name=(r.name+' copy').slice(0,80);store.routines.push(r);store.selectedRoutine=r.id;save();renderRoutine();};
$('delete-routine').onclick=()=>{if(store.routines.length>1&&confirm('Delete this routine? Your workout history will be preserved.')){store.routines=store.routines.filter(r=>r.id!==getRoutine().id);store.selectedRoutine=store.routines[0].id;save();renderRoutine();}};
for(const id of ['search','group-filter','difficulty-filter','equipment-filter','section-filter','favorites-filter'])$(id).addEventListener(id==='search'?'input':'change',renderLibrary);
$('custom-toggle').onclick=()=>show('custom-form',$('custom-form').hidden);
$('custom-form').onsubmit=e=>{e.preventDefault();const name=$('custom-name').value.trim();if(!safeName(name)){msg('Enter a valid exercise name.',true);return;}
 const ex={id:'custom-'+uid(),name,group:$('custom-group').value,difficulty:$('custom-difficulty').value,equipment:$('custom-equipment').value,kind:$('custom-kind').value,target:clamp(Math.round(nonneg($('custom-target').value)),1,500),tracking:null,camera:'Manual mode. No automatic rep tracking for custom exercises.',instructions:$('custom-instructions').value,form:$('custom-formnotes').value,section:'main'};store.custom.push(ex);save();$('custom-form').reset();show('custom-form',false);renderLibrary();msg(name+' saved.');};
$('period').onchange=renderProgress;$('leaderboard-exercise').onchange=renderProgress;
$('save-settings').onclick=()=>{Object.assign(store.settings,{weight:clamp(nonneg($('setting-weight').value),0,100),theme:$('setting-theme').value,sound:$('setting-sound').checked,voice:$('setting-voice').checked,restLight:clamp(nonneg($('rest-light').value),30,120),restModerate:clamp(nonneg($('rest-moderate').value),30,120),restDemanding:clamp(nonneg($('rest-demanding').value),30,120)});setTheme();save();unlockAudio();renderSettings();msg('Preferences saved.');};
$('add-profile').onclick=()=>{const name=$('new-profile').value.trim();if(!safeName(name)||store.profiles.some(p=>p.toLowerCase()===name.toLowerCase())){msg('Enter a unique, valid profile name.',true);return;}store.profiles.push(name);if(!session)store.current=name;$('new-profile').value='';save();renderProfiles();msg('Profile added.');};
$('export-json').onclick=()=>{if(session)tick(session,now(),wall());download('repcam-backup-'+dayKey()+'.json',JSON.stringify(appStore(),null,2),'application/json');};
$('export-csv').onclick=exportCSV;
$('import-trigger').onclick=()=>$('import-file').click();
$('import-file').onchange=async()=>{const file=$('import-file').files[0];if(!file)return;try{if(file.size>30*1024*1024)throw Error('Backup exceeds 30 MB.');const text=await file.text();if(file.name.toLowerCase().endsWith('.csv')){const rows=parseLegacyCSV(text);if(!rows.length)throw Error('No valid original totals found.');mergeLegacy(store,rows);}else {const json=JSON.parse(text);if(json.version===3){const checked=validateBackup(json);if(!confirm('Merge workout history, profiles and routines, and restore preferences from this backup? Existing sessions are retained.'))return;mergeBackup(checked);}else mergeLegacy(store,importLegacy(json));}save();renderProfiles();renderSettings();msg('Data imported. Original totals are kept separate from timed workouts.');}catch(e){msg('Import failed: '+e.message,true);}finally{$('import-file').value='';}};
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==lastSavedRaw){conflict=true;storageOK=false;msg('Another RepCam tab updated local data. Export any work in this tab, close other tabs, then reload to avoid overwriting history.',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&session?.phase==='active'){pause(session,now(),wall());stopCamera();save();}else if(!document.hidden&&session){stepClock();if(page==='workout')renderLive();}});
window.addEventListener('pagehide',()=>{if(session){tick(session,now(),wall());if(session.phase!=='paused')pause(session,now(),wall());save();}stopCamera();});
setInterval(stepClock,150);setInterval(()=>{if(session)save();},1000);
selectOptions($('group-filter'),[['','All muscle groups'],...GROUPS.map(g=>[g,g])]);selectOptions($('custom-group'),GROUPS.map(g=>[g,g]),'Chest');
$('date').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});$('facing').value=store.settings.camera||'user';$('camera-stage').classList.add('mirrored');
if(session){resetCamera();msg('Interrupted session restored in paused mode. Resume when ready.');}
setTheme();renderProfiles();go('workout');save();
