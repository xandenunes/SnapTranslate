import { t } from '../shared/i18n';
import type { PreprocessMode, ThemeMode } from '../shared/types';
import { clearCachedModels, listCachedModels, removeCachedModel } from '../storage/model-cache';
import { loadSettings, saveSettings } from '../storage/settings';

function applyTheme(theme: ThemeMode): void {
  if (theme === 'auto') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

function populateSelect(
  select: HTMLSelectElement,
  options: ReadonlyArray<{ value: string; label: string }>,
  selected: string,
): void {
  select.replaceChildren();
  for (const opt of options) {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    el.selected = opt.value === selected;
    select.appendChild(el);
  }
}

let savedTimer: number | undefined;

function showSavedToast(toast: HTMLElement): void {
  toast.textContent = t('optionsSaved', undefined, 'Settings saved');
  toast.hidden = false;
  if (savedTimer !== undefined) {
    window.clearTimeout(savedTimer);
  }
  savedTimer = window.setTimeout(() => {
    toast.hidden = true;
    savedTimer = undefined;
  }, 1800);
}

async function renderModels(
  listEl: HTMLUListElement,
  emptyEl: HTMLElement,
  clearAllBtn: HTMLButtonElement,
  toast: HTMLElement,
): Promise<void> {
  const models = await listCachedModels();
  listEl.replaceChildren();

  if (models.length === 0) {
    listEl.hidden = true;
    emptyEl.hidden = false;
    clearAllBtn.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  listEl.hidden = false;
  clearAllBtn.hidden = false;

  const removeLabel = t('optionsRemove', undefined, 'Remove');

  for (const record of models) {
    const li = document.createElement('li');
    li.className = 'model-item';

    const info = document.createElement('div');
    info.className = 'model-info';

    const badge = document.createElement('span');
    badge.className = 'kind-badge';
    badge.dataset.kind = record.kind;
    badge.textContent = record.kind === 'ocr' ? 'OCR' : 'TR';

    const label = document.createElement('span');
    label.className = 'model-label';
    label.textContent = record.label || record.id;
    label.title = record.id;

    info.append(badge, label);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-outline';
    removeBtn.textContent = removeLabel;
    removeBtn.addEventListener('click', async () => {
      await removeCachedModel(record.id);
      await renderModels(listEl, emptyEl, clearAllBtn, toast);
      showSavedToast(toast);
    });

    li.append(info, removeBtn);
    listEl.appendChild(li);
  }
}

async function init(): Promise<void> {
  const pageTitle = document.getElementById('pageTitle');
  const savedToast = document.getElementById('savedToast');
  const themeLabel = document.getElementById('themeLabel');
  const themeSelect = document.getElementById('themeSelect') as HTMLSelectElement | null;
  const preprocessLabel = document.getElementById('preprocessLabel');
  const preprocessSelect = document.getElementById('preprocessSelect') as HTMLSelectElement | null;
  const modelsTitle = document.getElementById('modelsTitle');
  const modelsEmpty = document.getElementById('modelsEmpty');
  const modelsList = document.getElementById('modelsList') as HTMLUListElement | null;
  const clearAllBtn = document.getElementById('clearAllBtn') as HTMLButtonElement | null;
  const shortcutTitle = document.getElementById('shortcutTitle');
  const shortcutDesc = document.getElementById('shortcutDesc');

  if (
    !savedToast ||
    !themeSelect ||
    !preprocessSelect ||
    !modelsEmpty ||
    !modelsList ||
    !clearAllBtn
  ) {
    return;
  }

  const titleText = t('optionsTitle', undefined, 'SnapTranslate Settings');
  document.title = titleText;
  if (pageTitle) pageTitle.textContent = titleText;
  if (themeLabel) themeLabel.textContent = t('optionsTheme', undefined, 'Theme');
  if (preprocessLabel) {
    preprocessLabel.textContent = t('optionsPreprocess', undefined, 'Image preprocessing');
  }
  if (modelsTitle) {
    modelsTitle.textContent = t('optionsModelsTitle', undefined, 'Offline models cache');
  }
  modelsEmpty.textContent = t(
    'optionsModelsEmpty',
    undefined,
    'No cached models recorded yet. Models are downloaded automatically on first use.',
  );
  clearAllBtn.textContent = t('optionsClearAll', undefined, 'Clear all cached records');
  if (shortcutTitle) {
    shortcutTitle.textContent = t('optionsShortcutTitle', undefined, 'Keyboard shortcut');
  }
  if (shortcutDesc) {
    shortcutDesc.textContent = t(
      'optionsShortcutDesc',
      undefined,
      'Default shortcut: Alt+Shift+S. You can customize it in about:addons → Manage Extension Shortcuts.',
    );
  }

  const settings = await loadSettings();
  applyTheme(settings.theme);

  populateSelect(
    themeSelect,
    [
      { value: 'auto', label: t('optionsThemeAuto', undefined, 'Automatic') },
      { value: 'light', label: t('optionsThemeLight', undefined, 'Light') },
      { value: 'dark', label: t('optionsThemeDark', undefined, 'Dark') },
    ],
    settings.theme,
  );

  populateSelect(
    preprocessSelect,
    [
      { value: 'auto', label: t('optionsPreprocessAuto', undefined, 'Automatic') },
      {
        value: 'high-contrast',
        label: t('optionsPreprocessHighContrast', undefined, 'High contrast'),
      },
      {
        value: 'light-on-dark',
        label: t('optionsPreprocessLightOnDark', undefined, 'Light text on dark background'),
      },
    ],
    settings.preprocessMode,
  );

  themeSelect.addEventListener('change', async () => {
    const theme = themeSelect.value as ThemeMode;
    applyTheme(theme);
    await saveSettings({ theme });
    showSavedToast(savedToast);
  });

  preprocessSelect.addEventListener('change', async () => {
    const preprocessMode = preprocessSelect.value as PreprocessMode;
    await saveSettings({ preprocessMode });
    showSavedToast(savedToast);
  });

  clearAllBtn.addEventListener('click', async () => {
    await clearCachedModels();
    await renderModels(modelsList, modelsEmpty, clearAllBtn, savedToast);
    showSavedToast(savedToast);
  });

  await renderModels(modelsList, modelsEmpty, clearAllBtn, savedToast);
}

void init();
