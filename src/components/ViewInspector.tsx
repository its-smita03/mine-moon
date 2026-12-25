import { useEffect, useState } from "react";
import { BookmarkCheck, Copy, RotateCcw, X } from "lucide-react";

import type { SceneTelemetry } from "@/lib/view-defaults";
import type { MoonEngine, MoonView } from "@/lib/viewport-input";

type Props = {
  view: MoonView;
  engineRef: React.RefObject<MoonEngine | null>;
  hasCustomDefault: boolean;
  onSetDefault: () => void;
  onRestoreDefault: () => void;
  onClose: () => void;
};

export function ViewInspector({
  view,
  engineRef,
  hasCustomDefault,
  onSetDefault,
  onRestoreDefault,
  onClose,
}: Props) {
  const [snapshot, setSnapshot] = useState<SceneTelemetry | null>(null);
  const [feedback, setFeedback] = useState<"saved" | "copied" | null>(null);

  useEffect(() => {
    const sync = () => {
      const next = engineRef.current?.getSnapshot() ?? null;
      if (next) setSnapshot(next);
    };
    sync();
    const id = window.setInterval(sync, 120);
    return () => window.clearInterval(id);
  }, [engineRef, view]);

  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => setFeedback(null), 1600);
    return () => window.clearTimeout(id);
  }, [feedback]);

  const handleSetDefault = () => {
    onSetDefault();
    setFeedback("saved");
  };

  const handleCopy = async () => {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(snapshot.preset, null, 2));
      setFeedback("copied");
    } catch {
      // Clipboard unavailable (e.g. insecure context)
    }
  };

  return (
    <section
      aria-label="View Inspector"
      className="pointer-events-auto w-full max-w-sm rounded-2xl border border-border bg-glass p-3.5 text-xs shadow-moonlight backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <span className="text-[0.65rem] font-medium tracking-[0.22em] text-primary uppercase">
          View Inspector
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {snapshot && (
        <dl className="space-y-1.5 border-y border-border py-2.5 text-[0.7rem]">
          <div className="flex items-center justify-between gap-3">
            <dt className="tracking-[0.14em] text-muted-foreground uppercase">Zoom</dt>
            <dd className="font-mono text-foreground tabular-nums">{snapshot.zoom.toFixed(2)}×</dd>
          </div>
          {snapshot.details.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <dt className="tracking-[0.14em] text-muted-foreground uppercase">{row.label}</dt>
              <dd className="truncate font-mono text-foreground tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSetDefault}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-[0.68rem] font-medium tracking-[0.14em] text-primary-foreground uppercase transition-opacity hover:opacity-90"
        >
          <BookmarkCheck className="size-3.5" aria-hidden="true" />
          {feedback === "saved" ? "Saved!" : "Set Default"}
        </button>

        <button
          type="button"
          onClick={handleCopy}
          title="Copy preset JSON"
          className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[0.68rem] tracking-[0.14em] text-foreground uppercase transition-colors hover:bg-accent"
        >
          <Copy className="size-3" aria-hidden="true" />
          {feedback === "copied" ? "Copied" : "Copy"}
        </button>

        {hasCustomDefault && (
          <button
            type="button"
            onClick={onRestoreDefault}
            title="Restore built-in default"
            className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-[0.68rem] tracking-[0.14em] text-muted-foreground uppercase transition-colors hover:bg-accent hover:text-foreground"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
