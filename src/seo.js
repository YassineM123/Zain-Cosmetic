// SEO metadata for every storefront route. Everything except applyHead is pure: the browser
// applies the result to <head>, and seo/prerender.js writes the same result into static HTML.
const env = import.meta.env || {};

export function cleanOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    return ["https:", "http:"].includes(url.protocol) ? url.origin : "";
  } catch { return ""; }
}
// Public address of the shop (https://…). Canonical links, the sitemap and social previews need it.
export const siteUrl = cleanOrigin(env.VITE_SITE_URL);

const defaultImage = "/assets/hero-zain.jpg";
const delivery = "Livraison partout en Tunisie, paiement à la livraison.";
// Routes that never change; categories and products are added from the catalogue.
const staticRoutes = ["/", "/shop/categories/all", "/beauty-assistant", "/about", "/blog", "/contact", "/terms-conditions", "/refund-policy"];

// Tunisian shoppers write and search prices as "20 DT"; structured data keeps the ISO code TND.
const dt = amount => (Number.isInteger(amount) ? String(amount) : amount.toFixed(3).replace(".", ",")) + " DT";
function clip(text, max = 160) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[\s,;:.(–—-]+$/, "") + "…";
}
const lowest = products => products.length ? Math.min(...products.map(p => Math.min(...p.variants.map(v => v.price)))) : null;
const from = amount => (amount == null ? "" : " dès " + dt(amount));
const categoriesOf = products => [...new Map(products.filter(p => p.category).map(p => [p.category, p.label]))];

