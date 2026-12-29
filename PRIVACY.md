# SnapTranslate — Privacy Policy / Política de Privacidade

## English

**SnapTranslate does not collect, store externally, sell, or transmit any personal data, browsing history, screenshots, or extracted text.**

- All image cropping, preprocessing, OCR (`Tesseract.js` WASM), and neural translation (`Transformers.js` / `Opus-MT` ONNX WASM) run **100% locally inside your browser**.
- User settings (selected languages, theme, preprocessing mode) and cached model metadata are stored exclusively on your device via `browser.storage.local`.
- **Network requests:** The extension only connects to `https://cdn.jsdelivr.net` (Tesseract language data) and `https://huggingface.co` (quantized `Opus-MT` translation model weights) to download **static, public model files** on first use for each language pair. No screenshot, URL, or text is ever sent in those requests.
- Temporary screenshot captures used by the SnapTranslate Viewer (for native PDFs/restricted tabs) remain only in browser session memory (`browser.storage.session`) and are never transmitted.

## Português

**O SnapTranslate não coleta, não armazena externamente, não vende e não transmite nenhum dado pessoal, histórico de navegação, captura de tela ou texto extraído.**

- Todo o recorte, pré-processamento de imagem, OCR (`Tesseract.js` WASM) e tradução neural (`Transformers.js` / `Opus-MT` ONNX WASM) acontecem **100% localmente no seu navegador**.
- As preferências (idiomas, tema, modo de pré-processamento) e os registros de cache ficam salvos apenas no seu dispositivo via `browser.storage.local`.
- **Requisições de rede:** A extensão acessa apenas `https://cdn.jsdelivr.net` (dados de idioma do Tesseract) e `https://huggingface.co` (pesos quantizados `Opus-MT`) para baixar **arquivos estáticos públicos de modelo** no primeiro uso de cada idioma. Nenhuma imagem, URL ou texto é enviado nessas requisições.
- Capturas temporárias abertas no SnapTranslate Viewer (para PDFs nativos/páginas restritas) ficam apenas na memória de sessão do navegador (`browser.storage.session`) e nunca são transmitidas.
