import { ClosingProjectView } from "@/components/admin/closing-checklist";

export default async function CierreObraDetallePage({ params }: PageProps<"/admin-obra/cierre/[projectId]">) {
  const { projectId } = await params;
  return <ClosingProjectView projectId={projectId} basePath="/admin-obra/cierre" />;
}
