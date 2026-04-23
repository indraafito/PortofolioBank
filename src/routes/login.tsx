import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/site/Logo";
import { GoogleIcon } from "@/components/site/GoogleIcon";
import { supabase } from "@/integrations/supabase/client";

import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — PortoBank" },
      { name: "description", content: "Sign in to your PortoBank account." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Welcome back!");
    navigate({ to: "/dashboard" });
  }

  async function onGoogle() {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithOAuth({provider: "google",options: {redirectTo: window.location.origin + "/dashboard",},});if (error)
    navigate({ to: "/dashboard" });
  }

  return (
    <SiteLayout>
      <section className="container mx-auto flex max-w-md flex-col items-center px-4 py-16 sm:px-6">
        <div className="mb-8 flex flex-col items-center">
          <Logo />
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to manage your portfolios.</p>
        </div>
        <form
          onSubmit={onSubmit}
          className="w-full space-y-4 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]"
        >
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <Button type="submit" disabled={loading} className="h-11 w-full rounded-xl">
            {loading ? "Signing in…" : "Sign in"}
          </Button>
          <div className="relative my-2 flex items-center">
            <div className="flex-1 border-t border-border" />
            <span className="px-3 text-xs uppercase tracking-wider text-muted-foreground">or</span>
            <div className="flex-1 border-t border-border" />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={onGoogle}
            className="h-11 w-full rounded-xl"
          >
            <GoogleIcon className="mr-2 h-4 w-4" /> Continue with Google
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            New to PortoBank?{" "}
            <Link to="/signup" className="font-medium text-primary hover:underline">
              Create account
            </Link>
          </p>
        </form>
      </section>
    </SiteLayout>
  );
}


