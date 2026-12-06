# Como fazer o MEETI rodar no Windows (do zero)

Este documento registra, passo a passo, como levei o MEETI do Replit para o meu computador com Windows. Serve como tutorial e como diário técnico do TCC.

> **Origem do código:** a primeira versão foi gerada no Replit com apoio de IA. O trabalho descrito aqui (migração, configuração e correções) foi feito por mim, com apoio de IA para diagnosticar os erros.

> **Segurança:** nenhuma senha ou chave aparece neste documento. Onde há `SUA_SENHA`, `sk_test_...` ou `pk_test_...`, use os valores da sua própria conta.

---

## 0. O que é preciso ter

| Item | Para quê |
|---|---|
| Node.js (versão LTS) | Executar o site e a API |
| pnpm (`npm install -g pnpm`) | Gerenciador de pacotes do projeto |
| Git | Versionamento |
| VS Code | Editar os arquivos |
| Conta no Clerk (gratuita) | Login dos usuários |
| Conta no Neon (gratuita) | Banco PostgreSQL |

Conferir as versões:

```
node -v
pnpm -v
git --version
```

---

## 1. Obter o projeto

Baixe o ZIP do projeto ou clone o repositório, e abra a pasta no terminal. O projeto é um **monorepo** com várias partes:

```
artifacts/meeti        site (React + Vite)
artifacts/api-server   API (Node.js + Express)
lib/db                 tabelas do banco (Drizzle)
lib/api-spec, api-zod, api-client-react   contrato e código gerado da API
```

---

## 2. Instalar as dependências

### Problema 1: `npm install` falha com "'sh' não é reconhecido"

**Causa:** o projeto usa pnpm e tem um script `preinstall` na raiz que chama o comando `sh`, que só existe no Linux.

**Solução:** abra o `package.json` **da raiz** (o que tem `"name": "workspace"`, e não o de uma subpasta) e apague a linha do `preinstall` dentro de `"scripts"`. Depois:

```
pnpm install
```

### Problema 2: `ERR_PNPM_IGNORED_BUILDS`

**Causa:** o pnpm bloqueia, por segurança, os scripts de instalação de alguns pacotes.

**Solução:**

```
pnpm approve-builds
```

Marque `esbuild` e `@clerk/shared`, confirme, e rode `pnpm install` de novo.

### Problema 3: `Cannot find module '@rollup/rollup-win32-x64-msvc'`

**Causa:** o `pnpm-workspace.yaml` tinha, na seção `overrides:`, linhas que excluíam os pacotes de Windows (`"-"`), para economizar espaço no Replit. Sem esses pacotes, o Vite não inicia.

**Solução:** no VS Code, abra o `pnpm-workspace.yaml`, use `Ctrl + H` com expressão regular e apague as linhas que contêm `win32`:

- Buscar: `^.*win32.*\n`
- Substituir por: (vazio)

Eram 13 linhas. Depois:

```
pnpm install
```

O pnpm passa a baixar os 9 pacotes de Windows que faltavam.

---

## 3. Fazer o site abrir

O site fica em `artifacts/meeti`. O `vite.config.ts` exige as variáveis `PORT` e `BASE_PATH`, que o Replit fornecia sozinho. No CMD:

```
cd artifacts\meeti
set PORT=5173&& set BASE_PATH=/&& pnpm run dev
```

Abra `http://localhost:5173`.

- `PORT=5173`: porta onde o site roda.
- `BASE_PATH=/`: o site fica na raiz do endereço.
- `pnpm run dev`: inicia o servidor de desenvolvimento do Vite.

Essas variáveis valem só para o terminal em que foram digitadas. Em um CMD novo, é preciso defini-las de novo.

---

## 4. Configurar o login (Clerk)

### Problema 4: tela em branco e erro `Failed to load Clerk JS ... clerk.localhost`

**Causa:** no Replit, o Clerk era acessado por um endereço interno (`clerk.localhost`) que não existe fora de lá. O código derivava a chave a partir do endereço do site.

**Solução:**

1. Crie uma aplicação em clerk.com e, na página **Chaves API**, copie a **chave publicável** (`pk_test_...`) e a **chave secreta** (`sk_test_...`).
2. Crie o arquivo `artifacts/meeti/.env` com **uma linha**, no formato `NOME=valor`, sem espaços e sem aspas:

   ```
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
   ```

3. No `artifacts/meeti/src/App.tsx`, faça quatro mudanças:
   - apague o import `publishableKeyFromHost`;
   - troque a linha do `clerkPubKey` por:
     ```ts
     const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
     ```
   - apague a linha `const clerkProxyUrl = ...`;
   - dentro do `<ClerkProvider>`, apague `proxyUrl={clerkProxyUrl}`.

4. Reinicie o site (o Vite só lê o `.env` ao iniciar).

### Problema 5: `(categories ?? []).slice(...).map is not a function`

