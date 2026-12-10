import { $ } from "bun";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { buildLines, bucketFor, type TimedWord } from "../../src/lib/lyrics";
import { transcribeChunk, translateLines } from "./lyrics.server";

const ITEMS: [string, string, string, string][] = [
  ["eim-clean-slate", "/a/7907558.html", "B1", "English in a Minute: A Clean Slate"],
  ["eim-no-brainer", "/a/7967134.html", "A3", "English in a Minute: No Brainer"],
  ["eim-hold-horses", "/a/7983330.html", "B1", "English in a Minute: Hold Your Horses"],
  ["eim-on-the-ball", "/a/7990719.html", "B2", "English in a Minute: On the Ball"],
  ["nw-brain-rot", "/a/7907071.html", "B3", "News Words: Brain Rot"],
  ["nw-illusion", "/a/8007357.html", "C1", "News Words: Illusion"],
  ["nw-triumph", "/a/7955943.html", "B3", "News Words: Triumph"],
  ["lle-welcome", "/a/lets-learn-english-lesson-one/3111026.html", "Beginner", "Let's Learn English Lesson 1: Welcome!"],
  ["lle-who-are-you", "/a/6654462.html", "A1", "Lesson 1: Who Are You?"],
  ["lle2-budget-cuts", "/a/lets-learn-english-level-2-lesson1/3960391.html", "A2", "Let's Learn English Level 2 Lesson 1: Budget Cuts"],
  ["eg-population", "/a/7979347.html", "B2", "Everyday Grammar: Population"],
  ["eg-ramen", "/a/8008342.html", "B1", "Everyday Grammar: Ramen"],
  ["eg-goodbye", "/a/7979348.html", "A3", "Everyday Grammar: Goodbye in Formal Conversations"],
  ["htp-pauses", "/a/8005248.html", "C1", "How to Pronounce: Studying pauses and connections"],
  ["htp-clapping", "/a/7971268.html", "B2", "How to Pronounce: Clapping and Syllable Stress"],
  ["htp-agi", "/a/8005241.html", "C2", "How to Pronounce: Artificial General Intelligence"],
];
const UA = "Mozilla/5.0";
async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let k = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (k < items.length) { const i = k++; out[i] = await fn(items[i]!, i); } }));
  return out;
}
async function retry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  for (let a = 0; ; a++) {
    try { return await fn(); } catch (e) { if (a >= 4) throw e; console.log("retry", label, String(e).slice(0, 120)); await Bun.sleep(4000 * (a + 1)); }
  }
}
async function one([slug, path, level, title]: [string, string, string, string]) {
  const done = `out/${slug}.json`;
  if (existsSync(done)) return;
  const html = await (await fetch(`https://learningenglish.voanews.com${path}`, { headers: { "user-agent": UA } })).text();
  const url = html.match(/https:\/\/voa-video[^"' &?]+_480p\.mp4/)?.[0] ?? html.match(/https:\/\/voa-video[^"' &?]+\.mp4/)?.[0];
  if (!url) { console.log("NO VIDEO", slug); return; }
  const dir = `work/${slug}`; mkdirSync(dir, { recursive: true });
  const mp4 = `out/${slug}.mp4`;
  if (!existsSync(mp4)) {
    await $`curl -sL -m 300 -A ${UA} -o ${dir}/src.mp4 ${url}`;
    await $`ffmpeg -y -v error -i ${dir}/src.mp4 -c copy -movflags +faststart ${mp4}`;
  }
  const probe = (await $`ffprobe -v error -show_entries format=duration:stream=width,height -of json ${mp4}`.json()) as { format: { duration: string }; streams: { width?: number; height?: number }[] };
  const duration = Number(probe.format.duration);
  const v = probe.streams.find((s) => s.width);
  await $`ffmpeg -y -v error -ss ${Math.min(8, duration / 3)} -i ${mp4} -frames:v 1 -q:v 3 out/${slug}.jpg`;
  const sil = await $`ffmpeg -v info -i ${mp4} -af silencedetect=noise=-32dB:d=0.25 -f null - 2>&1`.text();
  const mids: number[] = [];
  const re = /silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g;
  for (let m; (m = re.exec(sil)); ) mids.push(Number(m[1]) - Number(m[2]) / 2);
  const cuts = [0];
  while (duration - cuts[cuts.length - 1]! > 28) {
    const s = cuts[cuts.length - 1]!;
    const c = mids.filter((x) => x > s + 14 && x < s + 28).sort((a, b) => Math.abs(a - s - 24) - Math.abs(b - s - 24))[0];
    cuts.push(c ?? s + 24);
  }
  const words: TimedWord[] = (await pool(cuts, 3, async (s, i) => {
    const e = cuts[i + 1] ?? duration;
    const wav = `${dir}/c${i}.wav`;
    await $`ffmpeg -y -v error -ss ${s} -t ${e - s} -i ${mp4} -vn -ac 1 -ar 16000 ${wav}`;
    const ws = await retry(() => transcribeChunk(new File([readFileSync(wav)], "piece.wav", { type: "audio/wav" }), "en"), `${slug} c${i}`);
    return ws.filter((w) => w.start < e - s + 0.5).map((w) => ({ word: w.word, start: w.start + s, end: Math.min(w.end + s, e) }));
  })).flat();
  const lines = buildLines(words);
  for (let i = 0; i < lines.length; i += 30) {
    const part = lines.slice(i, i + 30);
    const tr = await retry(() => translateLines(part.map((l) => l.t), "en"), `${slug} tr${i}`);
    part.forEach((l, k) => { if (tr[k] && Object.keys(tr[k]!).length) l.tr = tr[k]!; });
  }
  writeFileSync(done, JSON.stringify({ slug, title, source: `https://learningenglish.voanews.com${path}`, level, duration, bucket: bucketFor(duration), orientation: (v?.height ?? 0) > (v?.width ?? 1) ? "portrait" : "landscape", lines, full_text: lines.map((l) => l.t).join(" ") }));
  console.log("OK", slug, duration.toFixed(0), "s", lines.length, "lines", words.length, "words");
}
for (const it of ITEMS) { try { await one(it); } catch (e) { console.log("FAIL", it[0], String(e).slice(0, 300)); } }
console.log("ALL DONE");
