# Versión 6 del Apps Script: llamadas confirmadas con Retell

**Estado: publicada el 25 de diciembre de 2026 a las 10:14 (hora central)**, en la misma dirección y con la autorización
expresa del titular (opción "Confirmar cada llamada con Retell").

El aviso que llega a `/exec?src=retell` ya no se cree. De él solo se usa el `call_id`; los datos se piden a la API de Retell
(`GET /v2/get-call`) con nuestra clave. Si Retell no conoce la llamada, o no es de un agente nuestro, no hay correo ni fila.

- `Codigo.gs` = la versión 5 publicada con un único cambio, `v5-a-v6.patch`. Stripe, consumo e informes quedan idénticos;
  `comprobar.sh` lo demuestra.
- Se publica junto a `llamadas.gs` (nuevo), `puente.gs` y `formulario.gs`.
- Misma dirección, mismos permisos y mismo webhook en Retell. No necesita Cloudflare.

```
automatizacion/publicacion-v6/comprobar.sh
CODIGO=publicacion-v6/Codigo.gs SOLO=Llamadas node automatizacion/tests/receptor.test.js
CODIGO=publicacion-v6/Codigo.gs SOLO=Formulario node automatizacion/tests/receptor.test.js
```

| Ataque | Qué lo impide |
|---|---|
| Llamada inventada con el `agent_id` | Retell no conoce ese `call_id` |
| Cambiar el número, el cliente o los minutos de una real | Los datos del aviso se descartan; valen los de Retell |
| Repetir una llamada real | Cada `call_id` se procesa una vez |
| Avalancha de avisos | 300 consultas por hora; la llamada real que no quepa se recupera en la siguiente pasada |

`vigilarReceptor` revisa cada hora las llamadas de los últimos 3 días y registra las que falten, así que un fallo de Retell,
Notion o Google no pierde ninguna. También avisa si la clave no vale o si hay 5 o más avisos falsos.

## Publicar

1. **Una persona** copia en Retell > Settings > API Keys la clave que ya existe y la pega en Apps Script > Configuración del
   proyecto > Propiedades del script, con el nombre `RETELL_KEY`. Nunca en el chat, el repositorio ni una URL.
2. Guardar en el editor `llamadas.gs`, `puente.gs` y el `Codigo.gs` de esta carpeta, y comprobar sus huellas.
3. Gestionar implementaciones > la implementación actual > Editar > Versión nueva > Implementar. La dirección no cambia.
4. Volver a guardar en el editor `receptor-apps-script.gs`: las tareas programadas usan lo guardado.
5. Hacer la prueba siguiente. Si algo falla, volver atrás.

## Prueba en la misma dirección

| | Envío | Debe pasar |
|---|---|---|
| 1 | Llamada inventada con el `agent_id` de demostración | `desconocida`; ni fila ni correo |
| 2 | La misma con otro `call_id`, 5 veces | `desconocida`; ni fila ni correo |
| 3 | Aviso con el `call_id` de una llamada real ya registrada y datos cambiados | No añade fila ni correo |
| 4 | Una llamada de prueba real en Retell | 1 fila y 1 correo |
| 5 | Formulario de la web | Sigue funcionando |

**Resultado del 25 de diciembre, 10:15 a 10:17: pasa.**

- 1 y 2: 6 de 6 llamadas inventadas, `desconocida`; ni fila ni correo.
- 3: una llamada ya registrada, con los datos cambiados: `duplicado`; su fila sigue igual.
- 4: el aviso de una llamada real del 18 de diciembre que nunca se había registrado, con nombre, teléfono y minutos falsos:
  1 fila y 1 correo, con los datos verdaderos de Retell. Repetida 4 veces, 3 de ellas a la vez: nada nuevo.
- 5: formulario con datos inventados: 1 fila y 1 correo; sin consentimiento, rechazado; repetido, duplicado.
- Ejecuciones: 15 de 15 completadas, sin errores. `vigilarReceptor` a mano: completada, sin duplicar las 25 llamadas de los
  últimos 3 días.
- Sin gastar crédito, el aviso de la prueba 4 se envió a mano. Falta ver uno enviado por Retell con una llamada nueva; el
  webhook no se ha tocado y, si fallara, `vigilarReceptor` la recogería en menos de una hora.

**Volver atrás (no-go):** entra una falsa, no entra la real, o hay ejecuciones con error.

## Vuelta atrás

Gestionar implementaciones > Editar > Versión 5 > Implementar, y borrar la propiedad `LLAMADAS_CONFIRMADAS` para que
`validarClientes()` vuelva a responder `NO ACTIVAR`. La versión 5 acepta llamadas falsas: no puede haber clientes activos.

## Límites

- La clave de Retell da acceso completo a la cuenta de Retell; quien pueda editar el script puede leerla. Si se filtra: crear
  otra en Retell, cambiar `RETELL_KEY` y borrar la anterior.
- Una avalancha puede agotar la cuota diaria de Google y retrasar avisos hasta que se recupere. El receptor de Cloudflare
  (`receptor/`) lo aguanta mejor y queda como siguiente paso si hiciera falta.
- Si en Retell se cambia el almacenamiento para no guardar datos personales, los avisos llegarían sin nombre ni teléfono.