**Causa:** sem a API rodando, o site recebia uma página HTML no lugar da lista de categorias, e o código esperava uma lista.

**Solução:** trocar `(categories ?? [])` por `(Array.isArray(categories) ? categories : [])` nos 4 lugares onde aparece no `App.tsx`. Assim, uma resposta que não é lista vira uma lista vazia.

---

## 5. Criar o banco de dados (Neon)

1. Em neon.tech, crie um projeto e copie a *connection string* (botão **Connect**).
2. Ajuste a string para o CMD: remova `&channel_binding=require` do final, porque o `&` corta o comando no CMD, e use aspas:

   ```
   set "DATABASE_URL=postgresql://USUARIO:SUA_SENHA@HOST/BANCO?sslmode=require"
   ```

### Problema 6: `No schema files found for path config`

**Causa:** o `lib/db/drizzle.config.ts` montava o caminho do schema com `path.join(__dirname, ...)`, e esse caminho absoluto (com barras invertidas e o acento de `Usuário`) não era reconhecido pelo Drizzle.

**Solução:** usar caminho relativo. O arquivo fica assim:

```ts
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  schema: "./src/schema/index.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
```

Criar as tabelas:

```
pnpm --filter @workspace/db run push
```

Resultado esperado: `Changes applied`. As tabelas aparecem no painel do Neon, em **Tables**.

---

## 6. Subir a API

### Problema 7: o script `dev` usa comando de Linux

**Causa:** em `artifacts/api-server/package.json`, o script era `export NODE_ENV=development && pnpm run build && pnpm run start`, e `export` não existe no Windows.

**Solução:** o script passa a ser:

```json
"dev": "pnpm run build && pnpm run start"
```

### Problema 8: a API também usava o proxy do Clerk do Replit

**Causa:** o `artifacts/api-server/src/app.ts` usava `clerkProxyMiddleware` e `publishableKeyFromHost`.

**Solução:** remover esses dois imports e o `app.use(CLERK_PROXY_PATH, ...)`, e deixar o Clerk lendo as variáveis de ambiente:

```ts
app.use(clerkMiddleware());
```

### Variáveis de ambiente da API

```
DATABASE_URL            string do Neon
CLERK_SECRET_KEY        sk_test_...
CLERK_PUBLISHABLE_KEY   pk_test_...
PORT                    5000
```

Digitar `set` à mão causou erros (a senha do banco foi parar no lugar da chave do Clerk). A solução foi guardar tudo em um arquivo `.bat` **que não é versionado**, listado no `.gitignore`:

```
@echo off
set "DATABASE_URL=..."
set CLERK_SECRET_KEY=...
set CLERK_PUBLISHABLE_KEY=...
set PORT=5000
pnpm --filter @workspace/api-server run dev
```

### Testar

Com a API rodando (`Server listening` na porta 5000), abra:

```
http://localhost:5000/api/healthz
```

Resposta esperada: `{"status":"ok"}`.

---

## 7. Git e GitHub

- Removi os arquivos do Replit (`.replit` e `.replitignore`) e renomeei `replit.md` para `README.md`.
- Acrescentei ao `.gitignore`: `.env`, `*.env` e `*.bat`, e conferi com `git status` que esses arquivos não entram no commit.
- Configurei `user.name` e `user.email` do Git.
- Fiz o commit e conectei o repositório local ao GitHub (`git remote add origin ...`, `git push -u origin main`), autenticando pelo navegador.
- O histórico mostra a origem: o "Initial commit" vem do Replit, e os commits seguintes são as minhas adaptações.

---

## 8. Resumo dos problemas e das soluções

| # | Sintoma | Causa | Solução |
|---|---|---|---|
| 1 | `'sh' não é reconhecido` | Script `preinstall` de Linux | Apagar a linha do `package.json` da raiz |
| 2 | `ERR_PNPM_IGNORED_BUILDS` | Scripts bloqueados pelo pnpm | `pnpm approve-builds` |
| 3 | Falta `rollup-win32` | `overrides` excluía pacotes de Windows | Remover as linhas `win32` do `pnpm-workspace.yaml` |
| 4 | Tela em branco, `clerk.localhost` | Proxy do Clerk do Replit | Chave própria + ajuste do `App.tsx` |
| 5 | `.map is not a function` | API fora do ar | `Array.isArray(...)` |
| 6 | `No schema files found` | Caminho absoluto no Drizzle | Caminho relativo no `drizzle.config.ts` |
| 7 | Script `dev` da API falha | `export` é de Linux | Remover o `export` |
| 8 | API usa proxy do Clerk | Código do Replit | `clerkMiddleware()` simples |

---

## 9. O que ainda falta

- Ligar o site à API com um encaminhamento (proxy) de `/api` no Vite.
- Cadastrar as categorias de serviço no banco.
- Adaptar o armazenamento de anexos, que usava o armazenamento do Replit.
- Testar o fluxo completo: cadastro, chamado, proposta, atendimento e avaliação.
