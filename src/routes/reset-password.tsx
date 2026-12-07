import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/settings";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Shadow" },
      { name: "description", content: "Choose a new password for your Shadow account." },
      { property: "og:title", content: "Set a new password — Shadow" },
      { property: "og:description", content: "Choose a new password for your Shadow account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const t = useT();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast(t("passwordUpdated"));
    void navigate({ to: "/", replace: true });
  };

  return (
    <div className="grid min-h-[calc(100dvh-5rem)] place-items-center px-4 py-10 md:min-h-dvh">
      <form onSubmit={(e) => void submit(e)} className="glass animate-rise flex w-full max-w-[400px] flex-col gap-3 rounded-[32px] p-8">
        <h1 className="text-2xl font-extrabold tracking-tight">{t("newPassword")}</h1>
        <input
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t("newPassword")}
          aria-label={t("newPassword")}
          className="h-12 w-full rounded-2xl border border-line bg-soft px-4 text-sm font-medium outline-hidden placeholder:text-muted-foreground focus-visible:border-primary"
        />
        <button type="submit" disabled={busy} className="btn-primary press h-12 text-sm">
          {t("setPassword")}
        </button>
      </form>
    </div>
  );
}
