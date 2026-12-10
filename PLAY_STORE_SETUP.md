# @Pay — Google Play Billing

## Produtos de moedas

Criar os seguintes produtos como **produtos únicos consumíveis** no Google Play Console:

| Product ID | Moedas creditadas | Preço inicial de referência |
|---|---:|---:|
| `aquipay_coins_5` | 5 | **US$ 0,50** |
| `aquipay_coins_10` | 10 | **US$ 0,99** |
| `aquipay_coins_50` | 50 | **US$ 4,99** |
| `aquipay_coins_110` | 110 (100 + 10 bónus) | **US$ 9,99** |
| `aquipay_coins_240` | 240 (200 + 40 bónus) | **US$ 19,99** |
| `aquipay_coins_650` | 650 (500 + 150 bónus) | **US$ 49,99** |

## @Pay Plus — subscrição existente

**Manter o produto e o plano-base existentes:**

- **Product ID:** `apay_plus`
- **Base plan ID:** `monthly`
- **Preço base:** **US$ 20,00/mês** (não alterar)
- **Offer ID:** `plus_welcome_free`
- **Oferta introdutória:** **1 mês gratuito**; depois aplica-se o preço base de US$ 20,00 por mês.
- **Elegibilidade:** novos subscritores elegíveis, através da opção de aquisição de novos clientes no Play Console.
- **Renovação:** automática, mensal, pelo preço base de US$ 20,00 após o período gratuito.

A oferta deve ser adicionada ao base plan `monthly` do produto existente `apay_plus`; não criar outro produto nem outro base plan. Configurar um período gratuito de um mês e manter o preço de renovação em US$ 20,00/mês. A aplicação só inicia a compra quando a Google Play devolver o token da oferta `plus_welcome_free`; se a conta não for elegível ou a oferta não estiver ativa, não inicia uma cobrança sem o mês gratuito. O ecrã oficial da Google Play apresenta as condições finais antes da confirmação.

## Novo plano @Pay Start — subscrição separada

Criar um segundo produto de subscrição, independente do Plus:

- **Product ID:** `apay_start`
- **Nome apresentado:** @Pay Start
- **Base plan ID:** `start_monthly`
- **Periodicidade:** mensal, renovação automática
- **Preço da primeira mensalidade:** **US$ 2,00**
- **Preço das renovações seguintes:** **US$ 8,00/mês**
- **Offer ID:** `start_welcome_2`
- **Duração da oferta:** 1 período de faturação (1 mês)
- **Elegibilidade:** novos subscritores elegíveis, conforme as opções disponíveis no Play Console.

O preço base do plano Start deve ser US$ 8,00/mês. A oferta aplica US$ 2,00 apenas no primeiro mês; depois a subscrição renova automaticamente pelo preço base de US$ 8,00/mês. Configurar preços regionais e apresentar claramente o período introdutório, o preço de renovação e a renovação automática.

**Não criar planos semanal ou anual. Não alterar, substituir ou renomear o @Pay Plus.**

A aplicação só inicia a compra quando a Google Play devolver o token da oferta `start_welcome_2`. Se a conta não for elegível ou a oferta não estiver ativa, a aplicação bloqueia a compra e não cobra os US$ 8 logo no primeiro mês. O preço final e as condições devem ser confirmados no ecrã oficial de compra.

## Identificação técnica

- Package name: `com.aquipay.isabstudio`
- Cloudflare Worker: `aquipay-api`
- Endpoint: `POST /api/billing/google/verify`
- Plugin Android: `@capgo/native-purchases`
- Base de dados: Cloudflare D1 `aquipay-db`

## Configuração no Cloudflare Worker

O ficheiro `backend/wrangler.jsonc` define separadamente o produto Plus existente e o novo produto Start. A credencial privada não deve ser guardada no GitHub.

Adicionar no Worker `aquipay-api`, em **Settings → Variables and Secrets → Secrets**, o secret:

`GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`

O valor deve ser o conteúdo integral do JSON da conta de serviço. Nunca o publiques no repositório, APK, AAB ou mensagens públicas.

A conta de serviço precisa de acesso à Google Play Developer API e às permissões necessárias para consultar e gerir compras e subscrições da aplicação.

## Regras de crédito e validação

1. O Android inicia a compra através do Google Play Billing.
2. A aplicação envia o token e o ID do produto para o Worker, com a sessão autenticada.
3. O Worker valida o token diretamente na Google Play Developer API.
4. Para moedas, o servidor credita o valor do catálogo e impede a utilização duplicada do mesmo token.
5. Para Plus, o servidor confirma o produto, o base plan efetivamente comprado e a data de expiração.
6. O Worker consome as compras de moedas e confirma as subscrições.

## Painel de administração

Os administradores podem mostrar ou ocultar o novo plano Start na aplicação e definir a mensagem promocional apresentada junto dele. O @Pay Plus existente mantém-se independente.

**Importante:** mostrar/ocultar e editar a mensagem promocional no painel não altera o preço cobrado pela Google Play. Os preços base, ofertas introdutórias, elegibilidade e renovações reais são configurados no Play Console.

## Antes de produção

- [x] IDs do pacote de 5 moedas alinhados entre aplicação e Worker.
- [x] Produto Plus existente mantido com base plan mensal.
- [x] Novo produto Start `apay_start` e base plan `start_monthly` alinhados no código.
- [x] Oferta Start `start_welcome_2` identificada na aplicação.
- [ ] Criar os novos produtos e base plans no Play Console.
- [ ] Configurar os preços regionais e a oferta de boas-vindas.
- [ ] Configurar o secret `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` no Cloudflare.
- [ ] Confirmar permissões da conta de serviço no Play Console.
- [ ] Executar compras de ponta a ponta numa faixa de teste antes do lançamento.
- [ ] Confirmar recuperação, cancelamento, reembolso e revogação de compras/subscrições.

**Nota:** uma compilação APK/AAB não comprova que as compras estão funcionais. A validação real depende dos produtos publicados no Play Console, da credencial Google e de compras de teste reconhecidas pela Play Store.
