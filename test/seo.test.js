import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBrand } from "../src/brand.js";
import { normalizeProduct } from "../src/commerce.js";
import { cleanOrigin, seoFor, headTags, renderHead, renderSnapshot, sitemapRoutes, sitemapXml } from "../src/seo.js";
import { prerender } from "../seo/prerender.js";
import { articles as journal } from "../src/articles.js";

const brand=createBrand({}), origin="https://shop.example.tn";
const variant=(id,amount,quantityAvailable=5)=>({id,name:id,trackInventory:true,quantityAvailable,pricing:{price:{gross:{amount,currency:"TND"}}}});
const node=(overrides={})=>({slug:"inspire-test",name:"Inspiré de Test – Maison",category:{slug:"parfums-floral",name:"Floral"},isAvailable:true,updatedAt:"2026-12-02T15:54:24+00:00",description:'{"blocks":[{"data":{"text":"Parfum d\'inspiration mixte."}}]}',thumbnail:{url:"https://api.example.tn/media/test.jpg"},variants:[variant("30 ml",20),variant("50 ml",30),variant("100 ml",45)],...overrides});
const products=[normalizeProduct(node()),normalizeProduct(node({slug:"cream",name:"Crème <b>",category:{slug:"soins",name:"Soins",seoTitle:"Soins visage en Tunisie",seoDescription:"Nos soins."},variants:[variant("v1",18.9,0)],seoTitle:"Crème hydratante Tunisie",seoDescription:"Description saisie dans le dashboard."}))];
const seo=(route,options={})=>seoFor(route,{brand,products,origin,...options});
const tag=(meta,key)=>headTags(meta).find(([,attrs])=>attrs.name===key||attrs.property===key||attrs.rel===key)?.[1];

