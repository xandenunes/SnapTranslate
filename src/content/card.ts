import { t } from '../shared/i18n';
import type {
  CropRect,
  PipelineErrorCode,
  PipelineStage,
  PipelineSuccessResult,
} from '../shared/types';

const CARD_STYLES = `
.st-card {
  position: fixed;
  z-index: 2147483647;
  width: min(390px, calc(100vw - 24px));
  max-height: min(460px, calc(100vh - 24px));
  display: flex;
  flex-direction: column;
  background: var(--st-bg);
  color: var(--st-text);
  border: 1px solid var(--st-border);
  border-radius: var(--st-radius-card);
  box-shadow: var(--st-shadow);
  font-family: var(--st-font);
  font-size: var(--st-font-size-ui);
  line-height: 1.4;
  overflow: hidden;
  box-sizing: border-box;
}

.st-card *,
.st-card *::before,
.st-card *::after {
  box-sizing: border-box;
}

.st-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  background: var(--st-bg-secondary);
  border-bottom: 1px solid var(--st-border);
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
}

.st-card-header.st-dragging {
  cursor: grabbing;
}

.st-card-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.st-card-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: var(--st-radius-control);
  background: var(--st-primary-soft);
  color: var(--st-primary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.st-card-tabs {
  display: inline-flex;
  align-items: center;
  background: var(--st-bg);
  border: 1px solid var(--st-border);
  border-radius: var(--st-radius-control);
  padding: 2px;
  gap: 2px;
}

.st-card-tab {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--st-text-muted);
  font: 500 12px/1 var(--st-font);
  padding: 5px 8px;
  border-radius: calc(var(--st-radius-control) - 2px);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.st-card-tab:hover {
  color: var(--st-text);
}

.st-card-tab.st-active {
  background: var(--st-primary-soft);
  color: var(--st-primary);
}

.st-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.st-card-btn {
  appearance: none;
  border: 1px solid var(--st-border);
  background: var(--st-bg);
  color: var(--st-text);
  font: 500 12px/1 var(--st-font);
  padding: 5px 9px;
  border-radius: var(--st-radius-control);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.st-card-btn:hover {
  background: var(--st-bg-secondary);
}

.st-card-btn.st-copied {
  border-color: var(--st-success);
  color: var(--st-success);
}

.st-card-btn.st-primary {
  background: var(--st-primary);
  border-color: var(--st-primary);
  color: #ffffff;
}

.st-card-btn.st-primary:hover {
  background: var(--st-primary-hover);
  border-color: var(--st-primary-hover);
}

.st-card-close {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--st-text-muted);
  font: 400 18px/1 var(--st-font);
  width: 26px;
  height: 26px;
  border-radius: var(--st-radius-control);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.st-card-close:hover {
  background: var(--st-border);
  color: var(--st-text);
}

.st-card-body {
  padding: 14px 16px;
  overflow-y: auto;
  min-height: 76px;
  max-height: 390px;
}

.st-card-text {
  margin: 0;
  font-size: var(--st-font-size-body);
  line-height: var(--st-line-height-body);
  color: var(--st-text);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
  -webkit-user-select: text;
}

.st-card-loading {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0;
}

.st-card-loading-row {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--st-text-muted);
  font-size: var(--st-font-size-ui);
}

.st-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--st-border);
  border-top-color: var(--st-primary);
  border-radius: 50%;
  animation: st-spin 0.8s linear infinite;
  flex-shrink: 0;
}

@keyframes st-spin {
  to {
    transform: rotate(360deg);
  }
}

.st-progress-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--st-border);
  overflow: hidden;
}

.st-progress-fill {
  height: 100%;
  background: var(--st-primary);
  border-radius: 999px;
  transition: width 160ms ease;
}

.st-card-error {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}

.st-card-error-msg {
  margin: 0;
  color: var(--st-danger);
  font-size: var(--st-font-size-ui);
  line-height: 1.5;
}
`;

function ensureStyles(root: ShadowRoot | HTMLElement): void {
  const selector = 'style[data-st-card-styles="true"]';
  if (root instanceof ShadowRoot) {
    if (root.querySelector(selector)) return;
    const style = document.createElement('style');
    style.setAttribute('data-st-card-styles', 'true');
    style.textContent = CARD_STYLES;
    root.appendChild(style);
  } else {
    const doc = root.ownerDocument;
    if (!doc || doc.head.querySelector(selector)) return;
    const style = doc.createElement('style');
    style.setAttribute('data-st-card-styles', 'true');
    style.textContent = CARD_STYLES;
    doc.head.appendChild(style);
  }
}

function stageLabel(stage: PipelineStage): string {
  switch (stage) {
    case 'capturing':
    case 'preprocessing':
      return t('stagePreprocessing', undefined, 'Preparing image...');
    case 'downloading-model':
      return t('stageDownloading', undefined, 'Downloading offline model...');
    case 'ocr':
      return t('stageOcr', undefined, 'Reading text...');
    case 'translating':
      return t('stageTranslating', undefined, 'Translating locally...');
    default:
      return t('stagePreprocessing', undefined, 'Preparing image...');
  }
}

