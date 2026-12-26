import { ease, LetterEngine } from "./engine";
import { luma, rgb, shapeOf, type Settings } from "./settings";
import { LETTERS } from "./shader";

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const LINE = 38;
export const FPS = 30;

export const OWN_CODE = LETTERS.split("\n").slice(1).join("\n");

/** Draws one finished frame: letters, dust, words and the code panel. */
export class Composer {
  readonly engine = new LetterEngine();
  private strip: HTMLCanvasElement | null = null;
  private stripKey = "";
  private panel = document.createElement("canvas");
  private dust = Array.from({ length: 70 }, (_, i) => ({
    x: hash(i * 3.1),
    y: hash(i * 7.7 + 2),
    z: 0.3 + hash(i * 1.9 + 5) * 0.9,
    c: ".+*o"[i % 4],
    p: hash(i * 5.3) * 6.28,
  }));

  constructor(readonly canvas: HTMLCanvasElement, private source: { w: number; h: number }) {}

  setPicture(img: TexImageSource, w: number, h: number) {
    this.source = { w, h };
    this.engine.setPicture(img, w, h);
  }

  shape(s: Settings) {
    return shapeOf(s.frame, this.source.w, this.source.h);
  }

  draw(s: Settings, t: number, seconds: number) {
    const { width, height, art } = this.shape(s);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const g = this.canvas.getContext("2d", { alpha: false })!;
    this.engine.render(s, width, art, t, t / seconds);
    g.globalAlpha = 1;
    g.drawImage(this.engine.canvas, 0, 0);
    if (s.dust) this.drawDust(g, s, t, width, art);
    this.drawWords(g, s, t, seconds, width, art);
    if (art < height) this.drawCode(g, s, t, width, art, height - art);
  }

