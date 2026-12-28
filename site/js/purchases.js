/**
 * AquiPay — integração segura com Google Play Billing.
 * Os IDs são definidos em PLAY_PRODUCTS depois de serem criados no Play Console.
 * Nunca credita moedas no dispositivo: a confirmação vem exclusivamente do Worker.
 */
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { Capacitor } from '@capacitor/core';

export const PLAY_PRODUCTS = {
  coins: [
    { id: 'aquipay_coins_5', coins: 5, bonus: 0, priceUsd: 0.50 },
    { id: 'aquipay_coins_10', coins: 10, bonus: 0, priceUsd: 0.99 },
    { id: 'aquipay_coins_50', coins: 50, bonus: 0, priceUsd: 4.99 },
    { id: 'aquipay_coins_110', coins: 100, bonus: 10, priceUsd: 9.99 },
    { id: 'aquipay_coins_240', coins: 200, bonus: 40, priceUsd: 19.99 },
    { id: 'aquipay_coins_650', coins: 500, bonus: 150, priceUsd: 49.99 },
  ],
  // Plus existente: produto e preço preservados (US$ 20/mês no Play Console).
  plus: { id: 'apay_plus', plans: [{ id: 'monthly', label: 'Mensal', offerId: 'plus-welcome-free' }], legacyIds: ['aquipay_plus_monthly'] },
  // Novo produto separado, com preço introdutório e renovação próprios.
  start: { id: 'apay_start', plans: [{ id: 'start-monthly', label: 'Start', offerId: 'start-welcome-2' }] },
};

const nativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
let billingReady = false;

export async function initPurchases() {
  if (!nativeAndroid()) return { ok: false, reason: 'android_only' };
  try {
    const { isBillingSupported } = await NativePurchases.isBillingSupported();
    billingReady = !!isBillingSupported;
    return { ok: billingReady, reason: billingReady ? null : 'billing_unavailable' };
  } catch (error) {
    billingReady = false;
    return { ok: false, reason: error?.message || 'billing_error' };
  }
}

export async function loadCoinProducts() {
  if (!nativeAndroid()) throw new Error('Compras disponíveis apenas na aplicação Android.');
  if (!billingReady) {
    const ready = await initPurchases();
    if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.');
  }
  const ids = PLAY_PRODUCTS.coins.map(x => x.id);
  const { products } = await NativePurchases.getProducts({ productIdentifiers: ids, productType: PURCHASE_TYPE.INAPP });
  return products || [];
}

export async function loadPlusProduct() {
  if (!nativeAndroid()) throw new Error('O Plus só pode ser comprado na aplicação Android.');
  if (!PLAY_PRODUCTS.plus.id || !PLAY_PRODUCTS.plus.plans.length) throw new Error('Os planos Plus ainda não estão configurados.');
  if (!billingReady) {
    const ready = await initPurchases();
    if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.');
  }
  const { products } = await NativePurchases.getProducts({ productIdentifiers: [PLAY_PRODUCTS.plus.id], productType: PURCHASE_TYPE.SUBS });
  return products || [];
}

