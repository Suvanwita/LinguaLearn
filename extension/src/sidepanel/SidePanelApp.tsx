import { useState } from "react";
import { ArticlePreviewCard } from "../components/ArticlePreviewCard";
import { ConceptCard } from "../components/ConceptCard";
import { DifficultySelector } from "../components/DifficultySelector";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { Header } from "../components/Header";
import { LanguageSelector } from "../components/LanguageSelector";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { OriginalContentCard } from "../components/OriginalContentCard";
import { PdfStudyCard } from "../components/PdfStudyCard";
import { QuizComponent } from "../components/QuizComponent";
import { SettingsScreen } from "../components/SettingsScreen";
import { SimplifiedExplanationCard } from "../components/SimplifiedExplanationCard";
import { TabNavigation } from "../components/TabNavigation";
import { TranslationCard } from "../components/TranslationCard";
import { VocabularyCards } from "../components/VocabularyCards";
import { useLessonWorkspace } from "../hooks/useLessonWorkspace";

export default function SidePanelApp() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    preferences,
    history,
    preferencesError,
    language,
    languageMode,
    difficultyLevel,
    theme,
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
  } = useLessonWorkspace();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="sticky top-0 z-20">
        <Header
          subtitle="Interactive Study Workspace"
          language={language}
          languageMode={languageMode}
          theme={theme}
          onToggleTheme={toggleTheme}
          apiOnline={apiOnline}
          checkingHealth={checkingHealth}
          onRefreshHealth={() => void checkBackend()}
          settingsOpen={settingsOpen}
          onToggleSettings={() => setSettingsOpen((prev) => !prev)}
        />
      </div>

      <main className="mx-auto max-w-2xl space-y-4 p-3 sm:p-4">
        {settingsOpen ? (
          <SettingsScreen
            preferences={preferences}
            history={history}
            error={preferencesError}
            onUpdate={updatePreferences}
            onReset={resetAllPreferences}
            onExportJson={exportSettingsJson}
            onClearHistory={clearHistory}
            onClose={() => setSettingsOpen(false)}
          />
        ) : (
          <>
            <section className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <LanguageSelector
                  value={language}
                  onChange={(next) => void updateLanguage(next)}
                />
                <DifficultySelector
                  value={difficultyLevel}
                  onChange={(next) => void updateDifficulty(next)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void extractArticle()}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:opacity-95"
                >
                  Extract Article
                </button>
                <button
                  type="button"
                  onClick={refreshLesson}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Refresh Lesson View
                </button>
              </div>
            </section>

            {extractedArticle && (
              <ArticlePreviewCard
                article={extractedArticle}
                selectedChunkIndex={selectedChunkIndex}
                onSelectChunk={selectArticleChunk}
                onDismiss={dismissArticlePreview}
              />
            )}

            <PdfStudyCard
              pdfDocument={pdfDocument}
              selectedPageNumber={selectedPdfPage}
              selectedBlockId={selectedPdfBlockId}
              pdfDetectedInTab={pdfDetectedInTab}
              onUploadPdf={uploadPdfFile}
              onExtractTabPdf={extractTabPdf}
              onSelectPage={selectPdfPage}
              onSelectBlock={selectPdfBlock}
              onSelectChunk={selectPdfChunk}
              onDismissPdf={dismissPdf}
            />

            <OriginalContentCard
              title={lessonTitle}
              text={studyText}
              sourceType={sourceType}
              containsCode={containsCode}
              containsMath={containsMath}
              truncated={truncated}
              maxLength={preferences.maxSelectionLength}
              isLoading={viewState === "loading"}
              onChangeText={updateStudyText}
              onCaptureTab={() => void captureActiveTab()}
              onSpeak={speakPassage}
            />

            <TabNavigation
              activeTab={activeTab}
              onSelect={setActiveTab}
              counts={{
                translate: lesson.translationSegments.length,
                vocabulary: lesson.vocabulary.length,
                concepts: lesson.concepts.length,
                quiz: lesson.quiz.length,
              }}
            />

            {viewState === "loading" && <LoadingSkeleton cards={2} />}

            {viewState === "error" && (
              <ErrorState
                title="Could not load page content"
                message={
                  errorMessage ??
                  "An unexpected error occurred while reading the page."
                }
                onRetry={loadSampleLesson}
              />
            )}

            {viewState === "empty" && (
              <EmptyState
                title="No study text yet"
                description="Click Extract Article, highlight text on any webpage, or load our sample lesson."
                actionLabel="Load Sample Lesson"
                onAction={loadSampleLesson}
              />
            )}

            {viewState === "ready" && (
              <div className="pb-6">
                {activeTab === "translate" && (
                  <TranslationCard
                    language={language}
                    languageMode={languageMode}
                    segments={lesson.translationSegments}
                  />
                )}

                {activeTab === "explain" && (
                  <SimplifiedExplanationCard
                    difficultyLevel={difficultyLevel}
                    summary={lesson.simplifiedSummary}
                    keyTakeaways={lesson.keyTakeaways}
                    analogyNote={lesson.analogyNote}
                  />
                )}

                {activeTab === "vocabulary" && (
                  <VocabularyCards terms={lesson.vocabulary} />
                )}

                {activeTab === "concepts" && (
                  <ConceptCard concepts={lesson.concepts} />
                )}

                {activeTab === "quiz" && <QuizComponent questions={lesson.quiz} />}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
