const ORIGIN = "https://aquipay.isabstudio.dev";
const API_SITEMAP = "https://api.aquipay.isabstudio.dev/api/public/sitemap";
const STATIC_PATHS = ["/", "/termos", "/privacidade", "/reembolso", "/cookies", "/conduta", "/seguranca", "/ajuda", "/sobre", "/termos.html", "/politica-conteudo.html", "/privacidade.html", "/eliminacao-conta.html", "/denuncias-moderacao.html", "/pagamentos-fora-plataforma.html", "/seguranca-infantil.html", "/delete-account.html"];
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
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap.xml" && request.method === "GET") return dynamicSitemap(env.ASSETS, request);
    return env.ASSETS.fetch(request);
  }
};
