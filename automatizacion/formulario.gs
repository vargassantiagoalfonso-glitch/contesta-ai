/**
 * Contesta AI – Formulario de la web (prospectos)
 *
 * Entrada directa (?src=form): se comprueba todo aquí, porque lo que valida la página se puede saltar.
 *   - Consentimiento obligatorio, campos conocidos, longitudes y formato. Lo demás se descarta.
 *   - Dos campos trampa, duplicados del mismo día, tope por contacto y tope general por hora.
 *   - Lo que parece spam se guarda en Notion con prioridad Baja y sin correo: nunca se pierde un prospecto real.
 *   - Si falla el correo o Notion, el prospecto queda guardado y vigilarReceptor lo reintenta cada hora.
 * Los datos personales solo van al correo OPS_EMAIL y a Notion "Prospectos"; nunca a los registros de errores.
 */
const LEAD_CAMPOS = { name: 120, business: 160, phone: 40, email: 200, trade: 80, state: 40, city: 80, language: 20, lang: 5, page: 200, contact_pref: 10, consent: 10 };
const LEAD_CORREOS_HORA = 30;    // a partir de aquí se guarda en Notion sin un correo por cada uno
const LEAD_TOPE_HORA = 200;
const LEAD_TOPE_CONTACTO = 5;

function recibirFormulario_(b) {
  if (!b || typeof b !== 'object') return { ok: false, error: 'datos' };
  if (b.website || b._honey) return { ok: true }; // al robot se le contesta como si todo hubiera ido bien
  const d = limpiarLead_(b);
  if (d.consent !== 'yes') return { ok: false, error: 'consentimiento' };
  const tel = (d.phone || '').replace(/\D/g, '');
  if (!d.name || !d.business || !(d.email || d.phone)) return { ok: false, error: 'datos' };
  if (d.phone && (tel.length < 7 || tel.length > 15)) return { ok: false, error: 'datos' };
  if (d.email && !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(d.email)) return { ok: false, error: 'datos' };

  const huella = x => hmacHex_(x.toLowerCase(), prop('WEBHOOK_KEY', 'contesta-ai')).slice(0, 32);
  // El mismo formulario enviado dos veces el mismo día es un solo prospecto.
  const clave = 'form:' + huella([new Date().toISOString().slice(0, 10), d.business, d.phone || '', d.email || '', d.message || ''].join('\n'));
  if (/^hecho/.test(P.getProperty('pu_' + clave) || '') || P.getProperty('lead_' + clave)) return { ok: true, duplicado: true };
  if (contar_('c:' + huella(tel || d.email)) > LEAD_TOPE_CONTACTO) return { ok: false, error: 'rate' };
  const n = contar_('total');
  if (n > LEAD_TOPE_HORA) return { ok: false, error: 'rate' };
  if (n > LEAD_CORREOS_HORA) {
    d.sin_correo = 'yes';
    try { unaVez_('tope:' + hora_(), () => MailApp.sendEmail(prop('OPS_EMAIL', Session.getEffectiveUser().getEmail()), 'Formulario: muchos envíos en una hora', 'Hay más de ' + LEAD_CORREOS_HORA + ' envíos esta hora. Los siguientes se guardan en Notion sin correo.')); } catch (_) { /* el aviso no debe impedir guardar */ }
  }
  const r = procesarUnaVez_(clave, () => onLead(d, clave));
  if (r.ok) return r;
  if (r.error === 'en_curso') return { ok: true, duplicado: true };
  P.setProperty('lead_' + clave, JSON.stringify(d)); // si esto también falla, doPost responde ok:false y la página avisa
  return { ok: true, pendiente: true };
}

function limpiarLead_(b) {
  const d = {};
  const limpio = (v, max, re) => (v === undefined || v === null || typeof v === 'object' ? '' : String(v).replace(re, ' ').trim().slice(0, max));
  Object.keys(LEAD_CAMPOS).forEach(k => { const v = limpio(b[k], LEAD_CAMPOS[k], /[\u0000-\u001f\u007f\u2028\u2029]/g); if (v) d[k] = v; });
  const m = limpio(b.message, 2000, /[\u0000-\u0009\u000b-\u001f\u007f]/g); if (m) d.message = m;
  return d;
}

