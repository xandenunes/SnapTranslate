import { t } from '../shared/i18n';
import type {
  CropRect,
  PipelineErrorCode,
  PipelineMessage,
  PipelineResult,
  ThemeMode,
} from '../shared/types';
import { loadSettings } from '../storage/settings';
// @ts-expect-error esbuild bundles .css imports as text strings
import tokensCss from '../styles/tokens.css';
import { TranslationCard } from './card';
import { startCropSelection } from './cropper';

declare global {
  interface Window {
    __snapTranslateLoaded?: boolean;
  }
}

interface PipelineResponse {
  ok: boolean;
  result?: PipelineResult;
  errorCode?: PipelineErrorCode;
  error?: string;
}

function applyTheme(host: HTMLElement, theme: ThemeMode): void {
  if (theme === 'auto') {
    delete host.dataset.theme;
  } else {
    host.dataset.theme = theme;
  }
}

function initOverlay(): void {
  if (window.__snapTranslateLoaded) {
    return;
  }
  window.__snapTranslateLoaded = true;

  const existing = document.getElementById('snaptranslate-root');
  if (existing) {
    existing.remove();
  }

  const host = document.createElement('div');
  host.id = 'snaptranslate-root';
  host.style.position = 'fixed';
  host.style.top = '0';
  host.style.left = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.zIndex = '2147483647';

  const shadow = host.attachShadow({ mode: 'open' });
  const tokenStyle = document.createElement('style');
  tokenStyle.setAttribute('data-st-tokens', 'true');
  tokenStyle.textContent = tokensCss
    .replace(/:root/g, ':host')
    .replace(/\[data-theme="dark"\]/g, ':host([data-theme="dark"])')
    .replace(/\[data-theme="light"\]/g, ':host([data-theme="light"])');
  shadow.appendChild(tokenStyle);

  document.documentElement.appendChild(host);

  let cancelCrop: (() => void) | null = null;
  let activeCard: TranslationCard | null = null;
  let cardLoading = false;

  const refreshTheme = async (): Promise<void> => {
    try {
      const settings = await loadSettings();
      applyTheme(host, settings.theme);
    } catch {
      // Keep default auto theme.
    }
  };

  void refreshTheme();

  const getOrCreateCard = (): TranslationCard => {
    if (activeCard) {
      activeCard.destroy();
    }
    const card = new TranslationCard(shadow, () => {
      if (activeCard === card) {
        activeCard = null;
        cardLoading = false;
      }
    });
    activeCard = card;
    return card;
  };

  const runPipeline = async (
    payload: { rect?: CropRect; dataUrl?: string },
    anchor?: CropRect,
    retry?: () => void,
  ): Promise<void> => {
    const card = getOrCreateCard();
    cardLoading = true;
    // When capturing a fresh crop, avoid showing the loading card before
    // background finishes captureVisibleTab (so the card is never photographed).
    if (payload.dataUrl) {
      card.showLoading('capturing', undefined, anchor);
    }

    try {
      const response = (await browser.runtime.sendMessage({
        type: 'ST_RUN_PIPELINE',
        rect: payload.rect,
        dataUrl: payload.dataUrl,
        dpr: window.devicePixelRatio || 1,
      } satisfies PipelineMessage)) as PipelineResponse | undefined;

      if (activeCard !== card) return;
      cardLoading = false;

      if (response?.ok && response.result) {
        if (response.result.ignored) {
          card.destroy();
          return;
        }
        card.showResult(response.result, anchor);
        return;
      }

      card.showError(
        response?.errorCode ?? 'UNKNOWN',
        response?.error,
        retry,
        anchor,
      );
    } catch (err) {
      if (activeCard !== card) return;
      cardLoading = false;
      card.showError(
        'UNKNOWN',
        err instanceof Error ? err.message : undefined,
        retry,
        anchor,
      );
    }
  };

  const beginCrop = (): void => {
    if (cancelCrop) {
      cancelCrop();
      cancelCrop = null;
    }
    void refreshTheme();

    cancelCrop = startCropSelection(
      shadow,
      t('cropHint', undefined, 'Drag to select text • Esc to cancel'),
      (rect) => {
        cancelCrop = null;
        void runPipeline({ rect }, rect, beginCrop);
      },
      () => {
        cancelCrop = null;
      },
    );
  };

  browser.runtime.onMessage.addListener((message: PipelineMessage) => {
    if (!message || typeof message !== 'object') return undefined;

    switch (message.type) {
      case 'ST_START_CROP':
        beginCrop();
        return undefined;

      case 'ST_CAPTURE_FULL':
        if (cancelCrop) {
          cancelCrop();
          cancelCrop = null;
        }
        void refreshTheme();
        void runPipeline({ dataUrl: message.dataUrl }, undefined, beginCrop);
        return undefined;

      case 'ST_PROGRESS':
        if (activeCard && cardLoading && message.stage) {
          activeCard.showLoading(message.stage, message.progress);
        }
        return undefined;

      default:
        return undefined;
    }
  });
}

initOverlay();
