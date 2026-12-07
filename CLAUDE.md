# PostventAXIS

Sistema de postventa/garantías inmobiliarias para Axis Desarrollos Constructivos. Frontend en Next.js; los **datos reales** viven en Supabase y los **de ejemplo** (semilla y pantalla de pruebas) solo en el navegador.

## Stack

- Next.js 16 (App Router, `src/` dir, alias `@/*`), React 19, TypeScript `strict: true`.
- Tailwind **v3** (no v4 — el `tailwind.config.ts` y `globals.css` del proyecto usan sintaxis v3: `@tailwind`, `theme.extend`, `@apply`). No cambiar a v4 sin migrar también esos archivos.
- Sin librerías de UI de terceros (sin Radix, sin shadcn, etc.): los primitivos (`Dialog`, `Tabs`, `Select`, etc.) se construyen a mano en `src/components/ui/` con Tailwind + elementos nativos del navegador (ej. `<dialog>`).
- Excepción: el calendario del encargado usa FullCalendar 6.1 (`@fullcalendar/*`), con estilos propios en `src/components/tickets/staff-calendar.css` (tokens de marca).
- Validación de formularios: `zod`. Gráficos (solo en `/admin`): `recharts`. Excel (`xlsx`, cargado bajo demanda): importadores de planillas y exportaciones (requerimientos del admin, estadísticas del encargado).
- Sin Prisma. El estado de la app vive en `src/data/` (store en memoria); lo real se lee y escribe en Supabase (ver "Datos reales en Supabase").

## Marca Axis

Antes de tocar cualquier UI, lee `public/brand/formato-axis/SKILL.md` y `public/brand/formato-axis/references/aplicaciones.md`. Resumen: azul `#003399` dominante, naranjo `#FF6600` solo como acento puntual (nunca como texto informativo ni fondo grande), gris `#CCCCCC` para bandas/contenedores. Tokens ya mapeados en `tailwind.config.ts` (`accent`, `brand.orange`, `surface`, `ink`, `line`, `success/warning/danger`). Componentes de marca ya existentes: `src/components/brand/{axis-logo,axis-band,tagline}.tsx` — no recrearlos, no alterar el logo.

## Dominio

- Tipos: `src/types/domain.ts` (espejo del futuro `schema.prisma`). Zonas tienen código y las obras un código único para folios `<OBRA>-<NNNN>-<ZONA>`; los tickets conservan origen reportado/confirmado y pueden marcarse como caso especial por personal.
- `Unit.ownerId: string | null`: una unidad puede no tener propietario todavía (carga masiva sin correo, o pendiente). Mostrar siempre "Sin propietario" en gris, nunca vacío. Se completa después: `UnitForm` en modo edición (`api.updateUnit`), `AssignOwnerDialog` desde el detalle del ticket, o reimportando el mismo CSV con el correo agregado (`src/lib/unit-import.ts`: dato faltante no bloquea, dato equivocado sí).
- **Responsables de una unidad** (`UnitResponsible[]`, colección `unitResponsibles`): además del titular (`Unit.ownerId`), una unidad puede tener familiares, un representante o el administrador del comité — la misma persona puede ser responsable de unidades de distintas obras. `src/lib/unit-access.ts` es la única fuente de verdad de quién puede ver/reportar (`unitsForUser`, `hasAccessToUnit`) y quién puede firmar la conformidad (`canSignForUnit`, `someoneCanSign`); úsalo siempre, no repitas la lógica. Un ticket no puede pasar a "En recepción" si nadie puede firmar (`StaffActions.transitionBlock`, ver `someoneCanSign`).
- Gestionar responsables (agregar/editar/quitar) es **solo superadministrador y el encargado de la zona de la unidad** (`canManageResponsibles`); se aplica también en `store.ts` (`CREATE/UPDATE/DELETE_RESPONSIBLE` rechazan a cualquier otro actor, no solo se ocultan en la interfaz). UI: `src/components/admin/unit-responsibles.tsx`, usado desde el detalle del ticket (staff) y desde las unidades de la obra (superadministrador).
- `TicketStatusHistory.actorCapacity`: calidad de quien actuó ("Titular", "Familiar (hijo)"…), guardada como texto fijo al momento (no se recalcula después). Se calcula en el reducer (`actorCapacityFor`) al crear o transicionar un ticket; null si quien actuó es personal Axis.
- El administrador de obra nunca ve nombres, correos ni teléfonos de titulares o responsables (solo unidad, torre y piso).
- Máquina de estados de tickets: `src/lib/ticket-status.ts` (`TRANSITIONS`, `availableTransitions`, `canTransition`, `STATUS_LABEL`, `STATUS_TONE`, `MAIN_FLOW`). Flujo: `INGRESADO → EN_REVISION → VISITA_INSPECTIVA → ASIGNADO → PROGRAMADO → EN_EJECUCION → EN_RECEPCION → CERRADO` (salida `NO_PROCEDE`). La visita inspectiva la registra el encargado de zona antes de asignar equipo; el diagnóstico queda visible en el detalle. La persistencia v8 migra tickets v7 en `ASIGNADO` sin visita a `EN_REVISION`, conserva su cuadrilla e historial.
- Datos semilla: `src/mocks/data.ts` (zones, categories, users, projects, units, crews, tickets, statusHistory).
- `Project.type` es obligatorio (`ProjectType`); `src/lib/project-types.ts` es la fuente única de etiquetas de obra/unidad, unidades permitidas, campos por unidad y nombre visible del rol. Obras habitacionales muestran "Propietario"; Retail, Institucional, Urbanización, Oficinas e Industrial muestran "Administrador". El rol interno sigue siendo `PROPIETARIO`.
- Tipos de obra: Habitacional extensión, Habitacional altura, Retail, Institucional, Urbanización, Oficinas e Industrial. Los importadores y la capa de datos rechazan unidades no permitidas; actualizar `allowedUnitTypes` y sus pruebas al cambiar estas reglas.