/** Señales claras de spam. No se rechaza: se aparta. */
function pareceSpam_(d) {
  const enlaces = s => (String(s || '').match(/https?:\/\/|www\.|\[url|<a\s/gi) || []).length;
  return enlaces(d.name) + enlaces(d.business) > 0 || enlaces(d.message) >= 3;
}

/** Guarda y avisa. Correo y Notion son independientes: si uno falla, el otro se hace igual y el que falló se reintenta. */
function onLead(b, clave) {
  const nombre = (b.business || b.negocio || b.name || 'Lead web').toString().slice(0, 120), spam = pareceSpam_(b);
  const una = (que, hacer) => (clave ? unaVez_(que + ':' + clave, hacer) : hacer());
  const fallos = [], intentar = f => { try { f(); } catch (err) { fallos.push(err); } };
  const pref = b.contact_pref === 'email' ? 'email' : 'teléfono';
  const nota = [['Mensaje', b.message], ['Prefiere', b.contact_pref && pref], ['Idioma', b.language], ['Estado', b.state], ['Página', b.page],
    ['Consentimiento', b.consent === 'yes' ? 'sí, ' + new Date().toISOString() : undefined]].filter(x => x[1]).map(x => x[0] + ': ' + x[1]).join('\n');

  if (!spam && !b.sin_correo) intentar(() => una('lead', () => MailApp.sendEmail(prop('OPS_EMAIL', Session.getEffectiveUser().getEmail()), 'Nuevo lead web: ' + nombre,
    ['Nombre: ' + (b.name || ''), 'Negocio: ' + nombre, 'Teléfono: ' + (b.phone || ''), 'Email: ' + (b.email || ''), 'Oficio: ' + (b.trade || ''), nota].join('\n'))));
  if (prop('NOTION_TOKEN')) intentar(() => una('notion', () => notionCreate(DB.prospectos, {
    'Empresa': title(nombre),
    'Estado': { status: { name: spam ? 'Descartado' : 'Respondió' } },
    'Fuente': sel('Inbound'),
    'Prioridad': sel(spam ? 'Baja' : 'Alta'),
    'Email': b.email ? { email: String(b.email) } : undefined,
    'Teléfono': b.phone ? { phone_number: String(b.phone) } : undefined,
    'Oficio': b.trade ? sel(mapOficio(b.trade)) : undefined,
    'Idioma': b.lang ? sel(String(b.lang).indexOf('es') === 0 ? 'ES' : 'EN') : undefined,
    'Ciudad': text(b.city || ''),
    'Contacto público': b.name ? text(b.name) : undefined,
    'Notas': text((spam ? '[POSIBLE SPAM, revisar] ' : '') + 'Formulario web\n' + nota),
    'Último contacto': date(new Date()),
    'Próximo paso': text(spam ? 'Revisar si es un prospecto real' : 'Responder en menos de 1 h por ' + pref),
  })));
  if (fallos.length) throw fallos[0];

  if (!spam && prop('AUTO_REPLY', 'off') === 'on' && b.email) una('auto', () => {
    const es = (b.lang || 'es').startsWith('es');
    MailApp.sendEmail(String(b.email),
      es ? 'Su recepcionista bilingüe – siguiente paso' : 'Your bilingual receptionist – next step',
      es ? 'Gracias por escribir. Llame a nuestra línea de demostración para oír cómo contestaría sus llamadas: ' + prop('DEMO_NUMBER', '') +
           '\nSi le convence, active su piloto gratis de 30 días (sin tarjeta): ' + prop('PILOT_LINK', '') +
           '\n\nEsta respuesta la envía nuestro asistente de IA; responda a este correo y le atendemos.'
         : 'Thanks for reaching out. Call our demo line to hear how your calls would be answered: ' + prop('DEMO_NUMBER', '') +
           '\nIf you like it, start your free 30-day pilot (no card): ' + prop('PILOT_LINK', '') +
           '\n\nThis reply was sent by our AI assistant; just reply and we will help.');
  });
  return { ok: true };
}

/** Reintenta los prospectos que no se pudieron entregar. Devuelve cuántos siguen pendientes. */
function reintentarLeads_() {
  const todas = P.getProperties(); let quedan = 0;
  Object.keys(todas).filter(k => k.indexOf('lead_') === 0).forEach(k => {
    const clave = k.slice(5);
    if (procesarUnaVez_(clave, () => onLead(JSON.parse(todas[k]), clave)).ok) P.deleteProperty(k); else quedan++;
  });
  return quedan;
}

const hora_ = () => new Date().toISOString().slice(0, 13);
function contar_(que) {
  const c = CacheService.getScriptCache(), k = 'form:' + que + ':' + hora_(), n = Number(c.get(k) || 0) + 1;
  c.put(k, String(n), 3700);
  return n;
}
