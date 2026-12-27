import { VaSyntaxError } from "@va/lexer";
import { transpile } from "@va/parser";

export type ConsoleEntryKind = "output" | "json" | "warn" | "info" | "error";

export interface ConsoleEntry {
  id: number;
  kind: ConsoleEntryKind;
  text: string;
}

export interface ExecutionResult {
  logs: ConsoleEntry[];
  transpiledJs: string;
  durationMs: number;
  syntaxError?: string;
  runtimeError?: string;
}

interface AskOptions {
  asJson?: boolean;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number;
  };
}

const DEFAULT_PRIMARY_MODEL = "gemini-2.5-flash";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  return match ? match[1].trim() : trimmed;
}

function formatShowValue(value: unknown): { kind: "output" | "json"; text: string } {
  if (value !== null && typeof value === "object") {
    try {
      return { kind: "json", text: JSON.stringify(value, null, 2) };
    } catch {
      return { kind: "output", text: String(value) };
    }
  }
  return { kind: "output", text: String(value) };
}

export async function transpilePreview(source: string): Promise<{
  js: string;
  error?: string;
}> {
  try {
    return { js: transpile(source, "playground.va") };
  } catch (err) {
    if (err instanceof VaSyntaxError) {
      return { js: "", error: err.format() };
    }
    return { js: "", error: err instanceof Error ? err.message : String(err) };
  }
}

export async function executeVaCode(
  source: string,
  apiKey: string
): Promise<ExecutionResult> {
  const logs: ConsoleEntry[] = [];
  let nextId = 1;
  const pushLog = (kind: ConsoleEntryKind, text: string) => {
    logs.push({ id: nextId++, kind, text });
  };

  let transpiledJs = "";
  const start = performance.now();

  try {
    transpiledJs = transpile(source, "playground.va");
  } catch (err) {
    const durationMs = Math.max(0, Math.round(performance.now() - start));
    if (err instanceof VaSyntaxError) {
      return {
        logs,
        transpiledJs: "",
        durationMs,
        syntaxError: err.format(),
      };
    }
    return {
      logs,
      transpiledJs: "",
      durationMs,
      runtimeError: err instanceof Error ? err.message : String(err),
    };
  }

  let primaryModel = DEFAULT_PRIMARY_MODEL;
  let fallbackModel: string | undefined;

  const callGemini = async (
    model: string,
    prompt: string,
    asJson: boolean
  ): Promise<unknown> => {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const body: Record<string, unknown> = {
      contents: [{ parts: [{ text: prompt }] }],
    };

    if (asJson) {
      body.generationConfig = { responseMimeType: "application/json" };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let details = `${response.status} ${response.statusText}`;
      try {
        const errorBody = (await response.json()) as GeminiResponse;
        if (errorBody?.error?.message) {
          details = `${details} - ${errorBody.error.message}`;
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new Error(`Gemini API error (${model}): ${details}`);
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!text) {
      throw new Error(`Gemini API returned an empty response for model '${model}'.`);
    }

    if (asJson) {
      const cleaned = stripMarkdownFences(text);
      try {
        return JSON.parse(cleaned);
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        throw new Error(`Failed to parse JSON response from '${model}': ${msg}`);
      }
    }

    return text;
  };

  const runtime = {
    show(value: unknown) {
      const formatted = formatShowValue(value);
      pushLog(formatted.kind, formatted.text);
    },
    useAi(primary: unknown, fallback?: unknown) {
      if (typeof primary !== "string" || primary.trim() === "") {
        throw new Error(
          'use ai requires a non-empty model name string (e.g. use ai "gemini-2.5-flash").'
        );
      }
      primaryModel = primary.trim();
      if (fallback !== undefined) {
        if (typeof fallback !== "string" || fallback.trim() === "") {
          throw new Error("fallback requires a non-empty model name string.");
        }
        fallbackModel = fallback.trim();
      } else {
        fallbackModel = undefined;
      }
    },
    async ask(prompt: unknown, options: AskOptions = {}): Promise<unknown> {
      const promptText = String(prompt ?? "").trim();
      if (!promptText) {
        throw new Error("ask requires a non-empty prompt.");
      }

      if (!apiKey.trim()) {
        throw new Error(
          "No Gemini API key configured. Open AI Settings to add your GEMINI_API_KEY (stored only in your browser) to run live 'ask' calls."
        );
      }

      const asJson = Boolean(options.asJson);

      try {
        return await callGemini(primaryModel, promptText, asJson);
      } catch (primaryErr) {
        if (fallbackModel) {
          const reason =
            primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          pushLog(
            "warn",
            `Primary model '${primaryModel}' failed (${reason}). Falling back to '${fallbackModel}'...`
          );
          return await callGemini(fallbackModel, promptText, asJson);
        }
        throw primaryErr;
      }
    },
  };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {})
      .constructor as new (
      argName: string,
      body: string
    ) => (__va: typeof runtime) => Promise<void>;

    const fn = new AsyncFunction("__va", `"use strict";\n${transpiledJs}\n`);
    await fn(runtime);

    return {
      logs,
      transpiledJs,
      durationMs: Math.max(0, Math.round(performance.now() - start)),
    };
  } catch (err) {
    return {
      logs,
      transpiledJs,
      durationMs: Math.max(0, Math.round(performance.now() - start)),
      runtimeError: err instanceof Error ? err.message : String(err),
    };
  }
}
