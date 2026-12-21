import { normalizePhone } from "@/lib/phone";
import { z } from "zod";
import { parseCoordinates } from "@/lib/geo";
import { PROJECT_TYPES } from "@/lib/project-types";

/**
 * Código de obra (va en el folio): 2 a 4 caracteres, empieza con letra y admite números para
 * distinguir etapas (CDL, CDL2). La base de datos exige 2 a 4 caracteres en mayúsculas y único.
 */
export const PROJECT_CODE_PATTERN = /^[A-Z][A-Z0-9]{1,3}$/;
export const PROJECT_CODE_RULE = "El código debe tener de 2 a 4 caracteres: letras mayúsculas y números, empezando con letra (ej.: CDL o CDL2).";

/** Esquemas de validación de los formularios de administración (y del importador de usuarios). */

const requiredText = (label: string) => z.string().trim().min(1, `${label} es obligatorio.`);

export const projectSchema = z.object({
  type: z.enum(PROJECT_TYPES, { message: "Elige el tipo de obra." }),
  name: requiredText("El nombre"),
  code: z.string().trim().regex(PROJECT_CODE_PATTERN, PROJECT_CODE_RULE),
  zoneId: z.string().min(1, "Elige la zona."),
  address: requiredText("La dirección"),
  commune: requiredText("La comuna"),
  coordinates: z
    .string()
    .trim()
    .min(1, "La ubicación es obligatoria: la usan los Jefes PostVenta para llegar a la obra.")
    .refine((value) => parseCoordinates(value) !== null, "No reconocemos esas coordenadas. Pega algo como -33.4489, -70.6693."),
});

/** Representante de la obra: nombre y al menos un medio de contacto (teléfono o correo). */
export const representativeSchema = z
  .object({
    name: z.string().trim().min(2, "Escribe el nombre del representante.").max(120, "Usa como máximo 120 caracteres."),
    role: z.string().trim().max(80, "Usa como máximo 80 caracteres."),
    phone: z.string().trim().refine((value) => value === "" || normalizePhone(value) !== null, "Escribe un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678."),
    email: z.string().trim().toLowerCase().refine((value) => value === "" || z.string().email().safeParse(value).success, "Escribe un correo válido."),
  })
  .refine((value) => value.phone !== "" || value.email !== "", { path: ["phone"], message: "Indica al menos un teléfono o un correo." })
  .transform((value) => ({
    name: value.name,
    role: value.role || null,
    phone: value.phone ? normalizePhone(value.phone) : null,
    email: value.email || null,
  }));

export const unitSchema = z
  .object({
    type: z.enum(["DEPARTAMENTO", "CASA", "LOCAL", "OFICINA", "RECINTO", "SECTOR", "BODEGA", "ESPACIO_COMUN"]),
    tower: z.string().trim(),
    floor: z.string().trim(),
    number: requiredText("El número o nombre"),
    /** "" = sin propietario (se puede completar después). */
    ownerId: z.string(),
    provisionalDeliveryDate: z.string().nullable().refine(isIsoDate, "La fecha debe ser válida."),
    municipalReceptionDate: z.string().nullable().refine(isIsoDate, "La fecha debe ser válida."),
    deliveryDate: z.string().nullable().refine(isIsoDate, "La fecha debe ser válida."),
    /** Dirección propia (casas y locales); "" = la de la obra. */
    address: z.string().trim().max(200, "La dirección es muy larga (máximo 200 caracteres).").optional().default(""),
  })
  .superRefine((unit, context) => {
    if (unit.type === "ESPACIO_COMUN" && unit.ownerId !== "") {
      context.addIssue({ code: "custom", path: ["ownerId"], message: "Un espacio común no tiene propietario: lo gestiona el administrador del recinto o comité." });
    }
    if ((unit.type === "DEPARTAMENTO" || unit.type === "OFICINA" || unit.type === "LOCAL" || unit.type === "RECINTO" || unit.type === "BODEGA" || unit.type === "ESPACIO_COMUN") && unit.floor !== "" && !/^-?\d+$/.test(unit.floor)) {
      context.addIssue({ code: "custom", path: ["floor"], message: "El piso debe ser un número." });
    }
  });