## Capa de datos (`src/data/`)

Store en memoria por `Context + useReducer`, sembrado desde `src/mocks/data.ts`:

- `store.ts` — estado + reducer puro (sin efectos secundarios).
- `store-context.tsx` — `DataProvider` (envuelve la app en `src/app/layout.tsx`).
- `api.ts` — funciones async (`getTickets`, `getTicket`, `createTicket`, `transitionTicket`, etc.) que envuelven `dispatch` con una latencia simulada corta (`src/lib/delay.ts`) y devuelven la entidad ya resuelta (el `id`/`folio` se genera antes de despachar, no se re-lee del estado tras el dispatch).
- `session-context.tsx` — usuario actual simulado, persistido en cookie `pv_user_id` para que `src/proxy.ts` (el "middleware" de Next 16) pueda leerla server-side.

## Datos reales en Supabase (fase 1, migraciones 0006 y 0007)

- **Lectura:** `load_state()` (security invoker: la filtran las políticas RLS por perfil) devuelve todo lo que la persona puede ver. `DataProvider` lo lee al abrir la app y al volver a la pestaña (máx. 1 vez por minuto) y lo mezcla con `MERGE_REMOTE`; `DataState.remote` guarda los ids de lo real. Con sesión real, la app espera esa primera lectura antes de mostrarse.
- **Escritura:** toda escritura de `api.ts` pasa por `commit(action)`: calcula el estado siguiente con el mismo reducer, `planSync` (`src/data/remote.ts`) arma lo que cambió en datos reales y `pushSync` lo envía a `sync_entities(p)` (security definer: valida perfil y zona y escribe todo en una transacción); recién entonces se aplica localmente y se relee lo real. Si el servidor rechaza, no se aplica nada y `remoteSyncMessage` da el motivo.
- **Qué es real:** lo que vino de Supabase, o lo nuevo creado con sesión real (Google) sobre algo real (obra nueva → unidades → requerimientos → historial). Lo creado desde la pantalla de pruebas o sobre datos de ejemplo queda solo en el navegador. Un registro real no puede apuntar a uno de ejemplo (`REFERENCIA_EJEMPLO`).
- **Archivos:** fotos, videos y PDF de requerimientos reales se suben al bucket privado `postventa` de Supabase Storage (`media/<id>`, `documentos/<id>`) y quedan como `sb:<ruta>`; se muestran con URL firmada de 1 hora. Lee quien subió o quien puede ver el requerimiento.
- `persistence.ts` guarda en `localStorage` solo lo de ejemplo (`localPart`); lo real nunca se guarda en el navegador.
- **Pasar una obra a datos reales:** una obra que quedó solo en el navegador (creada o importada antes de la fase 1, o en pruebas) muestra en su detalle "Pasar a datos reales" (solo ADMIN con sesión real). `planPromotion` (`src/data/remote.ts`, probado en `tests/unit/promote-project.test.ts`) arma con `planSync` el envío de la obra, sus unidades, propietarios, responsables y requerimientos; no envía personal ni equipos de ejemplo (esos requerimientos y responsables quedan en el navegador). `api.promoteProject` lo envía y relee lo real.
- Pruebas: `tests/unit/remote-sync.test.ts` (qué se envía y qué se rechaza). Recorrido con sesiones reales (superadministrador, encargado de la zona y de otra zona, propietario) verificado a mano contra Supabase.

