import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isLang, type Lang } from "./lyrics";
import { translate, type Key } from "./i18n";

export type Highlight = "red" | "amber" | "blue";
export const SPEEDS = [0.75, 1, 1.25] as const;
export const GOALS = [5, 10, 20, 30, 60] as const;

export type Settings = {
  theme: "dark" | "light";
  uiLang: Lang;
  highlight: Highlight;
  lyricsSize: number;
  speed: number;
  showTranslation: boolean;
  dailyGoal: number;
  notifications: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  uiLang: "en",
  highlight: "red",
  lyricsSize: 18,
  speed: 1,
  showTranslation: true,
  dailyGoal: 20,
  notifications: true,
};

export const STORAGE_KEY = "shadow.settings";

/** Accepts anything stored earlier and returns valid settings. */
export function parseSettings(raw: unknown): Settings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const size = Number(r["lyricsSize"]);
  const speed = Number(r["speed"]);
  const goal = Number(r["dailyGoal"]);
  const hl = r["highlight"];
  return {
    theme: r["theme"] === "light" ? "light" : "dark",
    uiLang: isLang(r["uiLang"]) ? r["uiLang"] : DEFAULT_SETTINGS.uiLang,
    highlight: hl === "amber" || hl === "blue" ? hl : "red",
    lyricsSize: Number.isFinite(size) ? Math.min(28, Math.max(14, Math.round(size))) : DEFAULT_SETTINGS.lyricsSize,
    speed: (SPEEDS as readonly number[]).includes(speed) ? speed : DEFAULT_SETTINGS.speed,
    showTranslation: typeof r["showTranslation"] === "boolean" ? r["showTranslation"] : DEFAULT_SETTINGS.showTranslation,
    dailyGoal: (GOALS as readonly number[]).includes(goal) ? goal : DEFAULT_SETTINGS.dailyGoal,
    notifications: typeof r["notifications"] === "boolean" ? r["notifications"] : DEFAULT_SETTINGS.notifications,
  };
}

type Ctx = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
};
const SettingsContext = createContext<Ctx | null>(null);

function apply(s: Settings) {
  const el = document.documentElement;
  el.classList.toggle("dark", s.theme === "dark");
  el.lang = s.uiLang;
  el.dir = s.uiLang === "ar" ? "rtl" : "ltr";
  el.style.setProperty("--hl", `var(--hl-${s.highlight})`);
}

export function SettingsProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const loaded = useRef(false);
  const remoteFor = useRef<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSettings(parseSettings(JSON.parse(raw)));
    } catch {
      /* keep defaults */
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    apply(settings);
  }, [settings]);

  // The account's saved settings win over this device's when someone signs in.
  useEffect(() => {
    if (!userId) {
      remoteFor.current = null;
      return;
    }
    let cancelled = false;
    void supabase
      .from("user_settings")
      .select("settings")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.settings && typeof data.settings === "object" && Object.keys(data.settings).length > 0) {
          setSettings(parseSettings(data.settings));
        }
        remoteFor.current = userId;
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable */
    }
    if (!userId || remoteFor.current !== userId) return;
    const timer = setTimeout(() => {
      void supabase
        .from("user_settings")
        .upsert({ user_id: userId, settings, updated_at: new Date().toISOString() });
    }, 600);
    return () => clearTimeout(timer);
  }, [settings, userId]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => parseSettings({ ...prev, ...patch }));
  }, []);

  const value = useMemo<Ctx>(
    () => ({ settings, update, t: (key, vars) => translate(settings.uiLang, key, vars) }),
    [settings, update],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}

export function useT() {
  return useSettings().t;
}
