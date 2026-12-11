# Documentação técnica

Guia para quem for manter o código. Para instalar e usar, veja o [README](../README.md).

## Sumário

1. [Princípios do projeto](#princípios-do-projeto)
2. [Arquitetura](#arquitetura)
3. [Modelo de dados](#modelo-de-dados)
4. [Organização do `index.html`](#organização-do-indexhtml)
5. [Sincronização](#sincronização)
6. [Contas fixas e parcelas](#contas-fixas-e-parcelas)
7. [Avisos locais e número no ícone](#avisos-locais-e-número-no-ícone)
8. [Servidor de avisos (push)](#servidor-de-avisos-push)
9. [Face ID](#face-id)
10. [Service worker e atualizações](#service-worker-e-atualizações)
11. [Design](#design)
12. [Como fazer mudanças](#como-fazer-mudanças)

---

## Princípios do projeto

- **Um único `index.html`**, sem bibliotecas e sem build. Editar e publicar é só salvar e dar push.
- **Interface em pt-BR**, valores em R$ com `Intl.NumberFormat("pt-BR")`.
- **Mobile primeiro**: barra inferior com botão + no celular; barra lateral no PC.
- **Tema claro e escuro**, animações suaves, respeitando `prefers-reduced-motion`.
- **Só emojis antigos e comuns.** Nada de Unicode recente (como 🪙) nem sequências ZWJ (como 🧑‍💻):
  aparecem como quadrados em Linux.
- **Nunca colocar senha ou token real em arquivo do repositório**, que é público.
- **Mudanças pontuais**, seguindo os padrões existentes, sem reescrever o app.

---

## Arquitetura

```
 iPhone / PC (PWA)                     Google (seu)                Cloudflare (seu)
┌───────────────────────┐   POST     ┌──────────────────┐
│ index.html            │──────────▶ │ Apps Script      │
│  localStorage (S)     │ ◀──────────│ Code.gs          │
│  sw.js (offline/push) │  mesclado  │ financas-data.json│
└──────────┬────────────┘            └──────────────────┘
           │ agenda dos próximos avisos                    ┌──────────────────┐
           └─────────────────────────────────────────────▶ │ Worker push/     │
                     Web Push (cifrado)  ◀──────────────── │ KV: inscrições   │
                                                           │ cron: */15 min   │
                                                           └──────────────────┘
```

- **Fonte da verdade local:** cada aparelho tem o estado completo no `localStorage`.
- **Sincronização:** o app envia o estado inteiro; o Apps Script mescla com o arquivo do Drive e
  devolve o resultado mesclado; o app mescla de novo localmente. A mesma regra roda dos dois lados.
- **Push:** o Worker não conhece os dados; recebe só a agenda de avisos já prontos.

---

## Modelo de dados

### `localStorage["meu-controle-financeiro.v1"]` — estado `S` (sincronizado e incluído no backup)

```js
S = {
  tx:   [{ id, u, date, type, cat, desc, method, value, rec? }],
  cats: { despesa: [{ name, emoji, color, budget }], receita: [{ name, emoji, color }] },
  rec:  [{ id, u, day, start, type, cat, desc, method, value }],
  del:  { [id]: timestamp },
  catsU: timestamp,
  theme: "auto" | "light" | "dark"
}
```

| Campo | Significado |
|---|---|
| `tx[].id` | Identificador único (`uid()`); em contas fixas, `${rec.id}-${AAAA-MM}` |
| `tx[].u` | Momento da última alteração (ms). **Atualizar em toda edição.** |
| `tx[].date` | `AAAA-MM-DD` |
| `tx[].type` | `"despesa"` ou `"receita"` |
| `tx[].value` | Número positivo em reais |
| `tx[].rec` | Id da conta fixa que gerou o lançamento, se houver |
| `rec[]` | Regras de conta fixa: `day` do mês e mês inicial `start` (`AAAA-MM`) |
| `del` | Lápides: excluir grava `del[id] = Date.now()` |
| `catsU` | Momento da última mudança em categorias ou orçamentos. **Atualizar em toda mudança.** |

### Chaves locais que **não** são sincronizadas nem entram no backup

| Chave | Conteúdo |
|---|---|
| `mcf.sync.v1` | `{url, key, last, err}` — URL e senha do Apps Script. **Nunca no backup.** |
| `mcf.lock.v1` | `{id}` — credencial WebAuthn do Face ID |
| `mcf.notif.v1` | `{on, t:{due,bud,week,daily,badge}, sent, push, psig}` — avisos ligados, tipos, avisos já enviados (para não repetir), push ligado e assinatura da última agenda enviada |

---

## Organização do `index.html`

Ordem aproximada no arquivo:

1. **CSS** com variáveis de tema (`:root` e `[data-theme=dark]`) e media queries para PC.
2. **Estado:** `defaults()`, `S`, `persist()`, `save()` (persiste e chama `scheduleSync()`), `genRec()`.
3. **Dados derivados:** `cinfo`, `txOf`, `sum`, `spentIn`, `avgCat`.
4. **Telas:** `viewDash`, `viewTx` + `renderTxList`, `viewOrc`, `viewCfg` (com subpáginas via `sub`:
   `notif`, `sync`, `despesa`, `receita`, `rec`).
5. **`render()`**: título, navegação, troca de tela, animações e `queueNotif()`.
6. **Formulário:** `openModal`, `drawModal`, `updForm`, `showSug`, `saveTx`, `delTx`. O estado do
   formulário fica em `fd = {cents, desc, cat, method, date, rep, n}`.
7. **Eventos:** um único listener de clique faz a delegação por `data-act` (`switch` com os casos
   `new`, `edit`, `save`, `sub`, `notif`, `ntt`, `pushsw`…), mais listeners de input e de gestos.
8. **Avisos, Face ID, sincronização e atualização.**
9. **Inicialização:** `buildChrome(); applyTheme(); render(); initSync(); initLock(); checkDue(); hideSplash();`

### Padrões a seguir

- Toda alteração de dados: mudar `S`, chamar `save()` e depois `render()`.
- Botões e linhas clicáveis usam `data-act="acao"` (e `data-v`/`data-id`), tratados no `switch`.
- Ícones de interface com `ic(nome)` (SVG inline); textos do usuário sempre passam por `esc()`.
- Valores formatados com `brl()`.

---

## Sincronização

**Cliente (`sync()` no `index.html`):** envia `POST` com `Content-Type: text/plain` (evita preflight
de CORS no Apps Script) e corpo `{key, data}`. Recebe `{ok, data}` com o estado mesclado e aplica
`mergeRemote()`. Roda 1,5 s depois de cada `save()`, a cada 60 s e ao voltar para o app.
`autoConnect` conecta assim que URL e senha são preenchidas.

**Servidor (`Code.gs`):** confere a `SENHA`, trava com `LockService`, lê `financas-data.json` do
Drive, aplica `mesclar_()` e grava.

**Regra de mesclagem (idêntica em `mergeRemote` e `mesclar_`):**

1. Lápides (`del`): fica o maior timestamp de cada id.
2. Lançamentos (`tx`) e contas fixas (`rec`): por `id`, vence o de maior `u`.
3. Um item é removido se `del[id] >= u` (excluir vence uma edição mais antiga; editar depois de
   excluir traz de volta).
4. Categorias e orçamentos: vence o lado com maior `catsU`.

> **Qualquer mudança na sincronização precisa ser feita nos dois lados** e exige criar uma nova
> versão da implantação no Apps Script.

---

## Contas fixas e parcelas

- **Conta fixa:** `saveTx` cria uma regra em `S.rec`; `genRec()` gera um lançamento por mês, do
  mês `start` até o mês atual, com id determinístico `${rec.id}-${AAAA-MM}` e o campo `rec`.
  Como o id é o mesmo em todos os aparelhos, a sincronização não duplica. Excluir um mês grava
  lápide para aquele id, e ele não é gerado de novo.
- **Parcelado:** cria N lançamentos independentes nos meses seguintes, com a descrição
  `"Nome (i/N)"`. O valor digitado é o de cada parcela.

---

## Avisos locais e número no ícone

- `notify()` usa `registration.showNotification` (ou `new Notification`) e cai num toast sem permissão.
- `once(chave, fn)` evita repetir um aviso, guardando em `NT.sent`.
- `checkBudget()` (ao salvar uma despesa): 80% e 100% do limite.
- `checkDue()` (ao abrir e ao voltar para o app): contas que vencem hoje ou amanhã e o resumo da
  semana a partir de domingo às 18h.
- `upcoming(dias)` calcula os vencimentos a partir das regras de `S.rec`, inclusive de meses
  ainda não gerados, respeitando lápides e valores editados.
- `updBadge()` usa `navigator.setAppBadge` com o número de contas nos próximos 3 dias.
- Cada tipo pode ser desligado em `NT.t`.

---

## Servidor de avisos (push)

Código em [`push/worker.js`](../push/worker.js), publicado como Cloudflare Worker
(`https://financas-push.gabrielnickz123.workers.dev`, constante `PUSH_URL` no `index.html`).

### Fluxo

1. Ao ligar **Avisos com o app fechado**, o app busca a chave pública em `GET /vapid`, inscreve
   com `pushManager.subscribe` e envia `POST /sub` com `{sub, items, test:true}`.
2. `pushItems()` monta a agenda dos próximos ~35 dias: véspera e dia de cada conta fixa (9h),
   resumo da semana (domingo 19h) e lembrete de lançar (21h dos próximos 7 dias sem lançamento).
   Cada item: `{at, title, body, tag, badge}`.
3. Depois de cada `render()` (com espera de 2,5 s), `pushSend()` reenvia a agenda se ela mudou
   (compara `NT.psig`).
4. O cron (`*/15 * * * *`) chama `run()`: envia os itens com `at` vencido (descarta os atrasados
   mais de 6 h), remove-os e apaga inscrições que o serviço de push responde com 404/410.
5. O `sw.js` recebe o evento `push`, mostra a notificação e atualiza o número no ícone.

### Rotas

| Rota | Função |
|---|---|
| `GET /vapid` | Chave pública VAPID (criada na primeira chamada e guardada no KV) |
| `POST /sub` | Guarda/atualiza a inscrição e a agenda (`test:true` envia um aviso na hora) |
| `POST /unsub` | Apaga a inscrição |

### Segurança

- Não recebe lançamentos, valores além do texto dos avisos, nem a senha da sincronização.
- Chaves VAPID geradas pelo próprio Worker, guardadas só no KV da conta. Nenhum segredo no repositório.
- Conteúdo cifrado conforme RFC 8291 (`aes128gcm`) e assinatura VAPID ES256 (RFC 8292), com WebCrypto.
- Limites: até 120 avisos por inscrição; textos cortados em 80/160 caracteres.

### Publicar numa conta Cloudflare (plano gratuito)

Na pasta `push/`:

```powershell
npx wrangler login
npx wrangler kv namespace create SUBS   # coloque o id em wrangler.toml
npx wrangler deploy
```

Depois, ponha a URL do Worker em `PUSH_URL` no `index.html`. O uso fica bem abaixo dos limites
gratuitos (cerca de 96 execuções do cron e listagens no KV por dia).

---

## Face ID

Usa WebAuthn com autenticador de plataforma (`authenticatorAttachment: "platform"`,
`userVerification: "required"`). Ao ativar, cria uma credencial e guarda só o id em `mcf.lock.v1`.
A tela `#lock` aparece ao abrir e depois de 60 s com o app em segundo plano; `unlock()` chama
`navigator.credentials.get` e, se falhar, mostra "Toque para entrar". É uma trava de interface:
os dados não são cifrados.

---

## Service worker e atualizações

- `sw.js` faz cache dos arquivos (nome do cache `financas-vN`) e responde **rede primeiro** com
  `cache: "no-cache"`, caindo no cache quando offline. **Ao mudar `sw.js`, aumente o número do cache.**
- `checkUpdate()` (ao voltar para o app, no máximo a cada 30 s) baixa o `index.html` com
  `no-store`, compara um hash e recarrega; com formulário aberto, mostra o toast
  **Nova versão disponível** com **Atualizar**.
- O GitHub Pages serve com cache de 10 minutos; o `no-cache` do service worker contorna isso.

---

## Design

- **Paleta 60-30-10:** fundo creme `#f3f0e8` / cartões `#fffdf7` (60%), tinta `#1d1b16` (30%),
  laranja `#e8542a` como destaque (10%). Tema escuro: fundo `#141412`, destaque `#ff6b3d`.
- **Ícone:** três barras (creme 55%, creme, laranja) com um ponto laranja sobre `#1d1b16`.
- Alvos de toque com pelo menos 44 px; ações principais ao alcance do polegar.
- Grade com `minmax(0, 1fr)` para textos longos não alargarem a página no celular.

---

## Como fazer mudanças

1. Edite o arquivo (quase sempre só o `index.html`).
2. Teste no navegador, em largura de celular (390 px) e de PC, nos temas claro e escuro.
   Os testes automáticos usados no desenvolvimento rodam com Playwright: abrem o app, criam
   lançamentos e simulam dois aparelhos sincronizando com o `Code.gs` real.
3. Se mexer na sincronização, altere `mergeRemote` **e** `mesclar_` e crie nova versão no Apps Script.
4. Se mexer no `sw.js`, aumente o número do cache.
5. Se mexer no Worker, publique de novo com `npx wrangler deploy` na pasta `push/`.
6. Commits pequenos, com mensagem clara em pt-BR, direto na `main`. O GitHub Pages publica em
   cerca de 1 minuto.
