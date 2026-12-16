const env = import.meta.env || {};
export const channel = env.VITE_SALEOR_CHANNEL || "default-channel";
const endpoint = env.VITE_SALEOR_API_URL || "http://localhost:8000/graphql/";

export class CommerceError extends Error {}
export async function graphql(query, variables = {}, signal, token) {
  let response, data;
  const timeout = AbortSignal.timeout(15000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", ...(token ? {Authorization: "Bearer "+token} : {}) },
      body: JSON.stringify({ query, variables }), signal: requestSignal,
      credentials: "omit", redirect: "error",
    });
    if (!response.ok) throw new Error("HTTP error");
    data = await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Le serveur de la boutique est indisponible. Réessayez plus tard.");
  }
  if (data.errors?.length || !data.data) {
    throw new Error("La boutique n'a pas pu traiter cette demande. Réessayez plus tard.");
  }
  return data.data;
}

const placeholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='400' height='400' fill='%23f1eee7'/%3E%3C/svg%3E";
function imageUrl(value) {
  if (!value) return placeholder;
  try {
    const url = new URL(value, endpoint);
    return ["https:", "http:"].includes(url.protocol) ? url.href : placeholder;
  } catch { return placeholder; }
}

function descriptionText(value) {
  if (!value) return "";
  try {
    const parsed = JSON.parse(value);
    return (parsed.blocks || []).map(block => {
      const content = block.data?.text;
      return typeof content === "string" ? content.replace(/<[^>]*>/g, "") : "";
    }).filter(Boolean).join(" ");
  } catch { return value.replace(/<[^>]*>/g, ""); }
}

function tnd(money) {
  if (money?.currency !== "TND" || typeof money.amount !== "number" || !Number.isFinite(money.amount) || money.amount < 0) {
    throw new CommerceError("Le prix de cette commande n'est pas disponible en TND.");
  }
  return money.amount;
}

export function normalizeProduct(node) {
  const variants = (node.variants || []).flatMap(v => {
    const price = v.pricing?.price?.gross;
    if (price?.currency !== "TND" || typeof price.amount !== "number" || !Number.isFinite(price.amount) || price.amount < 0) return [];
    const stock = v.trackInventory ? Math.max(0, Number.isInteger(v.quantityAvailable) ? v.quantityAvailable : 0) : 99;
    const limit = Math.min(stock, v.quantityLimitPerCustomer ?? 99, 99);
    return [{ id: v.id, name: v.name, price: price.amount, limit: node.isAvailable ? Math.max(0, limit) : 0 }];
  });
  if (!variants.length) return null;
  const preferred = variants.find(v => v.id === node.defaultVariant?.id && v.limit > 0)
    || variants.find(v => v.limit > 0) || variants[0];
  const image = imageUrl(node.thumbnail?.url);
  const gallery = (node.media || []).filter(m => m.type === "IMAGE" && m.url).map(m => imageUrl(m.url));
  return {
    slug: node.slug, name: node.name,
    category: node.category?.slug || "", label: node.category?.name || "Produits",
    image, images: gallery.length ? gallery : [image], desc: descriptionText(node.description),
    variants, variantId: preferred.id, price: preferred.price, limit: preferred.limit,
    // Optional texts typed in the dashboard "SEO" boxes; src/seo.js falls back to generated ones.
    seo: { title: node.seoTitle || "", description: node.seoDescription || "" },
    categorySeo: { title: node.category?.seoTitle || "", description: node.category?.seoDescription || "" },
    updatedAt: node.updatedAt || "",
  };
}

