const ORIGIN = "https://aquipay.isabstudio.dev";
const API_SITEMAP = "https://api.aquipay.isabstudio.dev/api/public/sitemap";
const STATIC_PATHS = ["/", "/termos", "/privacidade", "/reembolso", "/cookies", "/conduta", "/seguranca", "/ajuda", "/sobre", "/politica-conteudo", "/eliminacao-conta", "/denuncias-moderacao", "/pagamentos-fora-plataforma", "/seguranca-infantil", "/delete-account"];
function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function lastmod(value) {
  return value && !Number.isNaN(Date.parse(value)) ? "<lastmod>" + new Date(value).toISOString().slice(0, 10) + "</lastmod>" : "";
}
function urlEntry(path, date) {
  return "<url><loc>" + xmlEscape(ORIGIN + path) + "</loc>" + lastmod(date) + "</url>";
}
function xmlResponse(body) {
  return new Response('<?xml version="1.0" encoding="UTF-8"?>' + body, {
    status: 200,
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=900", "x-content-type-options": "nosniff" }
  });
}
async function dynamicSitemap(assets, request) {
  try {
    const response = await fetch(API_SITEMAP, { headers: { "accept": "application/json" }, cf: { cacheTtl: 300, cacheEverything: true } });
    if (!response.ok) throw new Error("Sitemap API unavailable");
    const data = await response.json();
    const entries = STATIC_PATHS.map(path => urlEntry(path));
    for (const item of (Array.isArray(data.items) ? data.items : [])) {
      if (!item || !item.id) continue;
      const path = item.type === "profile"
        ? "/?profile=" + encodeURIComponent(item.id)
        : item.type === "post"
          ? "/?post=" + encodeURIComponent(item.id)
          : null;
      if (path && entries.length < 50000) entries.push(urlEntry(path, item.lastmod));
    }
    return xmlResponse("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" + entries.join("") + "</urlset>");
  } catch (error) {
    // Mantém um sitemap público válido mesmo quando a API estiver temporariamente indisponível.
    const fallbackEntries = STATIC_PATHS.map(path => urlEntry(path));
    return xmlResponse("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" + fallbackEntries.join("") + "</urlset>");
  }
}
const OTA_APP_ID = "com.aquipay.isabstudio";
const otaJson = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" } });
const otaNoUpdate = (why) => otaJson({ message: "No new version available: " + why, error: "no_new_version_available" });
function otaBucket(deviceId) {
  // Número fixo entre 0 e 99 para cada telemóvel (mesmo telemóvel, mesmo resultado).
  let h = 2166136261;
  const text = String(deviceId || "");
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h % 100;
}
async function otaUpdate(request, env, url) {
  let manifest = null;
  try {
    const res = await env.ASSETS.fetch(new Request(url.origin + "/ota/manifest.json"));
    if (res.ok) manifest = await res.json();
  } catch (error) { manifest = null; }
  if (request.method === "GET") return otaJson(manifest ? { version: manifest.version, enabled: manifest.enabled, rollout: manifest.rollout } : { version: null });
  if (!manifest || manifest.enabled === false || !manifest.file || !manifest.checksum) return otaNoUpdate("paused");
  let body = {};
  try { body = await request.json(); } catch (error) { body = {}; }
  if (body.app_id && body.app_id !== OTA_APP_ID) return otaNoUpdate("other app");
  // Só envia a atualização a quem já tem a versão da Play compatível.
  if (!(Number(body.version_code) >= Number(manifest.minNativeVersionCode || 0))) return otaNoUpdate("native version too old");
  if (body.version_name && body.version_name === manifest.version) return otaNoUpdate("already up to date");
  if (!(otaBucket(body.device_id) < Number(manifest.rollout))) return otaNoUpdate("not in rollout yet");
  return otaJson({ version: manifest.version, url: url.origin + "/ota/" + manifest.file, checksum: manifest.checksum });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/index.html") {
      // Endereço limpo: /index.html passa sempre a / (mantém os parâmetros, ex.: ?post=).
      url.pathname = "/";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/ota/update" && (request.method === "POST" || request.method === "GET")) return otaUpdate(request, env, url);
    if (url.pathname === "/sitemap.xml" && request.method === "GET") return dynamicSitemap(env.ASSETS, request);
    if (url.pathname === "/" && !url.search && request.method === "GET" && (request.headers.get("accept") || "").includes("text/html")) {
      // Tela de entrada só para o navegador (a app Android carrega os ficheiros locais e nunca passa por aqui).
      try {
        const page = await env.ASSETS.fetch(new Request(url.origin + "/entrada"));
        if (page.ok) {
          const headers = new Headers(page.headers);
          headers.set("cache-control", "no-cache");
          return new Response(page.body, { status: 200, headers });
        }
      } catch (error) { /* segue para a app normal */ }
    }
    return env.ASSETS.fetch(request);
  }
};
