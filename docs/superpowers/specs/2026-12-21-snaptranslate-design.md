# SnapTranslate — Documento de Design

**Data:** 2026-12-21  
**Plataforma:** Extensão do Firefox (WebExtension) compatível com Zen Browser  
**Status:** Rascunho para revisão (pós-brainstorming)

---

## 1. Visão Geral e Intenção

**SnapTranslate** é uma extensão do Firefox compatível com o **Zen Browser** que permite capturar rapidamente um trecho da tela (ou a aba visível inteira), reconhecer o texto presente na imagem via OCR e exibir a tradução para o idioma selecionado — **tudo 100% dentro do navegador, sem chaves de API e sem servidor próprio**.

### Por que este projeto existe
Ao ler **PDFs, livros digitais, artigos científicos, documentações técnicas** (e também imagens ou quadrinhos/mangás em outros idiomas), o usuário frequentemente encontra trechos que não são selecionáveis como texto (imagens, diagramas, páginas escaneadas, *canvas* ou texto estilizado). Copiar e colar em um tradutor externo quebra o foco da leitura.

O SnapTranslate resolve isso permitindo recortar exatamente o trecho desejado com um gesto rápido e ver a tradução de forma discreta, com acesso imediato ao texto original para apoiar o **aprendizado do idioma** e a **compreensão precisa do contexto**.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos
- **Privacidade e independência total:** OCR e tradução executados localmente no navegador (WebAssembly). Nenhuma captura de tela ou texto extraído é enviado para servidores externos (apenas pesos estáticos de modelos são baixados sob demanda uma única vez).
- **Baixa invasividade:** o modo padrão é o **recorte de área** selecionado pelo usuário; a captura de tela inteira existe como opção secundária (híbrido).
- **Prioridade na leitura do texto:** a fidelidade estética do print capturado não importa — a imagem pode ser transformada (escala de cinza, contraste, binarização, *upscale*) para maximizar a precisão do OCR.
- **Experiência familiar e neutra:** identidade visual limpa em **branco e azul** (com suporte a modo escuro), remetendo à clareza visual de tradutores conhecidos como o Google Translate, adequada para PDFs, livros, artigos e documentações.
- **Apoio ao estudo:** exibir o texto traduzido com alternância rápida (*toggle*) para o texto original reconhecido e cópia com um clique.
- **Compatibilidade plena com Zen Browser:** respeitar o ecossistema de extensões do Firefox (Gecko).
- **Internacionalização desde a v1:** interface completa em **Português (PT-BR)** e **Inglês (EN)** usando `browser.i18n` (`_locales/`).

### Não-Objetivos (fora do escopo inicial)
- Não é um **Zen Mod nativo** (que aceita apenas CSS para estilizar o *chrome* do navegador e não executa JavaScript).
- Não possui backend próprio, contas de usuário, sincronização em nuvem ou integração com APIs pagas/chaves BYOK na v1.
- Não substitui um tradutor completo de página inteira baseada em DOM (o foco é **texto em imagem/captura**).
- Não realiza captura fora da janela/aba do navegador (sem integração com SO nativo).
- Não busca preservar ou reconstruir artisticamente a imagem original (*inpainting*).

### Anti-Objetivos (o que seria falha mesmo funcionando tecnicamente)
- Enviar capturas de tela do usuário para a internet sem consentimento (quebra a premissa 100% local).
- Poluir a tela de leitura com barras fixas, banners ou overlays opacos impossíveis de dispensar com `Esc`.
- Deixar a extensão pesada demais na instalação inicial baixando todos os idiomas de OCR/tradução de uma vez (pacotes devem ser baixados sob demanda e armazenados em cache local).
- Travar a thread principal da página do usuário enquanto OCR ou tradução rodam.

---

## 3. Restrições Técnicas e do Ambiente

