# Atualizações ao vivo (servidor próprio, Cloudflare)

Permitem mudar a parte web da app (pasta `site/`) sem nova versão na Google Play.
Não usam Capgo nem outra conta de terceiros: o pacote e o endereço de atualização vivem no site do AquiPay.

## Como funciona
1. Fazes uma alteração na pasta `site/` e o GitHub faz o deploy do site (como já acontece hoje).
2. No mesmo deploy, o script `scripts/build-ota.sh` cria um zip da app e um `manifest.json` em `/ota/`.
3. A app, quando abre, pergunta a `https://aquipay.isabstudio.dev/ota/update` se há versão nova.
4. Se houver (e se o telemóvel estiver dentro da percentagem libertada), descarrega em segundo plano e usa-a na abertura seguinte.
5. Se a versão nova não mostrar o ecrã normal em 20 segundos, a app volta sozinha à anterior.

## Controlo (ficheiro `ota-control.json`)
- `rollout`: percentagem de telemóveis que recebem (10 = 10%). Começar em 10, subir para 100 se estiver tudo bem.
- `enabled`: `false` pausa as atualizações (ninguém recebe versão nova).
- `minNativeVersionCode`: só recebem quem tem esta versão da Play ou superior (46 = 1.0.46).
Depois de alterar o ficheiro, o deploy corre sozinho.

## Voltar atrás
Pôr `enabled` a `false`, ou voltar o código ao estado anterior e deixar o deploy correr.

## O que muda ao vivo
Ecrãs, textos, cores, botões, lógica da página.

## O que continua a exigir nova versão na Play
Plugins novos, permissões, ícone, nome, versão do Android.

## Regras
- Moedas, planos e compras não fazem parte deste sistema e não devem ser alterados por aqui.
- Nunca mudar IDs de produtos (`aquipay_coins_*`, `apay_plus`, `apay_start`) sem os mudar também na Play Console.
- Uma atualização nunca deve chamar funções de plugins que a versão instalada não tenha.
- Cada atualização descarrega o pacote completo (cerca de 9 MB, das quais 7,8 MB são 4 imagens em `site/assets/`).
