import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SiteLayout, PageHeader } from "@/components/site/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useIsAdmin } from "@/hooks/use-role";
import { toast } from "sonner";
import { ShieldOff, Users, Eye, Heart, FolderKanban } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — PortoBank" }] }),
  component: AdminPage,
});

interface UserRow {
  id: string;
  username: string;
  full_name: string;
  is_public: boolean;
  is_admin: boolean;
}

function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ users: 0, projects: 0, views: 0, likes: 0 });
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/login" });
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      const [u, p, v, l, profs, admins] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("portfolio_items").select("id", { count: "exact", head: true }),
        supabase.from("profile_views").select("id", { count: "exact", head: true }),
        supabase.from("likes").select("user_id", { count: "exact", head: true }),
        supabase.from("profiles").select("id, username, full_name, is_public").order("created_at", { ascending: false }).limit(200),
        supabase.from("user_roles").select("user_id").eq("role", "admin"),
      ]);
      const adminIds = new Set((admins.data ?? []).map((r) => r.user_id));
      setStats({ users: u.count ?? 0, projects: p.count ?? 0, views: v.count ?? 0, likes: l.count ?? 0 });
      setUsers((profs.data ?? []).map((p) => ({ ...p, is_admin: adminIds.has(p.id) })) as UserRow[]);
    })();
  }, [isAdmin]);

  async function toggleAdmin(u: UserRow) {
    setBusy(u.id);
    try {
      if (u.is_admin) {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", u.id).eq("role", "admin");
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from("user_roles").insert({ user_id: u.id, role: "admin" });
        if (error) throw new Error(error.message);
      }
      setUsers((arr) => arr.map((x) => (x.id === u.id ? { ...x, is_admin: !u.is_admin } : x)));
      toast.success(`${u.username}: ${u.is_admin ? "admin removed" : "is now admin"}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update role");
    } finally {
      setBusy(null);
    }
  }

  if (authLoading || roleLoading || !user) {
    return (
      <SiteLayout>
        <div className="container mx-auto py-24 text-center text-sm text-muted-foreground">Loading…</div>
      </SiteLayout>
    );
  }

  if (!isAdmin) {
    return (
      <SiteLayout>
        <div className="container mx-auto max-w-xl px-4 py-24 text-center">
          <ShieldOff className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">Access denied</h1>
          <p className="mt-2 text-sm text-muted-foreground">You need admin privileges to view this page.</p>
        </div>
      </SiteLayout>
    );
  }

  const filtered = users.filter(
    (u) =>
      !q.trim() ||
      u.username.toLowerCase().includes(q.toLowerCase()) ||
      u.full_name.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <SiteLayout>
      <PageHeader eyebrow="Admin" title="Platform overview" description="Manage roles and monitor activity." />
      <section className="container mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Users" value={stats.users} icon={<Users className="h-4 w-4" />} />
          <StatCard label="Projects" value={stats.projects} icon={<FolderKanban className="h-4 w-4" />} />
          <StatCard label="Profile views" value={stats.views} icon={<Eye className="h-4 w-4" />} />
          <StatCard label="Total likes" value={stats.likes} icon={<Heart className="h-4 w-4" />} />
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
            <h2 className="text-lg font-semibold">User management</h2>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search users…"
              className="h-9 max-w-xs rounded-xl"
            />
          </div>
          <div className="divide-y divide-border">
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No users found.</p>
            ) : (
              filtered.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{u.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{u.username} · {u.is_public ? "Public" : "Private"}
                    </p>
                  </div>
                  {u.is_admin && (
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      Admin
                    </span>
                  )}
                  <Button
                    variant={u.is_admin ? "outline" : "default"}
                    size="sm"
                    disabled={busy === u.id || u.id === user.id}
                    onClick={() => toggleAdmin(u)}
                    className="rounded-xl"
                  >
                    {u.is_admin ? "Remove admin" : "Make admin"}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="text-muted-foreground">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold text-foreground">{value.toLocaleString()}</p>
    </div>
  );
}
