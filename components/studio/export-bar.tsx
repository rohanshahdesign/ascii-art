"use client";

import { Copy, Download, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type ExportState =
  | { kind: "idle" }
  | { kind: "working"; k: number }
  | { kind: "done"; text: string; note?: string }
  | { kind: "failed"; text: string };

export function ExportBar(props: {
  state: ExportState;
  ready: boolean;
  /** Saving is the main action once the picture is the visitor's own. */
  lead: boolean;
  seconds: number;
  onVideo: () => void;
  onStop: () => void;
  onImage: () => void;
  onText: () => void;
}) {
  const { state, ready } = props;
  const working = state.kind === "working";
  return (
    <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t border-border bg-surface-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div aria-live="polite" className="contents">
        {(state.kind === "done" || state.kind === "failed") && (
          <div className="text-caption">
            <p className={state.kind === "failed" ? "text-destructive" : "text-foreground"}>{state.text}</p>
            {state.kind === "done" && state.note && <p className="mt-1 text-muted-foreground">{state.note}</p>}
          </div>
        )}
      </div>
      {working ? (
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Making your video"
            aria-valuenow={Math.round(state.k * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-active"
          >
            <div
              className="h-full origin-left rounded-full bg-[var(--fluid-accent)] transition-transform duration-150"
              style={{ transform: `scaleX(${state.k})` }}
            />
          </div>
          <span className="w-9 text-right font-mono text-caption tabular-nums">{Math.round(state.k * 100)}%</span>
          <Button variant="secondary" onClick={props.onStop}>Stop</Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button className="flex-1" variant={props.lead ? "primary" : "secondary"} leadingIcon={Download} disabled={!ready} onClick={props.onVideo}>
            Save video
          </Button>
          <Button variant="secondary" leadingIcon={ImageIcon} disabled={!ready} onClick={props.onImage}>
            PNG
          </Button>
          <Button variant="secondary" leadingIcon={Copy} disabled={!ready} onClick={props.onText}>
            Text
          </Button>
        </div>
      )}
    </div>
  );
}
