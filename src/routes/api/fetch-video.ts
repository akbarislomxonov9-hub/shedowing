import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

const MAX_BYTES = 500 * 1024 * 1024;
// These sites only play video inside their own players and hand out no video file.
const PLAYER_ONLY = ["youtube.com", "youtu.be", "instagram.com", "tiktok.com", "facebook.com", "fb.watch", "x.com", "twitter.com", "vimeo.com", "t.me"];

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

function safeUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (host === "localhost" || !host.includes(".") || host.endsWith(".local") || host.endsWith(".internal")) return null;
    if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null;
    return url;
  } catch {
    return null;
  }
}

/** Fetches a video file from a link on behalf of a signed-in creator, so the browser can read it. */
export const Route = createFileRoute("/api/fetch-video")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const base = process.env["SUPABASE_URL"];
        if (!token || !key || !base) return fail("auth", 401);
        const supabase = createClient(base, key, { auth: { persistSession: false, autoRefreshToken: false } });
        const { data: auth } = await supabase.auth.getUser(token);
        if (!auth.user) return fail("auth", 401);

        let url = safeUrl(new URL(request.url).searchParams.get("url") ?? "");
        if (!url) return fail("link", 400);
        let upstream: Response | null = null;
        for (let hop = 0; hop < 4 && url; hop++) {
          const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, "");
          if (PLAYER_ONLY.some((d) => host === d || host.endsWith(`.${d}`))) return fail("site", 422);
          let res: Response;
          try {
            res = await fetch(url, { redirect: "manual", headers: { accept: "video/*,audio/*;q=0.8" } });
          } catch {
            return fail("link", 502);
          }
          if (res.status >= 300 && res.status < 400) {
            const next = res.headers.get("location");
            url = next ? safeUrl(new URL(next, url).toString()) : null;
            continue;
          }
          upstream = res;
          break;
        }
        if (!upstream || !upstream.ok || !upstream.body) return fail("link", 502);
        const type = (upstream.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
        const looksLikeVideo = /\.(mp4|mov|m4v|webm)$/i.test(url?.pathname ?? "");
        if (!type.startsWith("video/") && !(type === "application/octet-stream" && looksLikeVideo)) {
          return fail(type.startsWith("text/html") ? "site" : "type", 422);
        }
        const length = Number(upstream.headers.get("content-length") ?? "0");
        if (length > MAX_BYTES) return fail("big", 413);
        const headers = new Headers({
          "content-type": type.startsWith("video/") ? type : "video/mp4",
          "cache-control": "private, no-store",
        });
        if (length > 0) headers.set("content-length", String(length));
        return new Response(upstream.body, { headers });
      },
    },
  },
});
