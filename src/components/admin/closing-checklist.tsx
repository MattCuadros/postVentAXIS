"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ExampleBadge } from "@/components/ui/example-badge";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDataApi } from "@/data/api";
import {
  addClosingLink,
  closingDocumentUrl,
  closingErrorMessage,
  deleteClosingDocument,
  reviewClosingDocument,
  saveClosingItem,
  setClosingNotApplicable,
  uploadClosingDocument,
} from "@/data/closing";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useClosing } from "@/data/use-closing";
import { useExampleData } from "@/data/use-example-data";
import { useQuery } from "@/data/use-query";
import { cn } from "@/lib/cn";
import {
  canDeleteClosingDocument,
  canImportSubcontracts,
  canReviewClosing,
  canUploadClosing,
  CLOSING_DOC_STATUS_LABEL,
  closingItemAcceptsFile,
  closingDocumentLink,
  DRIVE_LINK_KIND_LABEL,
  parseDriveLink,
  CLOSING_STATE_LABEL,
  closingItemId,
  closingProgress,
  closingProjectsFor,
  type ClosingDocument,
  type ClosingDocumentStatus,
  type ClosingItem,
  type ClosingItemState,
  formatFileSize,
  itemState,
  MAX_REGISTER_MB,
  REGISTER_FILE_ACCEPT,
  sortedItems,
  SUBCONTRACT_REGISTER_ITEM,
} from "@/lib/closing";
import { formatDateTime, formatLongDate } from "@/lib/format";
import {
  downloadSubcontractTemplate,
  parseSubcontractSheet,
  planCrewUpsert,
  readSubcontractFile,
  type CrewUpsertPlan,
  type SubcontractParseResult,
} from "@/lib/subcontract-import";
import type { Project } from "@/types/domain";

const STATE_TONE: Record<ClosingItemState, string> = {
  PENDIENTE: "bg-surface-secondary text-ink-secondary",
  CARGADO: "bg-accent-soft text-accent",
  OBSERVADO: "bg-brand-orange-soft text-brand-orange-ink",
  APROBADO: "bg-success/10 text-success",
  NO_APLICA: "bg-surface-secondary text-ink-meta",
};

const DOC_TONE: Record<ClosingDocumentStatus, ClosingItemState> = { CARGADO: "CARGADO", APROBADO: "APROBADO", OBSERVADO: "OBSERVADO" };

function StateChip({ state, label }: { state: ClosingItemState; label?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-bold", STATE_TONE[state])}>
      {label ?? CLOSING_STATE_LABEL[state]}
    </span>
  );
}

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 w-full min-w-24 overflow-hidden rounded-full bg-surface-secondary" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-10 shrink-0 text-right text-sm font-bold tabular-nums text-ink">{percent}%</span>
    </div>
  );
}

