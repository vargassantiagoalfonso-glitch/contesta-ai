# Receptor verificado de Contesta AI

Cloudflare Worker que recibe las llamadas de Retell, los eventos de Stripe y el formulario web. Comprueba que son
auténticos, los guarda, descarta duplicados y los entrega al Apps Script (`automatizacion/`) en un sobre firmado.

```
Retell  ─ x-retell-signature ─┐
Stripe  ─ Stripe-Signature  ──┼─► Worker ─► bandeja duradera ─► sobre firmado ─► Apps Script ─► correo y Notion
Web     ─ Turnstile + límites ┘   (rechaza)   (duplicados y reintentos)   (puente.gs)
```

**Estado: probado en local y en el entorno aislado local. No está desplegado y producción sigue como antes.**

## Reglas

- Se rechaza por defecto: sin firma, sin secreto configurado o con cualquier duda, no pasa.
- Retell y Stripe se verifican con sus SDK oficiales sobre el cuerpo exacto. Las firmas caducan a los 5 minutos.
- Solo se responde 200 cuando el evento ya está guardado. Si no, Retell y Stripe reintentan por su cuenta.
- Un evento por llamada, sesión de pago, factura, intento de cobro o suscripción, aunque llegue varias veces.
- 10 reintentos hacia Google durante unos 5 días. Después queda como `muerto`, `vigilarReceptor` avisa por correo y
  `POST /reintentar` lo recupera.
- Datos mínimos: la transcripción y la grabación no se guardan ni se reenvían. Los datos se borran al entregarlos; los no
  entregados, a los 35 días. Los registros solo llevan identificadores.
- Pruebas y producción son Workers distintos, con base de datos y secretos distintos. Un evento de Stripe de prueba no
  entra en producción, ni al revés.

| Ruta | Quién | Qué exige |
|---|---|---|
| `POST /retell` | Retell | `x-retell-signature` |
| `POST /stripe` | Stripe | `Stripe-Signature` |
| `POST /form` | Web | origen permitido, Turnstile, 5/min y 5/h por visitante, 60/h en total |
| `GET /estado`, `POST /reintentar` | Operación | `Authorization: Bearer ADMIN_TOKEN` |
| `GET /salud` | Cualquiera | nada; solo dice que está vivo |

## Pruebas

```
cd receptor && npm ci && npm test            # Worker en workerd + código real del Apps Script; nada sale a internet
node automatizacion/tests/receptor.test.js   # lógica de negocio del Apps Script
```

### Entorno aislado

`contesta-ai-sandbox-receptor` ejecuta el código real de `src/` con Google sustituido por un puente simulado, llamadas y
facturas inventadas y secretos aleatorios que se destruyen al terminar. No toca la cuenta de Cloudflare, ni su subdominio,
ni producción.

```
cd receptor && npm run sandbox:local       # en este equipo
cd receptor && npm run sandbox:temporal    # en Cloudflare, con una cuenta temporal
```

La opción temporal usa `wrangler deploy --temporary`: una cuenta anónima sin usuario ni tarjeta que Cloudflare elimina
antes de 60 minutos si nadie la reclama. Crearla implica aceptar sus términos, así que exige
`ACEPTO_TERMINOS_CLOUDFLARE=si`. En GitHub Actions (`.github/workflows/receptor.yml`) está en `no` hasta que lo autorice
el titular. El enlace para reclamar la cuenta y los secretos nunca se escriben en el registro.

## Secretos

Los pone una persona en el panel del proveedor, nunca en el repositorio, el chat ni una URL.

| Worker (Settings > Variables and Secrets) | De dónde sale |
|---|---|
| `RETELL_WEBHOOK_KEY` | Retell > API Keys, la que lleva la etiqueta *webhook* |
| `STRIPE_WEBHOOK_SECRET` | Stripe > Webhooks > el destino nuevo > Signing secret |
| `TURNSTILE_SECRET` | Cloudflare > Turnstile > el widget (dominio `contesta-ai.pages.dev`) |
| `BRIDGE_URL` | URL `/exec` del Apps Script, sin parámetros |
| `BRIDGE_SECRET` | aleatorio de 32+ caracteres; el mismo va en `PUENTE_SECRETO` del Apps Script |
| `ADMIN_TOKEN` | otro aleatorio de 32+; el mismo va en `RECEPTOR_ADMIN` del Apps Script |

## Puesta en marcha

Cada paso se puede deshacer sin tocar los demás.

1. **Worker de pruebas permanente**, solo cuando haga falta probar con las firmas reales de Retell y Stripe. Se llama
   `contesta-ai-receptor-pruebas`, sin secretos responde 503 a todo y requiere autorización: crear el Worker y su token de
   despliegue. El subdominio de la cuenta no se cambia. Como lleva un nombre personal, esa URL solo se da a Retell y
   Stripe; el formulario público no pasa al receptor hasta tener una dirección sin ese nombre.
2. **Apps Script.** Añadir `puente.gs`, actualizar `receptor-apps-script.gs`, poner `PUENTE_SECRETO`, `RECEPTOR_URL` y
   `RECEPTOR_ADMIN`, y publicar una versión nueva con la misma URL. La entrada antigua sigue abierta: nada cambia todavía.
3. **Probar con servicios reales en modo prueba:** evento de prueba desde Stripe sandbox, una llamada de prueba en Retell y
   un envío del formulario desde la vista previa. Comprobar correo, Notion y `/estado`.
4. **Producción:** `npx wrangler deploy --env produccion`, con sus propios secretos.
5. **Cambiar un origen cada vez** y, cuando funcione, quitarlo de `ENTRADA_DIRECTA`:
   - Retell: Webhook URL del agente → `https://…/retell`. Luego `ENTRADA_DIRECTA = form,stripe`.
   - Formulario: aplicar `receptor/web/site-js.patch`, poner `FORM_ENDPOINT` y `TURNSTILE_SITEKEY` en `src/site.js` y
     ejecutar `src/build.py`. Luego `ENTRADA_DIRECTA = stripe`.
   - Stripe: destino → `https://…/stripe` con `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` y
     `customer.subscription.deleted`. Luego `ENTRADA_DIRECTA = no`.
6. Ejecutar `instalarTareas()` para activar `vigilarReceptor` cada hora.

## Vuelta atrás

- **Un origen:** volver a ponerlo en `ENTRADA_DIRECTA` y restaurar su URL anterior. Lo que quedó en la bandeja se entrega igual.
- **El Apps Script:** Gestionar implementaciones > versión 4, la que está publicada hoy.
- **El Worker:** Deployments > versión anterior > Rollback.

## Límites conocidos

- `workers.dev` no permite reglas de firewall. Un ataque masivo podría agotar las 100 000 peticiones diarias gratuitas;
  Retell reintenta 3 veces y Stripe varios días. Con dominio propio se añade una regla de límite.
- La API actual de Stripe ya no incluye la comisión en la factura. `comisionStripe_` la pide por `invoice_payments` con
  `STRIPE_KEY`; está probado con datos simulados, no con un pago real.
- Entre enviar un correo y anotar que se envió hay un instante en que un fallo de Google podría repetirlo.
