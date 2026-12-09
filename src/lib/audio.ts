/** Browser-only: pulls the speech track out of a video and cuts it into short pieces for transcription. */

export type AudioChunk = { blob: Blob; offset: number };

const RATE = 16_000;
const TARGET = 24; // seconds per piece: short pieces come back quickly, so the first lyrics show within seconds
const SEARCH = 6; // look this far back from the target for a quiet moment to cut at

export async function extractChunks(file: Blob): Promise<{ chunks: AudioChunk[]; duration: number }> {
  const Ctor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    void ctx.close();
  }
  const duration = decoded.duration;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(duration * RATE)), RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const mono = (await offline.startRendering()).getChannelData(0);

  const chunks: AudioChunk[] = [];
  let start = 0;
  while (start < mono.length) {
    let end = Math.min(mono.length, start + TARGET * RATE);
    if (end < mono.length) end = quietestPoint(mono, end - SEARCH * RATE, end);
    chunks.push({ blob: toWav(mono.subarray(start, end)), offset: start / RATE });
    start = end;
  }
  return { chunks, duration };
}

function quietestPoint(data: Float32Array, from: number, to: number): number {
  const frame = Math.floor(RATE * 0.2);
  let best = to;
  let bestEnergy = Infinity;
  for (let i = Math.max(0, from); i + frame <= to; i += Math.floor(frame / 2)) {
    let energy = 0;
    for (let k = i; k < i + frame; k += 4) energy += Math.abs(data[k] ?? 0);
    if (energy < bestEnergy) {
      bestEnergy = energy;
      best = i + Math.floor(frame / 2);
    }
  }
  return best;
}

function toWav(samples: Float32Array): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Grabs a cover picture from the video. */
export async function capturePoster(url: string, at: number): Promise<{ blob: Blob | null; width: number; height: number }> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("video"));
  });
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    video.currentTime = at;
  });
  const scale = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  return { blob, width: video.videoWidth, height: video.videoHeight };
}
