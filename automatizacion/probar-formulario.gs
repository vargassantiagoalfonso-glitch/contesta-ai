/**
 * Prueba del formulario dentro de Google, con el correo y la Notion reales y un prospecto inventado.
 * Se ejecuta a mano desde el editor; no se puede llamar desde internet. Crea 3 filas "PRUEBA" en Prospectos (pasarlas a
 * Descartado) y 2 correos a OPS_EMAIL. El resultado sale en el registro de ejecución.
 */
function probarFormulario() {
  const ronda = new Date().toISOString(), lineas = []; let fallos = 0;
  const lead = o => Object.assign({ name: 'PRUEBA Ficticia', business: 'PRUEBA Google - Techos Ficticios', phone: '(210) 555-0101', email: 'prueba-google@example.com', trade: 'Techos', state: 'TX',
    language: 'Español', message: 'PRUEBA INTERNA, no contactar. ' + ronda, contact_pref: 'phone', consent: 'yes', lang: 'es', page: '/es/', website: '' }, o);
  const enviar = o => JSON.parse(doPost({ parameter: { src: 'form' }, postData: { contents: JSON.stringify(lead(o)) } }).getContent());
  const ver = (que, r, bien) => { if (!bien) fallos++; lineas.push((bien ? 'OK     ' : 'FALLA  ') + que + ' -> ' + JSON.stringify(r)); };
  const filas = texto => notionQuery(DB.prospectos, { property: 'Notas', rich_text: { contains: texto } }).length;

  let r = enviar({ consent: 'no' }); ver('Sin consentimiento, rechazado', r, r.error === 'consentimiento');
  r = enviar({ phone: '12' }); ver('Teléfono inválido, rechazado', r, r.error === 'datos');
  r = enviar({ website: 'http://robot.test' }); ver('Robot, ignorado', r, r.ok === true);
  ver('Nada de lo anterior llegó a Notion', filas(ronda), filas(ronda) === 0);
  r = enviar(); ver('Prospecto correcto, aceptado', r, r.ok === true && !r.pendiente);
  r = enviar(); ver('El mismo envío otra vez, duplicado', r, r.duplicado === true);
  r = enviar({ message: 'SPAM ' + ronda + ' http://a.test http://b.test http://c.test' }); ver('Posible spam, apartado sin correo', r, r.ok === true && !r.pendiente);

  const buena = DB.prospectos; // solo cambia dentro de esta ejecución
  DB.prospectos = '00000000000000000000000000000000';
  r = enviar({ message: 'RECUPERACION ' + ronda }); DB.prospectos = buena;
  ver('Con Notion fallando, el prospecto queda guardado', r, r.ok === true && r.pendiente === true);
  const quedan = reintentarLeads_(); ver('Al volver Notion, se entrega solo', quedan, quedan === 0);

  let n = 0; for (let i = 0; i < 10 && n < 3; i++) { Utilities.sleep(2000); n = filas(ronda); }
  ver('Notion tiene 3 filas: correcta, spam y recuperada', n, n === 3);
  Logger.log(lineas.join('\n') + '\n' + (fallos ? fallos + ' con fallo' : 'Todo pasó'));
  if (fallos) throw new Error(fallos + ' pruebas con fallo');
}
