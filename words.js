// ============== PATGo PWA — V178 — A business's shared descriptions, and likely typos ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// words.js (roadmap Stage 16, O15 part 2; R88 — Peter, 16 Dec: 1C 3A 4A 8A, 9 with no
// approval step; then "use both lists").
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it every job uses the person's own list — V177 — and
// no typos are pointed out.
//
// Two things, both about the Descriptions list:
//
//   THE BUSINESS'S LIST. The Owner shares a copy of theirs. On that business's jobs its
//   words are suggested first, then the person's own fill what is left of the five.
//   Anything new logged there goes straight on it for everyone: no approval, no
//   question, no word on screen (9 — "this needs to be frictionless"). The Owner, a
//   Team leader and the Office fix a spelling or take one off, on its own page.
//   LIKELY TYPOS, for everyone, on their own list as well as the business's: pointed
//   out on the settings pages with a one-tap fix — never during a job.
//
// ⚠ A spelling the business has FIXED isn't suggested on its jobs from anybody's own
//   list either, and isn't sent again: the database keeps what it became (fixed_to).
// ⚠ The person's OWN list (state.descriptions) is never read into, written or synced
//   from here; a new word on the business's job goes to the business's list only.
// ⚠ No job is ever changed by anything on the shared list.
//
// Kept on the phone (WORDS_KEY): each business's list with the number of the last
// change it holds — sent with every read, so only what is newer comes back — and `q`,
// the words still to send. Both work with no signal; fixing, removing and sharing need
// one. Never in a backup, a setup file or sync's own state.

const WORD_MAX = 100;            // as the database's; longer ones stay off the shared list, never cut
const WORDS_SEND = 200;          // words in one call, as the database's
const WORDS_WAIT_MAX = 2000;     // words kept to send
const TYPOS_SHOWN = 10;          // pointed out at a time
const WORDS_UPDATE_WORDS = 'The cloud needs updating before shared descriptions work (the V178 database update).';
const _WORDS_MANAGE = ['owner', 'team_leader', 'office'];
const _WORDS_NEED = 'You need a signal to change the shared descriptions.';

// ---- the stored record ---------------------------------------------------------
// { u: account, orgs: {business: {n, rows: [[key, words] | [key, null, what it became]]}},
//   q: [{o, w}], ok: ['a|b'] }       ok: pairs the person said are both right
let _wordsCache = { raw: undefined, rec: null, view: {} };
let _wordsBusy = false;

function _wordsClean(v) { const w = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return w.length > WORD_MAX ? '' : w; }
function _wordsKeyOf(v) { return _wordsClean(v).toLowerCase(); }

// One row from the cloud or the store; null for anything PATGo didn't make (R64).
function _wordsRow(r) {
  if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0] || r[0].length > 200) return null;
  if (typeof r[1] === 'string') { const w = _wordsClean(r[1]); return w ? [r[0], w] : null; }
  if (r[1] !== null) return null;
  const to = typeof r[2] === 'string' ? _wordsClean(r[2]) : '';
  return to ? [r[0], null, to] : [r[0], null];
}

function wordsLoad() {
  let raw = null;
  try { raw = localStorage.getItem(WORDS_KEY); } catch (e) { raw = null; }
  if (_wordsCache.rec && _wordsCache.raw === raw) return _wordsCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', orgs: {}, q: [], ok: [] };
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    rec.ok = (Array.isArray(v.ok) ? v.ok : []).filter(x => typeof x === 'string');
    if (typeof businessValidId === 'function') {
      rec.u = typeof v.u === 'string' ? v.u : '';
      const orgs = v.orgs && typeof v.orgs === 'object' ? v.orgs : {};
      Object.keys(orgs).forEach((o) => {
        const x = orgs[o];
        if (!businessValidId(o) || !x || !Array.isArray(x.rows)) return;
        const rows = x.rows.map(_wordsRow).filter(Boolean);
        // ⚠ Something unreadable in it: the number goes, so the next read brings it all.
        rec.orgs[o] = { n: rows.length === x.rows.length && Number.isSafeInteger(x.n) && x.n > 0 ? x.n : 0, rows };
      });
      rec.q = (Array.isArray(v.q) ? v.q : []).filter(x => x && businessValidId(x.o) && typeof x.w === 'string' && _wordsClean(x.w)).map(x => ({ o: x.o, w: _wordsClean(x.w) }));
    }
  }
  _wordsCache = { raw, rec, view: {} };
  return rec;
}

function _wordsSave(rec) {
  try { localStorage.setItem(WORDS_KEY, JSON.stringify({ u: rec.u, orgs: rec.orgs, q: rec.q, ok: rec.ok })); return true; }
  catch (e) { return false; }
  finally { _wordsCache = { raw: undefined, rec: null, view: {} }; }
}

// The record, when it is the phone's owner's. null → nothing shared on this phone.
function _wordsMine() {
  if (typeof businessList !== 'function') return null;
  const rec = wordsLoad();
  return rec.u && rec.u === businessLoad().u ? rec : null;
}
function _wordsBiz(org) { return businessList().find(b => b.id === org) || null; }

