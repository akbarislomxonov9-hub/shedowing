import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ChevronRight, LogOut, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useMarkedReels, useReels, useStats, type Profile, type Reel } from "@/lib/data";
import { LEVELS, isLevel, type Level } from "@/lib/lyrics";
import { GOALS, SPEEDS, useSettings, type Highlight } from "@/lib/settings";
import { Avatar } from "@/components/shell";
import { LoadError, ReelGrid, SignInCard } from "@/components/bits";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Tab = "mine" | "liked" | "saved";

export const Route = createFileRoute("/profile")({
  validateSearch: (s: Record<string, unknown>): { tab?: "liked" | "saved" } =>
    s["tab"] === "liked" || s["tab"] === "saved" ? { tab: s["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Profile and settings — Shadow" },
      { name: "description", content: "Your streak, your reels, and how Shadow looks and plays for you." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, profile, ready } = useAuth();
  const { t } = useSettings();
  return (
    <div className="flex flex-col gap-10 px-4 py-8 md:px-12 md:py-10 xl:flex-row xl:gap-12 xl:pe-8">
      <div className="min-w-0 flex-1 xl:max-w-[592px]">
        {!ready || (user && !profile) ? (
          <div className="skeleton h-[420px]" />
        ) : user && profile ? (
          <Mine profile={profile} />
        ) : (
          <>
            <h1 className="sr-only">{t("profile")}</h1>
            <SignInCard text={t("profileSignIn")} className="mt-10" />
          </>
        )}
      </div>
      <SettingsCard />
    </div>
  );
}

function Mine({ profile }: { profile: Profile }) {
  const { t } = useSettings();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const stats = useStats(profile.id);
  const mine = useReels({ authorId: profile.id });
  // Visitors can no longer publish, so "My reels" shows only for people who already have some.
  const hasMine = (mine.data?.length ?? 0) > 0;
  const tab: Tab = search.tab ?? (hasMine || mine.isPending ? "mine" : "liked");
  const liked = useMarkedReels("liked", tab === "liked");
  const saved = useMarkedReels("saved", tab === "saved");
  const shown = tab === "mine" ? mine : tab === "liked" ? liked : saved;
  const [editing, setEditing] = useState(false);

  const remove = async (reel: Reel) => {
    if (!window.confirm(t("deleteConfirm"))) return;
    const { data: row } = await supabase.from("reels").select("video_path, poster_path").eq("id", reel.id).maybeSingle();
    const { error } = await supabase.from("reels").delete().eq("id", reel.id);
    if (error) return void toast.error(t("errGeneric"));
    const files = [row?.video_path, row?.poster_path].filter((p): p is string => !!p && !p.startsWith("/") && !p.startsWith("http"));
    if (files.length > 0) void supabase.storage.from("reels").remove(files);
    void qc.invalidateQueries({ queryKey: ["reels"] });
    void qc.invalidateQueries({ queryKey: ["stats", profile.id] });
  };

  const TABS: { id: Tab; label: string }[] = [
    ...(hasMine ? [{ id: "mine" as const, label: t("myReels") }] : []),
    { id: "liked", label: t("liked") },
    { id: "saved", label: t("savedTab") },
  ];

  return (
    <>
      <header className="flex items-center gap-8">
        <span className="shrink-0 rounded-full p-[3px]" style={{ background: "linear-gradient(135deg, var(--primary), var(--hl-amber))" }}>
          <Avatar url={profile.avatarUrl} name={profile.display_name} className="h-[114px] w-[114px] border-4 border-background text-[80px]" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-[28px] font-extrabold tracking-tight">{profile.display_name}</h1>
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-primary-foreground">
              {profile.level === "Beginner" ? t("beginner") : profile.level}
            </span>
            <button type="button" onClick={() => setEditing(true)} aria-label={t("editProfile")} className="press grid h-8 w-8 place-items-center rounded-full bg-soft text-chip hover:text-foreground">
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={t("signOut")}
              onClick={() => void supabase.auth.signOut().then(() => navigate({ to: "/" }))}
              className="press grid h-8 w-8 place-items-center rounded-full bg-soft text-chip hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
            </button>
          </div>
          <dl className="mt-4 flex gap-10">
            <div>
              <dd className="flex items-center gap-2 text-[22px] font-extrabold">
                {stats.data?.streak ?? 0}
                <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
              </dd>
              <dt className="mt-1 text-xs text-muted-foreground">{t("dayStreak")}</dt>
            </div>
            <div>
              <dd className="text-[22px] font-extrabold">{stats.data?.practised ?? 0}</dd>
              <dt className="mt-1 text-xs text-muted-foreground">{t("reelsPractised")}</dt>
            </div>
          </dl>
        </div>
      </header>

      <nav className="mt-10 flex gap-10 border-t border-line" aria-label={t("profile")}>
        {TABS.map((x) => (
          <Link
            key={x.id}
            to="/profile"
            search={x.id === "mine" ? {} : { tab: x.id }}
            replace
            aria-current={tab === x.id ? "page" : undefined}
            className="-mt-px border-t-2 border-transparent pt-4 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
          >
            {x.label}
          </Link>
        ))}
      </nav>
      <div className="mt-4">
        {shown.isPending ? (
          <div className="skeleton h-[260px]" />
        ) : shown.isError ? (
          <LoadError onRetry={() => void shown.refetch()} />
        ) : (
          <ReelGrid
            reels={shown.data ?? []}
            emptyKey={tab === "mine" ? "emptyMine" : tab === "liked" ? "emptyLiked" : "emptySaved"}
            onDelete={tab === "mine" ? (r) => void remove(r) : undefined}
          />
        )}
      </div>
      {editing && <EditProfile profile={profile} onClose={() => setEditing(false)} />}
    </>
  );
}

function EditProfile({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const { t } = useSettings();
  const qc = useQueryClient();
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [level, setLevel] = useState<Level>(profile.level);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    let avatar_path: string | undefined;
    if (photo) {
      const path = `${profile.id}/avatar-${Date.now()}`;
      const up = await supabase.storage.from("reels").upload(path, photo, { contentType: photo.type || "image/jpeg" });
      if (!up.error) avatar_path = path;
    }
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: name.trim(), username: username.trim().toLowerCase(), level, ...(avatar_path ? { avatar_path } : {}) })
      .eq("id", profile.id);
    setSaving(false);
    if (error) return void toast.error(t(error.code === "23505" || error.code === "23514" ? "usernameTaken" : "errGeneric"));
    void qc.invalidateQueries({ queryKey: ["me"] });
    void qc.invalidateQueries({ queryKey: ["reels"] });
    onClose();
  };

  const field = "h-11 rounded-[14px] border border-line bg-soft px-3.5 text-sm font-semibold text-foreground outline-hidden focus:border-ring";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-[28px] border-line bg-popover/80 backdrop-blur-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("editProfile")}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="flex flex-col gap-2 text-xs text-muted-foreground">
            {t("changePhoto")}
            <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="text-sm text-foreground" />
          </label>
          <label className="flex flex-col gap-2 text-xs text-muted-foreground">
            {t("name")}
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} className={field} />
          </label>
          <label className="flex flex-col gap-2 text-xs text-muted-foreground">
            {t("username")}
            <input value={username} onChange={(e) => setUsername(e.target.value)} required maxLength={24} dir="ltr" className={field} />
          </label>
          <label className="flex flex-col gap-2 text-xs text-muted-foreground">
            {t("yourLevel")}
            <select value={level} onChange={(e) => isLevel(e.target.value) && setLevel(e.target.value)} className="field-select">
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l === "Beginner" ? t("beginner") : l}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="chip press h-10 px-5">
              {t("cancel")}
            </button>
            <button type="submit" disabled={saving || !name.trim()} className="btn-primary press h-10 px-6 text-sm">
              {t("saveChanges")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-line text-sm font-medium last:border-b-0">
      <span>{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="flex h-6 w-11 shrink-0 items-center rounded-full bg-soft-strong px-0.5 transition-colors duration-300 aria-checked:bg-primary"
    >
      <span className={`h-5 w-5 rounded-full bg-on-media shadow transition-transform duration-300 ${on ? "translate-x-5 rtl:-translate-x-5" : ""}`} />
    </button>
  );
}

