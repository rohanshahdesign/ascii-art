"use client";

import { useId, useState } from "react";
import { RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ColorPickerPopover } from "@/components/ui/color-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsItem, TabsPanel } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULTS, FRAMES, LETTER_SETS, PALETTES, type Frame, type Settings } from "@/lib/ascii/settings";
import type { Source } from "@/lib/ascii/source";

type Props = {
  settings: Settings;
  change: (next: Partial<Settings>) => void;
  source: Source | null;
  sample: string | null;
  samples: readonly { id: string; name: string }[];
  onSample: (id: string) => void;
  onPick: () => void;
  longest: number;
  busy: boolean;
};

const percent = (v: number) => `${Math.round(v * 100)}%`;

export function Controls(p: Props) {
  const { settings: s, change } = p;
  const [tab, setTab] = useState(0);
  const id = useId();
  return (
    <div className="isolate flex-1 lg:min-h-0 lg:overflow-y-auto" inert={p.busy}>
      <div className={`flex flex-col gap-6 p-4 transition-opacity ${p.busy ? "opacity-50" : ""}`}>
        <section className="flex flex-col gap-2">
          <Button variant={p.sample ? "primary" : "secondary"} leadingIcon={Upload} onClick={p.onPick} className="w-full">
            {p.source && !p.sample ? "Change photo or video" : "Add a photo or video"}
          </Button>
          <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
            <span className="min-w-0 truncate">
              {p.source && !p.sample ? p.source.name : "Your files stay on this device."}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              Try
              {p.samples.map((x) => (
                <Button
                  key={x.id}
                  size="compact"
                  variant="ghost"
                  active={p.sample === x.id}
                  aria-pressed={p.sample === x.id}
                  onClick={() => p.onSample(x.id)}
                >
                  {x.name}
                </Button>
              ))}
            </span>
          </div>
        </section>

        <Tabs selectedIndex={tab} onSelect={setTab} idPrefix={id} aria-label="Settings">
          <TabsItem index={0} label="Look" />
          <TabsItem index={1} label="Frame" />
          <TabsItem index={2} label="Words" />
        </Tabs>

        <TabsPanel index={0} selectedIndex={tab} idPrefix={id}>
          {tab === 0 && <Look s={s} change={change} />}
        </TabsPanel>
        <TabsPanel index={1} selectedIndex={tab} idPrefix={id}>
          {tab === 1 && <Framing {...p} />}
        </TabsPanel>
        <TabsPanel index={2} selectedIndex={tab} idPrefix={id}>
          {tab === 2 && <Words s={s} change={change} />}
        </TabsPanel>
      </div>
    </div>
  );
}

