/* Contesta AI · site script (plain, no build step needed for this file) */
{
const CONFIG = {
  FORM_ENDPOINT: "https://script.google.com/macros/s/AKfycbylcZ3aVF-BxWMHVNE8yelEd1P9G0pw9lxDATqRCpXrFXZrhHb2N8m8d-hEpXqdZrwa_g/exec?src=form",
  EMAIL: "contestaia.oficial@gmail.com"
};
const TT = {
  es:{caller:'Cliente',detected:'Detectado',es:'Español',en:'Inglés',sent:'¡Gracias! Recibimos sus datos y le respondemos en menos de un día hábil.',pending:'¡Gracias! Estamos activando el formulario en estos días. Vuelva a intentarlo muy pronto.',err:'No pudimos enviar el formulario. Sus datos siguen aquí.',invalid:'Complete los campos marcados, por favor.',contact:'Escriba su teléfono o su email, según cómo prefiere que le contactemos.',consent:'Marque la casilla para que podamos contactarle.',sending:'Enviando…',mailSubject:'Solicitud de prueba gratis Contesta AI',mailLink:'Envíenos sus datos por email con un clic.'},
  en:{caller:'Caller',detected:'Detected',es:'Spanish',en:'English',sent:'Thanks! We got your details and will reply within one business day.',pending:'Thanks! We are switching the form on right now. Please check back shortly.',err:'We couldn\'t send the form. Your details are still here.',invalid:'Please fill in the required fields.',contact:'Please add your phone or email, depending on how you want us to reach you.',consent:'Please check the box so we can contact you.',sending:'Sending…',mailSubject:'Contesta AI free trial request',mailLink:'Send us your details by email in one click.'}
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.remove('no-js');

/* nav */
const nav = document.querySelector('nav.top');
const onScroll = () => nav.classList.toggle('solid', scrollY > 16);
onScroll(); addEventListener('scroll', onScroll, {passive:true});
const menu = document.getElementById('menu');
if (menu) menu.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', open);
});
document.querySelectorAll('.panel a').forEach(a => a.addEventListener('click', () => {nav.classList.remove('open'); menu.setAttribute('aria-expanded', false)}));

/* language switch: one page, both languages */
const html = document.documentElement;
let meta = {}; try { meta = JSON.parse(document.getElementById('pagemeta').textContent) } catch(_) {}
const setLang = (l, save) => {
  html.lang = l;
  if (meta[l]) { document.title = meta[l].t; const d = document.querySelector('meta[name=description]'); if (d) d.setAttribute('content', meta[l].d) }
  if (save) try { localStorage.setItem('ca_lang', l) } catch(_) {}
  /* keep the address in step with the language: /roofing/ <-> /es/techos/ (same page, no reload) */
  if (meta[l] && meta[l].u && location.pathname !== meta[l].u && history.replaceState) {
    const h = location.hash.slice(1), hash = h ? '#' + (l === 'es' ? (h.endsWith('-es') ? h : h + '-es') : h.replace(/-es$/, '')) : '';
    const q = new URLSearchParams(location.search); q.delete('lang'); const qs = q.toString();
    try { history.replaceState(null, '', meta[l].u + (qs ? '?' + qs : '') + hash) } catch(_) {}
  }
};
setLang(html.lang === 'es' ? 'es' : 'en', false);
document.querySelectorAll('.langbtn').forEach(b => b.addEventListener('click', () => {
  setLang(html.lang === 'es' ? 'en' : 'es', true);
  nav.classList.remove('open'); if (menu) menu.setAttribute('aria-expanded', false);
}));
/* anchors: #join in Spanish means #join-es */
const fixHash = () => {
  const h = location.hash.slice(1); if (!h) return;
  const want = html.lang === 'es' ? (h.endsWith('-es') ? h : h + '-es') : h.replace(/-es$/, '');
  const el = document.getElementById(want); if (el && want !== h) el.scrollIntoView();
};
addEventListener('load', fixHash); addEventListener('hashchange', fixHash);

