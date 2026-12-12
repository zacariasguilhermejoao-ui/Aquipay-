import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { consumeUserActionLimit } from '../src/security-limits.mjs';
import { requiresTurnstile } from '../src/moderation.mjs';

function fallbackEnv(count = 1) {
  let seenKey = '';
  return {
    get seenKey() { return seenKey; },
    DB: {
      prepare(sql) {
        assert.match(sql, /INSERT INTO rate_limits/);
        return { bind(key) { seenKey = key; return { first: async () => ({ n: count }) }; } };
      }
    }
  };
}

test('usa o binding nativo e identifica cada utilizador pela sua própria chave', async () => {
  let key = '';
  const env = { USER_ACTION_LIMITER: { limit: async input => { key = input.key; return { success: true }; } } };
  assert.equal(await consumeUserActionLimit(env, 'user-123'), false);
  assert.equal(key, 'user-123');
});

test('bloqueia quando o binding nativo devolve limite excedido', async () => {
  const env = { USER_ACTION_LIMITER: { limit: async () => ({ success: false }) } };
  assert.equal(await consumeUserActionLimit(env, 'user-123'), true);
});

test('usa D1 como fallback e cria chave independente por utilizador e janela', async () => {
  const env = fallbackEnv(10);
  assert.equal(await consumeUserActionLimit(env, 'user-123', { now: 1000 }), false);
  assert.match(env.seenKey, /^user-action:user-123:/);
});

test('fallback D1 bloqueia a 11.ª ação na mesma janela', async () => {
  assert.equal(await consumeUserActionLimit(fallbackEnv(11), 'user-123', { now: 1000 }), true);
});

test('falha do binding nativo ativa fallback D1', async () => {
  const env = fallbackEnv(11);
  env.USER_ACTION_LIMITER = { limit: async () => { throw new Error('unavailable'); } };
  assert.equal(await consumeUserActionLimit(env, 'user-123', { now: 1000 }), true);
});

test('não aceita ações sem identificador autenticado', async () => {
  assert.equal(await consumeUserActionLimit({}, ''), true);
});

test('Turnstile distingue a origem web da WebView nativa sem alterar os limites do servidor', () => {
  assert.equal(requiresTurnstile(new Request('https://api.aquipay.isabstudio.dev/api/auth/register', { headers: { origin: 'https://aquipay.isabstudio.dev' } })), true);
  assert.equal(requiresTurnstile(new Request('https://api.aquipay.isabstudio.dev/api/auth/register', { headers: { origin: 'https://localhost' } })), false);
  assert.equal(requiresTurnstile(new Request('https://api.aquipay.isabstudio.dev/api/auth/register', { headers: { origin: 'capacitor://localhost' } })), false);
  assert.equal(requiresTurnstile(new Request('https://api.aquipay.isabstudio.dev/api/auth/register')), true);
});

test('scripts incorporados nas interfaces HTML continuam sintaticamente válidos', async () => {
  const files = [
    '../../site/nova-interface-auth.html',
    '../../site/nova-interface-novo-anuncio.html',
    '../../site/nova-interface-enviar-proposta.html'
  ];
  for (const file of files) {
    const html = await readFile(new URL(file, import.meta.url), 'utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    for (const [index, match] of scripts.entries()) {
      if (match[1].trim()) new Script(match[1], { filename: file + '#script-' + index });
    }
  }
});

test('interfaces nativas não montam nem exigem CAPTCHA; a web mantém Turnstile em registo e anúncios', async () => {
  const auth = await readFile(new URL('../../site/nova-interface-auth.html', import.meta.url), 'utf8');
  const listing = await readFile(new URL('../../site/nova-interface-novo-anuncio.html', import.meta.url), 'utf8');
  const proposal = await readFile(new URL('../../site/nova-interface-enviar-proposta.html', import.meta.url), 'utf8');
  assert.match(auth, /function isNativeAppFrame\(\)/);
  assert.match(auth, /if \(isNativeAppFrame\(\)\).*box\.hidden = true/s);
  assert.match(auth, /if \(!isNativeAppFrame\(\) && !turnstileToken\)/);
  assert.match(listing, /function isNativeAppFrame\(\)/);
  assert.match(listing, /if \(isNativeAppFrame\(\)\).*box\.hidden = true/s);
  assert.match(listing, /if \(!isNativeAppFrame\(\) && !turnstileToken\)/);
  assert.doesNotMatch(proposal, /proposalTurnstile|mountProposalTurnstile|challenges\.cloudflare\.com/);
});

