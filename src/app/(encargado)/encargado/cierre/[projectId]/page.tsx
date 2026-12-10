import { ClosingProjectView } from "@/components/admin/closing-checklist";

export default async function CierreObraDetallePage({ params }: PageProps<"/encargado/cierre/[projectId]">) {
  const { projectId } = await params;
  return <ClosingProjectView projectId={projectId} basePath="/encargado/cierre" />;
}
