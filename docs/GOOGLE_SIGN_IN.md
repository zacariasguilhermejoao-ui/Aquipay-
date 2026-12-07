# Google Sign-In — configuração validada

**Estado: FUNCIONAL (confirmado pelo utilizador em 07/12/2026).**

O início de sessão com Google na aplicação Android @Pay está a funcionar. Esta configuração é a referência estável e deve ser preservada em futuras alterações.

## Identificação da aplicação

- Pacote Android: `com.aquipay.isabstudio`
- Projeto Google Cloud: `aquipay-415a4`
- Número do projeto: `970904129691`

## OAuth validado

- **Web Client ID (usar como `serverClientId`):**
  `970904129691-o9kue5rrcrlotldqmmg219ngh53c9u4u.apps.googleusercontent.com`
- **SHA-1 do cliente Android registado para a Play:**
  `13:99:E8:27:B6:50:76:04:09:D1:AB:F4:32:A2:8F:67:9C:0A:EB:89`

O cliente OAuth Web e o cliente OAuth Android pertencem ao mesmo projeto Google Cloud. Essa correspondência resolveu a falha anterior `Google Sign-In failed: activity is cancelled by the user`.

## Regras obrigatórias para futuras alterações

1. **Não substituir, regenerar ou trocar o Web Client ID validado** sem uma necessidade técnica comprovada e autorização/coordenação prévia.
2. **Não alterar o `serverClientId`** nem o fluxo de autenticação Google por limpeza, refatoração ou atualização visual.
3. **Não remover nem recriar o cliente OAuth Android**, nem alterar o SHA-1 registado na Google Play Console sem verificar primeiro a assinatura efetiva da aplicação.
4. Manter o cliente Android e o cliente Web no mesmo projeto Google Cloud (`aquipay-415a4`).
5. Não alterar o secret `GOOGLE_CLIENT_ID` do Cloudflare Worker `aquipay-api` sem verificar a validação de audiência no backend. O Worker foi preparado para aceitar os IDs configurados, separados por vírgulas.
6. Antes de qualquer mudança inevitável, documentar a razão, confirmar os IDs e fingerprints envolvidos e testar o login Google na aplicação Android após a compilação.
7. Não considerar uma compilação bem-sucedida como prova de que o login funciona: a confirmação final exige testar a autenticação na aplicação.

## Histórico da correção

A falha ocorria porque a aplicação usava um Web Client ID de um projeto Google Cloud diferente daquele onde estava registado o cliente OAuth Android. Foi criado e configurado o cliente Web correto no projeto `aquipay-415a4`, a aplicação foi atualizada e o backend foi ajustado para validar as audiências configuradas.

- Versão Android associada à correção: `1.0.22`
- `versionCode`: `22`
- Build Android: [GitHub Actions — run 47759963923](https://github.com/zacariasguilhermejoao-ui/Aquipay-/actions/runs/47759963923)
- Deploy do site: [GitHub Actions — run 47759963915](https://github.com/zacariasguilhermejoao-ui/Aquipay-/actions/runs/47759963915)

O utilizador confirmou em 07/12/2026 que já consegue entrar com Google.

## Segurança

Client IDs OAuth e fingerprints SHA-1 identificam configurações públicas da aplicação, mas **tokens, chaves privadas, passwords, keystores e secrets nunca devem ser colocados neste documento nem no repositório**. Guardar credenciais privadas em GitHub Secrets ou nos secrets do serviço correspondente.

---
Última atualização: 07/12/2026
