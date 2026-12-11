"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { fieldErrors, representativeSchema } from "@/lib/schemas";
import type { Project, ProjectRepresentative } from "@/types/domain";

/** Datos de contacto del representante, con enlaces para llamar o escribir. */
export function RepresentativeContact({ representative, className }: { representative: ProjectRepresentative | null | undefined; className?: string }) {
  if (!representative) return <p className={className ? `${className} text-sm text-ink-meta` : "text-sm text-ink-meta"}>Sin representante registrado</p>;
  return (
    <div className={className}>
      <p className="text-sm font-bold text-ink">
        {representative.name}
        {representative.role && <span className="font-normal text-ink-secondary"> · {representative.role}</span>}
      </p>
      <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
        {representative.phone && <a href={`tel:${representative.phone.replace(/\s/g, "")}`} className="text-accent hover:underline">{representative.phone}</a>}
        {representative.email && <a href={`mailto:${representative.email}`} className="text-accent hover:underline">{representative.email}</a>}
      </p>
    </div>
  );
}

/**
 * Tarjeta "Representante de la obra" del detalle de obra: el contacto del edificio, condominio o
 * comunidad para coordinar visitas o recibir requerimientos. Solo el superadministrador lo edita.
 */
export function ProjectRepresentativeCard({ project, canEdit, onSaved }: { project: Project; canEdit: boolean; onSaved: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const representative = project.representative ?? null;
  return (
    <section aria-labelledby="representante-title" className="mt-6 rounded-lg border border-line-soft bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="representante-title" className="text-lg font-bold text-accent">Representante de la obra</h2>
          <p className="mt-0.5 text-xs text-ink-meta">Contacto del edificio, condominio o comunidad para coordinar visitas o recibir requerimientos.</p>
        </div>
        {canEdit && (
          <Button variant="secondary" onClick={() => setEditing(true)}>{representative ? "Editar representante" : "Agregar representante"}</Button>
        )}
      </div>
      <RepresentativeContact representative={representative} className="mt-3" />
      <Dialog open={editing} title="Representante de la obra" onClose={() => setEditing(false)}>
        {editing && (
          <RepresentativeForm
            project={project}
            onCancel={() => setEditing(false)}
            onSaved={(message) => {
              setEditing(false);
              onSaved(message);
            }}
          />
        )}
      </Dialog>
    </section>
  );
}

function RepresentativeForm({ project, onCancel, onSaved }: { project: Project; onCancel: () => void; onSaved: (message: string) => void }) {
  const api = useDataApi();
  const current = project.representative ?? null;
  const [values, setValues] = useState({ name: current?.name ?? "", role: current?.role ?? "", phone: current?.phone ?? "", email: current?.email ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => {
    setValues((state) => ({ ...state, [key]: event.target.value }));
    setErrors((state) => ({ ...state, [key]: "" }));
  };

  async function save(representative: ProjectRepresentative | null, message: string) {
    setSaving(true);
    setFailure(null);
    try {
      await api.setProjectRepresentative(project.id, representative);
      onSaved(message);
    } catch (error) {
      setFailure(remoteSyncMessage(error) ?? "No pudimos guardar el representante. Inténtalo nuevamente.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const parsed = representativeSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    await save(parsed.data, `Guardamos a ${parsed.data.name} como representante de ${project.name}.`);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Input label="Nombre" name="rep-name" autoComplete="off" value={values.name} error={errors.name} onChange={set("name")} />
      <div>
        <Input label="Cargo (opcional)" name="rep-role" placeholder="Ej.: Administrador del edificio, Presidente del comité, Conserje" value={values.role} error={errors.role} onChange={set("role")} />
      </div>
      <Input label="Teléfono" name="rep-phone" type="tel" inputMode="tel" placeholder="+56 9 1234 5678" value={values.phone} error={errors.phone} onChange={set("phone")} />
      <Input label="Correo" name="rep-email" type="email" inputMode="email" value={values.email} error={errors.email} onChange={set("email")} />
      <p className="-mt-2 text-xs text-ink-meta">Indica al menos un teléfono o un correo. Lo ven solo el superadministrador y el Jefe PostVenta de la zona.</p>
      {failure && <p role="alert" className="text-sm text-danger">{failure}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        {current ? (
          <Button type="button" variant="ghost" disabled={saving} onClick={() => void save(null, `Quitamos el representante de ${project.name}.`)}>Quitar representante</Button>
        ) : <span />}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
        </div>
      </div>
    </form>
  );
}
