/** Cliente de la verificación por código (ver src/app/api/verification). */
export type VerificationPurpose = "SOLICITUD" | "TELEFONO";

export type VerificationResult =
  | { ok: true; sentTo?: string; phone?: string }
  | { ok: false; reason: string; remaining?: number };

async function post(path: string, body: unknown): Promise<VerificationResult> {
  try {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await response.json()) as VerificationResult;
  } catch {
    return { ok: false, reason: "RED" };
  }
}

export async function isVerificationEnabled(): Promise<boolean> {
  try {
    const response = await fetch("/api/verification/config", { cache: "no-store" });
    return ((await response.json()) as { enabled?: boolean }).enabled === true;
  } catch {
    return false;
  }
}

export const startVerification = (purpose: VerificationPurpose, phone: string) => post("/api/verification/start", { purpose, phone });
export const confirmVerification = (purpose: VerificationPurpose, code: string) => post("/api/verification/confirm", { purpose, code });
export const submitAccessRequest = (phone: string) => post("/api/access/request", { phone });

export function verificationMessage(reason: string, remaining?: number): string {
  switch (reason) {
    case "TELEFONO_INVALIDO":
      return "Escribe un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.";
    case "INCORRECTO":
      return remaining !== undefined && remaining > 0
        ? `El código no coincide. Te quedan ${remaining} ${remaining === 1 ? "intento" : "intentos"}.`
        : "El código no coincide.";
    case "VENCIDO":
      return "El código venció o ya se usó. Pide uno nuevo.";
    case "DEMASIADOS_INTENTOS":
      return "Hiciste demasiados intentos. Espera una hora y vuelve a intentarlo.";
    case "CORREO":
      return "No pudimos enviarte el correo con el código. Inténtalo de nuevo en unos minutos.";
    case "SIN_SESION":
      return "Tu sesión venció. Vuelve a ingresar con Google.";
    case "RECHAZADA":
      return "Tu solicitud de acceso no fue aprobada. Consulta con el superadministrador.";
    case "VERIFICACION_REQUERIDA":
      return "Para cambiar el teléfono necesitas confirmar con el código que te enviamos al correo. Recarga la página e inténtalo de nuevo.";
    case "YA_REGISTRADO":
      return "Tu correo ya está registrado: vuelve al ingreso y entra con Google.";
    default:
      return "No pudimos completar la operación. Inténtalo de nuevo.";
  }
}
