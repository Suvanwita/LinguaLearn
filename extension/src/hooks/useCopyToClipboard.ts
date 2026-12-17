import { useCallback, useRef, useState } from "react";

export function useCopyToClipboard(resetDelayMs = 1800) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  const copy = useCallback(
    async (text: string) => {
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopied(false);
        }, resetDelayMs);
      } catch {
        setCopied(false);
      }
    },
    [resetDelayMs],
  );

  return { copied, copy };
}
