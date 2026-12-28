import { afterEach, describe, expect, it, vi } from "vitest";
import { chatCompletion, parseJson } from "../../supabase/functions/_shared/llm";

declare global { var Deno: any } // the functions run on Deno

afterEach(() => vi.unstubAllGlobals());

describe("backup AI providers", () => {
  it("gives thinking models room to finish when the first provider is busy", async () => {
    const env: Record<string, string> = { OPENAI_API_KEY: "a", GEMINI_API_KEY: "b" }; // Gemini goes first
    vi.stubGlobal("AbortSignal", { timeout: () => undefined }); // jsdom lacks it
    vi.stubGlobal("Deno", { env: { get: (k: string) => env[k] } });
    const sent: { model: string; max_tokens: number }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(init.body as string));
      return new Response("{}", { status: sent.length === 1 ? 429 : 200 });
    }));
    const res = await chatCompletion({ messages: [], max_tokens: 200, stream: true });
    expect(res.ok).toBe(true);
    expect(sent.map((b) => b.max_tokens)).toEqual([2200, 200]);
  });

  it("reads JSON wrapped in a fence or a sentence", () => {
    expect(parseJson('```json\n{"voice":"You are calm."}\n```')).toEqual({ voice: "You are calm." });
    expect(parseJson('Here it is: {"voice":"You are calm."} Enjoy.')).toEqual({ voice: "You are calm." });
    expect(() => parseJson('{"voice":"You')).toThrow();
  });
});
