// Offline checks. Never contact a real site. Use the actual engine with in-memory browser and model fixtures.
import {clean} from '../extension/lib/util.js';
import {Engine} from '../extension/lib/engine.js';
import {Tab} from '../extension/lib/tab.js';
import * as SC from '../extension/lib/schedule.js';
import {defaults} from '../extension/lib/settings.js';
import {spiderDom} from '../extension/lib/dom.js';
import fs from 'node:fs';
const noop=()=>{},event={addListener:noop,removeListener:noop};
const db={},page={url:'https://fixture.test/',title:'Offline'};
globalThis.fetch=async()=>{throw Error('No network in test')};
globalThis.chrome={storage:{local:{remove:async keys=>{for(const k of [keys].flat())delete db[k]},getKeys:async()=>Object.keys(db),get:async k=>({[k]:structuredClone(db[k])}),set:async o=>Object.assign(db,structuredClone(o))}},tabs:{onCreated:event,onReplaced:event,query:async()=>[],create:async()=>({id:1}),get:async()=>page}};
Object.assign(Tab.prototype,{info:async()=>page,front:async()=>{},dom:async()=>'',detach:async()=>{}});
let events=[],cards=[],statusLine;
const silk={append:async(a,b,summary)=>events.push({summary}),entries:async()=>events,writable:()=>true};
const ui={log:noop,status:x=>statusLine=x,result:o=>{cards.push(o.title);ui.last=o}};
class Lab extends Engine {
 signal(){} crawlTell(){} async promptExtras(){return {}}
 async nextBrain(ctx){ctx.chat={label:()=>'stub',release:async()=>{}};return ctx.chat}
 async observe(){return {...page,items:[],lines:[],parts:1}}
 async think(){if(this.success)return JSON.stringify({action:'done',summary:'Saved the address'});return JSON.stringify({action:'done',failed:true,summary:'Could not save the address'})}
 async checkInWithBoba(){return {task:'Save the delivery address'}}
}
const settings={...defaults(),replay:false,guess:false,loopMaxFails:2,loopAskTask:false,loopPause:0};
const engine=new Lab({settings,silk,ui,adapters:{}});
const r=await engine.runAgent('Save the delivery address',1,{selftest:false});
console.log('Single explicit failure',cards,statusLine,r.status,events.map(x=>x.summary));
cards=[];
const loop=await engine.runLoop({bobaUrl:page.url,project:'demo',runs:4,pause:0,selftest:false});
console.log('Loop with failure limit 2',cards,loop.runs.map(x=>x.status),loop.endReason);
const panel=fs.readFileSync(new URL('../extension/panel.js', import.meta.url),'utf8');
const extract=(a,b)=>eval('('+panel.slice(panel.indexOf('async function '+a+'('),panel.indexOf((b==='queueSchedule'?'function ':'async function ')+b+'(')).trim()+')');
const runSchedule=extract('runSchedule','renderSchedules'),claim=extract('claim','queueSchedule');
const state={},log=noop,renderSchedules=noop,isWebUrl=()=>true,tell=async()=>{};
settings.bobaUrl=page.url;