test("site address accepts only http(s) origins",()=>{
 assert.equal(cleanOrigin(" https://shop.example.tn/ "),origin);
 assert.equal(cleanOrigin("javascript:alert(1)"),"");assert.equal(cleanOrigin(""),"");
});
test("home page targets Tunisian shoppers and describes the shop to Google",()=>{
 const meta=seo("/");
 assert.equal(meta.title,"Parfums inspirés pas chers en Tunisie | Zain Cosmetic");
 assert.match(meta.description,/Tunisie.*paiement à la livraison.*Dès 18,900 DT\./);
 assert.equal(meta.canonical,origin+"/");assert.equal(meta.robots,"");
 assert.deepEqual(meta.jsonLd.map(x=>x["@type"]),["OnlineStore","WebSite"]);
 assert.deepEqual(meta.jsonLd[0].sameAs,[brand.instagram,brand.facebook]);
 assert.equal(createBrand({VITE_BRAND_NAME:"Example Shop"}).seoTitle,"Example Shop — Votre beauté, votre signature");
});
test("product page states price, sizes, delivery and stock",()=>{
 const meta=seo("/shop/inspire-test?utm_source=fb");
 assert.equal(meta.title,"Inspiré de Test – Maison : prix en Tunisie | Zain Cosmetic");
 assert.equal(meta.description,"Dès 20 DT (30 ml, 50 ml, 100 ml). Livraison partout en Tunisie, paiement à la livraison. Parfum d'inspiration mixte.");
 assert.equal(meta.canonical,origin+"/shop/inspire-test");
 assert.equal(tag(meta,"og:type").content,"product");assert.equal(tag(meta,"og:image").content,"https://api.example.tn/media/test.jpg");
 assert.equal(tag(meta,"product:price:amount").content,"20");assert.equal(tag(meta,"product:price:currency").content,"TND");
 const [product,crumbs]=meta.jsonLd;
 assert.deepEqual(product.offers,{"@type":"AggregateOffer",lowPrice:20,highPrice:45,offerCount:3,priceCurrency:"TND",availability:"https://schema.org/InStock",itemCondition:"https://schema.org/NewCondition",url:origin+"/shop/inspire-test"});
 assert.deepEqual(product.brand,{"@type":"Brand",name:"Zain Cosmetic"});
 assert.deepEqual(crumbs.itemListElement.map(x=>x.name),["Accueil","Boutique","Floral","Inspiré de Test – Maison"]);
 assert.equal(crumbs.itemListElement[1].item,origin+"/shop/categories/all");
 assert.deepEqual(meta.links,[["/shop/categories/all","Boutique"],["/shop/categories/parfums-floral","Floral"]]);
});
test("texts typed in the dashboard win over generated ones",()=>{
 const meta=seo("/shop/cream");
 assert.equal(meta.title,"Crème hydratante Tunisie | Zain Cosmetic");assert.equal(meta.description,"Description saisie dans le dashboard.");
 assert.equal(meta.jsonLd[0].offers["@type"],"Offer");assert.equal(meta.jsonLd[0].offers.availability,"https://schema.org/OutOfStock");
 assert.equal(seo("/shop/categories/soins").title,"Soins visage en Tunisie | Zain Cosmetic");
});
test("category and shop pages list their products",()=>{
 const meta=seo("/shop/categories/parfums-floral/");
 assert.equal(meta.title,"Floral : prix en Tunisie dès 20 DT | Zain Cosmetic");
 assert.match(meta.description,/^1 produit Floral chez Zain Cosmetic dès 20 DT\./);
 assert.deepEqual(meta.links,[["/shop/categories/all","Boutique"],["/shop/inspire-test","Inspiré de Test – Maison"]]);
 assert.equal(seo("/shop").canonical,origin+"/shop/categories/all");
 assert.equal(seo("/shop").jsonLd[1].itemListElement.length,2);
});
test("private and unknown pages are kept out of the index",()=>{
 for(const route of ["/checkout","/favorites","/account/reset","/nope","/shop/unknown","/shop/categories/unknown","/blog/unknown","/%E0%A4%A"]){
  const meta=seo(route,{articles:journal});assert.equal(meta.robots,"noindex, follow",route);assert.equal(meta.canonical,"",route);
 }
 assert.equal(seo("/blog").robots,"");
});
test("journal articles are distinct, indexable and described to Google",()=>{
 assert.ok(journal.length>=6);
 for(const key of ["slug","title","summary","lead"])assert.equal(new Set(journal.map(a=>a[key])).size,journal.length,key+" must be unique");
 for(const a of journal){
  assert.match(a.slug,/^[a-z0-9-]+$/,a.slug);assert.match(a.published,/^\d{4}-\d{2}-\d{2}$/);assert.ok(a.summary.length<=160,a.slug+" summary too long");
  assert.ok(a.sections.length>=3&&a.sections.every(x=>x.heading&&(x.text?.length||x.list?.length)),a.slug);
  const meta=seo("/blog/"+a.slug,{articles:journal});
  assert.equal(meta.robots,"");assert.equal(meta.canonical,origin+"/blog/"+a.slug);assert.equal(meta.type,"article");
  assert.equal(meta.title,a.title+" | Zain Cosmetic");assert.equal(meta.description,a.summary);assert.equal(meta.image,origin+a.image);
  assert.deepEqual(meta.jsonLd.map(x=>x["@type"]),["BlogPosting","BreadcrumbList"]);
  assert.equal(meta.jsonLd[0].datePublished,a.published);assert.equal(meta.jsonLd[0].publisher.name,"Zain Cosmetic");
 }
 assert.deepEqual(seo("/blog",{articles:journal}).links.slice(1),journal.map(a=>["/blog/"+a.slug,a.title]));
});
test("a product still loading is never marked noindex",()=>{
 const meta=seoFor("/shop/inspire-test",{brand,products:[],origin,ready:false});
 assert.equal(meta.robots,"");assert.equal(meta.canonical,"");
});
test("long descriptions are cut on a word and HTML is escaped",()=>{
 const long=seoFor("/shop/x",{brand,origin,products:[normalizeProduct(node({slug:"x",description:"mot ".repeat(100)}))]});
 assert.ok(long.description.length<=160);assert.match(long.description,/mot…$/);
 const html=renderHead(seo("/shop/cream"))+renderSnapshot(seo("/shop/categories/soins"));
 assert.match(html,/^<title>Crème hydratante Tunisie \| Zain Cosmetic<\/title><meta name="description" content="Description saisie dans le dashboard\." data-seo \/>/);
 assert.equal(html.includes("<b>"),false);assert.match(html,/Crème \\u003cb>/);assert.match(html,/<a href="\/shop\/cream">Crème &lt;b&gt;<\/a>/);
});
test("sitemap lists indexable pages only, with product dates",()=>{
 assert.deepEqual(sitemapRoutes(products).slice(-4),["/shop/categories/parfums-floral","/shop/categories/soins","/shop/inspire-test","/shop/cream"]);
 const xml=sitemapXml(origin,products);
 assert.match(xml,/<url><loc>https:\/\/shop\.example\.tn\/shop\/inspire-test<\/loc><lastmod>2026-12-02<\/lastmod><\/url>/);
 assert.equal(/checkout|favorites|account|blog\//.test(xml),false);
 assert.deepEqual(sitemapRoutes(products,journal).slice(-journal.length),journal.map(a=>"/blog/"+a.slug));
 assert.match(sitemapXml(origin,products,journal),new RegExp("<loc>"+origin.replaceAll(".","\\.")+"/blog/"+journal[0].slug+"</loc><lastmod>"+journal[0].published+"</lastmod>"));
});
test("prerender writes one HTML file per page, the sitemap and robots.txt",async()=>{
 const dist=await mkdtemp(path.join(os.tmpdir(),"zain-seo-"));
 try{
  await writeFile(path.join(dist,"index.html"),'<html><head><!--seo--><title>x</title><!--/seo--></head><body><div id="root"></div></body></html>');
  const request=async()=>({products:{pageInfo:{hasNextPage:false},edges:[{node:node()},{node:node({slug:"../evil"})}]}});
  const logs=[],result=await prerender({dist,env:{VITE_SITE_URL:origin},request,log:x=>logs.push(x)});
  assert.equal(result.products,2);assert.equal(logs.filter(x=>x.includes("skipped /shop/../evil")).length,1);
  const page=await readFile(path.join(dist,"shop","inspire-test.html"),"utf8");
  assert.match(page,/<title>Inspiré de Test – Maison : prix en Tunisie \| Zain Cosmetic<\/title>/);
  assert.match(page,/<link rel="canonical" href="https:\/\/shop\.example\.tn\/shop\/inspire-test" data-seo \/>/);
  assert.match(page,/<div id="root"><\/div><noscript><h1>Inspiré de Test – Maison<\/h1>/);
  assert.match(await readFile(path.join(dist,"index.html"),"utf8"),/"@type":"OnlineStore"/);
  assert.equal(await readFile(path.join(dist,"200.html"),"utf8").then(x=>x.includes("<title>x</title>")),true);
  assert.equal(existsSync(path.join(dist,"shop","categories","parfums-floral.html")),true);assert.equal(existsSync(path.join(dist,"evil.html")),false);
  assert.match(await readFile(path.join(dist,"blog",journal[0].slug+".html"),"utf8"),/"@type":"BlogPosting"/);
  assert.match(await readFile(path.join(dist,"robots.txt"),"utf8"),/Sitemap: https:\/\/shop\.example\.tn\/sitemap\.xml/);
  // Without a reachable catalogue or a site address the build still succeeds, loudly.
  const offline=[];await prerender({dist,env:{},request:async()=>{throw new Error("offline");},log:x=>offline.push(x)});
  assert.equal(offline.filter(x=>x.startsWith("SEO WARNING")).length,2);
  assert.equal((await readFile(path.join(dist,"index.html"),"utf8")).includes('rel="canonical"'),false);
 }finally{await rm(dist,{recursive:true,force:true});}
});
