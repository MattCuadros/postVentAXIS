import { StaffTicketDetail } from "@/components/tickets/staff-ticket-detail";

export default async function RequerimientoGerenciaPage({ params }: PageProps<"/gerencia/requerimientos/[id]">) {
  const { id } = await params;
  return <StaffTicketDetail ticketId={id} backHref="/gerencia/requerimientos" />;
}