1. **Zen Mods vs. WebExtensions:** Mods nativos do Zen Browser suportam apenas CSS e configurações estáticas. Para capturar abas, rodar OCR em WebAssembly e traduzir localmente, o projeto é uma **extensão Firefox (WebExtension)**.
2. **Manifest V3 no Firefox (Event Page):** utilizar `manifest_version: 3` com `background.scripts` (event page não persistente no Firefox/Zen). Como a página de fundo pode ser suspensa quando ociosa, o orquestrador deve:
   - carregar modelos sob demanda a partir do cache local (`IndexedDB`);
   - manter o modelo *quente* durante sessões ativas de leitura (ex.: janela de ociosidade ou porta ativa enquanto o usuário lê);
   - liberar memória automaticamente após inatividade para não manter 150–350 MB presos em segundo plano *(decisão técnica proposta)*.
3. **Content Security Policy (CSP) e WebAssembly:** declarar `'wasm-unsafe-eval'` em `content_security_policy.extension_pages` para executar `Tesseract.js` e o motor de tradução neural (`Transformers.js` / ONNX Runtime WASM), além de `connect-src` restrito aos hosts aprovados de download de modelos estáticos.
4. **PDF viewer nativo (`pdf.js`) e páginas protegidas:** como **PDFs e livros digitais são um caso de uso central**, o visualizador de PDF nativo do Firefox (`pdf.js`) e arquivos locais `file://` não podem ser tratados apenas como caso raro. O módulo `viewer/` da extensão atua como **fluxo principal para PDFs/páginas restritas** (quando a injeção direta de content script é bloqueada pelo navegador), oferecendo paridade de UX: tema claro/escuro, zoom/pan, recorte rápido, re-recorte e atalhos de teclado *(decisão técnica proposta)*.
5. **HiDPI / Zoom da aba:** coordenadas do retângulo de recorte (`CSS pixels`) devem ser multiplicadas por `window.devicePixelRatio` ao recortar a imagem retornada por `captureVisibleTab`.
6. **Tamanho, origem e cache de modelos:** modelos de OCR e tradução são baixados sob demanda uma única vez e persistidos em `IndexedDB` (ou Cache API), com indicador claro de progresso e gerenciamento na página de opções. As origens estáticas permitidas na v1 (decisão técnica proposta) são:
   - `https://cdn.jsdelivr.net` (dados `tessdata_fast` do Tesseract.js);
   - `https://huggingface.co` e CDNs de pesos referenciados (modelos quantizados `Opus-MT` via Transformers.js).
   Nenhuma imagem ou texto do usuário é enviado a essas origens.

---

## 4. Abordagens Consideradas

| Abordagem | Descrição | Prós | Contras | Decisão |
| :--- | :--- | :--- | :--- | :--- |
| **A — 100% no navegador (Local / Offline)** | Captura via `tabs.captureVisibleTab`, pré-processamento em `<canvas>`, OCR com `Tesseract.js` (WASM) e tradução local (ex.: `Transformers.js` com Opus-MT/NLLB ou Bergamot WASM) em cache local. | Privacidade total, zero custo, sem chaves de API, sem backend para manter. | Primeira carga/download de modelos mais pesada; menor precisão que modelos de visão em nuvem para fontes muito estilizadas (ex.: mangá). | **Escolhida** |
| **B — BYOK / APIs em nuvem** | Extensão leve que envia o recorte para Gemini, OpenAI, DeepL ou Google Cloud usando a chave do próprio usuário. | Excelente precisão em mangá/texto vertical e pacote muito leve. | Exige internet, configuração de chave de API e envia imagens para terceiros. | Descartada |
| **C — Backend próprio** | API intermediária que executa OCR especializado (ex.: MangaOCR/PaddleOCR) e tradução no servidor. | Experiência "instalou e usou" com alta precisão. | Custo contínuo, manutenção de servidor e maior complexidade de infraestrutura. | Descartada |

**Justificativa da escolha:** o usuário definiu como requisito central que o **SnapTranslate funcione 100% no navegador**, priorizando privacidade, independência de serviços externos e simplicidade de uso sem chaves de API — mesmo que a imagem recortada seja visualmente degradada no pré-processamento para favorecer a leitura do texto.

---

## 5. Identidade Visual e Design System

