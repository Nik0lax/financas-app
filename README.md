# Meu Controle Financeiro

App pessoal de controle financeiro, em português, que roda direto no navegador:
https://nik0lax.github.io/financas-app/

- Lançamentos de receitas e despesas, por categoria e forma de pagamento.
- Dashboard do mês, gráfico dos últimos 6 meses e orçamento por categoria.
- Funciona offline e pode ser instalado como app (PWA) no celular e no PC.
- Tema claro/escuro.
- Tudo em um único `index.html`, sem bibliotecas e sem etapa de build.

Os dados ficam salvos no próprio navegador (localStorage). Opcionalmente, dá para
sincronizar entre aparelhos usando um script seu no Google Drive.

## Instalar no iPhone

1. Abra o endereço acima no **Safari**.
2. Toque em **Compartilhar** (quadrado com a seta para cima).
3. Escolha **Adicionar à Tela de Início** e confirme.

No PC (Chrome/Edge), use o ícone de instalar na barra de endereço.

## Recursos no iPhone

- **Gestos:** deslize um lançamento para a esquerda para excluir, deslize a tela para os lados para trocar de mês e arraste o formulário para baixo para fechar.
- **Contas fixas:** marque "Conta fixa" ao criar um lançamento para ele se repetir todo mês. Encerre em Ajustes → Contas fixas.
- **Face ID:** em Ajustes → iPhone. Pede a biometria ao abrir o app e depois de 1 minuto fora dele. É uma trava de tela: os dados continuam no aparelho como antes.
- **Avisos:** em Ajustes → iPhone (iOS 16.4 ou mais novo, com o app na Tela de Início). Avisa quando uma categoria passa de 80% ou 100% do orçamento e quando uma conta fixa vence hoje ou amanhã. Os avisos aparecem quando o app é aberto ou usado; não há envio com o app fechado.

## Sincronizar entre aparelhos (Google Apps Script)

O app grava os dados no arquivo `financas-data.json` do **seu** Google Drive, por meio
de um pequeno script que só você controla.

1. Acesse [script.google.com](https://script.google.com) e crie um **Novo projeto**.
2. Apague o código de exemplo e cole o conteúdo do arquivo `Code.gs`.
3. Na linha `const SENHA`, troque pelo valor de uma senha longa, só sua.
   Não coloque essa senha em nenhum arquivo deste repositório (ele é público).
4. Clique em **Implantar → Nova implantação**, tipo **Aplicativo da Web**.
   - Executar como: **Eu**
   - Quem tem acesso: **Qualquer pessoa**
5. Autorize o acesso ao Drive. Se aparecer "app não verificado", clique em
   **Avançado → Acessar** (é o seu próprio script).
6. Copie a URL gerada (termina em `/exec`).
7. No app, vá em **Ajustes → Sincronizar entre aparelhos**, cole a URL e a senha e
   toque em **Conectar**. Repita só este passo nos outros aparelhos.

Se alterar o `Code.gs` depois, crie uma nova versão em
**Implantar → Gerenciar implantações → Editar → Nova versão**, mantendo a mesma URL.

## Backup

Em **Ajustes → Seus dados**:

- **Backup (JSON)**: baixa (ou compartilha, no iPhone) um arquivo com todos os
  lançamentos e categorias. Guarde-o em local seguro.
- **Restaurar backup**: substitui os dados atuais pelos do arquivo escolhido.
- **Exportar CSV (Excel)**: planilha com os lançamentos.

A configuração de sincronização (URL e senha) não entra no backup.
Mesmo usando a sincronização, faça backups de vez em quando.

## Avisos com o app fechado (Cloudflare Worker)

A pasta `push/` tem um Worker que envia os avisos (Web Push) mesmo com o app fechado.
Ele não recebe lançamentos nem a senha da sincronização: o app manda só o texto dos
próximos lembretes e o horário de cada um, e o Worker dispara na hora (a cada 15 min).
As chaves VAPID são criadas pelo próprio Worker e ficam só no KV da sua conta.

Para publicar (na pasta `push/`):

1. `npx wrangler login`
2. `npx wrangler kv namespace create SUBS` e coloque o `id` em `wrangler.toml`
3. `npx wrangler deploy`
4. Coloque a URL do Worker em `PUSH_URL` no `index.html`
