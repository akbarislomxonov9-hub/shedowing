import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Bookmark, MessageCircle, Send, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useActions, useCommentActions, useComments, useMine, useReel, useReels, type Reel } from "@/lib/data";
import { formatCount } from "@/lib/lyrics";
import { useSettings } from "@/lib/settings";
import { Avatar, HeartIcon } from "@/components/shell";
import { EmptyState, LoadError, useAskSignIn } from "@/components/bits";
import { KaraokeLine, translationFor, usePlayer } from "@/components/player";

export const Route = createFileRoute("/reels")({
  validateSearch: (s: Record<string, unknown>): { reel?: string } => (typeof s["reel"] === "string" ? { reel: s["reel"] } : {}),
  head: () => ({
    meta: [
      { title: "Reels — Shadow" },
      { name: "description", content: "Scroll short speaking reels with lyrics that light up word by word, then use one to practise." },
      { property: "og:title", content: "Reels — Shadow" },
      { property: "og:description", content: "Short speaking reels with karaoke-style lyrics for English shadowing." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReelsPage,
});

function ReelsPage() {
  const search = Route.useSearch();
  const { t } = useSettings();
  const list = useReels({});
  const pinned = useReel(search.reel);
  const reels = useMemo(() => {
    const first = pinned.data?.[0];
    const rest = list.data ?? [];
    return first ? [first, ...rest.filter((r) => r.id !== first.id)] : rest;
  }, [pinned.data, list.data]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sound, setSound] = useState(true);
  const scroller = useRef<HTMLDivElement | null>(null);
  const firstId = reels[0]?.id ?? null;

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    setActiveId(firstId);
  }, [firstId]);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset["reel"];
          if (e.isIntersecting && id) setActiveId(id);
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-reel]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reels]);

  if (list.isPending || (!!search.reel && pinned.isPending)) {
    return (
      <div className="grid h-[calc(100dvh-5rem)] place-items-center md:h-dvh">
        <div className="skeleton aspect-[9/16] h-[min(784px,calc(100dvh-7rem))] rounded-[28px]" />
      </div>
    );
  }
  if (list.isError) return <LoadError onRetry={() => void list.refetch()} />;
  if (reels.length === 0) {
    return (
      <EmptyState title={t("noReels")} />
    );
  }

  return (
    <div ref={scroller} className="no-scrollbar h-[calc(100dvh-5rem)] snap-y snap-mandatory overflow-y-auto md:h-dvh">
      <h1 className="sr-only">{t("reels")}</h1>
      {reels.map((reel) => (
        <section key={reel.id} data-reel={reel.id} className="flex h-[calc(100dvh-5rem)] snap-start items-center justify-center px-3 md:h-dvh">
          <ReelSlide reel={reel} active={reel.id === activeId} sound={sound} setSound={setSound} />
        </section>
      ))}
    </div>
  );
}

