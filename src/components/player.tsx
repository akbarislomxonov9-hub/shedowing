import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { addPractice, type Reel } from "@/lib/data";
import { locate, type Lang, type LyricLine } from "@/lib/lyrics";
import { useAuth } from "@/lib/auth";

export type Player = ReturnType<typeof usePlayer>;

type Options = { active: boolean; autoplay: boolean; loop: boolean; initialRate: number };

/**
 * Drives one reel's video: karaoke position, speed, repeat-a-line, shadowing pauses,
 * and the practice time that feeds the streak.
 */
export function usePlayer(reel: Reel | null, opts: Options) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(reel?.duration ?? 0);
  const [pos, setPos] = useState({ line: 0, spoken: 0 });
  const [rate, setRate] = useState(opts.initialRate);
  const [repeat, setRepeat] = useState(false);
  const [shadow, setShadow] = useState(false);
  const [turn, setTurn] = useState(false);
  const [muted, setMuted] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();

  const live = useRef({ repeat, shadow, rate, repeatLine: -1 });
  live.current.repeat = repeat;
  live.current.shadow = shadow;
  live.current.rate = rate;
  const turnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reelId = reel?.id;
  const lines = reel?.lines;
  const userId = user?.id;
  const { active, autoplay, loop } = opts;

  useEffect(() => {
    setRate(opts.initialRate);
  }, [opts.initialRate]);

  useEffect(() => {
    if (video) video.playbackRate = rate;
  }, [video, rate, reelId]);

  useEffect(() => {
    if (video) video.muted = muted;
  }, [video, muted]);

  const endTurn = useCallback(() => {
    if (turnTimer.current) clearTimeout(turnTimer.current);
    turnTimer.current = null;
    setTurn(false);
  }, []);

  useEffect(() => {
    if (!video || !reelId || !lines) return;
    setTime(0);
    setPos({ line: 0, spoken: 0 });
    setDuration(reel?.duration ?? 0);
    live.current.repeatLine = -1;
    let lastT = video.currentTime;
    let lastWall = performance.now();
    let pending = 0;
    let raf = 0;
    let waiting = false;

    const flush = () => {
      if (!userId || pending < 1) return;
      const secs = pending;
      pending = 0;
      void addPractice(reelId, secs).then(() => {
        void qc.invalidateQueries({ queryKey: ["me", "week"] });
        void qc.invalidateQueries({ queryKey: ["stats", userId] });
      });
    };

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(1, (now - lastWall) / 1000);
      lastWall = now;
      const t = video.currentTime;
      if (!video.paused || waiting) pending += dt;
      if (pending >= 20) flush();
      setTime((prev) => (Math.abs(prev - t) >= 0.2 ? t : prev));
      const p = locate(lines, t);
      setPos((prev) => (prev.line === p.line && prev.spoken === p.spoken ? prev : p));

      // A line just finished playing (not a jump): repeat it, or pause so the learner can say it.
      const step = t - lastT;
      if (!video.paused && step > 0 && step < 1) {
        const idx = lines.findIndex((l) => lastT < l.e && t >= l.e);
        const line = idx >= 0 ? lines[idx] : undefined;
        const { repeat: rep, shadow: sh, rate: r } = live.current;
        if (line && (sh || (rep && (live.current.repeatLine < 0 || live.current.repeatLine === idx)))) {
          if (rep) live.current.repeatLine = idx;
          if (sh) {
            video.pause();
            waiting = true;
            setTurn(true);
            turnTimer.current = setTimeout(
              () => {
                waiting = false;
                setTurn(false);
                if (rep) video.currentTime = line.s;
                void video.play().catch(() => undefined);
              },
              Math.max(1500, ((line.e - line.s) * 1150) / r),
            );
          } else {
            video.currentTime = line.s;
          }
        }
      }
      lastT = t;
      raf = requestAnimationFrame(tick);
    };

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onMeta = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) setDuration(video.duration);
    };
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("durationchange", onMeta);
    onMeta();
    setPlaying(!video.paused);
    raf = requestAnimationFrame(tick);

    if (active && autoplay) {
      void video.play().catch(() => {
        // Browsers only start a video with sound after a tap; start it silent instead.
        setMuted(true);
        video.muted = true;
        void video.play().catch(() => undefined);
      });
    }

    return () => {
      cancelAnimationFrame(raf);
      if (turnTimer.current) clearTimeout(turnTimer.current);
      turnTimer.current = null;
      setTurn(false);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("durationchange", onMeta);
      video.pause();
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, reelId, lines, userId, active, autoplay, qc]);

  useEffect(() => {
    if (video) video.loop = loop;
  }, [video, loop]);

  const toggle = useCallback(() => {
    if (!video) return;
    if (turn) {
      endTurn();
      return;
    }
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  }, [video, turn, endTurn]);

  const seek = useCallback(
    (t: number) => {
      if (!video) return;
      endTurn();
      live.current.repeatLine = -1;
      video.currentTime = Math.max(0, t);
      if (video.paused) void video.play().catch(() => undefined);
    },
    [video, endTurn],
  );

  const toggleRepeat = useCallback(() => {
    live.current.repeatLine = -1;
    setRepeat((v) => !v);
  }, []);

  const toggleShadow = useCallback(() => {
    setShadow((on) => {
      if (on) {
        endTurn();
        return false;
      }
      if (video) {
        video.currentTime = 0;
        void video.play().catch(() => undefined);
      }
      return true;
    });
  }, [video, endTurn]);

  return {
    setVideo,
    playing: playing || turn,
    time,
    duration,
    pos,
    rate,
    setRate,
    repeat,
    toggleRepeat,
    shadow,
    toggleShadow,
    turn,
    muted,
    setMuted,
    toggle,
    seek,
  };
}