const HIGHLIGHTS: Highlight[] = ["red", "amber", "blue"];

function SettingsCard() {
  const { settings, update, t } = useSettings();
  return (
    <section className="glass h-fit w-full shrink-0 rounded-[28px] p-6 xl:w-[328px]" aria-labelledby="settings-title">
      <h2 id="settings-title" className="text-lg font-extrabold tracking-tight">
        {t("settings")}
      </h2>
      <div className="mt-4 flex h-11 rounded-full bg-soft p-1" role="group" aria-label={t("settings")}>
        {(["dark", "light"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={settings.theme === mode}
            onClick={() => update({ theme: mode })}
            className="press flex-1 rounded-full text-[13px] font-semibold text-muted-foreground aria-pressed:bg-foreground aria-pressed:font-bold aria-pressed:text-background"
          >
            {t(mode)}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <Row label={t("interfaceLanguage")}>
          <LanguageSwitcher variant="row" />
        </Row>
        <Row label={t("highlightColour")}>
          <span className="flex gap-2.5">
            {HIGHLIGHTS.map((h) => (
              <button
                key={h}
                type="button"
                aria-label={h}
                aria-pressed={settings.highlight === h}
                onClick={() => update({ highlight: h })}
                className="press h-5 w-5 rounded-full outline-offset-2 outline-foreground aria-pressed:outline-2"
                style={{ background: `var(--hl-${h})` }}
              />
            ))}
          </span>
        </Row>
        <div className="border-b border-line py-3.5 text-sm font-medium">
          <label htmlFor="lyrics-size" className="flex items-center justify-between">
            {t("lyricsSize")}
            <span className="text-muted-foreground">{settings.lyricsSize} px</span>
          </label>
          <input
            id="lyrics-size"
            type="range"
            dir="ltr"
            min={14}
            max={28}
            value={settings.lyricsSize}
            onChange={(e) => update({ lyricsSize: Number(e.target.value) })}
            className="range-line mt-3 block w-full"
            style={{ ["--fill" as string]: `${((settings.lyricsSize - 14) / 14) * 100}%` }}
          />
        </div>
        <Row label={t("defaultSpeed")}>
          <span className="flex items-center gap-1" dir="ltr">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={settings.speed === s}
                onClick={() => update({ speed: s })}
                className="press h-7 rounded-full px-2 text-xs font-bold text-muted-foreground aria-pressed:bg-foreground aria-pressed:text-background"
              >
                {s}x
              </button>
            ))}
          </span>
        </Row>
        <Row label={t("showTranslation")}>
          <Toggle on={settings.showTranslation} onChange={(v) => update({ showTranslation: v })} label={t("showTranslation")} />
        </Row>
        <Row label={t("dailyGoal")}>
          <span className="relative flex items-center gap-1 text-muted-foreground">
            {t("min", { n: settings.dailyGoal })}
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
            <select
              aria-label={t("dailyGoal")}
              value={settings.dailyGoal}
              onChange={(e) => update({ dailyGoal: Number(e.target.value) })}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {t("min", { n: g })}
                </option>
              ))}
            </select>
          </span>
        </Row>
        <Row label={t("notifications")}>
          <Toggle on={settings.notifications} onChange={(v) => update({ notifications: v })} label={t("notifications")} />
        </Row>
      </div>
    </section>
  );
}
