import type { WorkspaceTabId } from "../types/learning";

interface TabNavigationProps {
  activeTab: WorkspaceTabId;
  onSelect: (tab: WorkspaceTabId) => void;
  counts?: Partial<Record<WorkspaceTabId, number>>;
}

const TABS: { id: WorkspaceTabId; label: string }[] = [
  { id: "translate", label: "Translate" },
  { id: "explain", label: "Explain" },
  { id: "vocabulary", label: "Vocabulary" },
  { id: "concepts", label: "Concepts" },
  { id: "quiz", label: "Quiz" },
];

export function TabNavigation({
  activeTab,
  onSelect,
  counts,
}: TabNavigationProps) {
  return (
    <nav
      aria-label="Study workspace sections"
      className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200/90 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {TABS.map((tab) => {
        const active = activeTab === tab.id;
        const count = counts?.[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center justify-center rounded-xl px-1 py-2 text-[11px] font-semibold transition sm:flex-row sm:gap-1 ${
              active
                ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            }`}
          >
            <span className="truncate">{tab.label}</span>
            {count !== undefined && (
              <span
                className={`hidden rounded-full px-1.5 py-0.2 text-[9px] sm:inline-block ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
