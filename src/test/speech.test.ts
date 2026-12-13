import { describe, expect, it } from "vitest";
import { PASS_SCORE, scoreSpeech } from "@/lib/speech";

describe("voice check for a shadowing line", () => {
  it("passes when the learner says the line", () => {
    const r = scoreSpeech("Welcome to English in a Minute!", "welcome to english in a minute");
    expect(r.score).toBe(1);
    expect(r.said).toEqual([true, true, true, true, true, true]);
  });

  it("does not pass on silence or other words", () => {
    expect(scoreSpeech("Hold your horses.", "").score).toBe(0);
    expect(scoreSpeech("Hold your horses.", "I like green tea").score).toBeLessThan(PASS_SCORE);
  });

  it("marks exactly the words that were missed", () => {
    const r = scoreSpeech("We have to use our brains to think.", "we have to use brains think");
    expect(r.said).toEqual([true, true, true, true, false, true, false, true]);
    expect(r.score).toBe(0.75);
  });

  it("needs the words in the line's order", () => {
    expect(scoreSpeech("a clean slate", "slate clean a").score).toBeLessThan(PASS_SCORE);
  });
});