// One business's list as this phone shows it: the cloud's, with what is still to send.
function wordsOf(org) {
  const none = { org: '', on: false, list: [], keys: new Set(), fixed: new Map() };
  const rec = _wordsMine();
  if (!rec || !businessValidId(org) || !rec.orgs[org] || !_wordsBiz(org)) return none;
  if (_wordsCache.view[org]) return _wordsCache.view[org];
  const list = [], keys = new Set(), fixed = new Map();
  for (const r of rec.orgs[org].rows) {
    if (r[1] === null) { if (r[2]) fixed.set(r[0], r[2]); continue; }
    list.push(r[1]); keys.add(r[0]); keys.add(_wordsKeyOf(r[1]));
  }
  const on = list.length > 0;
  if (on) {
    for (const x of rec.q) {
      const k = _wordsKeyOf(x.w);
      if (x.o === org && !keys.has(k) && !fixed.has(k)) { list.push(x.w); keys.add(k); }
    }
  }
  list.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  const view = { org, on, list, keys, fixed };
  _wordsCache.view[org] = view;
  return view;
}

// ---- what a job uses ----------------------------------------------------------------
// The list of the job's business when it shares one, else null. The example job and
// the tutorials: the person's own only.
function wordsForJob(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut) || typeof businessList !== 'function') return null;
  let org = businessValidId(sess.businessId) ? sess.businessId : '';
  if (!org) { const d = businessDefault(); org = d ? d.id : ''; }
  const v = org ? wordsOf(org) : null;
  return v && v.on ? v : null;
}

// Something logged on that business's job. New → on this phone's list now, to the
// cloud when it can. Never says anything: a job is being tested.
function wordsLearn(view, desc) {
  const w = _wordsClean(desc), k = _wordsKeyOf(desc), rec = _wordsMine();
  if (!rec || !w || view.keys.has(k) || view.fixed.has(k) || rec.q.length >= WORDS_WAIT_MAX) return false;
  if (rec.q.some(x => x.o === view.org && _wordsKeyOf(x.w) === k)) return false;
  if (!_wordsSave({ u: rec.u, orgs: rec.orgs, q: rec.q.concat([{ o: view.org, w }]), ok: rec.ok })) return false;
  wordsSendSoon();
  return true;
}

// ---- sending and reading ---------------------------------------------------------------
function wordsOwed() { const rec = _wordsMine(); return !!rec && rec.q.length > 0; }

let _wordsSoon = null;
function wordsSendSoon() {
  if (_wordsSoon) return;
  _wordsSoon = setTimeout(() => {
    _wordsSoon = null;
    if (!wordsOwed() || _bizOffline()) return;
    const uid = _bizUid();
    if (!uid || uid !== businessLoad().u) return;
    _bizClient().then((c) => wordsSend(c, uid)).catch(() => false);
  }, 1500);   // a run of new items goes together
}

function _wordsCode(err) {
  const t = [err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' ');
  const m = /patgo_(?:place|word)_([a-z_]+)/.exec(t);
  return m ? m[1] : '';
}

// Everything owed, a business at a time. Never rejects.
function wordsSend(c, uid) {
  if (_wordsBusy) return Promise.resolve(false);
  _wordsBusy = true;
  const skip = new Set();
  let left = 60;   // a stop, never reached in practice
  const step = () => {
    const rec = _wordsMine();
    if (!rec || rec.u !== uid || left-- <= 0) return Promise.resolve(true);
    const first = rec.q.find(x => !skip.has(x.o));
    if (!first) return Promise.resolve(true);
    const org = first.o, list = rec.q.filter(x => x.o === org).slice(0, WORDS_SEND).map(x => x.w);
    return Promise.resolve(c.rpc('words_add', { o: org, list, again: false })).then((res) => {
      if (!res || res.error) {
        const code = _wordsCode(res && res.error);
        // No signal, no V178 SQL, a sign-in gone: everything waits.
        if (!code || code === 'signed_out') return false;
        // That business's plan has ended: its own waits, another business's still goes.
        if (code === 'plan') { skip.add(org); return step(); }
        // Refused for good (no longer shared, left, full): let go — the item was
        // logged either way, so there is nothing to tell the person mid-job.
        console.error('Shared descriptions: not accepted (' + code + ').');
        if (!_wordsSent(org, list, [], false)) skip.add(org);
        return step();
      }
      const d = res.data && typeof res.data === 'object' ? res.data : {};
      if (!_wordsSent(org, list, Array.isArray(d.fixed) ? d.fixed : [], true)) skip.add(org);
      return step();
    });
  };
  return Promise.resolve().then(step).catch(() => false).then((ok) => { _wordsBusy = false; return ok; });
}

// Off the waiting list. Taken: kept on the list here until the next read brings the
// cloud's own row for it; one that had been fixed is remembered as fixed.
function _wordsSent(org, list, fixed, taken) {
  const rec = _wordsMine();
  if (!rec) return false;
  const went = new Set(list.map(_wordsKeyOf));
  const q = rec.q.filter(x => x.o !== org || !went.has(_wordsKeyOf(x.w)));
  const orgs = Object.assign({}, rec.orgs), cur = orgs[org];
  if (taken && cur) {
    const marks = fixed.map(f => _wordsRow([f && f[0], null, f && f[1]])).filter(r => r && r[2]);
    const off = new Set(marks.map(r => r[0]));
    const have = new Set(cur.rows.filter(r => r[1] !== null).map(r => r[0]));
    const add = list.map(w => [_wordsKeyOf(w), w]).filter(r => !off.has(r[0]) && !have.has(r[0]));
    const gone = new Set(add.map(r => r[0]).concat([...off]));
    orgs[org] = { n: cur.n, rows: cur.rows.filter(r => !gone.has(r[0])).concat(add, marks) };
  }
  return _wordsSave({ u: rec.u, orgs, q, ok: rec.ok });
}

