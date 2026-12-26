const H = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const out = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: H });
const err = (message, status = 400, code) => out({ error: message, ...(code ? { code } : {}) }, status);
const uid = () => crypto.randomUUID();
const clean = (v, n) => typeof v === "string" ? v.trim().slice(0, n) : "";
const angolaDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export async function createAuctionForListing(env, sellerId, listingId, auction) {
  if (!auction || auction.enabled !== true) return { ok: true, enabled: false };
  const startPriceMinor = Number(auction.startPriceMinor);
  const currency = clean(auction.currency, 3).toUpperCase();
  const durationDays = Number(auction.durationDays);
  if (!Number.isSafeInteger(startPriceMinor) || startPriceMinor <= 0 || !/^[A-Z]{3}$/.test(currency) || !Number.isSafeInteger(durationDays) || durationDays < 1 || !Number.isFinite(Date.now() + durationDays * 86400000) || Number.isNaN(new Date(Date.now() + durationDays * 86400000).getTime())) {
    return { ok: false, response: err("Dados do leilão inválidos. Confirma o valor, a moeda e a duração.", 400, "invalid_auction") };
  }
  const listing = await env.DB.prepare("SELECT id, kind, owner_id FROM listings WHERE id=? AND owner_id=? AND status='active'").bind(listingId, sellerId).first();
  if (!listing || listing.kind !== "product") return { ok: false, response: err("O leilão só pode ser criado numa venda de produto.", 400, "auction_requires_product") };
  const plan = await env.DB.prepare("SELECT product_id FROM user_subscriptions WHERE user_id=? AND status='active' AND expires_at>? LIMIT 1").bind(sellerId, new Date().toISOString()).first();
  const canLong = !!plan && /start|plus/i.test(String(plan.product_id || ""));
  if (durationDays > 2 && !canLong) return { ok: false, response: err("Leilões com mais de 2 dias estão disponíveis apenas nos planos Start e Plus.", 403, "auction_duration_plan_required") };
  const day = angolaDay();
  if (!canLong) {
    const earlierAuction = await env.DB.prepare("SELECT 1 FROM auctions WHERE seller_id=? AND created_day=? LIMIT 1").bind(sellerId, day).first();
    if (earlierAuction) return { ok: false, response: err("Já criaste um produto em leilão hoje no plano Free. Podes voltar amanhã ou ativar o Start/Plus.", 429, "auction_daily_limit") };
  }
  const startsAt = new Date().toISOString();
  const endsAt = new Date(Date.now() + durationDays * 86400000).toISOString();
  const freeDailyOwner = canLong ? null : sellerId;
  try {
    await env.DB.prepare("INSERT INTO auctions(listing_id,seller_id,start_price_minor,currency,starts_at,ends_at,created_day,free_daily_owner,status) VALUES(?,?,?,?,?,?,?,?, 'active')")
      .bind(listingId, sellerId, startPriceMinor, currency, startsAt, endsAt, day, freeDailyOwner).run();
  } catch (e) {
    const message = String(e?.message || "");
    if (/UNIQUE|constraint/i.test(message)) return { ok: false, response: err("Já criaste um produto em leilão hoje no plano Free. Podes voltar amanhã ou ativar o Start/Plus.", 429, "auction_daily_limit") };
    throw e;
  }
  return { ok: true, enabled: true, endsAt, currency, startPriceMinor, durationDays, canLong };
}

async function notifyAuctionClosed(env, listingId, sellerId, selectedBidId) {
  const now = new Date().toISOString();
  const winner = await env.DB.prepare("SELECT bidder_id FROM auction_bids WHERE id=? AND listing_id=?").bind(selectedBidId, listingId).first();
  if (!winner) return;
  const base = "auction-closed-" + listingId + "-";
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(base + winner.bidder_id, winner.bidder_id, "auction", "Foste escolhido no leilão", "O vendedor escolheu o teu lance. Entra em contacto para combinar o pagamento e a entrega.", JSON.stringify({ listingId, url: "/" }), now),
    env.DB.prepare("INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json,created_at) SELECT 'auction-closed-'||?||'-'||b.bidder_id,b.bidder_id,'auction','Leilão encerrado','O vendedor encerrou o leilão e escolheu outro licitante.',?,? FROM (SELECT DISTINCT bidder_id FROM auction_bids WHERE listing_id=? AND bidder_id<>?) b")
      .bind(listingId, JSON.stringify({ listingId, url: "/" }), now, listingId, winner.bidder_id),
    env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) VALUES(?,?,?,?,?,?,0,?)")
      .bind(base + winner.bidder_id, winner.bidder_id, "auction", "Foste escolhido no leilão", "O vendedor escolheu o teu lance. Entra em contacto para combinar o pagamento e a entrega.", JSON.stringify({ listingId, url: "/" }), now),
    env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) SELECT 'auction-closed-'||?||'-'||b.bidder_id,b.bidder_id,'auction','Leilão encerrado','O vendedor encerrou o leilão e escolheu outro licitante.',?,0,? FROM (SELECT DISTINCT bidder_id FROM auction_bids WHERE listing_id=? AND bidder_id<>?) b")
      .bind(base + "others", JSON.stringify({ listingId, url: "/" }), now, listingId, winner.bidder_id)
  ]);
  try { await env.PUSH?.get(env.PUSH.idFromName("main")).fetch("https://push/kick"); } catch (e) { console.error("auction push kick", e?.message); }
}

