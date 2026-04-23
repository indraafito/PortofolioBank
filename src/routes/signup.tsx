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

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create account — PortoBank" },
      { name: "description", content: "Create your free PortoBank account and claim your /username." },
    ],
  }),
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[a-zA-Z0-9_-]{2,30}$/.test(username)) {
      toast.error("Username must be 2–30 chars (letters, numbers, _ or -)");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: fullName, username },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Account created! You're signed in.");
    navigate({ to: "/dashboard" });
  }

  async function onGoogle() {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/dashboard",
      },
    });
    if (error) {
      setLoading(false);
      toast.error(error.message ?? "Google sign-up failed");
      return;
    }
    setLoading(false);
    navigate({ to: "/dashboard" });
  }

  return (
    <SiteLayout>
      <section className="container mx-auto flex max-w-md flex-col items-center px-4 py-16 sm:px-6">
        <div className="mb-8 flex flex-col items-center">
          <Logo />
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-foreground">Create your portfolio</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">Free forever. No credit card required.</p>
        </div>
        <form
          onSubmit={onSubmit}
          className="w-full space-y-4 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]"
        >
          <div className="space-y-2">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Doe" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <div className="flex items-center overflow-hidden rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
              <span className="border-r border-border bg-muted px-3 py-2 text-sm text-muted-foreground">/u/</span>
              <input
                id="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="janedoe"
                className="h-10 flex-1 bg-transparent px-3 text-sm outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
          </div>
          <Button type="submit" disabled={loading} className="h-11 w-full rounded-xl">
            {loading ? "Creating account…" : "Create account"}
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
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </section>
    </SiteLayout>
  );
}

