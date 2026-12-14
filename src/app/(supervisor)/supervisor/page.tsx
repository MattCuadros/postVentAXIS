import { StaffInbox } from "@/components/tickets/staff-inbox";

export default function BandejaSupervisorPage() {
  return <StaffInbox basePath="/supervisor/tickets" summary={{ calendarHref: "/supervisor/calendario" }} />;
}
