import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { brand } from "./brand";
import { loadCatalog, readCart, reconcileCart, cartReferences, addCartItem, prepareCheckout, selectDelivery, refreshQuote, completeCheckout, CommerceError, hasPendingOrder, beginOrderAttempt, finishOrderAttempt, filterCatalog } from "./commerce.js";
import "./styles.css";
import BeautyAssistant from "./BeautyAssistant.jsx";
import {recommend} from "./intelligence.js";
import {AccountPage,ContactPage,NewsletterForm} from "./CustomerPages.jsx";
import {authenticatedRequest,readFavorites,toggleFavorite} from "./customer.js";
const accountLink=(()=>{if(!["/account/confirm","/account/reset"].includes(location.pathname))return null;const q=new URLSearchParams(location.search);const link={email:q.get("email")||"",token:q.get("token")||""};history.replaceState({}, "",location.pathname);return link;})();
import { marketingChoice, saveChoice, captureCampaign, attributionMetadata, track, revokePixel, lineEvent, pixelConfigured } from "./marketing.js";

document.title=brand.name+" — "+brand.tagline;
document.querySelector('meta[name="description"]')?.setAttribute("content",brand.description);
const A="/assets/";
const tunisia={
 "Ariana":["Ariana Ville","Ettadhamen","Kalaat El Andalous","La Soukra","Mnihla","Raoued","Sidi Thabet"],
 "Béja":["Amdoun","Béja Nord","Béja Sud","Goubellat","Medjez El Bab","Nefza","Téboursouk","Testour","Thibar"],
 "Ben Arous":["Ben Arous","Bou Mhel El Bassatine","El Mourouj","Ezzahra","Fouchana","Hammam Chott","Hammam Lif","Mégrine","Mohamedia","Mornag","Nouvelle Médina","Radès"],
 "Bizerte":["Bizerte Nord","Bizerte Sud","Djoumine","El Alia","Ghar El Melh","Ghezala","Joumine","Mateur","Menzel Bourguiba","Menzel Jemil","Ras Jebel","Sejnane","Tinja","Utique"],
 "Gabès":["Gabès Médina","Gabès Ouest","Gabès Sud","Ghannouch","Hamma","Mareth","Matmata","Menzel Habib","Métouia","Nouvelle Matmata"],
 "Gafsa":["Belkhir","El Guettar","El Ksar","Gafsa Nord","Gafsa Sud","Mdhilla","Métlaoui","Moularès","Redeyef","Sened","Sidi Aïch"],
 "Jendouba":["Aïn Draham","Balta-Bou Aouane","Bou Salem","Fernana","Ghardimaou","Jendouba","Jendouba Nord","Oued Meliz","Tabarka"],
 "Kairouan":["Bou Hajla","Chebika","Echrarda","El Alâa","Haffouz","Hajeb El Ayoun","Kairouan Nord","Kairouan Sud","Nasrallah","Oueslatia","Sbikha"],
 "Kasserine":["El Ayoun","Ezzouhour","Fériana","Foussana","Haïdra","Hassi El Ferid","Jedelienne","Kasserine Nord","Kasserine Sud","Majel Bel Abbès","Sbeïtla","Sbiba","Thala"],
 "Kébili":["Douz Nord","Douz Sud","El Faouar","Kébili Nord","Kébili Sud","Souk Lahad"],
 "Le Kef":["Dahmani","El Ksour","Jérissa","Kalâat Khasba","Kalâat Senan","Kef Est","Kef Ouest","Nebeur","Sakiet Sidi Youssef","Sers","Tajerouine","Touiref"],
 "Mahdia":["Bou Merdes","Chebba","Chorbane","El Jem","Essouassi","Hebira","Ksour Essef","Mahdia","Melloulèche","Ouled Chamekh","Sidi Alouane"],
 "La Manouba":["Borj El Amri","Douar Hicher","El Battan","Jedaida","Manouba","Mornaguia","Oued Ellil","Tebourba"],
 "Médenine":["Ben Gardane","Beni Khedache","Djerba Ajim","Djerba Houmt Souk","Djerba Midoun","Médenine Nord","Médenine Sud","Sidi Makhlouf","Zarzis"],
 "Monastir":["Bekalta","Bembla","Beni Hassen","Jemmal","Ksar Hellal","Ksibet El Médiouni","Moknine","Monastir","Ouerdanine","Sahline","Sayada-Lamta-Bou Hajar","Téboulba","Zéramdine"],
 "Nabeul":["Béni Khalled","Béni Khiar","Bou Argoub","Dar Chaâbane El Fehri","El Haouaria","El Mida","Grombalia","Hammam Ghezèze","Hammamet","Kélibia","Korba","Menzel Bouzelfa","Menzel Temime","Nabeul","Soliman","Takelsa"],
 "Sfax":["Agareb","Bir Ali Ben Khalifa","El Amra","El Hencha","Graïba","Jebiniana","Kerkennah","Mahrès","Menzel Chaker","Sakiet Eddaïer","Sakiet Ezzit","Sfax Ouest","Sfax Sud","Sfax Ville","Skhira","Thyna"],
 "Sidi Bouzid":["Bir El Hafey","Cebbala Ouled Asker","Jilma","Meknassy","Menzel Bouzaiane","Mezzouna","Ouled Haffouz","Regueb","Sidi Ali Ben Aoun","Sidi Bouzid Est","Sidi Bouzid Ouest","Souk Jedid"],
 "Siliana":["Bargou","Bou Arada","El Aroussa","Gaâfour","Kesra","Makthar","Rouhia","Sidi Bou Rouis","Siliana Nord","Siliana Sud"],
 "Sousse":["Akouda","Bouficha","Enfidha","Hammam Sousse","Hergla","Kalâa Kebira","Kalâa Seghira","Kondar","M'saken","Sidi Bou Ali","Sidi El Hani","Sousse Jaouhara","Sousse Médina","Sousse Riadh","Sousse Sidi Abdelhamid"],
 "Tataouine":["Bir Lahmar","Dehiba","Ghomrassen","Remada","Smar","Tataouine Nord","Tataouine Sud"],
 "Tozeur":["Degueche","Hazoua","Nefta","Tameghza","Tozeur"],
 "Tunis":["Bab Bhar","Bab Souika","Carthage","Cité El Khadra","Djebel Jelloud","El Kabaria","El Menzah","El Omrane","El Omrane Supérieur","El Ouardia","Ettahrir","Ezzouhour","Hraïria","La Goulette","La Marsa","Le Bardo","Le Kram","Médina","Séjoumi","Sidi El Béchir","Sidi Hassine"],
 "Zaghouan":["Bir Mcherga","El Fahs","Nadhour","Saouaf","Zaghouan","Zriba"]
};
const articles=[
 {slug:"designed-to-keep-your-skin-balanced-fresh-and-naturally-beautiful",title:"Une peau équilibrée, fraîche et naturellement belle",date:"20 mai 2026",image:A+"product-face-cream.png"},
 {slug:"bringing-you-luxurious-skincare-inspired-by-nature%E2%80%99s-finest-ingredients",title:"Des soins précieux inspirés des plus beaux ingrédients naturels",date:"15 avril 2026",image:A+"hero-zain.jpg"},
 {slug:"where-nature-meets-science-for-healthy-glowing-skin",title:"Quand la nature rencontre la science pour une peau éclatante",date:"8 avril 2026",image:A+"product-conditioner.png"},
 {slug:"nourishing-your-skin-with-the-power-of-pure-natural-ingredients",title:"Nourrir sa peau grâce à la puissance des ingrédients purs",date:"28 mars 2026",image:A+"product-body-care.png"},
 {slug:"caring-for-your-skin-with-sustainable-and-eco-friendly-skincare-solutions",title:"Prendre soin de sa peau avec des solutions responsables",date:"24 mai 2026",image:A+"hero-zain.jpg"},
 {slug:"gentle-effective-skincare-inspired-by-nature-and-backed-by-care",title:"Des soins doux, efficaces et inspirés par la nature",date:"12 mars 2026",image:A+"product-face-cream.png"},
];
const money=n=>n.toLocaleString("fr-TN",{minimumFractionDigits:3,maximumFractionDigits:3})+" TND";
const Store=createContext(); const useStore=()=>useContext(Store);

