# SnapTranslate MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the v1 MVP of **SnapTranslate**, a 100% local/offline Firefox WebExtension (MV3) compatible with Zen Browser that captures a selected area (or full visible tab), preprocesses the image for OCR readability, runs local OCR (`Tesseract.js`) and local translation (`Transformers.js` / `Opus-MT` with English pivot), and displays the translation in a clean white-and-blue (or dark) UI.

**Architecture:** Multi-entry TypeScript extension bundled with `esbuild` into `dist/` with a Firefox MV3 `manifest.json`. Core logic (settings, preprocessing, translation route resolution, idle-unload lifecycle, pipeline orchestration) is written as pure, framework-free TypeScript modules tested with `node --test` / `vitest`, while thin browser adapters connect WebExtension APIs (`tabs`, `scripting`, `storage`, `contextMenus`, `i18n`), Shadow DOM UI overlays, a first-class `viewer/` page for native `pdf.js` / restricted tabs, the toolbar popup, and the options/model-manager page.

**Tech Stack:** TypeScript, `esbuild`, `vitest`, Firefox WebExtensions MV3 (`webextension-polyfill` types / `browser.*` API), `tesseract.js` (WASM OCR), `@huggingface/transformers` (ONNX/WASM `Opus-MT` translation), CSS custom properties, `browser.i18n` (`_locales/en`, `_locales/pt_BR`).

**Spec:** `C:\Users\Admin\.gemini\antigravity\scratch\snaptranslate\docs\superpowers\specs\2026-12-21-snaptranslate-design.md`

## Global Constraints

- **100% in-browser:** Zero backend, zero BYOK API keys. Only static model weights are fetched on demand from `https://cdn.jsdelivr.net/*` (`tessdata_fast`) and `https://huggingface.co/*` (quantized `Opus-MT`).
- **Firefox / Zen Browser MV3:** `manifest_version: 3`, `background.scripts` (non-persistent event page), `content_security_policy.extension_pages` includes `'wasm-unsafe-eval'` and restricts `connect-src` to approved model origins.
- **On Windows PowerShell:** Invoke npm via `npm.cmd` (script execution policy blocks `npm.ps1`).
- **Visual identity:** Name `SnapTranslate`. Primary light tokens: `--st-primary: #1A73E8`, `--st-primary-hover: #1557B0`, `--st-primary-soft: #E8F0FE`, `--st-bg: #FFFFFF`, `--st-bg-secondary: #F8F9FA`, `--st-border: #DADCE0`, `--st-text: #202124`, `--st-text-muted: #5F6368`, `--st-backdrop: rgba(32, 33, 36, 0.28)`, `--st-danger: #D93025`, `--st-success: #188038`. Dark tokens: `#8AB4F8`, `#AECBFA`, `#1F2D42`, `#202124`, `#292A2D`, `#3C4043`, `#E8EAED`, `#9AA0A6`, `rgba(0, 0, 0, 0.45)`, `#F28B82`, `#81C995`.
- **i18n:** All user-visible strings ship in both `_locales/en/messages.json` and `_locales/pt_BR/messages.json` via `browser.i18n`.
- **Hybrid capture:** Area crop is the default mode; full visible tab is the secondary mode.
- **Translation routing:** `Opus-MT` direct pair when available; English pivot (`src → en → dst`) otherwise (e.g., `jpn → eng → por`).

## Review Focus

1. **HiDPI / zoomed crop coordinates exceeding image bounds** — `computeCropRect` must scale by `devicePixelRatio` and clamp to `[0, imgWidth]` × `[0, imgHeight]` so Canvas never throws or returns blank regions.
2. **Dark-mode screenshots (light text on dark background)** — `preprocessImageData` in `'auto'` mode must detect low average luminance and invert pixels before binarization/OCR so white-on-dark docs/terminals are readable.
3. **Accidental tiny crop (< 10×10 px)** — `isCropTooSmall` must reject tiny drags without triggering OCR/translation or flashing an error card.
4. **Unsupported direct non-English pairs targeting `por` (e.g., `jpn_vert → por`, `kor → por`, `chi_sim → por`)** — `resolveTranslationRoute` must normalize `jpn_vert` → `jpn` and pivot through `eng` without looping or failing.
5. **Restricted / `pdf.js` tab injection failure** — background orchestrator must catch `scripting.executeScript` rejection and open `viewer/index.html` with the captured screenshot so PDF reading works seamlessly.