### 5.1 Marca e Tom
- **Nome:** **SnapTranslate**
- **Personalidade:** neutra, limpa, produtiva e confiável — adequada para leitura de livros, PDFs, artigos e documentações, sem estética temática de nicho.
- **Referência visual:** paleta **branco e azul** inspirada na familiaridade do Google Translate, com versão escura natural para harmonizar com o Zen Browser.

### 5.2 Paleta de Cores

| Token | Tema Claro (Padrão) | Tema Escuro (Zen / Sistema) | Uso |
| :--- | :--- | :--- | :--- |
| `--st-primary` | `#1A73E8` | `#8AB4F8` | Botão principal, borda de seleção, aba ativa, links |
| `--st-primary-hover` | `#1557B0` | `#AECBFA` | Estado hover do destaque principal |
| `--st-primary-soft` | `#E8F0FE` | `#1F2D42` | Fundo de chips ativos, destaque sutil no recorte |
| `--st-bg` | `#FFFFFF` | `#202124` | Fundo do card de tradução e do popup |
| `--st-bg-secondary` | `#F8F9FA` | `#292A2D` | Cabeçalho, barra de controles, área de status |
| `--st-border` | `#DADCE0` | `#3C4043` | Divisórias sutis e contornos |
| `--st-text` | `#202124` | `#E8EAED` | Texto principal e tradução |
| `--st-text-muted` | `#5F6368` | `#9AA0A6` | Rótulos secundários, status, ícone inativo |
| `--st-backdrop` | `rgba(32, 33, 36, 0.28)` | `rgba(0, 0, 0, 0.45)` | Véu suave durante o modo de recorte |
| `--st-danger` | `#D93025` | `#F28B82` | Mensagens de erro e exclusão de modelos em cache |
| `--st-success` | `#188038` | `#81C995` | Confirmação de cópia e modelo pronto |

O tema acompanha automaticamente `prefers-color-scheme`, com opção de escolha manual nas configurações (`Automático`, `Claro`, `Escuro`).

### 5.3 Tipografia e Espaçamento
- **Fonte UI:** `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` (zero peso extra no pacote e nativa no Firefox/Zen).
- **Corpo do texto traduzido:** `14px`–`15px`, `line-height: 1.55`, otimizado para leitura de parágrafos em PDFs e artigos.
- **Raios de borda:** `10px` no card de tradução e popup; `6px` em botões e chips; `2px` no retângulo de recorte.
- **Sombra do overlay:** `0 8px 28px rgba(0, 0, 0, 0.18)` para destacar o card com leveza sobre qualquer página.

### 5.4 Componentes de Interface

1. **Overlay de recorte (modo padrão):**
   - Véu translúcido sobre a aba ativa.
   - Cursor em cruz fina (`crosshair`).
   - Retângulo de seleção recortando a área clara (efeito *cutout*) com borda `1.5px solid var(--st-primary)`.
   - Dica mínima no topo/rodapé: *"Arraste para selecionar o texto • Esc para cancelar"*.

2. **Card flutuante de tradução (overlay sobre/próximo à área):**
   ```text
   ┌──────────────────────────────────────────┐
   │ EN → PT-BR   [Traduzido | Original]  [⧉][×] │
   ├──────────────────────────────────────────┤
   │ A tradução do trecho selecionado aparece │
   │ aqui com leitura limpa e bom contraste.  │
   └──────────────────────────────────────────┘
   ```
   - Isolado em **Shadow DOM** para que o CSS da página host nunca quebre o visual da extensão.
   - Posicionamento inteligente: tenta aparecer abaixo ou sobre a área selecionada sem vazar para fora da viewport.
   - Arrastável pelo cabeçalho para o usuário reposicionar sobre um PDF se desejar.
   - Botão `[⧉]` copia o texto atualmente visível (traduzido ou original).
   - Tecla `Esc` fecha o card imediatamente.