## Sesión y roles

- `/login` es la landing: ingreso con correo y contraseña (`zod` `loginSchema`; errores bajo cada campo; mensajes genéricos) o con Google. **Correo y contraseña = Supabase Auth** (fase 2, migraciones 0012 y 0015): `src/data/auth.ts` es el único punto que recibe la contraseña (`signInWithPassword`, `signUpWithPassword`, `requestPasswordReset`, `updatePassword`; `continueSignedIn` decide el destino con `link_google_user`: `/auth/listo`, `/solicitud` o el motivo). Regla: la contraseña nunca se guarda, registra ni viaja fuera de ese adaptador; no crear claves de demo.
  - `/registro`: nombre, correo, teléfono y contraseña (`registerSchema`: 8+ caracteres con letras y números). Supabase envía el enlace de confirmación → `/auth/callback?origen=registro` → `/solicitud` (teléfono propuesto desde la cuenta, sin código: el enlace ya confirmó el correo). Si el enlace se abre en otro navegador (PKCE), vuelve a `/login?aviso=CORREO_CONFIRMADO`.
  - `/restablecer`: pide el enlace (`/auth/callback?origen=clave` → `/restablecer?paso=nueva`) y guarda la nueva contraseña. Las respuestas no revelan si un correo tiene cuenta.
  - `verified_identity()` (0012) acepta Google con correo verificado o cuenta de correo con `email_confirmed_at`. Los correos de confirmación y recuperación los envía Supabase Auth (configurar SMTP propio en Supabase para no depender del límite del correo por defecto).
