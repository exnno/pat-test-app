// What a page looks like, checked by measuring it. (c) 2026 Peter Birchley. All rights reserved.
const CHECK=()=>{const out=[],W=innerWidth,D=[...document.querySelectorAll('[role=dialog]')].filter(e=>e.getBoundingClientRect().height>0),root=D.length?D[D.length-1]:document.body;
 const say=(k,e,x)=>{const t=(e.innerText||e.getAttribute&&e.getAttribute('aria-label')||e.value||'').trim().replace(/\s+/g,' ').slice(0,50);out.push(`${k}: ${e.tagName.toLowerCase()}${e.id?'#'+e.id:''}.${String(e.className&&e.className.baseVal===undefined?e.className:'').split(' ')[0]} "${t}" ${x||''}`)};
 if(document.documentElement.scrollWidth>W+1)out.push('SIDEWAYS page '+document.documentElement.scrollWidth+' of '+W);
 const words=root.innerText||'';const bad=/\bundefined\b|\bNaN\b|\[object|\bnull\b|Invalid Date|\$\{/.exec(words);if(bad)out.push('WORDS "'+words.slice(Math.max(0,bad.index-40),bad.index+40).replace(/\s+/g,' ')+'"');
 if(words.trim().length<3)out.push('BLANK');
 const inScroll=e=>{for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const o=getComputedStyle(a).overflowX;if(/auto|scroll/.test(o)&&a.scrollWidth>a.clientWidth)return true}return false};
 for(const e of root.querySelectorAll('button,a,input,select,textarea,h1,h2,h3,h4,p,span,td,th,label,div')){const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const s=getComputedStyle(e);if(s.visibility==='hidden'||+s.opacity===0)continue;const leaf=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());const ctl=/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName);if(!leaf&&!ctl)continue;
  if((r.right>W+1||r.left<-1)&&!inScroll(e)&&s.position!=='fixed'&&r.width>2)say('OFF THE SIDE',e,Math.round(r.left)+'-'+Math.round(r.right));
  if(leaf&&/hidden|clip/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+2&&s.textOverflow!=='ellipsis'&&r.width>2)say('CUT OFF',e,e.scrollWidth+'>'+e.clientWidth);
  if(leaf&&s.textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+2&&e.clientWidth<70)say('SQUASHED',e,e.clientWidth+'px');
  if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+3&&s.overflowX==='visible')say('SPILLS',e,e.scrollWidth+'>'+e.clientWidth);
  if(ctl&&e.type!=='file'&&e.type!=='checkbox'&&e.type!=='radio'&&(r.height<26||r.width<22)&&r.width>2)say('SMALL TAP',e,Math.round(r.width)+'x'+Math.round(r.height))}
 return[...new Set(out)].slice(0,25)};
module.exports={CHECK};
