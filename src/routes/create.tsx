import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { SiteLayout, PageHeader } from "@/components/site/SiteLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Create a portfolio — PortoBank" },
      {
        name: "description",
        content: "Start your PortoBank portfolio in seconds.",
      },
    ],
  }),
  component: CreatePage,
});

function CreatePage() {
  const { user } = useAuth();
  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Get started"
        title="Build your portfolio"
        description="Sign up to claim your /username and start adding projects."
      />
      <section className="container mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary">
            <Pencil className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-xl font-semibold text-foreground">Manual editor</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Add your bio, skills, and projects through a simple guided form in your dashboard.
          </p>
          {user ? (
            <Button asChild className="mt-6 rounded-xl">
              <Link to="/dashboard">Go to dashboard</Link>
            </Button>
          ) : (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button asChild className="rounded-xl">
                <Link to="/signup">Create free account</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}
