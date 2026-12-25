// Arnés de pruebas del receptor Apps Script en Node: simula Google (Mail, Properties, UrlFetch),
// Notion (bases en memoria) y Stripe. No toca producción ni envía nada real.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
// CODIGO=publicacion-v5/Codigo.gs prueba el código preparado para publicar en lugar del actual.
const SRC = [process.env.CODIGO || 'receptor-apps-script.gs', 'puente.gs', 'formulario.gs', 'llamadas.gs'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
const API = ['doPost', 'onRetell', 'onStripe', 'onLead', 'checkUsage_', 'revisarPruebas', 'validarClientes', 'metricasSemanales', 'informeSemanal', 'vigilarReceptor', 'registrarPago_', 'sinDatos_', 'recibirLlamada_', 'DB'];

function make(props = {}, opts = {}) {
  const store = Object.assign({ OPS_EMAIL: 'ops@contesta.test', NOTION_TOKEN: 'x', STRIPE_KEY: 'sk_test_x', COSTO_MIN: '0.13' }, props);
  const mails = [], stripeCalls = [], db = {}, cache = {};
  let now = opts.now ? new Date(opts.now) : new Date();
  const pageId = () => 'p' + Math.random().toString(36).slice(2, 10);
  const val = (p) => p == null ? null : p.rich_text ? p.rich_text.map(t => t.text.content).join('') : p.title ? p.title.map(t => t.text.content).join('') :
    p.date ? p.date.start : p.number !== undefined ? p.number : p.select ? p.select.name : p.status ? p.status.name : p.checkbox;
  const match = (row, f) => {
    if (!f) return true;
    if (f.and) return f.and.every(x => match(row, x));
    if (f.or) return f.or.some(x => match(row, x));
    if (f.timestamp === 'created_time') return row.created_time >= f.created_time.on_or_after;
    const v = val(row.properties[f.property]);
    if (f.rich_text) return v === f.rich_text.equals;
    if (f.date) return v != null && v >= f.date.on_or_after;
    return true;
  };
  const fetch = (url, o = {}) => {
    if (opts.fetch) { const r = opts.fetch(url, o); if (r) return { getResponseCode: () => r.code, getContentText: () => r.body }; }
    let code = 200, body = {};
    if (url.startsWith('https://api.notion.com/v1/')) {
      const p = url.slice(26), pl = o.payload ? JSON.parse(o.payload) : {};
      if (p === 'pages' && o.method === 'post') {
        const d = pl.parent.database_id; db[d] = db[d] || [];
        const row = { id: pageId(), created_time: now.toISOString(), properties: pl.properties };
        db[d].push(row); body = { id: row.id, url: 'https://notion.test/' + row.id };
      } else if (/^databases\/.+\/query$/.test(p)) {
        const d = p.split('/')[1]; body = { results: (db[d] || []).filter(r => match(r, pl.filter)), has_more: false };
      } else if (p.startsWith('pages/')) body = {};
    } else if (url.startsWith('https://api.stripe.com/v1/')) {
      stripeCalls.push({ url, payload: o.payload, method: o.method || 'get' }); body = { id: 'ii_test' };
      if (opts.stripeGet && !o.method) { const r = opts.stripeGet(url.slice(26)); if (r) body = r; }
    }
    return { getResponseCode: () => code, getContentText: () => JSON.stringify(body) };
  };
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in store ? store[k] : null), setProperty: (k, v) => { store[k] = String(v); },
      deleteProperty: k => { delete store[k]; }, getProperties: () => Object.assign({}, store) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    MailApp: { sendEmail: (to, subject, body) => { if (opts.correoCaido && opts.correoCaido()) throw new Error('Service invoked too many times: email'); mails.push({ to, subject, body }); } },
    UrlFetchApp: { fetch },
    CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'ops@contesta.test' }) },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Logger: { log: () => {} },
    Utilities: { formatDate: (d, tz, f) => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      const g = t => parts.find(x => x.type === t).value;
      if (f === 'H') return String(Number(g('hour')));
      if (f === 'u') return String({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[g('weekday')]);
      return `${g('year')}-${g('month')}-${g('day')}`; }, getUuid: () => 'uuid',
      // Como Google: devuelve bytes con signo.
      Charset: { UTF_8: 'utf8' }, computeHmacSha256Signature: (t, k) => [...new Int8Array(crypto.createHmac('sha256', k).update(t, 'utf8').digest())] },
    ScriptApp: { getProjectTriggers: () => [], getService: () => ({ getUrl: () => 'https://script.test/exec' }) },
    console,
  };
  // Fecha controlable: Date sin argumentos y Date.now() devuelven "now".
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now.getTime()); } static now() { return now.getTime(); } }
  ctx.Date = FakeDate;
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;this.__api={' + API.map(n => `get ${n}(){return ${n}}`).join() + '};', ctx);
  return { api: ctx.__api, mails, stripeCalls, db, store, setNow: d => { now = new Date(d); } };
}

let call = 0;
function retellCall(agent, mins, extra = {}, when) {
  call++;
  const end = when ? new Date(when).getTime() : Date.now();
  return { event: 'call_analyzed', call: { call_id: 'c' + call, agent_id: agent, from_number: '+12105550100',
    start_timestamp: end - mins * 60000, end_timestamp: end, duration_ms: mins * 60000,
    call_analysis: { custom_analysis_data: Object.assign({ caller_name: 'Cliente ' + call, problem: 'Gotera', resumen_para_el_dueno: 'Resumen ' + call }, extra) } } };
}
module.exports = { make, retellCall };
