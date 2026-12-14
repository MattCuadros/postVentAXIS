import { ProjectDetail } from "@/components/admin/project-detail";

export default async function ObraEncargadoPage({ params }: PageProps<"/encargado/obras/[id]">) {
  const { id } = await params;
  return <ProjectDetail projectId={id} basePath="/encargado/obras" />;
}
