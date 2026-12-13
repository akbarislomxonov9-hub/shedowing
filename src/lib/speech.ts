/** A line counts as said once this share of its words was heard in order. */
export const PASS_SCORE = 0.7;

export function speechWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'\s]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

/** Long words may be off by one letter: recognisers often drop an ending. */
function close(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Compares what the microphone heard with the line the learner had to say. Words must come in
 * the line's order; `said` has one flag per space-separated word of the line.
 */
export function scoreSpeech(expected: string, heard: string): { said: boolean[]; score: number } {
  const shown = expected.trim().split(/\s+/).filter(Boolean);
  const want = shown.map((w) => speechWords(w).join(""));
  const got = speechWords(heard);
  const n = want.length;
  const m = got.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const hit = (i: number, j: number) => close(want[i] ?? "", got[j] ?? "");
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const row = dp[i];
      if (!row) continue;
      row[j] = hit(i, j) ? (dp[i + 1]?.[j + 1] ?? 0) + 1 : Math.max(dp[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const said = new Array<boolean>(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (hit(i, j) && (dp[i]?.[j] ?? 0) === (dp[i + 1]?.[j + 1] ?? 0) + 1) {
      said[i] = true;
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) i++;
    else j++;
  }
  // Marks with no letters ("—") are never spoken, so they do not count against the learner.
  const real = want.filter(Boolean).length;
  const ok = said.filter(Boolean).length;
  return { said, score: real === 0 ? 1 : ok / real };
}

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const C = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  return typeof C === "function" ? (C as new () => Recognition) : null;
}

/** Whether this browser can turn the learner's voice into words. */
export function canHear(): boolean {
  return recognitionClass() !== null;
}

/** Listens to the microphone for English and reports everything heard so far. Returns a stop function. */
export function listen(onText: (text: string) => void, onBlocked: () => void): () => void {
  const C = recognitionClass();
  if (!C) return () => undefined;
  let stopped = false;
  let rec: Recognition | null = null;
  let before = "";
  let current = "";
  const start = () => {
    rec = new C();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      current = Array.from(e.results, (r) => r[0]?.transcript ?? "").join(" ");
      onText(`${before} ${current}`);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        stopped = true;
        onBlocked();
      }
    };
    // Phones end a session after a short silence; keep listening until the turn is over.
    rec.onend = () => {
      if (stopped) return;
      before = `${before} ${current}`;
      current = "";
      try {
        start();
      } catch {
        /* the browser refused a restart; the turn ends on its timer */
      }
    };
    rec.start();
  };
  try {
    start();
  } catch {
    onBlocked();
  }
  return () => {
    stopped = true;
    try {
      rec?.abort();
    } catch {
      /* already stopped */
    }
  };
}
