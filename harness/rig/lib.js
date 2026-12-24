const R=require('path').resolve(__dirname,'../..')+'/',fs=require('fs');const {chromium}=require('/opt/npm-tools/node_modules/playwright');
let br;const PW='Testing123!';
async function open(gate,{email,w=390,h=844,dark,large,state,pre}={}){br=br||await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--disable-dev-shm-usage']});
 const phone=w<700;const c=await br.newContext({viewport:{width:w,height:h},hasTouch:w<1200,serviceWorkers:'block',locale:'en-GB',timezoneId:'Europe/London',acceptDownloads:true,storageState:state,userAgent:phone?'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1':undefined});
 const p=await c.newPage();p.errs=[];p.net={off:false};p.on('pageerror',e=>p.errs.push('ERROR '+String(e.stack||e).slice(0,400)));p.on('console',m=>{if(m.type()==='error'&&!/net::ERR|Failed to load resource/.test(m.text()))p.errs.push('console '+m.text().slice(0,300))});p.on('dialog',d=>{p.errs.push('NATIVE DIALOG '+d.message());d.accept().catch(()=>{})});
 await c.route('**/*',async r=>{const q=r.request(),u=q.url();if(u.startsWith('https://exnno.github.io/pat-test-app/')){const f=R+(u.split('?')[0].slice(37)||'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})}
  if(/supabase\.co/.test(u)){if(p.net.off)return r.abort('internetdisconnected');try{const x=await fetch(`http://127.0.0.1:${gate}`+u.replace(/^https:\/\/[^/]+/,''),{method:q.method(),headers:Object.fromEntries(Object.entries(q.headers()).filter(([k])=>!/^(host|content-length|connection|accept-encoding)$/i.test(k))),body:q.method()==='GET'||q.method()==='OPTIONS'?undefined:q.postDataBuffer()||undefined});const t=Buffer.from(await x.arrayBuffer());const h=Object.fromEntries(x.headers);delete h['content-length'];delete h['content-encoding'];delete h['transfer-encoding'];return await r.fulfill({status:x.status,headers:h,body:t})}catch(e){return r.abort().catch(()=>{})}}
  return r.abort().catch(()=>{})});
 const ls={'pat:onboardedV33':'1','pat:v207welcome':'1','pat:cloudUnlocked':'1',...(dark?{'pat:theme':'dark'}:{}),...(pre||{})};
 await c.addInitScript(l=>{try{for(const k in l)if(localStorage.getItem(k)===null)localStorage.setItem(k,l[k])}catch(e){}},ls);
 await p.goto('https://exnno.github.io/pat-test-app/index.html');await p.waitForTimeout(700);
 if(email){await p.evaluate(async([e,pw])=>{const c=await cloudClient();const r=await c.auth.signInWithPassword({email:e,password:pw});if(r.error)throw new Error(r.error.message)},[email,PW]);await p.reload();await p.waitForTimeout(1800)}
 if(large)await p.evaluate(()=>{state.textSize='larger';applyTextSize(state.textSize);render()});p.ctx=c;return p}
module.exports={open,PW,close:()=>br&&br.close()};
