# Payments API

API back-end desenvolvida com **NestJS** para criação, consulta, listagem e gerenciamento do ciclo de vida de pagamentos (incluindo Pix), integrada ao ambiente de testes (_staging_) do gateway **Juntos Se Faz**.

## Objetivo

Demonstrar organização arquitetural, validação de dados, controle de estados de pagamento, idempotência, tratamento de falhas de integração externa e documentação interativa via Swagger/OpenAPI no contexto de um desafio técnico de desenvolvimento back-end.

## Tecnologias e arquitetura

- **Runtime e framework:** Node.js 22 e NestJS 11 (TypeScript)
- **Banco de dados e ORM:** PostgreSQL 16 e TypeORM
- **Validação e documentação:** `class-validator` / `class-transformer` e Swagger/OpenAPI (`@nestjs/swagger`)
- **Infraestrutura e testes:** Docker, Docker Compose e Jest (testes unitários e E2E)

### Organização de pastas

- `src/payments`: controller, serviço, entidade, DTOs, decorators do Swagger e regras de transição de estados.
- `src/integrations/juntos-se-faz`: cliente HTTP isolado para comunicação com a API do gateway Juntos Se Faz.
- `src/database`: configuração de conexão e migrations do TypeORM.
- `src/config`: carregamento e validação das variáveis de ambiente.
- `test`: suíte de testes E2E.

## Variáveis de ambiente

O arquivo `.env.example` na raiz do projeto lista todas as variáveis necessárias sem expor segredos. Copie-o para `.env` e preencha os valores antes de rodar a aplicação:

```bash
cp .env.example .env
```

| Variável                 | Obrigatória | Descrição                                        |
| ------------------------ | ----------: | ------------------------------------------------ |
| `NODE_ENV`               |         Não | `development`, `staging`, `production` ou `test` |
| `PORT`                   |         Não | Porta HTTP da API (padrão: `3000`)               |
| `DATABASE_URL`           |         Sim | String de conexão do PostgreSQL                  |
| `JUNTOS_SE_FAZ_BASE_URL` |         Sim | URL base da API de testes do Juntos Se Faz       |
| `JUNTOS_SE_FAZ_TOKEN`    |         Sim | Token de autenticação do ambiente de testes      |

> **Atenção:** Nunca versione o arquivo `.env` nem credenciais reais no repositório.

## Como executar localmente

### 1. Executando com Docker Compose (recomendado)

Para subir banco de dados e API juntos:

```bash
cp .env.example .env
# configure JUNTOS_SE_FAZ_TOKEN no .env
docker compose up --build -d
```

Caso queira subir apenas o PostgreSQL no Docker para rodar a API localmente na máquina (porta `5433` mapeada no host):

```bash
docker compose up -d db
npm install
npm run build
npm run migration:run
npm run start:dev
```

### 2. Documentação interativa (Swagger UI)

Com a API em execução, acesse:

- **Swagger UI:** `http://localhost:3000/docs`

Por lá é possível visualizar todos os endpoints, schemas, parâmetros, códigos de status HTTP e testar as requisições diretamente.

### 3. API hospedada

Esta API foi configurada para execução local e via Docker Compose (não há URL pública hospedada em produção/staging).

## Migrations

O projeto não utiliza `synchronize` em banco. As alterações de schema são controladas por migrations:

```bash
npm run build
npm run migration:run
npm run migration:revert
```

Em ambientes de staging e produção, as migrations são executadas na inicialização da aplicação conforme configurado no projeto.

## Endpoints e idempotência

- `POST /payments` — Cria um pagamento no gateway e persiste o registro localmente
- `GET /payments?status=pending&page=1&limit=20` — Lista pagamentos com filtro por status e paginação
- `GET /payments/:id` — Consulta os detalhes de um pagamento específico
- `POST /payments/:id/approve` — Aprova um pagamento
- `POST /payments/:id/decline` — Recusa um pagamento
- `POST /payments/:id/cancel` — Cancela um pagamento pendente
- `POST /payments/:id/capture` — Captura um pagamento aprovado (cartão)
- `POST /payments/:id/refund` — Estorna um pagamento
- `POST /payments/:id/expire` — Expira um pagamento
- `POST /payments/:id/retry` — Reenvia um pagamento recusado ou com falha para `pending`
- `POST /payments/:id/confirm` — Confirma um pagamento
- `POST /payments/:id/reconcile` — Sincroniza o estado local com o estado atual no gateway

