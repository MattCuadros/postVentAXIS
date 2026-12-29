/**
 * Tipos del dominio de Postventa.
 * Espejo 1:1 del futuro schema.prisma: el frontend se construye contra estos
 * tipos y, al llegar el backend, solo cambia la fuente de datos.
 */

/**
 * ADMIN_OBRA: administrador de obra, solo lectura de indicadores de fallas de sus obras (incluidas
 * las ya entregadas). No participa en la máquina de estados de los tickets.
 */
export type Role = "ADMIN" | "ENCARGADO" | "PROPIETARIO" | "ADMIN_OBRA" | "GERENTE" | "SUPERVISOR";

export type TicketStatus =
  | "INGRESADO"
  | "EN_REVISION"
  | "ASIGNADO"
  | "VISITA_INSPECTIVA"
  | "PROGRAMADO"
  | "EN_EJECUCION"
  | "EN_RECEPCION"
  | "CERRADO"
  | "NO_PROCEDE";

/**
 * HABITACIONAL_MIXTO: conjunto con casas (dirección propia), edificios (bloque y depto.) y locales (migración 0022).
 * OTRO: obra que no calza en los demás tipos; admite cualquier tipo de unidad o recinto.
 */
export type ProjectType = "HABITACIONAL_EXTENSION" | "HABITACIONAL_ALTURA" | "HABITACIONAL_MIXTO" | "RETAIL" | "INSTITUCIONAL" | "URBANIZACION" | "OFICINAS" | "INDUSTRIAL" | "OTRO";
/** BODEGA: bodega de la obra (número o código como B-001, piso 1 o subterráneo; migración 0027). */
/** ESPACIO_COMUN: quincho, sala multiuso, piscina…; sin propietario, lo gestiona solo el comité (migración 0019). */
export type UnitType = "CASA" | "DEPARTAMENTO" | "LOCAL" | "OFICINA" | "RECINTO" | "SECTOR" | "BODEGA" | "ESPACIO_COMUN";
export type WorkCrewType = "INTERNO" | "SUBCONTRATO";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Zone {
  id: string;
  name: string;
  code: "N" | "C" | "S" | "A";
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  /** Solo ENCARGADO y SUPERVISOR: zonas bajo su responsabilidad. */
  zoneIds: string[];
  /** Solo ADMIN_OBRA: obras que administra (en construcción o ya entregadas). */
  projectIds: string[];
  active: boolean;
  /** Foto de perfil: "sb:avatars/…" en Supabase Storage, o data URL en la pantalla de pruebas. */
  avatarUrl?: string | null;
}

/** Contacto del edificio, condominio o comunidad para coordinar visitas o recibir requerimientos. */
export interface ProjectRepresentative {
  name: string;
  /** Cargo o calidad: "Administrador del edificio", "Presidente del comité", "Conserje"… */
  role: string | null;
  phone: string | null;
  email: string | null;
}

export interface Project {
  id: string;
  name: string;
  /** Sigla única de 2 a 4 caracteres (letras y números, empieza con letra; ej. CDL2) usada en el folio. */
  code: string;
  type: ProjectType;
  zoneId: string;
  address: string;
  commune: string;
  location: GeoPoint;
  /** Solo lo ven el Coordinador y el encargado de la zona (tabla aparte en Supabase, 0016). */
  representative?: ProjectRepresentative | null;
  /**
   * Validación del Coordinador (migración 0023). Ausente o null = aprobada. Una obra creada por un
   * Jefe PostVenta queda PENDIENTE: admite unidades, pero no requerimientos, hasta que se apruebe.
   */
  approvalStatus?: ProjectApprovalStatus | null;
  /** Quien la creó y pidió la validación (Jefe PostVenta). */
  requestedById?: string | null;
  /** Motivo del rechazo, visible para quien la pidió. */
  rejectionReason?: string | null;
}

export type ProjectApprovalStatus = "PENDIENTE" | "RECHAZADA";

export interface Unit {
  id: string;
  projectId: string;
  type: UnitType;
  /** Torre o bloque; null en casas. */
  tower: string | null;
  floor: number | null;
  number: string;
  /** null: sin propietario cargado aún (se completa después, o al firmar un documento con sus datos). */
  ownerId: string | null;
  provisionalDeliveryDate: string | null;
  municipalReceptionDate: string | null;
  deliveryDate: string | null;
  /** Dirección propia (calle y número municipal) de casas y locales; opcional (migración 0022). */
  address?: string | null;
}

export interface TicketCategory {
  id: string;
  name: string;
}

export interface WorkCrew {
  id: string;
  name: string;
  type: WorkCrewType;
  contactName: string;
  phone: string;
  zoneId: string;
  /** Obras que atiende el equipo dentro de su zona base. */
  projectIds: string[];
  /** Subcontratos: datos del registro de cierre de obra (opcionales; los internos no los usan). */
  rut?: string | null;
  specialty?: string | null;
  email?: string | null;
  /** Última evaluación final de subcontratista (formulario AXIS-SGC, al cierre de obra). */
  evaluation?: SubcontractEvaluation | null;
}

export type SubcontractCategory = "A" | "B" | "C" | "D";

export interface SubcontractEvaluation {
  /** Fecha ISO (YYYY-MM-DD) de la evaluación. */
  date: string | null;
  /** Nota final de 1,0 a 7,0. */
  grade: number | null;
  category: SubcontractCategory | null;
  /** ¿Recomienda volver a contratarlo? */
  recommended: boolean | null;
}

