import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Heart,
  ExternalLink,
  Lock,
  FileDown,
  Eye,
  MessageCircle,
  Send,
  ArrowRight,
  Mail,
  Globe,
  Link2,
  Briefcase,
  Award,
  FolderKanban,
  MapPin,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { initialsOf } from "@/components/site/PortfolioCard";
import { toast } from "sonner";
import { downloadCvPdf, fetchCvDataByUsername } from "@/lib/cv";
import { Logo } from "@/components/site/Logo";

interface ProfileRow {
  id: string;
  username: string;
  full_name: string;
  role_title: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  tags: string[] | null;
  links: Record<string, string> | null;
  is_public: boolean;
}

interface ItemRow {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  link_url: string | null;
}

interface AchievementRow {
  id: string;
  title: string;
  issuer: string | null;
  description: string | null;
  date_awarded: string | null;
  link_url: string | null;
}

interface ExperienceRow {
  id: string;
  company: string;
  role: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  description: string | null;
}

export const Route = createFileRoute("/u/$username")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, full_name, role_title, bio, avatar_url, cover_url, tags, links, is_public")
      .eq("username", params.username)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw notFound();
    return { profile: data as ProfileRow };
  },
  head: ({ loaderData }) => {
    const p = loaderData?.profile;
    if (!p) return { meta: [{ title: "Portfolio not found — PortoBank" }] };
    const title = `${p.full_name}${p.role_title ? ` — ${p.role_title}` : ""} | PortoBank`;
    const desc = p.bio ?? `${p.full_name}'s portfolio on PortoBank.`;
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: desc },
      { property: "og:title", content: title },
      { property: "og:description", content: desc },
      { name: "twitter:card", content: "summary_large_image" },
    ];
    if (p.cover_url) {
      meta.push({ property: "og:image", content: p.cover_url });
      meta.push({ name: "twitter:image", content: p.cover_url });
    }
    return { meta };
  },
  notFoundComponent: () => (
    <LightShell>
      <div className="container mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
        <h1 className="text-3xl font-bold text-foreground">Portfolio not found</h1>
        <p className="mt-2 text-muted-foreground">
          This portfolio may be private or the URL is incorrect.
        </p>
        <Button asChild className="mt-6 rounded-xl">
          <Link to="/">Back to home</Link>
        </Button>
      </div>
    </LightShell>
  ),
  component: PortfolioPage,
});

const NAV_SECTIONS = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "experience", label: "Experiences" },
  { id: "projects", label: "Projects" },
  { id: "achievements", label: "Achievements" },
  { id: "contact", label: "Contact" },
] as const;