// With the businesses (business.js businessRead): what this phone owes, then only what
// is newer than it holds. A project without the V178 SQL, or a failed read, changes
// nothing. Resolves whether anything changed.
function wordsRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  const have = {};
  return wordsSend(c, uid).then(() => {
    const rec = _wordsMine();
    if (rec) Object.keys(rec.orgs).forEach((o) => { if (rec.orgs[o].n) have[o] = rec.orgs[o].n; });
    return c.rpc('business_words', { have });
  }).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    const now = wordsLoad(), mine = now.u === uid;
    const orgs = mine ? Object.assign({}, now.orgs) : {};
    let changed = false;
    Object.keys(d).forEach((o) => {
      const x = d[o], cur = orgs[o];
      if (!businessValidId(o) || !x || !Number.isSafeInteger(x.n) || !Array.isArray(x.rows)) return;
      // ⚠ Another read got there while this answer was on its way: its list is newer.
      if ((cur ? cur.n : 0) !== (have[o] || 0)) return;
      const by = new Map(x.all === true || !cur ? [] : cur.rows.map(r => [r[0], r]));
      x.rows.map(_wordsRow).filter(Boolean).forEach((r) => {
        by.delete(r[0]);
        if (r[1] !== null || r[2]) by.set(r[0], r);   // taken off, and nothing to remember: gone
      });
      orgs[o] = { n: x.n, rows: [...by.values()] };
      changed = true;
    });
    if (!changed && mine) return false;
    if (!_wordsSave({ u: uid, orgs, q: mine ? now.q : [], ok: now.ok })) return false;
    _wordsRepaint();
    return changed;
  });
}

// Only the businesses I'm in: the rest comes off this phone, with anything still owed
// to it, as soon as the list of businesses has been read.
function wordsKeep() {
  const rec = wordsLoad();
  if (!rec.u) return false;
  const mine = rec.u === businessLoad().u ? new Set(businessList().map(b => b.id)) : new Set();
  const orgs = {};
  Object.keys(rec.orgs).forEach((o) => { if (mine.has(o)) orgs[o] = rec.orgs[o]; });
  const q = rec.q.filter(x => mine.has(x.o));
  if (Object.keys(orgs).length === Object.keys(rec.orgs).length && q.length === rec.q.length) return false;
  _wordsSave({ u: rec.u, orgs, q, ok: rec.ok });
  return true;
}

// Never under somebody typing (MAP rule 3), and never the test screen.
function _wordsRepaint() {
  if (['businessWords', 'cloudBusiness', 'settingsDescriptions'].indexOf(state.view) === -1) return;
  if (state.descTextMode || document.getElementById('name-sheet-input')) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '')) return;
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}

function wordsRefresh() {
  const uid = _bizUid();
  if (!uid) return Promise.resolve(false);
  return _bizClient().then((c) => wordsRead(c, uid)).catch(() => false);
}

