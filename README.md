# Meu Financeiro

App pessoal de controle financeiro, em português, que roda direto no navegador e pode ser
instalado como app no iPhone e no PC:

**https://nik0lax.github.io/financas-app/**

- Tudo em um único `index.html`, sem bibliotecas e sem etapa de build.
- Os dados ficam no próprio aparelho. Sincronizar entre aparelhos e receber avisos com o app
  fechado são opcionais e usam serviços seus (Google Drive e Cloudflare), nunca de terceiros.
- Funciona offline.

Detalhes técnicos (modelo de dados, sincronização, push, convenções de código):
[docs/TECNICO.md](docs/TECNICO.md).

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Instalar](#instalar)
3. [Como usar](#como-usar)
4. [Sincronizar entre aparelhos (Google Drive)](#sincronizar-entre-aparelhos-google-drive)
5. [Avisos](#avisos)
6. [Face ID](#face-id)
7. [Backup e exportação](#backup-e-exportação)
8. [Privacidade e segurança](#privacidade-e-segurança)
9. [Arquivos do repositório](#arquivos-do-repositório)
10. [Atualizações](#atualizações)

---

## Funcionalidades

**Dashboard (Início)**
- Saldo do mês, com comparação com o mês anterior até o mesmo dia e o progresso do mês.
- Receitas, despesas (com variação em relação ao mês anterior), taxa de poupança e saldo acumulado.
- Despesas por categoria em gráfico de rosca; tocar numa categoria abre os lançamentos dela.
- Contas fixas a vencer no mês, destaques automáticos (categoria acima da média, maior gasto,
  categorias acima do limite), resumo do orçamento, gráfico dos últimos 6 meses e últimos lançamentos.

**Lançamentos**
- Lista por dia (Hoje, Ontem, datas), com resumo do mês.
- Busca em todos os meses e filtro por categoria.
- Deslizar um lançamento para a esquerda exclui, com opção de desfazer.

**Novo lançamento**
- Valor com máscara de moeda, descrição com sugestões a partir do histórico, categoria,
  forma de pagamento e data (atalhos Hoje e Ontem).
- Repetição: **uma vez**, **parcelado** (cria N parcelas mensais; o valor digitado é o de cada
  parcela) ou **conta fixa** (repete todo mês no mesmo dia).

**Orçamento**
- Limite mensal por categoria, quanto ainda está disponível, quanto dá para gastar por dia e
  se o ritmo de gastos está acima do esperado para o dia do mês.
- Sugestão de limite com base na média dos meses anteriores.

**Ajustes**
- Tema (automático, claro ou escuro), sincronização, Face ID, avisos, categorias de despesa e
  de receita (nome, emoji e cor), contas fixas, backup, restauração, exportação CSV, dados de
  exemplo e apagar tudo.

**No celular**
- Barra inferior com botão **+** central; formulário em folha que fecha arrastando para baixo.
- Deslizar a tela para os lados troca de mês; deslizar para a direita volta nas subpáginas de Ajustes.
- Dashboard compacto: saldo, os 4 números e despesas por categoria cabem na primeira tela.

---

## Instalar

**iPhone**
1. Abra o endereço acima no **Safari**.
2. Toque em **Compartilhar** (quadrado com a seta para cima).
3. Escolha **Adicionar à Tela de Início** e confirme.

Face ID, avisos e número no ícone só funcionam com o app aberto pela Tela de Início
(iOS 16.4 ou mais novo para avisos).

**PC (Chrome ou Edge):** use o ícone de instalar na barra de endereço.

---

## Como usar

1. Toque em **+** (ou **Novo lançamento** no PC) e preencha valor, categoria e data.
2. Defina limites na aba **Orçamento** tocando em cada categoria.
3. Para contas que se repetem (aluguel, internet), escolha **Conta fixa** ao lançar. Para parar,
   use **Ajustes → Contas fixas**.
4. Use as setas no topo (ou deslize a tela) para ver outros meses.
5. Para experimentar sem dados reais: **Ajustes → Carregar exemplo**.

---

## Sincronizar entre aparelhos (Google Drive)

O app grava os dados no arquivo `financas-data.json` do **seu** Google Drive, por meio de um
pequeno script (o `Code.gs`) que só você controla.

1. Acesse [script.google.com](https://script.google.com) e crie um **Novo projeto**.
2. Apague o código de exemplo e cole o conteúdo do arquivo [`Code.gs`](Code.gs).
3. Na linha `const SENHA`, troque `troque-esta-senha` por uma senha longa, só sua.
   **Não coloque essa senha em nenhum arquivo deste repositório: ele é público.**
4. Clique em **Implantar → Nova implantação**, tipo **Aplicativo da Web**:
   - Executar como: **Eu**
   - Quem tem acesso: **Qualquer pessoa**
5. Autorize o acesso ao Drive. Se aparecer "app não verificado", clique em
   **Avançado → Acessar** (é o seu próprio script).
6. Copie a URL gerada (termina em `/exec`).
7. No app, vá em **Ajustes → Sincronização**, cole a URL e a senha. O app conecta sozinho.
   Repita só este passo nos outros aparelhos.

A partir daí a sincronização é automática: alguns segundos depois de cada alteração, a cada
minuto e sempre que o app volta para a tela. O indicador no topo mostra o estado
(Local, Sincronizando, Sincronizado ou Erro).

**Se o `Code.gs` mudar** (por exemplo, numa atualização deste repositório), cole o novo código
e crie uma nova versão em **Implantar → Gerenciar implantações → Editar → Nova versão**.
Assim a URL continua a mesma.

---

## Avisos

Em **Ajustes → Avisos**, ligue **Permitir avisos** e escolha o que quer receber:

| Aviso | Quando |
|---|---|
| Contas fixas | Na véspera e no dia do vencimento |
| Orçamento | Quando uma categoria chega a 80% e a 100% do limite |
| Resumo da semana | Domingo à noite: total gasto e a categoria que mais pesou |
| Lembrete de lançar | Às 21h, se você não lançou nada no dia (desligado por padrão) |
| Número no ícone | Quantas contas fixas vencem nos próximos 3 dias |

### Avisos com o app fechado

Sem isso, os avisos aparecem quando o app é aberto ou usado. Ligando **Avisos com o app
fechado**, eles chegam mesmo sem abrir o app, por meio de um servidor seu no Cloudflare
(pasta [`push/`](push/)). Ao ligar, chega na hora o aviso "Avisos com o app fechado ativados".

- O app envia ao servidor só o texto e o horário dos próximos lembretes (até ~5 semanas).
  Nunca envia os lançamentos nem a senha da sincronização.
- O servidor confere a cada 15 minutos e dispara o que chegou na hora.
- O lembrete de lançar só funciona com esta opção ligada.
- Cada aparelho se inscreve separadamente.
- Roda no plano gratuito do Cloudflare, sem cartão cadastrado.

Como publicar o servidor numa conta sua: [docs/TECNICO.md](docs/TECNICO.md#servidor-de-avisos-push).

---

## Face ID

Em **Ajustes → Bloquear com Face ID**. O app pede o rosto ao abrir e depois de 1 minuto fora
dele; se falhar, basta tocar na tela para tentar de novo. É uma trava de tela: os dados
continuam no aparelho como antes. Usa o Face ID / Touch ID do próprio aparelho (WebAuthn),
sem senha guardada em lugar nenhum.

---

## Backup e exportação

Em **Ajustes → Seus dados**:

- **Fazer backup:** baixa (ou compartilha, no iPhone) um arquivo JSON com lançamentos,
  categorias, orçamentos e contas fixas. Guarde em local seguro.
- **Restaurar backup:** substitui os dados atuais pelos do arquivo escolhido.
- **Exportar planilha:** CSV com os lançamentos, para abrir no Excel.

A URL e a senha da sincronização **não entram no backup**. Mesmo usando a sincronização,
faça backups de vez em quando.

---

## Privacidade e segurança

- Sem conta, sem anúncios, sem rastreamento e sem servidores de terceiros.
- Dados no `localStorage` do navegador de cada aparelho; cópia opcional no seu Google Drive.
- A senha da sincronização fica só no Apps Script e nos seus aparelhos. **Nunca coloque senha
  ou token real em arquivo do repositório.**
- O servidor de avisos não guarda dados financeiros nem senhas.

---

## Arquivos do repositório

| Arquivo | O que é |
|---|---|
| `index.html` | O app inteiro: HTML, CSS e JavaScript |
| `sw.js` | Service worker: funcionamento offline, avisos push e número no ícone |
| `manifest.webmanifest` | Nome, cores e ícones do app instalado |
| `icon.svg`, `icon-*.png` | Ícone do app (180 para iPhone, 192/512 para Android e PC) |
| `Code.gs` | Script do Google Apps Script para a sincronização |
| `push/worker.js` | Servidor de avisos com o app fechado (Cloudflare Worker) |
| `push/wrangler.toml` | Configuração de publicação do Worker |
| `docs/TECNICO.md` | Documentação técnica |

O site é publicado pelo GitHub Pages a partir da branch `main`, pasta raiz.

---

## Atualizações

Ao voltar para o app, ele confere se há versão nova e se atualiza sozinho. Se um formulário
estiver aberto, aparece o aviso **Nova versão disponível** com o botão **Atualizar**, para não
perder o que você estava digitando.