---

### Task 1: Project Scaffolding, Manifest, i18n, and Design Tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `build.mjs`, `manifest.json`
- Create: `src/styles/tokens.css`, `assets/icon.svg`
- Create: `_locales/en/messages.json`, `_locales/pt_BR/messages.json`
- Create: `src/shared/types.ts`

**Interfaces:**
- Produces:
  - Build script `npm.cmd run build` outputting runnable MV3 extension into `dist/`.
  - Test script `npm.cmd test` running `vitest run`.
  - Shared types in `src/shared/types.ts`: `LangCode`, `OcrLangCode`, `ThemeMode`, `PreprocessMode`, `CaptureMode`, `CropRect`, `TranslationHop`, `PipelineStage`, `PipelineMessage`, `Settings`.

- [ ] **Step 1: Initialize `package.json`, `tsconfig.json`, and install dependencies**
  - Dependencies: `tesseract.js`, `@huggingface/transformers`.
  - Dev dependencies: `typescript`, `esbuild`, `vitest`, `@types/firefox-webext-browser`, `@types/node`.
  - Scripts: `"build": "node build.mjs"`, `"typecheck": "tsc --noEmit"`, `"test": "vitest run"`.
  - Run: `npm.cmd install`
- [ ] **Step 2: Create `manifest.json`, `assets/icon.svg`, `src/styles/tokens.css`, and `_locales/{en,pt_BR}/messages.json`**
  - `manifest.json`: MV3, `default_locale: "en"`, `browser_specific_settings.gecko.id: "snaptranslate@local"`, permissions `["activeTab", "scripting", "storage", "contextMenus", "clipboardWrite", "unlimitedStorage"]`, `host_permissions` for `https://cdn.jsdelivr.net/*` and `https://huggingface.co/*`, CSP with `'wasm-unsafe-eval'`, keyboard command `crop-translate` (`Alt+Shift+S`), `background.scripts: ["background.js"]`.
  - `tokens.css`: exact color tokens from spec with `prefers-color-scheme: dark` and `[data-theme="dark"]` / `[data-theme="light"]` overrides, radii (`10px`, `6px`, `2px`), shadow, and typography scale.
  - Complete EN and PT-BR message dictionaries covering popup, cropper hint, card controls, statuses, errors, options, and viewer.
- [ ] **Step 3: Create `src/shared/types.ts` and `build.mjs`**
  - `build.mjs` bundles `background`, `content/overlay`, `popup/popup`, `options/options`, `viewer/viewer` into `dist/` and copies `manifest.json`, `_locales/`, `assets/`, CSS, and HTML entrypoints.
- [ ] **Step 4: Verify build and typecheck**
  - Run: `npm.cmd run typecheck; npm.cmd run build`
  - Expected: exit code 0, `dist/manifest.json` and entry bundles created.

---

### Task 2: Settings Storage & i18n Helper

**Files:**
- Create: `src/shared/i18n.ts`
- Create: `src/storage/settings.ts`
- Create: `src/storage/model-cache.ts`
- Test: `tests/settings.test.ts`

**Interfaces:**
- Consumes: `Settings`, `ThemeMode`, `PreprocessMode`, `OcrLangCode`, `LangCode` from `src/shared/types.ts`.
- Produces:
  - `DEFAULT_SETTINGS: Settings`
  - `loadSettings(store?: StorageArea): Promise<Settings>`
  - `saveSettings(patch: Partial<Settings>, store?: StorageArea): Promise<Settings>`
  - `t(key: string, substitutions?: string | string[], fallback?: string): string`
  - `listCachedModels(store?: StorageArea): Promise<CachedModelRecord[]>`
  - `markModelCached(record: CachedModelRecord, store?: StorageArea): Promise<void>`
  - `removeCachedModel(id: string, store?: StorageArea): Promise<void>`

