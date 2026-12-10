import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { useCallback, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { BUCKETS, LEVELS, type Bucket, type Level } from "@/lib/lyrics";
import { useT } from "@/lib/settings";
import type { Reel } from "@/lib/data";
import type { Key } from "@/lib/i18n";

export type Filters = { level?: Level | undefined; len?: Bucket | undefined };

/**
 * Level and length filters in one glass bar. Wide screens show every choice as a chip;
 * phones get two compact menus so the bar stays one line. Choosing the chosen one again clears it.
 */
export function FilterChips({ value, onChange }: { value: Filters; onChange: (next: Filters) => void }) {
  const t = useT();
  const levelName = (l: Level) => (l === "Beginner" ? t("beginner") : l);
  const setLevel = (l: Level) => onChange({ ...value, level: value.level === l ? undefined : l });
  const setLen = (b: Bucket) => onChange({ ...value, len: value.len === b ? undefined : b });
  return (
    <>
      <div className="glass hidden w-fit max-w-full flex-wrap items-center gap-1.5 rounded-[26px] p-2 md:flex">
        <div role="group" aria-label={t("level")} className="contents">
          {LEVELS.map((l) => (
            <button key={l} type="button" aria-pressed={value.level === l} onClick={() => setLevel(l)} className="chip press">
              {levelName(l)}
            </button>
          ))}
        </div>
        <span className="mx-1.5 h-5 w-px bg-line" aria-hidden="true" />
        <div role="group" aria-label={t("length")} className="contents">
          {BUCKETS.map((b) => (
            <button key={b} type="button" aria-pressed={value.len === b} onClick={() => setLen(b)} className="chip press">
              {t("min", { n: b })}
            </button>
          ))}
        </div>
      </div>

      <div className="glass grid grid-cols-2 gap-1.5 rounded-full p-1.5 md:hidden">
        <FilterMenu label={t("level")} chosen={value.level ? levelName(value.level) : null} columns="grid-cols-3">
          {(close) =>
            LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="option"
                aria-selected={value.level === l}
                onClick={() => {
                  setLevel(l);
                  close();
                }}
                className="chip press h-10 justify-center"
              >
                {levelName(l)}
              </button>
            ))
          }
        </FilterMenu>
        <FilterMenu label={t("length")} chosen={value.len ? t("min", { n: value.len }) : null} columns="grid-cols-3">
          {(close) =>
            BUCKETS.map((b) => (
              <button
                key={b}
                type="button"
                role="option"
                aria-selected={value.len === b}
                onClick={() => {
                  setLen(b);
                  close();
                }}
                className="chip press h-10 justify-center"
              >
                {t("min", { n: b })}
              </button>
            ))
          }
        </FilterMenu>
      </div>
    </>
  );
}

function FilterMenu({
  label,
  chosen,
  columns,
  children,
}: {
  label: string;
  chosen: string | null;
  columns: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" data-on={chosen !== null} className="chip press h-10 min-w-0 justify-between px-4 text-[13px]">
          <span className="truncate">
            {chosen === null ? label : <><span className="font-medium opacity-75">{label}: </span>{chosen}</>}
          </span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform duration-300", open && "rotate-180")} />
        </button>
      </PopoverTrigger>
      <PopoverContent sideOffset={10} className="w-[min(20rem,calc(100vw-1.5rem))] rounded-[24px] border-line bg-popover/70 p-2 shadow-2xl backdrop-blur-2xl">
        <div role="listbox" aria-label={label} className={cn("grid gap-1.5", columns)}>
          {children(() => setOpen(false))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Returns a function that tells a signed-out visitor to sign in, with a shortcut to the sign-in page. */
export function useAskSignIn() {
  const t = useT();
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.location.href });
  return useCallback(() => {
    toast(t("signInFirst"), {
      description: t("signInPitch"),
      action: { label: t("signIn"), onClick: () => void navigate({ to: "/auth", search: { redirect: href } }) },
    });
  }, [t, navigate, href]);
}

export function SignInCard({ text, className }: { text: string; className?: string }) {
  const t = useT();
  const href = useRouterState({ select: (s) => s.location.href });
  return (
    <div className={cn("glass animate-rise mx-auto flex max-w-md flex-col items-center gap-4 rounded-[28px] p-8 text-center", className)}>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-lg font-extrabold text-primary-foreground">S</span>
      <p className="text-sm font-medium text-muted-foreground">{text}</p>
      <Link to="/auth" search={{ redirect: href }} className="btn-primary press h-10 px-6 text-sm">
        {t("signIn")}
      </Link>
    </div>
  );
}

export function EmptyState({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="animate-rise flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="text-lg font-extrabold tracking-tight">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <EmptyState title={t("loadError")}>
      <button type="button" onClick={onRetry} className="chip press">
        {t("retry")}
      </button>
    </EmptyState>
  );
}

/** Portrait covers in a three-column grid, labelled with language and length. */
export function ReelGrid({
  reels,
  emptyKey,
  onDelete,
}: {
  reels: Reel[];
  emptyKey: Key;
  onDelete?: ((reel: Reel) => void) | undefined;
}) {
  const t = useT();
  if (reels.length === 0) return <EmptyState title={t(emptyKey)} />;
  return (
    <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
      {reels.map((reel) => (
        <li key={reel.id} className="group relative aspect-[3/4] overflow-hidden rounded-md bg-soft">
          <Link to="/reels" search={{ reel: reel.id }} className="block h-full w-full" aria-label={reel.lines[0]?.t ?? reel.author.username}>
            {reel.posterUrl && (
              <img
                src={reel.posterUrl}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            )}
            <span className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-scrim to-transparent" />
            <span className="absolute bottom-2 start-2 text-[11px] font-bold text-on-media">{t("min", { n: reel.bucket })}</span>
            <span className="absolute end-2 top-2 rounded-full bg-scrim px-2 py-0.5 text-[10px] font-bold text-on-media backdrop-blur">
              {reel.level === "Beginner" ? t("beginner") : reel.level}
            </span>
          </Link>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(reel)}
              aria-label={t("deleteReel")}
              className="press absolute bottom-2 end-2 grid h-8 w-8 place-items-center rounded-full bg-scrim text-on-media backdrop-blur hover:bg-destructive focus-visible:bg-destructive"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={2} aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
              </svg>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
