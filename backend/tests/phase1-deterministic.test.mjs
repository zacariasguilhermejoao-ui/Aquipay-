import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeModerationText, deterministicTextCheck, isAllowedTurnstileHostname } from '../src/moderation.mjs';

const rules = [
  { category: 'gambling', rule_type: 'domain', pattern: 'betano.com', decision: 'block' },
  { category: 'gambling', rule_type: 'domain', pattern: 'bet365.com', decision: 'block' },
  { category: 'adult', rule_type: 'domain', pattern: 'pornhub.com', decision: 'block' },
  { category: 'adult', rule_type: 'domain', pattern: 'xvideos.com', decision: 'block' }
];

function mockEnv({ duplicate = false, duplicateOwner = 'test-user' } = {}) {
  return {
    DB: {
      prepare(sql) {
        if (sql.includes('moderation_rule_entries')) {
          return { all: async () => ({ results: rules }) };
        }
        return {
          bind(...values) {
            return { first: async () => duplicate && values[0] === duplicateOwner ? { found: 1 } : null };
          }
        };
      }
    }
  };
}

test('normaliza acentos, maiúsculas, números e separadores', () => {
  assert.equal(normalizeModerationText('C A S A de Apostas'), 'casadeapostas');
  assert.equal(normalizeModerationText('B3t4n0'), 'betano');
  assert.equal(normalizeModerationText('p4l4vra 2 6 9'), 'palavrazgg');
  assert.equal(normalizeModerationText('Massagem terapêutica'), 'massagemterapeutica');
});

const cases = [
  ['Casas de apostas e casinos com palpites pagos', 'block'],
  ['B3t4n0: entra e faz apostas', 'block'],
  ['c a s a d e a p o s t a s', 'block'],
  ['Conteúdo adulto e pornografia', 'block'],
  ['Lucro garantido e renda garantida em poucos dias', 'block'],
  ['Cabeleireira profissional com marcação', 'publish'],
  ['Massagem terapêutica com atendimento marcado', 'publish'],
  ['Leilão de produto usado, com regras e prazo claros', 'publish'],
  ['Aposta na formação é investir no futuro', 'publish'],
  ['Portefólio em https://linkedin.com/in/perfil', 'block'],
  ['Consulta https://site-novo-exemplo.invalid/oferta', 'block'],
  ['Visita betano.com para jogar', 'block'],
  ['Página oficial pornhub.com', 'block']
];

for (const [textValue, expected] of cases) {
  test('filtro determinístico: ' + textValue, async () => {
    const result = await deterministicTextCheck(mockEnv(), 'test-user', 'listing', textValue);
    assert.equal(result.decision, expected);
  });
}

test('links são permitidos nas mensagens do chat', async () => {
  const result = await deterministicTextCheck(mockEnv(), 'test-user', 'message', 'Vê isto https://site-novo-exemplo.invalid/oferta');
  assert.equal(result.decision, 'publish');
});

test('texto duplicado publicado anteriormente fica em revisão', async () => {
  const result = await deterministicTextCheck(mockEnv({ duplicate: true }), 'test-user', 'listing', 'Oferta profissional');
  assert.equal(result.decision, 'review');
  assert.equal(result.category, 'spam');
});

test('texto idêntico de outra conta não é tratado como duplicado do autor original', async () => {
  const result = await deterministicTextCheck(mockEnv({ duplicate: true, duplicateOwner: 'user-original' }), 'user-different', 'listing', 'Oferta profissional');
  assert.equal(result.decision, 'publish');
});

test('Turnstile aceita apenas os hostnames autorizados, incluindo localhost do Capacitor', () => { assert.equal(isAllowedTurnstileHostname('localhost'), true); assert.equal(isAllowedTurnstileHostname('aquipay.isabstudio.dev'), true); assert.equal(isAllowedTurnstileHostname('api.aquipay.isabstudio.dev'), true); assert.equal(isAllowedTurnstileHostname('evil-localhost.example'), false); assert.equal(isAllowedTurnstileHostname('attacker.example'), false); assert.equal(isAllowedTurnstileHostname('LOCALHOST'), true); });