function Look({ s, change }: Pick<Props, "change"> & { s: Settings }) {
  const colour = (key: "night" | "shade" | "mid" | "light", label: string) => (
    <ColorPickerPopover
      key={key}
      triggerLabel={label}
      triggerShowValue={false}
      size="compact"
      value={s.palette[key]}
      onValueChange={(_, c) => change({ palette: { ...s.palette, id: "yours", [key]: c.hex.slice(0, 7) } })}
    />
  );
  return (
    <div className="flex flex-col gap-6">
      <Group title="Colour">
        <div role="radiogroup" aria-label="Palette" className="grid grid-cols-4 gap-2">
          {PALETTES.map((x) => {
            const on = s.palette.id === x.id;
            return (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => change({ palette: x })}
                className="group flex flex-col gap-1.5 rounded-lg text-left outline-none"
              >
                <span
                  aria-hidden
                  style={{ background: x.night }}
                  className={`flex h-12 items-center justify-center rounded-lg font-mono text-[15px] font-bold tracking-tight ring-offset-2 ring-offset-surface-2 transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-[var(--focus-ring)] ${on ? "ring-2 ring-foreground" : "ring-1 ring-border group-hover:ring-2"}`}
                >
                  <span style={{ color: x.shade }}>+</span>
                  <span style={{ color: x.mid }}>o0</span>
                  <span style={{ color: x.light }}>@</span>
                </span>
                <span className={`truncate text-caption ${on ? "text-foreground" : "text-muted-foreground"}`}>{x.name}</span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {colour("night", "Background")}
          {colour("shade", "Shadows")}
          {colour("mid", "Middle")}
          {colour("light", "Highlights")}
        </div>
        <Slide label="Picture's own colour" value={s.ownColour} min={0} max={1} step={0.01} format={percent} set={(ownColour) => change({ ownColour })} />
      </Group>

      <Group title="Letters">
        <Select value={s.letterSet} onValueChange={(letterSet) => change({ letterSet })}>
          <SelectTrigger aria-label="Letter set" className="w-full" />
          <SelectContent>
            {LETTER_SETS.map((l, i) => (
              <SelectItem key={l.id} index={i} value={l.id}>{l.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {s.letterSet === "custom" && (
          <Labelled label="Thin to dense, starting with a space">
            {(id) => (
              <Input id={id} className="font-mono" value={s.customLetters} maxLength={60} spellCheck={false} onChange={(e) => change({ customLetters: e.target.value })} />
            )}
          </Labelled>
        )}
        <Slide label="Size" value={s.size} min={7} max={36} step={1} format={(v) => `${v}px`} set={(size) => change({ size })} />
        <Slide label="Contrast" value={s.contrast} min={0.5} max={2.5} step={0.05} format={percent} set={(contrast) => change({ contrast })} />
        <Slide label="Brightness" value={s.lift} min={-0.4} max={0.4} step={0.01} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`} set={(lift) => change({ lift })} />
        <Slide label="Fill behind letters" value={s.wash} min={0} max={1} step={0.01} format={percent} set={(wash) => change({ wash })} />
        <Slide label="Glow" value={s.glow} min={0} max={1.5} step={0.01} format={percent} set={(glow) => change({ glow })} />
        <Switch label="Swap light and dark" checked={s.flip} onToggle={() => change({ flip: !s.flip })} />
      </Group>

      <Button
        variant="ghost"
        size="compact"
        leadingIcon={RotateCcw}
        className="self-start"
        onClick={() => {
          const { palette, ownColour, letterSet, size, contrast, lift, wash, glow, flip } = DEFAULTS;
          change({ palette, ownColour, letterSet, size, contrast, lift, wash, glow, flip });
        }}
      >
        Reset look
      </Button>
    </div>
  );
}

function Framing({ settings: s, change, source, longest }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <Group title="Shape">
        <div role="radiogroup" aria-label="Shape" className="grid grid-cols-2 gap-2">
          {FRAMES.map((f) => {
            const on = s.frame === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => change({ frame: f.id })}
                className={`flex items-center gap-3 rounded-lg p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${on ? "bg-active" : "bg-hover hover:bg-active"}`}
              >
                <FrameIcon id={f.id} on={on} />
                <span className="min-w-0">
                  <span className="block text-body font-medium">{f.name}</span>
                  <span className="block text-caption text-muted-foreground">{f.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Group>
      <Group title="Position">
        <Slide label="Zoom" value={s.zoom} min={0.4} max={4} step={0.05} format={(v) => `${v.toFixed(2)}×`} set={(zoom) => change({ zoom })} />
        <p className="text-caption text-muted-foreground">Drag the preview to move the picture.</p>
      </Group>
      <Group title="Motion">
        <Slide label="Slow pull-back" value={s.drift} min={0} max={1} step={0.01} format={percent} set={(drift) => change({ drift })} />
        <Switch label="Drifting specks" checked={s.dust} onToggle={() => change({ dust: !s.dust })} />
        {longest > 1 && (
          <Slide
            label={source?.kind === "video" ? "Use the first" : "Length"}
            value={Math.min(s.seconds, longest)}
            min={1}
            max={longest}
            step={1}
            format={(v) => `${v}s`}
            set={(seconds) => change({ seconds })}
          />
        )}
      </Group>
    </div>
  );
}

function Words({ s, change }: Pick<Props, "change"> & { s: Settings }) {
  const line = (key: "hook" | "closing" | "handle", label: string, placeholder: string) => (
    <Labelled label={label}>
      {(id) => (
        <Input id={id} value={s[key]} maxLength={60} placeholder={placeholder} onChange={(e) => change({ [key]: e.target.value })} />
      )}
    </Labelled>
  );
  return (
    <div className="flex flex-col gap-4">
      {line("hook", "Opening line", "Leave empty for none")}
      {line("closing", "Closing line", "Leave empty for none")}
      {line("handle", "Handle, always on screen", "@yourname")}
      {s.frame === "reel" ? (
        <Labelled label="Code in the panel">
          {(id) => (
            <>
              <Textarea
                id={id}
                rows={8}
                spellCheck={false}
                className="font-mono"
                value={s.code}
                placeholder="Paste your own code"
                onChange={(e) => change({ code: e.target.value })}
              />
              <p className="text-caption text-muted-foreground">
                Empty shows the shader that is drawing your picture.
              </p>
            </>
          )}
        </Labelled>
      ) : null}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-body font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Labelled({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body text-muted-foreground">{label}</label>
      {children(id)}
    </div>
  );
}

function Slide(p: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; set: (v: number) => void;
}) {
  return (
    <Slider
      variant="scrubber"
      label={p.label}
      value={p.value}
      min={p.min}
      max={p.max}
      step={p.step}
      formatValue={p.format}
      onChange={(v) => p.set(v as number)}
    />
  );
}

function FrameIcon({ id, on }: { id: Frame; on: boolean }) {
  const box = { reel: [6, 2, 12, 20], full: [6, 2, 12, 20], square: [4, 4, 16, 16], original: [2, 5, 20, 14] }[id];
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden className={`shrink-0 ${on ? "" : "text-muted-foreground"}`}>
      <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx="2.5" strokeDasharray={id === "original" ? "3 2.5" : undefined} />
      {id === "reel" && <path d="M6 15.5h12M9 18.5h5" />}
    </svg>
  );
}
