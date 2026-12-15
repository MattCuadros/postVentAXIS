import { z } from "zod";
import type { Role } from "@/types/domain";

/** Manuales en PDF que descarga el botón «Ayuda» (public/manuales, generados con docs/manuales/generar_por_perfil.py). */
export interface HelpManual { label: string; href: string; filename: string }

const manual = (slug: string, label: string): HelpManual => ({ label, href: `/manuales/manual-${slug}.pdf`, filename: `PostventAXIS - ${label}.pdf` });

export const MANUALS_BY_ROLE: Record<Role, HelpManual[]> = {
  PROPIETARIO: [manual("propietario", "Manual de usuario")],
  ENCARGADO: [manual("jefe-postventa", "Manual del Jefe PostVenta")],
  SUPERVISOR: [manual("supervisor", "Manual del Supervisor")],
  ADMIN_OBRA: [manual("administrador-obra", "Manual del Administrador de obra")],
  GERENTE: [manual("gerente", "Manual del Gerente")],
  ADMIN: [manual("coordinador", "Manual del Coordinador (todos los perfiles)"), manual("tecnico", "Manual técnico")],
};

export const FEEDBACK_KINDS = ["MEJORA", "ERROR"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = { MEJORA: "Propuesta de mejora", ERROR: "Reporte de error" };
/** Captura opcional: hasta 2 MB ya comprimida (JPEG o PNG en data URL). */
export const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024;

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string().trim().min(10, "Cuéntanos un poco más (mínimo 10 caracteres).").max(4000, "Máximo 4.000 caracteres."),
  page: z.string().max(300),
  screenshot: z.string().regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/).max(Math.ceil(MAX_SCREENSHOT_BYTES * 4 / 3) + 40).nullable(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

/** Correo que recibe las sugerencias (FEEDBACK_EMAIL en el servidor; por defecto, el de Matías). */
export function feedbackRecipients(): string[] {
  return (process.env.FEEDBACK_EMAIL ?? "mcuadros@axisdc.cl").split(",").map((item) => item.trim()).filter(Boolean);
}

/** Texto del aviso (mismo para el correo y para el mailto: cuando no hay SMTP). */
export function feedbackMail(input: Pick<FeedbackInput, "kind" | "message" | "page">, sender: { name: string; email: string; roleLabel: string }): { subject: string; paragraphs: string[] } {
  const firstLine = input.message.split("\n")[0].slice(0, 80);
  return {
    subject: `PostventAXIS · ${FEEDBACK_KIND_LABEL[input.kind]}: ${firstLine}`,
    paragraphs: [
      `${FEEDBACK_KIND_LABEL[input.kind]} de ${sender.name} (${sender.roleLabel}, ${sender.email}).`,
      input.message,
      `Pantalla: ${input.page || "no indicada"}`,
    ],
  };
}