- [ ] **Step 1: Write failing tests in `tests/settings.test.ts`**
  - `loadSettings` returns defaults when storage is empty.
  - `saveSettings` merges partial patches without clobbering sibling keys.
  - `markModelCached` / `removeCachedModel` persist and remove cached model records cleanly.
  - `t()` returns fallback when `browser.i18n` is unavailable in Node test environment.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npm.cmd test -- tests/settings.test.ts`
  - Expected: FAIL (modules not found).
- [ ] **Step 3: Implement `src/shared/i18n.ts`, `src/storage/settings.ts`, and `src/storage/model-cache.ts`**
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npm.cmd test -- tests/settings.test.ts`
  - Expected: PASS.

---

### Task 3: Image Crop & Preprocessing Pipeline

**Files:**
- Create: `src/pipeline/preprocess.ts`
- Test: `tests/preprocess.test.ts`

**Interfaces:**
- Consumes: `CropRect`, `PreprocessMode` from `src/shared/types.ts`.
- Produces:
  - `MIN_CROP_SIZE = 10`
  - `isCropTooSmall(rect: CropRect): boolean`
  - `computeCropRect(rect: CropRect, dpr: number, imgWidth: number, imgHeight: number): CropRect`
  - `estimateAverageLuminance(data: Uint8ClampedArray): number`
  - `preprocessImageData(data: Uint8ClampedArray, width: number, height: number, mode: PreprocessMode): Uint8ClampedArray`
  - `cropAndPreprocessDataUrl(dataUrl: string, rect: CropRect, dpr: number, mode: PreprocessMode): Promise<Blob>`

- [ ] **Step 1: Write failing tests in `tests/preprocess.test.ts`**
  - `isCropTooSmall`: returns `true` for `9x20`, `20x9`, `0x0`; `false` for `10x10`, `120x40`.
  - `computeCropRect`: scales by `dpr = 2` and clamps coordinates that exceed `imgWidth`/`imgHeight` or go negative.
  - `estimateAverageLuminance`: returns `< 100` for dark pixels and `> 200` for white pixels.
  - `preprocessImageData`:
    - `'auto'` on dark background with bright text inverts to bright background with dark text.
    - `'high-contrast'` outputs strictly binary pixels (`0` or `255`).
    - `'light-on-dark'` always inverts luminance before contrast boost.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npm.cmd test -- tests/preprocess.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/pipeline/preprocess.ts`**
  - Pure pixel operations using grayscale luminance (`0.299R + 0.587G + 0.114B`), percentile/min-max contrast stretch, Otsu threshold for `'high-contrast'`, and optional 2× upscale in `cropAndPreprocessDataUrl` when crop height < 80 px.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npm.cmd test -- tests/preprocess.test.ts`
  - Expected: PASS.

---

### Task 4: OCR & Translation Adapters + English Pivot & Idle Lifecycle

**Files:**
- Create: `src/engines/ocr/types.ts`
- Create: `src/engines/ocr/tesseract-adapter.ts`
- Create: `src/engines/translate/types.ts`
- Create: `src/engines/translate/route.ts`
- Create: `src/engines/translate/idle-lifecycle.ts`
- Create: `src/engines/translate/transformers-adapter.ts`
- Test: `tests/translate-route.test.ts`