function Reveal({children,className=""}){const ref=useRef();useEffect(()=>{const el=ref.current,o=new IntersectionObserver(([e])=>{if(e.isIntersecting){el.classList.add("seen");o.disconnect()}},{threshold:.12});o.observe(el);return()=>o.disconnect()},[]);return <div ref={ref} className={`reveal ${className}`}>{children}</div>}
// Customer accounts stay hidden on the storefront until launch; set VITE_CUSTOMER_ACCOUNTS=true to enable.
const accountsEnabled=import.meta.env.VITE_CUSTOMER_ACCOUNTS==="true";
const socialIcons={instagram:"M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",facebook:"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",tiktok:"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"};
function SocialLinks({className="social-links"}){const links=[["instagram","Instagram"],["facebook","Facebook"],["tiktok","TikTok"]].filter(([k])=>brand[k]);return links.length?<div className={className}>{links.map(([k,label])=><a key={k} href={brand[k]} target="_blank" rel="noopener noreferrer" aria-label={label}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={socialIcons[k]}/></svg><span>{label}</span></a>)}</div>:null}
function Icon({name}){let p={search:<><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,user:<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,bag:<><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></>,close:<path d="m5 5 14 14M19 5 5 19"/>}[name];return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">{p}</svg>}
function Logo({go}){return <button className="wordmark" onClick={()=>go('/')}><i>◆</i><strong>{brand.wordmark}</strong><small>{brand.subtitle}</small></button>}
function Header(){const{go,menu,setMenu,setSearch,setCart,cart}=useStore();return <header className="site-header"><button className="menu-button" onClick={()=>setMenu(!menu)} aria-label="Menu"><span/><span/><span/></button><Logo go={go}/><div className="header-actions"><button onClick={()=>setSearch(true)}><Icon name="search"/></button>{accountsEnabled&&<button aria-label="Mon compte" onClick={()=>go("/account")}><Icon name="user"/></button>}<button onClick={()=>setCart(true)} className="cart-icon"><Icon name="bag"/><b>{cart.reduce((a,x)=>a+x.qty,0)}</b></button></div></header>}
function Drawer({open,close,title,children,side="right"}){useEffect(()=>{const f=e=>e.key==='Escape'&&close();addEventListener('keydown',f);return()=>removeEventListener('keydown',f)},[close]);return <><div className={`shade ${open?'open':''}`} onClick={close}/><aside className={`drawer ${side} ${open?'open':''}`} aria-hidden={!open}><div className="drawer-head"><h2>{title}</h2><button onClick={close}><Icon name="close"/></button></div>{children}</aside></>}
function Overlays(){const{menu,setMenu,search,setSearch,cartOpen,setCart,go,cart,remove,change,products,catalog,cartNotice}=useStore();const[q,setQ]=useState('');let hits=q.trim()?filterCatalog(products,{query:q}):[];return <><Drawer open={menu} close={()=>setMenu(false)} title="Menu" side="left"><nav className="big-nav">{[['Accueil','/'],['Boutique','/shop/categories/all'],['Assistant beauté','/beauty-assistant'],['Mes favoris','/favorites'],['À propos','/about'],['Journal','/blog'],['Contact','/contact']].map(x=><button onClick={()=>{go(x[1]);setMenu(false)}} key={x[1]}>{x[0]}</button>)}</nav><SocialLinks className="social-links drawer-social"/></Drawer><Drawer open={search} close={()=>setSearch(false)} title="Rechercher"><input autoFocus className="search-input" value={q} onChange={e=>setQ(e.target.value)} placeholder="Produit, soin, catégorie…"/>{catalog.error&&<p role="alert">{catalog.error}</p>}{catalog.loading&&<p>Chargement du catalogue…</p>}{hits.map(p=><ProductLine key={p.slug} p={p} action={()=>{go('/shop/'+p.slug);setSearch(false)}}/>)}</Drawer><Drawer open={cartOpen} close={()=>setCart(false)} title="Votre panier"><div className="cart-list">{cartNotice&&<p role="status">{cartNotice}</p>}{catalog.error&&<p role="alert">{catalog.error}</p>}{catalog.loading&&<p>Chargement du panier…</p>}{!catalog.loading&&!catalog.error&&!cart.length&&<p>Votre panier est vide.</p>}{cart.map(x=><div className="cart-row" key={x.variantId}><img src={x.image} alt=""/><div><button className="link" onClick={()=>go('/shop/'+x.slug)}>{x.name}</button>{x.variantName&&<small>{x.variantName}</small>}<p>{money(x.price)}</p><div className="qty"><button disabled={x.qty<=1} onClick={()=>change(x.variantId,-1)}>−</button><span>{x.qty}</span><button disabled={x.qty>=x.limit} onClick={()=>change(x.variantId,1)}>+</button></div></div><button className="remove" onClick={()=>remove(x.variantId)}>×</button></div>)}</div>{!!cart.length&&<div className="cart-total"><p><span>Sous-total</span><b>{money(cart.reduce((a,x)=>a+x.price*x.qty,0))}</b></p><button className="dark-button" onClick={()=>{setCart(false);go('/checkout')}}>Passer la commande</button></div>}</Drawer></>}
function Layout({children}){return <><Header/><Overlays/>{children}<Footer/></>}
function ProductLine({p,action}){return <button className="product-line" onClick={action}><img src={p.image}/><span><b>{p.name}</b><small>{money(p.price)}</small></span></button>}
function ProductCard({p}){const{go,add}=useStore();return <article className="product-card"><button className="product-photo" onClick={()=>go('/shop/'+p.slug)}><img src={p.image} alt={p.name} loading="lazy" decoding="async"/><span>Voir le produit</span></button><small>{p.label}</small><button className="product-name" onClick={()=>go('/shop/'+p.slug)}>{p.name}</button><div><b>{money(p.price)}</b><button aria-label={"Ajouter "+p.name+" au panier"} disabled={!p.limit} onClick={()=>p.variants.length>1?go("/shop/"+p.slug):add(p)}>{p.limit?"+":"—"}</button></div></article>}
function Benefits(){return <section className="benefits">{[['◇','Formules choisies','Des produits sélectionnés avec soin pour votre routine.'],['○','Livraison en Tunisie','Un service rapide et suivi partout en Tunisie.'],['✓','Qualité garantie','Des références authentiques et contrôlées.'],['♡','Conseils personnalisés','Une équipe disponible pour vous guider.']].map(x=><article key={x[1]}><span>{x[0]}</span><h3>{x[1]}</h3><p>{x[2]}</p></article>)}</section>}
function Home(){const{go,products}=useStore();return <main><section className="hero"><div className="hero-copy"><p className="eyebrow">{brand.tagline}</p><h1>Le soin qui révèle votre éclat</h1><p>Soins, parfums et maquillage choisis pour sublimer votre beauté au quotidien.</p><button className="outline-button" onClick={()=>go('/shop/categories/all')}>Découvrir la boutique</button></div></section><Benefits/><Reveal className="section products-section"><Title over="Nos essentiels" title="Explorez nos incontournables"/><CatalogStatus/><div className="product-grid">{products.slice(0,4).map(p=><ProductCard key={p.slug} p={p}/>)}</div></Reveal><Reveal className="split-story"><div className="story-image"/><div><p className="eyebrow">Notre univers</p><h2>La beauté qui vous ressemble</h2><p>Chez {brand.name}, nous croyons qu’une routine réussie commence par des produits adaptés et un conseil sincère. Notre sélection réunit efficacité, plaisir et élégance.</p><button className="text-button" onClick={()=>go('/about')}>Découvrir notre histoire →</button></div></Reveal><section className="marquee"><div>SOINS VISAGE ✦ PARFUMS ✦ MAQUILLAGE ✦ BODY CARE ✦ BEAUTÉ EN TUNISIE ✦ </div></section><Reveal className="section"><Title over="Le journal" title="Conseils beauté & inspirations"/><div className="article-grid">{articles.slice(0,3).map(a=><ArticleCard key={a.slug} a={a}/>)}</div></Reveal><Newsletter/></main>}
function Title({over,title}){return <header className="section-title"><p className="eyebrow">{over}</p><h2>{title}</h2></header>}
function Shop({category='all'}){
 const{go,products,catalog}=useStore();
 const[query,setQuery]=useState(''),[inStock,setInStock]=useState(false),[sort,setSort]=useState('default');
 const categories=[['all','Tous'],...new Map(products.filter(p=>p.category&&p.category!=='all').map(p=>[p.category,p.label]))];
 const list=filterCatalog(products,{category,query,inStock,sort});
 const ready=!catalog.loading&&!catalog.error;
 return <main className="page">
  <PageHero eyebrow="La boutique" title="Nos produits"/>
  <nav className="filters" aria-label="Catégories de produits">{categories.map(c=><button className={c[0]===category?'active':''} aria-pressed={c[0]===category} onClick={()=>go('/shop/categories/'+c[0])} key={c[0]}>{c[1]}</button>)}</nav>
  <div className="catalog-controls">
   <label>Rechercher<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Crème, parfum, format…"/></label>
   <label>Trier<select value={sort} onChange={e=>setSort(e.target.value)}><option value="default">Par défaut</option><option value="price-asc">Prix croissant</option><option value="price-desc">Prix décroissant</option></select></label>
   <label className="catalog-stock"><input type="checkbox" checked={inStock} onChange={e=>setInStock(e.target.checked)}/>En stock uniquement</label>
  </div>
  <CatalogStatus/>
  {ready&&products.length>0&&<p className="catalog-count" role="status">{list.length} produit{list.length===1?'':'s'}{!list.length?' — aucun résultat pour ces filtres.':''}</p>}
  <section className="product-grid catalog">{list.map(p=><ProductCard key={p.slug} p={p}/>)}</section>
 </main>;
}
function CatalogStatus(){
 const{catalog,products,reloadCatalog}=useStore();
 if(catalog.loading)return <p role="status">Chargement du catalogue…</p>;
 if(catalog.error)return <div role="alert"><p>{catalog.error}</p><button className="text-button" onClick={reloadCatalog}>Réessayer</button></div>;
 return !products.length?<p role="status">Aucun produit disponible pour le moment.</p>:null;
}
function ProductPage({p}){
 const{add,products,cart,favorites,toggle}=useStore();
 const[qty,setQty]=useState(1),[variantId,setVariantId]=useState(p.variantId),[shown,setShown]=useState(0);
 const variant=p.variants.find(v=>v.id===variantId)||p.variants.find(v=>v.id===p.variantId);
 const remaining=Math.max(0,variant.limit-(cart.find(x=>x.variantId===variant.id)?.qty||0));
 const quantity=Math.max(1,Math.min(qty,remaining));
 useEffect(()=>{track("ViewContent",lineEvent([{variantId:variant.id,qty:1,price:variant.price}]));},[variant.id,variant.price]);
 return <main className="page product-page"><div className="product-gallery"><img className="gallery-main" src={p.images[shown]||p.image} alt={p.name}/>{p.images.length>1&&<div className="gallery-thumbs">{p.images.map((src,i)=><button key={src} className={i===shown?'active':''} aria-label={`Image ${i+1} sur ${p.images.length}`} aria-pressed={i===shown} onClick={()=>setShown(i)}><img src={src} alt="" loading="lazy" decoding="async"/></button>)}</div>}</div><div className="product-info"><p className="eyebrow">{p.label}</p><h1>{p.name}</h1><h2>{money(variant.price)}</h2><p className="lead">{p.desc}</p>{p.variants.length>1&&<><label>Format / variante</label><div className="sizes">{p.variants.map(v=><button key={v.id} className={variant.id===v.id?'active':''} aria-pressed={variant.id===v.id} onClick={()=>{setVariantId(v.id);setQty(1)}}>{v.name}</button>)}</div></>}<div className="buy-row"><div className="qty"><button disabled={quantity<=1} onClick={()=>setQty(quantity-1)}>−</button><span>{quantity}</span><button disabled={quantity>=remaining} onClick={()=>setQty(quantity+1)}>+</button></div><button className="dark-button" disabled={!remaining} onClick={()=>add(p,quantity,variant.id)}>{remaining?"Ajouter au panier":variant.limit?"Quantité maximale dans le panier":"Indisponible"}</button></div><button className="favorite-button" aria-pressed={favorites.includes(p.slug)} onClick={()=>toggle(p.slug)}>{favorites.includes(p.slug)?"Retirer des favoris":"Ajouter aux favoris"}</button><details open><summary>Description</summary><p>{p.desc}</p></details><details><summary>Livraison</summary><p>Livraison disponible partout en Tunisie. Le délai estimé est de 2 à 5 jours ouvrables.</p></details></div><Reveal className="related"><Title over="Vous aimerez aussi" title="Complétez votre routine"/><div className="product-grid">{recommend(products.filter(x=>x.slug!==p.slug),{category:p.category||'all',limit:3}).map(({product:x})=><ProductCard key={x.slug} p={x}/>)}</div></Reveal></main>
}
function PageHero({eyebrow,title,text}){return <section className="page-hero"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{text&&<p>{text}</p>}</section>}
function About(){return <main className="page"><PageHero eyebrow={brand.name} title="Notre histoire" text="Une vision tunisienne de la beauté : personnelle, élégante et accessible."/><section className="about-grid"><div className="about-photo"/><Reveal><p className="eyebrow">Notre philosophie</p><h2>Vous aider à choisir, jamais à douter.</h2><p>Notre aventure est née d’une idée simple : rendre les belles découvertes cosmétiques plus accessibles, avec des conseils clairs et une expérience chaleureuse.</p><p>Nous sélectionnons chaque référence avec attention pour construire une boutique où la qualité, l’authenticité et la confiance passent avant tout.</p></Reveal></section><Benefits/><section className="mission"><article><h2>Notre mission</h2><p>Proposer des produits qui s’intègrent réellement à votre quotidien.</p></article><article><h2>Notre vision</h2><p>Devenir une destination beauté de référence en Tunisie.</p></article></section><Newsletter/></main>}
function ArticleCard({a}){const{go}=useStore();return <article className="article-card" onClick={()=>go('/blog/'+a.slug)}><div><img src={a.image}/></div><small>{a.date}</small><h3>{a.title}</h3><button>Lire l’article →</button></article>}
function Blog(){return <main className="page"><PageHero eyebrow="Journal" title="Conseils beauté & inspirations"/><section className="article-grid blog-grid">{articles.map(a=><ArticleCard key={a.slug} a={a}/>)}</section><Newsletter/></main>}
function Article({a}){return <main className="page article-page"><PageHero eyebrow={a.date} title={a.title}/><img className="article-cover" src={a.image}/><article className="article-body"><p className="lead">Prendre soin de sa peau commence par comprendre ses besoins et choisir une routine simple, régulière et agréable.</p><h2>Pourquoi une routine adaptée change tout</h2><p>La peau évolue avec les saisons, le rythme de vie et l’environnement. Une sélection cohérente de produits aide à préserver son confort et son éclat sans multiplier les étapes.</p><h2>Les gestes essentiels</h2><ul><li>Nettoyer délicatement matin et soir.</li><li>Hydrater avec une texture adaptée à votre peau.</li><li>Protéger la peau du soleil et des agressions extérieures.</li><li>Introduire les actifs progressivement.</li></ul><blockquote>La meilleure routine est celle que vous prenez plaisir à suivre chaque jour.</blockquote><h2>Notre conseil</h2><p>Commencez par l’essentiel, observez votre peau et ajustez votre routine avec patience. Notre équipe reste disponible pour vous accompagner.</p></article></main>}
function Contact(){return <ContactPage/>;}
function Policy({refund=false}){return <main className="page"><PageHero eyebrow="Informations" title={refund?'Retours & remboursements':'Conditions générales'}/><article className="policy"><h2>{refund?'Notre politique de retour':'Utilisation du site'}</h2><p>Les présentes informations s’appliquent aux achats effectués auprès de {brand.name} en Tunisie.</p><h2>{refund?'Délai et conditions':'Commandes et prix'}</h2><p>{refund?'Vous pouvez demander un retour dans les 7 jours suivant la réception, si le produit est non ouvert, non utilisé et dans son emballage d’origine.':'Les prix sont affichés en dinars tunisiens. La commande est confirmée après validation de vos coordonnées et de la disponibilité des produits.'}</p><h2>Livraison</h2><p>Les délais sont indicatifs et peuvent varier selon la région. Nous vous informons en cas de retard exceptionnel.</p><h2>Besoin d’aide ?</h2>{refund?<><p>Pour demander un retour, contactez {brand.name} en indiquant votre numéro de commande, le produit concerné et le motif. Attendez les instructions du vendeur avant de renvoyer le colis.</p>{brand.facebook&&<p><a href={brand.facebook} target="_blank" rel="noopener noreferrer">Contacter {brand.name} sur Facebook</a></p>}<p>L’envoi d’un message ne signifie pas qu’un retour est accepté ou qu’un remboursement est effectué.</p></>:<p>Pour toute question, <a href="/contact">contactez le service client</a>.</p>}</article></main>}
function Checkout(){
 const{cart,clear,go,catalog,choice,session}=useStore(), governorates=Object.keys(tunisia);
 const[form,setForm]=useState({fullName:session?[session.user.firstName,session.user.lastName].filter(Boolean).join(' '):'',phone:'',email:session?.user.email||'',governorate:'',delegation:'',postalCode:'',address:''});
 const[status,setStatus]=useState({loading:false,error:'',order:null});
 const[prepared,setPrepared]=useState(null),[method,setMethod]=useState(''),[quote,setQuote]=useState(null);
 const[uncertain,setUncertain]=useState(()=>hasPendingOrder());
 const busy=useRef(false);
 const marketingMetadata=choice==='yes'?attributionMetadata(localStorage,sessionStorage):[];
 const request=authenticatedRequest(session);
 const signature=JSON.stringify([cartReferences(cart),marketingMetadata,session?.user.id||null]);
 const active=prepared?.signature===signature?prepared:null;
 const currentQuote=active?quote:null;
 const set=(key,value)=>{setPrepared(null);setQuote(null);setForm(f=>({...f,[key]:value,...(key==='governorate'?{delegation:''}:{})}));};
 const submit=async e=>{
  e.preventDefault();
  if(busy.current||uncertain)return;
  if(catalog.loading||catalog.error||!cart.length)return setStatus({error:'Votre panier est indisponible ou vide.'});
  if(!/^[2459]\d{7}$/.test(form.phone))return setStatus({error:'Entrez un numéro tunisien valide de 8 chiffres.'});
  busy.current=true;setStatus({loading:true,error:'',order:null});
  let completing=false;
  try{
   if(!active){
    const next=await prepareCheckout(cart,{...form,phone:'+216'+form.phone,marketingMetadata},request);
    setPrepared({...next,signature});setMethod(next.methods.length===1?next.methods[0].id:'');setQuote(null);
    track("InitiateCheckout",lineEvent(cart));
   }else if(!currentQuote){
    if(!method)throw new CommerceError('Choisissez une méthode de livraison.');
    setQuote(await selectDelivery(active.id,method,request));
   }else{
    const latest=await refreshQuote(active.id,request);
    if(JSON.stringify(attributionMetadata(localStorage,sessionStorage))!==JSON.stringify(marketingMetadata)){setPrepared(null);setQuote(null);throw new CommerceError('Vos préférences marketing ont changé. Vérifiez à nouveau la livraison.');}
    if(JSON.stringify(latest)!==JSON.stringify(currentQuote)){
     setQuote(latest);throw new CommerceError('Le total a changé. Vérifiez le nouveau montant avant de confirmer.');
    }
    let started;
    try{started=beginOrderAttempt();}catch{throw new CommerceError('Votre navigateur ne permet pas de sécuriser la commande. Autorisez le stockage local et réessayez.');}
    if(!started){
     setUncertain(true);
     throw new CommerceError('Une commande précédente doit être vérifiée avant de réessayer.');
    }
    completing=true;
    const order=await completeCheckout(active.id,request);
    finishOrderAttempt();
    track("OrderPlaced",lineEvent(cart,latest.total));
    clear();setStatus({loading:false,error:'',order});return;
   }
   setStatus({loading:false,error:'',order:null});
  }catch(error){
   if(completing&&!(error instanceof CommerceError)){
    setUncertain(true);
    setStatus({loading:false,error:'La commande a peut-être été enregistrée. Contactez Zain Cosmetic avant toute nouvelle tentative.',order:null});
   }else{
    if(completing&&!finishOrderAttempt())setUncertain(true);
    setStatus({loading:false,error:completing?error.message:'Impossible de poursuivre : '+error.message,order:null});
   }
  }finally{busy.current=false;}
 };
 const resetPending=()=>{
  if(busy.current||!window.confirm('Confirmez uniquement si Zain Cosmetic vous a assuré qu’aucune commande précédente n’a été enregistrée.'))return;
  if(!finishOrderAttempt())return setStatus({loading:false,error:'Le navigateur ne permet pas de réinitialiser la tentative.',order:null});
  setUncertain(false);setPrepared(null);setQuote(null);setMethod('');setStatus({loading:false,error:'',order:null});
 };
 if(status.order)return <main className="page"><section className="order-success"><span>✓</span><p className="eyebrow">Commande enregistrée</p><h1>Merci pour votre commande.</h1><p>Votre commande <b>#{status.order.number}</b> a été enregistrée. Nous vous contacterons pour confirmer la livraison.</p><button className="dark-button" onClick={()=>go('/')}>Retour à l’accueil</button></section></main>;
 return <main className="page checkout-page"><PageHero eyebrow="Paiement à la livraison" title="Finaliser la commande" text="Remplissez vos coordonnées. Aucun paiement en ligne n’est demandé."/><div className="checkout-layout"><form className="order-form" onSubmit={submit}><h2>Adresse de livraison</h2>{!active?<><label>Nom et prénom<input required disabled={status.loading} value={form.fullName} onChange={e=>set('fullName',e.target.value)} autoComplete="name"/></label><label>Numéro de téléphone<div className="phone-field"><span>+216</span><input required disabled={status.loading} inputMode="numeric" maxLength="8" value={form.phone} onChange={e=>set('phone',e.target.value.replace(/\D/g,''))} placeholder="20 000 000"/></div></label><label>Email<input type="email" required disabled={status.loading} value={form.email} readOnly={!!session} onChange={e=>set('email',e.target.value)} autoComplete="email"/></label><label>Gouvernorat<select aria-label="Gouvernorat" required disabled={status.loading} value={form.governorate} onChange={e=>set('governorate',e.target.value)}><option value="">Choisir un gouvernorat</option>{governorates.map(x=><option key={x}>{x}</option>)}</select></label><label>Délégation<select aria-label="Délégation" required disabled={!form.governorate||status.loading} value={form.delegation} onChange={e=>set('delegation',e.target.value)}><option value="">Choisir une délégation</option>{(tunisia[form.governorate]||[]).map(x=><option key={x}>{x}</option>)}</select></label><label>Code postal<input required disabled={status.loading} inputMode="numeric" maxLength="4" pattern="[0-9]{4}" autoComplete="postal-code" value={form.postalCode} onChange={e=>set('postalCode',e.target.value.replace(/\D/g,''))}/></label><label>Adresse détaillée<textarea required disabled={status.loading} rows="4" value={form.address} onChange={e=>set('address',e.target.value)} placeholder="Rue, numéro, quartier, indication…"/></label></>:<><p>{form.fullName} · {form.address}, {form.delegation}, {form.governorate} {form.postalCode}</p><button type="button" className="text-button" disabled={status.loading||uncertain} onClick={()=>{setPrepared(null);setQuote(null)}}>Modifier les coordonnées</button><label>Livraison<select aria-label="Livraison" required disabled={status.loading||uncertain} value={method} onChange={e=>{setMethod(e.target.value);setQuote(null)}}><option value="">Choisir une livraison</option>{active.methods.map(m=><option key={m.id} value={m.id}>{m.name} — {money(m.price)}</option>)}</select></label></>}{uncertain&&<div role="alert"><p>Une commande précédente pourrait avoir été enregistrée. Vérifiez auprès de Zain Cosmetic avant de recommencer.</p><p><a href={brand.facebook} target="_blank" rel="noopener noreferrer">Contacter Zain Cosmetic</a></p><button type="button" className="text-button" disabled={status.loading} onClick={resetPending}>Le vendeur a confirmé qu’aucune commande n’existe</button></div>}{status.error&&<p className="form-error" role="alert">{status.error}</p>}<button className="dark-button" disabled={status.loading||uncertain||catalog.loading||!!catalog.error||!cart.length}>{status.loading?'Traitement…':!active?'Calculer la livraison':!currentQuote?'Vérifier le total':'Confirmer la commande'}</button></form><aside className="order-summary"><h2>Votre commande</h2>{cart.map(x=><div className="summary-line" key={x.variantId}><img src={x.image} alt=""/><span><b>{x.name}</b>{x.variantName&&<small>{x.variantName}</small>}<small>Quantité : {x.qty}</small></span><strong>{money(x.price*x.qty)}</strong></div>)}<p className="summary-total"><span>Total produits</span><b>{money(currentQuote?currentQuote.subtotal:cart.reduce((a,x)=>a+x.price*x.qty,0))}</b></p>{currentQuote?<><p className="summary-total"><span>Livraison</span><b>{money(currentQuote.shipping)}</b></p><p className="summary-total"><span>Total à payer</span><b>{money(currentQuote.total)}</b></p></>:<small>Le montant définitif sera calculé par Saleor avant confirmation.</small>}</aside></div></main>
}
function Newsletter(){return <NewsletterForm/>;}
function Footer(){const{go,setMarketingOpen}=useStore();return <footer><div className="footer-brand"><Logo go={go}/><p>{brand.description}</p></div><div><h4>Explorer</h4><button onClick={()=>go('/shop/categories/all')}>Boutique</button><button onClick={()=>go('/beauty-assistant')}>Assistant beauté</button><button onClick={()=>go('/about')}>À propos</button><button onClick={()=>go('/blog')}>Journal</button></div><div><h4>Aide</h4>{accountsEnabled&&<button onClick={()=>go("/account")}>Mon compte</button>}<button onClick={()=>go("/favorites")}>Mes favoris</button><button onClick={()=>go('/contact')}>Contact</button><button onClick={()=>go('/terms-conditions')}>Conditions</button><button onClick={()=>go('/refund-policy')}>Retours</button><button onClick={()=>setMarketingOpen(true)}>Préférences marketing</button></div><div><h4>Suivez-nous</h4><SocialLinks/></div><p className="copyright">© 2026 Zain Cosmetic. Tous droits réservés.</p></footer>}
function NotFound(){const{go}=useStore();return <main className="page"><PageHero eyebrow="Erreur 404" title="Cette page n’existe pas"/><div className="center"><button className="dark-button" onClick={()=>go('/')}>Retour à l’accueil</button></div></main>}

function Favorites(){const{favorites,products,catalog,toggle}=useStore();const selected=products.filter(p=>favorites.includes(p.slug));return <main className="page"><PageHero eyebrow="Votre sélection" title="Mes favoris"/><section className="section"><CatalogStatus/>{!catalog.loading&&!catalog.error&&!selected.length&&<p>Aucun favori disponible.</p>}<div className="product-grid">{selected.map(p=><div key={p.slug}><ProductCard p={p}/><button className="favorite-button" onClick={()=>toggle(p.slug)}>Retirer {p.name}</button></div>)}</div></section></main>}
function Router(){const{path,products,catalog,go,reloadCatalog,add,cart,session,setSession}=useStore();let clean;try{clean=decodeURI(path.replace(/\/$/,'')||'/')}catch{return <NotFound/>}if(clean==='/')return <Home/>;if(clean==='/favorites')return <Favorites/>;if(accountsEnabled&&['/account','/account/confirm','/account/reset'].includes(clean))return <AccountPage key={clean} session={session} setSession={setSession} go={go} initialMode={clean.endsWith('/confirm')?'confirm':clean.endsWith('/reset')?'reset':'login'} link={accountLink}/>;if(clean==='/beauty-assistant')return <BeautyAssistant products={products} catalog={catalog} go={go} retry={reloadCatalog} add={add} cart={cart}/>;if(clean==='/about')return <About/>;if(clean==='/contact')return <Contact/>;if(clean==='/checkout')return <Checkout key={session?.user.id||'guest'}/>;if(clean==='/blog')return <Blog/>;if(clean==='/terms-conditions')return <Policy/>;if(clean==='/refund-policy')return <Policy refund/>;let cat=clean.match(/^\/shop\/categories\/(.+)$/);if(cat)return <Shop category={cat[1]}/>;if(clean==='/shop')return <Shop/>;let ps=clean.match(/^\/shop\/(.+)$/);if(ps){let p=products.find(x=>x.slug===ps[1]);return p?<ProductPage key={p.slug} p={p}/>:catalog.loading||catalog.error?<main className="page"><CatalogStatus/></main>:<NotFound/>}let as=clean.match(/^\/blog\/(.+)$/);if(as){let slug=encodeURI(as[1]).replace(/%2520/g,'%20');let a=articles.find(x=>decodeURI(x.slug)===decodeURI(as[1])||x.slug===slug);return a?<Article a={a}/>:<NotFound/>}return <NotFound/>}
function MarketingPreferences({open,onClose,onChoice,choice}){
 if(!open)return null;
 return <section className="marketing-consent" role="region" aria-label="Préférences marketing"><div><strong>Confidentialité et publicité</strong><p>Avec votre accord, Zain utilise Meta pour mesurer les campagnes et les commandes. Refuser n’empêche pas vos achats. Vous pouvez modifier votre choix dans le pied de page.</p></div><div className="marketing-actions"><button onClick={()=>onChoice(false)}>Refuser</button><button className="dark-button" onClick={()=>onChoice(true)}>Accepter</button>{choice&&<button onClick={onClose}>Fermer</button>}</div></section>;
}
function App(){
 const[path,setPath]=useState(location.pathname),[menu,setMenu]=useState(false),[search,setSearch]=useState(false),[cartOpen,setCart]=useState(false);
 const[entries,setItems]=useState(()=>readCart(localStorage));
 const[session,setSession]=useState(null),[favorites,setFavorites]=useState(()=>readFavorites(localStorage));
 useEffect(()=>{try{localStorage.setItem('zain-favorites',JSON.stringify(favorites));}catch{}},[favorites]);
 const[choice,setChoice]=useState(()=>marketingChoice(localStorage));
 const[marketingOpen,setMarketingOpen]=useState(()=>pixelConfigured()&&marketingChoice(localStorage)===null);
 useEffect(()=>{captureCampaign(location.search,localStorage,sessionStorage);if(choice==='yes'&&!path.startsWith('/account'))track('PageView');},[path,choice]);
 const chooseMarketing=value=>{saveChoice(value,localStorage,sessionStorage,location.search);setChoice(value?'yes':'no');setMarketingOpen(false);if(!value)revokePixel();};
 const[products,setProducts]=useState([]),[catalog,setCatalog]=useState({loading:true,error:''}),[revision,setRevision]=useState(0),[cartNotice,setCartNotice]=useState('');
 useEffect(()=>{const f=()=>setPath(location.pathname);addEventListener('popstate',f);return()=>removeEventListener('popstate',f)},[]);
 useEffect(()=>{
  const controller=new AbortController();
  setCatalog({loading:true,error:''});
  setProducts([]);
  loadCatalog(undefined,controller.signal).then(items=>{
   if(!controller.signal.aborted){setProducts(items);setCatalog({loading:false,error:''});}
  }).catch(error=>{if(!controller.signal.aborted)setCatalog({loading:false,error:error.message});});
  return()=>controller.abort();
 },[revision]);
 const ready=!catalog.loading&&!catalog.error;
 const cart=useMemo(()=>ready?reconcileCart(entries,products):[],[ready,entries,products]);
 useEffect(()=>{
  if(!ready)return;
  const next=cartReferences(cart);
  if(JSON.stringify(next)!==JSON.stringify(entries)){
   setCartNotice('Votre panier a été actualisé selon les disponibilités du catalogue.');
   setItems(next);
  }
  try{localStorage.setItem('zain-cart',JSON.stringify(next));}catch{/* Checkout remains available without storage. */}
 },[ready,cart,entries]);
 const api=useMemo(()=>({path,go:n=>{history.pushState({},'',n);setPath(n);scrollTo(0,0)},menu,setMenu,search,setSearch,cartOpen,setCart,cart,products,catalog,cartNotice,setMarketingOpen,choice,session,setSession,favorites,toggle:slug=>setFavorites(items=>toggleFavorite(items,slug)),
  reloadCatalog:()=>setRevision(v=>v+1),clear:()=>setItems([]),
  add:(p,q=1,variantId=p.variantId)=>{if(!ready)return;const variant=p.variants.find(v=>v.id===variantId);const previous=cart.find(x=>x.variantId===variantId)?.qty||0;const added=Math.min(q,Math.max(0,(variant?.limit||0)-previous));if(added>0)track('AddToCart',lineEvent([{variantId,qty:added,price:variant.price}]));setItems(c=>addCartItem(c,p,q,variantId));setCart(true);},
  remove:id=>setItems(c=>c.filter(x=>x.variantId!==id)),
  change:(id,d)=>setItems(c=>c.map(x=>{if(x.variantId!==id)return x;const line=cart.find(v=>v.variantId===id);return line?{...x,qty:Math.max(1,Math.min(line.limit,x.qty+d))}:x;}))
 }),[path,menu,search,cartOpen,cart,products,catalog,cartNotice,ready,choice,session,favorites]);
 return <Store.Provider value={api}><Layout><Router/></Layout><MarketingPreferences open={marketingOpen} choice={choice} onClose={()=>setMarketingOpen(false)} onChoice={chooseMarketing}/></Store.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
