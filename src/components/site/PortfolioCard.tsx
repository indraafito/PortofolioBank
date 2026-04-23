import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";

export interface PortfolioPreview {
  username: string;
  name: string;
  role: string | null;
  initials: string;
  blurb: string | null;
  cover: string | null;
  likes: number;
  tags: string[];
}

export function PortfolioCard({ portfolio }: { portfolio: PortfolioPreview }) {
  return (
    <Link
      to="/u/$username"
      params={{ username: portfolio.username }}
      className="group flex flex-col rounded-2xl border border-border p-5 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-elevated)]"
    >
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          {portfolio.cover ? (
            <img
              src={portfolio.cover}
              alt={`${portfolio.name} profile cover`}
              loading="lazy"
              className="h-12 w-12 rounded-full border border-border object-cover"
            />
          ) : (
            <span className="grid h-12 w-12 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
              {portfolio.initials}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {portfolio.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {portfolio.role ?? "No role yet"}
            </p>
          </div>
        </div>
        {portfolio.blurb && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{portfolio.blurb}</p>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <div className="flex flex-wrap gap-1.5">
            {portfolio.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Heart className="h-3.5 w-3.5" /> {portfolio.likes}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