// ============================================================================
// Likely typos — for everyone, whichever list
// ============================================================================
// What a description is checked against: every word of the built-in list (data.js
// DEFAULT_DESCRIPTIONS) and these — words, names and makes that turn up on PAT jobs and
// would otherwise look like a slip for one of those ("heated" for "heater", "drier" for
// "dryer"). A word here is never pointed out. Add to it freely.
const TYPO_KNOWN = `
 accordion adaptor adjustable aerator airer alarm alba aluminium amplifier amplifiers ampoule amstrad analyser antenna anvil
 apple aquarium aroma aruba aspirator auto autoclave automatic axia baby backpack badge bagger bain bait balance balancer band
 bang banner barbecue barrier basic bass bath bathroom batten battery beacon beamer beater bedside beer bells belt bench bidet
 bike binatone binder binding biscuit bissell blackboard blade bladeless blanket blast bleeper blender blower bluetooth board
 bobbin bodyfat boiler bollard bone booklet booster boosters bosch bottle bottom bouncy boxed brabantia brazing bread breaker
 breast breathalyser breeze breville brewer bridge broadcast brother brush bubble buffer buffet bulb bunsen burner bush butcher
 button cabinet cable caddy cake calculator candle candy canon canopy capper caravan card carpet cart carton carving cash casio
 casserole caster catering cauldron ceiling cement centre centrifuge ceramic chain chair chandelier chapati charge charged
 charger charging chemical chest chicken chiller chip chipper chocolate chop chopper christmas chrome cigarette cinema cisco
 citrus clamp clamps classroom cleaner clear climber clipper clippers clock cloth clothes cocktail coffee coil collar collator
 comb combi combination commercial commode compact compactor composter compressor computer condenser conditioner conference
 console contact control controller convector converter cooking cooktop cooler copier corded cordless corridor counter court
 cradle crane cream creaser creative crepe crimper crock crockery cross crumb crusher cubicle cultivator cupboard curler
 curtain curve cutter cutting cycle daikin dancer darkroom data deburrer decoder decorative deep defibrillator degreaser
 dehydrator delonghi demister demolition denon dental dentist desk desktop detector device dewalt dictaphone diffuser digital
 digitiser dimmer dipper disc disco dish dispenser display distribution dock docking door doorbell dosing double dough doughnut
 downlight downlighter drainer draper dresser drier driers drill drinks drive driver drum dryer dryers drying dual dumbwaiter
 dust duster dyson earth easel edger electric electrical electronic element eliminator elliptical embosser endoscope engine
 engraver entry epilator epson equaliser etcher evaporator evolution exercise exhaust extended extension external extract
 extractor eyebrow eyelet facial fader fairground fairy false fascia fax feather feeder fellowes fence fencer festool festoon
 fibre figure filled filter finisher firepit fireplace fish flaker flasher flask flat flatbed flex flexible flood floodlight
 floor floss fluorescent flyer flymo fogger folder folding follow fondue foot fork fountain frame franking freestanding freezer
 freezers french frequency fridge fridgemaster front frother frozen fruit fryer fryers frying fume function furnace fused games
 gaming garage garden garland gate gauss gazebo generator gigabit glass glazing globe glue goblet gold golf granite grater
 griddle griddles grill grille grinder grinders grinding grooming grow guard guillotine guitar gun hacksaw hair half halo
 halogen hammer hamper hand handheld handset hanger hanging hard hatch haze head headboard headlamp headlight headphone
 headphones headset hearth heat heated heater heaters heating heavy hedge hedgetrimmer heel held helmet henry hewlett high
 hitachi hob hockey hoist holder home hood hoover hopper horizontal hose hospital hostess hotdog hotplate hound hours house
 hover huawei humax hybrid hydraulic illuminated illuminator imaging immersion impact incubator indoor induction industrial
 inflator infrared infuser injector inkjet insect inspection inspector instant insulated intel intercom internal internet
 intruder inverter ionic ionizer ipad iphone iron ironing isolator jabra jack jacket jacuzzi jaw jointer jukebox karaoke
 karcher kebab kegerator kenwood kettle keypad kiln kiosk kitchen knife kodak label labeller lacquer ladder laminating lamp
 lance lantern large laser lathe lava lawnmower lead leads leaf leather lectern left lenovo lens letter letterbox level
 levelling lifeline lifter light lightbox lighter lighting lights liner loader locker loft logger logic logik logitech london
 lone loom loop loudspeaker louvre lower lowering machine machinery magnet magnetic magnifier magnifying mains maker makita
 mandoline mangle manifold marantz marie marker marquee masher massage massager master mats matting mattress meat media medical
 medium meeting megaphone megger merchandiser mercury metabo metal meter meters micro microfiche microphone microscope midi
 miele milk milkshake milling milwaukee mincer mini minibar mirka mirror mister mitre mixer mixing mobile model money monitor
 monitors mono mop morphy mosquito motor motorised moulder mount mounted moving mower mulcher multi multimeter nail nailer
 napkin nappy nebuliser neck needle neon nespresso netgear nibbler night nikkai nikon nilfisk nintendo noodle note notebook
 numatic nursery office ohmmeter oil omelette onetouch opener optic optical oral orange orbital organ outdoor outlet outside
 oven overhead overlocker oxygen packer paddle pads pager paging paint pallet panasonic pancake panel panini paper parcel pass
 pasta pasteuriser patch patient patio pedestal peeler pencil pepper percolator perforator personal petrol philips phone photo
 photography piano pickup pill pillar pinball pioneer pipe pizza planer planter plantronics plasma plate player playstation
 plinth plotter plug pneumatic poacher point pointer polisher polycom pond pool popcorn porridge portable post potato potters
 pottery pourer power powerbank powered premium prep presentation press presser prestige printer printers printing processor
 professional profiler profiling projection prong proof proofer prover pulley pulse pulveriser pump punch punchbag puncher
 purifier quad quartz quiet rack raclette radial radiator radio radios rail railway ram range razor reader reading rear
 receiver rechargeable reciprocating recliner reclining record recorder rectifier recycling reed reel reflector reflow
 refrigerator register regulator reheater relaxer relay remote remover repeater resuscitator retractable rework rexel ribbon
 rice richards right ring riser rivet riveter roast roaster robot rocker rodder rodding roland roller room rope rotary
 rotisserie round roundabout router rowing russell ryobi sack safe salamander salon salt samovar sampler samsung sandblaster
 sander sanders sandwich sanitiser satellite saucepan sauna sausage scale scales scanner scanning scooter scoreboard scrambler
 screwdriver scroll scrubber scuttle seal sealer sealing seat security sensor serving sewage sewing shaker shaper shark sharp
 sharpener sharpeners shaver shaving shed shelf shelving shoe shovel showcase shower shredder shrink siemens sieve sign signal
 silver simmer single sink siren site skimmer skype sled sleeve slicer slide slider slush slushie small smart smoke smoker
 smoothie smoothing snooker snow soaker soap socket soda sodastream softener soil solar solder sony sorter sorting sound soup
 sous spa spaghetti spare spark sparkler speaker specimen spectrum spice spin spiral spit split splitter spooler spot spotlight
 spray sprayer spreader spring sprinkler squeezer stacker stain stair stairlift stamp stamper stand standard standing stapler
 stapling star starter static station steam steamer step stereo steriliser sterilizer sterling stick stilts stirrer stirring
 stone stool stopper storage stove straightener strapper strapping streamer street stretcher strimmer string strip stripper
 strobe studio submersible suction suctioning sugar sump sunbed sunlamp super supervisor supply surface surge swan sweeper
 swimming swing switch switches syringe system table taco tag talkie tank tanning tannoy tape tapper taps tarmac task tassimo
 tattoo tea technics tefal telephone telescopic television temperature tens teppanyaki terminal tested tester therapy thermal
 thermocycler thermometer thermostatic thicknesser ticket tiger tile till tiller time timer timing toaster toastie toner tong
 tongs tool topper torch tortilla toshiba total touch towel towels tower tracer tracing track tracking tractor train trainer
 transceiver transformer transmitter travel tray treadmill tree trimmer triple triton trolley trough trouser tube tumbler
 tunnel turbo turnstile turntable twin twister typewriter ubiquiti ultrasonic ultrasound ultraviolet under underblanket
 underfloor underwater unit uplighter upper upright urn vacuum valve vaporiser variable variac varnish vent ventilator vertical
 vibrating vibration vibrator video viewer viewing viking vinyl volt vortex waffle walkie wall wallpaper wand warehouse warmer
 warming wash washer waste water waver wax webcam weeder weighing welder welding wharfedale wheel wheelchair whirlpool white
 whiteboard wide winch winder window wine wiper wireless wiring woks wood woodchipper woofer work worker workshop worktop
 wrapper wrapping wreath writer xbox xerox yamaha yealink yoghurt zanussi zapper zebra zeiss zoom
`.trim().split(/\s+/);