/** One lyric line; words already spoken take the highlight colour. */
export function KaraokeLine({ line, spoken, className }: { line: LyricLine; spoken: number; className?: string }) {
  const words = line.t.split(" ");
  return (
    <span className={className} dir="auto">
      {words.map((w, i) => (
        <span key={i} className="kword" data-spoken={i < spoken} data-now={i === spoken - 1}>
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}

export function translationFor(line: LyricLine | undefined, uiLang: Lang, reelLang: Lang, show: boolean) {
  if (!show || !line || uiLang === reelLang) return null;
  return line.tr?.[uiLang] ?? null;
}

/** The scrolling lyrics under the Home video: the line being spoken is large, the rest fade away. */
export function ScrollLyrics({
  lines,
  pos,
  size,
  translation,
  onSeek,
  notice,
}: {
  lines: LyricLine[];
  pos: { line: number; spoken: number };
  size: number;
  translation: string | null;
  onSeek: (t: number) => void;
  notice: string | null;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const anchor = refs.current[Math.max(0, pos.line - 1)];
    setOffset(anchor ? anchor.offsetTop : 0);
  }, [pos.line, lines, size, translation]);

  return (
    <div
      className="relative h-[150px] overflow-hidden px-4 py-5"
      style={{ maskImage: "linear-gradient(to bottom, black 70%, transparent)" }}
    >
      <div
        className="flex flex-col items-start gap-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `translateY(${-offset}px)` }}
      >
        {lines.map((line, i) => {
          const d = i - pos.line;
          const active = d === 0;
          return (
            <button
              key={i}
              type="button"
              ref={(el) => {
                refs.current[i] = el;
              }}
              onClick={() => onSeek(line.s)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "block w-full text-start font-semibold transition-[color,font-size,opacity] duration-300",
                active && "font-extrabold leading-tight tracking-tight text-foreground",
                d < 0 && "text-foreground/25",
                d === 1 && "text-foreground/40",
                d > 1 && "text-foreground/20",
              )}
              style={{ fontSize: active ? size + 8 : size - 2 }}
            >
              <KaraokeLine line={line} spoken={active ? pos.spoken : d < 0 ? 0 : 0} />
              {active && translation && (
                <span className="mt-1 block text-sm font-medium tracking-normal text-muted-foreground" dir="auto">
                  {translation}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {notice && (
        <div className="animate-rise absolute end-4 top-3 flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" />
          {notice}
        </div>
      )}
    </div>
  );
}