export async function loadStartProduct() {
  if (!nativeAndroid()) throw new Error('O Start só pode ser comprado na aplicação Android.');
  if (!billingReady) { const ready = await initPurchases(); if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.'); }
  const { products } = await NativePurchases.getProducts({ productIdentifiers: [PLAY_PRODUCTS.start.id], productType: PURCHASE_TYPE.SUBS });
  return products || [];
}

async function sendForVerification(api, type, productId, transaction) {
  const purchaseToken = transaction?.purchaseToken;
  if (!purchaseToken) throw new Error('A Google Play não devolveu o token da compra. Não foi efetuada qualquer creditação.');
  return api('/api/billing/google/verify', {
    method: 'POST',
    body: JSON.stringify({ type, productId, purchaseToken }),
  });
}

export async function buyCoins(productId, api) {
  if (!nativeAndroid()) throw new Error('Compras só disponíveis na aplicação Android.');
  const pack = PLAY_PRODUCTS.coins.find(x => x.id === productId);
  if (!pack) throw new Error('Pacote de moedas inválido.');
  if (!api) throw new Error('Não foi possível validar a tua sessão. Entra novamente e tenta outra vez.');
  if (!billingReady) {
    const ready = await initPurchases();
    if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.');
  }

  // Consultar o produto imediatamente antes da compra evita usar IDs ou ofertas em cache.
  const { products = [] } = await NativePurchases.getProducts({
    productIdentifiers: [productId],
    productType: PURCHASE_TYPE.INAPP,
  });
  const product = products.find(p =>
    [p.identifier, p.productIdentifier, p.productId].includes(productId)
  );
  if (!product) throw new Error('Este pacote não foi encontrado na Google Play. Confirma se está ativo e disponível para a faixa de testes desta aplicação.');

  const transaction = await NativePurchases.purchaseProduct({
    productIdentifier: productId,
    productType: PURCHASE_TYPE.INAPP,
    quantity: 1,
    ...(product.offerToken ? { offerToken: product.offerToken } : {}),
    // O Worker só consome o produto depois de validar e creditar as moedas.
    isConsumable: true,
    autoAcknowledgePurchases: false,
  });
  const verified = await sendForVerification(api, 'coins', productId, transaction);
  return { success: true, credited: verified.credited === true, balance: verified.coins, productId };
}

export async function buyPlus(basePlanId, api) {
  if (!nativeAndroid()) throw new Error('O Plus só pode ser comprado na aplicação Android.');
  const { id, plans } = PLAY_PRODUCTS.plus;
  if (!id || !plans.some(p => p.id === basePlanId)) throw new Error('Plano Plus inválido ou não configurado.');
  if (!api) throw new Error('Não foi possível validar a tua sessão. Entra novamente e tenta outra vez.');
  if (!billingReady) {
    const ready = await initPurchases();
    if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.');
  }

  // O token da oferta é obtido e utilizado na mesma consulta, evitando ofertas inválidas.
  const { products = [] } = await NativePurchases.getProducts({
    productIdentifiers: [id],
    productType: PURCHASE_TYPE.SUBS,
  });
  const plan = plans.find(p => p.id === basePlanId);
  // No Capgo Native Purchases, identifier = base plan ID e planIdentifier = Play product ID.
  const matches = products.filter(p => p.identifier === basePlanId && p.planIdentifier === id);
  const product = plan?.offerId
    ? matches.find(p => p.offerId === plan.offerId && p.offerToken)
    : matches.find(p => !p.offerId) || matches[0];
  if (!product) throw new Error('A oferta de 1 mês gratuito do AquiPay Plus não está disponível para esta conta. Não será iniciada uma cobrança sem o período gratuito. Confirma a elegibilidade e a oferta plus-welcome-free na Google Play.');
  if (plan?.offerId && !product.offerToken) throw new Error('A Google Play não devolveu o token da oferta selecionada para o Plus.');

  const transaction = await NativePurchases.purchaseProduct({
    productIdentifier: id,
    planIdentifier: product.identifier,
    ...(product.offerToken ? { offerToken: product.offerToken } : {}),
    productType: PURCHASE_TYPE.SUBS,
    quantity: 1,
    autoAcknowledgePurchases: false,
  });
  const verified = await api('/api/billing/google/verify', { method: 'POST', body: JSON.stringify({ type: 'plus', productId: id, basePlanId, purchaseToken: transaction?.purchaseToken }) });
  return { success: true, plusActive: verified.plusActive === true, expiresAt: verified.expiresAt };
}

export async function buyStart(basePlanId, api) {
  if (!nativeAndroid()) throw new Error('O Start só pode ser comprado na aplicação Android.');
  const { id, plans } = PLAY_PRODUCTS.start;
  const plan = plans.find(p => p.id === basePlanId);
  if (!plan || !api) throw new Error('Plano Start inválido ou sessão não autenticada.');
  if (!billingReady) { const ready = await initPurchases(); if (!ready.ok) throw new Error('A Google Play Billing não está disponível neste dispositivo.'); }
  const { products = [] } = await NativePurchases.getProducts({ productIdentifiers: [id], productType: PURCHASE_TYPE.SUBS });
  // O ID do produto e o ID do plano-base são campos distintos no resultado do plugin.
  const matches = products.filter(p => p.identifier === basePlanId && p.planIdentifier === id);
  // Nunca cair silenciosamente no preço normal: o Start foi anunciado com a oferta de boas-vindas.
  const product = plan.offerId
    ? matches.find(p => p.offerId === plan.offerId && p.offerToken)
    : matches.find(p => !p.offerId) || matches[0];
  if (!product) throw new Error('O produto AquiPay Start (apay_start), plano start-monthly e oferta start-welcome-2, não foi devolvido pela Google Play. Confirma se os três IDs estão ativos e se a conta de teste é elegível.');
  if (plan.offerId && !product.offerToken) throw new Error('A Google Play não devolveu o token da oferta Start. Não será iniciada uma subscrição pelo preço normal.');
  const transaction = await NativePurchases.purchaseProduct({ productIdentifier: id, planIdentifier: product.identifier, ...(product.offerToken ? { offerToken: product.offerToken } : {}), productType: PURCHASE_TYPE.SUBS, quantity: 1, autoAcknowledgePurchases: false });
  const verified = await api('/api/billing/google/verify', { method: 'POST', body: JSON.stringify({ type: 'start', productId: id, basePlanId, purchaseToken: transaction?.purchaseToken }) });
  return { success: true, plusActive: verified.plusActive === true, expiresAt: verified.expiresAt };
}
export async function syncPlusSubscription(api) {
  if (!nativeAndroid() || !api) return { synced: false };
  const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.SUBS });
  const subscriptions = [
    { type: 'plus', product: PLAY_PRODUCTS.plus, ids: [PLAY_PRODUCTS.plus.id, ...PLAY_PRODUCTS.plus.legacyIds], basePlanId: 'monthly' },
    { type: 'start', product: PLAY_PRODUCTS.start, ids: [PLAY_PRODUCTS.start.id], basePlanId: 'start-monthly' },
  ];
  for (const item of subscriptions) {
    const found = (purchases || []).find(p => p?.purchaseToken && [p.productIdentifier, p.productId, p.planIdentifier].some(id => item.ids.includes(id)));
    if (!found) continue;
    const productId = [found.productIdentifier, found.productId, found.planIdentifier].find(id => item.ids.includes(id)) || item.product.id;
    await api('/api/billing/google/verify', { method: 'POST', body: JSON.stringify({ type: item.type, productId, basePlanId: item.basePlanId, purchaseToken: found.purchaseToken }) });
    return { synced: true, type: item.type };
  }
  return { synced: false };
}

export async function restorePurchases(api) {
  if (!nativeAndroid()) return { success: false, reason: 'android_only' };
  await NativePurchases.restorePurchases();
  const synced = api ? await syncPlusSubscription(api) : { synced: false };
  return { success: true, synced: synced.synced };
}
