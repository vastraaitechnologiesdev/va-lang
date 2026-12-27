import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  Play,
  Sun,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { VA_EXAMPLES } from "./examples";
import {
  ConsoleEntry,
  executeVaCode,
  transpilePreview,
} from "./vaBrowserRuntime";

type ThemePreference = "light" | "system" | "dark";
type RightTab = "output" | "js";

const THEME_STORAGE_KEY = "va-playground-theme";
const API_KEY_STORAGE_KEY = "va-playground-gemini-api-key";

function applyTheme(pref: ThemePreference) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const shouldBeDark = pref === "dark" || (pref === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", shouldBeDark);
}

export default function App() {
  const [theme, setTheme] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null;
      return saved === "dark" || saved === "system" || saved === "light"
        ? saved
        : "light";
    } catch {
      return "light";
    }
  });

  const [selectedExampleId, setSelectedExampleId] = useState(VA_EXAMPLES[0].id);
  const [code, setCode] = useState(VA_EXAMPLES[0].code);
  const [rightTab, setRightTab] = useState<RightTab>("output");

  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [syntaxError, setSyntaxError] = useState<string | undefined>();
  const [runtimeError, setRuntimeError] = useState<string | undefined>();
  const [transpiledJs, setTranspiledJs] = useState("");
  const [previewError, setPreviewError] = useState<string | undefined>();
  const [hasRun, setHasRun] = useState(false);
  const [copied, setCopied] = useState(false);

  // BYOK Gemini API key state
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  });
  const [apiKeyDraft, setApiKeyDraft] = useState(apiKey);
  const [showApiKey, setShowApiKey] = useState(false);
  const [keySavedFlash, setKeySavedFlash] = useState(false);

  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Apply theme and listen to OS changes when set to "system"
  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }

    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyTheme("system");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  // Keep Transpiled JS preview updated while user views the JS tab
  useEffect(() => {
    if (rightTab !== "js") return;
    let active = true;
    void transpilePreview(code).then((res) => {
      if (!active) return;
      setTranspiledJs(res.js);
      setPreviewError(res.error);
    });
    return () => {
      active = false;
    };
  }, [code, rightTab]);

  const lineCount = useMemo(() => {
    return Math.max(1, code.split(/\r?\n/).length);
  }, [code]);

  const handleRun = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setHasRun(true);
    setRightTab("output");
    setSyntaxError(undefined);
    setRuntimeError(undefined);
    setLogs([]);

    const result = await executeVaCode(code, apiKey);
    setLogs(result.logs);
    setTranspiledJs(result.transpiledJs);
    setDurationMs(result.durationMs);
    setSyntaxError(result.syntaxError);
    setRuntimeError(result.runtimeError);
    setPreviewError(result.syntaxError);
    setIsRunning(false);
  };

  const handleExampleChange = (exampleId: string) => {
    const preset = VA_EXAMPLES.find((ex) => ex.id === exampleId);
    if (!preset) return;
    setSelectedExampleId(preset.id);
    setCode(preset.code);
    setLogs([]);
    setSyntaxError(undefined);
    setRuntimeError(undefined);
    setDurationMs(null);
    setHasRun(false);
    setPreviewError(undefined);
  };

  const handleClear = () => {
    setCode("");
    setLogs([]);
    setSyntaxError(undefined);
    setRuntimeError(undefined);
    setTranspiledJs("");
    setPreviewError(undefined);
    setDurationMs(null);
    setHasRun(false);
    textareaRef.current?.focus();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored
    }
  };

  const handleSaveApiKey = () => {
    const trimmed = apiKeyDraft.trim();
    setApiKey(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    setKeySavedFlash(true);
    window.setTimeout(() => setKeySavedFlash(false), 1500);
  };

  const handleClearApiKey = () => {
    setApiKeyDraft("");
    setApiKey("");
    try {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleEditorScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void handleRun();
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextCode = code.slice(0, start) + "  " + code.slice(end);
      setCode(nextCode);
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const hasSavedKey = apiKey.trim().length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white font-bold font-mono text-sm flex items-center justify-center shrink-0 shadow-sm">
              VA
            </div>
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="font-semibold text-sm sm:text-base tracking-tight truncate">
                VA Playground
              </h1>
              <span className="hidden xs:inline-flex items-center rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
                v0.2.0
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* AI Settings Toggle */}
            <button
              type="button"
              onClick={() => {
                setApiKeyDraft(apiKey);
                setShowSettings((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                showSettings
                  ? "bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
              title="Configure Gemini API key (BYOK)"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Settings</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  hasSavedKey
                    ? "bg-emerald-500"
                    : "bg-slate-300 dark:bg-slate-600"
                }`}
              />
            </button>

            {/* Theme Toggle: Light / System / Dark */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
              role="group"
              aria-label="Theme"
            >
              {(
                [
                  { id: "light", icon: Sun, label: "Light theme" },
                  { id: "system", icon: Monitor, label: "System theme" },
                  { id: "dark", icon: Moon, label: "Dark theme" },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  aria-label={label}
                  title={label}
                  className={`p-1.5 rounded-md transition-colors ${
                    theme === id
                      ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible BYOK AI Settings Drawer */}
        {showSettings && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between sm:justify-start gap-2 mb-1">
                  <label
                    htmlFor="gemini-api-key"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Gemini API Key (Optional · BYOK)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="sm:hidden p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Close AI settings"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 max-w-md">
                    <input
                      id="gemini-api-key"
                      type={showApiKey ? "text" : "password"}
                      value={apiKeyDraft}
                      onChange={(e) => setApiKeyDraft(e.target.value)}
                      placeholder="Paste your GEMINI_API_KEY..."
                      autoComplete="off"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 pr-9 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showApiKey ? "Hide API key" : "Show API key"}
                    >
                      {showApiKey ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveApiKey}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-medium transition-colors"
                  >
                    {keySavedFlash ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Saved
                      </>
                    ) : (
                      "Save"
                    )}
                  </button>
                  {hasSavedKey && (
                    <button
                      type="button"
                      onClick={handleClearApiKey}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Stored strictly in your browser&apos;s{" "}
                  <code className="font-mono">localStorage</code>. Calls go
                  directly from your browser to the Gemini REST API — no backend
                  server involved.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="hidden sm:inline-flex self-start p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Close AI settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-3">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <label
              htmlFor="examples-select"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0"
            >
              Example
            </label>
            <select
              id="examples-select"
              value={selectedExampleId}
              onChange={(e) => handleExampleChange(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 max-w-[230px] sm:max-w-xs"
            >
              {VA_EXAMPLES.map((example) => (
                <option key={example.id} value={example.id}>
                  {example.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="hidden sm:inline">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copy Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={isRunning}
              title="Run code (Ctrl+Enter / ⌘+Enter)"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-4 py-1.5 text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              {isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {isRunning ? "Running..." : "Run"}
            </button>
          </div>
        </div>

        {/* Editor & Output Split Pane */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 min-h-[540px]">
          {/* Left: VA Code Editor */}
          <section className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm min-h-[280px] lg:min-h-0">
            <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 font-mono">
                playground.va
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Ctrl / ⌘ + Enter to run
              </span>
            </div>

            <div className="relative flex-1 flex overflow-hidden">
              {/* Line Numbers Gutter */}
              <div
                ref={gutterRef}
                aria-hidden="true"
                className="select-none overflow-hidden py-3 px-2.5 text-right font-mono text-xs sm:text-[13px] leading-6 text-slate-400 dark:text-slate-600 bg-slate-50/60 dark:bg-slate-950/40 border-r border-slate-200/80 dark:border-slate-800 min-w-[2.5rem]"
              >
                {Array.from({ length: lineCount }, (_, idx) => (
                  <div key={idx + 1}>{idx + 1}</div>
                ))}
              </div>

              {/* Textarea */}
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onScroll={handleEditorScroll}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                aria-label="VA source code editor"
                placeholder='// Write your VA code here...\nshow "Hello, VA!"'
                className="flex-1 w-full resize-none bg-transparent py-3 px-3.5 font-mono text-xs sm:text-[13px] leading-6 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none overflow-auto whitespace-pre"
              />
            </div>
          </section>

          {/* Right: Output & Transpiled JS Console */}
          <section className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm min-h-[260px] lg:min-h-0">
            <div className="px-2 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRightTab("output")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    rightTab === "output"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200/80 dark:border-slate-700"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Output
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("js")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    rightTab === "js"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200/80 dark:border-slate-700"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  View Transpiled JS
                </button>
              </div>

              {rightTab === "output" && durationMs !== null && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {durationMs} ms
                </span>
              )}
            </div>

            <div className="flex-1 overflow-auto p-3.5 font-mono text-xs sm:text-[13px] leading-6">
              {rightTab === "output" ? (
                <>
                  {!hasRun && !isRunning && (
                    <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500 py-10">
                      <Play className="w-7 h-7 mb-2 opacity-50" />
                      <p className="font-sans text-sm font-medium text-slate-500 dark:text-slate-400">
                        Press Run to execute your VA program
                      </p>
                      <p className="font-sans text-xs mt-1">
                        Transpiles and runs 100% locally in your browser.
                      </p>
                    </div>
                  )}

                  {logs.length > 0 && (
                    <div className="space-y-1.5">
                      {logs.map((entry) => {
                        if (entry.kind === "json") {
                          return (
                            <pre
                              key={entry.id}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-300 overflow-x-auto whitespace-pre"
                            >
                              {entry.text}
                            </pre>
                          );
                        }
                        if (entry.kind === "warn") {
                          return (
                            <div
                              key={entry.id}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 whitespace-pre-wrap break-words"
                            >
                              [warn] {entry.text}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={entry.id}
                            className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words"
                          >
                            {entry.text}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {syntaxError && (
                    <pre className="mt-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300 overflow-x-auto whitespace-pre">
                      {syntaxError}
                    </pre>
                  )}

                  {runtimeError && (
                    <div className="mt-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300 whitespace-pre-wrap break-words">
                      <div className="font-semibold mb-1">RuntimeError</div>
                      <div>{runtimeError}</div>
                      {runtimeError.includes("AI Settings") && (
                        <button
                          type="button"
                          onClick={() => {
                            setApiKeyDraft(apiKey);
                            setShowSettings(true);
                          }}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 text-xs font-sans font-medium transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Open AI Settings
                        </button>
                      )}
                    </div>
                  )}

                  {hasRun &&
                    !isRunning &&
                    logs.length === 0 &&
                    !syntaxError &&
                    !runtimeError && (
                      <div className="font-sans text-xs text-slate-400 dark:text-slate-500">
                        Program finished with no output.
                      </div>
                    )}
                </>
              ) : previewError ? (
                <pre className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300 overflow-x-auto whitespace-pre">
                  {previewError}
                </pre>
              ) : (
                <pre className="text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre">
                  {transpiledJs || "// Generated JavaScript will appear here."}
                </pre>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
