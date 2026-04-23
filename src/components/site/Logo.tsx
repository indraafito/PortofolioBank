import { Link } from "@tanstack/react-router";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`flex items-center gap-2 ${className}`}>
      <span
        aria-hidden
        className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 4h9a5 5 0 0 1 0 10H9v6H5V4Zm4 3v4h5a2 2 0 0 0 0-4H9Z"
            fill="currentColor"
          />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight text-foreground">
        PortoBank
      </span>
    </Link>
  );
}