### Chave de idempotência

`POST /payments` aceita o cabeçalho opcional `Idempotency-Key` (entre 8 e 128 caracteres) para evitar criação duplicada em retentativas com o mesmo payload. Caso a mesma chave seja reutilizada com um corpo diferente, a API retorna `409 Conflict`.

## Estados, transições e tratamento de erros

- `pending`: pode transicionar para aprovação, recusa, falha, cancelamento, expiração ou confirmação.
- `approved`: pode ser capturado, estornado ou confirmado.
- `captured`: pode ser estornado.
- `declined` e `failed`: podem retornar para `pending` via `retry`.
- Estados finais não permitem novas transições.

As operações de estado utilizam bloqueio pessimista no banco para evitar condições de corrida em requisições concorrentes, e só consolidam a transição local após confirmação do gateway.

### Respostas e falhas do gateway

- Timeouts e falhas de comunicação/rejeição retornam `504 Gateway Timeout` ou `502 Bad Gateway`, conforme o caso.
- Respostas vazias (`204 No Content`) são tratadas sem tentativa de parse JSON.
- Se uma operação deixar o estado local inconsistente ou pendente após falha externa, `POST /payments/:id/reconcile` permite consultar o gateway e atualizar o registro local.

## Testes

```bash
# Testes unitários com relatório de cobertura
npm test

# Abrir o relatório HTML de cobertura no navegador
xdg-open coverage/lcov-report/index.html

# Comando alternativo explícito para cobertura
npm run test:coverage

# Testes end-to-end (E2E)
npm run test:e2e
```

Ao finalizar `npm test`, o terminal exibe a cobertura por arquivo. Os resultados detalhados ficam disponíveis em `coverage/lcov-report/index.html`, e o resumo JSON em `coverage/coverage-summary.json`.

## Fluxo de integração com o Juntos Se Faz

1. `POST /payments` valida os dados de entrada (valor, método, campos opcionais e `Idempotency-Key`).
2. A API envia a solicitação ao ambiente de testes do Juntos Se Faz autenticado com `JUNTOS_SE_FAZ_TOKEN`.
3. O ID externo, status e dados retornados (como código Pix, quando aplicável) são persistidos no PostgreSQL.
4. `GET /payments` e `GET /payments/:id` leem os registros persistidos na base da aplicação.
5. Endpoints de transição (`approve`, `cancel`, `refund`, `capture`, etc.) comunicam-se com o gateway antes de persistir o novo estado local.
6. `POST /payments/:id/reconcile` consulta o estado atual no gateway e atualiza o banco local para recuperar consistência.

## Uso de inteligência artificial

Durante o desenvolvimento deste projeto, foram utilizados ChatGPT e o GitHub Copilot no editor como ferramentas de apoio em etapas específicas para acelerar tarefas repetitivas, revisar alternativas técnicas e apoiar a escrita de testes.

### Etapas e finalidades do uso de IA

- Apoio na criação de trechos e variações padronizadas entre endpoints, DTOs, decorators de documentação e casos de teste, mantendo consistência no estilo do projeto.
- Esclarecimento de dúvidas sobre NestJS, TypeORM, transações/locks, idempotência e integração HTTP com APIs externas.
- Apoio na identificação de cenários de sucesso, borda e erro para testes unitários e E2E.
- Auxílio na investigação de erros de tipagem, configuração e comportamento durante o desenvolvimento.

### Revisão, validação e responsabilidade

Todo código ou sugestão gerada com apoio de IA foi revisado, adaptado e validado manualmente por meio de leitura crítica do código, verificação de tipos/build, execução dos testes automatizados (`npm test` e `npm run test:e2e`) e testes práticos dos endpoints via Swagger/HTTP.

A responsabilidade final pela arquitetura, regras de negócio e decisões técnicas do projeto é integralmente minha.
