# Prospectos en SEPA e integración con Campañas

## Qué hace cada sistema

Campañas elige a quién derivar, identifica la campaña y al participante, conserva el documento de consentimiento, envía su constancia y calcula el embudo por campaña. También conserva la cola de envíos pendientes si SEPA deja de responder.

SEPA recibe la derivación, identifica al prospecto, organiza la atención y devuelve el resultado por derivación. La gestión telefónica, el guion, las notas, la orientación y el enrolamiento viven en SEPA. La API externa solo da acceso a derivaciones de Campañas. Las credenciales de los usuarios del CRM se usan en la interfaz interna.

## Cómo opera el equipo de SEPA

1. En **Prospectos**, el equipo puede buscar por nombre, documento o celular y filtrar por fecha, estado, campaña u origen, responsable, motivo y llamadas pendientes.
2. En el alta manual, se registran nombre y celular de la persona de contacto, fecha y punto de ingreso. Se puede añadir una nota, asignar un agente y programar la llamada en hora de Lima. La persona de contacto puede ser un tercero. Estos datos quedan separados de la identidad del paciente.
3. En la ficha se pueden agregar contactos y nuevos ingresos, seleccionar la derivación en gestión y registrar comunicaciones entrantes y salientes. Cada gestión tiene su propia próxima llamada. Mi agenda agrupa por prospecto y muestra la más próxima del agente. Call center muestra las pendientes del equipo, incluidas las que faltan asignar.
4. Cada comunicación exige una nota. Para **Orientación** se exige además detallar la ayuda brindada. La guía recuerda identificación, seguro, atención, controles, necesidades y tratamientos sin cobertura. Se conservan canal, dirección, fecha, contacto, agente y resultado.
5. **No contestó** registra un intento. El cierre requiere una acción y un motivo. **No llamar** bloquea el contacto saliente para toda la persona y retira sus llamadas pendientes del módulo. Se permite atención entrante. Una nueva orientación a un caso cerrado conserva el cierre. Una reapertura queda registrada.
6. **Enrolar** abre el asistente. Solo el enrolamiento confirmado en la transacción de SEPA acredita la conversión. Se vincula el paciente con el prospecto y se conserva el historial. Los seguimientos clínicos continúan en Pacientes.

El monitoreo de SEPA incluye las nuevas llamadas y WhatsApp y las orientaciones explícitas. Las comunicaciones previas a la migración conservan su registro en los seguimientos originales, accesibles desde la ficha anterior. Se evita copiarlas de nuevo al monitoreo.

## Qué pide SEPA a Campañas

El servicio recibe JSON en `/api/v1/integrations/campaigns`. Cada solicitud lleva `Authorization: Bearer <credencial de servicio>`. Configurar `CAMPAIGNS_API_TOKEN` en el backend con un secreto aleatorio de al menos 32 caracteres, distinto de JWT. Sin esa variable la integración queda cerrada. La credencial es para un único CRM de Campañas de confianza y debe mantenerse fuera del navegador. Utilizar HTTPS.

| Grupo | Obligatorio | Opcional |
| --- | --- | --- |
| Envío | `externalReferralId` único y estable, `referredAt` con zona horaria, `referredBy.id` | `referredBy.name` |
| Participante | `participant.id` estable entre campañas, `fullName`, `phone` | `documentType` y `documentNumber` juntos |
| Campaña | `campaign.id`, `name` | `healthCenter` |
| Tamizaje | `screening.type`, `result` | `performedAt`, `priority`, `notes` |
| Consentimiento | `consent.granted` en true, `version`, `signedAt` con zona y `evidenceId` | La evidencia firmada queda en origen |

Celular peruano de nueve dígitos que empieza con 9, con prefijo +51 opcional. DNI de ocho dígitos, CE o CPP de nueve. La firma debe ser anterior o simultánea al envío y el envío no puede tener fecha futura. SEPA verifica la constancia recibida. La verificación independiente de la firma queda fuera del flujo.

### Ejemplo con datos ficticios

