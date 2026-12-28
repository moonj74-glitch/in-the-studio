'use strict';
// node tests/lifecycle14.js [application directory] [F-number]
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) {
    res.writeHead(404); return res.end();
  }
  res.setHeader('Content-Type', ({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
async function exercise(n) {
  const S = RC.studio, A = S.audio, C = S.console8;
  const q = s => document.querySelector(s), click = s => q(s).click();
  const ok = (v,m) => { if (!v) throw Error(m); };
  const wait = ms => new Promise(r => setTimeout(r,ms));
  const hold = () => { let release; const promise = new Promise(r => release=r); return {promise,release}; };
  const set = (s,v,type='input') => {
    const el=q(s); el.value=v; el.dispatchEvent(new Event(type,{bubbles:true}));
  };
  const src = k => set('[data-srcsel="track1"]','loop:'+k,'change');
  const go = S.go, lobby = () => go('lobby');
  click('#h-create');
  if (n===10) {
    const native=HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click=function(){ if(this.type!=='file') native.call(this); };
    const pick=()=>{ click('#h-restore'); return [...document.querySelectorAll('#h-file')].pop(); };
    const read=d=>{ const f=pick(); Object.defineProperty(f,'files',{value:[{text:()=>d.promise}]}); f.dispatchEvent(new Event('change')); };
    const calls=[]; RC.harness.readBackup=t=>{calls.push(t);return {ok:false,error:'synthetic'};};
    pick().dispatchEvent(new Event('cancel'));
    const clean=!q('#h-file'), a=hold(), b=hold();
    read(a); read(b); b.release('new'); await wait(0); a.release('old'); await wait(0);
    click('.h-dialog button');
    const late=hold();read(late);click('#h-go-studio');late.release('departed');await wait(0);
    ok(clean && calls.join()==='new','cancel cleanup='+clean+' previews='+calls);
    return;
  }
  click('#h-go-studio'); await wait(20);
  const root=q('#its-root'), host=S.host;
  const mount=(id,generation)=>S.mount(root,{...host,id,generation,venue:{load:()=>S.save.empty(),save:async()=>({ok:true})}});
  if(n===1){
    mount('A',1); go('console8');
    set('[data-key="track1.gain"] input',-7.5); set('[data-key="track1.pan"] input',0.35);
    click('[data-track="track1"] input[type=checkbox]'); set('#its-c8-title','Draft');
    const retained=()=>{const t=C.getState().tracks[0];return t.gain===-7.5 && t.pan===0.35 && t.mute && q('#its-c8-title').value==='Draft';};
    lobby();go('console8');ok(retained(),'lost local draft');
    mount('A',1);go('console8');ok(retained(),'lost same-record draft');
    mount('B',1);go('console8');
    const fresh=()=>JSON.stringify(C.getState())===JSON.stringify(C.apply({})) && !q('#its-c8-title').value;
    const isolated=fresh(); set('#its-c8-title','B'); mount('B',2);go('console8');
    ok(isolated && fresh(),'inherited profile or generation draft');
  }
  if(n===2){
    let api; S.jobs.phase.mount=a=>{api=a;};
    const d=hold(); S.persist=()=>d.promise;
    go('job','phase');api.finish();lobby();go('job','phase');
    const current=S.current;d.release({ok:true});await wait(0);
    const stayed=S.current===current;
    if(stayed){ api.finish();await wait(0);ok(S.current.name==='done','valid completion lost'); }
    go('console8');const read=hold();let decoded=0;
    A.start=()=>({decodeAudioData(a,cb){decoded++;cb({});}});
    const f=q('[data-import="track1"]');
    Object.defineProperty(f,'files',{value:[{name:'synthetic.wav',arrayBuffer:()=>read.promise}]});
    f.dispatchEvent(new Event('change'));lobby();go('console8');read.release(new ArrayBuffer(4));await wait(0);
    let finishDecode;
    A.start=()=>({decodeAudioData(a,cb){finishDecode=cb;}});
    const next=q('[data-import="track1"]');
    Object.defineProperty(next,'files',{value:[{name:'delayed.wav',arrayBuffer:async()=>new ArrayBuffer(4)}]});
    next.dispatchEvent(new Event('change'));await wait(0);lobby();go('console8');finishDecode({});await wait(0);
    const late=C.getState().tracks[0].source.name==='delayed.wav';
    const w=hold();S.persist=()=>w.promise;set('#its-c8-title','Old');click('#its-c8-save');await wait(0);
    lobby();go('console8');set('#its-c8-title','New');w.release({ok:true});await wait(0);lobby();go('console8');
    const oldStatus=q('#its-c8-status').textContent.includes('Old');
    ok(stayed && !decoded && !late && !oldStatus,'stayed='+stayed+' decodes='+decoded+' late='+late+' oldStatus='+oldStatus);
  }
  if(n===3){
    S.unmount();let starts=0,disconnects=0;
    A.start=()=>{starts++;};
    window.ResizeObserver=class {observe(){} disconnect(){disconnects++;}};
    for(let i=0;i<25;i++){mount('A',1);S.unmount();}
    mount('A',1);root.dispatchEvent(new PointerEvent('pointerdown'));
    const pointer=starts, observers=disconnects;
    root.dispatchEvent(new Event('touchend'));
    const touch=starts-pointer;
    const messages=[];S.ui.toast=m=>messages.push(m);
    A.ctx={state:'suspended',resume(){}};
    S.bus.emit('audio:state',{});set('#its-listen-vol',37);
    const writes=[];S.host.venue.save=async(id,s)=>{writes.push(s.settings.listenVolume);return {ok:true};};
    mount('B',1);await wait(0);
    S.host.venue.save=async()=>{writes.push('B');return {ok:true};};
    S.slice.settings.assist=!S.slice.settings.assist;
    await wait(880);
    ok(pointer===1 && touch===1 && observers===25 && !messages.length && writes.join()==='0.37',
       'starts='+pointer+'/'+touch+' disconnects='+observers+' messages='+messages.length+' writes='+writes);
  }
  if(n===4){
    const jobs=[];A.render=()=>{const d=hold();jobs.push(d);return d.promise;}; A.fingerprint=x=>x;
    go('job','first');
    const jack=id=>click('[data-jack="'+id+'"]');
    jack('cueA');jack('hp');jack('pre1');click('#its-unplug');
    ok(jobs.length===3,'missing comparison renders');
    jobs[2].release('changed');await wait(0);jobs[0].release('original');await wait(0);
    jobs[1].release('original');await wait(0);click('#its-st-rec');
    ok(q('#its-fp').classList.contains('bad') && !q('[data-goal="same"].met'),'older comparison won');
  }
  if(n===5){
    let calls=0,goals=0;const d=hold();
    S.phaseDrop=()=>{calls++;return d.promise;};
    S.bus.on('goal',e=>{if(e.goal==='cancel')goals++;});
    go('job','phase');click('#its-phase-flip');lobby();await wait(300);
    const early=calls;go('job','phase');click('#its-phase-flip');await wait(300);
    lobby();S.phaseCancelMet=()=>true;d.release({dropDb:10,inPhaseDb:-2,flippedDb:-12});await wait(0);
    ok(!early && calls===1 && !goals,'retired timer='+early+' goals='+goals);
  }
  if(n===6){
    let stale=0, saves=0;const d=hold();
    S.save.libraryNote=()=>{stale++;return '';};S.persist=()=>{saves++;return d.promise;};
    go('freemix');click('#its-free-band');click('#its-free-save');await wait(0);lobby();
    const take={dist:0.25,angle:0,ac:false}, mix=S.mixer.defaultMix(['vox','gtr','bass','drums']);
    Object.assign(mix.channels.vox,{gain:2,rev:0.2});
    S.slice.jobs.finale={plays:0,data:{wip:{plays:0,take,captured:take,conns:{mic:'pre1in',pre1:'rec1',cueA:'hp'},mix}}};
    go('job','finale');click('#its-fin-save');await wait(0);
    ok(S.slice.sessions.some(s=>s.kind==='finale') && saves>=2,'save setup failed');
    lobby();stale=0;d.release({ok:true});await wait(0);ok(!stale,'obsolete library reads='+stale);
  }
  if(n===7){
    let writes=0; const h={id:'A',generation:1,venue:{save:async()=>{writes++;return {ok:true};}}};
    const rec={host:h,hostId:'A',generation:1,seq:999,snapshot:S.save.empty()};
    S.unsavedFromEarlierVisit.push(rec);const r=S.retryUnsaved(h);h.id='B';await r;
    h.id='A';const g=S.retryUnsaved(h);h.generation=2;await g;
    h.generation=1;const v=S.retryUnsaved(h);h.venue={...h.venue};await v;
    ok(!writes && S.unsavedFromEarlierVisit.includes(rec),'retry crossed owners');
    await S.retryUnsaved(h);ok(writes===1 && !S.unsavedFromEarlierVisit.includes(rec),'valid retry lost');
  }
  if(n===8){
    let count=0;const live=S.ui.live;
    S.ui.live=fn=>{count++;const off=live(fn);return ()=>{count--;off();};};
    go('lab');const choose=k=>click('[aria-label="Effect"] [data-value="'+k+'"]');
    choose('comp');const base=count;
    for(let i=0;i<100;i++){choose('echo');choose('comp');}
    ok(count===base && q('.its-meter.gr'),'extra callbacks='+(count-base));
  }
  if(n===9 || n===12){
    go('console8');src('bass');const ctx=A.start();ok(ctx,'no AudioContext');
    const processors=[], oscillators=[];let sources=0;
    const proc=ctx.createScriptProcessor.bind(ctx),osc=ctx.createOscillator.bind(ctx),buf=ctx.createBufferSource.bind(ctx);
    ctx.createScriptProcessor=(...a)=>{const p=proc(...a);processors.push(p);return p;};
    ctx.createOscillator=()=>{const o=osc(), stop=o.stop.bind(o);oscillators.push(o);o.stop=(...a)=>{o.retired=true;return stop(...a);};return o;};
    ctx.createBufferSource=()=>{sources++;return buf();};
    click('#its-c8-play');ok(C.isPlaying(),'did not start');
    if(n===9){
      for(let i=0;i<4;i++)click('#its-c8-play');
      click('#its-c8-stop');await wait(260);
      ok(oscillators.length>=5 && processors.length>=5,'missing effects');
      ok(oscillators.every(o=>o.retired) && processors.every(p=>!p.onaudioprocess),'unretired rack');
    }else{
      const base=sources;src('drums');src('keys');src('guitar');await wait(200);
      ok(sources-base===1 && C.getState().tracks[0].source.key==='guitar','replacements='+(sources-base));
    }
  }
  if(n===11){
    const jack=id=>({id,label:id,type:'line'});let changes=0;
    const bay=S.kit.patchBay({outs:[jack('out')],ins:[jack('in')],conns:{out:'in'},onChange:()=>changes++});
    root.append(bay.el);const b=bay.el.querySelector('[data-jack="out"]');
    const send=(type,x)=>b.dispatchEvent(new PointerEvent(type,{pointerId:31,clientX:x,clientY:0,button:0}));
    for(const end of ['pointercancel','lostpointercapture']){
      send('pointerdown',0);send('pointermove',40);
      b.dispatchEvent(new PointerEvent('pointerup',{pointerId:32,clientX:40}));
      send(end,40);
    }
    ok(!changes && bay.conns().out==='in','cancel committed a drop');
    send('pointerdown',0);send('pointermove',40);send('pointerup',40);
    ok(changes===1 && !bay.conns().out,'valid release lost');
  }
  if(n===13){
    const timers=new Map(),schedule=window.setTimeout,cancel=window.clearTimeout;
    window.setTimeout=(fn,ms,...args)=>{const id=schedule(fn,ms,...args);if(ms===3500)timers.set(id,fn);return id;};
    window.clearTimeout=id=>{timers.delete(id);cancel(id);};
    const world=S.world;S.world=(api,cfg)=>world(api,{...cfg,tip:()=>({station:'rec',text:'Test'})});
    go('job','first');click('#its-benny');click('#its-benny');const active=timers.size;lobby();
    ok(active===1 && !timers.size,'pending hints='+active+' after departure='+timers.size);
  }
  if(n===14){
    for(const id of S.ACTIVITY_IDS) S.save.finishJob(S.slice,id);
    let end;
    A.player=()=>({playing:false,dispose(){},play(g,o){end=o?.onEnd;return {};}});
    go('showcase');const b=q('#its-showcase-play'),label=b.textContent;b.click();
    ok(b.textContent!==label,'not playing');end?.();const reset=b.textContent===label;
    A.player=()=>({playing:false,dispose(){},play:()=>null});go('showcase');click('#its-showcase-play');
    ok(reset && q('#its-showcase-play').textContent===label,'stale stop label');
  }
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
  let pass=0,fail=0;
  try {
    console.log('Chromium',browser.version());
    for(let n=1;n<=14;n++){
      if(process.argv[3] && process.argv[3]!=='F'+n)continue;
      const ctx=await browser.newContext({serviceWorkers:'block'}),p=await ctx.newPage(),errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      try{
        await p.goto('http://127.0.0.1:'+server.address().port+'/index.html?profile=Fake'+n);
        await p.evaluate(exercise,n);await p.waitForTimeout(25);
        if(errors.length)throw Error(errors.join('; '));
        pass++;console.log('PASS F'+n);
      }catch(e){fail++;console.log('FAIL F'+n,e.message.split('\n').slice(0,3).join(' '));}
      finally{await ctx.close();}
    }
    console.log(pass+' passed, '+fail+' failed');process.exitCode=fail||!pass?1:0;
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=2;});