// Common ones too far from the right word to be found by counting slips.
const TYPO_COMMON = { vacume: 'vacuum', vaccume: 'vacuum', extention: 'extension', lede: 'lead', frige: 'fridge', flourescent: 'fluorescent' };

let _typoKnown = null;   // Map: first letter → [words]
function _typoWords() {
  if (_typoKnown) return _typoKnown;
  const all = new Set(TYPO_KNOWN);
  DEFAULT_DESCRIPTIONS.forEach(d => d.toLowerCase().split(/[^a-z]+/).forEach((w) => { if (w) all.add(w); }));
  const by = new Map();
  all.forEach((w) => { if (!by.has(w[0])) by.set(w[0], []); by.get(w[0]).push(w); });
  _typoKnown = { all, by };
  return _typoKnown;
}

// How many slips apart (a letter missing, added, wrong, or two swapped), up to `most`;
// more than that → most + 1.
function _typoApart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let p2 = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, row[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      row[j] = v;
      if (v < low) low = v;
    }
    if (low > most) return most + 1;
    p2 = p; p = row;
  }
  return p[b.length];
}
function _typoMost(len) { return len < 5 ? 0 : (len < 8 ? 1 : 2); }

// The same word in another form — monitor / monitors, heated / heater — isn't a slip.
function _typoForms(a, b) {
  const s = (x) => x.replace(/(?:es|s)$/, ''), f = /(?:ings?|ers?|ors?|ed)$/;
  if (a === b + 's' || b === a + 's' || a === b + 'es' || b === a + 'es' || s(a) === s(b)) return true;
  const end = (x) => (f.exec(x) || [''])[0].replace('or', 'er').replace(/s$/, '');   // moniter / monitor IS a slip
  return f.test(a) && f.test(b) && end(a) !== end(b) && a.replace(f, '') === b.replace(f, '');
}

// The one known word a misspelt one is nearest to; '' when none. Two as near: the
// longer, a letter missed being the commonest slip (heatr: heater, not heat).
function _typoNearest(w) {
  const k = _typoWords(), most = _typoMost(w.length);
  if (Object.prototype.hasOwnProperty.call(TYPO_COMMON, w)) return TYPO_COMMON[w];
  if (!most || k.all.has(w)) return '';
  // Same first letter, or the first two swapped ("kteetle" no, "ekttle" yes).
  const pool = (k.by.get(w[0]) || []).concat((k.by.get(w[1]) || []).filter(x => w[1] !== w[0] && x[1] === w[0]));
  let best = '', at = most + 1, tie = false;
  for (const x of pool) {
    if (x.length < 4) continue;
    if (_typoForms(w, x)) return '';
    const d = _typoApart(w, x, most);
    if (d < at) { best = x; at = d; tie = false; }
    else if (d === at && d <= most) { if (x.length > best.length) { best = x; tie = false; } else if (x.length === best.length) tie = true; }
  }
  return at <= most && !tie ? best : '';
}

function _typoPair(a, b) { return [_wordsKeyOf(a), _wordsKeyOf(b)].sort().join('|'); }
function _typoSqueeze(k) { return k.replace(/[\s\-‐–]+/g, ''); }
function _typoLike(to, from) { return from === from.toUpperCase() && from.length > 1 ? to.toUpperCase() : (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to); }

// How often each of these is used on this phone's jobs: which of two is the odd one out.
function _typoUses(a, b) {
  const ka = _wordsKeyOf(a), kb = _wordsKeyOf(b);
  let na = 0, nb = 0;
  (state.sessions || []).forEach(s => ((s && Array.isArray(s.items)) ? s.items : []).forEach((it) => {
    const k = it ? _wordsKeyOf(it.itemType) : '';
    if (k === ka) na++; else if (k === kb) nb++;
  }));
  return na - nb;
}

