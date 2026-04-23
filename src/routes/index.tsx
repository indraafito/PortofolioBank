import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Search,
  Sparkles,
  Lock,
  FileDown,
  Heart,
  MessageCircle,
  ShieldCheck,
  Briefcase,
  Award,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { PortfolioCard, initialsOf, type PortfolioPreview } from "@/components/site/PortfolioCard";
import { supabase } from "@/integrations/supabase/client";
import heroImage from "@/assets/hero-portfolios.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PortoBank — Your Portfolio, Your Story" },
      {
        name: "description",
        content:
          "PortoBank is the modern portfolio platform for every profession. Build a public portfolio that doubles as a downloadable CV — powered by AI.",
      },
      { property: "og:title", content: "PortoBank — Your Portfolio, Your Story" },
      {
        property: "og:description",
        content:
          "Showcase your work, get discovered, and download a CV in seconds. Built for every profession.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader hideSearch />
      <main className="flex-1">
        <Hero />
        <DiscoverSection />
        <FeaturesSection />
        <CtaSection />
      </main>
      <SiteFooter />
    </div>
  );
}

function Hero() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <section className="relative overflow-hidden" style={{ background: "var(--gradient-hero)" }}>
      <div className="container mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 sm:px-6 sm:pb-20 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-28 lg:pt-24">
        <div className="flex flex-col items-start">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            AI-powered CV import
          </span>
          <h1 className="mt-6 text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-7xl">
            Your Portfolio,
            <br />
            <span className="text-primary">Your Story.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg lg:text-xl">
            PortoBank is the modern, minimal home for professional portfolios. Built for
            designers, developers, doctors, chefs, architects — every craft.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate({ to: "/search", search: { q: q.trim() || undefined } });
            }}
            className="mt-8 flex w-full max-w-xl flex-col gap-3 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Find portfolios by name, profession, or skill…"
                className="h-12 rounded-xl border-border bg-card pl-11 text-sm shadow-[var(--shadow-soft)]"
              />
            </div>
            <Button type="submit" size="lg" className="h-12 w-full rounded-xl px-6 sm:w-auto sm:min-w-32">
              Search
            </Button>
          </form>

          <div className="mt-6 flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <Button asChild size="lg" className="w-full rounded-xl sm:w-auto">
              <Link to="/signup">
                Create your portfolio
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="w-full rounded-xl sm:w-auto">
              <a href="#discover">Discover portfolios</a>
            </Button>
          </div>
        </div>

        <div className="relative lg:self-center">
          <div className="absolute inset-0 -z-10 rounded-[2rem] bg-gradient-to-br from-primary/15 via-primary/5 to-transparent blur-2xl" />
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-elevated)]">
            <img
              src={heroImage}
              alt="PortoBank portfolio cards floating on a soft blue gradient"
              width={1280}
              height={896}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function DiscoverSection() {
  const [items, setItems] = useState<PortfolioPreview[] | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, full_name, role_title, bio, cover_url, tags")
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(60);

      const ids = (profiles ?? []).map((p) => p.id);
      const counts = new Map<string, number>();
      if (ids.length) {
        const { data: likeRows } = await supabase
          .from("likes")
          .select("profile_id")
          .in("profile_id", ids);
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

  return (
    <section id="discover" className="scroll-mt-20 border-t border-border/60 bg-surface">
      <div className="container mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col gap-5 sm:gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Discover</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Find the right portfolio
            </h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Explore standout public portfolios from different professions and open the full
              search page when you want to dig deeper.
            </p>
          </div>
          <div className="flex w-full sm:w-auto">
            <Button asChild variant="outline" className="w-full rounded-xl sm:w-auto">
              <Link to="/search">Lihat semua portfolio</Link>
            </Button>
          </div>
        </div>

        {items === null ? (
          <p className="mt-10 text-sm text-muted-foreground">Loading portfolios…</p>
        ) : items.length === 0 ? (
          <div className="mt-10 grid place-items-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
            <p className="text-sm text-muted-foreground">
              No public portfolios yet. Be the first to publish.
            </p>
            <Button asChild className="mt-4 rounded-xl">
              <Link to="/signup">Create your portfolio</Link>
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.slice(0, 6).map((p) => (
              <PortfolioCard key={p.username} portfolio={p} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function FeaturesSection() {
  const features = [
    { icon: Sparkles, title: "AI CV import", desc: "Upload your CV and let AI auto-fill your bio, skills, and experience in seconds." },
    { icon: Briefcase, title: "Work Experience", desc: "Add roles, companies, and dates. Build a complete professional history." },
    { icon: Award, title: "Achievements", desc: "Showcase awards, certifications, and recognitions alongside your projects." },
    { icon: FileDown, title: "Downloadable CV", desc: "Export anyone's portfolio as a clean PDF — yours or someone you're hiring." },
    { icon: MessageCircle, title: "Encrypted DM", desc: "Reach out privately. Messages are end-to-end encrypted with Web Crypto." },
    { icon: Eye, title: "Stats & insights", desc: "Track views and likes on your portfolio. Know who's interested." },
    { icon: Lock, title: "Public or private", desc: "Toggle visibility anytime. Private portfolios are completely hidden." },
    { icon: ShieldCheck, title: "Admin tools", desc: "Built-in role system with secure RLS — keeps the platform safe at scale." },
  ];
  return (
    <section id="features" className="scroll-mt-20 border-t border-border/60">
      <div className="container mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Features</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Everything you need to be discovered
          </h2>
          <p className="mt-3 text-muted-foreground">
            One place for your work, your story, and your CV — designed to make you look your best.
          </p>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-elevated)]"
            >
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary-soft text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CtaSection() {
  return (
    <section className="border-t border-border/60 bg-surface">
      <div className="container mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div
          className="overflow-hidden rounded-3xl px-8 py-16 text-center shadow-[var(--shadow-glow)] sm:px-16"
          style={{ background: "var(--gradient-brand)" }}
        >
          <h2 className="text-balance text-3xl font-bold tracking-tight text-primary-foreground sm:text-4xl">
            Build a portfolio worth sharing.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/85">
            Join PortoBank free. Get a /username URL and a CV-ready export — in minutes.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" variant="secondary" className="rounded-xl">
              <Link to="/signup">Get started — it's free</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="rounded-xl text-primary-foreground hover:bg-white/10 hover:text-primary-foreground"
            >
              <a href="#discover">Discover portfolios</a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
