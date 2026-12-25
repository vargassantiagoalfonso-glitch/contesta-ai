// Ataques con llamadas inventadas o repetidas, en local y con datos inventados. Compara la entrada publicada hoy
// (publicacion-v5/Codigo.gs, cuya parte de Retell es idéntica a la versión 4) con el receptor verificado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { CLIENTES, deRetell, llamada, montar, SEC } from './banco.js';

const require = createRequire(import.meta.url), HARNESS = require.resolve('../../automatizacion/tests/harness.js');
/** Apps Script con el código que está publicado hoy en la parte de Retell. */
function publicado(props) {
  process.env.CODIGO = 'publicacion-v5/Codigo.gs';
  delete require.cache[HARNESS];
  try { return require(HARNESS).make(props); } finally { delete process.env.CODIGO; delete require.cache[HARNESS]; }
}
const directo = (g, cuerpo) => JSON.parse(g.api.doPost({ parameter: { src: 'retell' }, postData: { contents: cuerpo } }).s);
const conBanco = (nombre, fn) => test(nombre, async () => { const b = await montar(); try { await fn(b); } finally { await b.cerrar(); } });
const nada = async b => { await b.vaciar(); assert.equal(b.sobres.length, 0); assert.equal(b.google.mails.length, 0); assert.equal(b.filas('llamadas').length, 0); };

test('RIESGO DE HOY: con solo el agent_id, 30 llamadas inventadas entran y avisan', () => {
  const demo = publicado({ DEMO_AGENTS: 'agent_demo' });
  for (let i = 0; i < 30; i++) assert.equal(directo(demo, llamada({ id: 'falsa_' + i, agente: 'agent_demo' })).ok, true);
  assert.equal(demo.mails.filter(m => m.to === 'ops@contesta.test').length, 30);
  // Si ya hubiera un cliente dado de alta, el aviso falso le llegaría a él. Por eso no se activa ninguno todavía.
  const cliente = publicado({ CLIENTS: JSON.stringify(CLIENTES) });
  assert.equal(directo(cliente, llamada({ id: 'falsa' })).ok, true);
  assert.ok(cliente.mails.some(m => m.to === 'dueno@techosuno.test'));
});
test('HOY: la misma llamada repetida no duplica, pero con otro call_id sí entra', () => {
  const g = publicado({ DEMO_AGENTS: 'agent_demo' }), c = llamada({ id: 'real', agente: 'agent_demo' });
  directo(g, c); assert.equal(directo(g, c).duplicate, true); assert.equal(g.mails.length, 1);
  directo(g, c.replace('"real"', '"real_2"')); assert.equal(g.mails.length, 2);
});
conBanco('VERIFICADO: las mismas 30 llamadas inventadas se rechazan todas', async b => {
  const r = await Promise.all(Array.from({ length: 30 }, (_, i) => deRetell(b, llamada({ id: 'falsa_' + i }), i % 2 ? { firma: null } : { clave: 'key_del_atacante_0123456789' })));
  assert.deepEqual([...new Set(r.map(x => x.status))], [401]); await nada(b);
});
conBanco('VERIFICADO: una llamada real capturada y reenviada 20 veces cuenta una sola', async b => {
  const c = llamada({ id: 'capturada' }), firma = (t => `v=${t},d=${createHmac('sha256', SEC.RETELL_WEBHOOK_KEY).update(c + t).digest('hex')}`)(Date.now());
  for (let i = 0; i < 20; i++) assert.equal((await deRetell(b, c, { firma })).status, 200);
  await b.vaciar(); assert.equal(b.google.mails.length, 1); assert.equal(b.filas('llamadas').length, 1);
});
conBanco('VERIFICADO: la llamada capturada no sirve a los 6 minutos ni cambiando el número, el cliente o el identificador', async b => {
  const c = llamada({ id: 'capturada' }), ahora = Date.now();
  const firma = `v=${ahora},d=${createHmac('sha256', SEC.RETELL_WEBHOOK_KEY).update(c + ahora).digest('hex')}`;
  assert.equal((await deRetell(b, c, { ts: ahora - 6 * 60000 })).status, 401);
  for (const enviado of [c.replace('"capturada"', '"otra"'), c.replace('agent_uno', 'agent_dos'), c.replace('+12105550100', '+19005550100')]) {
    assert.notEqual(enviado, c); assert.equal((await deRetell(b, c, { firma, enviado })).status, 401);
  }
  assert.equal((await deRetell(b, c, { firma: firma.replace(`v=${ahora}`, `v=${ahora + 1000}`) })).status, 401);
  await nada(b);
});
conBanco('VERIFICADO: el atacante tampoco puede saltarse el receptor por la dirección antigua de Google', async b => {
  assert.equal(directo(b.google, llamada({ id: 'falsa' })).ok, false);
  assert.equal(directo(b.google, JSON.stringify({ puente: 'v1', ts: Date.now(), src: 'retell', clave: 'x', datos: llamada(), firma: '0'.repeat(64) })).error, 'firma');
  await deRetell(b, llamada({ id: 'buena' })); await b.vaciar(); assert.equal(b.google.mails.length, 1);
  assert.equal(directo(b.google, b.sobres[0]).duplicado, true); assert.equal(b.google.mails.length, 1);
});
