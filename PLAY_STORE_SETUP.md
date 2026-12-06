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

## @Pay Plus — subscrição

Criar **um produto de subscrição** com este Product ID:

`apay_plus`

Dentro deste produto, criar três base plans com renovação automática:

| Base plan ID | Periodicidade |
|---|---|
| `weekly` | Semanal |
| `monthly` | Mensal |
| `yearly` | Anual |

### Oferta de boas-vindas mensal

No base plan `monthly`, criar uma oferta com:

- **Offer ID:** `welcome-2-usd`
- **Preço introdutório:** US$ 2,00
- **Duração:** 1 período de faturação (1 mês)
- **Preço normal do plano:** US$ 8,00 por mês
- **Renovação:** automática a US$ 8,00/mês depois do primeiro mês
- **Elegibilidade:** novos subscritores, conforme as opções de aquisição disponíveis no Play Console.

O preço do plano semanal e do plano anual deve ser definido no Play Console. Configurar também os preços regionais aplicáveis.

A aplicação procura a oferta `welcome-2-usd` e utiliza o token exato devolvido pela Google Play quando a conta é elegível. Se a conta não for elegível, a Google Play apresenta o preço normal do plano. O preço final e as condições de cobrança devem ser confirmados no ecrã oficial de compra.

## Identificação técnica

- Package name: `com.aquipay.isabstudio`
- Cloudflare Worker: `aquipay-api`
- Endpoint: `POST /api/billing/google/verify`
- Plugin Android: `@capgo/native-purchases`
- Base de dados: Cloudflare D1 `aquipay-db`

## Configuração no Cloudflare Worker

O ficheiro `backend/wrangler.jsonc` define os IDs dos produtos, o produto Plus e os três base plans. A credencial privada não deve ser guardada no GitHub.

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

Os administradores podem:
- Mostrar ou ocultar os planos semanal, mensal e anual na aplicação.
- Definir uma mensagem promocional apresentada junto de cada plano.

**Importante:** mostrar/ocultar e editar a mensagem promocional no painel não altera o preço cobrado pela Google Play. Os preços base, ofertas introdutórias, elegibilidade e renovações reais são configurados no Play Console.

## Antes de produção

- [x] IDs do pacote de 5 moedas alinhados entre aplicação e Worker.
- [x] Produto Plus e base plans semanal, mensal e anual alinhados.
- [x] Oferta mensal `welcome-2-usd` identificada na aplicação.
- [ ] Criar os novos produtos e base plans no Play Console.
- [ ] Configurar os preços regionais e a oferta de boas-vindas.
- [ ] Configurar o secret `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` no Cloudflare.
- [ ] Confirmar permissões da conta de serviço no Play Console.
- [ ] Executar compras de ponta a ponta numa faixa de teste antes do lançamento.
- [ ] Confirmar recuperação, cancelamento, reembolso e revogação de compras/subscrições.

**Nota:** uma compilação APK/AAB não comprova que as compras estão funcionais. A validação real depende dos produtos publicados no Play Console, da credencial Google e de compras de teste reconhecidas pela Play Store.
