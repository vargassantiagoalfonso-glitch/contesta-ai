import { DurableObject } from 'cloudflare:workers';
import { hmac, registrar } from './util.js';

const MIN = 60_000, HORA = 60 * MIN, DIA = 24 * HORA;
const ESPERAS_MIN = [1, 5, 15, 60, 180, 360, 720, 1440, 1440, 1440]; // unos 5 días de reintentos
const GUARDAR = 35 * DIA;       // memoria de duplicados
const POR_TANDA = 10;
// Solo ASCII en el sobre: así la firma no depende de cómo decodifique Google los acentos.
const ascii = s => s.replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const MAX_FORM_IP = 5, MAX_FORM_TOTAL = 60; // por hora, ya pasado Turnstile

/**
 * Bandeja duradera: guarda cada evento verificado antes de responder "recibido", descarta duplicados y lo
 * entrega al Apps Script con reintentos. Al entregarlo borra los datos y conserva solo la clave.
 */
export class Bandeja extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS eventos (
        clave TEXT PRIMARY KEY, id TEXT NOT NULL, src TEXT NOT NULL, estado TEXT NOT NULL, datos TEXT,
        intentos INTEGER NOT NULL DEFAULT 0, proximo INTEGER NOT NULL, creado INTEGER NOT NULL,
        actualizado INTEGER NOT NULL, error TEXT);
      CREATE INDEX IF NOT EXISTS por_estado ON eventos (estado, proximo);
      CREATE TABLE IF NOT EXISTS contadores (clave TEXT, hora INTEGER, n INTEGER NOT NULL, PRIMARY KEY (clave, hora));
    `);
  }

  async recibir({ clave, id, src, datos, quien }) {
    const ahora = Date.now();
    const previo = this.sql.exec('SELECT estado FROM eventos WHERE clave = ?', clave).toArray()[0];
    if (previo && previo.estado !== 'muerto') return 'duplicado';
    if (quien) {
      const hora = Math.floor(ahora / HORA);
      if (this.#cuenta(`ip:${quien}`, hora) >= MAX_FORM_IP || this.#cuenta('form', hora) >= MAX_FORM_TOTAL) return 'limite';
      this.#sumar(`ip:${quien}`, hora); this.#sumar('form', hora);
    }
    // Si el emisor reenvía algo que se dio por perdido, vuelve a la cola.
    this.sql.exec(`INSERT INTO eventos (clave, id, src, estado, datos, proximo, creado, actualizado) VALUES (?, ?, ?, 'pendiente', ?, ?, ?, ?)
      ON CONFLICT (clave) DO UPDATE SET id = excluded.id, estado = 'pendiente', datos = excluded.datos, intentos = 0,
        proximo = excluded.proximo, actualizado = excluded.actualizado, error = NULL`,
      clave, id, src, ascii(JSON.stringify(datos)), ahora, ahora, ahora);
    await this.ctx.storage.setAlarm(ahora + 1);
    return 'nuevo';
  }

  rechazo(src, motivo) { this.#sumar(`rechazo:${src}:${motivo}`, Math.floor(Date.now() / HORA)); }

  async alarm() {
    const lista = this.sql.exec(`SELECT clave, id, src, datos, intentos FROM eventos
      WHERE estado = 'pendiente' AND proximo <= ? ORDER BY proximo, creado LIMIT ?`, Date.now(), POR_TANDA).toArray();
    for (const e of lista) {
      const error = await this.#entregar(e);
      const ahora = Date.now();
      if (!error) {
        this.sql.exec(`UPDATE eventos SET estado = 'entregado', datos = NULL, error = NULL, intentos = intentos + 1, actualizado = ? WHERE clave = ?`, ahora, e.clave);
        registrar('entregado', { src: e.src, id: e.id, intento: e.intentos + 1 });
        continue;
      }
      const espera = ESPERAS_MIN[e.intentos], muerto = espera === undefined;
      this.sql.exec('UPDATE eventos SET estado = ?, intentos = intentos + 1, proximo = ?, actualizado = ?, error = ? WHERE clave = ?',
        muerto ? 'muerto' : 'pendiente', ahora + Math.ceil((espera || 0) * Number(this.env.REINTENTO_UNIDAD_MS || MIN)), ahora, error, e.clave);
      registrar(muerto ? 'muerto' : 'reintento', { src: e.src, id: e.id, intento: e.intentos + 1, error });
    }
    this.#limpiar();
    const sig = this.sql.exec(`SELECT MIN(proximo) AS t FROM eventos WHERE estado = 'pendiente'`).one().t;
    // Siempre en el futuro: una alarma puesta a la misma hora que la que se está ejecutando se perdería.
    if (sig !== null) await this.ctx.storage.setAlarm(Math.max(sig, Date.now() + 10));
  }

  /** Devuelve null si el Apps Script confirmó este evento concreto; si no, un motivo corto. */
  async #entregar(e) {
    const { BRIDGE_URL: url, BRIDGE_SECRET: clave } = this.env;
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url || '') || (clave || '').length < 32) return 'puente_sin_configurar';
    try {
      const ts = Date.now(); // se firma de nuevo en cada intento: la firma caduca a los 5 minutos
      const firma = await hmac(clave, ['v1', ts, e.src, e.clave, e.datos].join('\n'));
      const res = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({ puente: 'v1', ts, src: e.src, clave: e.clave, datos: e.datos, firma }),
      });
      if (!res.ok) { await res.body?.cancel(); return `http_${res.status}`; }
      let r; try { r = await res.json(); } catch { return 'respuesta_no_json'; }
      if (r.ok === true && r.clave === e.clave) return null;
      return `puente_${String(r.error || 'sin_confirmar').replace(/\W/g, '').slice(0, 40)}`;
    } catch (err) { return err?.name === 'TimeoutError' ? 'tiempo_agotado' : 'red'; }
  }

  estado() {
    const ahora = Date.now(), desde = Math.floor(ahora / HORA) - 24;
    const cuantos = Object.fromEntries(this.sql.exec('SELECT estado, COUNT(*) AS n FROM eventos GROUP BY estado').toArray().map(r => [r.estado, r.n]));
    const viejo = this.sql.exec(`SELECT MIN(creado) AS t FROM eventos WHERE estado = 'pendiente'`).one().t;
    return {
      pendientes: cuantos.pendiente || 0, entregados: cuantos.entregado || 0, muertos: cuantos.muerto || 0,
      pendiente_mas_viejo_min: viejo === null ? 0 : Math.floor((ahora - viejo) / MIN),
      ultimo_recibido: Object.fromEntries(this.sql.exec('SELECT src, MAX(creado) AS t FROM eventos GROUP BY src').toArray().map(r => [r.src, new Date(r.t).toISOString()])),
      rechazos_24h: Object.fromEntries(this.sql.exec(`SELECT clave, SUM(n) AS n FROM contadores WHERE clave LIKE 'rechazo:%' AND hora >= ? GROUP BY clave`, desde).toArray().map(r => [r.clave.slice(8), r.n])),
      fallos: this.sql.exec(`SELECT src, id, estado, intentos, error FROM eventos WHERE error IS NOT NULL ORDER BY actualizado DESC LIMIT 10`).toArray(),
    };
  }

  async reintentar() {
    const ahora = Date.now();
    const n = this.sql.exec(`UPDATE eventos SET estado = 'pendiente', intentos = 0, proximo = ? WHERE estado IN ('muerto', 'pendiente')`, ahora).rowsWritten;
    if (n) await this.ctx.storage.setAlarm(ahora + 1);
    return this.estado();
  }

  #cuenta(clave, hora) { return this.sql.exec('SELECT n FROM contadores WHERE clave = ? AND hora = ?', clave, hora).toArray()[0]?.n || 0; }
  #sumar(clave, hora) { this.sql.exec('INSERT INTO contadores VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', clave, hora); }
  #limpiar() {
    const t = Date.now() - GUARDAR;
    this.sql.exec(`DELETE FROM eventos WHERE estado IN ('entregado', 'muerto') AND actualizado < ?`, t);
    this.sql.exec('DELETE FROM contadores WHERE hora < ?', Math.floor(Date.now() / HORA) - 48);
  }
}
