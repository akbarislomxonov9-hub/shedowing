"""Free path for adding reels: downloads each item in items.json and times every word with a
speech model that runs on this machine (no AI credits). Run from a scratch folder, then run
finish.ts there to turn the words into lyric lines. Translations are not made here."""
import json, os, re, subprocess, sys, urllib.request
from pathlib import Path
from faster_whisper import WhisperModel

HERE = Path(__file__).parent
UA = "Mozilla/5.0"
items = json.loads((HERE / "items.json").read_text())
os.makedirs("out", exist_ok=True); os.makedirs("work", exist_ok=True)
model = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=6)

def sh(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout

for slug, path, level, title in items:
    done = f"out/{slug}.words.json"
    if os.path.exists(done) or os.path.exists(f"out/{slug}.json"): continue
    try:
        src = f"https://learningenglish.voanews.com{path}"
        html = urllib.request.urlopen(urllib.request.Request(src, headers={"user-agent": UA}), timeout=40).read().decode("utf8", "ignore")
        m = re.search(r"https://voa-video[^\"' &?]+_480p\.mp4", html) or re.search(r"https://voa-video[^\"' &?]+\.mp4", html)
        if not m: print("NO VIDEO", slug, flush=True); continue
        mp4 = f"out/{slug}.mp4"
        if not os.path.exists(mp4):
            sh("curl", "-sL", "-m", "300", "-A", UA, "-o", f"work/{slug}.mp4", m.group(0))
            sh("ffmpeg", "-y", "-v", "error", "-i", f"work/{slug}.mp4", "-c", "copy", "-movflags", "+faststart", mp4)
        probe = json.loads(sh("ffprobe", "-v", "error", "-show_entries", "format=duration:stream=width,height", "-of", "json", mp4))
        duration = float(probe["format"]["duration"])
        v = next((s for s in probe["streams"] if s.get("width")), {})
        sh("ffmpeg", "-y", "-v", "error", "-ss", str(min(8, duration / 3)), "-i", mp4, "-frames:v", "1", "-q:v", "3", f"out/{slug}.jpg")
        segs, _ = model.transcribe(mp4, language="en", word_timestamps=True, vad_filter=True, condition_on_previous_text=False)
        words = [{"word": w.word.strip(), "start": round(w.start, 2), "end": round(w.end, 2)} for s in segs for w in s.words if w.word.strip()]
        json.dump({"slug": slug, "title": title, "source": src, "level": level, "duration": duration,
                   "orientation": "portrait" if v.get("height", 0) > v.get("width", 1) else "landscape", "words": words}, open(done, "w"))
        print("OK", slug, round(duration), "s", len(words), "words", flush=True)
    except Exception as e:
        print("FAIL", slug, str(e)[:300], flush=True)
print("ALL DONE", flush=True)
