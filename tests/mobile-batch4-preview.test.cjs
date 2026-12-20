const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const http=require('node:http');
const root=path.resolve(__dirname,'..');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('Grade 1 actual Chrome mobile viewport preview', {timeout:120000}, async()=>{
  let chrome;
  for(const name of ['google-chrome','google-chrome-stable','chromium','chromium-browser']) {
    try{chrome=execFileSync('which',[name],{encoding:'utf8'}).trim();break}catch{}
  }
  assert.ok(chrome,'Chrome is required');
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'grade1-chrome-'));
  const proc=spawn(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  const server=http.createServer((req,res)=>{
    const file=path.join(root,new URL(req.url,'http://localhost').pathname);
    try{let actual=fs.statSync(file).isDirectory()?path.join(file,'index.html'):file;
      res.setHeader('Content-Type',actual.endsWith('.css')?'text/css; charset=utf-8':actual.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');
      res.end(fs.readFileSync(actual));
    }catch{res.statusCode=404;res.end('Not found')}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let ws;
  try{
    const portfile=path.join(profile,'DevToolsActivePort');
    for(let i=0;i<100&&!fs.existsSync(portfile);i++)await wait(100);
    assert.ok(fs.existsSync(portfile),'Chrome did not start');
    const port=fs.readFileSync(portfile,'utf8').split('\n')[0];
    const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    let id=0;const pending=new Map();
    ws.addEventListener('message',({data})=>{const v=JSON.parse(data);if(!pending.has(v.id))return;const [resolve,reject]=pending.get(v.id);pending.delete(v.id);v.error?reject(new Error(JSON.stringify(v.error))):resolve(v.result);});
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,[resolve,reject]);ws.send(JSON.stringify({id:n,method,params}));});
    const evaluate=async expression=>{const v=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert.ok(!v.exceptionDetails,JSON.stringify(v.exceptionDetails));return v.result.value;};
    await cdp('Page.enable');
    const cases=['applied-common','humanities','social-science','science','medical'].map(x=>'/statistics/grade-1/'+x+'/');
    for(const width of [360,390,680]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
      for(const route of cases){
        await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+route});
        for(let i=0;i<60;i++){await wait(100);if(await evaluate('document.readyState==="complete" && location.pathname==='+JSON.stringify(route)))break;}
        await evaluate('document.fonts.ready.then(()=>true)');
        const state=await evaluate(`(()=>{
          const scope=document.getElementById('scope');if(scope)scope.open=true;
          const svgChecks=[...document.querySelectorAll('[class$="-mod"] svg')].map(svg=>{
            const vb=svg.viewBox.baseVal;const out=[];const labels=[...svg.querySelectorAll('text')].map(el=>({label:el.textContent.trim(),b:(()=>{const a=svg.getBoundingClientRect(),r=el.getBoundingClientRect(),k=svg.viewBox.baseVal.width/a.width;return {x:(r.x-a.x)*k,y:(r.y-a.y)*k,width:r.width*k,height:r.height*k}})(),font:getComputedStyle(el).fontSize}));
            for(const {label,b} of labels)if(b.x<-.5||b.y<-.5||b.x+b.width>vb.width+.5||b.y+b.height>vb.height+.5)out.push(label);
            const overlaps=[];
            for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
              const a=labels[i].b,b=labels[j].b;
              if(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>3 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>3)overlaps.push([labels[i].label,labels[j].label]);
            }
            return {width:svg.getBoundingClientRect().width,out,overlaps};
          });
          const wrappers=[...document.querySelectorAll('[class$="-mod"] .figure-scroll')].map(el=>({width:el.clientWidth,scroll:el.scrollWidth,overflow:getComputedStyle(el).overflowX}));
          const mod=document.querySelector('[class$="-mod"]');
          const tabs=[...mod.querySelectorAll('[role="tab"]')];
          const links=tabs.map(t=>{t.click();const panel=document.getElementById(t.getAttribute('aria-controls'));const a=panel.querySelector('a');return t.getAttribute('aria-selected')==='true'&&panel.getAttribute('aria-labelledby')===t.id&&!!document.querySelector(a.getAttribute('href'));});
          const val=id=>document.getElementById(id)?.textContent;
          const set=(id,v)=>{const input=document.getElementById(id);input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));};
          let lab=false;
          if(mod.id==='applied-common-guide'){lab=val('ch5-fpc')==='0.868';set('ch5-N',50);lab=lab&&val('ch5-fpc')==='0.000';}
          if(mod.id==='humanities-guide'){lab=val('ch6-lbl').includes('0.50');set('ch6-b',2);lab=lab&&val('ch6-lbl').includes('2.0')&&val('ch6-lbl').includes('0.50');}
          if(mod.id==='social-guide'){lab=val('ch7-g')==='0.333'&&val('ch7-s')==='25.0%';set('ch7-p',1);lab=lab&&val('ch7-g')==='0.000'&&val('ch7-s')==='50.0%';}
          if(mod.id==='science-guide'){lab=document.querySelectorAll('#ch8-bars rect').length===11;set('ch8-phi',-0.7);lab=lab&&document.querySelectorAll('#ch8-bars rect')[1].getAttribute('fill')==='#ac3c53';}
          if(mod.id==='medical-guide'){lab=val('ch9-ppv')==='16.1%'&&val('ch9-npv')==='99.9%';set('ch9-prev',50);lab=lab&&val('ch9-ppv')==='95.0%'&&val('ch9-npv')==='95.0%';}
          return {viewport:innerWidth,root:document.documentElement.scrollWidth,svgChecks,wrappers,links,lab};
        })()`);
        console.log('MOBILE',route,width,JSON.stringify(state));
        assert.equal(state.viewport,width);assert.ok(state.root<=width+1,'Page horizontal overflow '+JSON.stringify(state));
        assert.ok(state.wrappers.every(w=>w.scroll>=w.width&&w.overflow==='auto'),'Expected scrollable figures');
        // Report text overlap or clipping in actual SVG coordinate space.
        assert.ok(state.svgChecks.every(s=>!s.out.length&&!s.overlaps.length),'SVG text clipping/overlap '+JSON.stringify(state));
        assert.ok(state.links.every(Boolean)&&state.lab,'Interaction failed '+JSON.stringify(state));
      }
    }
  }finally{if(ws)ws.close();proc.kill();server.close();await wait(200);fs.rmSync(profile,{recursive:true,force:true});}
});