// [{w: as it is on the list, to: what it looks like it should be}], in the list's order.
// Built once per list: it is asked for on every paint of a settings page.
let _typoMemo = { key: null, out: [] };
function typosFind(list) {
  const ok = wordsLoad().ok, memo = JSON.stringify([list, ok]);
  if (_typoMemo.key === memo) return _typoMemo.out;
  const said = new Set(ok), known = _typoWords().all;
  const own = new Map(), squeezed = new Map();   // what is right: as the built-in list spells it
  DEFAULT_DESCRIPTIONS.forEach((d) => { own.set(_wordsKeyOf(d), d); squeezed.set(_typoSqueeze(_wordsKeyOf(d)), d); });
  const here = new Map(), mine = new Map(), strange = new Map(), out = new Map();
  const add = (w, to) => { if (!out.has(w) && _wordsKeyOf(w) !== _wordsKeyOf(to) && !said.has(_typoPair(w, to))) out.set(w, to); };
  list.forEach((w) => { if (!here.has(_wordsKeyOf(w))) here.set(_wordsKeyOf(w), w); });

  list.forEach((w) => {
    const k = _wordsKeyOf(w);
    if (!k || own.has(k)) return;
    // the same words, spaced another way
    const q = _typoSqueeze(k);
    if (squeezed.has(q)) { add(w, squeezed.get(q)); return; }
    if (mine.has(q)) {
      const other = mine.get(q), mineWins = _typoUses(w, other) > 0;
      if (mineWins) { add(other, w); mine.set(q, w); } else add(w, other);
      return;
    }
    mine.set(q, w);
    // a word in it that is nearly a known one
    let changed = false;
    const to = _wordsClean(w).split(' ').map((part) => {
      if (!/^[A-Za-z]+$/.test(part)) return part;
      const near = _typoNearest(part.toLowerCase());
      if (near) { changed = true; return _typoLike(near, part); }
      return part;
    }).join(' ');
    if (changed) { add(w, here.get(_wordsKeyOf(to)) || own.get(_wordsKeyOf(to)) || to); return; }
    // a word nobody knows, nearly the same as another on the list in the same place
    const parts = k.split(' ');
    parts.forEach((p, i) => {
      if (p.length < 6 || !/^[a-z]+$/.test(p) || known.has(p)) return;
      const rest = parts.map((x, j) => (j === i ? '*' : x)).join(' ') + p[0];
      const seen = strange.get(rest) || [];
      for (const o of seen) {
        if (_typoForms(p, o.p) || _typoApart(p, o.p, _typoMost(Math.min(p.length, o.p.length))) > _typoMost(Math.min(p.length, o.p.length))) continue;
        const uses = _typoUses(w, o.w), wrong = uses ? (uses < 0 ? w : o.w) : (p.length > o.p.length ? o.w : w);   // the shorter; as long, the later one
        add(wrong, wrong === w ? o.w : w);
        break;
      }
      strange.set(rest, seen.concat([{ p, w }]));
    });
  });
  const res = list.filter(w => out.has(w)).map(w => ({ w, to: out.get(w) }));
  _typoMemo = { key: memo, out: res };
  return res;
}

// The card on either page. `where`: 'own' or 'shared'.
function typosHTML(list, where) {
  const all = typosFind(list), rows = all.slice(0, TYPOS_SHOWN);
  if (!rows.length) return '';
  return `
      <div class="settings-section" id="typos">
        <h2 class="h2">Likely typos (${all.length})</h2>
        <p class="muted">${where === 'shared' ? 'Fixing one changes the list for everyone. Items already logged don’t change.' : 'Tap Fix to put it right.'}</p>
        ${rows.map(r => `
        <div class="typo-row">
          <p class="typo-words"><s>${escapeHTML(r.w)}</s> <span aria-hidden="true">→</span> <strong>${escapeHTML(r.to)}</strong></p>
          <div class="typo-actions">
            <button class="btn-secondary" data-action="typo-fix" data-arg="${escapeHTML(r.w)}" aria-label="Fix ${escapeHTML(r.w)} to ${escapeHTML(r.to)}">Fix</button>
            <button class="link-btn" data-action="typo-ok" data-arg="${escapeHTML(r.w)}" aria-label="${escapeHTML(r.w)} is right">It’s right</button>
          </div>
        </div>`).join('')}
        ${all.length > rows.length ? `<p class="muted">And ${all.length - rows.length} more, once these are done.</p>` : ''}
      </div>`;
}

function _typoHere(w) {
  const shared = state.view === 'businessWords';
  return { shared, row: typosFind(shared ? wordsOf(_wordsUI().org).list : state.descriptions).find(r => r.w === w) };
}
// One tap. On the person's own list it is V95's fix: items in unlocked jobs that use
// the old spelling → it asks whether to change them too.
function typoFix(w) {
  const { shared, row } = _typoHere(w);
  if (!row) return Promise.resolve(false);
  if (shared) return wordsFix(row.w, row.to);
  descRenameAsk(row.w, row.to);
  return Promise.resolve(true);
}
function typoOk(w) {
  const { row } = _typoHere(w), rec = wordsLoad();
  if (!row) return;
  _wordsSave({ u: rec.u, orgs: rec.orgs, q: rec.q, ok: rec.ok.concat([_typoPair(row.w, row.to)]).slice(-500) });
  render();
}