- **Ingreso con Google Workspace** (personal Axis): botón "Continuar con Google" en `/login`, visible solo si el proveedor Google está habilitado en Supabase Auth (`isGoogleLoginAvailable`, `src/data/google-auth.ts`). Flujo PKCE de Supabase: Google → `GET /auth/callback` (cambia el código por la sesión y llama a `link_google_user()`) → `/auth/listo` (trae `session_profile()`, lo deja en los datos locales con `UPSERT_USER` y abre la sesión). La regla de quién entra vive en la base de datos (`link_google_user`, migraciones 0005 y 0011): identidad de Google con correo verificado (**cualquier dominio**, desde la 0011) y usuario activo en `public.users` (el directorio). `auth_allowed_domains` quedó sin uso. Motivos de rechazo → `/login?error=…` (`src/lib/google-auth.ts`).
- Proyecto Supabase `postVentaXIS`; URL y clave publicable (públicas) en `src/lib/supabase/config.ts`. Nunca poner la service role en el repo ni en `NEXT_PUBLIC_`. Apagar el ingreso con Google: `NEXT_PUBLIC_GOOGLE_LOGIN=false`. Un proyecto gratuito de Supabase se pausa por inactividad: si se pausa, el botón desaparece y el resto de la app sigue igual.
- Con sesión de Google, las altas y cambios de usuarios se guardan en el directorio por `sync_entities` como el resto de los datos reales (el superadministrador da cualquier perfil; el encargado solo registra propietarios); con la sesión de pruebas no se sincroniza nada. Fuera del modo pruebas el proxy ya no confía en `pv_user_id`/`pv_role`: los deriva de la sesión de Supabase (`verifiedSession` en `src/proxy.ts`).
- **Solicitudes de acceso** (migraciones 0008, 0009 y 0011): si alguien entra con Google y no está en el directorio, `/auth/callback` lo lleva a `/solicitud` (con la sesión de Google abierta), donde deja su **teléfono** (`src/lib/phone.ts`, formato `+56 9 1234 5678`). Con la verificación configurada, recibe un **código de 6 dígitos en su correo** (`POST /api/verification/start` y `/confirm`, `src/lib/verification.ts`; códigos con hash en `verification_codes`, 10 minutos, 5 intentos, 5 códigos por hora; solo el servidor con `SUPABASE_SERVICE_ROLE_KEY` los lee); al confirmarlo la solicitud queda verificada. Sin verificación configurada, `POST /api/access/request` la guarda sin código. En ambos casos se avisa por correo a `ACCESS_NOTIFY_EMAILS` (por defecto mcuadros@axisdc.cl; como máximo una vez al día por persona) y se cierra la sesión de Google. En `/admin/usuarios`, `AccessRequests` lista las pendientes (`list_access_requests`, ADMIN y ENCARGADO): "Dar de alta" abre el formulario con nombre y correo y, al crear el usuario, `POST /api/access/approve` cierra la solicitud (`resolve_access_request`: ADMIN o ENCARGADO aprueban si el correo ya está activo en el directorio; rechazar es solo ADMIN, 0015) y le envía a la persona el aviso de que ya puede ingresar. El encargado zonal tiene `/encargado/solicitudes`: da de alta solo como Propietario (lo exige también `sync_entities`). Mientras haya solicitudes pendientes, el menú muestra un distintivo rojo con la cantidad en "Usuarios" (superadministrador) y "Solicitudes" (encargado): `NavItem.badge = "solicitudes"` en `SideNav`, contado por `usePendingAccessRequests` (solo con sesión real; recuenta cada minuto, al volver a la pestaña y al resolver una solicitud). Correos en `src/lib/mailer.ts` (formato Axis), con la misma cuenta SMTP del informe (`REPORT_SMTP_*`); sin SMTP no se envía nada y la interfaz lo dice.
- **Mi perfil** (`/perfil`, enlace en el menú del encabezado, para todos los perfiles): muestra los datos, la **foto de perfil** y permite cambiar el teléfono.
  - **Teléfono: solo con código al correo registrado** (prevención; migración 0014). Con sesión real y verificación configurada, se confirma con un código (propósito `TELEFONO`) y lo guarda `/api/verification/confirm`. `update_my_phone()` ya no existe y `app_settings.phone_verification_required` queda en true: sin verificación configurada, o en la pantalla de pruebas, la interfaz no ofrece el cambio (`PhoneVerification requireVerification`). No agregar atajos sin código.
  - **Foto de perfil** (migración 0013, `users.avatar_url`): se recorta cuadrada y se reduce a 512 px JPEG en el navegador (`src/lib/avatar-image.ts`); con sesión real se sube a `postventa/avatars/<auth uid>.jpg` (políticas de Storage: cada quien solo la suya; la leen las personas del directorio) y `update_my_avatar()` guarda `sb:avatars/<uid>.jpg?v=<marca>`; en pruebas queda como data URL local. Se muestra con `UserAvatar` (`src/components/session/user-avatar.tsx`) en el encabezado y en el perfil; sin foto, iniciales.
