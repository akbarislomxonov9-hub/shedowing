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
export const CreateIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" strokeWidth={1.7} className={cn(base, className)} aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <path d="M12 8v8M8 12h8" />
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

const NAV: { to: "/" | "/reels" | "/search" | "/notifications" | "/create" | "/profile"; key: Key }[] = [
  { to: "/", key: "home" },
  { to: "/reels", key: "reels" },
  { to: "/search", key: "search" },
  { to: "/notifications", key: "notifications" },
  { to: "/create", key: "create" },
  { to: "/profile", key: "profile" },
];

function NavIcon({ to, unread }: { to: string; unread: boolean }) {
  const { profile } = useAuth();
  if (to === "/") return <HomeIcon />;
  if (to === "/reels") return <ReelsIcon />;
  if (to === "/search") return <SearchIcon />;
  if (to === "/create") return <CreateIcon />;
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

  return (
    <div className="relative flex min-h-screen bg-background text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="animate-drift absolute -top-40 start-80 h-[520px] w-[520px] rounded-full blur-[120px]" style={{ background: "var(--bloom-1)" }} />
        <div className="animate-drift absolute end-20 top-80 h-[480px] w-[480px] rounded-full blur-[120px]" style={{ background: "var(--bloom-2)", animationDelay: "-6s" }} />
        <div className="animate-drift absolute bottom-0 start-[560px] h-[300px] w-[400px] rounded-full blur-[120px]" style={{ background: "var(--bloom-3)", animationDelay: "-11s" }} />
      </div>

      <aside className="sticky top-0 z-20 hidden h-screen w-[232px] shrink-0 flex-col border-e border-line px-3 py-7 md:flex">
        <Link to="/" className="mb-9 flex items-center gap-2 px-3">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary font-extrabold text-primary-foreground">S</span>
          <span className="text-xl font-extrabold tracking-tight">Shadow</span>
        </Link>
        <nav className="flex flex-col gap-0" aria-label="Main">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              data-active={isActive(item.to)}
              aria-current={isActive(item.to) ? "page" : undefined}
              className="press flex h-12 items-center gap-3.5 rounded-[14px] px-3.5 text-sm font-medium text-chip hover:bg-soft data-[active=true]:bg-soft-strong data-[active=true]:font-bold data-[active=true]:text-foreground"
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

      <main className="relative z-10 min-w-0 flex-1 pb-20 md:pb-0">{children}</main>

      <nav
        aria-label="Main"
        className="glass fixed inset-x-3 bottom-3 z-30 flex h-14 items-center justify-around rounded-full md:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-label={t(item.key)}
            data-active={isActive(item.to)}
            className="press grid h-10 w-10 place-items-center rounded-full text-chip data-[active=true]:bg-soft-strong data-[active=true]:text-foreground"
          >
            <NavIcon to={item.to} unread={unread} />
          </Link>
        ))}
      </nav>
    </div>
  );
}
