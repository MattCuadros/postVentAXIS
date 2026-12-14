"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useDataApi } from "@/data/api";
import { useSession } from "@/data/session-context";
import { remoteSyncMessage } from "@/data/remote";
import { useQuery } from "@/data/use-query";
import { formatCoordinates } from "@/lib/geo";
import { parseProjectSheet, PROJECT_TEMPLATE_FILENAME, PROJECT_TEMPLATE_URL, type ParsedProject } from "@/lib/project-import";
import { ownerLabel, PROJECT_TYPE_LABEL } from "@/lib/project-types";
import type { SheetRow } from "@/lib/sheet";
import { validateUnitImport, type UnitImportRow } from "@/lib/unit-import";
import type { GeoPoint, Project } from "@/types/domain";

interface Props {
  onDone: (result: { project: Project; units: number; skipped: number; newOwners: number }) => void;
  onCancel: () => void;
}

interface Review {
  fileName: string;
  parsed: ParsedProject;
  units: UnitImportRow[];
  /** Ubicación final (leída o buscada); null si no se pudo resolver. */
  location: GeoPoint | null;
  locationLabel: string | null;
  locationError: string | null;
}

/** Hoja «Obra» como filas (A = campo, B = valor) y hoja «Unidades» como objetos por encabezado. */
async function readProjectWorkbook(file: File): Promise<{ obra: unknown[][]; unidades: SheetRow[] }> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const find = (name: string, fallback: number) =>
    book.Sheets[book.SheetNames.find((sheet) => sheet.trim().toLowerCase() === name) ?? book.SheetNames[fallback] ?? ""];
  const obra = find("obra", 0);
  const unidades = find("unidades", 1);
  if (!obra) throw new Error("Sin hoja Obra");
  return {
    obra: XLSX.utils.sheet_to_json<unknown[]>(obra, { header: 1, defval: "", raw: true }),
    unidades: unidades ? XLSX.utils.sheet_to_json<SheetRow>(unidades, { defval: "", raw: true }) : [],
  };
}

async function locate(parsed: ParsedProject): Promise<{ point: GeoPoint | null; label: string | null }> {
  if (parsed.location) return { point: parsed.location, label: null };
  if (parsed.locate === null) return { point: null, label: null };
  const [path, body] = parsed.locate === "LINK"
    ? ["/api/resolve-maps-link", { url: parsed.values.locationText }]
    : ["/api/geocode", { address: parsed.values.address, commune: parsed.values.commune }];
  try {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) return { point: null, label: null };
    const found = (await response.json()) as { lat: number; lng: number; label?: string };
    return { point: { lat: found.lat, lng: found.lng }, label: found.label ?? null };
  } catch {
    return { point: null, label: null };
  }
}