export async function loadCatalog(request = graphql, signal) {
  const query = `query StorefrontCatalog($channel: String!, $after: String) {
    products(first: 20, after: $after, channel: $channel) {
      pageInfo { hasNextPage endCursor }
      edges { node {
        id slug name description isAvailable seoTitle seoDescription updatedAt
        category { slug name seoTitle seoDescription }
        thumbnail(size: 512) { url }
        media { url(size: 1024) type }
        defaultVariant { id }
        variants { id name trackInventory quantityAvailable quantityLimitPerCustomer
          pricing { price { gross { amount currency } } }
        }
      } }
    }
  }`;
  const products = [], cursors = new Set();
  let after = null, pages = 0;
  do {
    if (++pages > 250) throw new CommerceError("Le catalogue dépasse la limite de chargement.");
    const data = await request(query, { channel, after }, signal);
    const page = data.products;
    if (!Array.isArray(page?.edges) || !page.pageInfo) throw new CommerceError("Le catalogue est indisponible.");
    for (const edge of page.edges) {
      const product = normalizeProduct(edge.node);
      if (product) products.push(product);
    }
    if (!page.pageInfo.hasNextPage) break;
    after = page.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw new CommerceError("Le catalogue est incomplet.");
    cursors.add(after);
  } while (true);
  return products;
}

export function readCart(storage) {
  try {
    const entries = JSON.parse(storage.getItem("zain-cart") || "[]");
    if (!Array.isArray(entries)) return [];
    return entries.filter(x => x && typeof x.slug === "string" && Number.isSafeInteger(x.qty) && x.qty > 0)
      .map(({ slug, variantId, qty }) => ({ slug, variantId: typeof variantId === "string" ? variantId : null, qty }));
  } catch { return []; }
}

export function cartLine(product, variant) {
  return { slug: product.slug, variantId: variant.id, name: product.name,
    variantName: product.variants.length > 1 ? variant.name : "", price: variant.price,
    image: product.image, limit: variant.limit };
}

export function reconcileCart(entries, products) {
  const lines = new Map(), bySlug = new Map();
  for (const product of products) if (!bySlug.has(product.slug)) bySlug.set(product.slug, product);
  for (const entry of entries) {
    const product = bySlug.get(entry.slug);
    if (!product) continue;
    const variant = product.variants.find(v => v.id === entry.variantId)
      || (!entry.variantId && product.variants.length === 1 ? product.variants[0] : null);
    if (!variant || variant.limit < 1) continue;
    const qty = Math.min(variant.limit, (lines.get(variant.id)?.qty || 0) + entry.qty);
    lines.set(variant.id, { ...cartLine(product, variant), qty });
  }
  return [...lines.values()];
}

export function cartReferences(cart) {
  return cart.map(({ slug, variantId, qty }) => ({ slug, variantId, qty }));
}

export function addCartItem(entries, product, quantity = 1, variantId = product.variantId) {
  const variant = product.variants.find(v => v.id === variantId);
  if (!variant || variant.limit < 1 || !Number.isSafeInteger(quantity) || quantity < 1) return entries;
  const current = entries.find(x => x.variantId === variant.id);
  const qty = Math.min(variant.limit, (current?.qty || 0) + quantity);
  return current ? entries.map(x => x.variantId === variant.id ? { ...x, qty } : x)
    : [...entries, { slug: product.slug, variantId: variant.id, qty }];
}

function result(data, operation) {
  const payload = data[operation];
  if (!payload || !Array.isArray(payload.errors)) throw new Error("Réponse inattendue du serveur de commandes.");
  if (payload.errors.length) throw new CommerceError(payload.errors.map(e => e.message || "La commande ne peut pas être traitée.").join(" "));
  return payload;
}

