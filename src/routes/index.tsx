import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Repeat2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useActions, useMine, useReel, useReels, useStats, useWeek, type Reel } from "@/lib/data";
import { formatCount, formatTime, isLang, isLevel, type Bucket } from "@/lib/lyrics";
import { SPEEDS, useSettings } from "@/lib/settings";
import { Avatar, HeartIcon } from "@/components/shell";
import { EmptyState, FilterChips, LoadError, useAskSignIn, type Filters } from "@/components/bits";
import { ScrollLyrics, translationFor, usePlayer } from "@/components/player";

type HomeSearch = { lang?: string; level?: string; len?: number; reel?: string };
function readSearch(s: Record<string, unknown>): HomeSearch {
  const lang = s["lang"];
  const level = s["level"];
  const len = Number(s["len"]);
  const reel = s["reel"];
  return {
    ...(typeof lang === "string" ? { lang } : {}),
    ...(typeof level === "string" ? { level } : {}),
    ...(Number.isFinite(len) && len > 0 ? { len } : {}),
    ...(typeof reel === "string" ? { reel } : {}),
  };
}

export const Route = createFileRoute("/")({
  validateSearch: readSearch,
  head: () => ({
    meta: [
      { title: "Shadow — shadowing reels with word-by-word lyrics" },
      {
        name: "description",
        content:
          "Pick a language, a level and a length, press play and repeat after the speaker while every spoken word lights up.",
      },
      { property: "og:title", content: "Shadow — shadowing reels with word-by-word lyrics" },
      {
        property: "og:description",
        content: "Shadow short reels in English, Uzbek, Russian, Arabic and Korean with karaoke-style lyrics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function toBucket(n: number | undefined): Bucket | undefined {
  return n === 1 || n === 5 || n === 20 ? n : undefined;
}

function Home() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { t } = useSettings();
  const filters: Filters = {
    lang: isLang(search.lang) ? search.lang : undefined,
    level: isLevel(search.level) ? search.level : undefined,
    len: toBucket(search.len),
  };
  const list = useReels({ lang: filters.lang, level: filters.level, bucket: filters.len });
  const pinned = useReel(search.reel);
  const reels = useMemo(() => {
    const first = pinned.data?.[0];
    const rest = list.data ?? [];
    return first ? [first, ...rest.filter((r) => r.id !== first.id)] : rest;
  }, [pinned.data, list.data]);

  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [filters.lang, filters.level, filters.len, search.reel]);
  const current = reels[Math.min(index, Math.max(0, reels.length - 1))] ?? null;
  const loading = list.isPending || (!!search.reel && pinned.isPending);

  const setFilters = (next: Filters) =>
    void navigate({
      to: ".",
      search: {
        ...(next.lang ? { lang: next.lang } : {}),
        ...(next.level ? { level: next.level } : {}),
        ...(next.len ? { len: next.len } : {}),
      },
      replace: true,
    });

  return (
    <div className="flex flex-col gap-5 px-4 py-6 md:px-8">
      <h1 className="sr-only">{t("home")}</h1>
      <FilterChips value={filters} onChange={setFilters} />
      <div className="flex flex-col items-center gap-6 xl:flex-row xl:items-start">
        <div className="w-full max-w-[640px] xl:mx-auto">
          {loading ? (
            <div className="glass rounded-[28px] p-3">
              <div className="skeleton h-[340px]" />
              <div className="skeleton mt-4 h-10" />
              <div className="skeleton mt-4 h-[120px]" />
            </div>
          ) : list.isError ? (
            <div className="glass rounded-[28px]">
              <LoadError onRetry={() => void list.refetch()} />
            </div>
          ) : current ? (
            <ReelCard
              key={current.id}
              reel={current}
              autoplay={!!search.reel || index > 0}
              position={reels.length > 1 ? `${index + 1} / ${reels.length}` : null}
              onPrev={index > 0 ? () => setIndex(index - 1) : null}
              onNext={index < reels.length - 1 ? () => setIndex(index + 1) : null}
            />
          ) : (
            <div className="glass rounded-[28px]">
              <EmptyState title={t("noReels")} hint={t("noReelsHint")}>
                <button type="button" onClick={() => setFilters({})} className="chip press">
                  {t("clearFilters")}
                </button>
                <Link to="/create" className="btn-primary press h-8 px-4 text-xs">
                  {t("createReel")}
                </Link>
              </EmptyState>
            </div>
          )}
        </div>
        <ProgressRail />
      </div>
    </div>
  );
}

function ReelCard({
  reel,
  autoplay,
  position,
  onPrev,
  onNext,
}: {
  reel: Reel;
  autoplay: boolean;
  position: string | null;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const { settings, t } = useSettings();
  const player = usePlayer(reel, { active: true, autoplay, loop: false, initialRate: settings.speed });
  const mine = useMine();
  const actions = useActions();
  const askSignIn = useAskSignIn();
  const liked = mine.likes.has(reel.id);
  const [popped, setPopped] = useState(false);
  const progress = player.duration > 0 ? Math.min(1, player.time / player.duration) : 0;
  const line = reel.lines[player.pos.line];

  const like = () => {
    if (!actions.toggleLike(reel.id, !liked)) return askSignIn();
    setPopped(true);
  };
  const nextSpeed = () => {
    const i = (SPEEDS as readonly number[]).indexOf(player.rate);
    player.setRate(SPEEDS[(i + 1) % SPEEDS.length] ?? 1);
  };

  return (
    <section className="glass animate-rise rounded-[28px] p-3" aria-label={reel.lines[0]?.t ?? reel.author.username}>
      <div className="relative h-[240px] overflow-hidden rounded-2xl bg-scrim sm:h-[340px]">
        {reel.orientation === "portrait" && reel.posterUrl && (
          <img src={reel.posterUrl} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
        )}
        <video
          ref={player.setVideo}
          src={reel.videoUrl}
          poster={reel.posterUrl ?? undefined}
          playsInline
          preload="metadata"
          onClick={player.toggle}
          className={cn("relative h-full w-full cursor-pointer", reel.orientation === "portrait" ? "object-contain" : "object-cover")}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-scrim to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-center gap-2 text-on-media">
          <Link
            to="/u/$username"
            params={{ username: reel.author.username }}
            className="press media-glass flex h-8 items-center gap-2 rounded-full pe-3 ps-1 text-xs font-bold"
          >
            <Avatar url={reel.author.avatarUrl} name={reel.author.display_name} className="h-6 w-6 text-[20px]" />
            {reel.author.username}
          </Link>
          <span className="media-glass grid h-8 place-items-center rounded-full px-3 text-xs font-bold">
            <span>
              <span className="uppercase">{reel.language}</span> · {reel.level === "Beginner" ? t("beginner") : reel.level}
            </span>
          </span>
          {position && (
            <span className="media-glass ms-auto flex h-8 items-center gap-1 rounded-full px-1 text-xs font-bold">
              <button type="button" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label={t("prevReel")} className="press grid h-6 w-6 place-items-center rounded-full hover:bg-media-glass">
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </button>
              <span className="tabular-nums">{position}</span>
              <button type="button" onClick={onNext ?? undefined} disabled={!onNext} aria-label={t("nextReel")} className="press grid h-6 w-6 place-items-center rounded-full hover:bg-media-glass">
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </span>
          )}
        </div>
        <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 text-on-media" dir="ltr">
          <button
            type="button"
            onClick={player.toggle}
            aria-label={player.playing ? t("pause") : t("play")}
            className="press media-glass grid h-9 w-9 shrink-0 place-items-center rounded-full"
          >
            {player.playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <div
            role="slider"
            tabIndex={0}
            aria-label={t("play")}
            aria-valuemin={0}
            aria-valuemax={Math.round(player.duration)}
            aria-valuenow={Math.round(player.time)}
            aria-valuetext={`${formatTime(player.time)} / ${formatTime(player.duration)}`}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              player.seek(((e.clientX - box.left) / box.width) * player.duration);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") player.seek(player.time + 5);
              if (e.key === "ArrowLeft") player.seek(player.time - 5);
            }}
            className="group flex h-5 flex-1 cursor-pointer items-center"
          >
            <div className="h-1 w-full overflow-hidden rounded-full bg-media-glass transition-[height] group-hover:h-1.5">
              <div className="h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
          <span className="text-xs font-semibold tabular-nums">
            {formatTime(player.time)} / {formatTime(player.duration)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-4">
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          aria-label={t("like")}
          className="press flex items-center gap-1.5 text-sm font-bold"
        >
          <span className={popped ? "animate-pop" : undefined} onAnimationEnd={() => setPopped(false)}>
            <HeartIcon filled={liked} className="h-5 w-5" />
          </span>
          {formatCount(reel.like_count)}
        </button>
        <button type="button" onClick={nextSpeed} aria-label={t("speed")} className="chip press ms-3 tabular-nums">
          {player.rate}x
        </button>
        <button type="button" onClick={player.toggleRepeat} aria-pressed={player.repeat} className="chip press">
          <Repeat2 className="h-4 w-4" />
          {t("repeatLine")}
        </button>
        <button type="button" onClick={player.toggleShadow} aria-pressed={player.shadow} className="btn-primary press ms-auto h-10 px-5 text-sm">
          {player.shadow ? t("stopShadowing") : t("useThisReel")}
        </button>
      </div>

      <ScrollLyrics
        lines={reel.lines}
        pos={player.pos}
        size={settings.lyricsSize}
        translation={translationFor(line, settings.uiLang, reel.language, settings.showTranslation)}
        onSeek={player.seek}
        notice={player.turn ? t("yourTurn") : null}
      />
    </section>
  );
}

function ProgressRail() {
  const { user } = useAuth();
  const { settings, t } = useSettings();
  const stats = useStats(user?.id);
  const week = useWeek();
  const days = week.data ?? [0, 0, 0, 0, 0, 0, 0];
  const todayMinutes = Math.floor((days[6] ?? 0) / 60);
  const goal = settings.dailyGoal;
  return (
    <aside className="grid w-full max-w-[640px] grid-cols-2 gap-4 xl:w-[230px] xl:shrink-0 xl:grid-cols-1">
      <div className="glass rounded-[20px] p-5">
        <p className="text-xs font-semibold text-muted-foreground">{t("streak")}</p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight">
          <span data-testid="streak">{stats.data?.streak ?? 0}</span>{" "}
          <span className="text-base font-semibold text-muted-foreground">{t("days")}</span>
        </p>
        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {days.map((secs, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", secs > 0 ? "bg-primary" : "bg-soft-strong")} />
          ))}
        </div>
      </div>
      <div className="glass rounded-[20px] p-5">
        <p className="text-xs font-semibold text-muted-foreground">{t("today")}</p>
        <p className="mt-1 text-2xl font-extrabold">
          <span data-testid="today-minutes">{todayMinutes}</span>
          <span className="font-semibold text-muted-foreground">{t("ofMin", { n: goal })}</span>
        </p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-soft-strong">
          <div
            className="progress-fill h-2 rounded-full transition-[width] duration-700"
            style={{ width: `${Math.min(100, ((days[6] ?? 0) / 60 / goal) * 100)}%` }}
          />
        </div>
      </div>
      {!user && (
        <Link to="/auth" className="press col-span-2 text-center text-xs font-semibold text-muted-foreground hover:text-foreground xl:col-span-1">
          {t("keepStreak")}
        </Link>
      )}
    </aside>
  );
}
