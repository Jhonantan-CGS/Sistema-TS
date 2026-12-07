# Sistema-TS — PTA NR-35 + Formalização de Testes (V2.0)

Aplicação PWA (HTML/CSS/JS estático + Google Apps Script) para o GRUPO SRF.

## Estrutura

- `index.html` — shell, abas PTA NR-35 e Formalização de Testes
- `assets/app-core.js` — núcleo compartilhado (cliente HTTP e utilitários)
- `assets/app-v1.8.js` — lógica PTA NR-35 (PDF jsPDF + autotable)
- `assets/formalizacao.js` — lógica Formalização de Testes
- `assets/app-shell.css` — design system compartilhado (tokens, layout, estados)
- `assets/styles-v1.8.css` — estilos PTA-only
- `assets/formalizacao.css` — estilos `.formalization-*`
- `apps-script/Code.gs` — PTA e roteador
- `apps-script/formalizacao.gs` — handlers de formalização
- `sw.js` — Service Worker (precache, offline fallback)
- `manifest.webmanifest` — manifesto PWA

## Backend (Google Apps Script)

- **Endpoint:** `https://script.google.com/macros/s/AKfycbyFvLj8wq2gY0enpCiKPWewVpcj_LVWrt9w06Rz2wA582ZY0_GUWxr-gHDUMIQynbmv/exec`
- **Deployment:** release `@12` ("Formalizacao de Testes v2.0 – release")
- **Projeto:** clasp 3.3.0 em `apps-script/`
- **Propriedades do Script:**
  - `FORMALIZATION_MAIL_MODE` = vazio (envio real) ou `SIMULATED` (apenas testes)
  - `FORMALIZATION_FOLDER_ID` = pasta raiz privada no Drive
  - `FORMALIZATION_SS_ID` = planilha central e destino padrão da aba Dados PTA
  - `PTA_SS_ID` = planilha exclusiva da PTA, quando configurada

## Mapeamento commit ↔ deploy ↔ endpoint

| Commit | Branch | Deploy | Endpoint |
|--------|--------|--------|----------|
| `723c970` | main | pré-V2.0 | (legado) |
| `0a09f56` | feature/formalizacao-v2 | — | — |
| `107e401` | feature/formalizacao-v2 | — | — |
| `cc2a8c6` | main (merge) | @12 | URL acima |

## Acesso público

As ações da PTA e da Formalização estão disponíveis sem login, incluindo consulta de registros e documentos, gravação e envio de e-mail.

## Formalização de Testes — fluxo

1. **Criar** formalização (rascunho local em IndexedDB).
2. **Anexar FDS** (PDF) por produto — hash SHA-256 calculado no cliente.
3. **Salvar rascunho** — sincroniza com Sheets via `FORMALIZATION_SAVE` (baseVersion para conflito).
4. **Revisar e-mail** — tela obrigatória `emailReview` (destinatário, assunto, corpo, anexos).
5. **Enviar** — idempotente (`idempotencyKey` + `contentHash`); status `processamento → enviado | pendente | confirmacao_pendente`.
6. **Registrar resposta** — importar `.eml`/PDF, escolher comunicação correta, `receivedAt` real ou "desconhecida".
7. **Exportar documentação** — ZIP com PDF do procedimento, FDS, respostas, `historico.json`, `INDICE.txt`, `LEIA-ME.txt`.

## Chave Groq

A chave Groq **não deve ser escrita no código, enviada ao GitHub ou adicionada ao JavaScript do navegador**. Configure em Propriedades do Script (`GROQ_API_KEY`, `GROQ_MODEL`).

## Responsável

Desenvolvido por **Jhonatan Cardoso Gonçalves**  
WhatsApp: https://wa.me/5548992159791
## Histórico de ordens PTA

O projeto separado em `pta-history/` usa o Google Workspace e executa com a conta de quem acessa. Publique o diretório como um novo projeto Apps Script usando o manifesto incluído. Ative a API do Drive no projeto Google Cloud se ele usa um projeto padrão do Google Cloud. O workflow existente continua publicando o Apps Script principal.

Configure estas propriedades no projeto do histórico.

- `PTA_FOLDER_IDS` recebe os IDs das pastas, separados por vírgula. O padrão de produção é `1aKAJijb3sfSt4Ym3aVfbOFUmGV4GGKCj,1gxFrsqlASdFENKWhxgmO6bbD5PLblBqY`.
- `PTA_APPROVERS` recebe os e-mails corporativos dos responsáveis pela aprovação, separados por vírgula. Cada responsável também precisa de edição no Drive.
- Depois de validar a implantação, preencha `historyUrl` em `assets/history-config.js` com a URL `/exec` do histórico e publique o frontend.

Valide primeiro com uma pasta de homologação e cópias de PDFs. Confira o login com uma conta do domínio, a listagem com permissão de leitura, a atualização com permissão de edição e a aprovação com um responsável habilitado.
