import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isLang, LANGS, type Lang, type TimedWord } from "./lyrics";
import { transcribeChunk, translateLines } from "./lyrics.server";

export type LyricsError = "credits" | "busy" | "failed";

function explain(error: unknown): LyricsError {
  console.error("[lyrics]", error instanceof GatewayError ? `${error.code} ${error.message}` : error);
  if (error instanceof PaymentRequiredError) return "credits";
  if (error instanceof RateLimitError) return "busy";
  return "failed";
}

/** One short piece of a reel's audio in, words with timings out. Signed-in creators only. */
export const transcribePiece = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data");
    const file = data.get("file");
    const language = data.get("language");
    if (!(file instanceof Blob) || file.size === 0 || file.size > 4_000_000) throw new Error("Invalid audio");
    return { file, language: isLang(language) ? language : undefined };
  })
  .handler(async ({ data }): Promise<{ words: TimedWord[]; error: LyricsError | null }> => {
    try {
      const audio = new File([data.file], "piece.wav", { type: "audio/wav" });
      return { words: await transcribeChunk(audio, data.language), error: null };
    } catch (error) {
      return { words: [], error: explain(error) };
    }
  });

/** Translations of up to 30 lyric lines into the other interface languages. */
export const translatePiece = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ source: z.enum(LANGS), texts: z.array(z.string().min(1).max(400)).min(1).max(30) }).parse(data),
  )
  .handler(
    async ({ data }): Promise<{ lines: Partial<Record<Lang, string>>[]; error: LyricsError | null }> => {
      try {
        return { lines: await translateLines(data.texts, data.source), error: null };
      } catch (error) {
        return { lines: [], error: explain(error) };
      }
    },
  );
