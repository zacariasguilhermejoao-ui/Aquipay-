// Limites do plano gratuito do AquiPay (por utilizador).
// Alterar aqui muda a API, o servidor MCP e o que o app mostra (o app lê estes valores de GET /api/usage).
export const FREE_LIMITS = Object.freeze({
  proposalsPerDay: 2,
  listingsPerMonth: 3,
});
