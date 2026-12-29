# Manual técnico del Coordinador y TI

## PostventAXIS · Arquitectura, operación y backlog

Versión 1.0 · Diciembre 2026 · Desarrollos Constructivos AXIS · Uso interno

# 1. Resumen

PostventAXIS es una aplicación web (Next.js) publicada en Vercel, con autenticación y base de datos en Supabase. Las personas ingresan con Google; el directorio de usuarios, las obras, unidades, equipos, requerimientos, historial, fotos y documentos **reales** viven en Supabase y se comparten entre todos según su perfil. Los datos de ejemplo (y lo hecho desde la pantalla de pruebas) quedan solo en el navegador y no suman en estadísticas.

| Elemento | Valor |
|---|---|
| Producción | https://post-vent-axis.vercel.app |
| Repositorio | github.com/MattCuadros/PostVentAXIS (rama de producción: master) |
| Hosting | Vercel: despliega automáticamente cada push a master |
| Base de datos y Auth | Supabase, proyecto postVentaXIS (ref sjidudkwvoehmzlexldi, región us-east-1) |
| Ingreso con Google | Cualquier cuenta de Google verificada; solo entra quien está activo en el directorio |
| Responsable | Matías Cuadros, mcuadros@axisdc.cl |

# 2. Stack

| Capa | Tecnología | Notas |
|---|---|---|
| Framework | Next.js 16 (App Router, carpeta src/) | El "middleware" se llama proxy (src/proxy.ts). Leer node_modules/next/dist/docs antes de cambiar APIs. |
| UI | React 19, TypeScript estricto, Tailwind CSS 3 | Sin librerías de componentes; primitivos propios en src/components/ui. No migrar a Tailwind 4 sin migrar la configuración. |
| Marca | Manual de Uso de Marca AXIS 2024 | public/brand/formato-axis (tokens, logo, reglas). |
| Validación | zod 4 | Formularios y cuerpos de las rutas de servidor. |
| Gráficos | recharts 3 | Indicadores y estadísticas. |
| Calendario | FullCalendar 6.1 | Calendario del Jefe PostVenta. |
| Excel | SheetJS (xlsx) 0.20.3 | Importadores y exportaciones, carga bajo demanda. |
| PDF | pdfjs-dist 6 (lectura), pdf-lib (informes), tesseract.js 7 (OCR) | Carga de documentos e informe de estadísticas. |
| Correo | nodemailer 10 | Envío del informe de estadísticas por SMTP (opcional). |
| Auth y datos | Supabase (Postgres 17, Auth, Storage), @supabase/ssr y supabase-js | Sesión en cookies; reglas en la base (RLS y funciones). |
| Pruebas | Vitest 5 (unitarias), Playwright 1.63 (end-to-end) | npm run verify corre todo. |
| CI/CD | GitHub Actions + Vercel | verify.yml y merge-programado.yml. |

# 3. Arquitectura

## Aplicación

- **Rutas por perfil:** (propietario), (Jefe PostVenta), (adminobra) y (admin) son grupos de rutas. src/proxy.ts decide el acceso: sin sesión todo va a /login; cada perfil solo entra a su sección.
- **Capa de datos:** src/data/store.ts es un reducer puro con todo el estado; src/data/api.ts expone las operaciones (crear requerimiento, transiciones, importar documento, altas). Cada escritura sobre datos reales se envía primero a Supabase (sync_entities, que valida permisos) y luego se relee (load_state, filtrado por RLS); el código está en src/data/remote.ts. src/data/persistence.ts guarda en localStorage solo los datos de ejemplo.
- **Reglas de negocio:** máquina de estados en src/lib/ticket-status.ts; acceso a unidades y firma de conformidad en src/lib/unit-access.ts; tipos de obra en src/lib/project-types.ts; estadísticas en src/lib/zone-stats.ts (la pantalla, el Excel y el PDF usan los mismos cálculos).
- **Datos de ejemplo:** todo lo que viene de src/mocks/data.ts se marca "Ejemplo" y no suma en estadísticas (src/lib/example-data.ts).

## Rutas de servidor (src/app)

