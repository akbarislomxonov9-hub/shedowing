// Turns the word timings written by local.py (out/<slug>.words.json) into lyric lines (out/<slug>.json).
import { readdirSync, readFileSync, writeFileSync } from "fs";
import { buildLines, bucketFor, type TimedWord } from "../../src/lib/lyrics";

for (const f of readdirSync("out").filter((n) => n.endsWith(".words.json"))) {
  const { words, ...meta } = JSON.parse(readFileSync(`out/${f}`, "utf8")) as { words: TimedWord[]; duration: number; slug: string };
  const lines = buildLines(words);
  writeFileSync(`out/${meta.slug}.json`, JSON.stringify({ ...meta, bucket: bucketFor(meta.duration), lines, full_text: lines.map((l) => l.t).join(" ") }));
  console.log(meta.slug, lines.length, "lines");
}