export async function closeExpiredAuctions(env) {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json,created_at) SELECT 'auction-expired-'||a.listing_id,a.seller_id,'auction','Leilão terminado','O tempo terminou. Revê os lances e escolhe com quem queres concluir a venda.',json_object('listingId',a.listing_id,'url','/'),? FROM auctions a WHERE a.status='active' AND a.ends_at<=?")
      .bind(now, now),
    env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) SELECT 'auction-expired-'||a.listing_id,a.seller_id,'auction','Leilão terminado','O tempo terminou. Revê os lances e escolhe com quem queres concluir a venda.',json_object('listingId',a.listing_id,'url','/'),0,? FROM auctions a WHERE a.status='active' AND a.ends_at<=? AND (EXISTS(SELECT 1 FROM fcm_tokens f WHERE f.user_id=a.seller_id) OR EXISTS(SELECT 1 FROM push_subscriptions p WHERE p.user_id=a.seller_id))")
      .bind(now, now),
    env.DB.prepare("UPDATE auctions SET status='awaiting_choice' WHERE status='active' AND ends_at<=?").bind(now)
  ]);
}

export async function handleAuctionRequest(req, env, me) {
  if (new URL(req.url).pathname === '/api/my-hidden' && me) {
    const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS user_hidden (user_id TEXT NOT NULL, item_key TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY (user_id, item_key))').run();
    if (req.method === 'GET') return json({ items: (await env.DB.prepare('SELECT item_key,state FROM user_hidden WHERE user_id=?').bind(me.id).all()).results || [] });
    if (req.method === 'POST') {
      const b = await req.json().catch(() => ({})), key = String(b.key || ''), state = String(b.state || '');
      if (!/^[cl]:[\w-]{1,80}$/.test(key) || !['', 'archived', 'deleted'].includes(state)) return json({ error: 'Pedido inválido.' }, 400);
      if (state) await env.DB.prepare('INSERT INTO user_hidden (user_id,item_key,state) VALUES (?,?,?) ON CONFLICT(user_id,item_key) DO UPDATE SET state=excluded.state').bind(me.id, key, state).run();
      else await env.DB.prepare('DELETE FROM user_hidden WHERE user_id=? AND item_key=?').bind(me.id, key).run();
      return json({ ok: true });
    }
  }
  if (req.method === 'GET' && new URL(req.url).pathname === '/api/my-bids' && me) {
    const r = await env.DB.prepare('SELECT l.id listing_id,l.title,a.status,a.ends_at,a.selected_bid_id,b.id bid_id,b.amount_minor,b.currency,b.created_at,(SELECT MAX(x.amount_minor) FROM auction_bids x WHERE x.listing_id=a.listing_id) highest FROM auction_bids b JOIN auctions a ON a.listing_id=b.listing_id JOIN listings l ON l.id=a.listing_id WHERE b.bidder_id=? AND b.amount_minor=(SELECT MAX(y.amount_minor) FROM auction_bids y WHERE y.listing_id=b.listing_id AND y.bidder_id=b.bidder_id) ORDER BY b.created_at DESC LIMIT 50').bind(me.id).all();
    return new Response(JSON.stringify({ bids: r.results || [] }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
  }
  const url = new URL(req.url), path = url.pathname, method = req.method;
  const match = path.match(/^\/api\/auctions\/([\w-]+)(?:\/(bids|choose))?$/);
  if (!match) return null;
  const listingId = match[1], action = match[2] || "";
  const auction = await env.DB.prepare("SELECT a.*,l.title,l.status listing_status,u.name seller_name FROM auctions a JOIN listings l ON l.id=a.listing_id JOIN users u ON u.id=a.seller_id WHERE a.listing_id=? AND l.status IN ('active','closed') AND u.status='active' AND NOT EXISTS(SELECT 1 FROM blocks bl WHERE (bl.blocker_id=? AND bl.blocked_id=a.seller_id) OR (bl.blocker_id=a.seller_id AND bl.blocked_id=?))").bind(listingId, me.id, me.id).first();
  if (!auction) return err("Leilão não encontrado ou indisponível.", 404);
  const isSeller = auction.seller_id === me.id;
  if (method === "GET" && !action) {
    const rows = await env.DB.prepare("SELECT b.id,b.bidder_id,b.amount_minor,b.currency,b.created_at,b.hide_name,u.name bidder_name FROM auction_bids b JOIN users u ON u.id=b.bidder_id WHERE b.listing_id=? ORDER BY b.amount_minor DESC,b.created_at ASC").bind(listingId).all();
    const bids = (rows.results || []).map(b => ({
      bidId: isSeller ? b.id : null,
      amountMinor: Number(b.amount_minor),
      currency: b.currency,
      createdAt: b.created_at,
      isMine: b.bidder_id === me.id,
      bidderName: isSeller ? b.bidder_name : (Number(b.hide_name) === 1 ? null : b.bidder_name)
    }));
    const highest = Number((rows.results || []).reduce((v, b) => Math.max(v, Number(b.amount_minor)), Number(auction.start_price_minor)) || auction.start_price_minor);
    return out({ auction: { listingId, title: auction.title, startPriceMinor: Number(auction.start_price_minor), currency: auction.currency, endsAt: auction.ends_at, status: auction.status, isSeller, highestBidMinor: highest, myHighestMinor: (rows.results || []).filter(b => b.bidder_id === me.id).reduce((v, b) => Math.max(v, Number(b.amount_minor)), 0) || null, bidCount: bids.length, selectedBidId: isSeller ? auction.selected_bid_id : null }, bids });
  }
  if (method === "POST" && action === "bids") {
    const body = await req.json();
    const amountMinor = Number(body.amountMinor);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || typeof body.hideName !== "boolean") return err("Indica um lance válido e escolhe a opção de privacidade.", 400);
    if (isSeller) return err("Não podes dar lances no teu próprio leilão.", 403, "seller_cannot_bid");
    const now = new Date().toISOString();
    if (auction.status !== "active" || auction.ends_at <= now) {
      if (auction.status === "active") await env.DB.prepare("UPDATE auctions SET status='awaiting_choice' WHERE listing_id=? AND status='active' AND ends_at<=?").bind(listingId, now).run();
      return err("O tempo do leilão terminou. Aguarda a escolha do vendedor.", 409, "auction_ended");
    }
    const sameBid = await env.DB.prepare("SELECT id FROM auction_bids WHERE listing_id=? AND bidder_id=? AND amount_minor=? AND created_at>=? LIMIT 1").bind(listingId, me.id, amountMinor, new Date(Date.now() - 15000).toISOString()).first();
    if (sameBid) return out({ ok: true, bidId: sameBid.id, amountMinor, replayed: true }, 200);
    const bidId = uid();
    const result = await env.DB.prepare("INSERT INTO auction_bids(id,listing_id,bidder_id,amount_minor,currency,hide_name) SELECT ?,a.listing_id,?,?,a.currency,? FROM auctions a WHERE a.listing_id=? AND a.status='active' AND a.ends_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND a.seller_id<>? AND ?>COALESCE((SELECT MAX(b.amount_minor) FROM auction_bids b WHERE b.listing_id=a.listing_id),a.start_price_minor)")
      .bind(bidId, me.id, amountMinor, body.hideName ? 1 : 0, listingId, me.id, amountMinor).run();
    if (Number(result?.meta?.changes || 0) !== 1) {
      const latest = await env.DB.prepare("SELECT status,ends_at FROM auctions WHERE listing_id=?").bind(listingId).first();
      if (!latest || latest.status !== "active" || latest.ends_at <= new Date().toISOString()) return err("O tempo do leilão terminou. Aguarda a escolha do vendedor.", 409, "auction_ended");
      const money = (minor) => { const n = Number(minor || 0) / 100; return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + n.toFixed(2).slice(-2) + " " + auction.currency; };
      const top = await env.DB.prepare("SELECT COALESCE(MAX(amount_minor),?) highest, (SELECT MAX(amount_minor) FROM auction_bids WHERE listing_id=? AND bidder_id=?) mine FROM auction_bids WHERE listing_id=?").bind(auction.start_price_minor, listingId, me.id, listingId).first();
      if (top?.mine != null && amountMinor <= Number(top.mine)) return err("Já deste um lance de " + money(top.mine) + ". Para licitar outra vez, oferece mais do que o maior lance atual (" + money(top.highest) + ").", 409, "bid_not_high_enough");
      return err("O teu lance tem de ser superior ao maior lance atual (" + money(top?.highest ?? auction.start_price_minor) + ").", 409, "bid_not_high_enough");
    }
    return out({ ok: true, bidId, amountMinor, createdAt: now }, 201);
  }
  if (method === "POST" && action === "choose") {
    if (!isSeller) return err("Só o vendedor pode escolher o vencedor.", 403);
    const body = await req.json(), bidId = clean(body.bidId, 80);
    if (!bidId) return err("Seleciona um lance válido.");
    const bid = await env.DB.prepare("SELECT id FROM auction_bids WHERE id=? AND listing_id=?").bind(bidId, listingId).first();
    if (!bid) return err("Esse lance não pertence a este leilão.", 404);
    const now = new Date().toISOString();
    const updated = await env.DB.prepare("UPDATE auctions SET status='closed',selected_bid_id=?,closed_at=? WHERE listing_id=? AND seller_id=? AND status IN ('active','awaiting_choice')").bind(bidId, now, listingId, me.id).run();
    if (Number(updated?.meta?.changes || 0) !== 1) return err("Este leilão já foi encerrado.", 409);
    await notifyAuctionClosed(env, listingId, me.id, bidId);
    return out({ ok: true, status: "closed" });
  }
  return err("Método não permitido.", 405);
}
