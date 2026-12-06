# MEETI — Plataforma de intermediação de serviços de TI

Projeto de TCC do curso de Análise e Desenvolvimento de Sistemas (ADS).

O MEETI conecta **clientes** que precisam de suporte em tecnologia a **profissionais de TI independentes**. O cliente descreve o problema em um chamado, os profissionais enviam propostas com valor e prazo, o cliente compara e escolhe, e o atendimento é acompanhado até a avaliação final.

---

## Origem do projeto

A primeira versão do código foi **gerada no Replit, com apoio de inteligência artificial**, a partir da ideia e dos requisitos que defini para o TCC. Depois, baixei o projeto e passei a executá-lo no meu computador (Windows), fora do Replit.

O histórico de commits deste repositório preserva essa origem: o "Initial commit" vem do Replit, e o commit seguinte registra a minha migração e as adaptações descritas abaixo.

---

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Site (front-end) | React, TypeScript, Vite, Tailwind CSS |
| API (back-end) | Node.js 24, Express 5, TypeScript |
| Banco de dados | PostgreSQL (hospedado no Neon) com Drizzle ORM |
| Login | Clerk |
| Contrato da API | OpenAPI, com hooks e validações Zod gerados automaticamente |
| Gerenciador de pacotes | pnpm (monorepo com workspaces) |

---

## Estrutura do projeto

```
artifacts/
  meeti/          Site (React + Vite)
  api-server/     API (Express)
  mockup-sandbox/ Ambiente de protótipos (do Replit, não usado)
lib/
  db/             Tabelas e conexão com o banco (Drizzle)
  api-spec/       Especificação OpenAPI
  api-zod/        Validações geradas
  api-client-react/  Hooks gerados para o site chamar a API
scripts/          Scripts utilitários
```

---

## Funcionalidades

**Perfis:** cliente, profissional de TI e administrador.

**Fluxo principal**
1. O cliente abre um chamado (especialidade, título, descrição, urgência e formato remoto ou presencial).
2. Os profissionais veem os chamados disponíveis e enviam propostas (valor, previsão de início, solução, duração e custos adicionais).
3. O cliente compara as propostas e escolhe o profissional.
4. O profissional inicia o atendimento e registra diagnóstico, procedimentos e solução.
5. O cliente avalia o serviço com nota de 1 a 5 e comentário.

**Também inclui:** histórico de cada chamado, notificações, edição ou retirada de propostas pendentes, anexos (imagens e PDF) e painel do administrador com indicadores e gestão de contas.

---

## O que adaptei para rodar no Windows

O projeto foi gerado para o ambiente Linux do Replit. Para executá-lo no Windows, fiz as seguintes mudanças:

- **Instalação:** passei a usar o **pnpm** e removi o script `preinstall`, que dependia do comando `sh` (inexistente no Windows).
- **Binários de Windows bloqueados:** removi do `pnpm-workspace.yaml` as 13 linhas que excluíam pacotes `win32` (Rollup, esbuild, Lightning CSS), sem as quais o Vite não iniciava.
- **Login (Clerk):** no Replit, o Clerk funcionava por um proxy interno. Criei uma conta própria no Clerk e ajustei o `App.tsx` e o `app.ts` da API para usar diretamente as chaves da minha conta.
- **Banco de dados:** criei um banco PostgreSQL no Neon e corrigi o `drizzle.config.ts`, que usava um caminho absoluto que o Drizzle não reconhecia no Windows.
- **API:** removi o `export NODE_ENV=...` do script `dev`, comando que só existe no Linux.
- **Organização:** removi os arquivos de configuração do Replit (`.replit` e `.replitignore`) e protegi senhas e chaves no `.gitignore`.

---

## Como executar no Windows

### Pré-requisitos

- Node.js (versão LTS)
- pnpm: `npm install -g pnpm`
- Uma conta no [Clerk](https://clerk.com) (chaves de teste) e um banco PostgreSQL, por exemplo no [Neon](https://neon.tech)

### 1. Instalar as dependências

Na raiz do projeto:

```
pnpm install
```

Se o pnpm avisar sobre scripts bloqueados, rode `pnpm approve-builds` e aprove `esbuild` e `@clerk/shared`.

### 2. Criar as tabelas no banco

```
set "DATABASE_URL=postgresql://USUARIO:SENHA@HOST/BANCO?sslmode=require"
pnpm --filter @workspace/db run push
```

### 3. Iniciar a API

Defina as variáveis e inicie (as chaves ficam fora do repositório):

```
set "DATABASE_URL=postgresql://USUARIO:SENHA@HOST/BANCO?sslmode=require"
set CLERK_SECRET_KEY=sk_test_...
set CLERK_PUBLISHABLE_KEY=pk_test_...
set PORT=5000
pnpm --filter @workspace/api-server run dev
```

Teste em `http://localhost:5000/api/healthz`, que deve responder `{"status":"ok"}`.

### 4. Iniciar o site

Crie o arquivo `artifacts/meeti/.env` com:

```
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
```

Depois, dentro de `artifacts/meeti`:

```
set PORT=5173&& set BASE_PATH=/&& pnpm run dev
```

O site abre em `http://localhost:5173`.

> Os arquivos `.env` e `.bat` com senhas e chaves **não são versionados**.

---

## Estado atual

**Funcionando**
- Site abrindo localmente
- API respondendo
- Banco criado com as tabelas
- Documentação da migração para o Windows publicada em docs/migracao-windows.md.

**Pendente**
- Ligar o site à API (encaminhamento `/api` no Vite)
- Cadastrar as categorias de serviço no banco
- Adaptar o armazenamento de anexos, que dependia do armazenamento de arquivos do Replit
- Testar o fluxo completo: cadastro, chamado, proposta, atendimento e avaliação

---

## Próximas etapas

- **Agente de IA com ferramentas**, adaptado do material da disciplina de Inteligência Artificial: o usuário faz perguntas em linguagem natural ("quais chamados de rede estão abertos?") e o modelo (Gemini) solicita ferramentas que o servidor executa, como consultar um chamado, listar pendências e criar notificações. Segue o ciclo `functionCall` e `functionResponse`, em Node.js e PostgreSQL no lugar de PHP e MySQL. **Ainda não implementado.**
- Chat entre cliente e profissional.
- Pagamento integrado. Hoje o valor é combinado na proposta e a cobrança acontece fora da plataforma.

---

## Autor

Lucas Guterres — estudante de ADS
## Direitos de uso

Os direitos de reutilização ainda não foram definidos. Consulte o autor
antes de reutilizar este material. O código-base foi gerado com apoio de
IA (Replit) e usa bibliotecas de terceiros, cada uma com a sua licença.