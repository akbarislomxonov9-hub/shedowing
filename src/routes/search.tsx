import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useReels } from "@/lib/data";
import { isLang, isLevel } from "@/lib/lyrics";
import { useT } from "@/lib/settings";
import { SearchIcon } from "@/components/shell";
import { EmptyState, FilterChips, LoadError, ReelGrid, type Filters } from "@/components/bits";

type FindSearch = { q?: string; lang?: string; level?: string; len?: number };
function readSearch(s: Record<string, unknown>): FindSearch {
  const q = s["q"];
  const lang = s["lang"];
  const level = s["level"];
  const len = Number(s["len"]);
  return {
    ...(typeof q === "string" && q ? { q } : {}),
    ...(typeof lang === "string" ? { lang } : {}),
    ...(typeof level === "string" ? { level } : {}),
    ...(Number.isFinite(len) && len > 0 ? { len } : {}),
  };
}

export const Route = createFileRoute("/search")({
  validateSearch: readSearch,
  head: () => ({
    meta: [
      { title: "Search reels — Shadow" },
      { name: "description", content: "Find shadowing reels by words, author, language, level and length." },
      { property: "og:title", content: "Search reels — Shadow" },
      { property: "og:description", content: "Find shadowing reels by words, author, language, level and length." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const t = useT();
  const filters: Filters = {
    lang: isLang(search.lang) ? search.lang : undefined,
    level: isLevel(search.level) ? search.level : undefined,
    len: search.len === 1 || search.len === 5 || search.len === 20 ? search.len : undefined,
  };
  const q = search.q ?? "";
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);

  const go = (nextQ: string, next: Filters) =>
    void navigate({
      to: ".",
      search: {
        ...(nextQ.trim() ? { q: nextQ.trim() } : {}),
        ...(next.lang ? { lang: next.lang } : {}),
        ...(next.level ? { level: next.level } : {}),
        ...(next.len ? { len: next.len } : {}),
      },
      replace: true,
    });

  // Search as the visitor types, after a short pause.
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => go(text, filters), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const results = useReels({ q, lang: filters.lang, level: filters.level, bucket: filters.len });

  return (
    <div className="mx-auto flex max-w-[880px] flex-col gap-5 px-4 py-6 md:px-8">
      <h1 className="sr-only">{t("search")}</h1>
      <div className="glass flex h-14 items-center gap-3 rounded-full px-5 focus-within:border-primary">
        <SearchIcon className="shrink-0 text-muted-foreground" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          autoFocus
          className="h-full min-w-0 flex-1 bg-transparent text-base font-medium outline-hidden placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button type="button" onClick={() => setText("")} aria-label={t("close")} className="press grid h-8 w-8 place-items-center rounded-full bg-soft-strong">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <FilterChips value={filters} onChange={(next) => go(text, next)} />
      {results.isPending ? (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton aspect-[3/4] rounded-md" />
          ))}
        </div>
      ) : results.isError ? (
        <LoadError onRetry={() => void results.refetch()} />
      ) : results.data.length === 0 ? (
        <EmptyState title={t("noResults")} hint={t("noResultsHint")}>
          <button type="button" onClick={() => go("", {})} className="chip press">
            {t("clearFilters")}
          </button>
        </EmptyState>
      ) : (
        <>
          <p className="text-xs font-semibold text-muted-foreground" data-testid="result-count">
            {t("reelsCount", { n: results.data.length })}
          </p>
          <ReelGrid reels={results.data} emptyKey="noResults" />
        </>
      )}
    </div>
  );
}