/* forwarding guide: put the visitor's number into the dial codes (stays in the page, nothing is sent) */
document.querySelectorAll('.fwdnum').forEach(inp => inp.addEventListener('input', () => {
  const digits = inp.value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''), n = digits.length === 10 ? digits : '';
  document.querySelectorAll('.fwdnum').forEach(o => { if (o !== inp) o.value = inp.value });
  document.querySelectorAll('.dial').forEach(c => { c.textContent = n ? c.dataset.code.replace(/N[UÚ]MERO|NUMBER/, n) : c.dataset.code });
}));

/* reveal */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target) } }), {threshold:.15, rootMargin:'0px 0px -6% 0px'});
document.querySelectorAll('.rv,[data-seq]').forEach(e => io.observe(e));

document.querySelectorAll('main[data-l]').forEach(root => {
const L = root.dataset.l === 'es' ? 'es' : 'en', SFX = L === 'es' ? '-es' : '', T = TT[L];
const $ = id => document.getElementById(id + SFX);
/* live call demo */
const dataEl = $('calls');
if (dataEl) {
  const CALLS = JSON.parse(dataEl.textContent);
  const wave = $('wave'), log = $('log'), chip = $('chip'), who = $('who'), notif = $('notif'), tabs = $('tabs');
  for (let i = 0; i < 34; i++) { const b = document.createElement('i'); b.style.setProperty('--h', (14 + Math.round(Math.abs(Math.sin(i*1.7)*Math.cos(i*.4))*30)) + 'px'); b.style.animationDelay = (-(i%7)*.13) + 's'; $('bars').appendChild(b) }
  let cur = 0, run = 0, secs = 0;
  setInterval(() => { secs++; $('clock').textContent = Math.floor(secs/60) + ':' + String(secs%60).padStart(2,'0') }, 1000);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const drawTabs = () => { tabs.innerHTML = CALLS.map((c,i) => `<button role="tab" type="button" aria-selected="${i===cur}" data-i="${i}">${c.tab}<span class="pg"></span></button>`).join('') };
  tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) play(+b.dataset.i) });
  const bubble = m => {
    const d = document.createElement('div'); d.className = 'msg ' + m[0];
    const s = document.createElement('small'); s.textContent = m[0] === 'a' ? 'Contesta AI' : T.caller; d.appendChild(s);
    const t = document.createElement('span'); d.appendChild(t); log.appendChild(d);
    while (log.children.length > 6) log.firstChild.remove();
    return t;
  };
  const setLang = code => { chip.textContent = code; chip.classList.add('flash'); who.textContent = T.detected + ': ' + (code === 'ES' ? T.es : T.en); setTimeout(() => chip.classList.remove('flash'), 1400) };
  const showN = c => { $('nT').textContent = c.done[0]; $('nD').textContent = c.done[1]; notif.classList.add('show') };
  async function play(i) {
    const my = ++run; cur = i; secs = 0; drawTabs();
    const c = CALLS[i]; log.innerHTML = ''; who.textContent = '';
    /* hide the previous call's card at once, so its text never shows next to the new business */
    notif.style.transition = 'none'; notif.classList.remove('show'); $('nT').textContent = ''; $('nD').textContent = ''; void notif.offsetWidth; notif.style.transition = '';
    $('biz').textContent = c.biz;
    const pg = tabs.children[i].querySelector('.pg');
    if (reduce) { c.m.forEach(m => { bubble(m).textContent = m[2] }); setLang(c.m[c.m.length-1][1]); showN(c); return }
    let last = '';
    for (let k = 0; k < c.m.length; k++) {
      if (my !== run) return;
      const m = c.m[k];
      pg.style.width = (k / c.m.length * 100) + '%';
      if (m[1] !== last) { setLang(m[1]); last = m[1] }
      wave.className = 'wave ' + m[0];
      const s = bubble(m);
      if (m[0] === 'a') {
        s.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; await wait(650); if (my !== run) return; s.textContent = '';
        for (const ch of m[2]) { if (my !== run) return; s.textContent += ch; await wait(15) }
      } else { s.textContent = m[2]; await wait(300 + m[2].length * 22) }
      if (my !== run) return;
      wave.className = 'wave'; await wait(420);
    }
    pg.style.width = '100%'; showN(c);
    await wait(4200); if (my !== run) return;
    if (CALLS.length > 1) play((i + 1) % CALLS.length);
  }
  drawTabs();
  const start = new IntersectionObserver(es => { if (es[0].isIntersecting) { start.disconnect(); setTimeout(() => play(0), 500) } });
  start.observe(log);
}