3. **Popup da barra de ferramentas:**
   - Cabeçalho com logo **SnapTranslate** (ícone minimalista azul/branco: moldura de captura + símbolo de texto/tradução).
   - Seletor rápido: `Idioma de origem` → `Idioma de destino` (com botão de inversão `⇄`).
   - Botão primário azul: **Recortar área** (padrão).
   - Botão secundário contornado: **Traduzir tela inteira**.
   - Indicador discreto de status dos pacotes locais (ex.: *"EN → PT-BR pronto"* ou *"Baixar pacote de idioma"*).
   - Link para **Configurações / Modelos offline**.

4. **Página de Opções / Gerenciador de Modelos:**
   - Escolha de tema (`Automático`, `Claro`, `Escuro`).
   - Lista de pacotes de **OCR** (`eng`, `por`, `spa`, `fra`, `deu`, `ita`, `jpn`, `jpn_vert`, `kor`, `chi_sim`) com botão de baixar/remover e uso de armazenamento.
   - Lista de pares/modelos de **Tradução local** com barra de progresso e opção de limpar cache.
   - Configuração de atalho de teclado (padrão sugerido: `Alt+Shift+S` ou `Ctrl+Shift+Y`, configurável em `about:addons`).
   - Opção de modo de pré-processamento (`Automático`, `Alto contraste`, `Texto claro em fundo escuro`).

---

## 6. Arquitetura Técnica

### 6.1 Fluxo de Dados

```mermaid
flowchart LR
    U["Usuário (atalho / popup / menu)"] --> BG["Background Script"]
    CS["Content Script (Shadow DOM Overlay)"] -->|"1. Coordenadas + DPR"| BG
    BG -->|"2. tabs.captureVisibleTab"| CAP["Data URL da Aba"]
    CAP --> CROP["Crop + Pré-processamento (Canvas)"]
    CROP --> OCR["OCR Adapter (Tesseract.js WASM)"]
    OCR -->|"Texto bruto + blocos"| TR["Translation Adapter (Transformers.js / WASM)"]
    TR -->|"Texto traduzido"| BG
    BG -->|"3. Resultado / Progresso"| CS
    OCR -.->|"Cache"| IDB[("IndexedDB / Cache API")]
    TR -.->|"Cache"| IDB
```

### 6.2 Módulos Principais
1. **Background Orchestrator (`src/background/`):**
   - Escuta comandos (`commands.onCommand`), cliques no popup e menu de contexto.
   - Gerencia `tabs.captureVisibleTab` (apenas no contexto privilegiado da extensão).
   - Coordena o pipeline: captura → recorte → pré-processamento → OCR → tradução.
   - Envia eventos de progresso (`capturing`, `ocr`, `downloading-model`, `translating`, `done`, `error`) ao content script ou ao popup de fallback.

2. **Image Preprocessor (`src/pipeline/preprocess.ts`):**
   - Recorta a região usando `OffscreenCanvas` (ou `<canvas>` no background).
   - Escala imagens pequenas (ex.: `2x`–`3x` se altura de texto estimada for baixa).
   - Converte para escala de cinza e aplica normalização de contraste / binarização adaptativa (ou inversão automática se fundo escuro com texto claro).
   - A qualidade estética da imagem resultante é propositalmente descartada em favor da legibilidade para o OCR.

3. **OCR Adapter (`src/engines/ocr/`):**
   - Interface desacoplada `OcrEngine`: `init(lang, onProgress)`, `recognize(imageData)`, `dispose()`.
   - Implementação v1: `Tesseract.js` em Web Worker.
   - Suporte a texto horizontal e vertical (`jpn_vert` quando o usuário selecionar Japonês Vertical).
   - Retorna texto completo e `bounding boxes` (necessários para o modo tela inteira e futura sobreposição por bloco).

4. **Translation Adapter (`src/engines/translate/`):**
   - Interface desacoplada `TranslationEngine`: `ensureModel(src, dst, onProgress)`, `translate(text, src, dst)`, `dispose()`.
   - Implementação v1: `Transformers.js` com modelos neurais quantizados **`Opus-MT`**, adotando **pivô via inglês (`src → EN → dst`)** sempre que não houver modelo direto (ex.: `JA/KO/ZH → PT-BR`).
   - Comparativo técnico que embasou a escolha (estimativas em CPU/WASM no Firefox/Zen):

