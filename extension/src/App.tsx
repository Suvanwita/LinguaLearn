import { useCallback, useEffect, useState } from "react";
import {
  analyzeContent,
  fetchHealth,
  getApiBaseUrl,
} from "./services/apiClient";
import type {
  ContentAnalyzeResponse,
  ExtractedPageContent,
  HealthResponse,
  SourceType,
  TargetLanguage,
} from "./types/api";

const LANGUAGE_OPTIONS: { value: TargetLanguage; label: string }[] = [
  { value: "bn", label: "Bengali" },
  { value: "hi", label: "Hindi" },
  { value: "bilingual", label: "Bilingual" },
];

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>("bilingual");
  const [sourceType, setSourceType] = useState<SourceType>("webpage");
  const [pageTitle, setPageTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [text, setText] = useState(
    "Photosynthesis is the process by which green plants convert sunlight into chemical energy.",
  );
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analysis, setAnalysis] = useState<ContentAnalyzeResponse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const checkBackend = useCallback(async () => {
    setLoadingHealth(true);
    setHealthError(null);
    try {
      const result = await fetchHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : "Backend unreachable");
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  const handleCapturePage = async () => {
    setActionError(null);

    if (typeof chrome === "undefined" || !chrome.tabs?.query) {
      setActionError(
        "Chrome tabs API is unavailable outside the extension popup. Edit the sample text below to test.",
      );
      return;
    }

    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!activeTab?.id) {
        setActionError("No active browser tab found.");
        return;
      }

      const response = (await chrome.tabs.sendMessage(activeTab.id, {
        type: "EXTRACT_PAGE_CONTENT",
      })) as ExtractedPageContent | undefined;

      if (!response?.text) {
        setActionError("No readable text found on this tab.");
        return;
      }

      setText(response.text);
      setSourceType(response.sourceType);
      setPageTitle(response.pageTitle);
      setSourceUrl(response.sourceUrl);
    } catch {
      setActionError(
        "Could not read this tab. Refresh the page or paste educational text manually.",
      );
    }
  };

  const handleAnalyze = async () => {
    setActionError(null);
    setAnalysis(null);
    setSubmitting(true);
    try {
      const result = await analyzeContent({
        text,
        target_language: targetLanguage,
        source_type: sourceType,
        page_title: pageTitle || undefined,
        source_url: sourceUrl || undefined,
      });
      setAnalysis(result);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="w-[380px] min-h-[480px] bg-slate-50 p-4 text-slate-900">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-indigo-700">
            LinguaLearn
          </h1>
          <p className="text-xs text-slate-600">
            English lessons in Bengali, Hindi &amp; bilingual mode
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkBackend()}
          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          title={`API: ${getApiBaseUrl()}`}
        >
          {loadingHealth
            ? "Checking..."
            : health?.status === "ok"
              ? "API Online"
              : "API Offline"}
        </button>
      </header>

      {healthError && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Backend check failed ({getApiBaseUrl()}): {healthError}
        </div>
      )}

      <section className="mt-3 space-y-3">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Output Mode
          </label>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {LANGUAGE_OPTIONS.map((option) => {
              const selected = targetLanguage === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTargetLanguage(option.value)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                    selected
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="lesson-text"
              className="text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              English Content
            </label>
            <button
              type="button"
              onClick={() => void handleCapturePage()}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Capture Active Tab
            </button>
          </div>
          <textarea
            id="lesson-text"
            rows={5}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="Select text on a webpage or paste English study material..."
          />
        </div>

        <button
          type="button"
          disabled={submitting || !text.trim()}
          onClick={() => void handleAnalyze()}
          className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Sending to API..." : "Validate with Backend"}
        </button>
      </section>

      {actionError && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {actionError}
        </div>
      )}

      {analysis && (
        <section className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
          <div className="flex items-center justify-between font-semibold">
            <span>Payload Validated</span>
            <span className="rounded bg-emerald-200/70 px-1.5 py-0.5 text-[10px] uppercase">
              {analysis.target_language}
            </span>
          </div>
          <p className="mt-1 text-emerald-900">{analysis.message}</p>
          <p className="mt-1.5 text-[11px] text-emerald-800">
            Words: {analysis.word_count} · Characters: {analysis.character_count}
          </p>
        </section>
      )}
    </main>
  );
}
