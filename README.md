<div align="center">
  <img src="assets/icon.svg" alt="SnapTranslate Logo" width="80" height="80" />
  <h1>SnapTranslate</h1>
  <p>
    <strong>Recorte e traduza textos de imagens, PDFs, livros e documentações — 100% local no navegador.</strong>
  </p>
  <p>
    Extensão <strong>Firefox WebExtension (MV3)</strong> compatível com <strong>Zen Browser</strong>, sem chaves de API e sem servidor próprio.
  </p>
</div>

---

## Sobre o projeto

O **SnapTranslate** nasceu com um objetivo simples: ser **o menos invasivo possível** e oferecer uma **tradução fácil e rápida de pequenos textos** enquanto você lê PDFs, livros digitais, artigos, documentações técnicas ou imagens em outro idioma.

Em vez de alterar a página inteira ou obrigar você a copiar e colar trechos em outro site, basta recortar exatamente o que quer entender (`Alt + Shift + S`). Um card discreto aparece perto do trecho com a tradução, botão para alternar entre **Traduzido | Original** e cópia com um clique — fechando imediatamente com `Esc`.

### Desempenho (aquecimento)
Por rodar **100% localmente no navegador**, o primeiro uso após abrir o navegador ou trocar de idioma é **um pouco mais lento**, pois precisa baixar/carregar os modelos de OCR e tradução na memória (e no cache local). A partir do momento em que os modelos **aquecem**, as traduções seguintes ficam **bem mais rápidas**. Depois de 5 minutos sem uso, a extensão libera a memória automaticamente para manter o navegador leve.

## Recursos

- **100% no navegador (Local / Offline):** OCR com **Tesseract.js** (WASM) e tradução neural com **Transformers.js** (`Opus-MT` quantizado em ONNX/WASM), ambos empacotados localmente para respeitar a CSP do Firefox MV3.
- **Captura híbrida (menos invasiva):**
  - **Recorte de área** como modo padrão (`Alt + Shift + S`, botão na barra ou menu de contexto).
  - **Tela inteira visível** como opção secundária.
- **Pré-processamento focado em leitura:** escala de cinza, normalização de contraste, **inversão automática para modo escuro** (texto claro em fundo escuro), *upscale* de trechos pequenos e modo **Alto Contraste (Otsu)**.
- **Tradução com pivô via inglês:** usa modelos diretos `Opus-MT` quando disponíveis (ex.: `Xenova/opus-mt-en-ROMANCE` para `EN → PT`) e pivoteia via inglês para pares distantes (ex.: `JA/KO/ZH → EN → PT`).
- **Viewer dedicado para PDFs e páginas restritas:** quando o navegador bloqueia injeção direta (como `pdf.js` ou páginas internas), abre o `SnapTranslate Viewer` com zoom, recorte rápido e suporte a imagens locais.
- **Interface limpa e isolada (Shadow DOM):** paleta branco e azul inspirada na familiaridade visual de tradutores modernos, com **tema escuro** automático/manual e alternância rápida entre **Traduzido | Original**.
- **Internacionalização (i18n):** interface em **Português (`pt_BR`)** e **Inglês (`en`)**.
- **Gestão de memória:** modelos são carregados sob demanda e descarregados automaticamente após 5 minutos de inatividade.

## Privacidade

- **Nenhuma captura de tela ou texto extraído é enviado para servidores externos.**
- Apenas os **pesos estáticos** dos modelos de idioma são baixados sob demanda na primeira utilização a partir de:
  - `https://cdn.jsdelivr.net` (dados `tessdata_fast` do Tesseract.js)
  - `https://huggingface.co` (modelos quantizados `Opus-MT` via Transformers.js)
- Os scripts executáveis (workers e arquivos `.wasm` do Tesseract e do ONNX Runtime) já são empacotados localmente em `dist/vendor/`.

## Tecnologias utilizadas

