import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/settings";

const RETURN_KEY = "shadow.return";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => {
    const r = s["redirect"];
    return typeof r === "string" && r.startsWith("/") && !r.startsWith("//") ? { redirect: r } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in — Shadow" },
      { name: "description", content: "Sign in to Shadow to like, save and publish shadowing reels and keep your streak." },
      { property: "og:title", content: "Sign in — Shadow" },
      { property: "og:description", content: "Sign in to like, save and publish shadowing reels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const field =
  "h-12 w-full rounded-2xl border border-line bg-soft px-4 text-sm font-medium outline-hidden placeholder:text-muted-foreground focus-visible:border-primary";

function AuthPage() {
  const t = useT();
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (redirect) sessionStorage.setItem(RETURN_KEY, redirect);
  }, [redirect]);

  // Once a session exists, go back to where the visitor came from.
  useEffect(() => {
    if (!user) return;
    const back = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    if (back && back.startsWith("/") && !back.startsWith("//") && !back.startsWith("/auth")) window.location.replace(back);
    else void navigate({ to: "/", replace: true });
  }, [user, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (error) toast.error(error.message);
      else if (!data.session) setNote(t("checkEmail"));
    }
    setBusy(false);
  };

  const forgot = async () => {
    if (!email) return void toast(t("enterEmailFirst"));
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(error.message);
    else setNote(t("resetSent"));
  };

  return (
    <div className="grid min-h-[calc(100dvh-5rem)] place-items-center px-4 py-10 md:min-h-dvh">
      <div className="glass animate-rise w-full max-w-[400px] rounded-[32px] p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-xl font-extrabold text-primary-foreground">S</span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{t("welcome")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("signInPitch")}</p>

        <form onSubmit={(e) => void submit(e)} className="mt-6 flex flex-col gap-2.5">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("email")} aria-label={t("email")} className={field} />
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("password")}
            aria-label={t("password")}
            className={field}
          />
          {note && (
            <p role="status" className="rounded-2xl bg-soft px-4 py-3 text-sm font-medium">
              {note}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary press mt-1 h-12 text-sm">
            {mode === "in" ? t("signIn") : t("signUp")}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
          <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setNote(null); }} className="press hover:text-foreground">
            {mode === "in" ? t("noAccount") : t("haveAccount")}
          </button>
          {mode === "in" && (
            <button type="button" onClick={() => void forgot()} className="press hover:text-foreground">
              {t("forgot")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
