# Testes isolados da Fase 1

A base de testes Cloudflare D1 chama-se `aquipay-phase1-test`. A migração `0023_phase1_safety.sql` foi aplicada apenas nessa base de testes. A base de produção `aquipay-db` não foi alterada.

## Executar localmente

Na raiz do repositório:

```bash
npm run test:safety
```

O teste utiliza Node.js 22 e não precisa de credenciais Cloudflare. O workflow GitHub Actions `Phase 1 Safety Tests` executa os testes e as verificações de sintaxe em cada atualização desta branch e nos Pull Requests para `main`.

## Cobertura automatizada atual

- Normalização de acentos, maiúsculas, números e separadores.
- Deteção de texto de apostas, conteúdo adulto e fraude.
- Falsos positivos: cabeleireira, massagem terapêutica, leilão e «aposta na formação».
- Domínios conhecidos proibidos e links externos desconhecidos.
- Deteção de texto duplicado da mesma conta.

## Cenários de integração pendentes

Os cenários de Turnstile reutilizado, rajadas, limites diários, bloqueio de mensagens, denúncias, eliminação de conta e aceitação de nova versão dos Termos estão descritos em `phase1-safety-cases.json`. Devem ser executados no Worker de staging ligado exclusivamente à base `aquipay-phase1-test`, antes da aprovação do PR.

Não usar dados reais nem executar estes cenários na base de produção.

## Validação no Android (Capacitor WebView)

A documentação Cloudflare exige JavaScript e DOM storage ativos, acesso de rede a `challenges.cloudflare.com`, suporte a `about:blank` e `about:srcdoc`, User-Agent estável e persistência de cookies/local storage. A configuração do projeto usa Capacitor com `androidScheme: https`; a validação final ainda exige teste num dispositivo Android real, incluindo o WebView mais antigo suportado pelo app. Não adicionar `server.allowNavigation` apenas para contornar o widget: a documentação do Capacitor assinala essa opção como não destinada a produção.

## Atualização de cobertura

- Testes do binding nativo Workers Rate Limiting: chave por utilizador, limite atingido, fallback D1 e indisponibilidade do binding.
- Contratos de integração verificam a presença das rotas de denúncia, bloqueio e eliminação, a verificação Turnstile no servidor e a limpeza de ficheiros de portefólio durante a eliminação.
- O binding `USER_ACTION_LIMITER` está declarado em `backend/wrangler.jsonc` (10 ações por 10 segundos). A configuração só entra em vigor depois de um deploy aprovado; a branch e os testes não alteram produção.
- Denúncias, bloqueios e envio de mensagens também passam pelo limitador autenticado.
- A eliminação agendada inclui agora os objetos de portefólio no R2, além dos documentos, imagens dos anúncios e ficheiros do perfil.

Os testes de contrato são verificações automatizadas do código e não substituem uma execução HTTP end-to-end no Worker de staging nem o teste físico do CAPTCHA no Android.