// ============================================================================
// The business's page
// ============================================================================
function wordsMayManage(org) { const b = _wordsBiz(org); return !!b && _WORDS_MANAGE.indexOf(b.role) !== -1; }
// Businesses with a page: one that shares a list, or one with other people whose
// Owner I am. Never read (no V178 SQL, never signed in) → none: nothing new.
function wordsBusinesses() {
  if (!_wordsMine()) return [];
  return businessList().filter(b => wordsOf(b.id).on || (b.n > 1 && b.role === 'owner'));
}
function _wordsCount(n) { return n + (n === 1 ? ' description' : ' descriptions'); }

function _wordsUI() {
  if (!state.wordsUI || typeof state.wordsUI !== 'object') state.wordsUI = { org: '', from: '', find: '' };
  return state.wordsUI;
}

// The Business page's card.
function wordsBizHTML(b, i) {
  if (!b || !wordsBusinesses().some(x => x.id === b.id)) return '';
  const v = wordsOf(b.id);
  return `
        <div class="places-biz" id="biz-words-${i}">
          <p class="muted">${v.on ? 'Shared list: ' + _wordsCount(v.list.length) : 'No shared descriptions yet. Share yours, so nobody new starts from scratch.'}</p>
          <button class="backup-action-btn" data-action="words-open" data-arg="${escapeHTML(b.id)}">Descriptions ›</button>
        </div>`;
}

// On the person's own Descriptions page.
function wordsNoteHTML() {
  if (typeof _tut !== 'undefined' && _tut) return '';
  return wordsBusinesses().map((b) => {
    const on = wordsOf(b.id).on, name = escapeHTML(businessLabel(b));
    return `
      <div class="info-card kit-note">
        <p class="muted">${on ? `Jobs for ${name} suggest its shared descriptions first, then these. New ones typed there go on the shared list.` : `Everyone in ${name} uses their own descriptions.`}</p>
        <button class="link-btn" data-action="words-open" data-arg="${escapeHTML(b.id)}">${on ? 'See the shared list' : 'Share with the business'} ›</button>
      </div>`;
  }).join('');
}

function wordsOpen(org) {
  const ui = _wordsUI();
  if (typeof businessValidId !== 'function' || !businessValidId(org)) return;
  if (state.view !== 'businessWords') ui.from = state.view;
  ui.org = org; ui.find = '';
  setView('businessWords');
}
function wordsBack() { setView(_wordsUI().from === 'settingsDescriptions' ? 'settingsDescriptions' : 'cloudBusiness'); }

// Filtering touches the page in place (the keyboard stays up), and is kept through a fix.
function wordsFilter(v) { _wordsUI().find = String(v == null ? '' : v); descFilter(v); }

function renderBusinessWords() {
  const ui = _wordsUI(), org = ui.org, b = typeof businessList === 'function' ? _wordsBiz(org) : null;
  if (!b) {   // left it, or signed out: nothing of it is shown
    return `
    <div class="screen" id="words-page">
      ${renderSettingsSubHeader('Shared descriptions')}
      ${emptyStateHTML('briefcase', 'Nothing to show', 'You’re not in that business on this device any more.')}
    </div>`;
  }
  const v = wordsOf(org), manage = wordsMayManage(org), owner = b.role === 'owner', name = escapeHTML(businessLabel(b));
  if (!v.on) {
    return `
    <div class="screen" id="words-page">
      ${renderSettingsSubHeader('Shared descriptions')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0">${owner
    ? `Share a copy of your descriptions with everyone in ${name}. They’re suggested first on that business’s jobs, then each person’s own. Anything new typed on those jobs is added for everyone.`
    : `${name} doesn’t share its descriptions. Everyone uses their own.`}</p>
        ${owner ? '<button class="btn-primary" id="words-share" data-action="words-share">Share my descriptions…</button>' : ''}
      </div>
    </div>`;
  }
  const q = ui.find.trim().toLowerCase();
  const row = (w) => {
    const k = escapeHTML(w.toLowerCase()), hide = q && !w.toLowerCase().includes(q) ? ' style="display:none"' : '', text = `<span class="desc-row-text">${escapeHTML(w)}</span>`;
    return manage ? `<button class="desc-row" data-action="words-edit" data-arg="${escapeHTML(w)}" data-desc="${k}"${hide}>${text}<span class="desc-row-edit">${icon('pencil')}</span></button>`
      : `<div class="desc-row" data-desc="${k}"${hide}>${text}</div>`;
  };
  return `
    <div class="screen" id="words-page">
      ${renderSettingsSubHeader('Shared descriptions')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0" id="words-intro">Suggested first on jobs for ${name}, then your own. Anything new typed on those jobs is added here for everyone.</p>
      </div>
      ${manage ? typosHTML(v.list, 'shared') : ''}
      <div class="settings-section">
        <h2 class="h2">${_wordsCount(v.list.length)}</h2>
        ${manage ? '<p class="muted">Tap one to fix its spelling or take it off the list. Items already logged don’t change.</p>' : ''}
        ${v.list.length > 12 ? `<input aria-label="Find a description" class="input" id="words-filter" data-input-action="words-filter" value="${escapeHTML(ui.find)}" placeholder="Find a description" autocomplete="off" style="margin-bottom:10px">` : ''}
        <div class="desc-list">${v.list.map(row).join('')}</div>
        ${manage ? '<button class="btn-secondary kit-add" id="words-add" data-action="words-add">+ Add description</button>' : ''}
      </div>
      ${owner ? `<button class="link-btn danger" id="words-stop" data-action="words-stop">Stop sharing with ${name}</button>` : ''}
    </div>`;
}

