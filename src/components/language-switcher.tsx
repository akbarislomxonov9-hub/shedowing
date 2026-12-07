import { useState } from "react";
import { Check, ChevronRight, Globe } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LANGS, LANG_NAMES } from "@/lib/lyrics";
import { useSettings } from "@/lib/settings";

/** The interface language picker: a frosted panel with one soft row per language. */
export function LanguageSwitcher({ variant }: { variant: "row" | "compact" }) {
  const { settings, update, t } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {variant === "row" ? (
          <button
            type="button"
            className="press flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            aria-label={t("interfaceLanguage")}
          >
            {LANG_NAMES[settings.uiLang]}
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t("interfaceLanguage")}
            className="press glass flex h-10 w-full items-center gap-2.5 rounded-full px-3.5 text-xs font-semibold text-chip hover:text-foreground"
          >
            <Globe className="h-4 w-4" />
            <span className="flex-1 text-start">{LANG_NAMES[settings.uiLang]}</span>
            <span className="rounded-full bg-soft-strong px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {settings.uiLang}
            </span>
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={variant === "row" ? "end" : "start"}
        side={variant === "row" ? "bottom" : "top"}
        sideOffset={10}
        className="w-60 rounded-[22px] border-line bg-popover/70 p-2 shadow-2xl backdrop-blur-2xl"
      >
        <ul role="listbox" aria-label={t("interfaceLanguage")} className="flex flex-col gap-1">
          {LANGS.map((code, i) => {
            const on = settings.uiLang === code;
            return (
              <li key={code} className="animate-rise" style={{ animationDelay: `${i * 35}ms` }}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => {
                    update({ uiLang: code });
                    setOpen(false);
                  }}
                  className="press flex h-11 w-full items-center gap-3 rounded-2xl px-2.5 text-sm font-semibold hover:bg-soft aria-selected:bg-soft-strong"
                >
                  <span
                    className={
                      on
                        ? "grid h-7 w-7 place-items-center rounded-full bg-primary text-[10px] font-extrabold uppercase text-primary-foreground"
                        : "grid h-7 w-7 place-items-center rounded-full bg-soft-strong text-[10px] font-extrabold uppercase text-chip"
                    }
                  >
                    {code}
                  </span>
                  <span className="flex-1 text-start" lang={code}>
                    {LANG_NAMES[code]}
                  </span>
                  {on && <Check className="h-4 w-4 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
