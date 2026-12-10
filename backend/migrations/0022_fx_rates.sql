-- Taxas de câmbio (base USD) guardadas pela API para mostrar o valor aproximado na moeda local.
-- A API também cria esta tabela sozinha se não existir (CREATE TABLE IF NOT EXISTS), por isso é seguro aplicar mais de uma vez.
CREATE TABLE IF NOT EXISTS fx_rates (
  base TEXT PRIMARY KEY,
  rates_json TEXT NOT NULL,
  provider_updated_at TEXT,
  fetched_at TEXT NOT NULL
);
