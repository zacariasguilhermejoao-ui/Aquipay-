# Catálogo de faturação — @Pay

> Documento de referência para manter os identificadores e as regras comerciais alinhados entre a aplicação Android, o backend e a Google Play Console.
>
> **Regra:** este ficheiro documenta as decisões e os valores de referência. A Google Play Console é a fonte de verdade para preços efetivamente publicados, disponibilidade por país, ofertas e estado de ativação. Não assumir que uma configuração está ativa sem a verificar na consola.

Última atualização: 2026-12-10

## 1. Pacotes de créditos (compras únicas)

Os IDs seguem o formato `aquipay_coins_<quantidade>`. São produtos de compra única. Devem ser consumíveis se a mesma conta puder comprar o mesmo pacote mais de uma vez.

| Product ID | Créditos base | Bónus | Total creditado | Preço base USD de referência | Estado / observação |
|---|---:|---:|---:|---:|---|
| `aquipay_coins_5` | 5 | 0 | 5 | **US$ 0,50** | Preço indicado e confirmado pelo responsável. Título pretendido: “AquiPay 5 Créditos”; confirmar título, descrição e regiões na Play Console. |
| `aquipay_coins_10` | 10 | 0 | 10 | US$ 0,99 | Valor de referência encontrado no código; confirmar na Play Console. |
| `aquipay_coins_50` | 50 | 0 | 50 | US$ 4,99 | Valor de referência encontrado no código; confirmar na Play Console. |
| `aquipay_coins_110` | 100 | 10 | 110 | US$ 9,99 | Valor de referência encontrado no código; confirmar na Play Console. |
| `aquipay_coins_240` | 200 | 40 | 240 | US$ 19,99 | Valor de referência encontrado no código; confirmar na Play Console. |
| `aquipay_coins_650` | 500 | 150 | 650 | US$ 49,99 | Valor de referência encontrado no código; confirmar na Play Console. |

**Importante:** os preços dos pacotes 10, 50, 110, 240 e 650 acima são referências atualmente encontradas na tabela `PKG` de `site/app.js`; não são confirmação de preços publicados na Google Play. Os preços regionais apresentados pela loja podem variar.

## 2. Subscrições

| Plano | Product ID | Base plan ID | Offer ID | Preço / condição | Renovação |
|---|---|---|---|---|---|
| @Pay Plus | `apay_plus` | `monthly` | `plus_welcome_free` | 1 mês grátis; depois US$ 20/mês | Automática, mensal |
| @Pay Start | `apay_start` | `start_monthly` | `start_welcome_2` | US$ 2 no primeiro mês; depois US$ 8/mês | Automática, mensal |

O @Pay Plus mantém o mesmo produto `apay_plus`, o base plan `monthly` e o preço base de US$ 20/mês. A oferta `plus_welcome_free` concede um mês gratuito a novos subscritores elegíveis; depois renova a US$ 20/mês. O Start mantém a oferta `start_welcome_2`: US$ 2 no primeiro mês e US$ 8/mês nas renovações. A aplicação exige o token da oferta correspondente e não inicia uma compra sem a condição promocional anunciada.

## 3. Regras de manutenção

1. Nunca alterar, reutilizar ou apagar um Product ID já publicado sem autorização explícita e análise do impacto em compras existentes.
2. Não confundir Product ID, Base plan ID e Offer ID: são identificadores diferentes.
3. Não criar produtos duplicados para corrigir um preço ou uma configuração.
4. Não inventar preços. Confirmar o preço base e os preços por região na Google Play Console.
5. Manter os IDs exatamente iguais no Android, no backend e na Google Play Console.
6. Para pacotes de créditos, confirmar que o número de créditos e os bónus creditados pelo backend correspondem à tabela.
7. Para compras únicas repetíveis, confirmar que os produtos são consumíveis e que cada compra válida é processada uma única vez.
8. Antes de qualquer alteração, rever este documento, o código de faturação e a configuração publicada na Play Console.
9. O @Pay está publicado e em produção. Não mover a aplicação para faixas de teste, não a despublicar e não interromper compras existentes como parte de uma manutenção normal.
10. Após uma alteração, registar aqui a data, o responsável, o ID afetado e o resultado da verificação.

## 4. Lista de verificação na Google Play Console

- [ ] Confirmar que os seis produtos de créditos existem com os IDs exatos.
- [ ] Confirmar preços base e preços regionais de cada pacote.
- [ ] Confirmar título, descrição, estado e regiões de disponibilidade.
- [ ] Confirmar que os pacotes de créditos são consumíveis, se compras repetidas forem pretendidas.
- [ ] Confirmar @Pay Plus: `apay_plus` / `monthly` / oferta `plus_welcome_free` (1 mês grátis) / US$ 20 por mês nas renovações.
- [ ] Confirmar @Pay Start: `apay_start` / `start_monthly` / `start_welcome_2`, com US$ 2 no primeiro mês e US$ 8 nos seguintes.
- [ ] Verificar que o Android e o backend usam os mesmos identificadores.
- [ ] Fazer a verificação sem alterar a disponibilidade pública nem mover a aplicação de produção.

## 5. Histórico de alterações

| Data | Alteração | Estado |
|---|---|---|
| 2026-12-06 | Registado preço pretendido de US$ 0,50 para `aquipay_coins_5`. | Decisão do responsável; confirmar publicação na Play Console. |
| 2026-12-10 | Adicionada a oferta `plus_welcome_free`: 1 mês gratuito no Plus, depois US$ 20/mês. | Requer configuração e validação no Play Console. |
| 2026-12-10 | Regra de moedas nas ações extra (sem alterar IDs): proposta extra = 5 moedas, anúncio extra = 10 moedas, só depois do limite gratuito (5/dia, 10/mês). Ecrã de limite mostra Start, Plus e moedas. | Implementado no código; nenhum ID de produto alterado. |
| 2026-12-11 | Limites do plano gratuito passam a 2 propostas/dia e 3 anúncios/mês (constantes em `backend/src/free-limits.mjs`). Novo modal semanal (Plus 1.º mês grátis, Start e pacote de 5 moedas), sem alterar IDs. | Implementado no código; nenhum ID de produto alterado. |
