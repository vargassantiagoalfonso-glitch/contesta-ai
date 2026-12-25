# Versión 5 del Apps Script: solo el formulario

**Estado: publicada el 25 de diciembre de 2026 a las 9:59 (hora central)**, con la autorización expresa del titular y en la
misma dirección. No incluye el receptor verificado (`receptor/`), que se autoriza aparte: las llamadas de Retell siguen
entrando sin firma y no se puede activar ningún cliente.

Resultado de la prueba en producción, con datos inventados: 5 de 5. Llegaron 1 correo y 1 fila en Notion por el envío
correcto, ninguno por los rechazados y ninguno más por el repetido. La fila quedó en Descartado, el código de trabajo se
restauró en el editor con sus huellas comprobadas y `vigilarReceptor` está activo cada hora.

- `Codigo.gs` = la versión 4 publicada (commit `492d961`) con un único cambio, `v4-a-v5.patch`: el formulario pasa a
  `formulario.gs`. Las llamadas de Retell, Stripe y el consumo quedan idénticos; `comprobar.sh` lo demuestra.
- Se publica junto a `formulario.gs` y `puente.gs`. `puente.gs` aporta funciones comunes; su entrada queda inactiva.
- Misma dirección, mismos permisos y mismas propiedades.

```
automatizacion/publicacion-v5/comprobar.sh
CODIGO=publicacion-v5/Codigo.gs SOLO=Formulario node automatizacion/tests/receptor.test.js
```

## Publicar

1. Confirmar que la versión activa sigue siendo la 4 y que hay copia de lo publicado y de lo guardado.
2. Guardar `Codigo.gs` de esta carpeta en el editor y comprobar su huella.
3. Gestionar implementaciones > la implementación actual > Editar > Versión nueva > Implementar. La dirección no cambia.
4. Volver a guardar en el editor el código de trabajo y comprobar las huellas: las tareas programadas usan lo guardado.
5. Activadores > Añadir: `vigilarReceptor`, cada hora. Reintenta los prospectos que no se pudieron entregar. No usar
   `instalarTareas()`, que vuelve a crear las demás.
6. Hacer la prueba siguiente. Si algo falla, volver atrás.

No hacerlo entre las 9:00 y las 10:00 (hora central) ni los lunes antes de las 8:00: corren las tareas programadas.

## Prueba en la misma dirección

Datos inventados: negocio que empieza por `PRUEBA`, teléfono `(210) 555-01xx`, correo `@example.com`.

| | Envío | Debe pasar |
|---|---|---|
| 1 | Directo, sin consentimiento | `consentimiento`; ni fila ni correo |
| 2 | Directo, teléfono `12` | `datos`; ni fila ni correo |
| 3 | Directo, con el campo trampa | `ok`; ni fila ni correo |
| 4 | Desde la web real, correcto | Mensaje de éxito, 1 fila en Notion y 1 correo |
| 5 | El mismo envío otra vez | `duplicado`; sigue habiendo 1 fila y 1 correo |

Al terminar, la fila pasa a Descartado. No se envían llamadas ni pagos falsos a producción: eso solo se prueba en local.

**Seguir (go):** los 5 pasan, el correo y la fila llegan en menos de 1 minuto y no hay ejecuciones con error.
**Volver atrás (no-go):** falla el envío 4, hay duplicados, un dato personal aparece en los registros o hay ejecuciones con error.

## Vuelta atrás

1. Gestionar implementaciones > Editar > Versión 4 > Implementar. Tarda alrededor de un minuto y la dirección no cambia.
2. Enviar una vez el formulario de la web para confirmar que la 4 responde.
3. Dejar activo `vigilarReceptor` hasta que no quede ningún prospecto pendiente; lo que la 5 guardó se entrega igual.

Las copias exactas, con sus huellas SHA-256, están en los archivos del proyecto: `automatizacion/backups/2026-12-24/`.