test('contratos de integração da Fase 1 continuam ligados às rotas reais', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /siteverify/);
  assert.match(source, /verifyTurnstileForRequest\(req,env,b\.turnstileToken\)/);
  assert.match(source, /isAllowedTurnstileHostname\(result\.hostname\)/);
  assert.match(source, /p==='\/api\/reports'&&m==='POST'/);
  const reportRoute = source.slice(source.indexOf("if(p==='/api/reports'"), source.indexOf("if(p==='/api/blocks'"));
  assert.match(reportRoute, /limitedUserAction\(env,me\.id\)/);
  assert.match(source, /p==='\/api\/blocks'&&m==='POST'/);
  const proposalRoute = source.slice(source.indexOf("if(p==='/api/proposals'&&m==='POST'"), source.indexOf("if(p==='/api/proposals'&&m==='PATCH'"));
  assert.doesNotMatch(proposalRoute, /verifyTurnstile/);
  assert.match(proposalRoute, /if\(await env\.DB\.prepare\(["']SELECT 1 x FROM blocks/);
  assert.match(proposalRoute, /const moderation=await moderateTextWithAI/);
  assert.doesNotMatch(proposalRoute, /\/\/[^\n]*if\(await env\.DB\.prepare/);
  assert.match(source, /p==='\/api\/account-deletion\/request'&&m==='POST'/);
  assert.match(source, /p==='\/api\/me'&&m==='DELETE'/);
  assert.match(source, /SELECT object_key FROM portfolio_items WHERE user_id=\?/);
  assert.match(source, /portfolioKeys=\(portfolioResult\.results\|\|\[\]\)\.map/);
  assert.match(source, /if\(blocked\)return err\('Não é possível enviar mensagens porque existe um bloqueio entre estas contas\.'/);
  assert.match(source, /return err\('Não é possível enviar propostas a este utilizador\.',403\)/);
});


test('limites Free e autenticação Google usam os valores e o Client ID validados', async () => {
  const [limits, api, app, auth, deleteAccount, mcp] = await Promise.all([
    readFile(new URL('../src/free-limits.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/index.js', import.meta.url), 'utf8'),
    readFile(new URL('../../site/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../../site/nova-interface-auth.html', import.meta.url), 'utf8'),
    readFile(new URL('../../site/delete-account.html', import.meta.url), 'utf8'),
    readFile(new URL('../src/mcp.js', import.meta.url), 'utf8')
  ]);
  const webClientId = '970904129691-o9kue5rrcrlotldqmmg219ngh53c9u4u.apps.googleusercontent.com';
  assert.match(limits, /proposalsPerDay:\s*2/);
  assert.match(limits, /listingsPerMonth:\s*3/);
  assert.ok(app.includes("googleClientId:'" + webClientId + "'"));
  assert.ok(app.includes("nativeGoogleClientId:'" + webClientId + "'"));
  assert.ok(auth.includes('const clientId = "' + webClientId + '";'));
  assert.ok(deleteAccount.includes("const CLIENT='" + webClientId + "';"));
  assert.doesNotMatch(app, /googleClientId:'34883461021-/);
  assert.doesNotMatch(auth, /34883461021-/);
  assert.doesNotMatch(deleteAccount, /34883461021-/);
  assert.match(app, /meter\('Candidaturas',apps,freeProposals\(\),'hoje'\)/);
  assert.match(app, /meter\('Anúncios publicados',posts,freeListings\(\),'este mês'\)/);
  assert.match(app, /freeLimit:freeProposals\(\)/);
  assert.doesNotMatch(app, /remaining=Math\.max\(0,5-used\)/);
  assert.match(api, /googleAudiences=env=>\[env\.GOOGLE_CLIENT_ID,env\.GOOGLE_EXTRA_CLIENT_IDS\]/);
  const proposalRoute = api.slice(api.indexOf("if(p==='/api/proposals'&&m==='POST'"), api.indexOf('const pr=p.match'));
  assert.match(proposalRoute, /pending_moderation_items/);
  assert.match(proposalRoute, /FREE_LIMITS\.proposalsPerDay/);
  assert.match(mcp, /FREE_LIMITS\.proposalsPerDay/);
  assert.match(mcp, /FREE_LIMITS\.listingsPerMonth/);
});