- `/pruebas`: selector de usuarios de ejemplo (propietario, encargado, administrador de obra o superadministrador) → guarda la cookie de sesión → home del rol. Solo existe en **modo pruebas** (`src/lib/app-mode.ts`, `isTestMode()`): activo salvo que `NEXT_PUBLIC_MODO_PRUEBAS` valga exactamente `false`. Para salir de la etapa de pruebas: configurar `NEXT_PUBLIC_MODO_PRUEBAS=false` en Vercel y volver a desplegar; entonces `/pruebas` redirige a `/login`. Desde 2026-12-04 `/login` ya no muestra el botón a la pantalla de pruebas (a pedido de Matías): solo se entra con el enlace directo mientras dure el modo pruebas.
- `src/proxy.ts` (el "middleware" de Next 16; la decisión es la función pura `decideRoute`) redirige según la cookie: sin sesión → `/login` (y `/pruebas` solo en modo pruebas); con sesión, cada rol solo accede a su propio route group (`(propietario)`, `(encargado)`, `(adminobra)`, `(admin)`).
- **Superadministrador = también encargado zonal de todas las zonas** (fase 3): puede hacer todo lo que hacen los demás perfiles, desde su propia sección `/admin` (el proxy no lo deja entrar a las de otros roles). `useStaffScope()` (`src/data/use-staff-scope.ts`) da el alcance: todas las zonas para ADMIN, las suyas para ENCARGADO, y la ruta del detalle (`/admin/requerimientos` o `/encargado/tickets`). Pantallas compartidas: `/admin/calendario` (`StaffCalendar`), `/admin/documentos` (`DocumentImport`), `/admin/indicadores-obra` (`ProjectInsightsView`, todas las obras), `/admin/nuevo-requerimiento` (`NewTicketWizard` a nombre de cualquier unidad: obra → unidad; el historial registra que lo ingresó él). En "Esperando conformidad", solo ADMIN puede **registrar la respuesta que el propietario dio fuera de la app** (`TRANSITIONS.EN_RECEPCION` con rol ADMIN, comentario obligatorio con el medio: acta, correo, llamada); el encargado no. `sync_entities` ya permitía todo esto a ADMIN.
- **Representante de la obra** (migración 0016): contacto del edificio, condominio o comunidad (nombre, cargo, teléfono, correo) para coordinar visitas o recibir requerimientos. `Project.representative` (opcional). En Supabase vive en la tabla aparte `project_representatives` (RLS: solo ADMIN y el ENCARGADO de la zona; propietarios y administrador de obra no lo leen); `load_state` lo trae por obra y `sync_entities` lo guarda o quita al sincronizar la obra (solo ADMIN). UI: tarjeta en el detalle de la obra (`ProjectRepresentativeCard`, edita solo ADMIN; `representativeSchema` exige nombre y teléfono o correo), y `RepresentativeContact` en el detalle del requerimiento (personal) y en el calendario.
- Zonas: Postventa Centro (C), Postventa Sur (S) y Postventa Austral (A).
- Administrador de obra (`ADMIN_OBRA`): solo lectura, acotado a `User.projectIds`. Ve `/admin-obra` con indicadores agregados (`src/lib/project-metrics.ts`): fallas por origen, torre/piso y desempeño de equipos internos vs subcontratos. Nunca datos personales de propietarios ni obras fuera de sus `projectIds`.
- Conmutador de usuario visible solo en desarrollo (`process.env.NODE_ENV === "development"`), en el header de cada layout por rol.

## Convenciones de componentes

- Componentes de dominio (tickets, transiciones) en `src/components/tickets/`; de admin en `src/components/admin/`; primitivos genéricos en `src/components/ui/`.
- Reutilizar siempre `Card`, `Button`, `StatusBadge`, `StatusTimeline`, `cn` ya existentes antes de crear algo nuevo equivalente.
- Mobile-first para `(propietario)` y `(encargado)`; desktop-first para `(admin)`.

## Verificación

Tras cada fase: `npm run typecheck` (no `npx tsc --noEmit` solo — Next.js 16 genera `PageProps`/`LayoutProps` en `.next/types/` bajo demanda, así que `typecheck` corre `next typegen` primero; sin eso, tsc falla en un checkout nuevo aunque funcione en local con un `.next/` ya generado por un build previo) y `npm run lint`. Antes de dar una fase por cerrada, correr `npm run build`. `npm run verify` corre todo (tsc, lint, vitest, build, Playwright e2e); es lo que corren los workflows antes de cualquier merge.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Flujo de trabajo

