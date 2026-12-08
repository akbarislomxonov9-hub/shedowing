import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { fetchProfileByUsername, useActions, useMine, useReels, useStats } from "@/lib/data";
import { useSettings } from "@/lib/settings";
import { Avatar } from "@/components/shell";
import { EmptyState, LoadError, ReelGrid, useAskSignIn } from "@/components/bits";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} — Shadow` },
      { name: "description", content: `Shadowing reels by @${params.username} on Shadow.` },
    ],
  }),
  component: UserPage,
});

function UserPage() {
  const { username } = Route.useParams();
  const { t } = useSettings();
  const { user } = useAuth();
  const person = useQuery({ queryKey: ["profile", username], queryFn: () => fetchProfileByUsername(username) });
  const profile = person.data ?? null;
  const stats = useStats(profile?.id);
  const reels = useReels({ authorId: profile?.id }, !!profile);
  const mine = useMine();
  const actions = useActions();
  const askSignIn = useAskSignIn();

  if (person.isPending) return <div className="skeleton m-8 h-[420px]" />;
  if (person.isError) return <LoadError onRetry={() => void person.refetch()} />;
  if (!profile) {
    return (
      <EmptyState title={t("profileMissing")}>
        <Link to="/" className="chip press">
          {t("home")}
        </Link>
      </EmptyState>
    );
  }
  const following = mine.follows.has(profile.id);
  return (
    <div className="mx-auto max-w-[640px] px-4 py-8 md:py-10">
      <header className="flex items-center gap-8">
        <Avatar url={profile.avatarUrl} name={profile.display_name} className="h-[96px] w-[96px] shrink-0 text-[70px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-[26px] font-extrabold tracking-tight">{profile.display_name}</h1>
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-primary-foreground">
              {profile.level === "Beginner" ? t("beginner") : profile.level}
            </span>
          </div>
          <p className="text-sm text-muted-foreground" dir="ltr">
            @{profile.username}
          </p>
          <p className="mt-3 text-sm">
            <b>{stats.data?.followers ?? 0}</b> <span className="text-muted-foreground">{t("followers")}</span>
            <span className="mx-3 text-muted-foreground">·</span>
            <span className="text-muted-foreground">{t("reelsCount", { n: stats.data?.reelCount ?? 0 })}</span>
          </p>
        </div>
        {user?.id === profile.id ? (
          <Link to="/profile" className="chip press h-10 px-5">
            {t("editProfile")}
          </Link>
        ) : (
          <button
            type="button"
            aria-pressed={following}
            onClick={() => {
              if (!actions.toggleFollow(profile.id, !following)) askSignIn();
            }}
            className={following ? "chip press h-10 px-5" : "btn-primary press h-10 px-6 text-sm"}
          >
            {t(following ? "following" : "follow")}
          </button>
        )}
      </header>
      <div className="mt-8 border-t border-line pt-4">
        {reels.isPending ? (
          <div className="skeleton h-[260px]" />
        ) : reels.isError ? (
          <LoadError onRetry={() => void reels.refetch()} />
        ) : (
          <ReelGrid reels={reels.data ?? []} emptyKey="emptyMine" />
        )}
      </div>
    </div>
  );
}
