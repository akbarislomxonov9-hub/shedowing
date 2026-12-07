import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { markNotificationsRead, useNotifications } from "@/lib/data";
import { useSettings } from "@/lib/settings";
import { Avatar } from "@/components/shell";
import { EmptyState, LoadError, SignInCard } from "@/components/bits";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Shadow" },
      { name: "description", content: "Likes, comments and new followers on your shadowing reels." },
      { property: "og:title", content: "Notifications — Shadow" },
      { property: "og:description", content: "Likes, comments and new followers on your shadowing reels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotificationsPage,
});

function ago(iso: string, lang: string) {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

function NotificationsPage() {
  const { user, ready } = useAuth();
  const { settings, t } = useSettings();
  const notices = useNotifications();
  const qc = useQueryClient();
  const hasUnread = useMemo(() => (notices.data ?? []).some((n) => !n.read), [notices.data]);

  // Opening the page counts as having seen everything; the red dot clears.
  useEffect(() => {
    if (!user || !hasUnread) return;
    const timer = setTimeout(() => {
      void markNotificationsRead(user.id).then(() => qc.invalidateQueries({ queryKey: ["me", "notifications"] }));
    }, 1200);
    return () => clearTimeout(timer);
  }, [user, hasUnread, qc]);

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5 px-4 py-8 md:px-8">
      <h1 className="text-[28px] font-extrabold tracking-tight">{t("notifications")}</h1>
      {!ready ? (
        <div className="skeleton h-20" />
      ) : !user ? (
        <SignInCard text={t("notifsSignIn")} className="mt-6" />
      ) : notices.isPending ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[68px]" />
          ))}
        </div>
      ) : notices.isError ? (
        <LoadError onRetry={() => void notices.refetch()} />
      ) : notices.data.length === 0 ? (
        <div className="glass rounded-[28px]">
          <EmptyState title={t("noNotifs")} hint={t("noNotifsHint")} />
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {notices.data.map((n, i) => (
            <li
              key={n.id}
              className="glass animate-rise flex items-center gap-3 rounded-[20px] p-3"
              style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
            >
              <Link to="/u/$username" params={{ username: n.actor.username }} className="press shrink-0">
                <Avatar url={n.actor.avatarUrl} name={n.actor.display_name} className="h-11 w-11 text-[30px]" />
              </Link>
              <p className="min-w-0 flex-1 text-sm">
                <Link to="/u/$username" params={{ username: n.actor.username }} className="font-bold hover:underline">
                  {n.actor.username}
                </Link>{" "}
                {t(n.type === "like" ? "nLike" : n.type === "comment" ? "nComment" : "nFollow")}
                <span className="block text-xs text-muted-foreground">{ago(n.created_at, settings.uiLang)}</span>
              </p>
              {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
              {n.reel_id && n.posterUrl && (
                <Link to="/reels" search={{ reel: n.reel_id }} className="press shrink-0">
                  <img src={n.posterUrl} alt="" loading="lazy" className="h-12 w-9 rounded-md object-cover" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
