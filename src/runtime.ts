export interface RuntimeConfig {
  primaryModel: string;
  fallbackModel?: string;
}

export interface RuntimeOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  onShow?: (value: unknown) => void;
  onWarn?: (message: string) => void;
  defaultModel?: string;
}

export interface AskOptions {
  asJson?: boolean;
}

export interface VaRuntime {
  show: (value: unknown) => void;
  useAi: (primaryModel: unknown, fallbackModel?: unknown) => void;
  ask: (prompt: unknown, options?: AskOptions) => Promise<unknown>;
  getConfig: () => RuntimeConfig;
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

export class VaRuntimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaRuntimeError";
  }
}

export function createRuntime(options: RuntimeOptions = {}): VaRuntime {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const onShow = options.onShow ?? ((value: unknown) => console.log(value));
  const onWarn =
    options.onWarn ?? ((message: string) => console.warn(`[va] ${message}`));

  const config: RuntimeConfig = {
    primaryModel: options.defaultModel ?? DEFAULT_PRIMARY_MODEL,
    fallbackModel: undefined,
  };

  const show = (value: unknown): void => {
    onShow(value);
  };

  const useAi = (primaryModel: unknown, fallbackModel?: unknown): void => {
    if (typeof primaryModel !== "string" || primaryModel.trim() === "") {
      throw new VaRuntimeError(
        "use ai requires a non-empty model name string (e.g. use ai \"gemini-2.5-flash\")."
      );
    }

    config.primaryModel = primaryModel.trim();

    if (fallbackModel !== undefined) {
      if (typeof fallbackModel !== "string" || fallbackModel.trim() === "") {
        throw new VaRuntimeError(
          "fallback requires a non-empty model name string."
        );
      }
      config.fallbackModel = fallbackModel.trim();
    } else {
      config.fallbackModel = undefined;
    }
  };

  const stripMarkdownFences = (text: string): string => {
    const trimmed = text.trim();
    const fenceMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
    if (fenceMatch) {
      return fenceMatch[1].trim();
    }
    return trimmed;
  };

  const callGemini = async (
    model: string,
    prompt: string,
    apiKey: string,
    asJson: boolean
  ): Promise<unknown> => {
    if (typeof fetchImpl !== "function") {
      throw new VaRuntimeError(
        "Global fetch is not available. Please run VA with Node.js 18 or higher."
      );
    }

    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

    const requestBody: Record<string, unknown> = {
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    };

    if (asJson) {
      requestBody.generationConfig = {
        responseMimeType: "application/json",
      };
    }

    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      let details = `${response.status} ${response.statusText}`;
      try {
        const errorBody = (await response.json()) as GeminiResponse;
        if (errorBody?.error?.message) {
          details = `${details} - ${errorBody.error.message}`;
        }
      } catch {
        // Ignore non-JSON error bodies
      }
      throw new VaRuntimeError(`Gemini API error (${model}): ${details}`);
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!text) {
      throw new VaRuntimeError(
        `Gemini API returned an empty response for model '${model}'.`
      );
    }

    if (asJson) {
      const cleaned = stripMarkdownFences(text);
      try {
        return JSON.parse(cleaned);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        throw new VaRuntimeError(
          `Failed to parse JSON response from model '${model}': ${detail}`
        );
      }
    }

    return text;
  };

  const ask = async (
    prompt: unknown,
    askOptions: AskOptions = {}
  ): Promise<unknown> => {
    const promptText = String(prompt ?? "").trim();
    if (!promptText) {
      throw new VaRuntimeError("ask requires a non-empty prompt.");
    }

    const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new VaRuntimeError(
        "Missing GEMINI_API_KEY environment variable. Set it before running scripts that use 'ask'.\n" +
          "Example: export GEMINI_API_KEY=\"your-api-key\""
      );
    }

    const asJson = Boolean(askOptions.asJson);

    try {
      return await callGemini(config.primaryModel, promptText, apiKey, asJson);
    } catch (primaryErr) {
      if (config.fallbackModel) {
        const reason =
          primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        onWarn(
          `Primary model '${config.primaryModel}' failed (${reason}). Falling back to '${config.fallbackModel}'...`
        );
        return await callGemini(
          config.fallbackModel,
          promptText,
          apiKey,
          asJson
        );
      }
      throw primaryErr;
    }
  };

  const getConfig = (): RuntimeConfig => ({ ...config });

  return { show, useAi, ask, getConfig };
}

const defaultRuntime = createRuntime();
export const show = defaultRuntime.show;
export const useAi = defaultRuntime.useAi;
export const ask = defaultRuntime.ask;