| Métrica (1–3 frases) | Pivô via Inglês (`Opus-MT`) *(escolhido)* | Multilíngue (`NLLB-200` int8) |
| :--- | :--- | :--- |
| Download inicial | ~100–200 MB (2 modelos leves) | ~600 MB–1,2 GB (1 modelo grande) |
| Carga do cache | ~1–3 s | ~4–10+ s |
| Tradução (modelo quente) | ~0,4–1,5 s (2 passadas curtas) | ~1,5–4 s (1 passada pesada) |
| RAM em uso | ~150–350 MB | ~800 MB–1,8 GB (maior risco de OOM) |

   - Orçamento de referência: extensões comuns no Firefox usam ~10–50 MB de RAM e < 15 MB de disco; extensões com IA local ficam na faixa de **150–500 MB de RAM apenas durante o uso** e **100–500 MB+ de cache local**, com ~0% de CPU em repouso.
   - Arquitetura desacoplada permite trocar ou adicionar motores no futuro (ex.: Bergamot WASM, `NLLB-200` opcional ou API externa) sem alterar UI nem pipeline.

5. **Content Script & Overlay UI (`src/content/`):**
   - Injeta container isolado com `attachShadow({ mode: 'closed' })` (ou `'open'` em dev).
   - Renderiza o seletor de recorte e o card flutuante de tradução.
   - Limpa listeners e nós do DOM ao fechar (`Esc` ou botão `×`).

6. **Viewer dedicado para PDF nativo / páginas restritas (`src/viewer/`):**
   - Fluxo **de primeira classe** (não apenas fallback raro) para `pdf.js`, arquivos `file://` (com orientação ao usuário para habilitar acesso a URLs de arquivo em `about:addons`) e páginas onde o navegador impede injeção de content script.
   - Oferece tema claro/escuro sincronizado, zoom/pan, recorte e re-recorte rápido, card arrastável e atalhos de teclado.

### 6.3 Estrutura de Pastas Proposta

```text
snaptranslate/
├── manifest.json
├── package.json
├── tsconfig.json
├── _locales/
│   ├── en/
│   │   └── messages.json
│   └── pt_BR/
│       └── messages.json
├── src/
│   ├── background/
│   │   └── index.ts
│   ├── content/
│   │   ├── overlay.ts
│   │   ├── cropper.ts
│   │   └── card.ts
│   ├── popup/
│   │   ├── index.html
│   │   ├── popup.ts
│   │   └── popup.css
│   ├── options/
│   │   ├── index.html
│   │   ├── options.ts
│   │   └── options.css
│   ├── viewer/              # Fluxo principal para PDFs nativos (pdf.js) e páginas restritas
│   │   ├── index.html
│   │   └── viewer.ts
│   ├── pipeline/
│   │   ├── preprocess.ts
│   │   └── orchestrator.ts
│   ├── engines/
│   │   ├── ocr/
│   │   │   ├── types.ts
│   │   │   └── tesseract-adapter.ts
│   │   └── translate/
│   │       ├── types.ts
│   │       └── transformers-adapter.ts
│   ├── storage/
│   │   ├── settings.ts
│   │   └── model-cache.ts
│   └── styles/
│       └── tokens.css
└── docs/
    └── superpowers/
        └── specs/
            └── 2026-12-21-snaptranslate-design.md
```

### 6.4 Permissões do `manifest.json` (princípio do menor privilégio)
- `activeTab` — acesso à aba ativa apenas quando o usuário aciona a extensão.
- `scripting` — injetar o overlay de recorte/tradução sob demanda.
- `storage` — salvar preferências de idiomas, tema e pré-processamento.
- `contextMenus` — opção *"SnapTranslate: Recortar e traduzir"* no menu de contexto.
- `clipboardWrite` — copiar texto traduzido/original ao clicar no botão de cópia.
- `unlimitedStorage` — opcional/recomendado para armazenar modelos de OCR e tradução em `IndexedDB` sem risco de descarte inesperado pelo navegador.