function errorLabel(code: PipelineErrorCode, fallbackMessage?: string): string {
  switch (code) {
    case 'NO_TEXT_FOUND':
      return t(
        'errNoText',
        undefined,
        'No text detected. Try selecting a larger area or switching to High Contrast.',
      );
    case 'OFFLINE_MODEL_MISSING':
      return t(
        'errOfflineModel',
        undefined,
        'This language model is not cached yet. Connect once to download it locally.',
      );
    case 'RESTRICTED_PAGE':
      return t(
        'errRestrictedPage',
        undefined,
        'This page blocks direct overlay injection. Opening SnapTranslate Viewer.',
      );
    default:
      return fallbackMessage &&
        fallbackMessage.trim().length > 0 &&
        fallbackMessage.trim() !== 'undefined' &&
        fallbackMessage.trim() !== 'null'
        ? fallbackMessage
        : t('errGeneric', undefined, 'Could not translate this capture.');
  }
}

function shortLangCode(code: string): string {
  return code.replace('_vert', '').replace('_sim', '').toUpperCase();
}

export class TranslationCard {
  private readonly root: ShadowRoot | HTMLElement;
  private readonly card: HTMLDivElement;
  private readonly badgeEl: HTMLSpanElement;
  private readonly tabsEl: HTMLDivElement;
  private readonly tabTranslated: HTMLButtonElement;
  private readonly tabOriginal: HTMLButtonElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly headerEl: HTMLDivElement;

