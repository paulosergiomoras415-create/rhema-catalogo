# Rhema Consultoria — Catálogo de Prestadores de Serviços

Aplicação web em React, TypeScript, Vite e Tailwind CSS para consulta, gestão e compartilhamento de um catálogo de prestadores de serviços.

## Principais Recursos

- Busca e filtro por categoria com privacidade para clientes (`*******` em telefone e endereço).
- Seleção de profissionais e envio de solicitação pelo WhatsApp com campo para tipo de local (Residência, Empresa ou Outro) e descrição do serviço.
- Importação em lote por planilha Excel/CSV (`.xlsx`, `.xls`, `.csv`) com pré-visualização e download de modelo.
- Exportação de **CSV**, **PDF (A4)**, impressão otimizada e **Backup Completo (`.json`)**.
- Integração com **Google Drive** (com login via conta Google, troca de e-mail para repasse a clientes, salvamento/atualização de backup JSON sem a senha administrativa e envio de planilha CSV).

## Executar Localmente

```bash
npm install
npm run dev
```

O servidor local será iniciado em `http://localhost:3000`.

## Validar e Gerar Build de Produção

```bash
npm run lint
npm run build
```

## Publicar no GitHub com Segurança

- Nunca coloque senhas, chaves privadas ou tokens de acesso pessoal (PAT) dentro do código do repositório.
- O arquivo `.gitignore` já bloqueia `.env*` (exceto `.env.example`), `*.key`, `*.pem`, `id_rsa*`, `node_modules/` e `dist/`.
- Pelo AI Studio, use o botão **GitHub** para conectar sua conta e enviar o código automaticamente sem precisar gerar chaves manuais.
- Se preferir enviar pelo terminal:

```bash
git init
git add .
git commit -m "Versão inicial do catálogo"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
git push -u origin main
```

## Publicar Direto no GitHub Pages (sem Firebase Hosting)

Este projeto já está configurado com `base: './'` no Vite e o fluxo automático em `.github/workflows/deploy.yml` para publicar direto no GitHub Pages — **não precisa usar o Firebase Hosting**.

1. Envie o projeto para o repositório no GitHub (pelo botão **GitHub** no AI Studio ou pelos comandos acima).
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment → Source**, selecione **GitHub Actions**.
4. A cada `push` na branch `main` (ou executando manualmente em **Actions**), o site será publicado em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## Observação sobre a aba Google Drive (opcional)

O catálogo completo (busca, filtros, WhatsApp, painel admin, CSV, PDF, importação de planilha, **Atualizar Link** e **Backup Completo (.json)**) funciona 100% no GitHub Pages sem configurar Firebase.

Apenas se quiser usar a aba **Google Drive** fora do AI Studio:

1. Acesse o Console do Firebase do projeto e adicione o domínio do GitHub Pages (ex.: `seu-usuario.github.io`) em **Authentication → Settings → Authorized domains**.
2. Certifique-se de que o escopo `https://www.googleapis.com/auth/drive.file` esteja habilitado na tela de consentimento OAuth do Google Cloud para que cada cliente possa conectar e trocar o próprio Gmail.

> **Importante:** os dados cadastrados localmente ficam salvos no `localStorage` do navegador. Para transferir tudo entre dispositivos ou clientes, use **Atualizar Link**, **Backup Completo (.json)** ou salve/carregue pela aba **Google Drive**.

## Login e banco de dados

Siga o arquivo `SEGURANCA.md`. As informações antigas deste README sobre `localStorage` e link compartilhado não valem mais.