let failed=0;
const check=(label,ok,actual)=>{if(!ok)failed++;console.log(ok?'PASS':'FAIL',label,JSON.stringify(actual))};
check('An explicit planner failure has a FAILED outcome',r.status==='FAILED',r.status);
check('Two consecutive failures stop this loop after two runs',loop.runs.length===2&&loop.runs.every(x=>x.status==='FAILED'),loop.runs.map(x=>x.status));
engine.success=true;
const normal=await engine.runAgent('Save the address',1,{});
check('Positive control, reported success stays successful',normal.status==='DONE',normal.status);
engine.success=false;
const sch=await SC.addSchedule({kind:'loop',name:'demo',when:{every:10},due:1});
await SC.updateSchedule(sch.id,{enabled:false});
const claimed=await claim(sch.id);
check('Owner disabling a recurring job also holds pending automatic work',!claimed,claimed);
const frozen=new Lab({settings,ui,adapters:{},silk:{...silk,entries:async()=>{throw Error('Simulated read failure')}}});
try{await frozen.runLoop({bobaUrl:page.url,runs:1})}catch(e){console.log(e.message)}
check('A startup read error releases the loop flag',!frozen.looping,!!frozen.looping);
const added=await Promise.all(['First','Second'].map(name=>SC.addSchedule({name,when:{every:5}})));
check('Both concurrent schedules survive under different IDs',new Set(added.map(s=>s.id)).size===2&&db.schedules.length===3,{assigned:added.map(s=>s.id),stored:db.schedules.map(s=>s.name)});
globalThis.document={body:{innerText:''},querySelectorAll:()=>[]};
engine.work={dom:async(op,args)=>op==='body'?document.body.innerText:spiderDom(op,args)};
for(const text of ['Message sent','Message not sent']){
 document.body.innerText=text;
 const accepted=(await engine.plannedFinish({},'Send the message',{summary:'The message was sent',expect:'sent'}))==='';
 check('Completion check for '+text,accepted===(text==='Message sent'),accepted);
}
const testSchedule=await SC.addSchedule({kind:'loop',name:'count test',when:{every:10}});
settings.loopRuns=3;
const lengths=[];
engine.success=true;
const realLoop=engine.runLoop.bind(engine);
engine.runLoop=async options=>{const result=await realLoop(options);lengths.push(result.runs.length);return result};
for(let i=0;i<7;i++)await runSchedule(testSchedule.id);
check('Seven triggers of the same schedule should each honor a cap of three when work is plentiful',lengths.every(n=>n===3),lengths);
const stopCase=await SC.addSchedule({kind:'loop',name:'stop test',when:{every:10}});
engine.runLoop=async()=>({endReason:'stopped by you',runs:[]});
const result=await runSchedule(stopCase.id);
check('A stopped loop must be reported as stopped',result.status==='STOPPED',result);
// Two coordinators start at the same point with a shared ledger.
const startOne=()=>{const coordinator=new Lab({settings,silk,ui,adapters:{}});
 coordinator.checkInWithBoba=async()=>({none:true});
 return coordinator.runLoop({bobaUrl:page.url,runs:1});};
const ids=(await Promise.all([startOne(),startOne()])).map(r=>r.lid);
check('Concurrent loops have distinct ledger IDs',new Set(ids).size===2,ids);
import * as WM from '../extension/lib/web-memory.js';
import * as I from '../extension/lib/instinct.js';
import {notify} from '../extension/lib/notify.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const fired = await SC.addSchedule({when:{once:Date.now()+60000}});
await SC.markDue(fired.id, fired.next);
const claims = await Promise.all([claim(fired.id),claim(fired.id)]);
check('Fired one-shot has one owner',claims.filter(Boolean).length===1,claims);
const userHeld=await SC.addSchedule({when:{once:Date.now()+60000}});
await SC.markDue(userHeld.id,userHeld.next);
await SC.updateSchedule(userHeld.id,{enabled:false});
check('Explicit hold cancels a pending one-shot',!await claim(userHeld.id));

const owner=new Lab({settings,silk,ui,adapters:{}});
const other=new Lab({settings,silk,ui,adapters:{}});
await owner.begin('do','demo');
check('Second panel keeps live work open',!(await other.markInterrupted()).includes(owner.tid));
await owner.end('DONE','finished');
await silk.append('SPIDER','INTENT','TASK T-9999 START mode=do');
check('Abandoned task is interrupted only once',(await other.markInterrupted()).includes('T-9999')&&!(await owner.markInterrupted()).length);