**`host_permissions` (apenas para download único de pesos estáticos):**
- `https://cdn.jsdelivr.net/*` (pacotes `tessdata_fast` do Tesseract.js)
- `https://huggingface.co/*` e hosts CDN associados de artefatos do Hugging Face Hub (modelos quantizados `Opus-MT` via Transformers.js)

---

## 7. Fluxos de Erro e Casos de Borda

| Cenário | Comportamento Esperado |
| :--- | :--- |
| **Nenhum texto detectado no recorte** | Card exibe aviso claro (*"Nenhum texto identificado. Tente selecionar uma área maior ou ativar Alto Contraste."*) com botão para recortar novamente. |
| **Modelo ainda não baixado** | Card/popup informa o tamanho estimado do pacote, exibe barra de progresso de download e, após concluir, salva no cache local e continua a tradução automaticamente. |
| **Sem internet ao precisar de modelo novo** | Mensagem clara indicando que o pacote daquele idioma ainda não está em cache e precisa ser baixado uma única vez quando houver conexão. |
| **Recorte muito pequeno ou acidental (< 10×10 px)** | Ignora a captura silenciosamente e mantém o modo de recorte ou encerra sem erro. |
| **Página restrita (`about:*`, PDF protegido)** | Abre o fallback `viewer/` (ou exibe orientação clara no popup caso `captureVisibleTab` seja bloqueado pelo navegador). |
| **Monitor HiDPI / zoom da aba ≠ 100%** | Normaliza coordenadas do recorte com `devicePixelRatio` para garantir que o texto capturado bata exatamente com a seleção visual. |
| **Texto claro sobre fundo escuro** | Se o brilho médio da região for baixo, o pré-processador inverte as cores antes de enviar ao Tesseract. |

---

## 8. Escopo: MVP (v1) vs. Evoluções (v2)

### MVP (v1)
- Extensão Firefox/Zen MV3 com paleta branco e azul + modo escuro.
- Internacionalização completa (**PT-BR** e **EN**) via `_locales/`.
- Acionamento via botão na barra, atalho de teclado e menu de contexto.
- **Modo recorte de área (padrão)** + **modo tela inteira** (exibindo texto consolidado no card).
- Fluxo dedicado (`viewer/`) com paridade de UX para **PDFs nativos (`pdf.js`)** e páginas restritas.
- Pré-processamento de imagem em `<canvas>` (escala de cinza, contraste, inversão automática, upscale).
- OCR local com `Tesseract.js` (download sob demanda + cache em `IndexedDB`).
- Tradução local com `Transformers.js` (`Opus-MT` com **pivô via inglês** para pares sem modelo direto + descarga por inatividade).
- Card flutuante arrastável em Shadow DOM com toggle **Traduzido / Original**, botão **Copiar** e `Esc` para fechar.
- Página de opções com gerenciamento de modelos em cache e tema.

### Evoluções (v2)
- Sobreposição de múltiplos blocos traduzidos diretamente nas coordenadas originais no modo tela inteira.
- Histórico de traduções e glossário pessoal exportável (CSV/Anki) para estudo de idiomas.
- Detecção automática do idioma de origem antes de selecionar o modelo de OCR/tradução.
- Melhorias específicas para texto vertical e balões de quadrinhos/mangá.
- Opção de fonte serifada no card de tradução para leitura prolongada de livros/PDFs.

---

## 9. Decisões Deixadas a Critério do Implementador

- Escolha exata do bundler (`Vite` com plugin WebExtension ou `esbuild`).
- Estratégia detalhada de empacotamento dos binários WASM do `Tesseract.js` e `Transformers.js` para obedecer à política da loja AMO (nenhum código remoto executável fora de dados de modelo).
- Valores finos dos limiares de pré-processamento (binarização Otsu/adaptativa vs. aumento simples de contraste) — ideal validar com amostras reais de PDFs, prints de código/docs e páginas de livro.
- Definição da lista exata de pares `Opus-MT` suportados inicialmente na tela de gerenciamento de modelos.
- Estrutura final do ícone SVG do SnapTranslate seguindo a paleta `#1A73E8` / `#FFFFFF`.