  private activeTab: 'translated' | 'original' = 'translated';
  private lastResult: PipelineSuccessResult | null = null;
  private copyTimer: number | null = null;
  private dragCleanup: (() => void) | null = null;
  private lastAnchor: CropRect | undefined;
  private positionedByDrag = false;
  private destroyed = false;
  private readonly onDestroy?: () => void;

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.destroy();
    }
  };

  constructor(root: ShadowRoot | HTMLElement, onDestroy?: () => void) {
    this.root = root;
    this.onDestroy = onDestroy;
    ensureStyles(root);

    this.card = document.createElement('div');
    this.card.className = 'st-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-label', t('extName', undefined, 'SnapTranslate'));

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'st-card-header';

    const left = document.createElement('div');
    left.className = 'st-card-header-left';

    this.badgeEl = document.createElement('span');
    this.badgeEl.className = 'st-card-badge';
    this.badgeEl.textContent = 'SNAP';

    this.tabsEl = document.createElement('div');
    this.tabsEl.className = 'st-card-tabs';

    this.tabTranslated = document.createElement('button');
    this.tabTranslated.type = 'button';
    this.tabTranslated.className = 'st-card-tab st-active';
    this.tabTranslated.textContent = t('cardTranslatedTab', undefined, 'Translated');
    this.tabTranslated.addEventListener('click', () => this.setTab('translated'));

    this.tabOriginal = document.createElement('button');
    this.tabOriginal.type = 'button';
    this.tabOriginal.className = 'st-card-tab';
    this.tabOriginal.textContent = t('cardOriginalTab', undefined, 'Original');
    this.tabOriginal.addEventListener('click', () => this.setTab('original'));

    this.tabsEl.append(this.tabTranslated, this.tabOriginal);
    left.append(this.badgeEl, this.tabsEl);

    const actions = document.createElement('div');
    actions.className = 'st-card-actions';

    this.copyBtn = document.createElement('button');
    this.copyBtn.type = 'button';
    this.copyBtn.className = 'st-card-btn';
    this.copyBtn.textContent = t('cardCopy', undefined, 'Copy');
    this.copyBtn.addEventListener('click', () => void this.handleCopy());

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'st-card-close';
    this.closeBtn.textContent = '×';
    this.closeBtn.setAttribute('aria-label', t('cardClose', undefined, 'Close'));
    this.closeBtn.addEventListener('click', () => this.destroy());

    actions.append(this.copyBtn, this.closeBtn);
    this.headerEl.append(left, actions);

    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'st-card-body';

    this.card.append(this.headerEl, this.bodyEl);
    this.root.appendChild(this.card);

    this.setupDrag();
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  private setupDrag(): void {
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button')) return;

      event.preventDefault();
      const rect = this.card.getBoundingClientRect();
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      this.headerEl.classList.add('st-dragging');

      const onPointerMove = (moveEvent: PointerEvent) => {
        const margin = 8;
        const maxLeft = Math.max(margin, window.innerWidth - this.card.offsetWidth - margin);
        const maxTop = Math.max(margin, window.innerHeight - this.card.offsetHeight - margin);
        const nextLeft = Math.min(Math.max(margin, moveEvent.clientX - offsetX), maxLeft);
        const nextTop = Math.min(Math.max(margin, moveEvent.clientY - offsetY), maxTop);
        this.card.style.left = `${nextLeft}px`;
        this.card.style.top = `${nextTop}px`;
        this.positionedByDrag = true;
      };

      const onPointerUp = () => {
        this.headerEl.classList.remove('st-dragging');
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        this.dragCleanup = null;
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      this.dragCleanup = onPointerUp;
    };

    this.headerEl.addEventListener('pointerdown', onPointerDown);
  }

  private positionCard(anchor?: CropRect): void {
    if (this.positionedByDrag) return;
    if (anchor !== undefined) {
      this.lastAnchor = anchor;
    }
    const effectiveAnchor = anchor ?? this.lastAnchor;

    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = this.card.offsetWidth || Math.min(390, vw - margin * 2);
    const cardHeight = this.card.offsetHeight || 160;

    if (!effectiveAnchor) {
      const left = Math.max(margin, (vw - cardWidth) / 2);
      const top = Math.max(margin, (vh - cardHeight) / 2);
      this.card.style.left = `${left}px`;
      this.card.style.top = `${top}px`;
      return;
    }

    const gap = 10;
    let left = effectiveAnchor.x;
    let top = effectiveAnchor.y + effectiveAnchor.height + gap;

    if (top + cardHeight > vh - margin) {
      const aboveTop = effectiveAnchor.y - cardHeight - gap;
      if (aboveTop >= margin) {
        top = aboveTop;
      } else {
        top = vh - cardHeight - margin;
      }
    }

    left = Math.min(Math.max(margin, left), Math.max(margin, vw - cardWidth - margin));
    top = Math.min(Math.max(margin, top), Math.max(margin, vh - cardHeight - margin));

    this.card.style.left = `${left}px`;
    this.card.style.top = `${top}px`;
  }

  private setTab(tab: 'translated' | 'original'): void {
    this.activeTab = tab;
    this.tabTranslated.classList.toggle('st-active', tab === 'translated');
    this.tabOriginal.classList.toggle('st-active', tab === 'original');
    this.renderResultText();
  }

  private renderResultText(): void {
    if (!this.lastResult) return;
    const text =
      this.activeTab === 'translated'
        ? this.lastResult.translatedText
        : this.lastResult.originalText;
    this.bodyEl.replaceChildren();
    const p = document.createElement('p');
    p.className = 'st-card-text';
    p.textContent = text;
    this.bodyEl.appendChild(p);
  }

  private async handleCopy(): Promise<void> {
    if (!this.lastResult) return;
    const text =
      this.activeTab === 'translated'
        ? this.lastResult.translatedText
        : this.lastResult.originalText;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        textarea.remove();
      }
    }

    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
    }
    this.copyBtn.textContent = t('cardCopied', undefined, 'Copied');
    this.copyBtn.classList.add('st-copied');
    this.copyTimer = window.setTimeout(() => {
      this.copyBtn.textContent = t('cardCopy', undefined, 'Copy');
      this.copyBtn.classList.remove('st-copied');
      this.copyTimer = null;
    }, 1500);
  }

  showLoading(stage: PipelineStage, progress?: number, anchor?: CropRect): void {
    if (this.destroyed) return;
    this.tabsEl.style.display = 'none';
    this.copyBtn.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'st-card-loading';

    const row = document.createElement('div');
    row.className = 'st-card-loading-row';

    const spinner = document.createElement('div');
    spinner.className = 'st-spinner';

    const label = document.createElement('span');
    const pct =
      typeof progress === 'number' && Number.isFinite(progress)
        ? Math.max(0, Math.min(100, Math.round(progress * 100)))
        : null;
    label.textContent = pct !== null ? `${stageLabel(stage)} ${pct}%` : stageLabel(stage);

    row.append(spinner, label);
    wrap.appendChild(row);

    if (pct !== null) {
      const track = document.createElement('div');
      track.className = 'st-progress-track';
      const fill = document.createElement('div');
      fill.className = 'st-progress-fill';
      fill.style.width = `${pct}%`;
      track.appendChild(fill);
      wrap.appendChild(track);
    }

    this.bodyEl.replaceChildren(wrap);
    this.positionCard(anchor);
  }

  showResult(result: PipelineSuccessResult, anchor?: CropRect): void {
    if (this.destroyed) return;
    this.lastResult = result;
    this.badgeEl.textContent = `${shortLangCode(result.srcLang)} → ${shortLangCode(result.dstLang)}`;
    this.tabsEl.style.display = 'inline-flex';
    this.copyBtn.style.display = 'inline-flex';
    this.setTab('translated');
    this.positionCard(anchor);
  }

  showError(
    code: PipelineErrorCode,
    message?: string,
    onRetry?: () => void,
    anchor?: CropRect,
  ): void {
    if (this.destroyed) return;
    this.lastResult = null;
    this.tabsEl.style.display = 'none';
    this.copyBtn.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'st-card-error';

    const msg = document.createElement('p');
    msg.className = 'st-card-error-msg';
    msg.textContent = errorLabel(code, message);
    wrap.appendChild(msg);

    if (onRetry) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'st-card-btn st-primary';
      retryBtn.textContent = t('cardRetry', undefined, 'Crop again');
      retryBtn.addEventListener('click', () => {
        this.destroy();
        onRetry();
      });
      wrap.appendChild(retryBtn);
    }

    this.bodyEl.replaceChildren(wrap);
    this.positionCard(anchor);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
    if (this.dragCleanup) {
      this.dragCleanup();
      this.dragCleanup = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown, true);
    this.card.remove();
    this.onDestroy?.();
  }
}
