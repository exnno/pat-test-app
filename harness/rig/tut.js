const {L,sql,say,w,tap,see,fill,errs,open,sync,T,shot}=require('./h')('j4',9800);const [,,who,W,H,...fl]=process.argv;process.argv[2]='';
(async()=>{const p=await open(who==='none'?null:who,{w:+W,h:+H,dark:fl.includes('dark'),large:fl.includes('large')});
 const ids=await p.evaluate(()=>TUTORIALS.concat(typeof TUTORIALS_BIZ!=='undefined'?TUTORIALS_BIZ:[]).filter((d,i,a)=>a.findIndex(x=>x.id===d.id)===i&&tutorialMay(d)).map(d=>d.id));
 const store=()=>p.evaluate(()=>JSON.stringify(state.sessions.map(s=>[s.id,s.items.length])));const s0=await store();
 for(const id of ids){await p.evaluate(()=>setView('sessions'));await p.evaluate(id=>openTutorial(id,'settingsTutorials',true),id);await w(p,900);let n=0,last='',stuck=0,notes=[],end='';
  for(let k=0;k<60;k++){const s=await p.evaluate(()=>{const c=document.getElementById('tut-card');if(!c)return null;const r=document.getElementById('tut-ring');const vis=e=>e&&e.offsetWidth&&getComputedStyle(e).opacity!=='0';const cr=c.getBoundingClientRect(),rr=r&&!r.classList.contains('tut-ring-off')?r.getBoundingClientRect():null;const nx=[...c.querySelectorAll('button')].map(b=>b.innerText.trim());
    return{t:c.innerText.replace(/\s*\n+\s*/g,' | ').slice(0,260),nx,go:!!(r&&r.classList.contains('tut-ring-do')),rr:rr&&[rr.left,rr.top,rr.right,rr.bottom].map(Math.round),cr:[cr.left,cr.top,cr.right,cr.bottom].map(Math.round),nextTut:nx.includes('Next tutorial')||nx.some(x=>/^(Finish|Done|Free practice)/.test(x))}});
   if(!s){end='card gone';break}if(s.cr[1]<-1||s.cr[3]>+H+1)notes.push('card off screen: '+s.t.slice(0,60)+s.cr);
   if(s.rr){const ov=Math.min(s.rr[2],s.cr[2])-Math.max(s.rr[0],s.cr[0]),oh=Math.min(s.rr[3],s.cr[3])-Math.max(s.rr[1],s.cr[1]);if(ov>4&&oh>8)notes.push('card over its target '+oh+'px: '+s.t.slice(0,80));if(s.rr[3]<0||s.rr[1]>+H)notes.push('target off screen: '+s.t.slice(0,80))}
   if(/undefined|NaN|\[object/.test(s.t))notes.push('words: '+s.t);
   if(s.t===last){stuck++;if(stuck>3){end='STUCK '+s.t+JSON.stringify(s.nx)+s.rr;await shot(p,`tut-${who}-${W}-${id}-stuck`);break}}else{stuck=0;n++;last=s.t}
   if(s.nextTut&&!s.nx.includes('Next')){end='ok';break}
   if(s.nx.includes('Next')){await p.click('#tut-card [data-action="tut-next"]',{timeout:2000}).catch(e=>notes.push('next: '+String(e).slice(0,80)))}
   else if(s.nx.includes('Skip'))await p.evaluate(()=>[...document.querySelectorAll('#tut-card button')].find(b=>b.innerText.trim()==='Skip').click());
   else if(s.rr){const x=(s.rr[0]+s.rr[2])/2,y=(s.rr[1]+s.rr[3])/2;await p.mouse.move(x,y);await p.mouse.down();await w(p,stuck?1100:40);await p.mouse.up()}
   await w(p,650)}
  say(`${who}-${W} ${id}: ${n} steps, ${end}`,notes.length?[...new Set(notes)]:'');errs(p,id);await p.evaluate(()=>{const b=document.querySelector('[data-action="tut-quit"],[data-action="tut-finish"]');b&&b.click()});await w(p,300);if(await p.evaluate(()=>!!document.getElementById('tut-card'))){await p.reload();await w(p,1800)}}
 say('own jobs unchanged',s0===await store());await L.close();process.exit()})();
