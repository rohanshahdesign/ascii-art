# ASCII Art

Drop in a photo or video and get it back drawn in letters: a vertical reel with scrolling code, a PNG, or plain text.

Everything runs in the browser. Files are never uploaded.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## How it works

- `lib/ascii/shader.ts`: the look. A WebGL 2 shader averages the picture under each letter, then picks a letter by brightness. This is also the code that scrolls in the reel.
- `lib/ascii/engine.ts`: runs the shaders and turns a frame into plain text.
- `lib/ascii/composer.ts`: adds the words, drifting specks and code panel. The preview and the export share it, so they match.
- `lib/ascii/export.ts`: renders frame by frame to MP4 at 30 fps with [Mediabunny](https://mediabunny.dev). Sound is copied, not re-encoded.
- `lib/ascii/settings.ts`: palettes, letter sets, shapes and defaults.
- `components/studio`: the interface.

Saving video needs a browser that supports WebCodecs. H.264 output, which Instagram expects, depends on the browser and system.

## Credits

Interface components are from [Fluid Functionalism](https://www.fluidfunctionalism.com) (MIT), in `components/ui`, `hooks` and part of `lib`. Fonts are Inter and JetBrains Mono (SIL OFL). Licences are in `licenses`.