```json
{
  "externalReferralId": "DER-001",
  "participant": {"id":"P-045","fullName":"Participante de prueba","phone":"999999999"},
  "campaign": {"id":"C-008","name":"Jornada de prueba","healthCenter":"Centro de prueba"},
  "screening": {"type":"Tamizaje","result":"Requiere orientación","performedAt":"2026-01-05"},
  "consent": {"granted":true,"version":"1","signedAt":"2026-01-05T09:00:00-05:00","evidenceId":"DOC-015"},
  "referredBy": {"id":"U-012"},
  "referredAt":"2026-01-05T09:15:00-05:00"
}
```

## Qué expone SEPA

Todas las rutas de la tabla son relativas a la base externa. El parámetro `id` es el UUID **de la derivación en SEPA**.

| Operación | Respuesta o uso | Alcance |
| --- | --- | --- |
| POST /referrals | Aceptación inmediata con `accepted`, `result`, `prospectId`, `referralId`, `status`, `url` o error | A1–A5, D3–D5 |
| POST /referrals/validate | Validación de campos sin persistencia. La resolución de identidad se realiza al enviar | A7 |
| POST /referrals/batch | Objeto con `items` de 1 a 50 entradas. Cada resultado lleva su índice. Transacciones independientes | A6 |
| GET /referrals/{id} | Resumen actual, referencias originales, fechas, intentos e historial de estados | B1–B4, B6–B8 |
| GET /referrals/changes?cursor=0 | Hasta 100 resúmenes actualizados, `nextCursor` y `hasMore` | B5 |
| PATCH /referrals/{id}/contact | `actorId`, `revision` y `phone` para corregir el celular del contacto de origen | C1 |
| POST /referrals/{id}/reopen | `actorId`, `revision`, `reason`. Requiere cierre por datos erróneos y corrección posterior | C2 |
| POST /referrals/{id}/cancel | `actorId`, `revision`, `reason`. Conserva la persona, las demás derivaciones y el historial | C3 |
| GET /health | Disponibilidad del servicio y su base de datos | D2 |
| GET /catalogs | Estados y motivos de cierre admitidos | B2 |

### Identidad, atribución y reintentos

- Una persona puede tener varias derivaciones y contactos. Se compara el documento o el identificador global del participante. Un teléfono compartido por familiares nunca basta para unir personas. Si no existe un identificador común con un ingreso manual, puede requerirse conciliación humana.
- Usar el mismo `externalReferralId` y los mismos datos en un reintento. SEPA devuelve el recibo original incluso si el caso avanzó. Un cambio de contenido con la misma clave produce `409 DUPLICATE`. Para consultar el estado vigente usar el UUID recibido.
- `CREATED` indica alta, `EXISTING_PROSPECT` una nueva derivación asociada y `ALREADY_ENROLLED` un paciente ya inscrito. Los pacientes inactivos o fallecidos y los conflictos de identidad requieren revisión.
- La derivación seleccionada al enrolar queda `ENROLLED`. Las otras abiertas pasan a `ALREADY_ENROLLED`. Las que ya estaban cerradas mantienen su resultado. Si se enrola desde fuera de la ficha y se identifica el vínculo, se usa la abierta más reciente. Campañas debe contar una sola conversión por enrolamiento.
- Las correcciones externas se aplican al contacto de esa derivación y se bloquean ante una corrección local verificada. El CRM debe leer la última `revision` antes de corregir, reabrir o anular. Una versión desactualizada devuelve `409 STALE`. Los casos enrolados o anulados no admiten esas modificaciones.

### Sincronización y privacidad

Guardar `nextCursor` como texto después de procesar la página completa. Mientras `hasMore` sea verdadero, pedir la siguiente página. Repetir desde el último cursor guardado en cada ciclo. Se propone comenzar con intervalos de cinco minutos. El mecanismo implementado es consulta incremental. La frecuencia la determina Campañas.

Cada resumen incluye `externalCampaignId`, `externalParticipantId`, `externalReferralId`, `prospectId`, `referralId`, `status`, `activePatient`, `closureReason`, `contactAttempts`, `lastContactAttemptAt`, `receivedAt`, `firstContactAt`, `enrolledAt`, `closedAt`, `history`, `updatedAt`, `fieldUpdatedAt`, `updatedByAction`, `revision` y `url`. Los intentos cuentan comunicaciones salientes. El primer contacto excluye intentos sin respuesta y números equivocados. Las notas y la orientación quedan en SEPA. El enlace es relativo a la interfaz de SEPA y requiere sesión con permisos.

