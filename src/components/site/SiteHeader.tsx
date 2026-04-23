import { Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useIsAdmin } from "@/hooks/use-role";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, MessageCircle, Shield } from "lucide-react";

interface SiteHeaderProps {
  /** When true, hides the inline search (e.g. on the landing hero where a bigger search exists) */
  hideSearch?: boolean;
}

export function SiteHeader({ hideSearch = false }: SiteHeaderProps) {
  const { user, signOut, loading } = useAuth();
  const { isAdmin } = useIsAdmin();
  const navigate = useNavigate();
  const [username, setUsername] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!user) {
      setUsername(null);
      return;
    }
    supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setUsername(data?.username ?? null));
  }, [user]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    navigate({ to: "/search", search: { q: q.trim() || undefined } });
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/65">
      <div className="container mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Logo />

        {!hideSearch && (
          <form onSubmit={onSearch} className="relative ml-2 hidden flex-1 max-w-md md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search portfolios…"
              className="h-9 rounded-xl pl-9 text-sm"
            />
          </form>
        )}

        <div className="ml-auto flex items-center gap-2">
          {user && (
            <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
              <Link to="/messages">
                <MessageCircle className="mr-1 h-4 w-4" /> Messages
              </Link>
            </Button>
          )}
          {user && (
            <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
              <Link
                to="/dashboard"
                activeProps={{ className: "text-foreground" }}
                className="text-muted-foreground"
              >
                Dashboard
              </Link>
            </Button>
          )}
          {isAdmin && (
            <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
              <Link to="/admin">
                <Shield className="mr-1 h-4 w-4" /> Admin
              </Link>
            </Button>
          )}
          {loading ? null : user ? (
            <>
              {username && (
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link to="/u/$username" params={{ username }}>
                    @{username}
                  </Link>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await signOut();
                  navigate({ to: "/" });
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/signup">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
