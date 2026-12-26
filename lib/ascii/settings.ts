export type Palette = {
  id: string;
  name: string;
  night: string;
  shade: string;
  mid: string;
  light: string;
};

export const PALETTES: Palette[] = [
  { id: "deep", name: "Deep sea", night: "#050B1C", shade: "#185874", mid: "#4FA3B0", light: "#FFF6DE" },
  { id: "neon", name: "Neon", night: "#0C041C", shade: "#7A1470", mid: "#FF4FA3", light: "#FFE39A" },
  { id: "phosphor", name: "Phosphor", night: "#030B07", shade: "#0E4A2B", mid: "#37C978", light: "#E4FFD9" },
  { id: "ember", name: "Ember", night: "#120706", shade: "#6B1F14", mid: "#E8703A", light: "#FFEBC2" },
  { id: "bone", name: "Bone", night: "#0B0B0D", shade: "#45464D", mid: "#A7A6A3", light: "#FBF8F1" },
  { id: "lilac", name: "Lilac", night: "#0D0B1F", shade: "#3D3A86", mid: "#9A8CF0", light: "#FFE4F1" },
  { id: "paper", name: "Paper", night: "#F1ECE0", shade: "#20242C", mid: "#4A5568", light: "#A9A79C" },
  { id: "blueprint", name: "Blueprint", night: "#0B2A6B", shade: "#2F5BB8", mid: "#8FB4F5", light: "#FFFFFF" },
];

export const LETTER_SETS = [
  { id: "classic", name: "Classic", chars: " .`:-~=+*coaexO0#%@" },
  { id: "code", name: "Code", chars: " .,:;/|!<>{}[]()=+*&%$#@" },
  { id: "binary", name: "Binary", chars: " ..::1100" },
  { id: "blocks", name: "Blocks", chars: " ░▒▓█" },
  { id: "dots", name: "Dots", chars: " ·∙•●" },
  { id: "custom", name: "Your own", chars: "" },
] as const;

export type Frame = "reel" | "full" | "square" | "original";

export const FRAMES: { id: Frame; name: string; hint: string }[] = [
  { id: "reel", name: "Reel + code", hint: "9:16 with scrolling code" },
  { id: "full", name: "Full 9:16", hint: "Picture fills the screen" },
  { id: "square", name: "Square", hint: "1:1" },
  { id: "original", name: "Original", hint: "Keeps your shape" },
];

export type Settings = {
  palette: Omit<Palette, "id" | "name"> & { id: string };
  ownColour: number;
  letterSet: string;
  customLetters: string;
  size: number;
  contrast: number;
  lift: number;
  wash: number;
  glow: number;
  flip: boolean;
  frame: Frame;
  zoom: number;
  panX: number;
  panY: number;
  drift: number;
  dust: boolean;
  hook: string;
  closing: string;
  handle: string;
  code: string;
  seconds: number;
};

export const DEFAULTS: Settings = {
  palette: PALETTES[0],
  ownColour: 0,
  letterSet: "classic",
  customLetters: " .:-=+*#%@",
  size: 12,
  contrast: 1.25,
  lift: 0.04,
  wash: 0.4,
  glow: 0.45,
  flip: false,
  frame: "reel",
  zoom: 1,
  panX: 0,
  panY: 0,
  drift: 0.35,
  dust: true,
  hook: "drawn in letters.",
  closing: "made of nothing but text.",
  handle: "",
  code: "",
  seconds: 8,
};

export function lettersOf(s: Settings) {
  const set = LETTER_SETS.find((l) => l.id === s.letterSet);
  const chars = set && set.id !== "custom" ? set.chars : s.customLetters;
  return [...chars].length > 1 ? chars : " " + (chars || "#");
}

/** Output size, and how much of its height the picture takes. */
export function shapeOf(frame: Frame, w: number, h: number) {
  if (frame === "reel") return { width: 1080, height: 1920, art: 1308 };
  if (frame === "full") return { width: 1080, height: 1920, art: 1920 };
  if (frame === "square") return { width: 1080, height: 1080, art: 1080 };
  const k = Math.min(1920 / Math.max(w, h, 1), 1080 / Math.max(1, Math.min(w, h)));
  const even = (n: number) => Math.max(64, Math.round((n * k) / 2) * 2);
  return { width: even(w), height: even(h), art: even(h) };
}

export function rgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length < 6) h = [...h.slice(0, 3)].map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function luma(hex: string) {
  const [r, g, b] = rgb(hex);
  return r * 0.299 + g * 0.587 + b * 0.114;
}