export function unitDateWarnings(unit: { provisionalDeliveryDate: string | null; municipalReceptionDate: string | null; deliveryDate: string | null }): string[] {
  const warnings: string[] = [];
  if (unit.municipalReceptionDate && unit.provisionalDeliveryDate && unit.municipalReceptionDate < unit.provisionalDeliveryDate) warnings.push("La recepción final municipal es anterior a la recepción provisoria.");
  if (unit.deliveryDate && unit.municipalReceptionDate && unit.deliveryDate < unit.municipalReceptionDate) warnings.push("La entrega es anterior a la recepción final municipal.");
  return warnings;
}

/** Fechas de recepción aplicadas a todas las unidades de una obra; vacía = no cambiar esa fecha. */
export const projectDatesSchema = z
  .object({
    provisionalDeliveryDate: z.string().refine(isIsoDate, "La fecha debe ser válida."),
    municipalReceptionDate: z.string().refine(isIsoDate, "La fecha debe ser válida."),
  })
  .refine((value) => value.provisionalDeliveryDate !== "" || value.municipalReceptionDate !== "", {
    path: ["provisionalDeliveryDate"],
    message: "Indica al menos una de las dos fechas.",
  });

function isIsoDate(value: string | null): boolean {
  if (value === null || value === "") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const ROLE_OPTIONS = ["PROPIETARIO", "ENCARGADO", "SUPERVISOR", "ADMIN_OBRA", "GERENTE", "ADMIN"] as const;

export const userSchema = z
  .object({
    name: requiredText("El nombre"),
    email: z.string().trim().toLowerCase().email("Correo no válido."),
    phone: requiredText("El teléfono"),
    role: z.enum(ROLE_OPTIONS, { message: "Rol no válido (Propietario, Jefe PostVenta, Supervisor, Administrador de obra, Gerente o Coordinador)." }),
    zoneIds: z.array(z.string()),
    projectIds: z.array(z.string()).default([]),
  })
  .superRefine((user, context) => {
    if (user.role === "ENCARGADO" && user.zoneIds.length === 0) {
      context.addIssue({ code: "custom", path: ["zoneIds"], message: "Un Jefe PostVenta necesita al menos una zona." });
    }
    if (user.role === "SUPERVISOR" && user.zoneIds.length === 0) {
      context.addIssue({ code: "custom", path: ["zoneIds"], message: "Un Supervisor necesita al menos una zona." });
    }
    if (user.role === "ADMIN_OBRA" && user.projectIds.length === 0) {
      context.addIssue({ code: "custom", path: ["projectIds"], message: "Un administrador de obra necesita al menos una obra." });
    }
  });

export const crewSchema = z.object({
  name: requiredText("El nombre"),
  type: z.enum(["INTERNO", "SUBCONTRATO"]),
  contactName: requiredText("El contacto"),
  phone: requiredText("El teléfono"),
  zoneId: z.string().min(1, "Elige la zona."),
  projectIds: z.array(z.string()),
  specialty: z.string().trim().max(120, "Usa 120 caracteres como máximo.").transform((value) => value || null),
});

/** Primer mensaje de error por campo, para mostrar bajo cada input. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    result[key] ??= issue.message;
  }
  return result;
}

/** Formulario de ingreso. La contraseña solo se exige; no se recorta ni se valida su forma aquí. */
/** Contraseña nueva: mínimo 8 caracteres, con letras y números. */
export const newPasswordSchema = z
  .string()
  .min(8, "Usa al menos 8 caracteres.")
  .max(72, "Usa como máximo 72 caracteres.")
  .regex(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/, "Incluye al menos una letra.")
  .regex(/[0-9]/, "Incluye al menos un número.");

export const passwordPairSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((value) => value.password === value.confirm, { path: ["confirm"], message: "Las contraseñas no coinciden." });

/** Crear cuenta con correo y contraseña (después se pide el acceso al Coordinador). */
export const registerSchema = z
  .object({
    name: z.string().trim().min(3, "Escribe tu nombre y apellido.").max(120, "Usa como máximo 120 caracteres."),
    email: z.string().trim().toLowerCase().min(1, "Ingresa tu correo.").email("Escribe un correo válido, por ejemplo nombre@empresa.cl."),
    phone: z.string().trim().refine((value) => normalizePhone(value) !== null, "Escribe un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.").transform((value) => normalizePhone(value) as string),
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, { path: ["confirm"], message: "Las contraseñas no coinciden." });

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Ingresa tu correo.").email("Escribe un correo válido, por ejemplo nombre@empresa.cl."),
  password: z.string().min(1, "Ingresa tu contraseña."),
});
