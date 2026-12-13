import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/data";
import { useSettings } from "@/lib/settings";
import type { Key } from "@/lib/i18n";
import { LanguageSwitcher } from "./language-switcher";

type IconProps = { className?: string };
const base = "h-[22px] w-[22px] fill-none stroke-current";

export const HomeIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" strokeWidth={1.7} className={cn(base, className)} aria-hidden="true">
    <path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" />
  </svg>
);
export const ReelsIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" strokeWidth={1.7} className={cn(base, className)} aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <path d="M10 9l5 3-5 3z" />
  </svg>
);
export const SearchIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" strokeWidth={1.7} className={cn(base, className)} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
);
export const HeartIcon = ({ className, filled }: IconProps & { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    strokeWidth={1.7}
    className={cn(base, filled && "fill-primary stroke-primary", className)}
    aria-hidden="true"
  >
    <path d="M12 20s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z" />
  </svg>
);
export function Avatar({
  url,
  name,
  className,
}: {
  url: string | null | undefined;
  name: string;
  className?: string;
}) {
  if (url) {
    return <img src={url} alt="" className={cn("rounded-full object-cover", className)} loading="lazy" />;
  }
  return (
    <span
      className={cn(
        "grid place-items-center rounded-full bg-soft-strong text-[0.6em] font-extrabold uppercase text-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {name.trim().charAt(0) || "?"}
    </span>
  );
}

const NAV: { to: "/" | "/reels" | "/search" | "/notifications" | "/profile"; key: Key }[] = [
  { to: "/", key: "home" },
  { to: "/reels", key: "reels" },
  { to: "/search", key: "search" },
  { to: "/notifications", key: "notifications" },
  { to: "/profile", key: "profile" },
];

function NavIcon({ to, unread }: { to: string; unread: boolean }) {
  const { profile } = useAuth();
  if (to === "/") return <HomeIcon />;
  if (to === "/reels") return <ReelsIcon />;
  if (to === "/search") return <SearchIcon />;
  if (to === "/notifications") {
    return (
      <span className="relative">
        <HeartIcon />
        {unread && (
          <span
            data-testid="unread-dot"
            className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary"
          />
        )}
      </span>
    );
  }
  return <Avatar url={profile?.avatarUrl} name={profile?.display_name ?? "?"} className="h-[22px] w-[22px] text-[20px]" />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { settings, t } = useSettings();
  const { user } = useAuth();
  const { data: notices } = useNotifications();
  const unread = !!user && settings.notifications && (notices ?? []).some((n) => !n.read);
  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));
  // Where the glass marker rests; a person's public page belongs to no section, so the marker hides there.
  const at = NAV.findIndex((item) => isActive(item.to));

  return (
    <div className="relative flex min-h-screen bg-background text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="animate-drift absolute -start-64 -top-80 h-[900px] w-[900px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--bloom-1), transparent)" }} />
        <div className="animate-drift-b absolute -end-64 top-1/4 h-[860px] w-[860px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--bloom-2), transparent)" }} />
        <div className="animate-drift-c absolute -bottom-72 start-[10%] h-[760px] w-[820px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--bloom-3), transparent)" }} />
        <div className="animate-drift absolute -bottom-20 end-[10%] h-[640px] w-[640px] rounded-full" style={{ background: "radial-gradient(closest-side, var(--bloom-4), transparent)", animationDelay: "-11s", animationDuration: "30s" }} />
      </div>

      <aside className="glass sticky top-3 z-20 m-3 hidden h-[calc(100vh-1.5rem)] w-[224px] shrink-0 flex-col rounded-[30px] px-3 py-6 md:flex">
        <Link to="/" className="press mb-8 flex items-center gap-2 px-3">
          <span className="btn-primary grid h-8 w-8 place-items-center rounded-xl font-extrabold">S</span>
          <span className="text-xl font-extrabold tracking-tight">Shadow</span>
        </Link>
        <nav className="relative flex flex-col" aria-label="Main">
          <span
            aria-hidden="true"
            className="lens absolute inset-x-0 top-0 h-12 rounded-[16px]"
            style={{ transform: `translateY(${Math.max(0, at) * 48}px)`, opacity: at < 0 ? 0 : 1 }}
          />
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              data-active={isActive(item.to)}
              aria-current={isActive(item.to) ? "page" : undefined}
              className="press relative flex h-12 items-center gap-3.5 rounded-[16px] px-3.5 text-sm font-medium text-chip hover:text-foreground data-[active=true]:font-bold data-[active=true]:text-foreground"
            >
              <NavIcon to={item.to} unread={unread} />
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto px-1">
          <LanguageSwitcher variant="compact" />
        </div>
      </aside>

      <main className="relative z-10 min-w-0 flex-1 pb-24 md:pb-0">
        <div key={pathname} className="animate-page">
          {children}
        </div>
      </main>

      <nav aria-label="Main" className="glass fixed inset-x-3 bottom-3 z-30 h-16 rounded-full p-1.5 md:hidden">
        <div className="relative grid h-full grid-cols-5">
          <span
            aria-hidden="true"
            className="lens absolute inset-y-0 w-1/5 rounded-full"
            style={{ insetInlineStart: `${Math.max(0, at) * 20}%`, opacity: at < 0 ? 0 : 1 }}
          />
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-label={t(item.key)}
              aria-current={isActive(item.to) ? "page" : undefined}
              data-active={isActive(item.to)}
              className="press relative grid place-items-center rounded-full text-chip data-[active=true]:text-foreground"
            >
              <NavIcon to={item.to} unread={unread} />
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