export async function prepareCheckout(cart, form, request = graphql) {
  if (!cart.length || cart.some(x => !x.variantId || !Number.isSafeInteger(x.qty) || x.qty < 1 || x.qty > x.limit)) {
    throw new CommerceError("Vérifiez les quantités de votre panier.");
  }
  const names = form.fullName.trim().split(/\s+/);
  const firstName = names.shift(), lastName = names.join(" ");
  if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || !/^\d{4}$/.test(form.postalCode) || !/^\+216\d{8}$/.test(form.phone) || !form.address.trim() || !form.governorate || !form.delegation) {
    throw new CommerceError("Renseignez votre nom complet, votre email et votre code postal.");
  }
  // Saleor normalises TN addresses to name/street/postal code/city and drops area fields,
  // so the governorate is kept on the second street line where staff and carriers see it.
  const address = {
    firstName, lastName, phone: form.phone, streetAddress1: form.address.trim(),
    streetAddress2: form.governorate, city: form.delegation,
    country: "TN", postalCode: form.postalCode,
  };
  const created = result(await request(`mutation CreateCheckout($input: CheckoutCreateInput!) {
    checkoutCreate(input: $input) { checkout { id } errors { message code } }
  }`, { input: { channel, email: form.email.trim(), lines: cart.map(x => ({ variantId: x.variantId, quantity: x.qty })),
    shippingAddress: address, billingAddress: address, ...(form.marketingMetadata?.length ? {metadata:form.marketingMetadata} : {}) } }), "checkoutCreate");
  if (!created.checkout?.id) throw new Error("Le serveur n'a pas créé le panier.");
  const id = created.checkout.id;
  const options = result(await request(`mutation CalculateDelivery($id: ID!) {
    deliveryOptionsCalculate(id: $id) {
      deliveries { id shippingMethod { name active price { amount currency } } }
      errors { message code }
    }
  }`, { id }), "deliveryOptionsCalculate");
  const methods = (options.deliveries || []).filter(d => d.shippingMethod?.active)
    .map(d => ({ id: d.id, name: d.shippingMethod.name, price: tnd(d.shippingMethod.price) }));
  if (!methods.length) throw new CommerceError("Aucune livraison disponible pour cette adresse.");
  return { id, methods };
}

function quote(checkout) {
  if (!checkout?.id) throw new Error("Le serveur n'a pas retourné le panier.");
  return { subtotal: tnd(checkout.subtotalPrice?.gross), shipping: tnd(checkout.shippingPrice?.gross), total: tnd(checkout.totalPrice?.gross) };
}

const quoteFields = "id subtotalPrice { gross { amount currency } } shippingPrice { gross { amount currency } } totalPrice { gross { amount currency } }";

export async function selectDelivery(id, deliveryMethodId, request = graphql) {
  const data = await request(`mutation SelectDelivery($id: ID!, $deliveryMethodId: ID!) {
    checkoutDeliveryMethodUpdate(id: $id, deliveryMethodId: $deliveryMethodId) {
      checkout { ${quoteFields} } errors { message code }
    }
  }`, { id, deliveryMethodId });
  return quote(result(data, "checkoutDeliveryMethodUpdate").checkout);
}

export async function refreshQuote(id, request = graphql) {
  const data = await request(`query CheckoutQuote($id: ID!) { checkout(id: $id) { ${quoteFields} } }`, { id });
  return quote(data.checkout);
}

export async function completeCheckout(id, request = graphql) {
  const data = await request(`mutation CompleteCheckout($id: ID!) {
    checkoutComplete(id: $id) { order { id number } confirmationNeeded errors { message code } }
  }`, { id });
  const payload = result(data, "checkoutComplete");
  if (!payload.order?.id || !payload.order?.number || payload.confirmationNeeded) {
    throw new Error("Le résultat de la commande doit être vérifié.");
  }
  return payload.order;
}

// Persist only an order-attempt marker, never customer data or checkout tokens.
export function hasPendingOrder(storage) {
  try { return (storage ?? globalThis.localStorage).getItem("zain-order-pending") === "1"; }
  catch { return false; }
}

export function beginOrderAttempt(storage) {
  const target = storage ?? globalThis.localStorage;
  if (target.getItem("zain-order-pending") === "1") return false;
  target.setItem("zain-order-pending", "1");
  return true;
}

export function finishOrderAttempt(storage) {
  try { (storage ?? globalThis.localStorage).removeItem("zain-order-pending"); return true; }
  catch { return false; }
}

export function filterCatalog(products, {category="all",query="",inStock=false,sort="default"}={}) {
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-TN").trim();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const filtered = products.filter(product => {
    if (category !== "all" && product.category !== category) return false;
    if (inStock && !product.variants.some(variant => variant.limit > 0)) return false;
    const searchable = normalize([product.name, product.label, ...product.variants.map(variant => variant.name)].join(" "));
    return terms.every(term => searchable.includes(term));
  });
  if (sort === "price-asc") filtered.sort((a,b) => a.price-b.price);
  if (sort === "price-desc") filtered.sort((a,b) => b.price-a.price);
  return filtered;
}
