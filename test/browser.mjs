import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { buildSchema, parse, validate } from "graphql";
import {ordersQuery,orderQuery} from "../marketing-server/lib.js";
import {draftQuery,catalogQuery,historyQuery} from "../crm/lib.js";
import {demandQuery,inventoryQuery} from "../intelligence/agents.js";
import {accountQueries} from "../src/customer.js";
import {queries as logisticsQueries} from "../logistics/lib.js";
import {queries as analyticsQueries} from "../analytics/metrics.js";

const schema = buildSchema(await readFile(process.argv[2], "utf8"));
for(const query of [ordersQuery,orderQuery,draftQuery,catalogQuery,historyQuery,demandQuery,inventoryQuery,...Object.values(accountQueries),...Object.values(logisticsQueries),...Object.values(analyticsQueries),`subscription { event { ... on OrderFullyPaid { __typename issuedAt order { id } } } }`])assert.deepEqual(validate(schema,parse(query)).map(e=>e.message),[], "Marketing GraphQL schema contract");
const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], { stdio: "inherit" });
const origin = "http://127.0.0.1:4173";
let browser;
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(origin)).ok) break; } catch { /* wait for preview */ }
    if (i === 49) throw new Error("Preview did not start");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [], operations = [];
  page.on("pageerror", error => errors.push(error.message));
  let unavailable = false, uncertainCompletion = false, checkoutCount = 0, completionCount = 0;
  const money = amount => ({ amount, currency: "TND" });
  const variant = (id, name, amount, stock) => ({
    id, name, trackInventory: true, quantityAvailable: stock, quantityLimitPerCustomer: null,
    pricing: { price: { gross: money(amount) } },
  });
  const product = {
    id: "product", slug: "cream", name: "Crème de test", isAvailable: true,
    category: { slug: "soins", name: "Soins" }, thumbnail: null, description: null,
    defaultVariant: { id: "v1" }, variants: [variant("v1", "50 ml", 18.9, 5), variant("v2", "100 ml", 25, 2)],
  };
  const checkout = { id: "checkout", subtotalPrice: { gross: money(25) },
    shippingPrice: { gross: money(8) }, totalPrice: { gross: money(33) } };
  await page.route("**/graphql/", async route => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    try {
      const { query, variables } = request.postDataJSON();
      const document = parse(query);
      const validation = validate(schema, document);
      assert.deepEqual(validation.map(error => error.message), [], "Saleor schema validation");
      const operation = document.definitions[0].name.value;
      operations.push(operation);
      let data;
      switch (operation) {
        case "StorefrontCatalog":
          if (unavailable) return route.fulfill({ status: 503, headers });
          data = { products: { pageInfo: { hasNextPage: false, endCursor: null }, edges: [{ node: product }] } }; break;
        case "CustomerLogin": data={tokenCreate:{token:"test-token",user:{id:"customer",email:"buyer@example.test",firstName:"Test",lastName:"Client",isStaff:false},errors:[]}};break;
        case "CustomerOrders": assert.equal(request.headers().authorization,"Bearer test-token");data={me:{id:"customer",email:"buyer@example.test",isStaff:false,orders:{pageInfo:{hasNextPage:false,endCursor:null},edges:[{node:{id:"old-order",number:"456",created:"2026-11-01T10:00:00Z",status:"FULFILLED",isPaid:true,total:{gross:money(25)},fulfillments:[{status:"FULFILLED",trackingNumber:"TN-123"}],lines:[{productName:"Crème",variantName:"50 ml",quantity:1}]}}]}}};break;
        case "CreateCheckout":
          checkoutCount++;
          assert.deepEqual(variables.input.lines, [{ variantId: "v2", quantity: 1 }]);
          assert.equal(variables.input.email, "buyer@example.test");
          assert.equal(variables.input.shippingAddress.postalCode, "2000");
          assert.deepEqual(variables.input.metadata,checkoutCount===1?[{key:"zain_marketing_consent",value:"yes"},{key:"zain_meta_campaign_id",value:"12345"}]:undefined);
          data = { checkoutCreate: { checkout: { id: "checkout" }, errors: [] } }; break;
        case "CalculateDelivery":
          data = { deliveryOptionsCalculate: { deliveries: [
            { id: "delivery1", shippingMethod: { name: "Express", active: true, price: money(12) } },
            { id: "delivery2", shippingMethod: { name: "Standard", active: true, price: money(8) } }
          ], errors: [] } }; break;
        case "SelectDelivery":
          assert.equal(variables.deliveryMethodId, "delivery2");
          data = { checkoutDeliveryMethodUpdate: { checkout, errors: [] } }; break;
        case "CheckoutQuote": data = { checkout }; break;
        case "CompleteCheckout":
          completionCount++;
          if (uncertainCompletion) return route.fulfill({ status: 503, headers });
          data = { checkoutComplete: { order: { id: "order", number: "123" }, errors: [], confirmationNeeded: false } }; break;
        default: throw new Error("Unexpected GraphQL operation " + operation);
      }
      await route.fulfill({ status: 200, headers, json: { data } });
    } catch (error) {
      errors.push(error.message);
      await route.fulfill({ status: 500, headers, json: { errors: [{ message: error.message }] } });
    }
  });
  await page.goto(origin + "/account");
  await page.getByLabel("Email",{exact:true}).fill("buyer@example.test");
  await page.getByLabel("Mot de passe",{exact:true}).fill("password123");
  await page.getByRole("button",{name:"Se connecter",exact:true}).click();
  await page.getByText("Numéro de suivi : TN-123").waitFor();
  await page.route("**/logistics-api/details",route=>route.fulfill({status:200,json:{shipments:[{carrier:"Test transporteur",tracking:"TN-123",state:"in_transit"}],returns:[]}}));
  await page.getByRole("button",{name:"Voir le suivi et les retours"}).click();
  await page.getByText("Test transporteur · TN-123 · En transit").waitFor();
  await page.route("**/logistics-api/return",route=>route.fulfill({status:200,json:{shipments:[],returns:[{id:"ret-test",state:"requested"}],returnId:"ret-test"}}));
  await page.getByLabel("Motif du retour").fill("Produit abîmé");
  await page.getByRole("button",{name:"Demander un retour"}).click();
  await page.getByText("ret-test · Demandé").waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}).includes("test-token")),false);
  await page.getByRole("button",{name:"Se déconnecter"}).click();
  await page.getByRole("heading",{name:"Connexion",exact:true}).waitFor();
  await page.goto(origin + "/shop/cream");
  await page.getByRole("button",{name:"Ajouter aux favoris"}).click();
  await page.goto(origin + "/favorites");
  await page.getByRole("button",{name:"Retirer Crème de test"}).click();
  await page.getByText("Aucun favori disponible.").waitFor();
  await page.route("**/customer-api/contact",route=>route.fulfill({status:201,json:{ok:true,reference:"ref-test"}}));
  await page.goto(origin + "/contact");
  await page.getByLabel("Nom",{exact:true}).fill("Test");
  await page.getByLabel("Email",{exact:true}).fill("buyer@example.test");
  await page.getByLabel("Message",{exact:true}).fill("Message de test");
  await page.getByRole("button",{name:"Envoyer le message"}).click();
  await page.getByText("Demande enregistrée. Référence : ref-test").waitFor();
  await page.goto(origin + "/beauty-assistant");
  await page.getByRole("heading",{name:"Assistant beauté",exact:true}).waitFor();
  await page.route("**/agent-api/beauty",route=>route.fulfill({status:200,json:{items:[{id:"v1",slug:"cream",name:"Crème de test",variant:"50 ml",price:18.9}],source:"ai",clarification:null}}));
  await page.getByLabel("Votre question").fill("Je cherche une crème");
  await page.getByLabel("J’accepte que mes préférences produit soient traitées",{exact:false}).check();
  await page.getByRole("button",{name:"Envoyer ma question"}).click();
  await page.getByText("Voici une sélection issue du catalogue.",{exact:false}).waitFor();
  await page.getByLabel("Produit ou préférence").fill("creme");
  await page.getByLabel("Budget maximum (TND)").fill("20");
  await page.getByRole("button",{name:"Trouver mes produits"}).click();
  await page.getByRole("heading",{name:"Crème de test",exact:true}).waitFor();
  await page.getByLabel("Budget maximum (TND)").fill("10");
  await page.getByRole("button",{name:"Trouver mes produits"}).click();
  await page.getByText("Aucun produit disponible ne correspond.",{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.goto(origin + "/shop/categories/all?utm_source=fb&utm_id=12345");
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("zain-meta-campaign")),null);
  await page.getByRole("button",{name:"Préférences marketing",exact:true}).click();
  await page.getByRole("button",{name:"Accepter",exact:true}).click();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("zain-meta-campaign")),"12345");
  await page.getByText("1 produit", { exact: true }).waitFor();
  await page.getByLabel("Rechercher", { exact: true }).fill("creme");
  await page.getByText("1 produit", { exact: true }).waitFor();
  await page.getByLabel("En stock uniquement").check();
  await page.getByLabel("Trier").selectOption("price-desc");
  await page.getByLabel("Rechercher", { exact: true }).fill("inexistant");
  await page.getByText("0 produits — aucun résultat pour ces filtres.", { exact: true }).waitFor();
  await page.getByLabel("Rechercher", { exact: true }).clear();
  await page.getByText("1 produit", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "mobile catalogue must not overflow");
  await page.goto(origin + "/shop/cream");
  await page.getByRole("heading", { name: "Crème de test", exact: true }).waitFor();
  await page.getByRole("button", { name: "100 ml", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  const drawer = page.locator(".drawer.open");
  await drawer.getByText("100 ml", { exact: true }).waitFor();
  // Stored cart contains identity and quantity only, not stale catalogue prices.
  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem("zain-cart")));
  assert.deepEqual(entries, [{ slug: "cream", variantId: "v2", qty: 1 }]);
  await drawer.getByRole("button", { name: "Passer la commande" }).click();
  await page.getByLabel("Nom et prénom").fill("Test Client");
  await page.locator('input[maxlength="8"]').fill("20123456");
  await page.getByLabel("Email", { exact: true }).fill("buyer@example.test");
  await page.getByLabel("Gouvernorat", { exact: true }).selectOption("Tunis");
  await page.getByLabel("Délégation", { exact: true }).selectOption("Le Bardo");
  await page.getByLabel("Code postal", { exact: true }).fill("2000");
  await page.getByLabel("Adresse détaillée").fill("Rue de test");
  await page.getByRole("button", { name: "Calculer la livraison" }).click();
  await page.getByLabel("Livraison", { exact: true }).selectOption("delivery2");
  await page.getByRole("button", { name: "Vérifier le total" }).click();
  await page.getByText("Total à payer", { exact: true }).waitFor();
  assert.match(await page.locator(".order-summary").innerText(), /33,000 TND/);
  assert.equal(completionCount, 0, "Review must not create the order");
  await page.getByRole("button", { name: "Confirmer la commande" }).click();
  await page.getByRole("heading", { name: "Merci pour votre commande." }).waitFor();
  assert.equal(checkoutCount, 1); assert.equal(completionCount, 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("zain-cart"))), []);
  assert.equal(await page.evaluate(() => localStorage.getItem("zain-order-pending")), null);
  await page.getByRole("button",{name:"Préférences marketing",exact:true}).click();
  await page.getByRole("button",{name:"Refuser",exact:true}).click();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("zain-meta-campaign")),null);
  // A lost completion response must not allow a new order after a reload.
  uncertainCompletion = true;
  await page.goto(origin + "/shop/cream");
  await page.getByRole("button", { name: "100 ml", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  await page.locator(".drawer.open").getByRole("button", { name: "Passer la commande" }).click();
  await page.getByLabel("Nom et prénom").fill("Test Client");
  await page.locator('input[maxlength="8"]').fill("20123456");
  await page.getByLabel("Email", { exact: true }).fill("buyer@example.test");
  await page.getByLabel("Gouvernorat", { exact: true }).selectOption("Tunis");
  await page.getByLabel("Délégation", { exact: true }).selectOption("Le Bardo");
  await page.getByLabel("Code postal", { exact: true }).fill("2000");
  await page.getByLabel("Adresse détaillée").fill("Rue de test");
  await page.getByRole("button", { name: "Calculer la livraison" }).click();
  await page.getByLabel("Livraison", { exact: true }).selectOption("delivery2");
  await page.getByRole("button", { name: "Vérifier le total" }).click();
  await page.getByText("Total à payer", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Confirmer la commande" }).click();
  await page.getByText("Une commande précédente pourrait avoir été enregistrée.", { exact: false }).waitFor();
  assert.equal(completionCount, 2);
  assert.equal(await page.evaluate(() => localStorage.getItem("zain-order-pending")), "1");
  await page.reload();
  await page.getByText("Une commande précédente pourrait avoir été enregistrée.", { exact: false }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Calculer la livraison" }).isDisabled(), true);
  assert.equal(completionCount, 2);
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "Le vendeur a confirmé qu’aucune commande n’existe" }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem("zain-order-pending")), "1");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Le vendeur a confirmé qu’aucune commande n’existe" }).click();
  await page.getByText("Une commande précédente pourrait avoir été enregistrée.", { exact: false }).waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => localStorage.getItem("zain-order-pending")), null);
  assert.equal(completionCount, 2);
  unavailable = true;
  await page.goto(origin + "/shop/cream");
  await page.getByRole("button", { name: "Réessayer" }).waitFor();
  unavailable = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await page.getByRole("heading", { name: "Crème de test", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual([...new Set(operations)].sort(), ["StorefrontCatalog", "CustomerLogin", "CustomerOrders", "CreateCheckout", "CalculateDelivery", "SelectDelivery", "CheckoutQuote", "CompleteCheckout"].sort());
  console.log("PASS: mobile browser catalogue, variant, persisted cart, reviewed checkout, successful order response, API outage/retry and GraphQL schema contract (intercepted test responses).");
} finally {
  try { await browser?.close(); } finally { preview.kill(); }
}