| Ruta | Uso |
|---|---|
| GET /auth/callback | Vuelta de Google: cambia el código por la sesión y vincula la cuenta con el directorio. |
| /auth/listo | Trae el perfil del directorio y abre la sesión en la sección del perfil. |
| POST /api/reports/pdf | Genera el informe PDF de estadísticas. |
| POST /api/reports/email | Envía el informe por SMTP (valida perfil, dominios, adjunto y frecuencia). |
| POST /api/geocode | Dirección a coordenadas (Nominatim, 1 solicitud por segundo). |
| POST /api/resolve-maps-link | Resuelve enlaces cortos de Google Maps (solo hosts permitidos). |
| POST /api/access/approve | Cierra una solicitud de acceso aprobada y avisa por correo a la persona (solo Coordinador). |
| /solicitud | Solicitud de acceso: teléfono y código enviado al correo. |
| /registro | Crear cuenta con correo y contraseña (Supabase Auth); el enlace de confirmación lleva a la solicitud de acceso. |
| /restablecer | Recuperar la contraseña con un enlace al correo. |
| /encargado/solicitudes | El Jefe PostVenta da de alta solicitudes como propietario. |
| /admin/nuevo-requerimiento, /admin/calendario, /admin/documentos, /admin/indicadores-obra | Fase 3: el Coordinador hace lo de los demás perfiles (y es Jefe PostVenta de todas las zonas) desde su sección. |
| /perfil | Mi perfil: datos, foto de perfil y cambio de teléfono con código al correo (todos los perfiles). |
| GET /api/verification/config | Indica si la verificación por código está disponible. |
| POST /api/verification/start y /confirm | Envían y confirman el código (solicitud o cambio de teléfono). |
| POST /api/access/request | Solicitud sin código (mientras la verificación no esté configurada). |
| POST /api/agent/chat | Asistente del propietario; hoy solo responde en desarrollo local. |

## Ingreso con Google (flujo)

1. /login muestra **Continuar con Google** si el proveedor Google está habilitado en Supabase Auth.
2. Google devuelve a /auth/callback; la función link_google_user() exige correo de Google verificado, dominio permitido y usuario activo en public.users.
3. /auth/listo carga session_profile() y abre la sesión. Si no corresponde, la sesión se cierra y /login muestra el motivo.
4. Fuera del modo pruebas, el proxy toma usuario y perfil de la sesión de Supabase y no de las cookies simuladas.

# 4. Base de datos (Supabase)

## Migraciones

