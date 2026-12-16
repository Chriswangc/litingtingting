import { AdminProviders } from "@/components/AdminProviders";
import { AdminShell } from "@/components/AdminShell";
import "antd/dist/reset.css";
import "./admin.css";

export const dynamic = "force-dynamic";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProviders>
      <AdminShell>{children}</AdminShell>
    </AdminProviders>
  );
}
