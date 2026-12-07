import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isLang, isLevel, type Bucket, type Lang, type Level, type LyricLine } from "./lyrics";
import { useAuth } from "./auth";

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatarUrl: string | null;
  level: Level;
};

export type Reel = {
  id: string;
  author_id: string;
  language: Lang;
  level: Level;
  bucket: Bucket;
  duration: number;
  videoUrl: string;
  posterUrl: string | null;
  orientation: "landscape" | "portrait";
  lines: LyricLine[];
  like_count: number;
  comment_count: number;
  created_at: string;
  author: Profile;
};

export type ReelFilters = {
  lang?: Lang | undefined;
  level?: Level | undefined;
  bucket?: Bucket | undefined;
  q?: string | undefined;
  authorId?: string | undefined;
};

const PROFILE_COLS = "id, username, display_name, avatar_path, level";
const REEL_COLS = `id, author_id, language, level, bucket, duration, video_path, poster_path, orientation, lines, like_count, comment_count, created_at, author:profiles!reels_author_id_fkey(${PROFILE_COLS})`;

/* ---------- file addresses ---------- */

// Signed addresses are reused until shortly before they expire, so a refetch never restarts a playing video.
const signed = new Map<string, { url: string; until: number }>();
const SIGN_SECONDS = 6 * 3600;

export async function resolveUrls(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const need: string[] = [];
  const now = Date.now();
  for (const p of paths) {
    if (!p || out.has(p)) continue;
    if (p.startsWith("/") || p.startsWith("http")) {
      out.set(p, p);
      continue;
    }
    const hit = signed.get(p);
    if (hit && hit.until > now) out.set(p, hit.url);
    else if (!need.includes(p)) need.push(p);
  }
  if (need.length > 0) {
    const { data, error } = await supabase.storage.from("reels").createSignedUrls(need, SIGN_SECONDS);
    if (error) throw error;
    for (const item of data ?? []) {
      if (!item.path || !item.signedUrl) continue;
      signed.set(item.path, { url: item.signedUrl, until: now + (SIGN_SECONDS - 600) * 1000 });
      out.set(item.path, item.signedUrl);
    }
  }
  return out;
}

/* ---------- row mapping ---------- */

type ProfileRow = { id: string; username: string; display_name: string; avatar_path: string | null; level: string };
type ReelRow = {
  id: string;
  author_id: string;
  language: string;
  level: string;
  bucket: number;
  duration: number;
  video_path: string;
  poster_path: string | null;
  orientation: string;
  lines: unknown;
  like_count: number;
  comment_count: number;
  created_at: string;
  author: ProfileRow | null;
};

function toProfile(row: ProfileRow, urls: Map<string, string>): Profile {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    avatarUrl: row.avatar_path ? (urls.get(row.avatar_path) ?? null) : null,
    level: isLevel(row.level) ? row.level : "B1",
  };
}

async function toReels(rows: ReelRow[]): Promise<Reel[]> {
  const urls = await resolveUrls(rows.flatMap((r) => [r.video_path, r.poster_path, r.author?.avatar_path]));
  const out: Reel[] = [];
  for (const r of rows) {
    const videoUrl = urls.get(r.video_path);
    if (!videoUrl || !r.author || !isLang(r.language)) continue;
    out.push({
      id: r.id,
      author_id: r.author_id,
      language: r.language,
      level: isLevel(r.level) ? r.level : "B1",
      bucket: r.bucket === 5 || r.bucket === 20 ? r.bucket : 1,
      duration: Number(r.duration),
      videoUrl,
      posterUrl: r.poster_path ? (urls.get(r.poster_path) ?? null) : null,
      orientation: r.orientation === "portrait" ? "portrait" : "landscape",
      lines: Array.isArray(r.lines) ? (r.lines as LyricLine[]) : [],
      like_count: r.like_count,
      comment_count: r.comment_count,
      created_at: r.created_at,
      author: toProfile(r.author, urls),
    });
  }
  return out;
}

/* ---------- reads ---------- */

export async function fetchReels(f: ReelFilters = {}): Promise<Reel[]> {
  let q = supabase.from("reels").select(REEL_COLS).order("created_at", { ascending: false }).limit(60);
  if (f.lang) q = q.eq("language", f.lang);
  if (f.level) q = q.eq("level", f.level);
  if (f.bucket) q = q.eq("bucket", f.bucket);
  if (f.authorId) q = q.eq("author_id", f.authorId);
  const text = f.q?.trim().replace(/[%_,()]/g, " ");
  if (text) q = q.ilike("full_text", `%${text}%`);
  const { data, error } = await q;
  if (error) throw error;
  let rows = (data ?? []) as unknown as ReelRow[];
  if (text) {
    // Also match reels whose author's name or username contains the words.
    const { data: people } = await supabase
      .from("profiles")
      .select("id")
      .or(`username.ilike.%${text}%,display_name.ilike.%${text}%`)
      .limit(20);
    const ids = (people ?? []).map((p) => p.id);
    if (ids.length > 0) {
      let q2 = supabase.from("reels").select(REEL_COLS).in("author_id", ids).order("created_at", { ascending: false }).limit(60);
      if (f.lang) q2 = q2.eq("language", f.lang);
      if (f.level) q2 = q2.eq("level", f.level);
      if (f.bucket) q2 = q2.eq("bucket", f.bucket);
      const { data: more } = await q2;
      const seen = new Set(rows.map((r) => r.id));
      rows = rows.concat(((more ?? []) as unknown as ReelRow[]).filter((r) => !seen.has(r.id)));
    }
  }
  return toReels(rows);
}

