import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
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
const provider =
  "press flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] text-sm font-medium text-[#E3E3E3]";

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

  // Once a session exists (password, Google or Lovable), go back to where the visitor came from.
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

  const oauth = async (name: "google" | "lovable") => {
    const result = await lovable.auth.signInWithOAuth(name, { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) toast.error(result.error.message);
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

        <div className="mt-6 flex flex-col gap-2.5">
          <button type="button" onClick={() => void oauth("google")} className={provider}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
            {t("withGoogle")}
          </button>
          <button type="button" onClick={() => void oauth("lovable")} className={provider}>
            <LovableMark className="h-[18px] w-[18px]" />
            {t("withLovable")}
          </button>
        </div>

        <div className="my-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span className="h-px flex-1 bg-line" />
          {t("or")}
          <span className="h-px flex-1 bg-line" />
        </div>

        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2.5">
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