for (const control of ['stop','pause','normal']) {
  let entered,release,navs=0;
  const gate=new Promise(resolve=>release=resolve),ready=new Promise(resolve=>entered=resolve);
  Tab.prototype.navigate=async()=>{navs++;throw Error('fixture ends at navigation')};
  const host=new Lab({settings,silk,ui,adapters:{}});
  host.swarmTab=()=>{entered();return gate};
  const pending=host.runSwarm([{task:'scroll down',url:'https://garden.test/'}]);
  await ready;
  if(control==='stop')host.stop();
  if(control==='pause')host.pauseTask('panel');
  release({id:1});
  if(control==='pause'){
    await wait(100);
    check('PAUSE holds navigation while the tab opens',navs===0,navs);
    host.resumeTask();
  }
  const result=await pending;
  check('Navigation count after '+control,control==='stop'?navs===0&&result.status==='STOPPED':navs===1,navs);
}
const store=chrome.storage.local;
const siteOnce=extract('siteOnce','runSchedule'),hostOf=u=>new URL(u).host;
engine.askPlan=async()=>true;
for(const [label,ok,expected] of [['baseline',true,'DONE'],['healthy',true,'DONE'],['outage',false,'CHANGED'],['repeat outage',false,'FAILED'],['back',true,'CHANGED'],['storage failure',true,'FAILED']]){
  engine.fetchPage=async url=>({url,ok,error:ok?'':'HTTP 503',title:'Garden',text:'hello',links:[]});
  const save=store.set;
  if(label==='storage failure')store.set=async()=>{throw Error('quota')};
  const result=await siteOnce({name:label,pages:1,url:'https://garden.test'});
  store.set=save;
  check('Read site '+label,result.status===expected,result);
}
await WM.forgetMemory(store);
await Promise.all(['https://a.test','https://b.test'].map(origin=>WM.saveMemory(store,WM.merge(null,origin,{}))));
check('Concurrent saves keep both sites',(await WM.memoryIndex(store)).length===2);
db[WM.KEY+'orphan']={};
await WM.forgetMemory(store);
check('Forget all includes orphaned memos',!Object.keys(db).some(k=>k.startsWith(WM.KEY)&&k!==WM.INDEX));
for(const size of [399,400,401,500]){
  const before=Array.from({length:size},(_,i)=>'entry '+i).join('\n');
  const after=before.replace('entry 0\n','changed\n');
  const delta=WM.pageChange(WM.memo({ok:true,text:before}),WM.memo({ok:true,text:after}),after);
  check('One edit within '+size+' lines',delta.addedN===1&&delta.goneN===1,delta);
}
for(const status of [200,403,503]){
  globalThis.fetch=async()=>({ok:status===200,status});
  const res=await notify('site','title','message',{phoneUrl:'https://example.invalid/topic'});
  check('Service acceptance HTTP '+status,res.phone===(status===200),res.phone);
}
const quoted=I.clauses('Search for "red then blue", then click Search');
check('Quoted then is literal',quoted.length===2&&quoted[0].includes('red then blue'),quoted);
const nav=I.next({...I.understand('Open https://app.test/#/orders'),i:0},{url:'https://app.test/#/home',items:[]});
check('Different hash route needs navigation',!!nav.action,nav);
document.body.innerText='Message sent';
check('Stale confirmation is held',!!await engine.plannedFinish({bodyBefore:'Message sent'},'Send',{expect:'sent'}));
import * as R from '../extension/lib/records.js';
await R.saveCurrent({tid:'T-active'});
const offerResume=extract('offerResume','resume');
await offerResume([]);
check('Opening a second panel keeps the live recovery record',(await R.loadCurrent())?.tid==='T-active');
await Promise.all([R.clearCurrent('T-active'),R.saveCurrent({tid:'T-next'})]);
check('Rapid handoff preserves the next task',(await R.loadCurrent())?.tid==='T-next');

const tap=new Lab({settings,silk,ui,adapters:{}});
let clicks=0;
tap.work={attach:async()=>false,watchNet:async()=>{},info:async()=>page,dom:async()=>({ok:true,x:1,y:1}),click:async()=>{clicks++}};
tap.crawlBefore=async(tab,r)=>r;
tap.crawlTap=async()=>tap.stop();
let caught;
try { await tap.act({}, {action:'click',id:1}, {label:'Test'}); } catch (e) { caught=e; }
check('STOP during animation prevents the click',clicks===0&&caught?.name==='StopError',{clicks,error:caught?.message});

const item=(id,domId)=>({id,label:'Save',role:'button',stable:{domId}});
const choose=(target,url=page.url)=>engine.nextPlanned({queue:[{n:2,url:page.url,target,action:{id:1,action:'click'}}]},
  {items:[item(1,'other'),item(2,'wanted')]},{url},'OK');
const target={role:'button',label:'Save'};
check('Duplicate labels without a stable match are held',!!choose(target).why);
check('Reordered controls follow the stable target',choose({...target,stable:{domId:'wanted'}}).action?.id===2);
check('A changed route invalidates a planned click',!!choose({...target,stable:{domId:'wanted'}},page.url+'#/new').why);
const command=I.understand('Search for "red then blue"');
check('Search preserves the entire requested phrase',command.all&&command.steps[0]?.text==='red then blue',command.steps);
const originalGet=store.get;
store.get=async()=>{throw Error('simulated storage read failure')};
const oldSchedules=JSON.stringify(db.schedules);
let refused=false;
try { await SC.addSchedule({name:'test'}); } catch { refused=true; }
store.get=originalGet;
check('A failed read cannot overwrite saved schedules',refused&&oldSchedules===JSON.stringify(db.schedules));
const baseline = WM.KEY+'https://garden.test';
db[baseline]={kept:true};
store.get=async key=>{if(key===baseline)throw Error('read denied');return originalGet(key)};
const memoryResult=await siteOnce({name:'memory read error',url:'https://garden.test',pages:1});
store.get=originalGet;
check('A failed memory read preserves the old baseline and the new text file',
  memoryResult.status==='FAILED'&&db[baseline]?.kept&&cards.at(-1)==='Site memory unavailable'&&ui.last.file?.text.includes('hello'),memoryResult);
console.log('Unmet expectations:',failed);
process.exitCode=failed?1:0;