export async function fetchReel(id: string): Promise<Reel | null> {
  const { data, error } = await supabase.from("reels").select(REEL_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return (await toReels([data as unknown as ReelRow]))[0] ?? null;
}

async function fetchMarked(table: "reel_likes" | "reel_saves", userId: string): Promise<Reel[]> {
  const { data, error } = await supabase
    .from(table)
    .select(`created_at, reel:reels(${REEL_COLS})`)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  const rows = ((data ?? []) as unknown as { reel: ReelRow | null }[]).flatMap((d) => (d.reel ? [d.reel] : []));
  return toReels(rows);
}

export async function fetchProfileById(id: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toProfile(data, await resolveUrls([data.avatar_path]));
}

export async function fetchProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).eq("username", username).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toProfile(data, await resolveUrls([data.avatar_path]));
}

/* ---------- hooks: reels ---------- */

export function useReels(filters: ReelFilters, enabled = true) {
  return useQuery({
    queryKey: ["reels", "list", filters],
    queryFn: () => fetchReels(filters),
    enabled,
    staleTime: 60_000,
  });
}

export function useReel(id: string | undefined) {
  return useQuery({
    queryKey: ["reels", "one", id],
    queryFn: async () => {
      const reel = id ? await fetchReel(id) : null;
      return reel ? [reel] : [];
    },
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useMarkedReels(kind: "liked" | "saved", enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["reels", kind, user?.id],
    queryFn: () => (user ? fetchMarked(kind === "liked" ? "reel_likes" : "reel_saves", user.id) : []),
    enabled: !!user && enabled,
  });
}

function patchReels(qc: QueryClient, id: string, patch: (r: Reel) => Reel) {
  qc.setQueriesData<Reel[]>({ queryKey: ["reels"] }, (old) =>
    Array.isArray(old) ? old.map((r) => (r.id === id ? patch(r) : r)) : old,
  );
}

/* ---------- hooks: my likes, saves, follows ---------- */

function useMySet(key: "likes" | "saves" | "follows") {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", key, user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return [] as string[];
      if (key === "follows") {
        const { data, error } = await supabase.from("follows").select("following_id").eq("follower_id", user.id);
        if (error) throw error;
        return (data ?? []).map((d) => d.following_id);
      }
      const { data, error } = await supabase
        .from(key === "likes" ? "reel_likes" : "reel_saves")
        .select("reel_id")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []).map((d) => d.reel_id);
    },
  });
}

export function useMine() {
  const likes = useMySet("likes").data;
  const saves = useMySet("saves").data;
  const follows = useMySet("follows").data;
  return useMemo(
    () => ({ likes: new Set(likes ?? []), saves: new Set(saves ?? []), follows: new Set(follows ?? []) }),
    [likes, saves, follows],
  );
}

/** Like, save and follow. Each returns false when nobody is signed in, so the caller can ask for sign-in. */
export function useActions() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const uid = user?.id;

  const setLocal = (key: "likes" | "saves" | "follows", id: string, on: boolean) => {
    qc.setQueryData<string[]>(["me", key, uid], (old) => {
      const list = (old ?? []).filter((x) => x !== id);
      return on ? [...list, id] : list;
    });
  };

  const like = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      if (!uid) throw new Error("signed out");
      const res = on
        ? await supabase.from("reel_likes").insert({ user_id: uid, reel_id: id })
        : await supabase.from("reel_likes").delete().eq("user_id", uid).eq("reel_id", id);
      if (res.error && res.error.code !== "23505") throw res.error;
    },
    onMutate: ({ id, on }) => {
      setLocal("likes", id, on);
      patchReels(qc, id, (r) => ({ ...r, like_count: Math.max(0, r.like_count + (on ? 1 : -1)) }));
    },
    onError: (_e, { id, on }) => {
      setLocal("likes", id, !on);
      patchReels(qc, id, (r) => ({ ...r, like_count: Math.max(0, r.like_count + (on ? -1 : 1)) }));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["reels", "liked"] }),
  });

  const save = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      if (!uid) throw new Error("signed out");
      const res = on
        ? await supabase.from("reel_saves").insert({ user_id: uid, reel_id: id })
        : await supabase.from("reel_saves").delete().eq("user_id", uid).eq("reel_id", id);
      if (res.error && res.error.code !== "23505") throw res.error;
    },
    onMutate: ({ id, on }) => setLocal("saves", id, on),
    onError: (_e, { id, on }) => setLocal("saves", id, !on),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["reels", "saved"] }),
  });

  const follow = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      if (!uid) throw new Error("signed out");
      const res = on
        ? await supabase.from("follows").insert({ follower_id: uid, following_id: id })
        : await supabase.from("follows").delete().eq("follower_id", uid).eq("following_id", id);
      if (res.error && res.error.code !== "23505") throw res.error;
    },
    onMutate: ({ id, on }) => setLocal("follows", id, on),
    onError: (_e, { id, on }) => setLocal("follows", id, !on),
    onSettled: (_d, _e, { id }) => void qc.invalidateQueries({ queryKey: ["stats", id] }),
  });

  return {
    signedIn: !!uid,
    toggleLike: (id: string, on: boolean) => (uid ? (like.mutate({ id, on }), true) : false),
    toggleSave: (id: string, on: boolean) => (uid ? (save.mutate({ id, on }), true) : false),
    toggleFollow: (id: string, on: boolean) => (uid ? (follow.mutate({ id, on }), true) : false),
  };
}