- **Codex (OpenAI) implementa; Claude planifica y revisa.** Claude arma el encargo (contexto, archivos, criterios de aceptación), lo delega a Codex, revisa el diff, corre `tsc`/`lint`/`build`, prueba en el navegador y reporta. Claude no implementa las fases directamente.
- Excepción vigente (desde 2026-09-25): sin cupo de Codex, Claude implementa hasta que haya un plan pagado.
- **Cada funcionalidad nueva empieza con la skill `nueva-funcionalidad`** (`.claude/skills/nueva-funcionalidad/SKILL.md`): una sola ronda de máximo 3 preguntas a Matías (objetivo, quién lo usa, alcance) y un resumen de alcance antes de construir. No aplica a correcciones, ajustes visuales puntuales, despliegues ni cuando él diga "sin preguntas".

## Ramas, pruebas y despliegue (vigente desde 2026-09-25)

- **Cada funcionalidad en su propia rama** (`feat/…`), nunca directo a `master`. `master` es la rama de producción; Vercel despliega automáticamente cada push a `master`.
- **Merge a las 04:00 (hora de Chile)**, salvo que Matías pida desplegar al instante. Antes de que llegue la hora, la app muestra un banner de mantenimiento programado (`MaintenanceBanner`, lee `public/mantenimiento.json`) para no sacar a nadie de su sesión.
- **Antes de cualquier merge corren todas las pruebas**: `npm run verify` (tsc, lint, `vitest`, `next build`, Playwright e2e). Si fallan, no hay merge.
- Automatizado en `.github/workflows/`:
  - `verify.yml`: corre en cada push a `feat/**`/`fix/**`/`programado/**` y en cada Pull Request a `master`.
  - `merge-programado.yml`: agenda el banner y fusiona a `master`. `workflow_dispatch` con `instant: false` agenda (publica el banner ya, fusiona el código más tarde); con `instant: true` corre las pruebas y fusiona de inmediato (para "despliega ahora"). Un cron cada 15 min revisa `node scripts/mantenimiento.mjs pendientes`, corre las pruebas sobre cada rama agendada cuya hora ya llegó y solo fusiona las que pasan; las que fallan quedan agendadas para el siguiente ciclo.
  - Requiere `permissions: contents: write` (ya configurado) y que Actions esté habilitado en el repo; si `master` tiene reglas de protección de rama, deben permitir el push del token de Actions.
- `scripts/mantenimiento.mjs` (probado en `tests/unit/maintenance.test.ts`) calcula las 04:00 de Chile correctamente en horario de verano e invierno y lee/escribe `public/mantenimiento.json` (`programado`, `ultimo`). `src/lib/maintenance.ts` decide qué muestra el banner (`none` | `scheduled` | `running` | `updated`); nunca recarga la página por su cuenta.
- Pruebas: unitarias con Vitest en `tests/unit/` (`npm run test`), end-to-end con Playwright en `tests/e2e/` (`npm run test:e2e`, corre sobre `npm run build` + `next start`). `playwright.config.ts` usa **un solo worker**: el picker de fotos/video graba video en el navegador y varias grabaciones a la vez lo vuelven poco fiable.
- Excepción de arranque: este propio flujo (rama `feat/mantenimiento-programado`) se fusionó directo, porque el workflow que hace el merge a las 04:00 no puede correr desde `master` antes de existir en `master`. Desde ahí en adelante, toda funcionalidad nueva pasa por el flujo completo.

## Carga de documentos (encargados)

