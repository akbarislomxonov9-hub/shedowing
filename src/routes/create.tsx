import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import type { Key } from "@/lib/i18n";
import { capturePoster, extractChunks } from "@/lib/audio";
import { transcribePiece, translatePiece, type LyricsError } from "@/lib/create.functions";
import {
  BUCKETS,
  LANGS,
  LANG_NAMES,
  LEVELS,
  bucketFor,
  buildLines,
  detectLanguage,
  formatTime,
  isLang,
  isLevel,
  locate,
  retimeLine,
  type Bucket,
  type Lang,
  type Level,
  type LyricLine,
  type TimedWord,
} from "@/lib/lyrics";
import { SignInCard } from "@/components/bits";
import { KaraokeLine } from "@/components/player";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Create a shadowing reel — Shadow" },
      { name: "description", content: "Upload a video or paste a link and Shadow writes the lyrics, timed word by word." },
      { property: "og:title", content: "Create a shadowing reel — Shadow" },
      { property: "og:description", content: "Turn any video into a shadowing reel with automatic, word-timed lyrics." },
    ],
  }),
  component: CreatePage,
});

type Stage = "wait" | "loading" | "audio" | "transcribing" | "translating" | "done" | "failed";
const STAGE_KEY: Record<Stage, Key> = {
  wait: "stWait",
  loading: "stLoading",
  audio: "stAudio",
  transcribing: "stTranscribing",
  translating: "stTranslating",
  done: "stDone",
  failed: "stFailed",
};
const LYRICS_ERROR: Record<LyricsError, Key> = { credits: "errCredits", busy: "errBusy", failed: "errGeneric" };
const MAX_BYTES = 500 * 1024 * 1024;
const MAX_SECONDS = 20 * 60 + 30;

function readDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(video.duration);
    video.onerror = () => reject(new Error("video"));
    video.src = url;
  });
}

function CreatePage() {
  const { user, ready } = useAuth();
  const { t } = useSettings();
  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="skeleton h-[520px] w-full max-w-[920px] rounded-[32px]" />
      </div>
    );
  }
  if (!user) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <h1 className="sr-only">{t("newReel")}</h1>
        <SignInCard text={t("createSignIn")} />
      </div>
    );
  }
  return <Composer userId={user.id} />;
}

