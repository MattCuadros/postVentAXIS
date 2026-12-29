// Edge Function «respaldo»: entrega la copia diaria al programa de Google Apps Script del Coordinador
// (scripts/respaldo/respaldo-drive.gs). Se despliega con verify_jwt apagado porque se autentica sola:
// exige una clave de 256 bits en `x-respaldo-clave` cuya huella SHA-256 debe estar en `backup_keys`.
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const LLAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CABECERAS = { apikey: LLAVE, Authorization: `Bearer ${LLAVE}`, "Content-Type": "application/json" };
const MAX_ENLACES = 100;
const SEGUNDOS_ENLACE = 600;

const responder = (estado: number, cuerpo: unknown) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), {
    status: estado,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function rpc(nombre: string, cuerpo: unknown = {}): Promise<string> {
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${nombre}`, { method: "POST", headers: CABECERAS, body: JSON.stringify(cuerpo) });
  const texto = await res.text();
  if (!res.ok) throw new Error(`${nombre}: ${res.status} ${texto.slice(0, 200)}`);
  return texto;
}

async function huella(clave: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clave));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return responder(405, { error: "METODO" });
  try {
    const clave = req.headers.get("x-respaldo-clave") ?? "";
    if (clave.length < 40 || clave.length > 200 || (await rpc("backup_check_key", { p_hash: await huella(clave) })) !== "true") {
      return responder(401, { error: "CLAVE" });
    }
    const { accion, bucket, rutas } = await req.json();
    if (accion === "datos") return responder(200, await rpc("backup_export"));
    if (accion === "archivos") return responder(200, await rpc("backup_files"));
    if (accion === "enlaces" && typeof bucket === "string" && /^[a-z0-9-]+$/.test(bucket) && Array.isArray(rutas) && rutas.length <= MAX_ENLACES) {
      const res = await fetch(`${URL_BASE}/storage/v1/object/sign/${bucket}`, {
        method: "POST",
        headers: CABECERAS,
        body: JSON.stringify({ expiresIn: SEGUNDOS_ENLACE, paths: rutas }),
      });
      if (!res.ok) throw new Error(`enlaces: ${res.status}`);
      const firmados = (await res.json()) as { path: string; signedURL: string | null }[];
      return responder(200, firmados.map((f) => ({ ruta: f.path, url: f.signedURL ? `${URL_BASE}/storage/v1${f.signedURL}` : null })));
    }
    return responder(400, { error: "ACCION" });
  } catch (error) {
    console.error(error);
    return responder(500, { error: "INTERNO" });
  }
});