/** Límites de captura, validados en el cliente antes de subir (y luego en el backend). */
export const MAX_VIDEO_SECONDS = 60;
export const MAX_IMAGE_MB = 3;
export const MAX_VIDEO_MB = 15;

export type TicketMediaType = "IMAGE" | "VIDEO";
/** Paso del flujo en que se capturó: ingreso del propietario, visita inspectiva o solución. */
export type TicketMediaStage = "PROBLEMA" | "VISITA" | "SOLUCION";

/**
 * Foto o video corto de un ticket. `url` es hoy un data URL (fotos) o una referencia local
 * "local-media:<id>" (videos en IndexedDB); con backend será la clave del objeto en Cloudflare R2.
 */
export interface TicketMedia {
  id: string;
  url: string;
  type: TicketMediaType;
  /** Solo VIDEO; null en imágenes. */
  durationSeconds: number | null;
  stage: TicketMediaStage;
  uploadedById: string;
  createdAt: string;
}

export interface TicketDiscard {
  reason: string;
  byId: string;
  at: string;
}

export interface Ticket {
  id: string;
  /** Correlativo legible por obra y zona, ej. MIR-0012-C. */
  folio: string;
  unitId: string;
  categoryId: string;
  /** Categoría elegida originalmente por el propietario. */
  reportedCategoryId: string;
  /** Recinto donde está la falla: baño, cocina, dormitorio, etc. */
  room: string;
  description: string;
  status: TicketStatus;
  /**
   * Registro completo de fotos y videos. Se conserva siempre (no hay borrado al cerrar el ticket):
   * es el historial de fallas que usa el Administrador de Obra para prevenir en obras siguientes.
   */
  media: TicketMedia[];
  createdById: string;
  encargadoId: string | null;
  crewId: string | null;
  /** Fecha de la visita inspectiva (agendada mientras está ASIGNADO; efectiva después). */
  visitDate: string | null;
  /** Hora "HH:mm" de la visita; null si no se definió. */
  visitTime: string | null;
  scheduledDate: string | null;
  /** Hora "HH:mm" del trabajo programado; null si no se definió. */
  scheduledTime: string | null;
  /** Motivo obligatorio cuando status = NO_PROCEDE. */
  rejectionReason: string | null;
  /** Referencias de documentos externos (folios de OI/OT, n° de requerimiento) para enlazar cargas posteriores. */
  externalRefs: string[];
  documents: TicketDocument[];
  /** Atención excepcional fuera de garantía, visible solo para el equipo Axis. */
  specialCase: { reason: string; markedById: string; markedAt: string } | null;
  /**
   * Eliminado por el Coordinador por estar mal ingresado (solo en datos de ejemplo: los reales
   * eliminados no llegan en la lectura de Supabase). No se muestra ni suma en ninguna parte.
   */
  discarded?: TicketDiscard | null;
  createdAt: string;
  updatedAt: string;
}

/** Datos que una transición puede registrar además del cambio de estado. */
/** Tipos de documento que el encargado puede cargar para registrar o avanzar un requerimiento. */
/** ACTA_RECEPCION: acta de conformidad firmada por el propietario (PDF o imagen), al cerrar desde "Esperando conformidad". */
/** RESPALDO_TRABAJO: PDF adjunto al solicitar la recepción; también lo ve el propietario. */
export type DocumentKind = "EMAIL" | "OFICIO" | "OI" | "OI_FIRMADA" | "OT" | "INFORME_AXIS" | "ACTA_RECEPCION" | "RESPALDO_TRABAJO";

/** PDF adjunto a un ticket. El archivo vive en IndexedDB del navegador (src/data/document-store.ts). */
export interface TicketDocument {
  id: string;
  kind: DocumentKind;
  fileName: string;
  size: number;
  uploadedById: string;
  uploadedAt: string;
}

export interface TicketChanges {
  encargadoId?: string;
  crewId?: string;
  visitDate?: string;
  visitTime?: string | null;
  scheduledDate?: string;
  scheduledTime?: string | null;
  rejectionReason?: string;
  categoryId?: string;
  /** Fotos y videos de terreno: se agregan a los existentes. */
  media?: TicketMedia[];
  /** Documentos (ej. acta de conformidad firmada): se agregan a los existentes. */
  documents?: TicketDocument[];
}

export interface TicketStatusHistory {
  id: string;
  ticketId: string;
  from: TicketStatus | null;
  to: TicketStatus;
  changedById: string;
  comment: string | null;
  /**
   * Calidad en que actuó la persona en ese momento ("Titular", "Familiar (hijo)", etc.), como
   * texto fijo: la relación puede cambiar después y el historial no. null si quien actuó no es
   * propietario ni responsable de la unidad (ej. personal Axis).
   */
  actorCapacity: string | null;
  createdAt: string;
}

/** Cómo se relaciona un responsable con el titular de la unidad. */
export type ResponsibleRelation = "FAMILIAR" | "REPRESENTANTE" | "ADMIN_COMITE" | "OTRO";

/**
 * Persona (con rol PROPIETARIO) que, además del titular (`Unit.ownerId`), puede ver y reportar
 * requerimientos de una unidad, y opcionalmente firmar la conformidad. Una misma persona puede
 * ser responsable de varias unidades, incluso de obras distintas.
 */
export interface UnitResponsible {
  id: string;
  unitId: string;
  userId: string;
  relation: ResponsibleRelation;
  /** Parentesco u otro detalle libre ("hijo", "sobrina"); obligatorio si relation es FAMILIAR u OTRO. */
  relationNote: string | null;
  canSignConformity: boolean;
  createdAt: string;
  createdById: string;
}
