const ORIGIN = "https://aquipay.isabstudio.dev";
const API_SITEMAP = "https://api.aquipay.isabstudio.dev/api/public/sitemap";
const STATIC_PATHS = [
  "/", "/termos", "/privacidade", "/reembolso", "/cookies",
  "/conduta", "/seguranca", "/ajuda", "/sobre"
];
function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function urlEntry(path, lastmod) {
  const date = lastmod && !Number.isNaN(Date.parse(lastmod))
    ? "<lastmod>" + new Date(lastmod).toISOString().slice(0, 10) + "</lastmod>" : "";
  return "<url><loc>" + xmlEscape(ORIGIN + path) + "</loc>" + date + "</url>";
}
async function dynamicSitemap(assets, request) {
  try {
    const response = await fetch(API_SITEMAP, {
      headers: { "accept": "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) throw new Error("Sitemap API unavailable");
    const data = await response.json();
    const entries = STATIC_PATHS.map(path => urlEntry(path));
    for (const profile of (Array.isArray(data.profiles) ? data.profiles : [])) {
      if (profile && profile.id) entries.push(urlEntry("/?profile=" + encodeURIComponent(profile.id), profile.lastmod));
    }
    for (const listing of (Array.isArray(data.listings) ? data.listings : [])) {
      if (listing && listing.id) entries.push(urlEntry("/?post=" + encodeURIComponent(listing.id), listing.lastmod));
    }
    const body = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      entries.join("") + "</urlset>";
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=300, s-maxage=900",
        "x-content-type-options": "nosniff"
      }
    });
  } catch (error) {
    return assets.fetch(request);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap.xml" && request.method === "GET") {
      return dynamicSitemap(env.ASSETS, request);
    }
    return env.ASSETS.fetch(request);
  }
};