Estados posibles: `RECEIVED`, `IN_CONTACT`, `NOT_ENROLLED`, `ENROLLED`, `ALREADY_ENROLLED` y `CANCELLED`. Motivos: `DECLINED`, `UNREACHABLE`, `INVALID_DATA`, `NOT_ELIGIBLE`, `ORIENTATION_ONLY`, `DO_NOT_CONTACT`, `REFERRED_ELSEWHERE` y `OTHER`.

Los errores incluyen `code`, `message`, `retryable` y, cuando aplica, `errors` con campo y motivo. Corregir 400, revisar credencial para 401, reconciliar 404 o 409 y reintentar ante indisponibilidad 503 o caída de red. En lotes revisar cada resultado aunque el HTTP general sea 200.

| Código | HTTP | Cuándo | Qué hacer |
| --- | --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Falta un campo o tiene un valor inválido. `errors` indica cada campo y el motivo. | Corregir los datos y reenviar. |
| `UNAUTHORIZED` | 401 | Credencial ausente o inválida. | Revisar el token. |
| `NOT_FOUND` | 404 | La derivación o la ruta no existen. | Reconciliar. |
| `DUPLICATE` | 409 | Misma `externalReferralId` con contenido distinto. | No reenviar. Consultar la derivación original. |
| `AMBIGUOUS_IDENTITY` | 409 | Los datos coinciden con más de una persona o con un documento distinto. | Tratar como no entregada. Requiere conciliación en SEPA. |
| `REVIEW_REQUIRED` | 409 | La persona figura fallecida o inactiva. | Tratar como no entregada. Requiere revisión en SEPA. |
| `STALE` | 409 | La `revision` enviada está desactualizada. | Leer la derivación y reintentar. |
| `CLOSED`, `NOT_REOPENABLE`, `CORRECTION_REQUIRED`, `VERIFIED_CONTACT` | 409 | La derivación ya no admite esa modificación. | No reintentar. |
| `RATE_LIMITED` | 429 | Demasiadas solicitudes. | Reintentar con espera. |
| `UNAVAILABLE` | 503 | SEPA no está disponible o falló de forma inesperada. | Reintentar con la misma clave. |

Los rechazos **no se guardan en el CRM de SEPA**. Quedan solo en el registro del servicio, con el código, la ruta y los identificadores de origen (`externalReferralId`, campaña y participante), sin nombre, teléfono, documento ni credenciales. Un rechazo `AMBIGUOUS_IDENTITY` o `REVIEW_REQUIRED` no crea ninguna ficha en SEPA, así que Campañas debe conservarlo como no entregado y gestionarlo con el equipo de SEPA.

## Entrega y validación

Aplicar primero la migración del backend y después desplegar la interfaz. La migración conserva las fichas sin enrolar y enlaza sus contactos. La reversión elimina las nuevas tablas y requiere respaldo si ya hubo operaciones.

El script `scripts/test-prospects.mjs` usa una API local desechable con administrador de prueba, un agente y el catálogo de categorización. Requiere `TEST_SEPA_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` y `CAMPAIGNS_API_TOKEN`. Genera datos de prueba. Mantener las integraciones de salida desactivadas en ese entorno.

Antes de formalizar el contrato externo, confirmar que el identificador de participante es global, la regla de atribución entre campañas, el catálogo de tamizajes y prioridades, el alcance de la constancia y los permisos por sede. El contrato interno de la interfaz se actualiza por separado.

## Contrato externo v1.0.0

[OpenAPI de Campañas](../openapi/campanas.openapi.yaml) fija las diez operaciones. El script de integración valida las respuestas HTTP contra esta especificación. Las revisiones y los cursores son cadenas decimales de hasta 19 dígitos, dentro del rango de bigint de PostgreSQL. Campañas debe conservar el cursor como texto. La fecha de tamizaje conserva el día indicado en el dato de origen.

Para medir el primer contacto se usa una comunicación registrada en Prospectos. Un seguimiento creado al enrolar puede existir sin esa comunicación. En ese caso, `firstContactAt` sigue vacío. La conversión se acredita por separado a la derivación seleccionada. Campañas exige documento en su flujo actual, y SEPA acepta el par tipo y número como opcional en el contrato.