- `/encargado/documentos`: PDF de correo, OI, OI firmada, OT o informe AXIS → revisión → crea o avanza tickets (`importDocument` en `api.ts`, acción `IMPORT_DOCUMENT`).
- Lectura en el navegador (`src/lib/document-import/`): `extract.ts` (pdfjs; OCR con tesseract.js si es escaneo), `parsers.ts` y `match.ts` (puros), `plan.ts` (estados e historial por tipo de documento).
- El worker de pdfjs se sirve desde `public/pdf.worker.min.mjs`: al actualizar `pdfjs-dist`, volver a copiarlo desde `node_modules/pdfjs-dist/build/`.
- Los PDF se guardan en IndexedDB (`src/data/document-store.ts`); el ticket guarda solo la metadata.
- Ejemplos reales de documentos en `examples/` (fuera del repo); textos anonimizados en `examples/textos/`. Nunca subir datos reales de clientes al repo.
- `parseEmail` completa el propietario nuevo (nombre/correo/teléfono) desde el remitente externo del mensaje original; en correos reenviados (`RV:`, `RE:`, `FW:`, `FWD:`) busca el `De:`/`From:` original y no propone remitentes internos (`INTERNAL_EMAIL_DOMAINS`, hoy `axisdc.cl`). Con tabla de varios propietarios no se toca `ownerEmail`. `ParsedRequirement.ownerFromSender` avisa en el borrador que ese dato vino del remitente, no del documento.
- `ownerDefaults` (`src/components/tickets/import-draft.ts`) elige los valores iniciales del propietario según la unidad seleccionada y los datos detectados; `draftErrors(draft, sources)` valida solo campos visibles. El resumen de errores de carga indica requerimiento y dato pendiente, y enfoca el primer control con error.
- Si el documento apunta a una unidad existente sin propietario y trae datos de uno, `ImportDraftCard` ofrece asignarlo (opcional, no bloquea el registro); `api.importDocument` lo actualiza en la misma unidad en vez de crear una nueva (`IMPORT_DOCUMENT` mezcla `units` por id, no solo agrega).

## Fotos y videos de tickets

- `Ticket.media: TicketMedia[]` (IMAGE | VIDEO, `durationSeconds`, `stage` PROBLEMA/VISITA/SOLUCION). Se conserva siempre: es el historial del administrador de obra.
- Límites en `src/types/domain.ts` (`MAX_VIDEO_SECONDS`, `MAX_IMAGE_MB`, `MAX_VIDEO_MB`), validados en `MediaPicker` antes de subir.
- `src/data/media-upload.ts` es el único punto de subida: hoy fotos como data URL y videos en IndexedDB (`local-media:<id>`); ahí se conectará Cloudflare R2 con URL prefirmada.

## Persistencia local (sin backend)

- `src/data/persistence.ts` guarda el estado completo en `localStorage` (`postventaxis:datos`, versión 10; cada versión migra la anterior: v1→v2 folios por obra, v2→v3 horas de visita/trabajo, v3→v4 referencias y documentos de tickets, v4→v5 zonas Postventa y `projectIds`, v5→v6 `photos` → `media`, v6→v7 responsables por unidad, v7→v8 marcador reservado para `feat/visita-antes-de-asignar`, v8→v9 tipo de obra inferido desde las unidades, v9→v10 tres fechas opcionales por unidad). `DataProvider` lo carga al montar, guarda en cada cambio y sincroniza entre pestañas. "Restablecer datos de ejemplo" (menú de usuario) vuelve a `createSeedState()`.

## Fechas de entrega por unidad

- `Unit.provisionalDeliveryDate`, `Unit.municipalReceptionDate` y `Unit.deliveryDate` son fechas ISO opcionales; `deliveryDate` corresponde a la entrega a propietario o administrador según `ownerLabel(projectType)`.
- Se editan en la ficha de cada unidad. En vistas, las fechas ausentes se muestran como «Pendiente». La obra no guarda fechas generales, pero la recepción provisoria y la final municipal son de toda la obra: en el detalle de la obra, **"Fechas de la obra"** (`ProjectDatesForm`, `api.setProjectUnitDates`, acción `SET_PROJECT_UNIT_DATES`, `projectDatesSchema`) las aplica de una vez a todas sus unidades (campo vacío = no cambiar). La entrega a propietario/administrador sigue siendo por unidad.
- La plantilla de importación ofrece «Fecha entrega a propietario», «Fecha Recepción Provisoria» y «Fecha Recepción Final Municipal»; acepta «Fecha entrega» como alias heredado. `document-import` deja las fechas sin valor porque la fecha de solicitud no acredita una entrega.
- La ficha administrativa de obra y el detalle del requerimiento muestran las tres fechas. `ADMIN_OBRA` solo recibe agregados de recepción provisoria y municipal; no ve la entrega a propietario/administrador.
- Las fechas deben ser ISO válidas. El orden incoherente genera un aviso en el formulario y no bloquea el guardado.
- La sesión usa dos cookies: `pv_user_id` y `pv_role`. `src/proxy.ts` rutea solo por rol; el cliente valida que el usuario exista y esté activo.

## Estadísticas del encargado

