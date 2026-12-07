export const LANGS = ["en", "uz", "ru", "ar", "ko"] as const;
export type Lang = (typeof LANGS)[number];
export const LEVELS = ["Beginner", "A1", "A2", "A3", "B1", "B2", "B3", "C1", "C2", "C3"] as const;
export type Level = (typeof LEVELS)[number];
export const BUCKETS = [1, 5, 20] as const;
export type Bucket = (typeof BUCKETS)[number];

export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  uz: "Oʻzbekcha",
  ru: "Русский",
  ar: "العربية",
  ko: "한국어",
};

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}
export function isLevel(v: unknown): v is Level {
  return typeof v === "string" && (LEVELS as readonly string[]).includes(v);
}

/** One lyric line: start, end, text, a [start, end] pair for each space-separated word, translations. */
export type LyricLine = {
  s: number;
  e: number;
  t: string;
  w: [number, number][];
  tr?: Partial<Record<Lang, string>>;
};
export type TimedWord = { word: string; start: number; end: number };

const SENTENCE_END = /[.!?。؟…]["'”’)]?$/;
const SOFT_BREAK = /[,;:،—–]$/;

/** Groups word timings into short lines that are easy to shadow. */
export function buildLines(words: TimedWord[]): LyricLine[] {
  const lines: LyricLine[] = [];
  let cur: TimedWord[] = [];
  const flush = () => {
    const first = cur[0];
    const last = cur[cur.length - 1];
    if (!first || !last) return;
    lines.push({
      s: round(first.start),
      e: round(Math.max(last.end, first.start + 0.1)),
      t: cur.map((w) => w.word).join(" "),
      w: cur.map((w) => [round(w.start), round(Math.max(w.end, w.start + 0.05))]),
    });
    cur = [];
  };
  words.forEach((raw, i) => {
    const parts = raw.word.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return;
    const step = (raw.end - raw.start) / parts.length;
    parts.forEach((p, k) => {
      cur.push({ word: p, start: raw.start + step * k, end: raw.start + step * (k + 1) });
    });
    const next = words[i + 1];
    const chars = cur.reduce((n, w) => n + w.word.length + 1, 0);
    const gap = next ? next.start - raw.end : 0;
    const last = parts[parts.length - 1] ?? "";
    if (
      !next ||
      SENTENCE_END.test(last) ||
      gap > 0.8 ||
      (chars >= 44 && SOFT_BREAK.test(last)) ||
      chars >= 64 ||
      cur.length >= 12
    ) {
      flush();
    }
  });
  flush();
  return lines;
}

/** Keeps a line's time span when its text is edited, spreading the words by their length. */
export function retimeLine(line: LyricLine, text: string): LyricLine {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return line;
  if (words.length === line.w.length) return { ...line, t: words.join(" ") };
  const total = words.reduce((n, w) => n + w.length + 1, 0);
  const span = line.e - line.s;
  let acc = 0;
  const w: [number, number][] = words.map((word) => {
    const start = line.s + (acc / total) * span;
    acc += word.length + 1;
    return [round(start), round(line.s + (acc / total) * span)];
  });
  return { s: line.s, e: line.e, t: words.join(" "), w };
}

/** Which line is active at time t, and how many of its words have been spoken. */
export function locate(lines: LyricLine[], t: number): { line: number; spoken: number } {
  let line = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l && l.s <= t + 0.05) line = i;
    else break;
  }
  if (line < 0) return { line: 0, spoken: 0 };
  const l = lines[line];
  if (!l) return { line: 0, spoken: 0 };
  let spoken = 0;
  for (const pair of l.w) {
    if (pair[0] <= t) spoken++;
    else break;
  }
  return { line, spoken };
}

/** Guesses the spoken language from the writing system and common words. */
export function detectLanguage(text: string): Lang | null {
  const count = (re: RegExp) => (text.match(re) ?? []).length;
  const hangul = count(/[\uac00-\ud7af]/g);
  const arabic = count(/[\u0600-\u06ff]/g);
  const cyr = count(/[\u0400-\u04ff]/g);
  const latin = count(/[a-zA-Z]/g);
  const max = Math.max(hangul, arabic, cyr, latin);
  if (max === 0) return null;
  if (max === hangul) return "ko";
  if (max === arabic) return "ar";
  if (max === cyr) return /[ўқғҳ]/i.test(text) ? "uz" : "ru";
  const lower = ` ${text.toLowerCase()} `;
  const uz = count(/[og][ʻ‘’']/g);
  const uzWords = [" va ", " men ", " bu ", " bilan ", " uchun ", " emas ", " juda ", " ham ", " siz ", " yaxshi ", " kerak ", " bor "];
  const enWords = [" the ", " and ", " is ", " you ", " to ", " of ", " it ", " in ", " that ", " i ", " a ", " my "];
  const hits = (list: string[]) => list.reduce((n, w) => n + (lower.split(w).length - 1), 0);
  return hits(uzWords) + uz * 2 > hits(enWords) ? "uz" : "en";
}

export function bucketFor(seconds: number): Bucket {
  if (seconds <= 90) return 1;
  if (seconds <= 600) return 5;
  return 20;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${k >= 10 ? k.toFixed(1).replace(/\.0$/, "") : k.toFixed(1).replace(/\.0$/, "")}k`;
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}
