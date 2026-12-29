import { CopyWorkbench } from "@/components/CopyWorkbench";

export default async function AdminCopyDetailPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page } = await params;
  return <CopyWorkbench page={page} />;
}