export function cleanPath(path) {
  try { return decodeURI(String(path).split(/[?#]/)[0].replace(/\/+$/, "") || "/"); } catch { return null; }
}

export function seoFor(path, { brand, products = [], articles = [], origin = "", ready = true } = {}) {
  const abs = route => origin + encodeURI(route);
  const absImage = url => (/^https?:/.test(url) ? url : url.startsWith("/") ? origin + url : "");
  const page = (route, title, description, extra = {}) => ({
    path: route, canonical: origin ? abs(route) : "", site: brand.name, type: "website", robots: "",
    title: title.includes(brand.name) ? title : title + " | " + brand.name,
    heading: title, description: clip(description), image: absImage(defaultImage), links: [], jsonLd: [], ...extra,
  });
  // Private, empty or unknown pages stay out of Google but keep passing their links on.
  const hidden = (route, title) => page(route, title, brand.description, { canonical: "", robots: "noindex, follow" });
  // While the catalogue loads the route may still turn out to be valid: no robots tag yet.
  const pending = route => page(route, brand.seoTitle, brand.seoDescription, { canonical: "" });
  const crumbs = items => ({
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: items.map(([name, route], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(route) })),
  });
  const itemList = list => ({
    "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: list.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: abs("/shop/" + p.slug) })),
  });
  const productLinks = list => list.map(p => ["/shop/" + p.slug, p.name]);
  const categoryLinks = categoriesOf(products).map(([slug, label]) => ["/shop/categories/" + slug, label]);
  // Links are [address, label]; breadcrumb steps are [label, address].
  const shop = ["/shop/categories/all", "Boutique"], home = ["Accueil", "/"], shopStep = ["Boutique", "/shop/categories/all"];

  const clean = cleanPath(path);
  if (clean === null) return hidden("/", "Page introuvable");
  if (clean === "/") {
    const price = lowest(products);
    return page("/", brand.seoTitle, brand.seoDescription + (price == null ? "" : " Dès " + dt(price) + "."), {
      links: [shop, ...categoryLinks, ["/about", "À propos"], ["/contact", "Contact"]],
      jsonLd: [{
        "@context": "https://schema.org", "@type": "OnlineStore", name: brand.name, url: abs("/"),
        description: brand.seoDescription, image: absImage(defaultImage),
        areaServed: { "@type": "Country", name: "Tunisie" },
        sameAs: [brand.instagram, brand.facebook, brand.tiktok].filter(Boolean),
      }, { "@context": "https://schema.org", "@type": "WebSite", name: brand.name, url: abs("/"), inLanguage: "fr-TN" }],
    });
  }
  if (clean === "/shop" || clean === "/shop/categories/all") {
    const price = lowest(products);
    return page("/shop/categories/all", "Boutique : tous nos produits" + from(price) + " en Tunisie",
      (products.length ? products.length + " produits " + brand.name + from(price) : "Tous les produits " + brand.name) + ". " + delivery, {
        heading: "Nos produits", links: [...categoryLinks, ...productLinks(products)],
        jsonLd: [crumbs([home, shopStep]), ...(products.length ? [itemList(products)] : [])],
      });
  }
  const category = clean.match(/^\/shop\/categories\/(.+)$/);
  if (category) {
    const list = products.filter(p => p.category === category[1]);
    if (!list.length) return ready ? hidden(clean, "Nos produits") : pending(clean);
    const { label, categorySeo = {} } = list[0], price = lowest(list);
    return page(clean, categorySeo.title || label + " : prix en Tunisie" + from(price),
      categorySeo.description || list.length + " produit" + (list.length === 1 ? "" : "s") + " " + label + " chez " + brand.name + from(price) + ". " + delivery, {
        heading: label, links: [shop, ...productLinks(list)],
        jsonLd: [crumbs([home, shopStep, [label, clean]]), itemList(list)],
      });
  }
  const productSlug = clean.match(/^\/shop\/(.+)$/);
  if (productSlug) {
    const p = products.find(x => x.slug === productSlug[1]);
    if (!p) return ready ? hidden(clean, "Page introuvable") : pending(clean);
    const prices = p.variants.map(v => v.price), low = Math.min(...prices), high = Math.max(...prices);
    const images = p.images.filter(url => /^https?:/.test(url));
    const available = "https://schema.org/" + (p.variants.some(v => v.limit > 0) ? "InStock" : "OutOfStock");
    const offer = { priceCurrency: "TND", availability: available, itemCondition: "https://schema.org/NewCondition", url: abs(clean) };
    const trail = [home, shopStep, ...(p.category ? [[p.label, "/shop/categories/" + p.category]] : []), [p.name, clean]];
    return page(clean, p.seo?.title || p.name + " : prix en Tunisie",
      p.seo?.description || (p.variants.length > 1 ? "Dès " + dt(low) + " (" + p.variants.map(v => v.name).join(", ") + ")" : dt(low)) + ". " + delivery + " " + p.desc, {
        heading: p.name, type: "product", image: images[0] || absImage(defaultImage), price: low, links: trail.slice(1, -1).map(([label, route]) => [route, label]),
        jsonLd: [{
          "@context": "https://schema.org", "@type": "Product", name: p.name, url: abs(clean), category: p.label,
          ...(p.desc ? { description: clip(p.desc, 500) } : {}), ...(images.length ? { image: images } : {}),
          // The seller's own brand: an "inspired by" perfume is never the product of the brand it evokes.
          brand: { "@type": "Brand", name: brand.name },
          offers: p.variants.length > 1
            ? { "@type": "AggregateOffer", lowPrice: low, highPrice: high, offerCount: p.variants.length, ...offer }
            : { "@type": "Offer", price: low, ...offer },
        }, crumbs(trail)],
      });
  }
  const article = clean.match(/^\/blog\/(.+)$/);
  if (article) {
    const a = articles.find(x => x.slug === article[1]);
    if (!a) return hidden(clean, "Page introuvable");
    const organization = { "@type": "Organization", name: brand.name };
    return page(clean, a.title, a.summary, {
      type: "article", image: absImage(a.image), links: [["/blog", "Journal"], shop],
      jsonLd: [{
        "@context": "https://schema.org", "@type": "BlogPosting", headline: a.title, description: a.summary, url: abs(clean),
        image: absImage(a.image), datePublished: a.published, inLanguage: "fr-TN", author: organization, publisher: organization,
      }, crumbs([home, ["Journal", "/blog"], [a.title, clean]])],
    });
  }
  const simple = {
    "/about": ["À propos de " + brand.name, "Une vision tunisienne de la beauté : personnelle, élégante et accessible. Découvrez l'histoire et les engagements de " + brand.name + "."],
    "/blog": ["Journal : conseils beauté et inspirations", "Conseils beauté, routines et inspirations par " + brand.name + "."],
    "/contact": ["Contact et service client", "Une question sur un produit, une commande ou une livraison en Tunisie ? Contactez l'équipe " + brand.name + "."],
    "/beauty-assistant": ["Assistant beauté : trouvez vos produits selon votre budget", "Indiquez vos préférences et votre budget : l'assistant " + brand.name + " vous propose les produits disponibles qui vous correspondent."],
    "/terms-conditions": ["Conditions générales de vente", "Commandes, prix en dinars tunisiens, livraison et service client : les conditions d'achat chez " + brand.name + "."],
    "/refund-policy": ["Retours et remboursements", "Retour possible dans les 7 jours suivant la réception pour un produit non ouvert. Conditions et démarche chez " + brand.name + "."],
  }[clean];
  const articleLinks = clean === "/blog" ? articles.map(a => ["/blog/" + a.slug, a.title]) : [];
  if (simple) return page(clean, simple[0], simple[1], { links: [shop, ...articleLinks], jsonLd: [crumbs([home, [simple[0], clean]])] });
  const privatePage = { "/checkout": "Finaliser la commande", "/favorites": "Mes favoris" }[clean] || (clean.startsWith("/account") ? "Mon compte" : "");
  return hidden(clean, privatePage || "Page introuvable");
}

export function headTags(meta) {
  const tags = [["meta", { name: "description", content: meta.description }]];
  if (meta.robots) tags.push(["meta", { name: "robots", content: meta.robots }]);
  if (meta.canonical) tags.push(["link", { rel: "canonical", href: meta.canonical }]);
  const social = {
    "og:type": meta.type, "og:site_name": meta.site, "og:locale": "fr_TN", "og:title": meta.title,
    "og:description": meta.description, "og:url": meta.canonical, "og:image": meta.image,
    "product:price:amount": meta.price == null ? "" : String(meta.price), "product:price:currency": meta.price == null ? "" : "TND",
  };
  for (const [property, content] of Object.entries(social)) if (content) tags.push(["meta", { property, content }]);
  tags.push(["meta", { name: "twitter:card", content: meta.image ? "summary_large_image" : "summary" }]);
  for (const data of meta.jsonLd) tags.push(["script", { type: "application/ld+json" }, JSON.stringify(data).replace(/</g, "\\u003c")]);
  return tags;
}

const escapeHtml = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Every tag carries data-seo so the browser can replace the prerendered set on navigation.
export function renderHead(meta) {
  return "<title>" + escapeHtml(meta.title) + "</title>" + headTags(meta).map(([tag, attrs, text]) => {
    const open = "<" + tag + Object.entries(attrs).map(([k, v]) => " " + k + '="' + escapeHtml(v) + '"').join("") + " data-seo";
    return tag === "script" ? open + ">" + text + "</script>" : open + " />";
  }).join("");
}
// Readable summary and real links for visitors and crawlers that do not run JavaScript.
export function renderSnapshot(meta) {
  const links = meta.links.map(([href, label]) => '<li><a href="' + escapeHtml(encodeURI(href)) + '">' + escapeHtml(label) + "</a></li>").join("");
  return "<noscript><h1>" + escapeHtml(meta.heading) + "</h1><p>" + escapeHtml(meta.description) + "</p>" + (links ? "<ul>" + links + "</ul>" : "") + "</noscript>";
}
export function applyHead(meta, doc = document) {
  doc.title = meta.title;
  doc.head.querySelectorAll("[data-seo]").forEach(node => node.remove());
  for (const [tag, attrs, text] of headTags(meta)) {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text) node.textContent = text;
    node.setAttribute("data-seo", "");
    doc.head.append(node);
  }
}

export function sitemapRoutes(products = [], articles = []) {
  return [...staticRoutes, ...categoriesOf(products).map(([slug]) => "/shop/categories/" + slug), ...products.map(p => "/shop/" + p.slug), ...articles.map(a => "/blog/" + a.slug)];
}
export function sitemapXml(origin, products = [], articles = []) {
  const updated = new Map([...products.map(p => ["/shop/" + p.slug, /^\d{4}-\d{2}-\d{2}/.exec(p.updatedAt || "")?.[0]]), ...articles.map(a => ["/blog/" + a.slug, a.published])]);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + sitemapRoutes(products, articles).map(route =>
    "  <url><loc>" + escapeHtml(origin + encodeURI(route)) + "</loc>" + (updated.get(route) ? "<lastmod>" + updated.get(route) + "</lastmod>" : "") + "</url>\n").join("") + "</urlset>\n";
}