function ReelSlide({
  reel,
  active,
  sound,
  setSound,
}: {
  reel: Reel;
  active: boolean;
  sound: boolean;
  setSound: (on: boolean) => void;
}) {
  const { settings, t } = useSettings();
  const navigate = useNavigate();
  const { user } = useAuth();
  const mine = useMine();
  const actions = useActions();
  const askSignIn = useAskSignIn();
  const player = usePlayer(active ? reel : null, { active, autoplay: true, loop: true, initialRate: settings.speed });
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [popped, setPopped] = useState(false);
  const liked = mine.likes.has(reel.id);
  const isSaved = mine.saves.has(reel.id);
  const following = mine.follows.has(reel.author_id);
  const pos = active ? player.pos : { line: 0, spoken: 0 };
  const line = reel.lines[pos.line];
  const translation = translationFor(line, settings.uiLang, reel.language, settings.showTranslation);
  const { muted, setMuted } = player;

  useEffect(() => {
    if (active && !sound) setMuted(true);
  }, [active, sound, setMuted]);
  useEffect(() => {
    if (!active) setCommentsOpen(false);
  }, [active]);

  const like = (on: boolean) => {
    if (!actions.toggleLike(reel.id, on)) return askSignIn();
    if (on) setPopped(true);
  };
  const share = async () => {
    const url = `${window.location.origin}/reels?reel=${reel.id}`;
    try {
      if (navigator.share) await navigator.share({ title: "Shadow", text: reel.lines[0]?.t ?? "", url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t("linkCopied"));
      }
    } catch {
      /* sharing was cancelled */
    }
  };
  const segments = reel.lines.length <= 12 ? reel.lines : [];

  return (
    <div className="relative flex h-full max-h-[min(784px,calc(100%-1.5rem))] w-full items-end justify-center md:gap-6">
      <div className="relative h-full w-full min-w-0 overflow-hidden rounded-[28px] bg-scrim text-on-media shadow-2xl md:aspect-[9/16] md:w-auto">
        {reel.posterUrl && (
          <img
            src={reel.posterUrl}
            alt=""
            loading="lazy"
            className={cn("absolute inset-0 h-full w-full object-cover", reel.orientation === "landscape" && "scale-110 opacity-60 blur-2xl")}
          />
        )}
        {active ? (
          <video
            ref={player.setVideo}
            src={reel.videoUrl}
            poster={reel.posterUrl ?? undefined}
            playsInline
            onClick={player.toggle}
            onDoubleClick={() => like(true)}
            className={cn("absolute inset-0 h-full w-full cursor-pointer", reel.orientation === "portrait" ? "object-cover" : "object-contain")}
          />
        ) : (
          reel.orientation === "landscape" &&
          reel.posterUrl && <img src={reel.posterUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-scrim to-transparent" />

        <div className="absolute inset-x-4 top-5 flex items-center gap-2.5">
          <Link to="/u/$username" params={{ username: reel.author.username }} className="press flex min-w-0 items-center gap-2.5">
            <Avatar url={reel.author.avatarUrl} name={reel.author.display_name} className="h-10 w-10 shrink-0 text-[28px] ring-2 ring-on-media" />
            <span className="truncate text-sm font-bold">{reel.author.username}</span>
          </Link>
          {user?.id !== reel.author_id && (
            <button
              type="button"
              aria-pressed={following}
              onClick={() => {
                if (!actions.toggleFollow(reel.author_id, !following)) askSignIn();
              }}
              className="press h-7 shrink-0 rounded-full border border-media-line px-3 text-xs font-semibold aria-pressed:bg-on-media aria-pressed:text-background dark:aria-pressed:text-background"
            >
              {following ? t("following") : t("follow")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMuted(!muted);
              setSound(muted);
            }}
            aria-label={muted ? t("unmute") : t("mute")}
            className="press media-glass ms-auto flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {muted && active && <span>{t("tapForSound")}</span>}
          </button>
        </div>

        <div className="media-glass absolute inset-x-3 bottom-3 rounded-[18px] p-5">
          <div className="flex gap-1" dir="ltr" aria-hidden="true">
            {(segments.length > 0 ? segments : [null]).map((seg, i) => {
              let fill = 0;
              if (seg === null) fill = player.duration > 0 && active ? player.time / player.duration : 0;
              else if (i < pos.line) fill = 1;
              else if (i === pos.line && active) fill = (player.time - seg.s) / Math.max(0.1, seg.e - seg.s);
              return (
                <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-media-line">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, fill)) * 100}%` }} />
                </span>
              );
            })}
          </div>
          <p className="mt-4 text-[22px] font-extrabold leading-snug tracking-tight" aria-live="off">
            {line ? <KaraokeLine key={pos.line} line={line} spoken={pos.spoken} /> : null}
          </p>
          {translation && (
            <p className="mt-1.5 text-sm font-medium opacity-80" dir="auto">
              {translation}
            </p>
          )}
          <div className="mt-4 flex items-center gap-2">
            <span className="grid h-7 place-items-center rounded-full border border-media-line bg-media-glass px-2.5 text-xs font-bold">
              {reel.level === "Beginner" ? t("beginner") : reel.level}
            </span>
            <span className="grid h-7 place-items-center rounded-full border border-media-line bg-media-glass px-2.5 text-xs font-bold">
              {t("min", { n: reel.bucket })}
            </span>
            <button
              type="button"
              onClick={() => void navigate({ to: "/", search: { reel: reel.id } })}
              className="btn-primary press ms-auto h-10 px-5 text-[13px]"
            >
              {t("useThisReel")}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 text-xs font-bold max-md:absolute max-md:end-3 max-md:top-20 max-md:text-on-media max-md:[&_span.grid]:h-11 max-md:[&_span.grid]:w-11 max-md:[&_span.grid]:bg-media-glass max-md:[&_span.grid]:backdrop-blur-md md:gap-5 md:pb-2">
        <ActionButton label={formatCount(reel.like_count)} name={t("like")} pressed={liked} onClick={() => like(!liked)}>
          <span className={popped ? "animate-pop" : undefined} onAnimationEnd={() => setPopped(false)}>
            <HeartIcon filled={liked} />
          </span>
        </ActionButton>
        <ActionButton label={formatCount(reel.comment_count)} name={t("comments")} pressed={commentsOpen} onClick={() => setCommentsOpen(!commentsOpen)}>
          <MessageCircle className="h-[22px] w-[22px] -scale-x-100" strokeWidth={1.7} />
        </ActionButton>
        <ActionButton label={t("share")} name={t("share")} onClick={() => void share()}>
          <Send className="h-[22px] w-[22px]" strokeWidth={1.7} />
        </ActionButton>
        <ActionButton
          label={isSaved ? t("saved") : t("save")}
          name={t("save")}
          pressed={isSaved}
          onClick={() => {
            if (!actions.toggleSave(reel.id, !isSaved)) askSignIn();
          }}
        >
          <Bookmark className={cn("h-[22px] w-[22px]", isSaved && "fill-current")} strokeWidth={1.7} />
        </ActionButton>
      </div>

      {commentsOpen && <CommentsPanel reel={reel} onClose={() => setCommentsOpen(false)} />}
    </div>
  );
}

function ActionButton({
  label,
  name,
  pressed,
  onClick,
  children,
}: {
  label: string;
  name: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={name} aria-pressed={pressed} className="press group flex flex-col items-center gap-2">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-soft-strong transition-colors group-hover:bg-glass-strong">{children}</span>
      <span>{label}</span>
    </button>
  );
}

function CommentsPanel({ reel, onClose }: { reel: Reel; onClose: () => void }) {
  const { settings, t } = useSettings();
  const { user } = useAuth();
  const askSignIn = useAskSignIn();
  const comments = useComments(reel.id, true);
  const { add, remove } = useCommentActions(reel.id);
  const [body, setBody] = useState("");
  const fmt = useMemo(() => new Intl.DateTimeFormat(settings.uiLang, { day: "numeric", month: "short" }), [settings.uiLang]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    if (!user) return askSignIn();
    add.mutate(text, { onSuccess: () => setBody(""), onError: () => toast.error(t("errGeneric")) });
  };

  return (
    <aside
      aria-label={t("comments")}
      className="glass animate-rise fixed inset-x-3 bottom-20 z-40 flex h-[60dvh] flex-col rounded-[28px] bg-popover/70 p-4 md:inset-x-auto md:inset-y-6 md:end-6 md:h-auto md:w-[340px]"
    >
      <div className="flex items-center justify-between px-1 pb-3">
        <h2 className="text-base font-extrabold">{t("comments")}</h2>
        <button type="button" onClick={onClose} aria-label={t("close")} className="press grid h-8 w-8 place-items-center rounded-full bg-soft-strong">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {comments.isPending ? (
          <div className="skeleton h-16" />
        ) : comments.isError ? (
          <LoadError onRetry={() => void comments.refetch()} />
        ) : comments.data.length === 0 ? (
          <p className="px-2 py-10 text-center text-sm text-muted-foreground">{t("noComments")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {comments.data.map((c) => (
              <li key={c.id} className="flex gap-2.5">
                <Avatar url={c.user.avatarUrl} name={c.user.display_name} className="h-8 w-8 shrink-0 text-[24px]" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-bold text-foreground">{c.user.username}</span> · {fmt.format(new Date(c.created_at))}
                  </p>
                  <p className="break-words text-sm" dir="auto">
                    {c.body}
                  </p>
                </div>
                {c.user.id === user?.id && (
                  <button type="button" onClick={() => remove.mutate(c.id)} aria-label={t("delete")} className="press grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-soft hover:text-foreground">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder={t("addComment")}
          aria-label={t("addComment")}
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-soft px-4 text-sm outline-hidden placeholder:text-muted-foreground focus-visible:border-primary"
        />
        <button type="submit" disabled={!body.trim() || add.isPending} className="btn-primary press h-10 px-4 text-sm">
          {t("post")}
        </button>
      </form>
    </aside>
  );
}
