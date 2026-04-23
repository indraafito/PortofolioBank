import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { SiteLayout, PageHeader } from "@/components/site/SiteLayout";
import { PortfolioCard, initialsOf, type PortfolioPreview } from "@/components/site/PortfolioCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Search portfolios — PortoBank" },
      {
        name: "description",
        content: "Search public portfolios by name, role, and skills on PortoBank.",
      },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [items, setItems] = useState<PortfolioPreview[] | null>(null);
  const [q, setQ] = useState(search.q ?? "");

  useEffect(() => {
    setQ(search.q ?? "");
  }, [search.q]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, full_name, role_title, bio, cover_url, tags")
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(120);

      const ids = (profiles ?? []).map((p) => p.id);
      const counts = new Map<string, number>();
      if (ids.length) {
        const { data: likeRows } = await supabase.from("likes").select("profile_id").in("profile_id", ids);
        for (const row of likeRows ?? []) {
          counts.set(row.profile_id, (counts.get(row.profile_id) ?? 0) + 1);
        }
      }

      if (!active) return;
      setItems(
        (profiles ?? []).map((p) => ({
          username: p.username,
          name: p.full_name,
          role: p.role_title,
          initials: initialsOf(p.full_name || p.username),
          blurb: p.bio,
          cover: p.cover_url,
          likes: counts.get(p.id) ?? 0,
          tags: p.tags ?? [],
        })),
      );
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!items) return null;
    const term = (search.q ?? "").trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.username.toLowerCase().includes(term) ||
        (p.role ?? "").toLowerCase().includes(term) ||
        p.tags.some((tag) => tag.toLowerCase().includes(term)),
    );
  }, [items, search.q]);

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Portfolio search"
        title="Cari portfolio publik"
        description="Temukan talent, kreator, dan profesional dari berbagai bidang dalam satu halaman pencarian khusus."
      />

      <section className="container mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate({ to: "/search", search: { q: q.trim() || undefined } });
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, profesi, atau skill…"
              className="h-12 rounded-xl pl-11 shadow-[var(--shadow-soft)]"
            />
          </div>
          <Button type="submit" className="h-12 w-full rounded-xl px-6 sm:w-auto sm:min-w-36">
            Cari portfolio
          </Button>
        </form>

        {filtered === null ? (
          <p className="mt-10 text-sm text-muted-foreground">Loading portfolios…</p>
        ) : filtered.length === 0 ? (
          <div className="mt-10 grid place-items-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
            <p className="text-sm text-muted-foreground">Tidak ada portfolio yang cocok dengan pencarianmu.</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl">
              <Link to="/">Kembali ke beranda</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">{filtered.length} portfolio ditemukan</p>
              <Button asChild variant="ghost" className="w-full rounded-xl sm:w-auto">
                <Link to="/">Kembali</Link>
              </Button>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {filtered.map((portfolio) => (
                <PortfolioCard key={portfolio.username} portfolio={portfolio} />
              ))}
            </div>
          </>
        )}
      </section>
    </SiteLayout>
  );
}