import { StaffTicketDetail } from "@/components/tickets/staff-ticket-detail";

export default async function RequerimientoSupervisorPage({ params }: PageProps<"/supervisor/tickets/[id]">) {
  const { id } = await params;
  return <StaffTicketDetail ticketId={id} backHref="/supervisor" />;
}