/* ROI calculator */
const calc = $('calc');
if (calc) {
  const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
  const upd = () => {
    const calls = +$('cMiss').value, rate = +$('cRate').value, val = +$('cVal').value;
    $('oMiss').textContent = calls; $('oRate').textContent = rate + '%'; $('oVal').textContent = fmt(val);
    const jobs = calls * 4.33 * rate / 100, rev = jobs * val;
    $('rRev').textContent = fmt(rev); $('rJobs').textContent = jobs.toFixed(1);
  };
  calc.addEventListener('input', upd); upd();
}

/* form */
const f = $('lead');
const syncReq = () => { if (!f) return; const v = (f.querySelector('[name=contact_pref]:checked') || {}).value || 'phone'; f.querySelectorAll('.req').forEach(r => r.hidden = r.dataset.for !== v) };
if (f) { f.querySelectorAll('[name=contact_pref]').forEach(r => r.addEventListener('change', syncReq)); syncReq() }
if (f) f.addEventListener('submit', async e => {
  e.preventDefault();
  const ok = $('ok'); ok.style.display = 'block'; ok.classList.remove('good');
  if (f._honey.value) return;
  if (![f.name, f.business].every(i => i.value.trim())) { ok.textContent = T.invalid; return }
  const pref = (f.querySelector('[name=contact_pref]:checked') || {}).value || 'phone';
  const ph = f.phone.value.trim(), em = f.email.value.trim();
  if ((pref === 'phone' && ph.replace(/\D/g, '').length < 10) || (pref === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))) { ok.textContent = T.contact; (pref === 'phone' ? f.phone : f.email).focus(); return }
  if (!f.consent.checked) { ok.textContent = T.consent; return }
  if (!CONFIG.FORM_ENDPOINT) { ok.textContent = T.pending; return }
  const data = Object.fromEntries(new FormData(f)); delete data._honey; data.consent = f.consent.checked ? 'yes' : 'no';
  data.lang = L; data.page = location.pathname; data.sent_at = new Date().toISOString();
  const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  ok.textContent = T.sending;
  // text/plain keeps it a "simple" request (no CORS preflight), which Apps Script requires
  const send = async () => {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(CONFIG.FORM_ENDPOINT, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(data), signal:ctl.signal});
      let j = {}; try { j = await r.json() } catch(_) {}
      if (r.ok && j.ok !== false) return 'ok';
      const e = String(j.error || '').toLowerCase();
      if (e.includes('consent')) return 'consent';
      if (e.includes('dato') || e.includes('invalid') || e.includes('valid')) return 'invalid';
      return 'retry';
    } catch(_) { return 'retry' } finally { clearTimeout(tm) }
  };
  let res = await send();
  if (res === 'retry') { await new Promise(r => setTimeout(r, 1500)); res = await send() }
  if (btn) btn.disabled = false;
  if (res === 'ok') { ok.textContent = T.sent; ok.classList.add('good'); f.reset(); syncReq(); return }
  if (res === 'consent') { ok.textContent = T.consent; return }
  if (res === 'invalid') { ok.textContent = T.invalid; return }
  /* the receiver is down: keep the form filled in and offer an email with the details already written */
  const lines = ['name','business','phone','email','contact_pref','trade','state','language','message'].filter(k => data[k]).map(k => k + ': ' + data[k]);
  const href = 'mailto:' + CONFIG.EMAIL + '?subject=' + encodeURIComponent(T.mailSubject) + '&body=' + encodeURIComponent(lines.join('\n') + '\nconsent: ' + data.consent + '\npage: ' + data.page);
  ok.textContent = T.err + ' ';
  const a = document.createElement('a'); a.href = href; a.textContent = T.mailLink; ok.appendChild(a);
});

});
}