- `/encargado/estadisticas`: tablero de sus zonas con ventana móvil (última semana, 2 semanas, mes, 3 meses, todo), filtros (zona, obra, origen, equipo, estado), descarga Excel e indicadores seleccionables que filtran la tabla. La selección se conserva en `?ver=<StatKey>`; “Ver todos” la limpia. Los promedios abren las filas que aportan al cálculo.
- Cálculos puros y `rowsForStat` en `src/lib/zone-stats.ts` (la pantalla y el Excel usan los mismos); Excel en `src/lib/export-zone-stats.ts`. `StatTile` conserva presentación estática si no recibe `onSelect`.
- El informe PDF (A4 horizontal, una hoja) se construye en `src/lib/zone-stats-pdf.ts` con los filtros vigentes y sin datos personales de propietarios: encabezado, 8 indicadores en una fila, a la izquierda la tabla de los últimos requerimientos que caben en la hoja (N° req., obra, depto., origen, ingreso, estado) y a la derecha un gráfico de barras apiladas de ingresos por fecha (últimas 10 fechas con ingresos, color por obra) y una torta de orígenes de falla (5 principales + "Otros"). Los datos de los gráficos son puros en `src/lib/zone-stats-report.ts` (paleta `REPORT_PALETTE`, validada para daltonismo; días en hora de Chile), probados en `tests/unit/zone-stats-report.test.ts`. `src/data/email.ts` es el único adaptador cliente para el envío, que llega a `POST /api/reports/email`; la ruta identifica a quien envía con la sesión real de Supabase (`session_profile`, encargado o superadministrador activo; sin sesión real, solo en modo pruebas, acepta usuarios de ejemplo; si no, `SIN_SESION`) y valida rol, destinatarios/dominios permitidos, adjunto PDF y frecuencia. Configurar en el servidor `REPORT_SMTP_HOST`, `REPORT_SMTP_PORT`, `REPORT_SMTP_SECURE`, `REPORT_SMTP_USER`, `REPORT_SMTP_PASS`, `REPORT_FROM` y `REPORT_ALLOWED_DOMAINS` (por defecto `axisdc.cl`). Nunca exponer credenciales con `NEXT_PUBLIC_` ni guardarlas en el repositorio; sin SMTP configurado, la interfaz descarga el PDF y prepara un correo `mailto:`.

## Datos de ejemplo

- Es de ejemplo todo lo que **no vino de Supabase**: la semilla (`src/mocks/data.ts`) y lo creado desde la pantalla de pruebas. `exampleChecks(state.remote)` en `src/lib/example-data.ts`, usado con el hook `useExampleData()` (`isExampleTicket`, `isExampleProject`, `isExampleUser`, `ticketsForStats`).
- Se muestran con `ExampleBadge` ("Ejemplo") en bandejas, detalle del requerimiento, obras y usuarios, y **no suman** en indicadores ni estadísticas (`ticketsForStats`): superadministrador (`/admin`, `/admin/estadisticas`), encargado y administrador de obra. La casilla "Incluir datos de ejemplo" (`useIncludeExamples`, preferencia del navegador, apagada por defecto) los suma para demostraciones y es lo que usan las pruebas e2e.

## Ubicación de la obra

- `project-form.tsx`: un solo campo "Ubicación" (coordenadas, enlace de Google Maps largo o corto, o vacío para buscar desde Dirección + Comuna). `parseCoordinates` (`src/lib/geo.ts`) lee coordenadas, `@`, `!3d!4d`, `q=`/`query=`.
- Primer código de servidor del proyecto: Route Handlers `POST /api/resolve-maps-link` (`src/lib/maps-link.ts`: solo https y hosts de `ALLOWED_MAPS_HOSTS`, redirecciones revalidadas una a una, máximo 5, timeout 5 s; no debe volverse un proxy abierto) y `POST /api/geocode` (`src/lib/geocode.ts`, hoy Nominatim: 1 solicitud/seg, User-Agent identificable, sin autocompletado; cambiar de proveedor = tocar solo `geocodeAddress`). Son stateless, sin sesión.
- `src/proxy.ts` excluye `/api/` del matcher: las rutas por rol no deben interceptarlas.