function Composer({ userId }: { userId: string }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const transcribe = useServerFn(transcribePiece);
  const translate = useServerFn(translatePiece);

  const [mode, setMode] = useState<"link" | "file">("link");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [language, setLanguage] = useState<Lang | null>(null);
  const [level, setLevel] = useState<Level>("B1");
  const [bucket, setBucket] = useState<Bucket>(1);
  const [stage, setStage] = useState<Stage>("wait");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<Key | null>(null);
  const [lines, setLines] = useState<LyricLine[]>([]);
  const [pos, setPos] = useState({ line: -1, spoken: 0 });
  const [editing, setEditing] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [dragging, setDragging] = useState(false);

  const run = useRef(0);
  const picker = useRef<HTMLInputElement | null>(null);
  const preview = useRef<HTMLVideoElement | null>(null);
  const activeRow = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(() => {
    return () => {
      run.current++;
    };
  }, []);
  useEffect(() => {
    activeRow.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [pos.line]);

  const fail = useCallback((key: Key) => {
    setStage("failed");
    setError(key);
  }, []);

  const makeLyrics = useCallback(
    async (blob: Blob, id: number, lang: Lang | null) => {
      const stale = () => run.current !== id;
      setError(null);
      setLines([]);
      setPos({ line: -1, spoken: 0 });
      setStage("audio");
      setProgress(4);
      let chunks: Awaited<ReturnType<typeof extractChunks>>["chunks"];
      try {
        chunks = (await extractChunks(blob)).chunks;
      } catch {
        if (!stale()) fail("errNoSpeech");
        return;
      }
      if (stale()) return;
      setStage("transcribing");
      setProgress(8);

      const results: (TimedWord[] | undefined)[] = chunks.map(() => undefined);
      let next = 0;
      let done = 0;
      let problem: LyricsError | null = null;
      const worker = async () => {
        while (!problem && !stale()) {
          const i = next++;
          const chunk = chunks[i];
          if (!chunk) return;
          const form = new FormData();
          form.append("file", chunk.blob, "piece.wav");
          if (lang) form.append("language", lang);
          let res: Awaited<ReturnType<typeof transcribe>> = { words: [], error: "failed" };
          // A piece that hits a busy moment is retried instead of failing the whole video.
          for (let attempt = 0; attempt < 3 && !stale(); attempt++) {
            try {
              res = await transcribe({ data: form });
            } catch {
              res = { words: [], error: "failed" };
            }
            if (res.error !== "busy" && res.error !== "failed") break;
            await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          }
          if (stale()) return;
          if (res.error) {
            problem = res.error;
            return;
          }
          results[i] = res.words.map((w) => ({ word: w.word, start: w.start + chunk.offset, end: w.end + chunk.offset }));
          done++;
          setProgress(8 + Math.round((70 * done) / chunks.length));
          setLines(buildLines(results.flatMap((r) => r ?? [])));
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (stale()) return;
      if (problem) return fail(LYRICS_ERROR[problem]);

      let built = buildLines(results.flatMap((r) => r ?? []));
      if (built.length === 0) return fail("errNoSpeech");
      const source = lang ?? detectLanguage(built.map((l) => l.t).join(" ")) ?? "en";
      setLanguage(source);
      setLines(built);

      setStage("translating");
      for (let at = 0; at < built.length; at += 30) {
        const part = built.slice(at, at + 30);
        let res: Awaited<ReturnType<typeof translate>>;
        try {
          res = await translate({ data: { source, texts: part.map((l) => l.t.slice(0, 400)) } });
        } catch {
          res = { lines: [], error: "failed" };
        }
        if (stale()) return;
        if (res.error) {
          // The lyrics themselves are fine; the reel just goes out without translations.
          toast.error(t(LYRICS_ERROR[res.error]));
          break;
        }
        const got = res.lines;
        built = built.map((l, i) => {
          const tr = got[i - at];
          return i >= at && i < at + 30 && tr && Object.keys(tr).length > 0 ? { ...l, tr } : l;
        });
        setLines(built);
        setProgress(80 + Math.round((20 * Math.min(built.length, at + 30)) / built.length));
      }
      setProgress(100);
      setStage("done");
    },
    [fail, t, transcribe, translate],
  );

  const takeVideo = useCallback(
    async (blob: Blob, name: string) => {
      const id = ++run.current;
      setLines([]);
      setError(null);
      setEditing(null);
      setFile(null);
      setPreviewUrl(null);
      if (!blob.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm)$/i.test(name)) return fail("errType");
      if (blob.size > MAX_BYTES) return fail("errBig");
      setStage("loading");
      setProgress(2);
      const url = URL.createObjectURL(blob);
      let seconds: number;
      try {
        seconds = await readDuration(url);
      } catch {
        URL.revokeObjectURL(url);
        if (run.current === id) fail("errType");
        return;
      }
      if (run.current !== id) return URL.revokeObjectURL(url);
      if (!Number.isFinite(seconds) || seconds <= 0) {
        URL.revokeObjectURL(url);
        return fail("errType");
      }
      if (seconds > MAX_SECONDS) {
        URL.revokeObjectURL(url);
        return fail("errLong");
      }
      setFile(blob);
      setPreviewUrl(url);
      setDuration(seconds);
      setBucket(bucketFor(seconds));
      await makeLyrics(blob, id, language);
    },
    [fail, language, makeLyrics],
  );

  const loadLink = async (value = link) => {
    const raw = value.trim();
    if (!raw) return;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return fail("errLink");
    }
    const id = ++run.current;
    setError(null);
    setLines([]);
    setFile(null);
    setPreviewUrl(null);
    setStage("loading");
    setProgress(2);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(`/api/fetch-video?url=${encodeURIComponent(url.toString())}`, {
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      });
      if (run.current !== id) return;
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        const code = body.error;
        return fail(code === "site" ? "errSite" : code === "type" ? "errType" : code === "big" ? "errBig" : "errLink");
      }
      const blob = await res.blob();
      if (run.current !== id) return;
      await takeVideo(blob, url.pathname);
    } catch {
      if (run.current === id) fail("errLink");
    }
  };

  const reset = () => {
    run.current++;
    setFile(null);
    setPreviewUrl(null);
    setLines([]);
    setStage("wait");
    setProgress(0);
    setError(null);
    setEditing(null);
    setDuration(0);
    setLink("");
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) void takeVideo(dropped, dropped.name);
  };

  const publish = async () => {
    if (!file || !previewUrl || !language || lines.length === 0 || publishing) return;
    setPublishing(true);
    const id = crypto.randomUUID();
    const ext = file.type.includes("webm") ? "webm" : file.type.includes("quicktime") ? "mov" : "mp4";
    const videoPath = `${userId}/${id}.${ext}`;
    const posterPath = `${userId}/${id}.jpg`;
    const uploaded: string[] = [];
    try {
      const up = await supabase.storage.from("reels").upload(videoPath, file, { contentType: file.type || "video/mp4" });
      if (up.error) throw up.error;
      uploaded.push(videoPath);
      const poster = await capturePoster(previewUrl, Math.min(1, duration / 2)).catch(() => null);
      let hasPoster = false;
      if (poster?.blob) {
        const pu = await supabase.storage.from("reels").upload(posterPath, poster.blob, { contentType: "image/jpeg" });
        if (!pu.error) {
          hasPoster = true;
          uploaded.push(posterPath);
        }
      }
      const { error: insertError } = await supabase.from("reels").insert({
        id,
        author_id: userId,
        language,
        level,
        bucket,
        duration: Math.round(duration * 100) / 100,
        video_path: videoPath,
        poster_path: hasPoster ? posterPath : null,
        orientation: poster && poster.height > poster.width ? "portrait" : "landscape",
        lines: lines as unknown as NonNullable<Json>,
        full_text: lines.map((l) => l.t).join(" "),
      });
      if (insertError) throw insertError;
      toast.success(t("published"));
      void qc.invalidateQueries({ queryKey: ["reels"] });
      void qc.invalidateQueries({ queryKey: ["stats", userId] });
      void navigate({ to: "/reels", search: { reel: id } });
    } catch (e) {
      console.error(e);
      if (uploaded.length > 0) void supabase.storage.from("reels").remove(uploaded);
      toast.error(t("errGeneric"));
      setPublishing(false);
    }
  };

  const busy = stage === "loading" || stage === "audio" || stage === "transcribing" || stage === "translating";
  const canPublish = stage === "done" && !!file && !!language && lines.length > 0 && !publishing;

  return (
    <div className="grid min-h-screen place-items-center px-4 py-8 md:px-8">
      <section className="glass animate-rise w-full max-w-[920px] rounded-[32px] p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-[22px] font-extrabold tracking-tight">{t("newReel")}</h1>
          <button
            type="button"
            onClick={() => (file || stage !== "wait" ? reset() : void navigate({ to: "/" }))}
            aria-label={t("close")}
            className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-soft-strong text-chip hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-7 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <div role="tablist" className="flex w-fit rounded-full border border-line bg-soft p-1">
              {(["link", "file"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className="press h-9 rounded-full px-5 text-[13px] font-semibold text-muted-foreground aria-selected:bg-foreground aria-selected:font-bold aria-selected:text-background"
                >
                  {t(m === "link" ? "pasteLink" : "uploadFile")}
                </button>
              ))}
            </div>

            {mode === "link" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadLink();
                }}
                className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-soft pe-1.5 ps-4 focus-within:border-ring"
              >
                <input
                  type="url"
                  inputMode="url"
                  dir="ltr"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  onPaste={(e) => {
                    // A pasted link starts loading at once, no extra button press.
                    const pasted = e.clipboardData.getData("text").trim();
                    if (!/^https?:\/\/\S+$/i.test(pasted) || busy) return;
                    e.preventDefault();
                    setLink(pasted);
                    void loadLink(pasted);
                  }}
                  placeholder={t("linkPlaceholder")}
                  aria-label={t("pasteLink")}
                  className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-hidden placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  disabled={!link.trim() || busy}
                  aria-label={t("loadLink")}
                  className="btn-primary press h-9 w-9 shrink-0"
                >
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => picker.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              data-drag={dragging}
              className={cn(
                "press flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line bg-soft text-center hover:border-ring data-[drag=true]:border-primary data-[drag=true]:bg-soft-strong",
                mode === "link" ? "h-[120px]" : "h-[184px]",
              )}
            >
              <Upload className="mb-2 h-5 w-5 text-muted-foreground" />
              <span className="text-[13px] font-bold">{t("dropHere")}</span>
              <span className="text-xs text-muted-foreground">{t("dropHint")}</span>
            </button>
            <input
              ref={picker}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.m4v,.webm"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (picked) void takeVideo(picked, picked.name);
              }}
            />

            <div className="grid grid-cols-3 gap-3">
              <Field label={t("language")}>
                <select
                  value={language ?? ""}
                  onChange={(e) => setLanguage(isLang(e.target.value) ? e.target.value : null)}
                  className="field-select"
                >
                  <option value="">{t("autoDetect")}</option>
                  {LANGS.map((l) => (
                    <option key={l} value={l}>
                      {LANG_NAMES[l]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("level")}>
                <select
                  value={level}
                  onChange={(e) => isLevel(e.target.value) && setLevel(e.target.value)}
                  className="field-select"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l === "Beginner" ? t("beginner") : l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("length")}>
                <select
                  value={bucket}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n === 1 || n === 5 || n === 20) setBucket(n);
                  }}
                  className="field-select"
                >
                  {BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {t("min", { n: b })}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="rounded-2xl border border-line bg-soft p-4" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <p className="min-w-0 truncate">
                  <span className="font-extrabold">{t("autoLyrics")}</span>{" "}
                  <span className="text-muted-foreground" data-testid="lyrics-stage">
                    {t(STAGE_KEY[stage])}
                  </span>
                </p>
                {busy || stage === "done" ? (
                  <span className="font-extrabold tabular-nums text-primary">{progress}%</span>
                ) : null}
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-soft-strong">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${stage === "wait" || stage === "failed" ? 0 : progress}%` }}
                />
              </div>
              {error && <p className="mt-3 text-xs font-medium text-destructive">{t(error)}</p>}
              {file && (stage === "failed" || stage === "done") && (
                <button
                  type="button"
                  onClick={() => void makeLyrics(file, ++run.current, language)}
                  className="chip press mt-3"
                >
                  {t(stage === "failed" ? "retry" : "redoLyrics")}
                </button>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="relative h-[180px] overflow-hidden rounded-2xl bg-scrim sm:h-[150px] lg:h-[150px]">
              {previewUrl ? (
                <>
                  <video
                    ref={preview}
                    src={previewUrl}
                    controls
                    playsInline
                    onTimeUpdate={(e) => setPos(locate(lines, e.currentTarget.currentTime))}
                    className="h-full w-full object-contain"
                  />
                  <span className="media-glass pointer-events-none absolute start-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums">
                    {formatTime(duration)}
                  </span>
                </>
              ) : (
                <div className={cn("h-full w-full", stage === "loading" && "skeleton rounded-none")} />
              )}
            </div>

            <div className="mt-5 flex items-baseline justify-between gap-3">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t("lyricsPreview")}</h2>
              {lines.length > 0 && <span className="text-[11px] text-muted-foreground">{t("editLineHint")}</span>}
            </div>
            {lines.length === 0 ? (
              <p className="mt-3 flex-1 text-sm text-muted-foreground">{t("lyricsEmpty")}</p>
            ) : (
              <ol className="no-scrollbar mt-2 flex max-h-[200px] flex-1 flex-col overflow-y-auto" data-testid="lyrics-lines">
                {lines.map((line, i) => {
                  const active = i === pos.line;
                  return (
                    <li key={i} ref={active ? activeRow : undefined} className="flex items-baseline gap-4 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const v = preview.current;
                          if (!v) return;
                          v.currentTime = line.s;
                          void v.play().catch(() => undefined);
                        }}
                        className="press w-10 shrink-0 text-start text-xs tabular-nums text-muted-foreground hover:text-foreground"
                        dir="ltr"
                      >
                        {formatTime(line.s).padStart(5, "0")}
                      </button>
                      {editing === i ? (
                        <input
                          autoFocus
                          defaultValue={line.t}
                          dir="auto"
                          onBlur={(e) => {
                            const text = e.target.value;
                            setLines((old) => old.map((l, k) => (k === i ? retimeLine(l, text) : l)));
                            setEditing(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditing(null);
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-ring bg-soft px-2 py-0.5 text-[15px] font-semibold outline-hidden"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditing(i)}
                          className={cn(
                            "min-w-0 flex-1 text-start text-[15px] font-semibold transition-colors",
                            active ? "text-foreground" : i < pos.line ? "text-foreground/45" : "text-foreground/75",
                          )}
                        >
                          <KaraokeLine line={line} spoken={active ? pos.spoken : i < pos.line ? line.w.length : 0} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="mt-6 flex justify-end">
              <button type="button" onClick={() => void publish()} disabled={!canPublish} className="btn-primary press h-12 px-7 text-sm">
                {publishing ? t("publishing") : t("publish")}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-2 text-xs text-muted-foreground">
      {label}
      <span className="relative block">
        {children}
        <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      </span>
    </label>
  );
}