function PortfolioPage() {
  const { profile: p } = Route.useLoaderData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<ItemRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRow[]>([]);
  const [likes, setLikes] = useState(0);
  const [views, setViews] = useState(0);
  const [liked, setLiked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("home");

  const isOwner = user?.id === p.id;
  const hidden = !p.is_public && !isOwner;

  useEffect(() => {
    if (hidden || isOwner) return;
    supabase.from("profile_views").insert({ profile_id: p.id, viewer_id: user?.id ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, isOwner, hidden]);

  useEffect(() => {
    if (hidden) return;
    let active = true;
    (async () => {
      const [itemsRes, achRes, expRes, likesRes, viewsRes, mineRes] = await Promise.all([
        supabase
          .from("portfolio_items")
          .select("id, title, description, image_url, link_url")
          .eq("user_id", p.id)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("achievements")
          .select("id, title, issuer, description, date_awarded, link_url")
          .eq("user_id", p.id)
          .order("date_awarded", { ascending: false, nullsFirst: false }),
        supabase
          .from("work_experiences")
          .select("id, company, role, location, start_date, end_date, is_current, description")
          .eq("user_id", p.id)
          .order("is_current", { ascending: false })
          .order("start_date", { ascending: false, nullsFirst: false }),
        supabase.from("likes").select("user_id", { count: "exact", head: true }).eq("profile_id", p.id),
        supabase.from("profile_views").select("id", { count: "exact", head: true }).eq("profile_id", p.id),
        user
          ? supabase.from("likes").select("user_id").eq("profile_id", p.id).eq("user_id", user.id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      if (!active) return;
      setItems((itemsRes.data ?? []) as ItemRow[]);
      setAchievements((achRes.data ?? []) as AchievementRow[]);
      setExperiences((expRes.data ?? []) as ExperienceRow[]);
      setLikes(likesRes.count ?? 0);
      setViews(viewsRes.count ?? 0);
      setLiked(!!mineRes.data);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [p.id, user, hidden]);

  useEffect(() => {
    if (hidden) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 },
    );
    NAV_SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [hidden, loading]);

  async function toggleLike() {
    if (!user) {
      toast.error("Sign in to like portfolios");
      return;
    }
    if (liked) {
      const { error } = await supabase.from("likes").delete().eq("user_id", user.id).eq("profile_id", p.id);
      if (!error) {
        setLiked(false);
        setLikes((n) => Math.max(0, n - 1));
      }
    } else {
      const { error } = await supabase.from("likes").insert({ user_id: user.id, profile_id: p.id });
      if (!error) {
        setLiked(true);
        setLikes((n) => n + 1);
      }
    }
  }

  async function handleDownloadCv() {
    setExporting(true);
    try {
      const cv = await fetchCvDataByUsername(p.username);
      if (!cv) throw new Error("Could not load CV data");
      downloadCvPdf(cv);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to export CV");
    } finally {
      setExporting(false);
    }
  }

  function handleSendMessage() {
    if (!user) {
      toast.error("Sign in to send a message");
      navigate({ to: "/login" });
      return;
    }
    navigate({ to: "/messages", search: { to: p.id } });
  }

  if (hidden) {
    return (
      <LightShell>
        <div className="container mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
          <Lock className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="mt-4 text-3xl font-bold text-foreground">This portfolio is private</h1>
          <p className="mt-2 text-muted-foreground">Only the owner can view it.</p>
          <Button asChild className="mt-6 rounded-xl">
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      </LightShell>
    );
  }

  const initials = initialsOf(p.full_name || p.username);
  const links = (p.links ?? {}) as Record<string, string>;
  const linkEntries = Object.entries(links).filter(([, v]) => !!v);

  return (
    <LightShell>
      <PortfolioNav
        activeSection={activeSection}
        username={p.username}
        isOwner={isOwner}
      />

      {/* HERO / HOME */}
      <section
        id="home"
        className="relative scroll-mt-24 overflow-hidden border-b border-border"
      >
        <LightBackdrop />
        <div className="container relative z-10 mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28">
          <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="text-sm font-medium text-primary">Hello, it&apos;s me</p>
              <h1 className="mt-3 text-5xl font-bold leading-[1.05] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
                {p.full_name}
              </h1>
              {p.role_title && (
                <p className="mt-4 text-2xl font-semibold text-foreground/80 sm:text-3xl">
                  {p.role_title}
                </p>
              )}
              {p.bio && (
                <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
                  {truncate(p.bio, 180)}
                </p>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  onClick={() => scrollToId("contact")}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-[var(--shadow-soft)] transition hover:opacity-90"
                >
                  <Send className="h-4 w-4" /> Let&apos;s Connect
                </button>
                <button
                  onClick={() => scrollToId("about")}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent"
                >
                  Know me more <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {p.tags && p.tags.length > 0 && (
                <div className="mt-12">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                    Tech Stack
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    {p.tags.slice(0, 12).map((tag) => (
                      <TechBadge key={tag} tag={tag} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="relative mx-auto w-full max-w-sm lg:max-w-md">
              <div
                className="absolute -inset-6 rounded-full opacity-60 blur-2xl"
                style={{ background: "var(--gradient-brand)" }}
                aria-hidden
              />
              <div className="relative aspect-square w-full overflow-hidden rounded-full border-4 border-card bg-card shadow-[var(--shadow-elevated)] ring-1 ring-border">
                {p.avatar_url ? (
                  <img
                    src={p.avatar_url}
                    alt={p.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="grid h-full w-full place-items-center text-7xl font-bold text-primary-foreground"
                    style={{ background: "var(--gradient-brand)" }}
                  >
                    {initials}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick stats strip */}
          <div className={`mt-14 grid gap-4 ${isOwner ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1 sm:grid-cols-3"}`}>
            {isOwner && (
              <StatCard icon={<Eye className="h-4 w-4" />} label="Views" value={views} />
            )}
            <StatCard icon={<Heart className={`h-4 w-4 ${liked ? "fill-current text-destructive" : ""}`} />} label="Likes" value={likes} onClick={toggleLike} />
            <StatCard icon={<FolderKanban className="h-4 w-4" />} label="Projects" value={items.length} />
            <StatCard icon={<Briefcase className="h-4 w-4" />} label="Experience" value={experiences.length} />
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <Section id="about" eyebrow="01 / About" title="About me">
        <div className="grid gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {p.bio ? (
              <p className="whitespace-pre-line text-lg leading-relaxed text-foreground/80">
                {p.bio}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {isOwner ? "You haven't added a bio yet." : "No bio yet."}
              </p>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={handleDownloadCv} disabled={exporting} className="rounded-xl">
                <FileDown className="mr-1.5 h-4 w-4" /> {exporting ? "Preparing…" : "Download CV"}
              </Button>
              {!isOwner && (
                <Button onClick={handleSendMessage} variant="outline" className="rounded-xl">
                  <MessageCircle className="mr-1.5 h-4 w-4" /> Send Message
                </Button>
              )}
              {isOwner && (
                <Button asChild variant="outline" className="rounded-xl">
                  <Link to="/dashboard">Edit profile</Link>
                </Button>
              )}
            </div>
          </div>
          <aside className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <InfoRow label="Username" value={`@${p.username}`} />
            {p.role_title && <InfoRow label="Role" value={p.role_title} />}
            {isOwner && <InfoRow label="Profile views" value={String(views)} />}
            <InfoRow label="Likes received" value={String(likes)} />
          </aside>
        </div>
      </Section>

      {/* EXPERIENCE */}
      <Section id="experience" eyebrow="02 / Experiences" title="Where I've worked" alt>
        {loading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : experiences.length === 0 ? (
          <LightEmpty text={isOwner ? "Add your work experience from the dashboard." : "No work experience listed yet."} />
        ) : (
          <ol className="relative space-y-8 border-l-2 border-primary/20 pl-6 sm:pl-8">
            {experiences.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute -left-[31px] top-1.5 grid h-4 w-4 place-items-center rounded-full border-2 border-primary bg-background sm:-left-[37px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition hover:border-primary/30 hover:shadow-[var(--shadow-elevated)]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-lg font-semibold text-foreground">{e.role}</h3>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      {fmt(e.start_date)} – {e.is_current ? "Present" : fmt(e.end_date) || "—"}
                    </p>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-foreground/80">
                    <span className="font-medium text-primary">{e.company}</span>
                    {e.location && (
                      <>
                        <span className="text-muted-foreground/50">•</span>
                        <span className="inline-flex items-center gap-1 text-muted-foreground"><MapPin className="h-3 w-3" /> {e.location}</span>
                      </>
                    )}
                  </p>
                  {e.description && (
                    <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                      {e.description}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>

      {/* PROJECTS */}
      <Section id="projects" eyebrow="03 / Projects" title="Selected work">
        {loading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <LightEmpty text={isOwner ? "Add your first project from the dashboard." : "No projects published yet."} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((it) => (
              <article
                key={it.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:border-primary/30 hover:shadow-[var(--shadow-elevated)]"
              >
                {it.image_url ? (
                  <div
                    className="aspect-[4/3] w-full bg-muted bg-cover bg-center transition duration-500 group-hover:scale-[1.02]"
                    style={{ backgroundImage: `url(${it.image_url})` }}
                  />
                ) : (
                  <div className="grid aspect-[4/3] w-full place-items-center bg-primary-soft">
                    <FolderKanban className="h-10 w-10 text-primary/40" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-base font-semibold text-foreground">{it.title}</h3>
                  {it.description && (
                    <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{it.description}</p>
                  )}
                  {it.link_url && (
                    <a
                      href={it.link_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                      Visit project <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Section>

      {/* ACHIEVEMENTS */}
      <Section id="achievements" eyebrow="04 / Achievements" title="Awards & certifications" alt>
        {loading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : achievements.length === 0 ? (
          <LightEmpty text={isOwner ? "Add achievements & certifications from the dashboard." : "No achievements listed yet."} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {achievements.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition hover:border-primary/30 hover:shadow-[var(--shadow-elevated)]"
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft">
                    <Award className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold text-foreground">{a.title}</h3>
                      {a.date_awarded && (
                        <p className="text-xs uppercase tracking-wider text-muted-foreground">
                          {fmt(a.date_awarded)}
                        </p>
                      )}
                    </div>
                    {a.issuer && <p className="mt-0.5 text-sm text-foreground/70">{a.issuer}</p>}
                    {a.description && (
                      <p className="mt-2 text-sm text-muted-foreground">{a.description}</p>
                    )}
                    {a.link_url && (
                      <a
                        href={a.link_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        View credential <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* CONTACT */}
      <Section id="contact" eyebrow="05 / Contact" title="Let's work together">
        <div
          className="relative grid gap-8 overflow-hidden rounded-3xl border border-primary/20 bg-card p-8 shadow-[var(--shadow-elevated)] sm:p-12 lg:grid-cols-[1.2fr_1fr]"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{
              background:
                "radial-gradient(80% 60% at 0% 0%, oklch(94% 0.05 265) 0%, transparent 60%)",
            }}
          />
          <div className="relative">
            <p className="text-lg leading-relaxed text-foreground/80">
              Have a project in mind, an opportunity to share, or just want to say hi?
              Send a message — it&apos;s end-to-end encrypted, only {p.full_name.split(" ")[0]} can read it.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {!isOwner ? (
                <Button onClick={handleSendMessage} className="rounded-xl">
                  <MessageCircle className="mr-1.5 h-4 w-4" /> Send a message
                </Button>
              ) : (
                <Button asChild className="rounded-xl">
                  <Link to="/messages">Open my inbox</Link>
                </Button>
              )}
              <Button onClick={handleDownloadCv} variant="outline" disabled={exporting} className="rounded-xl">
                <FileDown className="mr-1.5 h-4 w-4" /> {exporting ? "Preparing…" : "Download CV"}
              </Button>
            </div>
          </div>
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Find me on</p>
            {linkEntries.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No social links added yet.</p>
            ) : (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {linkEntries.map(([k, v]) => (
                  <li key={k}>
                    <a
                      href={normalizeUrl(v)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground/80 transition hover:border-primary/30 hover:bg-accent hover:text-foreground"
                    >
                      <SocialIcon name={k} />
                      <span className="capitalize">{k}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <footer className="border-t border-border bg-surface py-10">
        <div className="container mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {p.full_name}. Powered by{" "}
            <Link to="/" className="font-medium text-primary hover:underline">PortoBank</Link>
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            portobank.app/u/{p.username}
          </div>
        </div>
      </footer>
    </LightShell>
  );
}

/* ──────────────────────────────────────────────────────── */
/*  Sub-components                                          */
/* ──────────────────────────────────────────────────────── */

function LightShell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-background text-foreground">{children}</div>;
}

function LightBackdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "var(--gradient-hero)" }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(to right, oklch(58% 0.22 265 / 0.08) 1px, transparent 1px), linear-gradient(to bottom, oklch(58% 0.22 265 / 0.08) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
          maskImage:
            "radial-gradient(ellipse 80% 60% at 50% 30%, black 30%, transparent 80%)",
        }}
      />
    </>
  );
}

function PortfolioNav({
  activeSection,
  username,
  isOwner,
}: {
  activeSection: string;
  username: string;
  isOwner: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="container mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2">
          <Logo className="h-7 w-7" />
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {NAV_SECTIONS.map((s) => {
            const active = activeSection === s.id;
            return (
              <button
                key={s.id}
                onClick={() => scrollToId(s.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          {isOwner ? (
            <Button asChild size="sm" variant="outline" className="rounded-lg">
              <Link to="/dashboard">Edit</Link>
            </Button>
          ) : (
            <span className="hidden text-xs text-muted-foreground sm:inline">@{username}</span>
          )}
        </div>
      </div>
    </header>
  );
}

function Section({
  id,
  eyebrow,
  title,
  alt,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  alt?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`scroll-mt-20 border-b border-border ${alt ? "bg-surface" : "bg-background"}`}>
      <div className="container mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
        <div className="mb-10 flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {title}
          </h2>
        </div>
        {children}
      </div>
    </section>
  );
}

function StatCard({
  icon,
  label,
  value,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 text-left shadow-[var(--shadow-soft)] ${
        onClick ? "transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[var(--shadow-elevated)]" : ""
      }`}
    >
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      </div>
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-soft text-primary">
        {icon}
      </div>
    </Tag>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2 last:border-b-0 last:pb-0">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-foreground">{value}</span>
    </div>
  );
}

function LightEmpty({ text }: { text: string }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function TechBadge({ tag }: { tag: string }) {
  const initial = tag.trim()[0]?.toUpperCase() ?? "?";
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-[var(--shadow-soft)]">
      <span className="grid h-5 w-5 place-items-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
        {initial}
      </span>
      <span className="text-xs font-medium text-foreground/80">{tag}</span>
    </div>
  );
}

function SocialIcon({ name }: { name: string }) {
  const key = name.toLowerCase();
  const iconClass = "h-4 w-4 text-primary";
  if (key.includes("mail") || key.includes("email")) return <Mail className={iconClass} />;
  if (
    key.includes("github") ||
    key.includes("linkedin") ||
    key.includes("twitter") ||
    key === "x" ||
    key.includes("instagram") ||
    key.includes("youtube") ||
    key.includes("dribbble") ||
    key.includes("behance")
  )
    return <Link2 className={iconClass} />;
  return <Globe className={iconClass} />;
}


/* ──────────────────────────────────────────────────────── */
/*  Helpers                                                  */
/* ──────────────────────────────────────────────────────── */

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

function fmt(d: string | null) {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

function truncate(s: string, n: number) {
  if (s.length <= n) return s;
  return s.slice(0, n).trimEnd() + "…";
}

function normalizeUrl(v: string) {
  if (/^https?:\/\//i.test(v)) return v;
  if (v.includes("@") && !v.includes("/")) return `mailto:${v}`;
  return `https://${v}`;
}

void useMemo;
