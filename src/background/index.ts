import { TesseractOcrEngine } from '../engines/ocr/tesseract-adapter';
import { TransformersTranslationEngine } from '../engines/translate/transformers-adapter';
import { PipelineError, runTranslationPipeline } from '../pipeline/orchestrator';
import { cropAndPreprocessDataUrl } from '../pipeline/preprocess';
import { t } from '../shared/i18n';
import type { CropRect, PipelineMessage, PreprocessMode } from '../shared/types';
import { markModelCached } from '../storage/model-cache';
import { loadSettings } from '../storage/settings';

const MENU_ID = 'snaptranslate-crop-menu';
const ocrEngine = new TesseractOcrEngine();
const translationEngine = new TransformersTranslationEngine();

const SESSION_CAPTURE_KEY = 'st_last_capture';
let lastCapturedDataUrl: string | null = null;

async function saveLastCapture(dataUrl: string): Promise<void> {
  lastCapturedDataUrl = dataUrl;
  try {
    await browser.storage.session?.set({ [SESSION_CAPTURE_KEY]: dataUrl });
  } catch {
    // Fallback to in-memory cache if storage.session is unavailable.
  }
}

async function getLastCapture(): Promise<string | null> {
  if (lastCapturedDataUrl) return lastCapturedDataUrl;
  try {
    const res = await browser.storage.session?.get(SESSION_CAPTURE_KEY);
    const val = res?.[SESSION_CAPTURE_KEY];
    if (typeof val === 'string') {
      lastCapturedDataUrl = val;
      return val;
    }
  } catch {
    // Ignore storage.session errors.
  }
  return null;
}

function isRestrictedUrl(url?: string): boolean {
  if (!url) return true;
  return (
    url.startsWith('about:') ||
    url.startsWith('moz-extension:') ||
    url.startsWith('chrome:') ||
    url.startsWith('https://addons.mozilla.org') ||
    url.endsWith('.pdf') ||
    url.includes('.pdf?') ||
    url.includes('.pdf#')
  );
}

async function openViewerWithCapture(dataUrl?: string): Promise<void> {
  if (dataUrl) {
    await saveLastCapture(dataUrl);
  }
  const viewerUrl = browser.runtime.getURL('viewer/index.html');
  await browser.tabs.create({ url: viewerUrl });
}

async function captureActiveTabDataUrl(windowId?: number): Promise<string> {
  if (windowId !== undefined) {
    return browser.tabs.captureVisibleTab(windowId, { format: 'png' });
  }
  return browser.tabs.captureVisibleTab({ format: 'png' });
}

async function ensureContentOverlay(tabId: number): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId },
    files: ['content/overlay.js'],
  });
}

async function fallbackToViewer(windowId?: number): Promise<void> {
  try {
    const dataUrl = await captureActiveTabDataUrl(windowId);
    await openViewerWithCapture(dataUrl);
  } catch {
    await openViewerWithCapture();
  }
}

async function startCropInActiveTab(tab?: browser.tabs.Tab): Promise<void> {
  const activeTab =
    tab ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0];
  if (!activeTab?.id) return;

  if (isRestrictedUrl(activeTab.url)) {
    await fallbackToViewer(activeTab.windowId);
    return;
  }

  try {
    await ensureContentOverlay(activeTab.id);
    await browser.tabs.sendMessage(activeTab.id, { type: 'ST_START_CROP' } satisfies PipelineMessage);
  } catch {
    await fallbackToViewer(activeTab.windowId);
  }
}

async function captureFullInActiveTab(): Promise<void> {
  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  if (isRestrictedUrl(activeTab.url)) {
    await fallbackToViewer(activeTab.windowId);
    return;
  }

  try {
    await ensureContentOverlay(activeTab.id);
    const dataUrl = await captureActiveTabDataUrl(activeTab.windowId);
    await browser.tabs.sendMessage(activeTab.id, {
      type: 'ST_CAPTURE_FULL',
      dataUrl,
    } satisfies PipelineMessage);
  } catch {
    await fallbackToViewer(activeTab.windowId);
  }
}

async function preprocessFullOrCrop(
  dataUrl: string,
  rect: CropRect | undefined,
  dpr: number,
  mode: PreprocessMode,
): Promise<Blob> {
  if (rect) {
    return cropAndPreprocessDataUrl(dataUrl, rect, dpr, mode);
  }
  const fullRect: CropRect = { x: 0, y: 0, width: 100_000, height: 100_000 };
  return cropAndPreprocessDataUrl(dataUrl, fullRect, 1, mode);
}

browser.runtime.onInstalled.addListener(() => {
  browser.contextMenus.removeAll().then(() => {
    browser.contextMenus.create({
      id: MENU_ID,
      title: t('menuCropTranslate', undefined, 'SnapTranslate: Crop and translate'),
      contexts: ['page', 'image', 'selection'],
    });
  });
});

browser.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) {
    void startCropInActiveTab(tab);
  }
});

browser.commands.onCommand.addListener((command) => {
  if (command === 'crop-translate') {
    void startCropInActiveTab();
  }
});

browser.runtime.onMessage.addListener((message: PipelineMessage, sender) => {
  if (!message || typeof message !== 'object') return undefined;

  switch (message.type) {
    case 'ST_START_CROP':
      return startCropInActiveTab(sender.tab).then(() => ({ ok: true }));

    case 'ST_CAPTURE_FULL':
      return captureFullInActiveTab().then(() => ({ ok: true }));

    case 'ST_GET_LAST_CAPTURE':
      return getLastCapture().then((dataUrl) => ({ dataUrl }));

    case 'ST_RUN_PIPELINE': {
      return (async () => {
        const settings = await loadSettings();
        const tabId = sender.tab?.id;
        const windowId = sender.tab?.windowId;

        const dataUrl =
          message.dataUrl ?? (await captureActiveTabDataUrl(windowId));

        try {
          const result = await runTranslationPipeline(
            {
              imageDataUrl: dataUrl,
              rect: message.rect,
              dpr: message.dpr ?? 1,
              srcLang: settings.srcLang,
              dstLang: settings.dstLang,
              preprocessMode: settings.preprocessMode,
            },
            {
              ocr: ocrEngine,
              translator: translationEngine,
              preprocess: preprocessFullOrCrop,
              onProgress: (event) => {
                if (tabId !== undefined) {
                  void browser.tabs
                    .sendMessage(tabId, {
                      type: 'ST_PROGRESS',
                      stage: event.stage,
                      progress: event.progress,
                      message: event.message,
                    } satisfies PipelineMessage)
                    .catch(() => {});
                }
              },
              onModelCached: async (kind, id, label) => {
                await markModelCached({ id, kind, label, cachedAt: Date.now() });
              },
            },
          );
          return { ok: true, result };
        } catch (err) {
          if (err instanceof PipelineError) {
            return { ok: false, errorCode: err.code, error: err.message };
          }
          return {
            ok: false,
            errorCode: 'UNKNOWN',
            error: err instanceof Error ? err.message : String(err),
          };
        }
      })();
    }

    default:
      return undefined;
  }
});