**Interfaces:**
- Produces:
  - `OcrEngine`: `{ init(lang: OcrLangCode, onProgress?: ProgressCb): Promise<void>; recognize(image: Blob | HTMLCanvasElement): Promise<OcrResult>; dispose(): Promise<void> }`
  - `TranslationEngine`: `{ ensureModel(src: LangCode, dst: LangCode, onProgress?: ProgressCb): Promise<void>; translate(text: string, src: LangCode, dst: LangCode, onProgress?: ProgressCb): Promise<string>; dispose(): Promise<void> }`
  - `normalizeOcrToTranslationLang(lang: OcrLangCode): LangCode` (maps `jpn_vert` → `jpn`, etc.)
  - `resolveTranslationRoute(src: LangCode, dst: LangCode): TranslationHop[]` (direct if supported, otherwise English pivot `[{src, dst: 'en'}, {src: 'en', dst}]`, empty if `src === dst`)
  - `createIdleLifecycle(timeoutMs: number, onDispose: () => Promise<void> | void): { touch(): void; clear(): void; flush(): Promise<void> }`

- [ ] **Step 1: Write failing tests in `tests/translate-route.test.ts`**
  - `resolveTranslationRoute('eng', 'por')` → single direct hop `en → pt`.
  - `resolveTranslationRoute('jpn', 'por')` → pivot `[{src: 'ja', dst: 'en'}, {src: 'en', dst: 'pt'}]`.
  - `resolveTranslationRoute('por', 'por')` → `[]`.
  - `normalizeOcrToTranslationLang('jpn_vert')` → `'jpn'`.
  - `createIdleLifecycle`: resets timer on `touch()`, invokes `onDispose` after `timeoutMs`, and cancels on `clear()` (using Vitest fake timers).
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npm.cmd test -- tests/translate-route.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `route.ts`, `idle-lifecycle.ts`, `ocr/types.ts`, `tesseract-adapter.ts`, `translate/types.ts`, and `transformers-adapter.ts`**
  - `transformers-adapter.ts` maps pairs to `Xenova/opus-mt-*` quantized models, supports `env.allowLocalModels = false`, caches via browser Cache API, and integrates `createIdleLifecycle(5 * 60_000, () => this.dispose())`.
  - `tesseract-adapter.ts` runs `createWorker(lang, 1, { logger })` and disposes after idle timeout.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npm.cmd test -- tests/translate-route.test.ts`
  - Expected: PASS.

---

### Task 5: Pipeline Orchestrator & Background Event Page

**Files:**
- Create: `src/pipeline/orchestrator.ts`
- Create: `src/background/index.ts`
- Test: `tests/orchestrator.test.ts`

**Interfaces:**
- Consumes: `OcrEngine`, `TranslationEngine`, `resolveTranslationRoute`, `isCropTooSmall`, `loadSettings`.
- Produces:
  - `runTranslationPipeline(input: PipelineInput, deps: PipelineDeps): Promise<PipelineResult>`
  - Background message handler responding to `ST_START_CROP`, `ST_CAPTURE_FULL`, `ST_RUN_PIPELINE`, `ST_OPEN_VIEWER`, `ST_GET_LAST_CAPTURE`.

- [ ] **Step 1: Write failing tests in `tests/orchestrator.test.ts`**
  - Happy path emits stages `['preprocessing', 'ocr', 'translating', 'done']` and returns `{ originalText, translatedText, srcLang, dstLang }`.
  - Empty OCR output emits `error` with code `'NO_TEXT_FOUND'`.
  - Tiny crop returns `{ ignored: true }` without invoking OCR or translation.
  - Network error while downloading missing model maps to `'OFFLINE_MODEL_MISSING'`.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npm.cmd test -- tests/orchestrator.test.ts`
  - Expected: FAIL.
