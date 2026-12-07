---
name: nueva-funcionalidad
description: Entrevista breve (máximo 3 preguntas) para definir el objetivo y el alcance antes de construir una funcionalidad nueva en PostventAXIS. Úsala SIEMPRE que Matías pida una funcionalidad, pantalla, flujo, reporte, integración o cambio de comportamiento nuevo ("agrega", "permite que", "quiero que", "implementa", "haz que el sistema…"), antes de leer código o escribir nada. No la uses para corregir un error, para un ajuste visual puntual (texto, color, orden de columnas), para desplegar, ni cuando él diga "sin preguntas" o ya haya dejado claro objetivo, perfiles y alcance.
---

# Nueva funcionalidad: entrevista de alcance

Objetivo: entender **para qué** sirve la funcionalidad y **hasta dónde** llega antes de construirla, sin hacer perder tiempo a Matías. Una sola ronda, máximo 3 preguntas.

## Cuándo preguntar y cuándo no

- Pregunta solo lo que cambia lo que vas a construir. Si algo se deduce del pedido, de una captura de pantalla, de `CLAUDE.md` o del código, no lo preguntes: decídelo y dilo en el resumen.
- Si el pedido ya deja claro objetivo, perfiles y alcance, no preguntes nada: escribe el resumen (paso 3) y sigue.
- Si llega a mitad de otra tarea, termina o deja en un punto estable lo que estabas haciendo y luego entrevista.

## Paso 1. Prepara las preguntas (en silencio)

Elige hasta 3 de estos temas, los que más afecten el diseño:

1. **Objetivo:** qué problema resuelve o qué decisión permite tomar (ej.: coordinar visitas, medir plazos, evitar llamadas).
2. **Quién lo usa y quién lo ve:** superadministrador, encargado zonal, propietario/administrador, administrador de obra. Ojo con los datos personales: el administrador de obra nunca ve nombres, correos ni teléfonos de propietarios.
3. **Alcance:** qué entra y qué queda fuera de esta versión (ej.: un solo contacto o varios; solo mostrar o también editar; se aplica a obras existentes o solo nuevas; ¿hay que avisar por correo?).
4. **Datos reales:** si debe guardarse en Supabase (compartido entre equipos) o basta en la interfaz.
5. **Despliegue:** si va al merge de las 04:00 (por defecto) o lo necesita de inmediato.

## Paso 2. Pregunta con AskUserQuestion (una sola llamada)

- Una llamada con 1 a 3 preguntas, en español, cortas y que se entiendan sin contexto.
- Cada pregunta con 2 a 4 opciones concretas; la que recomiendas va primero con "(Recomendado)". Matías siempre puede escribir otra respuesta.
- Usa `multiSelect: true` solo cuando las opciones no se excluyan (ej.: qué perfiles lo ven).
- No preguntes por detalles técnicos (tablas, componentes, nombres de rutas): esos los decides tú.
- No hagas una segunda ronda. Si algo queda ambiguo, elige la opción más prudente y dilo en el resumen.

## Paso 3. Resume y construye

Antes de implementar, escribe en 2 a 4 líneas:

- **Objetivo:** …
- **Alcance:** qué incluye esta versión y qué queda fuera.
- **Supuestos:** lo que decidiste sin preguntar.

Luego sigue el flujo normal del proyecto (`CLAUDE.md`): marca Axis, datos reales en Supabase cuando corresponda, pruebas unitarias y e2e, typecheck, lint y build, manuales y `CLAUDE.md` actualizados, y despliegue a las 04:00 salvo que pida otra cosa.
