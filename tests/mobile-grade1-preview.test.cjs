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
      res.setHeader('Content-Type',actual.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');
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
    const cases=['/statistics/grade-1/','/statistics/grade-1/theory/'];
    for(const width of [360,390,680]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
      for(const route of cases){
        await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+route});
        for(let i=0;i<60;i++){await wait(100);if(await evaluate('document.readyState==="complete" && location.pathname==='+JSON.stringify(route)))break;}
        await evaluate('document.fonts.ready.then(()=>true)');
        const state=await evaluate(`(()=>{
          const scope=document.getElementById('scope');if(scope)scope.open=true;
          const svgChecks=[...document.querySelectorAll('svg')].map(svg=>{
            const vb=svg.viewBox.baseVal;const out=[];const labels=[...svg.querySelectorAll('text')].map(el=>({label:el.textContent.trim(),b:el.getBBox(),font:getComputedStyle(el).fontSize}));
            for(const {label,b} of labels)if(b.x<-.5||b.y<-.5||b.x+b.width>vb.width+.5||b.y+b.height>vb.height+.5)out.push(label);
            const overlaps=[];
            for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
              const a=labels[i].b,b=labels[j].b;
              if(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>3 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>3)overlaps.push([labels[i].label,labels[j].label]);
            }
            return {width:svg.getBoundingClientRect().width,out,overlaps};
          });
          const wrappers=[...document.querySelectorAll('.wide-figure,.flow-svg-wrap,.lab-svg-wrap')].map(el=>({width:el.clientWidth,scroll:el.scrollWidth,overflow:getComputedStyle(el).overflowX}));
          return {viewport:innerWidth,root:document.documentElement.scrollWidth,svgChecks,wrappers};
        })()`);
        console.log('MOBILE',route,width,JSON.stringify(state));
        assert.equal(state.viewport,width);assert.ok(state.root<=width+1,'Page horizontal overflow '+JSON.stringify(state));
        assert.ok(state.wrappers.every(w=>w.scroll>=720&&w.overflow==='auto'),'Expected scrollable figures');
        // Report text overlap or clipping in actual SVG coordinate space.
        assert.ok(state.svgChecks.every(s=>!s.out.length&&!s.overlaps.length),'SVG text clipping/overlap '+JSON.stringify(state));
        if(width===390){
          await evaluate('document.querySelector(".wide-figure,.flow-svg-wrap").scrollIntoView({block:"start",behavior:"instant"}); true');
          await wait(250);
          const img=await cdp('Page.captureScreenshot',{format:'jpeg',quality:60,fromSurface:true});
          console.log('PREVIEW_JPEG_'+(route.includes('theory')?'theory':'hub')+' '+img.data);
        }
      }
    }
  }finally{if(ws)ws.close();proc.kill();server.close();await wait(200);fs.rmSync(profile,{recursive:true,force:true});}
});
