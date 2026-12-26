"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import { spring } from "@/lib/springs";
import { Composer } from "@/lib/ascii/composer";
import { fileName, makeVideo, save } from "@/lib/ascii/export";
import { DEFAULTS, PALETTES, type Settings } from "@/lib/ascii/settings";
import { closeSource, openFile, type Source } from "@/lib/ascii/source";
import { Controls } from "./controls";
import { ExportBar, type ExportState } from "./export-bar";

export const SAMPLES = [
  { id: "whale", name: "Whale", palette: "deep", ownColour: 0, hook: "i wrote a whale." },
  { id: "robots", name: "Robots", palette: "neon", ownColour: 0.9, hook: "i wrote two robots." },
] as const;

const LONGEST = 60;

export function Studio() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const composer = useRef<Composer | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const live = useRef({ settings: DEFAULTS, seconds: 8, playing: true, source: null as Source | null, t: 0, busy: false });
  const job = useRef(0);
  const stop = useRef<AbortController | null>(null);

  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [source, setSource] = useState<Source | null>(null);
  const [sample, setSample] = useState<string | null>("whale");
  const [playing, setPlaying] = useState(true);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [work, setWork] = useState<ExportState>({ kind: "idle" });

  const seconds =
    source?.kind === "video"
      ? Math.max(0.5, Math.min(source.seconds, settings.seconds, LONGEST))
      : settings.seconds;
  const longest = source?.kind === "video" ? Math.min(LONGEST, Math.max(1, Math.floor(source.seconds))) : 30;

  live.current.settings = settings;
  live.current.seconds = seconds;
  live.current.playing = playing;
  live.current.busy = work.kind === "working";

  const change = useCallback((next: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...next }));
    setWork((w) => (w.kind === "working" ? w : { kind: "idle" }));
  }, []);

  const open = useCallback(async (blob: Blob, name: string, asSample?: string) => {
    const mine = ++job.current;
    setError(null);
    try {
      const next = await openFile(blob, name);
      if (mine !== job.current) return closeSource(next);
      if (live.current.source) closeSource(live.current.source);
      live.current.source = next;
      live.current.t = 0;
      const c = (composer.current ??= new Composer(canvas.current!, next));
      if (next.kind === "image") c.setPicture(next.image, next.w, next.h);
      else {
        c.setPicture(next.video, next.w, next.h);
        next.video.play().catch(() => {});
      }
      setSource(next);
      setSample(asSample ?? null);
      setPlaying(true);
      setWork({ kind: "idle" });
      setSettings((s) => ({
        ...s,
        zoom: 1, panX: 0, panY: 0,
        drift: next.kind === "image" ? 0.35 : 0,
        seconds: next.kind === "image" ? 10 : Math.min(LONGEST, Math.max(1, Math.floor(next.seconds))),
        ...(asSample ? {} : { ownColour: s.palette.id === "neon" ? 0 : s.ownColour, hook: s.hook.startsWith("i wrote") ? DEFAULTS.hook : s.hook }),
      }));
    } catch (e) {
      if (mine === job.current) setError(e instanceof Error ? e.message : "That file couldn't be opened.");
    }
  }, []);

  const openSample = useCallback(async (id: string) => {
    const s = SAMPLES.find((x) => x.id === id)!;
    setSample(id);
    const probe = document.createElement("video");
    const ext = probe.canPlayType('video/mp4; codecs="avc1.42E01E"') ? "mp4" : "webm";
    try {
      const res = await fetch(`/samples/${id}.${ext}`);
      if (!res.ok) throw new Error();
      const palette = PALETTES.find((p) => p.id === s.palette)!;
      setSettings((old) => ({ ...old, palette, ownColour: s.ownColour, hook: s.hook }));
      await open(await res.blob(), `${id}.${ext}`, id);
    } catch {
      setError("The sample didn't load. You can still add your own file.");
    }
  }, [open]);

  // first picture, once the letters' font is ready
  useEffect(() => {
    let gone = false;
    const fonts = ["700 12px", "500 40px", "400 23px"].map((f) => document.fonts.load(`${f} "JetBrains Mono"`));
    Promise.allSettled(fonts).then(() => {
      if (!gone) openSample("whale");
    });
    return () => {
      gone = true;
    };
  }, [openSample]);

  // the preview loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let shown = 0;
    let broken = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const s = live.current;
      const c = composer.current;
      const gap = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!c || !s.source || s.busy || broken) return;
      if (s.source.kind === "video") {
        const v = s.source.video;
        if (s.playing && v.paused && !v.seeking) v.play().catch(() => {});
        if (!s.playing && !v.paused) v.pause();
        if (v.ended || v.currentTime >= s.seconds) {
          v.currentTime = 0;
          if (s.playing) v.play().catch(() => {});
        }
        s.t = Math.min(v.currentTime, s.seconds);
        if (v.readyState >= 2) c.setPicture(v, s.source.w, s.source.h);
      } else if (s.playing) s.t = (s.t + gap) % s.seconds;
      try {
        c.draw(s.settings, s.t, s.seconds);
      } catch (e) {
        broken = true;
        setError(e instanceof Error ? e.message : "The preview stopped working. Reload the page.");
      }
      if (now - shown > 100) {
        shown = now;
        setClock(s.t);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const seekTo = (t: number) => {
    live.current.t = t;
    setClock(t);
    if (live.current.source?.kind === "video") live.current.source.video.currentTime = t;
  };

  // drop or paste anywhere
  useEffect(() => {
    let depth = 0;
    const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (hasFile(e)) { depth++; setDropping(true); } };
    const leave = (e: DragEvent) => { if (hasFile(e) && --depth <= 0) { depth = 0; setDropping(false); } };
    const over = (e: DragEvent) => { if (hasFile(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth = 0;
      setDropping(false);
      const f = e.dataTransfer?.files[0];
      if (f && !live.current.busy) open(f, f.name);
    };
    const paste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files[0];
      if (f && !live.current.busy) open(f, f.name || "pasted.png");
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    addEventListener("paste", paste);
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
      removeEventListener("paste", paste);
    };
  }, [open]);

  // drag the picture to reframe it
  const grab = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" && settings.zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX, y: e.clientY, px: settings.panX, py: settings.panY };
  };
  const onMove = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(-1, n));
    change({
      panX: clamp(g.px + ((e.clientX - g.x) / r.width) * 2.4),
      panY: clamp(g.py + ((e.clientY - g.y) / r.height) * 2.4),
    });
  };

  const exportVideo = async () => {
    if (!source) return;
    const quit = new AbortController();
    stop.current = quit;
    if (source.kind === "video") source.video.pause();
    setWork({ kind: "working", k: 0 });
    try {
      let shown = 0;
      const made = await makeVideo(source, settings, seconds, (k) => {
        if (performance.now() - shown > 120) {
          shown = performance.now();
          setWork({ kind: "working", k });
        }
      }, quit.signal);
      save(made.blob, made.name);
      setWork({ kind: "done", text: `Saved ${made.name}`, note: made.note });
    } catch (e) {
      if (quit.signal.aborted) setWork({ kind: "idle" });
      else setWork({ kind: "failed", text: e instanceof Error ? e.message : "The video couldn't be made." });
    }
  };

  const exportImage = () => {
    if (!source) return;
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const name = fileName(source, "png");
      save(b, name);
      setWork({ kind: "done", text: `Saved ${name}` });
    }, "image/png");
  };

  const copyText = async () => {
    const c = composer.current;
    if (!c) return;
    const { width, art } = c.shape(settings);
    const text = c.engine.toText(settings, width, art, live.current.t / seconds);
    try {
      await navigator.clipboard.writeText(text);
      setWork({ kind: "done", text: "Copied as text. Paste it in a monospace font." });
    } catch {
      setWork({ kind: "failed", text: "The browser blocked copying. Allow clipboard access and try again." });
    }
  };

  const busy = work.kind === "working";

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row lg:overflow-hidden">
      <main className="flex min-w-0 flex-1 flex-col px-4 pb-4 pt-4 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-background lg:p-6">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-subtitle font-semibold">ASCII Art</h1>
          <a
            href="https://www.instagram.com/rohanxmakes"
            target="_blank"
            rel="noreferrer"
            className="rounded-md text-body text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            by @rohanxmakes
          </a>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center py-4 max-lg:h-[46dvh] max-lg:flex-none lg:py-6">
          <canvas
            ref={canvas}
            width={1080}
            height={1920}
            aria-label="Preview of your picture drawn in letters"
            role="img"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={() => (grab.current = null)}
            onPointerCancel={() => (grab.current = null)}
            className={`max-h-full max-w-full cursor-grab rounded-xl shadow-surface-5 transition-opacity duration-300 active:cursor-grabbing ${source ? "opacity-100" : "opacity-0"} ${settings.zoom > 1 ? "touch-none" : ""}`}
          />
          <AnimatePresence>
            {error && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={spring.moderate}
                className="absolute bottom-6 max-w-sm rounded-xl bg-surface-5 px-4 py-3 text-center text-body shadow-surface-5"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          <Tooltip content={playing ? "Pause" : "Play"}>
            <Button
              size="icon"
              variant="secondary"
              aria-label={playing ? "Pause" : "Play"}
              disabled={busy || !source}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
          </Tooltip>
          <Slider
            className="flex-1"
            aria-label="Position"
            value={Math.min(clock, seconds)}
            min={0}
            max={seconds}
            step={0.05}
            showValue={false}
            formatValue={(v) => `${v.toFixed(1)}s`}
            disabled={busy || !source}
            onChange={(v) => {
              setPlaying(false);
              seekTo(v as number);
            }}
          />
          <span className="w-20 text-right font-mono text-caption tabular-nums text-muted-foreground">
            {clock.toFixed(1)} / {seconds.toFixed(0)}s
          </span>
        </div>
      </main>

      <aside
        aria-label="Settings"
        className="flex w-full flex-col bg-surface-2 lg:w-[376px] lg:border-l lg:border-border"
      >
        <input
          ref={picker}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) open(f, f.name);
          }}
        />
        <Controls
          settings={settings}
          change={change}
          source={source}
          sample={sample}
          samples={SAMPLES}
          onSample={openSample}
          onPick={() => picker.current?.click()}
          longest={longest}
          busy={busy}
        />
        <ExportBar
          state={work}
          ready={!!source}
          lead={!sample}
          seconds={seconds}
          onVideo={exportVideo}
          onStop={() => stop.current?.abort()}
          onImage={exportImage}
          onText={copyText}
        />
      </aside>

      <AnimatePresence>
        {dropping && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={spring.fast}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-surface-1/85 p-6"
          >
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--fluid-accent)]">
              <Upload size={24} aria-hidden />
              <p className="text-title font-medium">Drop it to turn it into letters</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
