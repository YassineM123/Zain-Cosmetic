// Runs after `vite build`. For every indexable route it writes a static HTML file whose <head>
// already holds the page's title, description, social preview and structured data, so Google,
// Facebook, Instagram and WhatsApp read them without running JavaScript. Also writes
// sitemap.xml and robots.txt. Rebuild after catalogue changes so prices and products stay current.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBrand } from "../src/brand.js";
import { loadCatalog } from "../src/commerce.js";
import { articles as journal } from "../src/articles.js";
import { cleanOrigin, seoFor, renderHead, renderSnapshot, sitemapRoutes, sitemapXml } from "../src/seo.js";

const block = /<!--seo-->[\s\S]*?<!--\/seo-->/, root = '<div id="root"></div>';

export async function prerender({ dist, env = {}, request, log = console.log, articles = journal }) {
  const origin = cleanOrigin(env.VITE_SITE_URL), brand = createBrand(env);
  // 200.html keeps the neutral page: hosts must serve it for addresses that have no file of their own.
  const shell = path.join(dist, "200.html");
  if (!existsSync(shell)) await copyFile(path.join(dist, "index.html"), shell);
  const template = await readFile(shell, "utf8");
  if (!block.test(template) || !template.includes(root)) throw new Error("index.html lost its <!--seo--> block or its #root element.");

  let products = [];
  try { products = await loadCatalog(request); }
  catch (error) { log("SEO WARNING: catalogue unreachable (" + error.message + "). Only the fixed pages were prerendered; product and category pages are missing."); }

  let written = 0;
  for (const route of sitemapRoutes(products, articles)) {
    // Slugs come from the API and become file names: accept plain ones only.
    if (!/^(\/[\w-]+)*\/?$/.test(route)) { log("SEO WARNING: skipped " + route + " (unsupported characters in the address)."); continue; }
    const meta = seoFor(route, { brand, products, articles, origin });
    const file = path.join(dist, route === "/" ? "index.html" : route.slice(1) + ".html");
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, template.replace(block, () => renderHead(meta)).replace(root, () => root + renderSnapshot(meta)));
    written++;
  }
  if (origin) await writeFile(path.join(dist, "sitemap.xml"), sitemapXml(origin, products, articles));
  else log("SEO WARNING: VITE_SITE_URL is not set. No sitemap.xml and no canonical links were written; set it to the public https:// address before a production build.");
  await writeFile(path.join(dist, "robots.txt"), "User-agent: *\nAllow: /\n" + (origin ? "Sitemap: " + origin + "/sitemap.xml\n" : ""));
  log("SEO: " + written + " pages prerendered (" + products.length + " products)" + (origin ? ", sitemap.xml written for " + origin : "") + ".");
  return { written, products: products.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadEnv } = await import("vite");
  const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const env = loadEnv("production", project, "VITE_");
  const api = env.VITE_SALEOR_API_URL || "http://localhost:8000/graphql/", channel = env.VITE_SALEOR_CHANNEL || "default-channel";
  const request = async (query, variables) => {
    const response = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables: { ...variables, channel } }), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    if (data.errors?.length || !data.data) throw new Error("GraphQL error");
    return data.data;
  };
  await prerender({ dist: path.join(project, "dist"), env, request });
}
