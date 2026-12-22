/**
 * Campañas de Sixa: según la fecha, su ventana lleva decoración en el fondo y accesorios. Se
 * repiten todos los años. Fechas definidas por Matías (2026-12-22); del 1 al 21 de noviembre no hay.
 */
export type SixaSeason =
  | "NAVIDAD"
  | "ANO_NUEVO"
  | "PLAYA"
  | "COLEGIO"
  | "PASCUA"
  | "OTONO"
  | "INVIERNO"
  | "FIESTAS_PATRIAS"
  | "HALLOWEEN";

/** Desde y hasta (MM-DD), ambos inclusive. Año Nuevo cruza el cambio de año. */
export const SIXA_SEASONS: readonly { season: SixaSeason; from: string; to: string }[] = [
  { season: "NAVIDAD", from: "11-22", to: "12-25" },
  { season: "ANO_NUEVO", from: "12-26", to: "01-15" },
  // Hasta el 29 para que el día extra de los años bisiestos no quede sin campaña.
  { season: "PLAYA", from: "01-16", to: "02-29" },
  { season: "COLEGIO", from: "03-01", to: "03-16" },
  { season: "PASCUA", from: "03-17", to: "04-17" },
  { season: "OTONO", from: "04-18", to: "06-20" },
  { season: "INVIERNO", from: "06-21", to: "08-31" },
  { season: "FIESTAS_PATRIAS", from: "09-01", to: "09-30" },
  { season: "HALLOWEEN", from: "10-01", to: "10-31" },
];

/** Campaña de una fecha (YYYY-MM-DD), o null si ese día Sixa va como siempre. */
export function seasonFor(isoDate: string): SixaSeason | null {
  const day = isoDate.slice(5, 10);
  const found = SIXA_SEASONS.find(({ from, to }) => (from <= to ? day >= from && day <= to : day >= from || day <= to));
  return found?.season ?? null;
}

/** Año que se celebra: en diciembre, el que viene. */
export function celebratedYear(isoDate: string): number {
  const year = Number(isoDate.slice(0, 4));
  return isoDate.slice(5, 7) === "12" ? year + 1 : year;
}
