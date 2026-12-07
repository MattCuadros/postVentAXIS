import { NewTicketWizard } from "@/components/tickets/new-ticket-wizard";

/** Ingreso de un requerimiento a nombre de una unidad (lo que hace el propietario desde su app). */
export default function NuevoRequerimientoAdminPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
      <NewTicketWizard />
    </div>
  );
}
