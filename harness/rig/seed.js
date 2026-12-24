const L=require('./lib'),fs=require('fs');const G=+process.argv[2]||9100;
const DAY=864e5,NOW=Date.now(),day=d=>new Date(NOW-d*DAY).toISOString().slice(0,10),iso=ms=>new Date(ms).toISOString();
const TY=['Kettle','IEC lead','Monitor','4-way extension lead','Laptop charger','Microwave','Desk lamp','Printer'];
const mk=(id,site,eng,n,from,f,d,o={})=>({id,name:'',site,date:day(d),engineer:eng,prefix:'',createdAt:iso(NOW-d*DAY),notes:o.notes||'',locked:!!o.lk,lockedAt:o.lk?iso(NOW-d*DAY+36e5):null,...(o.org?{orgId:o.org}:{}),items:Array.from({length:n},(_,k)=>({id:id+'i'+k,assetNo:String(from+k),location:['Reception','Main office','Kitchen, first floor','Plant room'][k%4],itemType:TY[k%8],result:f&&k%f===f-1?'fail':'pass',notes:f&&k%f===f-1?'Damaged plug top':'',ts:iso(NOW-d*DAY-(n-k)*6e4)}))});
(async()=>{const U={};const st=n=>`state/${n}.json`;fs.mkdirSync('state',{recursive:true});
for(const n of['peter','eddie','tom','una','mo','sam','lapsed']){U[n]=await L.open(G,{email:n+'@test.example'});await U[n].waitForTimeout(1500)}
for(const n in U)console.log(n,await U[n].evaluate(()=>[cloudUserId(),state.cloud&&state.cloud.status,businessList().length]),U[n].errs.slice(0,2));
const rpc=(p,f,a)=>p.evaluate(async([f,a])=>{const c=await syncDataClient();const r=await c.rpc(f,a);return r.error?'ERR '+r.error.message:r.data},[f,a]);
await U.peter.waitForTimeout(2500);const org=(await U.peter.evaluate(()=>businessDefault().id));
for(const [n,nm,r] of[['eddie','Eddie Marsh','engineer'],['tom','Tom Whitfield','team_leader'],['una','Una Fairweather','office'],['mo','Mo Khan','engineer']]){console.log('invite',n,JSON.stringify(await rpc(U.peter,'invite_member',{o:org,e:n+'@test.example',n:nm,r})).slice(0,120));const iv=await rpc(U[n],'my_invites',{});const row=Array.isArray(iv)?iv[0]:iv;console.log(JSON.stringify(iv).slice(0,160));console.log(' accept',JSON.stringify(await rpc(U[n],'accept_invite',{i:row.id,make_main:n!=='mo'})).slice(0,120))}
console.log(await rpc(U.peter,'set_my_member_name',{o:org,n:'Peter'}));
for(const n in U){await U[n].reload();await U[n].waitForTimeout(2500)}
const put=async(n,js,eng)=>{const p=U[n];await p.evaluate(async([js,eng])=>{state.engineer=eng;for(const j of js)state.sessions.push(j);state.testerMake='Seaward';state.testerModel='Apollo 600+';state.testerSerial='SN-'+eng.length+'4101';state.calDate='2026-03-02';state.calDue='2027-03-02';state.calCert='CAL-88'+eng.length;try{adoptMirrorIntoInstruments()}catch(e){}state.reportSettings.enabled=true;save();},[js,eng]);
 await p.evaluate(()=>{const f=typeof syncNow==='function'?syncNow:null;return f?f():syncPush()});await p.waitForTimeout(5000);console.log(n,'synced',p.errs.slice(0,3))};
await U.peter.evaluate(()=>{Object.assign(state.reportSettings,{enabled:true,companyName:'Birchley Testing Services',companyAddress:'12 Station Road\nWest Bridgford\nNottingham NG2 6AB',certEnabled:true,certPrefix:'BT-',certNext:41})});
await put('peter',[mk('PJ1','Acme Ltd — Riverside House','Peter',40,100,9,0,{org,notes:'Ask for Jo at reception.'}),mk('PJ2','Nottingham City Community Trust — The Old Library and Learning Centre','Peter',12,300,6,1,{org,lk:1}),mk('PJ3','Corner Pharmacy — High Street','Peter',24,400,0,3,{org,lk:1}),mk('PJ4','Greaves Engineering — Unit 4','Peter',30,500,8,340,{org,lk:1})],'Peter');
await put('eddie',[mk('EJ1','Acme Ltd — Riverside House','Eddie Marsh',18,150,7,0,{org}),mk('EJ2','Oakfield — Beeston','Eddie Marsh',52,700,20,2,{org,lk:1}),mk('EJ3','Acme Ltd — Annexe','Eddie Marsh',10,800,5,6,{org,lk:1})],'Eddie Marsh');
await put('tom',[mk('TJ1','Oakfield — Beeston','Tom Whitfield',15,760,9,2,{org,lk:1})],'Tom Whitfield');
await put('sam',[mk('SJ1','Harbour Café — Old Shop','Sam Okafor',14,1,7,0),mk('SJ2','St Mary’s Church','Sam Okafor',9,20,0,20,{lk:1}),mk('SJ3','Lakeside Lettings — Flat 2','Sam Okafor',7,40,3,360,{lk:1})],'Sam Okafor');
await put('mo',[mk('MJ1','Kestrel Gym — Main','Mo Khan',11,1,5,1,{lk:1})],'Mo Khan');
await put('lapsed',[mk('LJ1','Old Client — Shop','Lee Lapsed',11,1,5,60,{lk:1})],'Lee Lapsed');
for(const n in U){await U[n].reload();await U[n].waitForTimeout(3000);console.log(n,await U[n].evaluate(()=>[state.sessions.length,businessList().map(b=>b.name+':'+b.role+(b.def?'*':'')).join(', '),state.view]),U[n].errs.slice(0,2));await U[n].ctx.storageState({path:st(n)});await U[n].screenshot({path:`state/${n}.png`})}
await L.close();process.exit()})().catch(e=>{console.log(e);process.exit(1)})