| Camada | Tecnologia | Uso |
| :--- | :--- | :--- |
| **Plataforma** | Firefox WebExtensions (MV3) | Extensão compatível com Firefox e Zen Browser |
| **Linguagem** | TypeScript | Código tipado com checagem estrita (`noUnusedLocals` / `noUnusedParameters`) |
| **Bundler** | esbuild | Empacotamento rápido multi-entry e cópia dos binários WASM locais |
| **OCR Local** | Tesseract.js (WASM) | Reconhecimento de texto em imagens e capturas, com worker e core locais |
| **Tradução Local** | Transformers.js + ONNX Runtime Web | Execução neural quantizada de modelos `Opus-MT` (incluindo pivô via inglês) |
| **Imagem** | HTML5 Canvas API | Recorte com escala HiDPI, inversão automática (modo escuro) e alto contraste Otsu |
| **Interface** | Shadow DOM + CSS Variables | Card flutuante isolado da página, tema claro/escuro e zero dependências de framework |
| **Internacionalização** | `browser.i18n` (`_locales/`) | Suporte a Português (`pt_BR`) e Inglês (`en`) |
| **Testes** | Vitest | Testes unitários de pré-processamento, roteamento de tradução, storage e orquestrador |

## Como instalar para testar (Firefox / Zen Browser)

1. Gere o build do projeto (veja [Desenvolvimento](#desenvolvimento)).
2. Abra `about:debugging#/runtime/this-firefox` no Firefox ou Zen Browser.
3. Clique em **Carregar extensão temporária...** (*Load Temporary Add-on...*).
4. Selecione o arquivo `dist/manifest.json`.
5. Use o atalho **`Alt + Shift + S`**, o ícone da barra ou o botão direito (**SnapTranslate: Recortar e traduzir**).

> **Dica para PDFs locais (`file://`):** habilite o acesso a URLs de arquivo nas configurações da extensão em `about:addons`.

## Desenvolvimento

### Pré-requisitos
- Node.js 20+ (testado com Node 24)
- npm

### Comandos

```bash
# Instalar dependências
npm install

# Executar testes unitários (Vitest)
npm test

# Checar tipos TypeScript (incluindo noUnusedLocals/noUnusedParameters)
npm run typecheck

# Build de desenvolvimento (com sourcemaps)
npm run build

# Build de produção (sem sourcemaps, pronto para empacotar na AMO)
npm run build:prod
```

*(No Windows PowerShell, se a execução de scripts `.ps1` estiver desabilitada, use `npm.cmd` no lugar de `npm`.)*

## Estrutura do Projeto

```text
snaptranslate/
├── _locales/                  # Dicionários i18n (en, pt_BR)
├── assets/                    # Ícone SVG da extensão
├── docs/superpowers/          # Documento de design e plano de implementação
├── src/
│   ├── background/            # Event page MV3 (comandos, menus, captura e orquestração)
│   ├── content/               # Cropper, card flutuante (Shadow DOM) e overlay
│   ├── engines/
│   │   ├── ocr/               # Adapter Tesseract.js com worker/WASM locais
│   │   └── translate/         # Adapter Transformers.js, roteamento Opus-MT e idle lifecycle
│   ├── options/               # Página de configurações e gerenciamento de cache
│   ├── pipeline/              # Pré-processamento de imagem e orquestrador do pipeline
│   ├── popup/                 # Popup compacto da barra de ferramentas
│   ├── shared/                # Tipos compartilhados e helper i18n
│   ├── storage/               # Persistência de configurações e registros de cache
│   ├── styles/                # Design tokens (tema claro e escuro)
│   └── viewer/                # Viewer dedicado para PDFs nativos e páginas restritas
├── tests/                     # Testes unitários (Vitest)
├── build.mjs                  # Script de build com esbuild + cópia dos binários WASM
├── manifest.json              # Manifesto Firefox WebExtension MV3
├── package.json
└── tsconfig.json
```

## Publicação na Mozilla Add-ons (AMO)

Para reproduzir o pacote de produção a partir do código-fonte:

```bash
npm install
npm run build:prod
```

O conteúdo da pasta `dist/` (com `manifest.json` na raiz do `.zip`) corresponde ao pacote da extensão.

---

<p align="center">
  Documentação de design: <a href="docs/superpowers/specs/2026-12-21-snaptranslate-design.md">2026-12-21-snaptranslate-design.md</a>
</p>
