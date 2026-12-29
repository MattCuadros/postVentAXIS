#!/usr/bin/env node
// Convierte una copia del respaldo diario (postventaxis-AAAA-MM-DD.json.gz) en el SQL que la recupera.
// No se conecta a ninguna base: escribe el SQL en la salida para revisarlo antes de ejecutarlo.
//
//   node scripts/respaldo/restaurar.mjs <copia> resumen
//   node scripts/respaldo/restaurar.mjs <copia> faltantes  [--tablas a,b] [--ids x,y]   repone lo borrado, no toca lo demás
//   node scripts/respaldo/restaurar.mjs <copia> reemplazar  --tablas a    [--ids x,y]   vuelve esas filas a como estaban
//   node scripts/respaldo/restaurar.mjs <copia> completo                                toda la base vuelve a ese día
//   node scripts/respaldo/restaurar.mjs <copia> nuevo                                   proyecto de Supabase vacío: estructura + datos
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

export const FORMATO = "postventaxis-respaldo/1";
const nombre = (texto) => `"${String(texto).replaceAll('"', '""')}"`;
const texto = (valor) => `'${String(valor).replaceAll("'", "''")}'`;

export function leerCopia(contenido) {
  const bytes = contenido[0] === 0x1f && contenido[1] === 0x8b ? gunzipSync(contenido) : contenido;
  const copia = JSON.parse(bytes.toString("utf8"));
  if (copia.formato !== FORMATO || !copia.datos || !copia.esquema) throw new Error("El archivo no es una copia de PostventAXIS.");
  return copia;
}

function llavePrimaria(copia, tabla) {
  const regla = new RegExp(`^alter table public\\.${tabla} add constraint .* PRIMARY KEY \\((.*)\\);$`);
  const hallada = copia.esquema.restricciones.map((linea) => regla.exec(linea)?.[1]).find(Boolean);
  if (!hallada) throw new Error(`La tabla ${tabla} no tiene llave primaria.`);
  return hallada;
}

function filtrar(filas, ids) {
  if (!ids) return filas;
  return filas.filter((fila) => ids.includes(fila.id) || ids.includes(fila.ticket_id) || ids.includes(fila.folio));
}

function insertar(copia, tabla, filas, conflicto) {
  if (filas.length === 0) return "";
  const columnas = Object.keys(filas[0]);
  const lista = columnas.map(nombre).join(", ");
  let cola = "";
  if (conflicto === "omitir") cola = "\non conflict do nothing";
  if (conflicto === "reemplazar") {
    const llave = llavePrimaria(copia, tabla);
    const otras = columnas.filter((columna) => !llave.split(", ").includes(columna));
    cola = `\non conflict (${llave}) do ${otras.length ? `update set ${otras.map((c) => `${nombre(c)} = excluded.${nombre(c)}`).join(", ")}` : "nothing"}`;
  }
  return `insert into public.${nombre(tabla)} (${lista}) overriding system value\nselect ${lista} from jsonb_populate_recordset(null::public.${nombre(tabla)}, ${texto(JSON.stringify(filas))}::jsonb)${cola};\n`;
}

// Las cuentas de ingreso (auth.users) no van en la copia: si ya no existen, la persona se vuelve a vincular por su correo al entrar.
const CUENTAS = `update public.users set auth_user_id = null where auth_user_id is not null and not exists (select 1 from auth.users a where a.id = auth_user_id);
delete from public.access_requests r where not exists (select 1 from auth.users a where a.id = r.auth_user_id);
`;

// Con los disparadores apagados tampoco se revisan las referencias: se comprueban todas antes de confirmar.
const COMPROBAR = `do $comprobar$
declare k record; malas bigint;
begin
  for k in select conname, conrelid::regclass t, confrelid::regclass r,
      (select string_agg(format('h.%I = p.%I', a.attname, b.attname), ' and ') from unnest(conkey, confkey) as x(h, p)
        join pg_attribute a on a.attrelid = conrelid and a.attnum = x.h join pg_attribute b on b.attrelid = confrelid and b.attnum = x.p) une,
      (select string_agg(format('h.%I is not null', a.attname), ' and ') from unnest(conkey) x join pg_attribute a on a.attrelid = conrelid and a.attnum = x) llena
    from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace
  loop
    execute format('select count(*) from %s h where %s and not exists (select 1 from %s p where %s)', k.t, k.llena, k.r, k.une) into malas;
    if malas > 0 then raise exception 'Recuperación cancelada: % filas de % quedarían sin su referencia (%)', malas, k.t, k.conname; end if;
  end loop;
end $comprobar$;
`;

