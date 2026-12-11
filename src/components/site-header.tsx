import { Link } from "@tanstack/react-router";

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
      <Link to="/" className="font-display text-2xl leading-none tracking-tight">
        Shortlist<span className="text-signal">.</span>
      </Link>
      <span className="text-xs text-muted-foreground">AI networking</span>
    </header>
  );
}
