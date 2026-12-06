const ORIGIN = "https://aquipay.isabstudio.dev";
const API_SITEMAP = "https://api.aquipay.isabstudio.dev/api/public/sitemap";
const STATIC_PATHS = ["/", "/termos", "/privacidade", "/reembolso", "/cookies", "/conduta", "/seguranca", "/ajuda", "/sobre"];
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
async function dynamicSitemap(assets, request, kind) {
  if (kind === "index") {
    return xmlResponse("<sitemapindex xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" +
      "<sitemap><loc>" + ORIGIN + "/sitemap-profiles.xml</loc></sitemap>" +
      "<sitemap><loc>" + ORIGIN + "/sitemap-posts.xml</loc></sitemap></sitemapindex>");
  }
  try {
    const response = await fetch(API_SITEMAP, { headers: { "accept": "application/json" }, cf: { cacheTtl: 300, cacheEverything: true } });
    if (!response.ok) throw new Error("Sitemap API unavailable");
    const data = await response.json();
    const entries = [];
    if (kind === "profiles") {
      for (const path of STATIC_PATHS) entries.push(urlEntry(path));
      for (const profile of (Array.isArray(data.profiles) ? data.profiles : [])) {
        if (profile && profile.id) entries.push(urlEntry("/?profile=" + encodeURIComponent(profile.id), profile.lastmod));
      }
    } else {
      for (const listing of (Array.isArray(data.listings) ? data.listings : [])) {
        if (listing && listing.id) entries.push(urlEntry("/?post=" + encodeURIComponent(listing.id), listing.lastmod));
      }
    }
    return xmlResponse("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" + entries.join("") + "</urlset>");
  } catch (error) {
    return assets.fetch(new Request(ORIGIN + "/sitemap.xml", request));
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/sitemap.xml" && request.method === "GET") return dynamicSitemap(env.ASSETS, request, "index");
    if (url.pathname === "/sitemap-profiles.xml" && request.method === "GET") return dynamicSitemap(env.ASSETS, request, "profiles");
    if (url.pathname === "/sitemap-posts.xml" && request.method === "GET") return dynamicSitemap(env.ASSETS, request, "posts");
    return env.ASSETS.fetch(request);
  }
};
