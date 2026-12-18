import { redirect } from "next/navigation";

/** La sección «Capacitación» pasó a ser el Onboarding (Ayuda → Onboarding). */
export default function CapacitacionPage() {
  redirect("/encargado/onboarding");
}