  private drawDust(g: CanvasRenderingContext2D, s: Settings, t: number, W: number, H: number) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    this.dust.forEach((d, i) => {
      const x = (((d.x + t * 0.006 * d.z) % 1) + 1) % 1;
      const y = (((d.y - t * 0.009 * d.z + 0.01 * Math.sin(t * 0.6 + d.p)) % 1) + 1) % 1;
      const edge = Math.min(1, x * 12, (1 - x) * 12, y * 12, (1 - y) * 12);
      g.globalAlpha = edge * (0.18 + 0.4 * d.z) * (0.65 + 0.35 * Math.sin(t * 1.1 + d.p));
      g.fillStyle = i % 3 ? s.palette.mid : s.palette.light;
      g.font = `500 ${Math.round((10 + 12 * d.z) * (W / 1080))}px ${MONO}`;
      g.fillText(d.c, x * W, y * H);
    });
    g.globalAlpha = 1;
  }

  private drawWords(
    g: CanvasRenderingContext2D, s: Settings, t: number, seconds: number, W: number, H: number,
  ) {
    // clear of Instagram's top bar on tall frames
    const tall = this.canvas.height / W > 1.6;
    const y = tall ? W * 0.243 : H * 0.13;
    const hookEnd = seconds < 5 ? seconds + 1 : Math.min(3.6, seconds * 0.38);
    const closeAt = Math.max(hookEnd + 0.8, seconds - 4.3);
    const paint = (text: string, y: number, max: number, alpha: number, since: number) => {
      if (!text || alpha <= 0.003) return;
      const size = Math.min(max, (W * 0.86) / (text.length * 0.6));
      g.font = `500 ${size}px ${MONO}`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.shadowColor = s.palette.night;
      g.shadowBlur = size * 1.1;
      const step = g.measureText("a").width;
      const letters = [...text];
      const paper = luma(s.palette.night) > 0.5;
      g.fillStyle = paper ? s.palette.shade : s.palette.light;
      letters.forEach((ch, i) => {
        const k = ease((since - i * 0.045) / 0.6);
        g.globalAlpha = alpha * k;
        const x = W / 2 + (i - letters.length / 2) * step;
        const yy = y + (1 - k) * size * 0.18;
        // a firmer halo on paper, where the ink behind is dark
        for (let n = paper ? 5 : 1; n > 0; n--) g.fillText(ch, x, yy);
      });
      g.shadowBlur = 0;
      g.globalAlpha = 1;
    };
    // already on screen at 0:00, so the cover frame has it
    paint(s.hook, y, W * 0.054, 1 - ease((t - hookEnd + 0.8) / 0.8), 9);
    if (seconds >= 5) paint(s.closing, y, W * 0.048, 1, t - closeAt);
    const under = s.hook || s.closing ? W * 0.061 : 0;
    paint(s.handle, y + under, W * 0.028, 0.88, 99);
  }

  private drawCode(
    g: CanvasRenderingContext2D, s: Settings, t: number, W: number, top: number, H: number,
  ) {
    const strip = this.codeStrip(s, W);
    const p = this.panel;
    if (p.width !== W || p.height !== H) {
      p.width = W;
      p.height = H;
    }
    const c = p.getContext("2d")!;
    const page = pageColour(s);
    c.globalAlpha = 1;
    c.fillStyle = page;
    c.fillRect(0, 0, W, H);
    // whole pixels per frame, so the scroll never judders
    const offset = Math.round(t * FPS) * 4 - 2 * LINE;
    const loop = Math.max(strip.height, H + 1);
    for (let y = -(((offset % loop) + loop) % loop); y < H; y += loop) {
      if (offset < 0 && y + loop <= -offset) continue;
      c.drawImage(strip, 0, y);
    }
    const veil = c.createLinearGradient(0, 0, 0, H);
    for (const [at, a] of [[0, 1], [0.1, 0.45], [0.27, 0], [0.42, 0.12], [0.62, 0.45], [1, 0.82]]) {
      veil.addColorStop(at, withAlpha(page, a));
    }
    c.fillStyle = veil;
    c.fillRect(0, 0, W, H);
    g.drawImage(p, 0, top);
    g.globalAlpha = 0.7;
    g.fillStyle = s.palette.mid;
    g.fillRect(0, top, W, 2);
    g.globalAlpha = 1;
  }

  private codeStrip(s: Settings, W: number) {
    const code = s.code.trim() ? s.code : OWN_CODE;
    const key = [code, W, ...Object.values(s.palette)].join("|");
    if (this.strip && key === this.stripKey) return this.strip;
    const lines = code.replace(/\t/g, "    ").split("\n").slice(0, 400);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = (lines.length + 3) * LINE;
    const g = c.getContext("2d")!;
    const paper = luma(s.palette.night) > 0.5;
    const text = paper ? s.palette.shade : blend(s.palette.light, "#ffffff", 0.2);
    const tones: Record<string, string> = {
      plain: text,
      comment: blend(s.palette.night, text, 0.45),
      word: paper ? "#8A3FA0" : blend(s.palette.mid, "#C9B6FF", 0.35),
      number: paper ? "#B5541C" : "#FFBE96",
      string: paper ? "#2F7A4D" : "#B4DDAA",
      call: paper ? "#1F62A8" : blend(s.palette.mid, "#ffffff", 0.25),
      mark: blend(s.palette.night, text, 0.62),
    };
    g.font = `400 23px ${MONO}`;
    g.textBaseline = "middle";
    const step = g.measureText("a").width;
    lines.forEach((line, i) => {
      const y = i * LINE + LINE / 2;
      g.textAlign = "right";
      g.fillStyle = blend(s.palette.night, text, 0.28);
      g.fillText(String(i + 1), 66, y);
      g.textAlign = "left";
      let x = 92;
      for (const [kind, part] of tokens(line)) {
        g.fillStyle = tones[kind];
        g.fillText(part, x, y);
        x += part.length * step;
      }
    });
    this.strip = c;
    this.stripKey = key;
    return c;
  }
}

const WORDS =
  /^(?:const|let|var|function|return|if|else|for|while|import|from|export|default|class|def|in|of|as|new|await|async|try|except|catch|with|lambda|not|and|or|None|True|False|true|false|null|void|float|int|vec2|vec3|vec4|ivec2|sampler2D|uniform|out|precision|highp|struct|public|private|static|fn|pub|use|type|interface)$/;

function* tokens(line: string): Generator<[string, string]> {
  const re =
    /(\/\/.*|#(?![0-9a-fA-F]{3,8}\b).*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|((?:\d+\.?\d*|\.\d+)\b\.?)|([A-Za-z_]\w*)|(\s+)|(.)/g;
  for (const m of line.matchAll(re)) {
    if (m[1]) yield ["comment", m[1]];
    else if (m[2]) yield ["string", m[2]];
    else if (m[3]) yield ["number", m[3]];
    else if (m[4]) {
      const call = line[m.index + m[4].length] === "(";
      yield [WORDS.test(m[4]) ? "word" : call ? "call" : "plain", m[4]];
    } else yield [m[5] ? "plain" : "mark", m[0]];
  }
}

function pageColour(s: Settings) {
  const paper = luma(s.palette.night) > 0.5;
  return blend(s.palette.night, paper ? "#ffffff" : "#0A0F1C", 0.35);
}

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

function blend(a: string, b: string, k: number) {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round((v + (y[i] - v) * k) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function withAlpha(hex: string, a: number) {
  const [r, g, b] = rgb(hex).map((v) => Math.round(v * 255));
  return `rgba(${r},${g},${b},${a})`;
}