/** Alta de una obra completa desde la plantilla Excel: descargar → completar → cargar → revisar → crear. */
export function ProjectTemplateImporter({ onDone, onCancel }: Props) {
  const api = useDataApi();
  const { user, realUser } = useSession();
  // Un Jefe PostVenta solo crea obras de sus zonas, y quedan por validar del Coordinador.
  const byChief = realUser?.role !== "ADMIN";
  const { data: zones } = useQuery(api.getZones);
  const { data: projects } = useQuery(api.getProjects);
  const { data: users } = useQuery(api.getUsers);
  const inputRef = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file || !zones || !projects || !users) return;
    setError(null);
    setReview(null);
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError("Carga la plantilla en Excel (.xlsx).");
      return;
    }
    setReading(true);
    try {
      const { obra, unidades } = await readProjectWorkbook(file);
      const parsed = parseProjectSheet(obra, zones, projects);
      if (byChief && parsed.values.zoneId && !user?.zoneIds.includes(parsed.values.zoneId)) parsed.errors.push("Solo puedes crear obras en tus zonas.");
      const type = parsed.values.type;
      const units = type ? validateUnitImport(unidades, [], users, type, ownerLabel(type)) : [];
      const found = parsed.errors.length === 0 ? await locate(parsed) : { point: parsed.location, label: null };
      const locationError = parsed.errors.length === 0 && found.point === null
        ? parsed.locate === "LINK"
          ? "No pudimos leer el enlace de Google Maps. Pega las coordenadas o el enlace largo en «Ubicación»."
          : "No encontramos la dirección. Pega las coordenadas o un enlace de Google Maps en «Ubicación»."
        : null;
      setReview({ fileName: file.name, parsed, units, location: found.point, locationLabel: found.label, locationError });
    } catch {
      setError("No pudimos leer el archivo. Usa la plantilla de obra nueva (.xlsx) con sus hojas «Obra» y «Unidades».");
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const validUnits = review?.units.filter((row) => row.errors.length === 0 && row.unit) ?? [];
  const invalidUnits = (review?.units.length ?? 0) - validUnits.length;
  const blocking = review ? review.parsed.errors.length > 0 || review.location === null : true;

  async function handleCreate() {
    if (!review || blocking || !review.location) return;
    const { values } = review.parsed;
    if (!values.type) return;
    setSaving(true);
    setError(null);
    try {
      const newOwners = new Map<string, { name: string; email: string; phone: string }>();
      const units = validUnits.map((row) => {
        let ownerId: string | null = null;
        if (row.owner && "id" in row.owner) ownerId = row.owner.id;
        else if (row.owner && "create" in row.owner) {
          newOwners.set(row.owner.create.email.toLowerCase(), row.owner.create);
          ownerId = `new:${row.owner.create.email}`;
        }
        const unit = row.unit!;
        return {
          ...unit,
          ownerId,
          provisionalDeliveryDate: unit.provisionalDeliveryDate ?? values.provisionalDeliveryDate,
          municipalReceptionDate: unit.municipalReceptionDate ?? values.municipalReceptionDate,
        };
      });
      const { project } = await api.createProjectWithUnits(
        {
          name: values.name, code: values.code, type: values.type, zoneId: values.zoneId,
          address: values.address, commune: values.commune, location: review.location,
          ...(values.representative ? { representative: values.representative } : {}),
        },
        units,
        [...newOwners.values()].map((owner) => ({ ...owner, role: "PROPIETARIO" as const, projectIds: [], zoneIds: [], active: true })),
        realUser!,
      );
      const createdIds = newOwners;
      onDone({ project, units: validUnits.length, skipped: invalidUnits, newOwners: createdIds.size });
    } catch (caught) {
      setError(remoteSyncMessage(caught) ?? "No pudimos crear la obra. No se guardó nada: revisa el código de obra y vuelve a intentarlo.");
    } finally {
      setSaving(false);
    }
  }

  const values = review?.parsed.values;
  const zoneName = zones?.find((zone) => zone.id === values?.zoneId)?.name;

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex flex-col gap-2 text-sm text-ink-secondary">
        <li>
          1. Descarga la plantilla y ábrela en Excel. Completa la hoja <strong className="text-ink">Obra</strong>: los datos de la obra y, según el tipo, la configuración (torres, pisos, casas o el detalle de recintos y espacios comunes). La hoja <strong className="text-ink">Unidades</strong> se genera sola; ahí puedes agregar fechas y datos de cada propietario.{" "}
          <a href={PROJECT_TEMPLATE_URL} download={PROJECT_TEMPLATE_FILENAME} className="font-bold text-accent hover:underline">Descargar plantilla</a>
        </li>
        <li>2. Guárdala y cárgala aquí. Verás un resumen antes de crear nada.</li>
        <li>3. Las unidades con errores se omiten; las puedes agregar después desde la obra.</li>
      </ol>

      <div>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          className="sr-only"
          id="project-template-file"
          aria-label="Plantilla de obra nueva"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <Button variant="secondary" disabled={reading || !zones || !users} onClick={() => inputRef.current?.click()}>
          {reading ? "Leyendo…" : review ? "Cargar otra planilla" : "Cargar plantilla completada"}
        </Button>
      </div>

      {error && <Notice tone="danger">{error}</Notice>}

      {review && values && (
        <section aria-label="Resumen de la carga" className="flex flex-col gap-4 rounded-md border border-line-soft p-4">
          <p className="text-xs text-ink-meta">{review.fileName}</p>
          {review.parsed.errors.length > 0 ? (
            <div role="alert" className="text-sm">
              <p className="font-bold text-danger">Corrige la hoja «Obra» antes de continuar:</p>
              <ul className="mt-1 list-disc pl-5 text-ink">{review.parsed.errors.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          ) : (
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-ink-secondary">Obra</dt><dd className="font-bold text-ink">{values.name} · {values.code}</dd>
              <dt className="text-ink-secondary">Tipo</dt><dd className="text-ink">{values.type ? PROJECT_TYPE_LABEL[values.type] : "—"}</dd>
              <dt className="text-ink-secondary">Zona</dt><dd className="text-ink">{zoneName}</dd>
              <dt className="text-ink-secondary">Dirección</dt><dd className="text-ink">{values.address}, {values.commune}</dd>
              <dt className="text-ink-secondary">Ubicación</dt>
              <dd className="text-ink">
                {review.location ? formatCoordinates(review.location) : <span className="text-danger">{review.locationError}</span>}
                {review.locationLabel && <span className="block text-xs text-ink-meta">Encontrada: {review.locationLabel}. Revisa que sea el lugar correcto.</span>}
              </dd>
              {values.representative && (<><dt className="text-ink-secondary">Representante</dt><dd className="text-ink">{values.representative.name}</dd></>)}
            </dl>
          )}

          <div className="text-sm">
            <p className="text-ink">
              <strong>{validUnits.length}</strong> {validUnits.length === 1 ? "unidad lista" : "unidades listas"} para crear
              {invalidUnits > 0 && <> · <strong className="text-danger">{invalidUnits}</strong> con errores (se omiten)</>}
            </p>
            {review.units.length === 0 && review.parsed.errors.length === 0 && (
              <p className="mt-1 text-ink-secondary">
                La hoja «Unidades» llegó vacía. Revisa la configuración en la hoja «Obra» y guarda el archivo en Excel (las unidades se calculan al abrirlo). Si creas la obra así, las unidades se agregan después desde su detalle.
              </p>
            )}
            {invalidUnits > 0 && (
              <ul className="mt-2 max-h-48 list-disc overflow-y-auto pl-5 text-ink-secondary">
                {review.units.filter((row) => row.errors.length > 0 || !row.unit).map((row) => (
                  <li key={row.line}>Fila {row.line}{row.label ? ` (${row.label})` : ""}: {row.errors.join(" ") || "no crea una unidad nueva."}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>Cancelar</Button>
        <Button disabled={blocking || saving} onClick={() => void handleCreate()}>
          {saving ? "Creando…" : `Crear obra${validUnits.length > 0 ? ` y ${validUnits.length} ${validUnits.length === 1 ? "unidad" : "unidades"}` : ""}${byChief ? " (por validar)" : ""}`}
        </Button>
      </div>
    </div>
  );
}