const SECUENCIAS = `do $secuencias$
declare c record;
begin
  -- «materialized»: primero se eligen las columnas de public y recién después se busca su secuencia.
  for c in with columnas as materialized (
      select k.relname t, a.attname n from pg_class k join pg_attribute a on a.attrelid = k.oid and a.attnum > 0 and not a.attisdropped
      where k.relnamespace = 'public'::regnamespace and k.relkind = 'r'
    ), series as materialized (select t, n, pg_get_serial_sequence(format('public.%I', t), n) s from columnas)
    select * from series where s is not null
  loop
    execute format('select setval(%L, coalesce((select max(%I) from public.%I), 0) + 1, false)', c.s, c.n, c.t);
  end loop;
end $secuencias$;
`;

function estructura({ esquema }) {
  const buckets = esquema.buckets.map((b) => {
    const tipos = b.allowed_mime_types ? `array[${b.allowed_mime_types.map(texto).join(", ")}]` : "null";
    return `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (${texto(b.id)}, ${texto(b.id)}, ${b.public}, ${b.file_size_limit ?? "null"}, ${tipos}) on conflict (id) do nothing;`;
  });
  return [
    "set local check_function_bodies = off;",
    ...["tipos", "secuencias", "tablas", "restricciones", "indices", "funciones", "disparadores", "politicas", "permisos", "publicaciones"].flatMap((parte) => esquema[parte]),
    ...buckets,
    "",
  ].join("\n");
}

export function generarSql(copia, modo, { tablas, ids } = {}) {
  const todas = Object.keys(copia.datos);
  const desconocida = tablas?.find((tabla) => !todas.includes(tabla));
  if (desconocida) throw new Error(`La copia no tiene la tabla «${desconocida}».`);
  if (modo === "reemplazar" && !tablas) throw new Error("Indica qué tablas reemplazar con --tablas.");
  if ((modo === "completo" || modo === "nuevo") && (tablas || ids)) throw new Error(`«${modo}» recupera todo: no acepta --tablas ni --ids.`);
  if (!["faltantes", "reemplazar", "completo", "nuevo"].includes(modo)) throw new Error(`Modo desconocido: ${modo}`);

  const conflicto = { faltantes: "omitir", reemplazar: "reemplazar" }[modo];
  const partes = [`-- Copia del ${copia.creado} · modo ${modo}\nbegin;\n`];
  if (modo === "nuevo") partes.push(estructura(copia));
  partes.push("set local session_replication_role = replica;\n");
  if (modo === "completo") partes.push(...todas.map((tabla) => `delete from public.${nombre(tabla)};\n`), "delete from public.mail_send_events;\n");
  for (const tabla of tablas ?? todas) partes.push(insertar(copia, tabla, filtrar(copia.datos[tabla], ids), conflicto));
  partes.push(CUENTAS, SECUENCIAS, "set local session_replication_role = origin;\n", COMPROBAR, "commit;\n");
  return partes.join("");
}

export function resumen(copia) {
  return [`Copia del ${copia.creado}`, ...Object.entries(copia.datos).map(([tabla, filas]) => `${String(filas.length).padStart(7)}  ${tabla}`)].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [archivo, modo, ...resto] = process.argv.slice(2);
  if (!archivo || !modo) {
    console.error("Uso: node scripts/respaldo/restaurar.mjs <copia> resumen|faltantes|reemplazar|completo|nuevo [--tablas a,b] [--ids x,y]");
    process.exit(1);
  }
  const opcion = (clave) => (resto.includes(clave) ? resto[resto.indexOf(clave) + 1].split(",") : undefined);
  const copia = leerCopia(readFileSync(archivo));
  process.stdout.write(modo === "resumen" ? `${resumen(copia)}\n` : generarSql(copia, modo, { tablas: opcion("--tablas"), ids: opcion("--ids") }));
}