// ---- changing it (3A) ----------------------------------------------------------------
// One call, then the list as the cloud now has it.
function _wordsDo(fn, args, done) {
  const org = _wordsUI().org;
  return _bizCall(fn, Object.assign({ o: org }, args), _WORDS_NEED).then((r) => {
    if (r === null) return false;
    return wordsRefresh().then(() => { render(); showToast(done); return true; });
  });
}

function wordsFix(old, to) {
  if (!wordsMayManage(_wordsUI().org)) return Promise.resolve(false);
  const w = _wordsClean(to);
  if (!w || w === old) return Promise.resolve(false);
  return _wordsDo('words_fix', { old, new: w }, 'Fixed for everyone');
}

function wordsEdit(w) {
  const org = _wordsUI().org;
  if (!wordsMayManage(org) || wordsOf(org).list.indexOf(w) === -1) return;
  openNameSheet({
    title: 'Fix description',
    blurb: `Changes it for everyone in ${businessLabel(_wordsBiz(org))}. Items already logged don’t change.`,
    value: w,
    maxlength: WORD_MAX,
    confirmLabel: 'Save',
    onConfirm: (v) => { wordsFix(w, v); },
    deleteLabel: 'Take off the list',
    onDelete: () => openConfirmSheet({
      title: `Take off "${w}"?`,
      message: `It’s no longer suggested to everyone in ${businessLabel(_wordsBiz(org))}. Items already logged keep it. If someone types it again, it comes back.`,
      confirmLabel: 'Take off',
      onConfirm: () => _wordsDo('words_remove', { old: w }, 'Taken off the list'),
    }),
  });
}

function wordsAdd() {
  const org = _wordsUI().org;
  if (!wordsMayManage(org)) return;
  openNameSheet({
    title: 'Add description',
    blurb: `Suggested to everyone in ${businessLabel(_wordsBiz(org))}.`,
    value: '',
    maxlength: WORD_MAX,
    confirmLabel: 'Add',
    onConfirm: (v) => {
      const w = _wordsClean(v);
      if (wordsOf(org).keys.has(_wordsKeyOf(w))) { showToast('That’s already on the list'); return; }
      _wordsDo('words_add', { list: [w], again: true }, 'Added for everyone');
    },
  });
}

// 4A: the Owner shares a copy of their own list, or stops.
function wordsShare() {
  const org = _wordsUI().org, b = _wordsBiz(org);
  if (!b || b.role !== 'owner') return;
  const list = state.descriptions.filter(d => _wordsClean(d)), long = state.descriptions.length - list.length;
  if (!list.length) { showToast('You have no descriptions to share yet'); return; }
  if (list.length > 5000) { showToast('A shared list holds 5,000 — take some off yours first'); return; }
  const typos = typosFind(state.descriptions).length;
  openConfirmSheet({
    title: 'Share your descriptions?',
    message: `A copy of your ${_wordsCount(list.length)} goes to ${businessLabel(b)}. Everyone there sees them on that business’s jobs, and anything new typed on those jobs is added. Yours stay as they are.`
      + (typos ? ` ${typos === 1 ? 'One looks' : typos + ' look'} like a typo — you can fix ${typos === 1 ? 'it' : 'them'} on the next page.` : '')
      + (long ? ` ${long === 1 ? 'One is' : long + ' are'} too long to share (over ${WORD_MAX} letters).` : ''),
    confirmLabel: 'Share', danger: false,   // V207: nothing is lost by it
    onConfirm: () => _wordsDo('words_share', { list }, `Shared with ${businessLabel(b)}`),
  });
}

function wordsStop() {
  const org = _wordsUI().org, b = _wordsBiz(org);
  if (!b || b.role !== 'owner') return;
  openConfirmSheet({
    title: 'Stop sharing?',
    message: `The shared list goes for everyone in ${businessLabel(b)}, with anything people have added to it. Everyone goes back to their own. Items already logged don’t change.`,
    confirmLabel: 'Stop sharing',
    onConfirm: () => _wordsDo('words_stop', {}, 'No longer shared'),
  });
}

// The database's refusals in plain words (business.js businessTeamError). '' = not
// ours — who may and a plan that has ended are V176's gate, said by places.js.
function wordsErrorWords(t) {
  const s = String(t || '');
  if (/(words_add|words_fix|words_remove|words_share|words_stop|business_words)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return WORDS_UPDATE_WORDS;
  if (/patgo_word_gone/.test(s)) return 'That’s no longer on the shared list — someone may have fixed it or taken it off.';
  if (/patgo_word_off/.test(s)) return 'The owner has stopped sharing this list.';
  if (/patgo_word_full/.test(s)) return 'The shared list is full (5,000). Take some off first.';
  if (/patgo_word_/.test(s)) return 'That didn’t go through — check it and try again.';
  return '';
}