/* ---------- practice, streak ---------- */

export type Stats = { streak: number; practised: number; followers: number; reelCount: number };

export function useStats(userId: string | undefined) {
  return useQuery({
    queryKey: ["stats", userId],
    enabled: !!userId,
    queryFn: async (): Promise<Stats> => {
      const { data, error } = await supabase.rpc("profile_stats", { _user: userId ?? "" });
      if (error) throw error;
      const row = data?.[0];
      return {
        streak: row?.streak ?? 0,
        practised: row?.practised ?? 0,
        followers: row?.followers ?? 0,
        reelCount: row?.reel_count ?? 0,
      };
    },
  });
}

/** Seconds practised on each of the last seven days, oldest first; the last entry is today. */
export function useWeek() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "week", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const days: string[] = [];
      for (let i = 6; i >= 0; i--) days.push(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
      const { data, error } = await supabase
        .from("practice_sessions")
        .select("day, seconds")
        .eq("user_id", user?.id ?? "")
        .gte("day", days[0] ?? "");
      if (error) throw error;
      return days.map((d) => (data ?? []).filter((r) => r.day === d).reduce((n, r) => n + r.seconds, 0));
    },
  });
}

export async function addPractice(reelId: string, seconds: number) {
  const whole = Math.round(seconds);
  if (whole <= 0) return;
  await supabase.rpc("add_practice", { _reel: reelId, _seconds: whole });
}

/* ---------- comments ---------- */

export type Comment = { id: string; body: string; created_at: string; user: Profile };

export function useComments(reelId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["comments", reelId],
    enabled,
    queryFn: async (): Promise<Comment[]> => {
      const { data, error } = await supabase
        .from("comments")
        .select(`id, body, created_at, user:profiles!comments_user_id_fkey(${PROFILE_COLS})`)
        .eq("reel_id", reelId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      const rows = (data ?? []) as unknown as { id: string; body: string; created_at: string; user: ProfileRow | null }[];
      const urls = await resolveUrls(rows.map((r) => r.user?.avatar_path));
      return rows.flatMap((r) =>
        r.user ? [{ id: r.id, body: r.body, created_at: r.created_at, user: toProfile(r.user, urls) }] : [],
      );
    },
  });
}

export function useCommentActions(reelId: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: async (body: string) => {
      if (!user) throw new Error("signed out");
      const { error } = await supabase.from("comments").insert({ reel_id: reelId, user_id: user.id, body });
      if (error) throw error;
    },
    onSuccess: () => {
      patchReels(qc, reelId, (r) => ({ ...r, comment_count: r.comment_count + 1 }));
      void qc.invalidateQueries({ queryKey: ["comments", reelId] });
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      patchReels(qc, reelId, (r) => ({ ...r, comment_count: Math.max(0, r.comment_count - 1) }));
      void qc.invalidateQueries({ queryKey: ["comments", reelId] });
    },
  });
  return { add, remove };
}

/* ---------- notifications ---------- */

export type Notice = {
  id: string;
  type: "like" | "comment" | "follow";
  read: boolean;
  created_at: string;
  reel_id: string | null;
  posterUrl: string | null;
  actor: Profile;
};

export function useNotifications() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", "notifications", user?.id],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async (): Promise<Notice[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select(
          `id, type, read, created_at, reel_id, actor:profiles!notifications_actor_id_fkey(${PROFILE_COLS}), reel:reels(poster_path)`,
        )
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      const rows = (data ?? []) as unknown as {
        id: string;
        type: string;
        read: boolean;
        created_at: string;
        reel_id: string | null;
        actor: ProfileRow | null;
        reel: { poster_path: string | null } | null;
      }[];
      const urls = await resolveUrls(rows.flatMap((r) => [r.actor?.avatar_path, r.reel?.poster_path]));
      return rows.flatMap((r) =>
        r.actor
          ? [
              {
                id: r.id,
                type: r.type === "comment" || r.type === "follow" ? r.type : ("like" as const),
                read: r.read,
                created_at: r.created_at,
                reel_id: r.reel_id,
                posterUrl: r.reel?.poster_path ? (urls.get(r.reel.poster_path) ?? null) : null,
                actor: toProfile(r.actor, urls),
              },
            ]
          : [],
      );
    },
  });
}

export async function markNotificationsRead(userId: string) {
  await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
}
