# Payments API

API back-end para criar e consultar pagamentos Pix, integrada ao sandbox do gateway **Juntos Se Faz**.

## Tecnologias

Node.js, NestJS, TypeORM, PostgreSQL, class-validator e Swagger/OpenAPI.

## Arquitetura

- `src/payments`: domínio de pagamentos (controller, service, entidade, DTOs e regras de transição de status).
- `src/integrations/juntos-se-faz`: cliente HTTP do gateway. É o único ponto que conhece o contrato externo.
- `src/config`: validação das variáveis de ambiente na inicialização.

## Fluxo de pagamentos

1. `POST /payments` recebe o valor em centavos, gera o `id` do pagamento e o envia ao gateway como `reference`.
2. O gateway responde com o ID dele, o status inicial (`pending`, `approved`, `declined` ou `failed`) e o `pix_code`.
3. O pagamento é gravado no banco com esses dados.
4. `POST /payments/:id/cancel` (somente `pending`) e `POST /payments/:id/refund` (somente `approved`) validam a transição localmente, chamam o gateway e só então atualizam o status.

O sandbox não persiste dados nem valida transições de estado, então o banco desta API é a fonte da verdade e as regras de transição ficam em `payment-status.ts`.

Falhas do gateway (rejeição, indisponibilidade, timeout) retornam `502` ou `504` e não alteram o estado local.

## Como executar

```bash
cp .env.example .env      # preencha JUNTOS_SE_FAZ_TOKEN
docker compose up -d      # PostgreSQL local
npm install
npm run start:dev
```

Swagger UI: http://localhost:3000/docs

Fora de produção, o schema é criado automaticamente (`synchronize`).

## Variáveis de ambiente

Veja `.env.example`.

## Uso de inteligência artificial

Ferramenta: Claude (Anthropic), usado para gerar a estrutura inicial do projeto a partir da documentação do gateway.
