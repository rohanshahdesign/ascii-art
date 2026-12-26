import { BLUR, CELLS, FINISH, LETTERS, VERTEX } from "./shader";
import { lettersOf, luma, rgb, type Settings } from "./settings";

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };
type Program = { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

/** Turns any image or video frame into letters, on the GPU. */
export class LetterEngine {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private cells: Program;
  private letters: Program;
  private blur: Program;
  private finish: Program;
  private picture: WebGLTexture;
  private alphabet: WebGLTexture;
  private alphabetKey = "";
  private count = 1;
  private targets: Record<string, Target> = {};
  private size = { w: 1, h: 1 };

  constructor() {
    this.canvas = document.createElement("canvas");
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error("This browser can't use WebGL 2, which draws the letters.");
    this.gl = gl;
    this.cells = this.program(CELLS);
    this.letters = this.program(LETTERS);
    this.blur = this.program(BLUR);
    this.finish = this.program(FINISH);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.picture = gl.createTexture()!;
    this.alphabet = gl.createTexture()!;
  }

  setPicture(source: TexImageSource, w: number, h: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.size = { w, h };
  }

  /** How the picture sits in the frame: cover, then zoom, pan and drift. */
  private placement(s: Settings, W: number, H: number, progress: number) {
    const cover = Math.max(W / this.size.w, H / this.size.h);
    const zoom = s.zoom * (1 + s.drift * 0.45 * (1 - ease(progress)));
    const sx = W / (this.size.w * cover * zoom);
    const sy = H / (this.size.h * cover * zoom);
    const slack = (span: number, pan: number) =>
      span >= 1 ? (1 - span) / 2 : ((1 - span) * (1 - pan)) / 2;
    return { sx, sy, x: slack(sx, s.panX), y: slack(sy, s.panY) };
  }

  gridFor(s: Settings, W: number, H: number) {
    const ch = Math.round(s.size);
    const cw = Math.max(3, Math.round(ch * 0.64));
    return { cw, ch, cols: Math.ceil(W / cw), rows: Math.ceil(H / ch) };
  }

  render(s: Settings, W: number, H: number, time: number, progress: number) {
    const gl = this.gl;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const { cw, ch, cols, rows } = this.gridFor(s, W, H);
    this.buildAlphabet(lettersOf(s), cw, ch);

    const cells = this.target("cells", cols, rows, true);
    const art = this.target("art", W, H, true);
    const p = this.placement(s, W, H, progress);
    // the grid can overhang the frame by part of a letter
    const kx = (cols * cw) / W;
    const ky = (rows * ch) / H;

    this.use(this.cells, cells);
    this.bind(0, this.picture, this.cells.at("picture"));
    gl.uniform2f(this.cells.at("grid"), cols, rows);
    gl.uniform2f(this.cells.at("offset"), p.x, p.y);
    gl.uniform2f(this.cells.at("span"), p.sx * kx, p.sy * ky);
    this.draw();

    const paper = luma(s.palette.night) > 0.5 ? 1 : 0;
    const L = this.letters;
    this.use(L, art);
    this.bind(0, cells.tex, L.at("cells"));
    this.bind(1, this.alphabet, L.at("alphabet"));
    gl.uniform2f(L.at("grid"), cols, rows);
    gl.uniform2f(L.at("letter"), cw, ch);
    gl.uniform1f(L.at("letters"), this.count);
    gl.uniform3f(L.at("night"), ...rgb(s.palette.night));
    gl.uniform3f(L.at("shade"), ...rgb(s.palette.shade));
    gl.uniform3f(L.at("mid"), ...rgb(s.palette.mid));
    gl.uniform3f(L.at("light"), ...rgb(s.palette.light));
    gl.uniform1f(L.at("contrast"), s.contrast);
    gl.uniform1f(L.at("lift"), s.lift);
    gl.uniform1f(L.at("wash"), s.wash);
    gl.uniform1f(L.at("keep"), s.ownColour);
    gl.uniform1f(L.at("flip"), s.flip ? 1 : 0);
    gl.uniform1f(L.at("paper"), paper);
    this.draw();

    const w = Math.ceil(W / 4);
    const h = Math.ceil(H / 4);
    let from = art;
    const passes = [["half", w, h, 4, 0], ["soft", w, h, 1, 1], ["bloom", w, h, 1, 2]] as const;
    for (const [name, tw, th, scale, axis] of passes) {
      const to = this.target(name, tw, th, true);
      this.use(this.blur, to);
      this.bind(0, from.tex, this.blur.at("picture"));
      gl.uniform2f(this.blur.at("stride"), scale, axis);
      this.draw();
      from = to;
    }

    this.use(this.finish, null, W, H);
    this.bind(0, art.tex, this.finish.at("picture"));
    this.bind(1, from.tex, this.finish.at("bloom"));
    gl.uniform1f(this.finish.at("glow"), paper ? 0 : s.glow);
    gl.uniform1f(this.finish.at("time"), time);
    gl.uniform2f(this.finish.at("size"), W, H);
    this.draw();
  }

  /** The same picture as plain text, for pasting. */
  toText(s: Settings, W: number, H: number, progress: number, cols = 96) {
    const rows = Math.max(1, Math.round((cols * H) / W / 2));
    const gl = this.gl;
    const t = this.target("text", cols, rows, true);
    const p = this.placement(s, W, H, progress);
    this.use(this.cells, t);
    this.bind(0, this.picture, this.cells.at("picture"));
    gl.uniform2f(this.cells.at("grid"), cols, rows);
    gl.uniform2f(this.cells.at("offset"), p.x, p.y);
    gl.uniform2f(this.cells.at("span"), p.sx, p.sy);
    this.draw();
    const px = new Uint8Array(cols * rows * 4);
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const chars = [...lettersOf(s)];
    const paper = luma(s.palette.night) > 0.5;
    const lines: string[] = [];
    for (let y = 0; y < rows; y++) {
      let line = "";
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        let v = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255;
        if (s.flip) v = 1 - v;
        v = Math.min(1, Math.max(0, (v - 0.45) * s.contrast + 0.45 + s.lift));
        line += chars[Math.round((paper ? 1 - v : v) * (chars.length - 1))];
      }
      lines.push(line.trimEnd());
    }
    return lines.join("\n");
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // -- plumbing ------------------------------------------------------------

  private buildAlphabet(chars: string, cw: number, ch: number) {
    const key = `${chars}|${cw}|${ch}`;
    if (key === this.alphabetKey) return;
    const list = [...chars];
    const c = document.createElement("canvas");
    c.width = list.length * cw;
    c.height = ch;
    const g = c.getContext("2d")!;
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, ch);
    g.fillStyle = "#fff";
    g.font = `700 ${ch}px "JetBrains Mono", ui-monospace, monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    list.forEach((l, i) => {
      g.save();
      g.beginPath();
      g.rect(i * cw, 0, cw, ch);
      g.clip();
      g.fillText(l, (i + 0.5) * cw, ch / 2 + ch * 0.04);
      g.restore();
    });
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.alphabet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.count = list.length;
    this.alphabetKey = key;
  }

  private target(name: string, w: number, h: number, linear: boolean): Target {
    const old = this.targets[name];
    if (old && old.w === w && old.h === h) return old;
    const gl = this.gl;
    if (old) {
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.fbo);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (this.targets[name] = { tex, fbo, w, h });
  }

  private use(p: Program, t: Target | null, w = t?.w ?? 1, h = t?.h ?? 1) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fbo ?? null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p.id);
  }

  private bind(unit: number, tex: WebGLTexture, at: WebGLUniformLocation | null) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.gl.uniform1i(at, unit);
    this.gl.activeTexture(this.gl.TEXTURE0);
  }

  private draw() {
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private program(fragment: string): Program {
    const gl = this.gl;
    const id = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, code);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) ?? "Shader failed to compile.");
      }
      gl.attachShader(id, sh);
    }
    gl.bindAttribLocation(id, 0, "p");
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(id) ?? "Shader failed to link.");
    }
    const found = new Map<string, WebGLUniformLocation | null>();
    return {
      id,
      at: (name) => {
        if (!found.has(name)) found.set(name, gl.getUniformLocation(id, name));
        return found.get(name)!;
      },
    };
  }
}

export function ease(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}