- [ ] **Step 3: Implement `src/pipeline/orchestrator.ts` and `src/background/index.ts`**
  - `background/index.ts`: registers `contextMenus`, handles `commands.onCommand` (`crop-translate`), injects `content/overlay.js` into active tab; on injection error (such as native `pdf.js` or restricted page), captures visible tab and opens `viewer/index.html` storing the data URL in session memory.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npm.cmd test -- tests/orchestrator.test.ts`
  - Expected: PASS.

---

### Task 6: Content Script Cropper & Shadow DOM Translation Card

**Files:**
- Create: `src/content/cropper.ts`
- Create: `src/content/card.ts`
- Create: `src/content/overlay.ts`

**Interfaces:**
- Consumes: `tokens.css` variables, `t()` i18n helper, `CropRect`, `PipelineStage`.
- Produces:
  - `startCropSelection(shadow: ShadowRoot, hint: string, onSelect: (rect: CropRect) => void, onCancel: () => void): () => void`
  - `TranslationCard` class mounting inside Shadow DOM with `showLoading(stage, progress)`, `showResult(res)`, `showError(code, message, onRetry)`, `destroy()`.

- [ ] **Step 1: Implement `src/content/cropper.ts`**
  - Translucent backdrop with cutout box, `1.5px solid var(--st-primary)` border, crosshair cursor, minimal hint bar, `Esc` to cancel, ignores `< 10×10 px`.
- [ ] **Step 2: Implement `src/content/card.ts`**
  - Clean white/blue (or dark) card matching spec sketch: header with `SRC → DST`, segmented toggle **Translated | Original**, **Copy** button with confirmation tick, **Close** button (`Esc` also closes), draggable header, viewport-clamped positioning.
- [ ] **Step 3: Implement `src/content/overlay.ts`**
  - Guarded singleton injection into page using `attachShadow({ mode: 'open' })`, injects `tokens.css` text inline, listens to background messages and coordinates cropper + card.
- [ ] **Step 4: Verify build and typecheck**
  - Run: `npm.cmd run typecheck; npm.cmd run build`
  - Expected: exit code 0.

---

### Task 7: First-Class PDF / Restricted-Page Viewer (`src/viewer/`)

**Files:**
- Create: `src/viewer/index.html`
- Create: `src/viewer/viewer.css`
- Create: `src/viewer/viewer.ts`

**Interfaces:**
- Consumes: `ST_GET_LAST_CAPTURE`, `ST_RUN_PIPELINE`, `TranslationCard`, `startCropSelection`, `loadSettings`, `t()`.

- [ ] **Step 1: Implement `viewer/index.html`, `viewer/viewer.css`, and `viewer/viewer.ts`**
  - Displays the captured tab screenshot with zoom controls (`-`, `100%`, `+`), pan, **Recrop** button, **Open local image** fallback, theme sync (`auto`/`light`/`dark`), subtle `file://` permission tip for local PDFs, and reuses `startCropSelection` + `TranslationCard`.
- [ ] **Step 2: Verify build**
  - Run: `npm.cmd run typecheck; npm.cmd run build`
  - Expected: exit code 0.

---

### Task 8: Toolbar Popup & Options / Offline Model Manager

**Files:**
- Create: `src/popup/index.html`, `src/popup/popup.css`, `src/popup/popup.ts`
- Create: `src/options/index.html`, `src/options/options.css`, `src/options/options.ts`

**Interfaces:**
- Consumes: `loadSettings`, `saveSettings`, `listCachedModels`, `removeCachedModel`, `t()`, `tokens.css`.

- [ ] **Step 1: Implement `src/popup/`**
  - Header with `assets/icon.svg` and `SnapTranslate` title, `srcLang` / `dstLang` selects with swap button `⇄`, primary `#1A73E8` **Crop area** button, outlined **Translate full screen** button, compact model-status badge, link to Options.
- [ ] **Step 2: Implement `src/options/`**
  - Theme selector (`Auto`, `Light`, `Dark`), preprocessing mode selector (`Auto`, `High contrast`, `Light text on dark`), OCR & translation model list showing cached status + remove/clear buttons, keyboard shortcut guidance (`about:addons`).
- [ ] **Step 3: Full verification pass**
  - Run: `npm.cmd test; npm.cmd run typecheck; npm.cmd run build`
  - Expected: all tests PASS, zero TypeScript errors, `dist/` contains complete runnable Firefox MV3 extension.
