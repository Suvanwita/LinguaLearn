import { useCallback, useEffect, useMemo, useState } from "react";
import { getMockLessonBundle } from "../data/mockLessons";
import { usePreferences } from "./usePreferences";
import { fetchHealth } from "../services/apiClient";
import {
  detectPdfInActiveTab,
  extractArticleFromTab,
  extractFromTab,
  getActiveTab,
  isExtensionContext,
  sendRuntimeMessage,
} from "../services/messaging";
import {
  extractPdfFromAccessibleUrl,
  extractPdfFromFile,
} from "../services/pdfBrowserClient";
import { deriveDefaultModeForLanguage } from "../services/preferencesValidation";
import {
  detectCodeAndMath,
  sanitizeExtractedText,
  validateSelectionPayload,
} from "../services/textSanitizer";
import type {
  DifficultyLevel,
  LearningLanguage,
  SourceType,
} from "../types/api";
import type { ExtractedArticlePayload } from "../types/article";
import type { MockLessonBundle, WorkspaceTabId } from "../types/learning";
import type { ExtensionMessage, SelectionPayload } from "../types/messages";
import type { ExtractedPdfDocument, PdfBlock } from "../types/pdf";

export type WorkspaceViewState = "ready" | "loading" | "error" | "empty";

export function useLessonWorkspace() {
  const {
    preferences,
    history,
    error: preferencesError,
    updatePreferences,
    toggleTheme,
    resetAllPreferences,
    clearHistory,
    exportSettingsJson,
  } = usePreferences();

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>("translate");
  const [sourceType, setSourceType] = useState<SourceType>("webpage");
  const [lessonTitle, setLessonTitle] = useState(
    "Photosynthesis & Cellular Energy",
  );
  const [studyText, setStudyText] = useState<string>(
    () => getMockLessonBundle("bn", "beginner").originalText,
  );
  const [containsCode, setContainsCode] = useState(false);
  const [containsMath, setContainsMath] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [extractedArticle, setExtractedArticle] =
    useState<ExtractedArticlePayload | null>(null);
  const [selectedChunkIndex, setSelectedChunkIndex] = useState(0);
  const [pdfDocument, setPdfDocument] = useState<ExtractedPdfDocument | null>(
    null,
  );
  const [selectedPdfPage, setSelectedPdfPage] = useState(1);
  const [selectedPdfBlockId, setSelectedPdfBlockId] = useState<string | null>(
    null,
  );
  const [pdfDetectedInTab, setPdfDetectedInTab] = useState(false);
  const [viewState, setViewState] = useState<WorkspaceViewState>("ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const applySelectionPayload = useCallback(
    (rawPayload: SelectionPayload) => {
      const validated = validateSelectionPayload(
        rawPayload,
        preferences.maxSelectionLength,
      );
      if (!validated.valid) {
        setErrorMessage(validated.error);
        setViewState("error");
        return;
      }

      const next = validated.payload;
      setStudyText(next.text);
      setSourceType("selection");
      setLessonTitle(next.pageTitle || "Selected Webpage Passage");
      setContainsCode(next.containsCode);
      setContainsMath(next.containsMath);
      setTruncated(next.truncated);
      setErrorMessage(null);
      setViewState("ready");
    },
    [preferences.maxSelectionLength],
  );

  const checkBackend = useCallback(async () => {
    setCheckingHealth(true);
    try {
      await fetchHealth();
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();

    if (isExtensionContext()) {
      void detectPdfInActiveTab().then((info) => {
        setPdfDetectedInTab(info.isPdf);
      });
      void sendRuntimeMessage<SelectionPayload | null>({
        type: "GET_PENDING_SELECTION",
      }).then((res) => {
        if (res.ok && res.data) {
          applySelectionPayload(res.data);
          void sendRuntimeMessage({ type: "CLEAR_PENDING_SELECTION" });
        }
      });
    }

    const handleMessage = (message: ExtensionMessage) => {
      if (message.type === "SELECTION_EXTRACTED") {
        applySelectionPayload(message.payload);
        if (isExtensionContext()) {
          void sendRuntimeMessage({ type: "CLEAR_PENDING_SELECTION" });
        }
        return;
      }

      if (message.type === "SESSION_UPDATED") {
        const sanitized = sanitizeExtractedText(
          message.payload.text,
          preferences.maxSelectionLength,
        );
        const detected = detectCodeAndMath(sanitized.text);
        setStudyText(sanitized.text);
        setLessonTitle(message.payload.pageTitle || "Captured Study Passage");
        setSourceType(message.payload.sourceType);
        setContainsCode(detected.containsCode);
        setContainsMath(detected.containsMath);
        setTruncated(sanitized.truncated);
        setErrorMessage(null);
        setViewState("ready");
      }
    };

    if (isExtensionContext() && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage);
    }

    return () => {
      if (isExtensionContext() && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleMessage);
      }
    };
  }, [applySelectionPayload, checkBackend, preferences.maxSelectionLength]);

  const updateLanguage = useCallback(
    async (next: LearningLanguage) => {
      const nextMode = deriveDefaultModeForLanguage(
        next,
        preferences.languageMode,
      );
      await updatePreferences({ language: next, languageMode: nextMode });
    },
    [preferences.languageMode, updatePreferences],
  );

  const updateDifficulty = useCallback(
    async (next: DifficultyLevel) => {
      await updatePreferences({ difficultyLevel: next });
    },
    [updatePreferences],
  );

  const updateStudyText = useCallback(
    (nextText: string) => {
      if (!nextText.trim()) {
        setStudyText("");
        setContainsCode(false);
        setContainsMath(false);
        setTruncated(false);
        setViewState("empty");
        return;
      }

      const sanitized = sanitizeExtractedText(
        nextText,
        preferences.maxSelectionLength,
      );
      const detected = detectCodeAndMath(sanitized.text);
      setStudyText(sanitized.text);
      setContainsCode(detected.containsCode);
      setContainsMath(detected.containsMath);
      setTruncated(sanitized.truncated);
      setViewState((prev) => (prev === "empty" ? "ready" : prev));
    },
    [preferences.maxSelectionLength],
  );

  const loadSampleLesson = useCallback(() => {
    const sample = getMockLessonBundle(
      preferences.language,
      preferences.difficultyLevel,
    );
    setStudyText(sample.originalText);
    setLessonTitle(sample.title);
    setSourceType(sample.sourceType);
    setContainsCode(false);
    setContainsMath(false);
    setTruncated(false);
    setErrorMessage(null);
    setViewState("ready");
  }, [preferences.difficultyLevel, preferences.language]);

  const captureActiveTab = useCallback(async () => {
    setErrorMessage(null);
    const tab = await getActiveTab();
    if (!tab?.id) {
      setErrorMessage(
        "Active tab capture is only available inside Chrome. Highlight text on a webpage or edit below.",
      );
      setViewState("error");
      return;
    }

    setViewState("loading");
    const extracted = await extractFromTab(
      tab.id,
      preferences.maxSelectionLength,
    );
    if (!extracted.ok || !extracted.data) {
      setErrorMessage(
        extracted.error ?? "Unable to extract text from the active tab.",
      );
      setViewState("error");
      return;
    }

    setStudyText(extracted.data.text);
    setLessonTitle(extracted.data.pageTitle || "Captured Page");
    setSourceType(extracted.data.sourceType);
    setContainsCode(Boolean(extracted.data.containsCode));
    setContainsMath(Boolean(extracted.data.containsMath));
    setTruncated(Boolean(extracted.data.truncated));
    setViewState("ready");
  }, [preferences.maxSelectionLength]);

  const applyArticleChunk = useCallback(
    (article: ExtractedArticlePayload, chunkIndex: number) => {
      const chunk = article.chunks[chunkIndex] ?? article.chunks[0];
      if (!chunk) return;
      const sanitized = sanitizeExtractedText(
        chunk.text,
        preferences.maxSelectionLength,
      );
      setSelectedChunkIndex(chunkIndex);
      setStudyText(sanitized.text);
      setLessonTitle(
        chunk.heading ? `${article.title} — ${chunk.heading}` : article.title,
      );
      setSourceType("webpage");
      setContainsCode(chunk.containsCode);
      setContainsMath(chunk.containsMath);
      setTruncated(sanitized.truncated);
      setViewState("ready");
    },
    [preferences.maxSelectionLength],
  );

  const extractArticle = useCallback(async () => {
    setErrorMessage(null);
    const tab = await getActiveTab();
    if (!tab?.id) {
      setErrorMessage(
        "Article extraction requires an active Chrome tab. Load the extension in Chrome or paste study text below.",
      );
      setViewState("error");
      return;
    }

    setViewState("loading");
    const result = await extractArticleFromTab(tab.id, {
      maxChunkChars: Math.min(1400, preferences.maxSelectionLength),
      maxTotalChars: 24000,
    });

    if (!result.ok || !result.data || result.data.chunks.length === 0) {
      setErrorMessage(
        result.error ?? "No readable educational article found on this page.",
      );
      setViewState("error");
      return;
    }

    setExtractedArticle(result.data);
    applyArticleChunk(result.data, 0);
  }, [applyArticleChunk, preferences.maxSelectionLength]);

  const selectArticleChunk = useCallback(
    (index: number) => {
      if (!extractedArticle) return;
      applyArticleChunk(extractedArticle, index);
    },
    [applyArticleChunk, extractedArticle],
  );

  const dismissArticlePreview = useCallback(() => {
    setExtractedArticle(null);
    setSelectedChunkIndex(0);
  }, []);

  const applyPdfResult = useCallback(
    (doc: ExtractedPdfDocument) => {
      setPdfDocument(doc);
      setSelectedPdfPage(1);
      setSelectedPdfBlockId(null);

      if (doc.ocrRequired) {
        setErrorMessage(null);
        setViewState("ready");
        return;
      }

      const firstPage = doc.pages.find((p) => p.hasTextLayer) ?? doc.pages[0];
      if (!firstPage || !firstPage.text) {
        setViewState("empty");
        return;
      }

      setSelectedPdfPage(firstPage.pageNumber);
      const sanitized = sanitizeExtractedText(
        firstPage.text,
        preferences.maxSelectionLength,
      );
      setStudyText(sanitized.text);
      setLessonTitle(`${doc.title} (Page ${firstPage.pageNumber})`);
      setSourceType("pdf");
      setContainsCode(firstPage.containsCode);
      setContainsMath(firstPage.containsMath);
      setTruncated(sanitized.truncated);
      setErrorMessage(null);
      setViewState("ready");
    },
    [preferences.maxSelectionLength],
  );

  const uploadPdfFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      setViewState("loading");
      try {
        const result = await extractPdfFromFile(file, {
          maxChunkChars: Math.min(1400, preferences.maxSelectionLength),
        });
        applyPdfResult(result);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to parse PDF file.",
        );
        setViewState("error");
      }
    },
    [applyPdfResult, preferences.maxSelectionLength],
  );

  const extractTabPdf = useCallback(async () => {
    setErrorMessage(null);
    const detected = await detectPdfInActiveTab();
    setPdfDetectedInTab(detected.isPdf);
    if (!detected.isPdf || !detected.url) {
      setErrorMessage(
        "No accessible HTTP(S) PDF detected in the active tab. Use Upload PDF to study local or protected PDFs.",
      );
      setViewState("error");
      return;
    }

    setViewState("loading");
    try {
      const result = await extractPdfFromAccessibleUrl(detected.url, {
        maxChunkChars: Math.min(1400, preferences.maxSelectionLength),
      });
      applyPdfResult(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Cannot access this PDF directly. Download and upload it via Upload PDF.",
      );
      setViewState("error");
    }
  }, [applyPdfResult, preferences.maxSelectionLength]);

  const selectPdfPage = useCallback(
    (pageNumber: number) => {
      if (!pdfDocument) return;
      const page = pdfDocument.pages.find((p) => p.pageNumber === pageNumber);
      if (!page) return;

      setSelectedPdfPage(pageNumber);
      setSelectedPdfBlockId(null);
      if (!page.text) {
        setStudyText("");
        setViewState("empty");
        return;
      }

      const sanitized = sanitizeExtractedText(
        page.text,
        preferences.maxSelectionLength,
      );
      setStudyText(sanitized.text);
      setLessonTitle(`${pdfDocument.title} (Page ${page.pageNumber})`);
      setSourceType("pdf");
      setContainsCode(page.containsCode);
      setContainsMath(page.containsMath);
      setTruncated(sanitized.truncated);
      setViewState("ready");
    },
    [pdfDocument, preferences.maxSelectionLength],
  );

  const selectPdfBlock = useCallback(
    (block: PdfBlock) => {
      if (!pdfDocument) return;
      setSelectedPdfPage(block.pageNumber);
      setSelectedPdfBlockId(block.id);

      const sanitized = sanitizeExtractedText(
        block.text,
        preferences.maxSelectionLength,
      );
      setStudyText(sanitized.text);
      setLessonTitle(`${pdfDocument.title} (Page ${block.pageNumber})`);
      setSourceType("pdf");
      setContainsCode(block.containsCode);
      setContainsMath(block.containsMath);
      setTruncated(sanitized.truncated);
      setViewState("ready");
    },
    [pdfDocument, preferences.maxSelectionLength],
  );

  const selectPdfChunk = useCallback(
    (chunkIndex: number) => {
      if (!pdfDocument) return;
      const chunk = pdfDocument.chunks[chunkIndex];
      if (!chunk) return;

      const sanitized = sanitizeExtractedText(
        chunk.text,
        preferences.maxSelectionLength,
      );
      setSelectedPdfPage(chunk.pageStart);
      setSelectedPdfBlockId(null);
      setStudyText(sanitized.text);
      setLessonTitle(
        `${pdfDocument.title} (pp. ${chunk.pageStart}–${chunk.pageEnd})`,
      );
      setSourceType("pdf");
      setContainsCode(chunk.containsCode);
      setContainsMath(chunk.containsMath);
      setTruncated(sanitized.truncated);
      setViewState("ready");
    },
    [pdfDocument, preferences.maxSelectionLength],
  );

  const dismissPdf = useCallback(() => {
    setPdfDocument(null);
    setSelectedPdfPage(1);
    setSelectedPdfBlockId(null);
  }, []);

  const refreshLesson = useCallback(() => {
    if (!studyText.trim()) {
      setViewState("empty");
      return;
    }
    setErrorMessage(null);
    setViewState("loading");
    window.setTimeout(() => {
      setViewState("ready");
    }, 300);
  }, [studyText]);

  const speakPassage = useCallback(() => {
    if (!studyText.trim() || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(studyText.slice(0, 500));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [studyText]);

  const lesson: MockLessonBundle = useMemo(
    () =>
      getMockLessonBundle(
        preferences.language,
        preferences.difficultyLevel,
        studyText,
        lessonTitle,
      ),
    [
      lessonTitle,
      preferences.difficultyLevel,
      preferences.language,
      studyText,
    ],
  );

  return {
    preferences,
    history,
    preferencesError,
    language: preferences.language,
    languageMode: preferences.languageMode,
    difficultyLevel: preferences.difficultyLevel,
    theme: preferences.theme,
    activeTab,
    sourceType,
    lessonTitle,
    studyText,
    containsCode,
    containsMath,
    truncated,
    extractedArticle,
    selectedChunkIndex,
    pdfDocument,
    selectedPdfPage,
    selectedPdfBlockId,
    pdfDetectedInTab,
    viewState,
    errorMessage,
    apiOnline,
    checkingHealth,
    lesson,
    setActiveTab,
    updateLanguage,
    updateDifficulty,
    updatePreferences,
    toggleTheme,
    resetAllPreferences,
    clearHistory,
    exportSettingsJson,
    updateStudyText,
    loadSampleLesson,
    captureActiveTab,
    extractArticle,
    selectArticleChunk,
    dismissArticlePreview,
    uploadPdfFile,
    extractTabPdf,
    selectPdfPage,
    selectPdfBlock,
    selectPdfChunk,
    dismissPdf,
    refreshLesson,
    speakPassage,
    checkBackend,
  };
}
