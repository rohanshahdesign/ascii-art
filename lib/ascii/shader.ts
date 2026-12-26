export const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0., 1.); }`;

/** One texel per letter: the average colour of the picture under it. */
export const CELLS = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform vec2 grid, offset, span;
out vec4 colour;

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec3 sum = vec3(0.);
  float inside = 0.;
  for (int i = 0; i < 16; i++) {
    vec2 k = (vec2(i % 4, i / 4) + .5) / 4.;
    vec2 uv = offset + (cell + k) / grid * span;
    float ok = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
    sum += texture(picture, clamp(uv, 0., 1.)).rgb * ok;
    inside += ok;
  }
  colour = vec4(sum / max(inside, 1.), inside / 16.);
}`;

/** The look. This is also the code that scrolls in the reel. */
export const LETTERS = `#version 300 es
// your picture, drawn in letters
precision highp float;

uniform sampler2D cells;     // one average colour per letter
uniform sampler2D alphabet;  // every letter, thin to dense
uniform vec2 grid, letter;   // letters across, pixels each
uniform float letters;       // how many are in the set
uniform vec3 night, shade, mid, light;
uniform float contrast, lift, wash, keep, flip, paper;
out vec4 colour;

float brightness(vec3 c) {
  return dot(c, vec3(.299, .587, .114));
}

// dark water, then skin, then sun
vec3 palette(float t) {
  vec3 dark = mix(night, shade, paper);
  vec3 low = mix(dark, shade, smoothstep(0., .3, t));
  vec3 high = mix(mid, light, smoothstep(.6, 1., t));
  return mix(low, high, smoothstep(.2, .62, t));
}

// push shadows down and highlights up
float tone(vec3 c) {
  float t = brightness(c);
  t = mix(t, 1. - t, flip);
  t = (t - .45) * contrast + .45 + lift;
  return clamp(t, 0., 1.);
}

void main() {
  // which letter are we in, and where inside it?
  vec2 cell = floor(gl_FragCoord.xy / letter);
  vec2 inside = mod(gl_FragCoord.xy, letter);
  vec4 found = texelFetch(cells, ivec2(cell), 0);
  float t = tone(found.rgb);

  // brighter means denser, unless we print on paper
  float weight = mix(t, 1. - t, paper) * found.a;
  float pick = floor(weight * (letters - 1.) + .5);
  vec2 at = vec2(pick * letter.x + inside.x, inside.y);
  float ink = texelFetch(alphabet, ivec2(at), 0).r;

  // the palette, or the picture's own colour, lifted
  vec3 own = found.rgb / max(brightness(found.rgb), .08);
  own = clamp(own * (.25 + .8 * t), 0., 1.);
  vec3 tint = mix(palette(t), own, keep);

  // a soft wash behind the letters gives them weight
  vec4 soft = texture(cells, gl_FragCoord.xy / (grid * letter));
  float s = tone(soft.rgb);
  vec3 under = mix(palette(s), soft.rgb, keep);
  float much = wash * mix(s, 1. - s, paper) * soft.a;
  vec3 ground = mix(night, under, much);

  colour = vec4(mix(ground, tint, ink), 1.);
}`;

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform vec2 stride;
out vec4 colour;
void main() {
  vec2 size = vec2(textureSize(picture, 0));
  vec2 uv = gl_FragCoord.xy * stride.x / size;
  if (stride.y > 0.) {
    vec2 step_ = stride.y == 1. ? vec2(1., 0.) : vec2(0., 1.);
    vec3 sum = vec3(0.); float all = 0.;
    for (int i = -12; i <= 12; i++) {
      float w = exp(-float(i * i) / 50.);
      sum += texture(picture, uv + step_ * float(i) / size).rgb * w; all += w;
    }
    colour = vec4(sum / all, 1.);
  } else {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 4; i++)
      sum += texture(picture, uv + (vec2(i % 2, i / 2) - .5) * 2. / size).rgb;
    colour = vec4(sum / 4., 1.);
  }
}`;

export const FINISH = `#version 300 es
precision highp float;
uniform sampler2D picture, bloom;
uniform float glow, time;
uniform vec2 size;
out vec4 colour;
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  uv.y = 1. - uv.y;  // everything before this is top-down
  vec3 c = texture(picture, uv).rgb + texture(bloom, uv).rgb * glow;
  float n = fract(sin(dot(gl_FragCoord.xy + fract(time) * 91., vec2(12.9898, 78.233))) * 43758.5453);
  colour = vec4(c + (n - .5) * .012, 1.);
}`;
