import { t } from '../shared/i18n';
import type { LangCode, OcrLangCode, PipelineMessage, ThemeMode } from '../shared/types';
import { listCachedModels } from '../storage/model-cache';
import { loadSettings, saveSettings } from '../storage/settings';

const OCR_LANGUAGES: ReadonlyArray<{ code: OcrLangCode; label: string }> = [
  { code: 'eng', label: 'English' },
  { code: 'por', label: 'Portuguese' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'jpn_vert', label: 'Japanese (vertical)' },
  { code: 'kor', label: 'Korean' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
];

const TARGET_LANGUAGES: ReadonlyArray<{ code: LangCode; label: string }> = [
  { code: 'por', label: 'Portuguese' },
  { code: 'eng', label: 'English' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'kor', label: 'Korean' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
];

function applyTheme(theme: ThemeMode): void {
  if (theme === 'auto') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

function normalizeToTargetLang(code: OcrLangCode): LangCode {
  return code === 'jpn_vert' ? 'jpn' : code;
}

function populateSelect(
  select: HTMLSelectElement,
  items: ReadonlyArray<{ code: string; label: string }>,
  selected: string,
): void {
  select.replaceChildren();
  for (const item of items) {
    const option = document.createElement('option');
    option.value = item.code;
    option.textContent = item.label;
    option.selected = item.code === selected;
    select.appendChild(option);
  }
}

async function updateModelStatusBadge(
  badge: HTMLElement,
  textEl: HTMLElement,
  srcLang: OcrLangCode,
  dstLang: LangCode,
): Promise<void> {
  const cached = await listCachedModels();
  const normalizedSrc = normalizeToTargetLang(srcLang);
  const hasOcr = cached.some((entry) => entry.id === `ocr:${srcLang}`);
  const hasTr =
    normalizedSrc === dstLang ||
    cached.some((entry) => entry.id === `tr:${normalizedSrc}->${dstLang}`);
  const isReady = hasOcr && hasTr;

  badge.dataset.ready = isReady ? 'true' : 'false';
  textEl.textContent = isReady
    ? t('popupModelsReady', undefined, 'Ready locally')
    : t('popupModelsOnDemand', undefined, 'Downloads on first use');
  badge.title = textEl.textContent;
}

async function sendAction(type: PipelineMessage['type']): Promise<void> {
  try {
    await browser.runtime.sendMessage({ type } satisfies PipelineMessage);
  } finally {
    window.close();
  }
}

async function init(): Promise<void> {
  const brandTitle = document.getElementById('brandTitle');
  const srcLangLabel = document.getElementById('srcLangLabel');
  const dstLangLabel = document.getElementById('dstLangLabel');
  const srcSelect = document.getElementById('srcLang') as HTMLSelectElement | null;
  const dstSelect = document.getElementById('dstLang') as HTMLSelectElement | null;
  const swapBtn = document.getElementById('swapBtn') as HTMLButtonElement | null;
  const cropBtn = document.getElementById('cropBtn') as HTMLButtonElement | null;
  const fullBtn = document.getElementById('fullBtn') as HTMLButtonElement | null;
  const optionsLink = document.getElementById('optionsLink') as HTMLButtonElement | null;
  const statusBadge = document.getElementById('modelStatus');
  const statusText = document.getElementById('modelStatusText');

  if (
    !srcSelect ||
    !dstSelect ||
    !swapBtn ||
    !cropBtn ||
    !fullBtn ||
    !optionsLink ||
    !statusBadge ||
    !statusText
  ) {
    return;
  }

  if (brandTitle) brandTitle.textContent = t('extName', undefined, 'SnapTranslate');
  if (srcLangLabel) srcLangLabel.textContent = t('popupSourceLang', undefined, 'Source language');
  if (dstLangLabel) dstLangLabel.textContent = t('popupTargetLang', undefined, 'Target language');
  const swapLabel = t('popupSwapLangs', undefined, 'Swap languages');
  swapBtn.title = swapLabel;
  swapBtn.setAttribute('aria-label', swapLabel);
  cropBtn.textContent = t('popupCropButton', undefined, 'Crop area');
  fullBtn.textContent = t('popupFullButton', undefined, 'Translate full screen');
  optionsLink.textContent = t('popupOptionsLink', undefined, 'Settings & offline models');

  const settings = await loadSettings();
  applyTheme(settings.theme);

  populateSelect(srcSelect, OCR_LANGUAGES, settings.srcLang);
  populateSelect(dstSelect, TARGET_LANGUAGES, settings.dstLang);
  await updateModelStatusBadge(statusBadge, statusText, settings.srcLang, settings.dstLang);

  srcSelect.addEventListener('change', async () => {
    const srcLang = srcSelect.value as OcrLangCode;
    const updated = await saveSettings({ srcLang });
    await updateModelStatusBadge(statusBadge, statusText, updated.srcLang, updated.dstLang);
  });

  dstSelect.addEventListener('change', async () => {
    const dstLang = dstSelect.value as LangCode;
    const updated = await saveSettings({ dstLang });
    await updateModelStatusBadge(statusBadge, statusText, updated.srcLang, updated.dstLang);
  });

  swapBtn.addEventListener('click', async () => {
    const currentSrc = srcSelect.value as OcrLangCode;
    const currentDst = dstSelect.value as LangCode;
    const nextSrc: OcrLangCode = currentDst;
    const nextDst: LangCode = normalizeToTargetLang(currentSrc);

    srcSelect.value = nextSrc;
    dstSelect.value = nextDst;

    const updated = await saveSettings({ srcLang: nextSrc, dstLang: nextDst });
    await updateModelStatusBadge(statusBadge, statusText, updated.srcLang, updated.dstLang);
  });

  cropBtn.addEventListener('click', () => {
    void sendAction('ST_START_CROP');
  });

  fullBtn.addEventListener('click', () => {
    void sendAction('ST_CAPTURE_FULL');
  });

  optionsLink.addEventListener('click', () => {
    void browser.runtime.openOptionsPage();
    window.close();
  });
}

void init();
