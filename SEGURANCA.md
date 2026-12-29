# Ligar o login e o banco de dados

1. No app antigo, abra o painel e clique em **Baixar Backup (.json)**. O arquivo tem telefones: não envie para o GitHub.
2. Em https://console.firebase.google.com crie um projeto.
3. **Authentication → Método de login → Google → Ativar**.
4. **Authentication → Configurações → Domínios autorizados**: adicione o domínio onde o site ficará (e `localhost`, se não estiver na lista).
5. **Firestore Database → Criar banco de dados** (modo de produção).
6. Em **Firestore → Regras**, cole o conteúdo de `firestore.rules`, troque `SEU-EMAIL@gmail.com` pelo seu e-mail e clique em **Publicar**.
7. Em **Configurações do projeto → Seus apps → Web**, registre um app e copie os valores para `firebase-applet-config.json` (formato JSON). Apague a linha `firestoreDatabaseId`.
8. Rode `npm install`, `npm run lint` e `npm run dev`.
9. Entre em **Área Restrita** com o seu Google e use **Importar Backup (.json)**.

## Testes obrigatórios
- Em janela anônima, o catálogo aparece, mas sem telefones e endereços.
- Com outra conta Google, o acesso de administrador é negado.
- Uma alteração feita no computador aparece no celular.

## Observações
- Desconectar ou trocar a conta na aba Google Drive também sai do modo administrador.
- A rota de IA (`/api/chat` e `/api/recommend`) continua aberta ao público e sem limite de uso.
