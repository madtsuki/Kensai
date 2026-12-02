import Link from "next/link";
import { notFound } from "next/navigation";
import { isDatabaseConfigured } from "@kensai/db";
import { currentAdmin } from "@/lib/admin";
import { KensaiShell } from "@/components/arcade/KensaiShell";

export const dynamic = "force-dynamic";

const ADMIN_SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/users", label: "Players" },
  { href: "/admin/flags", label: "Flags & bans" },
  { href: "/admin/items", label: "Item drops" },
  { href: "/admin/heroes", label: "Heroes" },
] as const;

/** Shared admin menu. Everyone but admins (users.is_admin, verified) gets a 404, as on each admin page. */
export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  // Inside the game shell, so the sidebar (Game, Heroes, …) stays one click away.
  return (
    <KensaiShell>
      <nav aria-label="Admin" className="flex flex-wrap gap-2 border-b border-border px-8 py-3 text-sm">
        <span className="mr-2 font-bold text-muted-foreground">Admin</span>
        {ADMIN_SECTIONS.map((section) => (
          <Link key={section.href} href={section.href} className="rounded-md px-3 py-1 hover:bg-muted">
            {section.label}
          </Link>
        ))}
      </nav>
      {children}
    </KensaiShell>
  );
}