| Migración | Contenido |
|---|---|
| 0001_schema y 0002_rls | Tablas del dominio y políticas de lectura por perfil (aplicadas desde la rama feat/supabase-datos). |
| 0003 y 0004 | Endurecimiento de funciones y de rls_auto_enable (aplicadas directamente en Supabase). |
| 0005_ingreso_google | auth_allowed_domains, link_google_user(), session_profile(), admin_upsert_user(). |
| 0007_storage_borrar_propios | Quien subió un archivo puede borrarlo. |
| 0009_telefono_y_verificacion | Teléfono y verificación en las solicitudes; tabla verification_codes (solo servidor). |
| 0010_cambio_telefono | app_settings y update_my_phone() (cambio de teléfono sin código mientras la verificación no esté configurada). |
| 0011_google_cualquier_dominio | El ingreso y la solicitud con Google aceptan cualquier dominio. |
| 0012_registro_con_contrasena | verified_identity(): Google o correo y contraseña confirmado; el Jefe PostVenta también lista y cierra solicitudes. |
| 0013_foto_de_perfil | users.avatar_url, update_my_avatar() y políticas de Storage para avatars/<uid>.jpg. |
| 0016_representante_obra | Tabla project_representatives (contacto del edificio o comunidad), visible solo para Coordinador y Jefe PostVenta de la zona; load_state y sync_entities lo leen y guardan. |
| 0017_cierre_de_obra | Checklist de cierre: closing_items (lista base de 8 documentos), closing_documents y closing_not_applicable; funciones closing_add_document, closing_review_document, closing_delete_document, closing_set_not_applicable y closing_save_item; archivos en Storage cierre/<obra>/<id> (carga el administrador de obra de esa obra o el Coordinador; leen además los Jefes PostVenta de la zona). work_crews suma rut, specialty, email y la evaluación final (fecha, nota, categoría, recomienda), que load_state y sync_entities leen y guardan. |
| 0018_comite_toda_la_obra | has_access_to_unit(): el administrador del recinto o presidente del comité (ADMIN_COMITE) asignado en una unidad accede a todas las unidades de esa obra (lectura RLS y escritura de sync_entities). |
| 0019_espacios_comunes | Tipo de unidad ESPACIO_COMUN: sin propietario (restricción), solo responsables ADMIN_COMITE (trigger) y has_access_to_unit() lo abre solo al administrador del recinto o comité de la obra. |
| 0020_cierre_enlaces_drive | closing_documents.link_url (solo https://drive.google.com o docs.google.com), file_path opcional (archivo o enlace, nunca ambos) y closing_add_link(): los documentos de cierre quedan en el Google Drive de Axis y Supabase guarda solo el enlace. |
| 0021_perfil_gerente | Perfil GERENTE (valor nuevo de app_role, en su propia transacción): lee lo mismo que el Coordinador en obras, unidades, requerimientos, responsables, usuarios y equipos (políticas RLS); no lee representante ni cierre de obra. sync_entities lo rechaza (solo lectura). El ADMIN pasa a llamarse Coordinador solo en pantalla. |
| 0022_obras_mixtas_y_otro | Tipos de obra HABITACIONAL_MIXTO y OTRO (valores nuevos de project_type) y columna opcional units.address (dirección propia de casas y locales, máx. 200). Ajusta load_state y sync_entities para leer y guardar la dirección. |
| 0023_obras_por_validar | Columnas projects.approval_status (APROBADA, PENDIENTE, RECHAZADA; por defecto APROBADA), requested_by_id y rejection_reason. sync_entities deja al ENCARGADO crear y corregir obras de sus zonas solo como PENDIENTE (no edita aprobadas ni el representante) y rechaza requerimientos nuevos en obras no aprobadas; load_state las devuelve. |
| 0024_perfil_supervisor | Valor SUPERVISOR de app_role (en su propia transacción). Las políticas de lectura que daban acceso al ENCARGADO por zona lo dan también al SUPERVISOR (obras, unidades, requerimientos, responsables, usuarios, equipos, zonas, casos especiales y representante). sync_entities le permite escribir requerimientos e historial de sus zonas; usuarios, obras, unidades, equipos y responsables lo siguen rechazando. |
| 0025_documento_oficio | Valor OFICIO de document_kind (oficio ordinario con informe técnico; cada petición es un requerimiento). |
| 0026_nuevos_origenes_falla | 13 orígenes de falla nuevos en ticket_categories (Sistema Eléctrico, Sistema Extracción y Clima, Cielo Falso, Estructuras Metálicas, cubiertas y muebles de cocina, muebles de closet y baño, artefactos eléctricos y sanitarios, accesorios de baño/cocina, veredas/elementos decorativos y mobiliario urbano). |
| 0027_bodegas | Tipo de unidad BODEGA (enum unit_type): bodegas con código (B-001 o 001), piso y torre opcional. |
| 0028_recorrido_guiado | Columna users.onboarding (avance del recorrido guiado) y RPC my_onboarding / save_my_onboarding: cada persona lee y guarda solo el suyo. |
| 0029_limites_envio_correo | Tabla mail_send_events y RPC take_mail_slot: máximo 10 propuestas de mejora y 10 informes por correo por persona y hora, contados en la base de datos. |
| 0038_respaldo_trabajo_pdf | Tipo de documento RESPALDO_TRABAJO: PDF adjunto al solicitar la recepción, visible también para el propietario. |
| 0037_respaldo_diario | Respaldo diario: backup_export (datos y estructura), backup_files y backup_check_key, solo para service_role, y la tabla backup_keys con la huella de la clave. Las usa la Edge Function respaldo. |
| 0036_unidades_propias_por_indice | Reescribe my_accessible_unit_ids para buscar las unidades de la persona por índice. Misma regla de acceso; más rápida cuando muchos propietarios abren la app a la vez. |
| 0035_requerimientos_mal_ingresados | Columna tickets.discarded_at y tabla ticket_discards (quién, cuándo, motivo y restauración). La política tickets_read oculta los eliminados a todos los perfiles; se gestionan con discard_ticket, restore_ticket y discarded_tickets (solo ADMIN). El trigger tickets_free_folio asigna el siguiente correlativo libre si el propuesto ya existe. |
| 0032_acta_conformidad | Tipo de documento ACTA_RECEPCION: el Jefe PostVenta cierra un requerimiento en «Esperando conformidad» adjuntando el acta firmada (PDF o imagen). |
| 0015_encargado_solo_aprueba | El Jefe PostVenta puede aprobar solicitudes (como propietario); rechazar queda solo para el Coordinador. |
| 0014_telefono_solo_con_codigo | Elimina update_my_phone(): el teléfono solo cambia confirmando un código enviado al correo registrado. |
| 0008_solicitudes_acceso | Tabla access_requests y funciones request_access(), list_access_requests() y resolve_access_request(). |
| 0006_datos_reales | Categorías de falla, load_state() (lectura filtrada por RLS), sync_entities() (escritura validada por perfil en una transacción) y bucket privado "postventa" para fotos y documentos. Es la base de la fase 1, que la app ya usa. |

Los archivos de 0005 y 0006 están en supabase/migrations. Cualquier cambio de esquema debe quedar como migración en el repositorio y aplicarse con la herramienta de migraciones de Supabase.

## Reglas de acceso

| Perfil | Lee | Escribe (sync_entities) |
|---|---|---|
| Coordinador | Todo | Todo; no puede quitarse su propio perfil ni desactivarse. |
| Jefe PostVenta | Obras, unidades, equipos y requerimientos de sus zonas; propietarios vinculados | Unidades, equipos, requerimientos, historial y responsables de sus zonas; solo registra propietarios. No crea obras. |
| Propietario | Sus unidades y requerimientos | Ingresar requerimientos de sus unidades y dar o rechazar la conformidad. |
| Administrador de obra | Sus obras, sin datos personales | Nada (solo lectura). |
| Gerente | Todas las zonas: obras, unidades, requerimientos, responsables, usuarios y equipos (no representante ni cierre) | Nada (solo lectura). |

Las claves públicas (URL y clave publicable) están en src/lib/supabase/config.ts. La clave service role **nunca** va en el repositorio ni en variables NEXT_PUBLIC_.

# 5. Variables de entorno (Vercel)

| Variable | Uso | Valor por defecto |
|---|---|---|
| NEXT_PUBLIC_MODO_PRUEBAS | false apaga la pantalla de pruebas y activa la sesión verificada por Supabase. | Encendido |
| NEXT_PUBLIC_GOOGLE_LOGIN | false oculta el ingreso con Google. | Encendido |
| NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Reemplazan el proyecto Supabase por defecto. | Proyecto postVentaXIS |
| REPORT_SMTP_HOST, REPORT_SMTP_PORT, REPORT_SMTP_SECURE, REPORT_SMTP_USER, REPORT_SMTP_PASS, REPORT_FROM | Envío del informe de estadísticas por correo. Sin ellas, la app descarga el PDF y abre un correo para enviarlo a mano. | Sin configurar |
| REPORT_ALLOWED_DOMAINS | Dominios a los que se puede enviar el informe. | axisdc.cl |
| SUPABASE_SERVICE_ROLE_KEY | Clave de servidor de Supabase (Settings → API). La usan solo las rutas de verificación por código; nunca con NEXT_PUBLIC_. Junto con SMTP activa la verificación de correo y teléfono. | Sin configurar |
| ACCESS_NOTIFY_EMAILS | Quién recibe el aviso de nuevas solicitudes de acceso (separados por coma). Si se define, reemplaza la lista por defecto. Los avisos usan la misma cuenta SMTP del informe. | mcuadros@axisdc.cl, cplaza@axisdc.cl |

Las variables NEXT_PUBLIC_ se fijan al compilar: después de cambiarlas hay que volver a desplegar.

# 6. Desarrollo, pruebas y despliegue

## Trabajo local

1. npm install
2. npm run dev (http://localhost:3000)
3. Antes de cada commit: npm run typecheck, npm run lint y npm run build. npm run verify corre todo, incluidas las pruebas end-to-end.

## Ramas y despliegue

- Cada funcionalidad en su propia rama (feat/… o fix/…); nunca directo a master.
- **Merge programado a las 04:00 (hora de Chile):** el workflow "Merge programado" con instant=false publica de inmediato el aviso de mantenimiento en la app y fusiona la rama a las 04:00, solo si pasan todas las pruebas.
- **Despliegue inmediato:** el mismo workflow con instant=true corre las pruebas y fusiona al instante. Se usa cuando Matías lo pide.
- Vercel publica cada push a master. El estado del último despliegue queda en public/mantenimiento.json.

## Pruebas

| Tipo | Dónde | Cantidad actual |
|---|---|---|
| Unitarias (Vitest) | tests/unit | 21 archivos, 144 pruebas |
| End-to-end (Playwright) | tests/e2e | 13 archivos, 46 pruebas; un solo worker por las grabaciones de video |

# 7. Operación (procedimientos)

## Dar acceso a una persona de Axis

1. Ingresar con Google como Coordinador.
2. Usuarios, luego Nuevo usuario, con su correo @axisdc.cl y su perfil.
3. La persona entra con **Continuar con Google**.

## Correos de Supabase Auth (cuentas con contraseña)

La confirmación de cuentas nuevas y la recuperación de contraseña las envía Supabase Auth. El correo por defecto de Supabase tiene un límite muy bajo (pocos correos por hora): en Supabase → Authentication → Emails → SMTP Settings configurar la misma cuenta SMTP de Axis, y en URL Configuration mantener https://post-vent-axis.vercel.app/auth/callback en las redirecciones permitidas.

## Activar la verificación por código (correo y teléfono)

Configurar en Vercel las variables REPORT_SMTP_* (envío de correos) y SUPABASE_SERVICE_ROLE_KEY, y volver a desplegar. Desde ese momento, las solicitudes y los cambios de teléfono se confirman con un código de 6 dígitos enviado al correo. Mientras no esté configurado, nadie puede cambiar su teléfono desde Mi perfil (prevención: no existe un cambio sin código). El código confirma el correo; el teléfono queda confirmado por la persona, pero no se valida por SMS.

## Nombrar otro Coordinador

Desde Usuarios, editar a la persona y cambiar su perfil a Coordinador. Si no hay ningún Coordinador con acceso, hacerlo en Supabase: update public.users set role = 'ADMIN' where lower(email) = 'persona@axisdc.cl';

## Proyecto Supabase pausado

El plan gratuito pausa el proyecto tras días sin uso. Mientras esté pausado, el botón de Google no aparece y el resto de la app sigue en modo pruebas. Se reactiva desde el panel de Supabase (Restore project). Para producción se recomienda el plan Pro, que no se pausa.

## Respaldo diario en Google Drive

Todos los días cerca de las 12:00 (hora de Chile), un programa de Google Apps Script en la cuenta del Coordinador guarda una copia en su Drive, en la carpeta privada «Respaldo PostventAXIS». Corre en los servidores de Google: no depende de que un equipo esté encendido.

| Carpeta | Contenido | Se conserva |
| --- | --- | --- |
| Datos | postventaxis-AAAA-MM-DD.json.gz: todas las tablas y la estructura de la base | 30 días, y la primera copia de cada mes por 12 meses |
| Archivos | Fotos, videos, documentos y cápsulas; cada día solo lo nuevo o cambiado | Siempre |

- **Instalar:** en script.google.com crear un proyecto, pegar scripts/respaldo/respaldo-drive.gs, ejecutar instalar y vincular el código que muestra: insert into backup_keys (key_hash, label) values ('código', 'Drive del Coordinador'). Luego ejecutar respaldar para hacer la primera copia.
- **Anular el acceso:** borrar la fila de backup_keys. La clave vive solo en la cuenta de Google; en la base queda su huella.
- **Avisos:** llega un correo si una copia falla y otro el primer día de cada mes confirmando que funciona.
- **No se copia:** contraseñas ni cuentas de ingreso, códigos de verificación ni claves del servidor. La carpeta contiene datos personales: no compartirla.

## Recuperar desde un respaldo

scripts/respaldo/restaurar.mjs convierte la copia en SQL para revisarlo antes de ejecutarlo. Todo va en una transacción: si algo quedara sin su referencia, se cancela completo. Antes de recuperar, ejecutar respaldar para conservar el estado actual.

| Caso | Comando |
| --- | --- |
| Ver qué trae la copia | node scripts/respaldo/restaurar.mjs copia.json.gz resumen |
| Reponer algo borrado | … faltantes --tablas tickets,ticket_status_history --ids id,folio |
| Deshacer un cambio | … reemplazar --tablas tickets --ids id |
| Volver toda la base a ese día | … completo (se pierde lo hecho después) |
| Proyecto de Supabase nuevo | … nuevo (crea la estructura y carga los datos) |

Los archivos se vuelven a subir a su bucket con la ruta original: en Drive, los dobles guiones bajos (__) del nombre son las barras de la ruta. En un proyecto nuevo hay que configurar otra vez Auth, SMTP, las variables de Vercel y la Edge Function; las personas se vinculan por su correo al ingresar, y quienes usan contraseña crean una nueva.

## Salir de la etapa de pruebas

Con la fase 1 lista, basta con configurar NEXT_PUBLIC_MODO_PRUEBAS=false en Vercel y volver a desplegar.

## Revisar la configuración de Auth en Supabase

En Authentication, URL Configuration: Site URL https://post-vent-axis.vercel.app y, en Redirect URLs, https://post-vent-axis.vercel.app/auth/callback.

# 8. Backlog

| # | Ítem | Estado | Prioridad |
|---|---|---|---|
| 1 | Fase 1: datos reales en Supabase (requerimientos, obras, unidades, equipos, historial, fotos y documentos compartidos entre usuarios). | Lista (diciembre 2026) | Alta |
| 2 | Fase 2: solicitud de alta desde /login con Google o con correo y contraseña; queda pendiente hasta que el Coordinador (o el Jefe PostVenta, por definir) le asigna perfil. | Pendiente de definiciones | Alta |
| 3 | Fase 3: el Coordinador puede hacer todas las funciones de los otros perfiles (bandeja, calendario, carga de documentos, visitas e ingreso a nombre de un propietario). | Pendiente | Alta |
| 4 | Ingreso con correo y contraseña (src/data/auth.ts responde "no disponible"). | Parte de la fase 2 | Alta |
| 4b | Validar el teléfono por SMS (requiere un proveedor, por ejemplo Twilio). Hoy el código llega al correo. | Por decidir | Media |
| 5 | Eliminar el usuario temporal de prueba zz-prueba-temporal-claude@axisdc.cl (auth.users y public.users). | Pendiente de confirmación en Supabase | Alta |
| 6 | Confirmar Site URL y Redirect URLs de Supabase Auth (sección 7). | Pendiente | Media |
| 7 | Configurar SMTP en Vercel (REPORT_SMTP_*): lo usan el informe de estadísticas y los avisos de solicitudes de acceso. | Pendiente | Alta |
| 8 | Pasar Supabase a plan Pro antes de salir de pruebas. | Por decidir | Media |
| 9 | Asistente conversacional del propietario en producción (hoy solo en desarrollo local). | Pendiente | Baja |
| 10 | Retirar la rama feat/supabase-datos, reemplazada por las migraciones 0005 y 0006. | Pendiente | Baja |

## Decisiones abiertas

- ¿El Jefe PostVenta puede aprobar cualquier perfil o solo propietarios de su zona?
- ¿El ingreso con Google sigue limitado a @axisdc.cl y los propietarios usan correo y contraseña?
- ¿El Coordinador ingresa requerimientos a nombre de un propietario?

# 9. Seguridad

- La regla de quién entra y qué puede escribir vive en la base de datos (RLS y funciones security definer con search_path fijo), no solo en la interfaz.
- Las contraseñas nunca se guardan, registran ni salen de src/data/auth.ts.
- El administrador de obra nunca recibe nombres, correos ni teléfonos de propietarios.
- No se suben datos reales de clientes al repositorio (la carpeta examples/ queda solo en el equipo local, excluida con .gitignore).
- Los enlaces de Maps y la geocodificación no son proxies abiertos: hosts permitidos, redirecciones revalidadas y límites de tiempo.
