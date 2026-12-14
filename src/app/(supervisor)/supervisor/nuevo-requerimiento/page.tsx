import { NewTicketWizard } from "@/components/tickets/new-ticket-wizard";

/** Ingreso de un requerimiento a nombre de una unidad de sus zonas (aviso por teléfono, correo…). */
export default function NuevoRequerimientoSupervisorPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
      <NewTicketWizard />
    </div>
  );
}
