import { StaffInbox } from "@/components/tickets/staff-inbox";

export default function BandejaEncargadoPage() {
  return <StaffInbox basePath="/encargado/tickets" summary={{ calendarHref: "/encargado/calendario" }} />;
}
