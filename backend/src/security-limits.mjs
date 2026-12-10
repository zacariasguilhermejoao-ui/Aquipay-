// Rate limiting for authenticated user actions.
// Cloudflare's binding is approximate per location; D1 is the fallback if the binding is unavailable.
export async function consumeUserActionLimit(env, userId, options = {}) {
  const id = String(userId || '').trim();
  if (!id) return true;
  try {
    if (env.USER_ACTION_LIMITER) {
      const result = await env.USER_ACTION_LIMITER.limit({ key: id });
      return result?.success !== true;
    }
  } catch (error) {
    // Keep the application protected if the edge binding is temporarily unavailable.
    console.warn('Workers user rate limiter unavailable; using D1 fallback', error?.message || 'error');
  }
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const windowSeconds = 10;
  const key = 'user-action:' + id + ':' + Math.floor(now / (windowSeconds * 1000));
  const row = await env.DB.prepare(
    'INSERT INTO rate_limits(k,n,exp) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n'
  ).bind(key, now + windowSeconds * 2000).first();
  return Number(row?.n || 0) > 10;
}
