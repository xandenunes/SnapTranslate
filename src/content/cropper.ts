import { isCropTooSmall } from '../pipeline/preprocess';
import type { CropRect } from '../shared/types';

const CROP_STYLES = `
.st-crop-layer {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  cursor: crosshair;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  background: var(--st-backdrop);
  font-family: var(--st-font);
}

.st-crop-layer.st-dragging {
  background: transparent;
}

.st-crop-hint {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--st-bg);
  color: var(--st-text);
  border: 1px solid var(--st-border);
  box-shadow: var(--st-shadow);
  font: 500 var(--st-font-size-ui)/1.3 var(--st-font);
  pointer-events: none;
  white-space: nowrap;
  z-index: 2147483647;
}

.st-crop-box {
  position: fixed;
  display: none;
  border: 1.5px solid var(--st-primary);
  border-radius: var(--st-radius-crop);
  box-shadow: 0 0 0 9999px var(--st-backdrop);
  pointer-events: none;
  box-sizing: border-box;
}
`;

function ensureStyles(root: ShadowRoot | HTMLElement): void {
  const selector = 'style[data-st-crop-styles="true"]';
  if (root instanceof ShadowRoot) {
    if (root.querySelector(selector)) return;
    const style = document.createElement('style');
    style.setAttribute('data-st-crop-styles', 'true');
    style.textContent = CROP_STYLES;
    root.appendChild(style);
  } else {
    const doc = root.ownerDocument;
    if (!doc || doc.head.querySelector(selector)) return;
    const style = doc.createElement('style');
    style.setAttribute('data-st-crop-styles', 'true');
    style.textContent = CROP_STYLES;
    doc.head.appendChild(style);
  }
}

export function startCropSelection(
  root: ShadowRoot | HTMLElement,
  hint: string,
  onSelect: (rect: CropRect) => void,
  onCancel: () => void,
): () => void {
  ensureStyles(root);

  const layer = document.createElement('div');
  layer.className = 'st-crop-layer';

  const hintEl = document.createElement('div');
  hintEl.className = 'st-crop-hint';
  hintEl.textContent = hint;

  const box = document.createElement('div');
  box.className = 'st-crop-box';

  layer.appendChild(hintEl);
  layer.appendChild(box);
  root.appendChild(layer);

  let active = true;
  let dragging = false;
  let startX = 0;
  let startY = 0;

  const updateBox = (currentX: number, currentY: number): CropRect => {
    const x = Math.min(startX, currentX);
    const y = Math.min(startY, currentY);
    const width = Math.abs(currentX - startX);
    const height = Math.abs(currentY - startY);

    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;

    return { x, y, width, height };
  };

  const resetSelection = () => {
    dragging = false;
    layer.classList.remove('st-dragging');
    box.style.display = 'none';
    box.style.width = '0px';
    box.style.height = '0px';
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    dragging = false;
    window.removeEventListener('keydown', handleKeyDown, true);
    layer.removeEventListener('pointerdown', handlePointerDown);
    layer.removeEventListener('pointermove', handlePointerMove);
    layer.removeEventListener('pointerup', handlePointerUp);
    layer.removeEventListener('pointercancel', handlePointerCancel);
    layer.remove();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cleanup();
      onCancel();
    }
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    layer.classList.add('st-dragging');
    box.style.display = 'block';
    updateBox(startX, startY);
    try {
      layer.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable in this environment.
    }
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!dragging) return;
    event.preventDefault();
    updateBox(event.clientX, event.clientY);
  };

  const handlePointerUp = (event: PointerEvent) => {
    if (!dragging) return;
    event.preventDefault();
    const rect = updateBox(event.clientX, event.clientY);
    try {
      layer.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore release errors.
    }

    if (isCropTooSmall(rect)) {
      resetSelection();
      return;
    }

    cleanup();
    onSelect(rect);
  };

  const handlePointerCancel = () => {
    if (dragging) {
      resetSelection();
    }
  };

  window.addEventListener('keydown', handleKeyDown, true);
  layer.addEventListener('pointerdown', handlePointerDown);
  layer.addEventListener('pointermove', handlePointerMove);
  layer.addEventListener('pointerup', handlePointerUp);
  layer.addEventListener('pointercancel', handlePointerCancel);

  return cleanup;
}
