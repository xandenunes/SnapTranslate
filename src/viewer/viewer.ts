import { TranslationCard } from '../content/card';
import { startCropSelection } from '../content/cropper';
import { isCropTooSmall } from '../pipeline/preprocess';
import { t } from '../shared/i18n';
import type {
  CropRect,
  PipelineErrorCode,
  PipelineMessage,
  PipelineResult,
  ThemeMode,
} from '../shared/types';
import { loadSettings } from '../storage/settings';

interface PipelineResponse {
  ok: boolean;
  result?: PipelineResult;
  errorCode?: PipelineErrorCode;
  error?: string;
}

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

function applyTheme(theme: ThemeMode): void {
  if (theme === 'auto') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

function localizeStaticUi(): void {
  const titleEl = document.getElementById('viewer-title');
  const cropBtn = document.getElementById('btn-crop');
  const openBtn = document.getElementById('btn-open');
  const openEmptyBtn = document.getElementById('btn-open-empty');
  const zoomOutBtn = document.getElementById('btn-zoom-out');
  const zoomInBtn = document.getElementById('btn-zoom-in');
  const tipEl = document.getElementById('viewer-tip');
  const emptyTextEl = document.getElementById('viewer-empty-text');

  const title = t('viewerTitle', undefined, 'SnapTranslate Viewer');
  document.title = title;
  if (titleEl) titleEl.textContent = title;
  if (cropBtn) cropBtn.textContent = t('viewerRecrop', undefined, 'Crop area');
  if (openBtn) openBtn.textContent = t('viewerOpenImage', undefined, 'Open local image');
  if (openEmptyBtn) openEmptyBtn.textContent = t('viewerOpenImage', undefined, 'Open local image');
  if (zoomOutBtn) zoomOutBtn.setAttribute('aria-label', t('viewerZoomOut', undefined, 'Zoom out'));
  if (zoomInBtn) zoomInBtn.setAttribute('aria-label', t('viewerZoomIn', undefined, 'Zoom in'));
  if (tipEl) {
    tipEl.textContent = t(
      'viewerFileTip',
      undefined,
      "Tip: to capture local file:// PDFs directly, enable 'Allow access to file URLs' in about:addons.",
    );
  }
  if (emptyTextEl) {
    emptyTextEl.textContent = t(
      'viewerEmpty',
      undefined,
      'No capture loaded yet. Use SnapTranslate on a tab or open a local image.',
    );
  }
}

function mapViewportRectToImage(viewportRect: CropRect, img: HTMLImageElement): CropRect | null {
  const imgRect = img.getBoundingClientRect();
  if (imgRect.width <= 0 || imgRect.height <= 0 || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null;
  }

  const left = Math.max(viewportRect.x, imgRect.left);
  const top = Math.max(viewportRect.y, imgRect.top);
  const right = Math.min(viewportRect.x + viewportRect.width, imgRect.right);
  const bottom = Math.min(viewportRect.y + viewportRect.height, imgRect.bottom);

  if (right <= left || bottom <= top) {
    return null;
  }

  const scaleX = img.naturalWidth / imgRect.width;
  const scaleY = img.naturalHeight / imgRect.height;

  const mapped: CropRect = {
    x: (left - imgRect.left) * scaleX,
    y: (top - imgRect.top) * scaleY,
    width: (right - left) * scaleX,
    height: (bottom - top) * scaleY,
  };

  if (isCropTooSmall(mapped)) {
    return null;
  }

  return mapped;
}

async function main(): Promise<void> {
  localizeStaticUi();

  try {
    const settings = await loadSettings();
    applyTheme(settings.theme);
  } catch {
    // Use system default theme.
  }

  const cropBtn = document.getElementById('btn-crop') as HTMLButtonElement;
  const openBtn = document.getElementById('btn-open') as HTMLButtonElement;
  const openEmptyBtn = document.getElementById('btn-open-empty') as HTMLButtonElement;
  const fileInput = document.getElementById('file-input') as HTMLInputElement;
  const zoomOutBtn = document.getElementById('btn-zoom-out') as HTMLButtonElement;
  const zoomResetBtn = document.getElementById('btn-zoom-reset') as HTMLButtonElement;
  const zoomInBtn = document.getElementById('btn-zoom-in') as HTMLButtonElement;
  const emptyState = document.getElementById('empty-state') as HTMLDivElement;
  const imageWrap = document.getElementById('image-wrap') as HTMLDivElement;
  const viewerImage = document.getElementById('viewer-image') as HTMLImageElement;

  let currentDataUrl: string | null = null;
  let zoom = 1;
  let cancelCrop: (() => void) | null = null;
  let activeCard: TranslationCard | null = null;
  let cardLoading = false;

  const updateZoomUi = (): void => {
    zoomResetBtn.textContent = `${Math.round(zoom * 100)}%`;
    if (viewerImage.naturalWidth > 0) {
      viewerImage.style.width = `${Math.round(viewerImage.naturalWidth * zoom)}px`;
    }
    const hasImage = currentDataUrl !== null;
    cropBtn.disabled = !hasImage;
    zoomOutBtn.disabled = !hasImage || zoom <= ZOOM_STEPS[0];
    zoomInBtn.disabled = !hasImage || zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1];
    zoomResetBtn.disabled = !hasImage;
  };

  const setImageDataUrl = (dataUrl: string | null): void => {
    currentDataUrl = dataUrl;
    if (!dataUrl) {
      emptyState.hidden = false;
      imageWrap.hidden = true;
      viewerImage.removeAttribute('src');
      updateZoomUi();
      return;
    }

    viewerImage.onload = () => {
      emptyState.hidden = true;
      imageWrap.hidden = false;
      zoom = 1;
      updateZoomUi();
    };
    viewerImage.src = dataUrl;
  };

  const getOrCreateCard = (): TranslationCard => {
    if (activeCard) {
      activeCard.destroy();
    }
    const card = new TranslationCard(document.body, () => {
      if (activeCard === card) {
        activeCard = null;
        cardLoading = false;
      }
    });
    activeCard = card;
    return card;
  };

  const beginCrop = (): void => {
    if (!currentDataUrl) return;
    if (cancelCrop) {
      cancelCrop();
      cancelCrop = null;
    }

    cancelCrop = startCropSelection(
      document.body,
      t('cropHint', undefined, 'Drag to select text • Esc to cancel'),
      (viewportRect) => {
        cancelCrop = null;
        if (!currentDataUrl) return;

        const mappedRect = mapViewportRectToImage(viewportRect, viewerImage);
        if (!mappedRect) {
          return;
        }
        const card = getOrCreateCard();

        cardLoading = true;
        card.showLoading('capturing', undefined, viewportRect);

        void (async () => {
          try {
            const response = (await browser.runtime.sendMessage({
              type: 'ST_RUN_PIPELINE',
              dataUrl: currentDataUrl,
              rect: mappedRect,
              dpr: 1,
            } satisfies PipelineMessage)) as PipelineResponse | undefined;

            if (activeCard !== card) return;
            cardLoading = false;

            if (response?.ok && response.result) {
              if (response.result.ignored) {
                card.destroy();
                return;
              }
              card.showResult(response.result, viewportRect);
              return;
            }

            card.showError(
              response?.errorCode ?? 'UNKNOWN',
              response?.error,
              beginCrop,
              viewportRect,
            );
          } catch (err) {
            if (activeCard !== card) return;
            cardLoading = false;
            card.showError(
              'UNKNOWN',
              err instanceof Error ? err.message : undefined,
              beginCrop,
              viewportRect,
            );
          }
        })();
      },
      () => {
        cancelCrop = null;
      },
    );
  };

  cropBtn.addEventListener('click', beginCrop);
  openBtn.addEventListener('click', () => fileInput.click());
  openEmptyBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  zoomOutBtn.addEventListener('click', () => {
    const prev = [...ZOOM_STEPS].reverse().find((step) => step < zoom);
    if (prev !== undefined) {
      zoom = prev;
      updateZoomUi();
    }
  });

  zoomInBtn.addEventListener('click', () => {
    const next = ZOOM_STEPS.find((step) => step > zoom);
    if (next !== undefined) {
      zoom = next;
      updateZoomUi();
    }
  });

  zoomResetBtn.addEventListener('click', () => {
    zoom = 1;
    updateZoomUi();
  });

  browser.runtime.onMessage.addListener((message: PipelineMessage) => {
    if (message?.type === 'ST_PROGRESS' && activeCard && cardLoading && message.stage) {
      activeCard.showLoading(message.stage, message.progress);
    }
    return undefined;
  });

  updateZoomUi();

  try {
    const response = (await browser.runtime.sendMessage({
      type: 'ST_GET_LAST_CAPTURE',
    } satisfies PipelineMessage)) as { dataUrl?: string | null } | undefined;
    if (response?.dataUrl) {
      setImageDataUrl(response.dataUrl);
    }
  } catch {
    setImageDataUrl(null);
  }
}

void main();