/** Resumen de avance por obra (y, para el superadministrador, la lista de documentos que se piden). */
export function ClosingOverview({ basePath }: { basePath: string }) {
  const { user } = useSession();
  const api = useDataApi();
  const { data: projects } = useQuery(api.getProjects);
  const { data: zones } = useQuery(api.getZones);
  const { data, reload, remoteItems } = useClosing();
  const { isExampleProject } = useExampleData();

  if (user === null || projects === undefined || data === null) return <ContentSkeleton label="Cargando cierre de obra…" />;

  const visible = closingProjectsFor(user, projects).toSorted((a, b) => a.name.localeCompare(b.name, "es"));
  const items = sortedItems(data.items);

  return (
    <div className="pb-8">
      <PageHeader
        title="Cierre de obra"
        subtitle={
          <p>
            Documentos de calidad que el equipo de obra entrega al cierre y que Postventa necesita para atender garantías.
            {user.role === "ADMIN_OBRA" ? " Cárgalos en cada obra; el superadministrador los revisa." : user.role === "ENCARGADO" ? " Consulta y descarga lo cargado en las obras de tus zonas." : " El administrador de obra los carga; tú los apruebas u observas."}
          </p>
        }
      />

      {visible.length === 0 ? (
        <div className="mt-6 rounded-lg border border-line-soft bg-surface p-8 text-center shadow-card">
          <p className="font-bold text-ink">No tienes obras asignadas</p>
          <p className="mt-1 text-sm text-ink-secondary">Cuando se te asigne una obra, aquí verás su checklist de cierre.</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-line-soft bg-surface px-6 py-2 shadow-card">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead>
              <tr className="border-b border-line-soft">
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Obra</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Zona</th>
                <th scope="col" className="w-56 py-4 pr-4 font-bold text-ink">Avance</th>
                <th scope="col" className="py-4 pr-4 text-right font-bold text-ink">Por revisar</th>
                <th scope="col" className="py-4 pr-4 text-right font-bold text-ink">Observados</th>
                <th scope="col" className="py-4 pr-4 text-right font-bold text-ink">Pendientes</th>
                <th scope="col" className="py-4 text-right font-bold text-ink"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((project) => {
                const progress = closingProgress(project.id, items, data.documents, data.notApplicable);
                return (
                  <tr key={project.id} className="border-b border-line-soft last:border-b-0">
                    <td className="py-4 pr-4 font-bold text-ink">
                      {project.name} <span className="font-normal text-ink-meta">· {project.code}</span>
                      {isExampleProject(project.id) && <ExampleBadge className="ml-2" />}
                    </td>
                    <td className="py-4 pr-4 text-ink">{zones?.find((zone) => zone.id === project.zoneId)?.name ?? "—"}</td>
                    <td className="py-4 pr-4">
                      <ProgressBar percent={progress.percent} label={`Avance del cierre de ${project.name}`} />
                      <span className="text-xs text-ink-meta">{progress.done} de {progress.total} listos</span>
                    </td>
                    <td className="py-4 pr-4 text-right tabular-nums text-ink">{progress.toReview}</td>
                    <td className={cn("py-4 pr-4 text-right tabular-nums", progress.observed > 0 ? "font-bold text-brand-orange-ink" : "text-ink")}>{progress.observed}</td>
                    <td className="py-4 pr-4 text-right tabular-nums text-ink">{progress.pending}</td>
                    <td className="py-4 text-right">
                      <Link href={`${basePath}/${project.id}`} className="text-sm font-bold text-accent hover:underline" aria-label={`Ver checklist de ${project.name}`}>
                        Ver checklist
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {canReviewClosing(user) && <ClosingItemsManager items={items} remote={remoteItems} onSaved={reload} />}
    </div>
  );
}

function ClosingItemsManager({ items, remote, onSaved }: { items: ClosingItem[]; remote: boolean; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState<ClosingItem | "new" | null>(null);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function open(item: ClosingItem | "new") {
    setEditing(item);
    setLabel(item === "new" ? "" : item.label);
    setDescription(item === "new" ? "" : item.description ?? "");
    setError(null);
  }

  async function save(item: ClosingItem) {
    setSaving(true);
    setError(null);
    try {
      await saveClosingItem(remote, item, items);
      await onSaved();
      setEditing(null);
    } catch (saveError) {
      setError(closingErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Documentos que se piden" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">Documentos que se piden</h2>
          <p className="text-sm text-ink-secondary">La misma lista para todas las obras. Desactivar un documento lo saca del avance sin borrar lo ya cargado.</p>
        </div>
        <Button variant="secondary" onClick={() => open("new")}>Agregar documento</Button>
      </div>
      <ul className="mt-4 divide-y divide-line-soft rounded-lg border border-line-soft bg-surface px-6 shadow-card">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
            <div className="min-w-0 max-w-3xl">
              <p className={cn("font-bold", item.active ? "text-ink" : "text-ink-meta line-through")}>{item.label}</p>
              {item.description && <p className="text-sm text-ink-secondary">{item.description}</p>}
            </div>
            <div className="flex gap-3">
              <button type="button" className="text-sm font-bold text-accent hover:underline" onClick={() => open(item)}>Editar</button>
              <button type="button" className="text-sm font-bold text-accent hover:underline" disabled={saving} onClick={() => void save({ ...item, active: !item.active })}>
                {item.active ? "Desactivar" : "Activar"}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} title={editing === "new" ? "Agregar documento" : "Editar documento"} onClose={() => setEditing(null)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (editing === null) return;
            const base = editing === "new" ? { id: closingItemId(label), sort: 0, active: true } : editing;
            void save({ ...base, label: label.trim(), description: description.trim() || null });
          }}
        >
          <Input name="closing-item-label" label="Nombre" value={label} onChange={(event) => setLabel(event.target.value)} required maxLength={120} />
          <Textarea name="closing-item-description" label="Qué debe incluir (opcional)" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button type="submit" disabled={saving || label.trim().length < 2}>{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}

type Pending = { kind: "review"; doc: ClosingDocument } | { kind: "na"; item: ClosingItem } | null;

/** Pegar el enlace de Google Drive de un documento de cierre (validado; se confirma que está compartido con Axis DC). */
function DriveLinkForm({ item, onCancel, onSave }: { item: ClosingItem; onCancel: () => void; onSave: (link: string, name: string) => void }) {
  const [link, setLink] = useState("");
  const [name, setName] = useState(item.label);
  const [shared, setShared] = useState(false);
  const [touched, setTouched] = useState(false);
  const parsed = parseDriveLink(link);
  const linkError = touched && !parsed.ok ? parsed.message : undefined;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (parsed.ok && shared && name.trim().length >= 2) onSave(parsed.url, name);
      }}
    >
      <p className="text-sm text-ink-secondary">
        Sube el archivo a la carpeta de la obra en el Google Drive de Axis (estructura del sistema de gestión de calidad) y pega aquí su enlace. Puede ser un archivo o una carpeta.
      </p>
      <Input label="Nombre del documento" name="drive-name" value={name} maxLength={200} onChange={(event) => setName(event.target.value)} error={touched && name.trim().length < 2 ? "Escribe un nombre." : undefined} />
      <Input label="Enlace de Google Drive" name="drive-link" type="url" placeholder="https://drive.google.com/…" value={link}
        onChange={(event) => setLink(event.target.value)} onBlur={() => setTouched(true)} error={linkError} />
      {parsed.ok && <p className="-mt-2 text-xs text-success">{DRIVE_LINK_KIND_LABEL[parsed.kind]} reconocido.</p>}
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-1" checked={shared} onChange={(event) => setShared(event.target.checked)} />
        <span>Confirmo que en Drive está compartido con <b>Axis DC</b> (Compartir › Acceso general › «Axis DC: cualquier persona de este grupo con el vínculo»).</span>
      </label>
      {touched && !shared && <p className="-mt-2 text-sm text-danger">Confirma que el enlace está compartido con Axis DC.</p>}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit">Guardar enlace</Button>
      </div>
    </form>
  );
}

/** Checklist de una obra: estado de cada documento, archivos cargados, revisión y "No aplica". */
export function ClosingProjectView({ projectId, basePath }: { projectId: string; basePath: string }) {
  const { user, actorId } = useSession();
  const api = useDataApi();
  const { data: projects } = useQuery(api.getProjects);
  const { data: users } = useQuery(api.getUsers);
  const { data, reload, isReal } = useClosing();
  const { isExampleProject } = useExampleData();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [comment, setComment] = useState("");
  const [linkItem, setLinkItem] = useState<ClosingItem | null>(null);
  const [importPlan, setImportPlan] = useState<{ parsed: SubcontractParseResult; plan: CrewUpsertPlan } | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const importInput = useRef<HTMLInputElement | null>(null);

  if (user === null || projects === undefined || data === null) return <ContentSkeleton label="Cargando checklist…" />;
  const project = closingProjectsFor(user, projects).find((item) => item.id === projectId);
  if (!project) {
    return (
      <div className="mx-auto mt-6 w-full max-w-lg rounded-lg border border-line-soft bg-surface p-6 text-center shadow-card">
        <p className="font-bold text-ink">No encontramos esta obra</p>
        <Link href={basePath} className="mt-3 inline-block text-sm font-bold text-accent hover:underline">Volver a cierre de obra</Link>
      </div>
    );
  }

  const items = sortedItems(data.items).filter((item) => item.active || data.documents.some((doc) => doc.projectId === project.id && doc.itemId === item.id));
  const progress = closingProgress(project.id, data.items, data.documents, data.notApplicable);
  const canUpload = canUploadClosing(user, project.id);
  const canReview = canReviewClosing(user);
  const canImport = canImportSubcontracts(user, project);
  const real = isReal(project.id);
  const userName = (id: string | null) => users?.find((item) => item.id === id)?.name ?? "Personal Axis";

  async function run(key: string, action: () => Promise<void>, success: string) {
    setBusy(key);
    setError(null);
    try {
      await action();
      await reload();
      setNotice(success);
    } catch (actionError) {
      setError(closingErrorMessage(actionError));
    } finally {
      setBusy(null);
    }
  }

  async function openDocument(doc: ClosingDocument) {
    const url = await closingDocumentUrl(doc);
    if (url) window.open(url, "_blank", "noopener");
    else setError("El archivo no está disponible en este navegador.");
  }

  async function prepareImport(file: File) {
    if (!projects) return;
    setError(null);
    try {
      const parsed = parseSubcontractSheet(await readSubcontractFile(file), projects, project ?? null);
      const plan = planCrewUpsert(parsed.rows, await api.getCrews(), projects);
      setImportPlan({ parsed, plan });
    } catch {
      setError("No pudimos leer la planilla. Usa la plantilla del registro de subcontratos (.xlsx).");
    }
  }

  async function importFromDocument(doc: ClosingDocument) {
    const url = await closingDocumentUrl(doc);
    const blob = url ? await fetch(url).then((response) => (response.ok ? response.blob() : null)).catch(() => null) : null;
    if (!blob) {
      setError("No pudimos abrir la planilla cargada.");
      return;
    }
    await prepareImport(new File([blob], doc.fileName));
  }

  return (
    <div className="pb-8">
      <PageHeader
        back={{ href: basePath, label: "Cierre de obra" }}
        title={<>Cierre de obra · {project.name}{isExampleProject(project.id) && <ExampleBadge className="ml-3" />}</>}
        subtitle={<p>{progress.done} de {progress.total} documentos listos · {progress.toReview} por revisar · {progress.observed} observados · {progress.pending} pendientes</p>}
      />
      <div className="mt-4 max-w-xl"><ProgressBar percent={progress.percent} label="Avance del cierre" /></div>

      {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}
      {error && <Notice tone="danger" className="mt-5" onDismiss={() => setError(null)}>{error}</Notice>}

      <ul className="mt-6 flex flex-col gap-4">
        {items.map((item) => {
          const docs = data.documents.filter((doc) => doc.projectId === project.id && doc.itemId === item.id).toSorted((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
          const na = data.notApplicable.find((entry) => entry.projectId === project.id && entry.itemId === item.id);
          const state = itemState(docs, na);
          const isRegister = item.id === SUBCONTRACT_REGISTER_ITEM;
          return (
            <li key={item.id} aria-label={item.label} className="rounded-lg border border-line-soft bg-surface p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-ink">{item.label}</h2>
                    <StateChip state={state} />
                  </div>
                  {item.description && <p className="mt-1 text-sm text-ink-secondary">{item.description}</p>}
                  {na && <p className="mt-1 text-sm text-ink-secondary">No aplica: {na.reason} <span className="text-ink-meta">({userName(na.markedById)}, {formatLongDate(na.markedAt.slice(0, 10))})</span></p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {isRegister && <Button variant="ghost" onClick={() => void downloadSubcontractTemplate(project)}>Descargar plantilla</Button>}
                  {canUpload && (
                    <>
                      {na ? (
                        <Button variant="secondary" disabled={busy !== null} onClick={() => void run(`na-${item.id}`, () => setClosingNotApplicable(real, project.id, item.id, null, actorId ?? user.id), `${item.label} vuelve a pedirse.`)}>
                          Sí aplica
                        </Button>
                      ) : (
                        docs.length === 0 && <Button variant="secondary" disabled={busy !== null} onClick={() => { setComment(""); setPending({ kind: "na", item }); }}>No aplica</Button>
                      )}
                      <Button variant={isRegister ? "secondary" : "primary"} disabled={busy !== null} onClick={() => setLinkItem(item)}>
                        {busy === `ln-${item.id}` ? "Guardando…" : "Agregar enlace de Drive"}
                      </Button>
                      {closingItemAcceptsFile(item.id) && (
                      <Button variant={isRegister ? "primary" : "secondary"} disabled={busy !== null} onClick={() => fileInputs.current[item.id]?.click()}>
                        {busy === `up-${item.id}` ? "Subiendo…" : isRegister ? "Cargar planilla" : "Cargar archivo"}
                      </Button>
                      )}
                      {closingItemAcceptsFile(item.id) && <input
                        ref={(element) => { fileInputs.current[item.id] = element; }}
                        type="file"
                        className="sr-only"
                        aria-label={`Archivo para ${item.label}`}
                        accept={isRegister ? REGISTER_FILE_ACCEPT : ".pdf,.xlsx,.xls,.csv,.doc,.docx,.dwg,.zip,.jpg,.jpeg,.png"}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void run(`up-${item.id}`, () => uploadClosingDocument(real, project.id, item.id, file, actorId ?? user.id), `${file.name} cargado en ${item.label}.`);
                        }}
                      />}
                    </>
                  )}
                  {isRegister && canImport && (
                    <>
                      <Button variant="secondary" onClick={() => importInput.current?.click()}>Importar planilla</Button>
                      <input ref={importInput} type="file" className="sr-only" aria-label="Planilla de subcontratos para importar" accept=".xlsx,.xls,.csv"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void prepareImport(file);
                        }}
                      />
                    </>
                  )}
                </div>
              </div>

              {docs.length > 0 && (
                <ul className="mt-4 divide-y divide-line-soft rounded-md border border-line-soft">
                  {docs.map((doc) => {
                    const link = closingDocumentLink(doc);
                    const linkKind = link ? parseDriveLink(link) : null;
                    return (
                    <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-all font-bold text-ink">{doc.fileName}</span>
                          <StateChip state={DOC_TONE[doc.status]} label={CLOSING_DOC_STATUS_LABEL[doc.status]} />
                        </div>
                        <p className="text-xs text-ink-meta">{linkKind?.ok ? DRIVE_LINK_KIND_LABEL[linkKind.kind] : link ? "Google Drive" : formatFileSize(doc.size)} · {userName(doc.uploadedById)} · {formatDateTime(doc.uploadedAt)}</p>
                        {doc.status === "OBSERVADO" && doc.reviewComment && <p className="mt-1 text-sm text-brand-orange-ink">Observación: {doc.reviewComment}</p>}
                        {doc.status === "APROBADO" && doc.reviewedById && <p className="mt-1 text-xs text-ink-meta">Aprobado por {userName(doc.reviewedById)}</p>}
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {link ? (
                          <a href={link} target="_blank" rel="noopener noreferrer" className="font-bold text-accent hover:underline">Abrir en Drive</a>
                        ) : (
                          <button type="button" className="font-bold text-accent hover:underline" onClick={() => void openDocument(doc)}>Descargar</button>
                        )}
                        {!link && isRegister && canImport && /\.(xlsx|xls|csv)$/i.test(doc.fileName) && (
                          <button type="button" className="font-bold text-accent hover:underline" onClick={() => void importFromDocument(doc)}>Importar a Equipos de trabajo</button>
                        )}
                        {canReview && doc.status !== "APROBADO" && (
                          <button type="button" className="font-bold text-accent hover:underline" disabled={busy !== null}
                            onClick={() => void run(`rv-${doc.id}`, () => reviewClosingDocument(doc, "APROBADO", null, actorId ?? user.id), `${doc.fileName} aprobado.`)}>
                            Aprobar
                          </button>
                        )}
                        {canReview && doc.status !== "OBSERVADO" && (
                          <button type="button" className="font-bold text-accent hover:underline" disabled={busy !== null} onClick={() => { setComment(""); setPending({ kind: "review", doc }); }}>
                            Observar
                          </button>
                        )}
                        {canDeleteClosingDocument(user, doc) && (
                          <button type="button" className="font-bold text-danger hover:underline" disabled={busy !== null}
                            onClick={() => {
                              if (window.confirm(`¿Quitar ${doc.fileName}?`)) void run(`rm-${doc.id}`, () => deleteClosingDocument(doc), `${doc.fileName} quitado.`);
                            }}>
                            Quitar
                          </button>
                        )}
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-ink-meta">
        Los documentos quedan en el Google Drive de Axis; aquí se guarda solo el enlace. Quien revisa lo abre o lo descarga desde Drive con su cuenta Axis DC.
        {` La excepción es el registro de subcontratos: la planilla Excel (hasta ${MAX_REGISTER_MB} MB) se carga aquí mismo para importar los equipos de trabajo.`}
        {!real && " Obra de ejemplo: los registros quedan solo en este navegador."}
      </p>

      <Dialog open={linkItem !== null} title={linkItem ? `Enlace de Drive · ${linkItem.label}` : "Enlace de Drive"} onClose={() => setLinkItem(null)}>
        {linkItem && (
          <DriveLinkForm
            item={linkItem}
            onCancel={() => setLinkItem(null)}
            onSave={(link, name) => {
              const current = linkItem;
              setLinkItem(null);
              void run(`ln-${current.id}`, () => addClosingLink(real, project.id, current.id, link, name, actorId ?? user.id), `${name.trim()} agregado en ${current.label}.`);
            }}
          />
        )}
      </Dialog>

      <Dialog open={pending !== null} title={pending?.kind === "review" ? "Observar documento" : "Marcar como no aplica"} onClose={() => setPending(null)}>
        {pending && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const current = pending;
              setPending(null);
              if (current.kind === "review") {
                void run(`rv-${current.doc.id}`, () => reviewClosingDocument(current.doc, "OBSERVADO", comment, actorId ?? user.id), `${current.doc.fileName} observado. El administrador de obra verá qué corregir.`);
              } else {
                void run(`na-${current.item.id}`, () => setClosingNotApplicable(real, project.id, current.item.id, comment, actorId ?? user.id), `${current.item.label} marcado como no aplica.`);
              }
            }}
          >
            <p className="text-sm text-ink-secondary">{pending.kind === "review" ? `Indica qué debe corregir el equipo de obra en ${pending.doc.fileName}.` : `¿Por qué ${pending.item.label} no aplica a esta obra?`}</p>
            <Textarea name="closing-comment" label={pending.kind === "review" ? "Observación" : "Motivo"} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={pending.kind === "review" ? 500 : 300} required />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setPending(null)}>Cancelar</Button>
              <Button type="submit" disabled={comment.trim().length < (pending.kind === "review" ? 5 : 3)}>Guardar</Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog open={importPlan !== null} title="Importar subcontratos" onClose={() => setImportPlan(null)}>
        {importPlan && (
          <ImportPreview
            project={project}
            plan={importPlan.plan}
            parsed={importPlan.parsed}
            onCancel={() => setImportPlan(null)}
            onConfirm={async () => {
              const { plan } = importPlan;
              setImportPlan(null);
              setBusy("import");
              setError(null);
              try {
                await api.upsertCrews(plan.crews);
                setNotice(`Equipos de trabajo actualizados: ${plan.created} ${plan.created === 1 ? "subcontrato nuevo" : "subcontratos nuevos"} y ${plan.updated} ${plan.updated === 1 ? "actualizado" : "actualizados"}.`);
              } catch (importError) {
                setError(remoteSyncMessage(importError) ?? "No pudimos guardar los subcontratos. Inténtalo nuevamente.");
              } finally {
                setBusy(null);
              }
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function ImportPreview({ project, parsed, plan, onCancel, onConfirm }: { project: Project; parsed: SubcontractParseResult; plan: CrewUpsertPlan; onCancel: () => void; onConfirm: () => Promise<void> }) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {parsed.rows.length > 0 && (
        <p className="text-ink">
          {parsed.rows.length} {parsed.rows.length === 1 ? "subcontrato" : "subcontratos"} para {project.name}: {plan.created} {plan.created === 1 ? "nuevo" : "nuevos"} y {plan.updated} {plan.updated === 1 ? "ya registrado" : "ya registrados"} (se actualizan sus datos y evaluación).
        </p>
      )}
      {parsed.rows.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-md border border-line-soft px-3 py-2">
          {parsed.rows.map((row) => (
            <li key={row.line} className="py-1 text-ink">
              <strong>{row.name}</strong>{row.specialty ? ` · ${row.specialty}` : ""}{row.evaluation?.category ? ` · Categoría ${row.evaluation.category}` : ""}
            </li>
          ))}
        </ul>
      )}
      {parsed.errors.length > 0 && (
        <div role="alert" className="rounded-md bg-danger/5 p-3 text-danger">
          <p className="font-bold">Filas que no se importan:</p>
          <ul className="mt-1 list-disc pl-5">{parsed.errors.map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      )}
      {parsed.warnings.length > 0 && (
        <ul className="list-disc pl-5 text-ink-secondary">{parsed.warnings.map((message) => <li key={message}>{message}</li>)}</ul>
      )}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="button" disabled={plan.crews.length === 0} onClick={() => void onConfirm()}>Importar {plan.crews.length > 0 ? plan.crews.length : ""}</Button>
      </div>
    </div>
  );
}
