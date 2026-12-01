import React, {useMemo,useState} from "react";
import {recommend} from "./intelligence.js";
import "./beauty.css";
import BeautyChat from "./BeautyChat.jsx";

const money=n=>n.toLocaleString("fr-TN",{minimumFractionDigits:3,maximumFractionDigits:3})+" TND";
export default function BeautyAssistant({products,catalog,go,retry,add,cart}){
 const [category,setCategory]=useState("all"),[query,setQuery]=useState(""),[budget,setBudget]=useState(""),[criteria,setCriteria]=useState(null);
 const categories=[...new Map(products.filter(p=>p.category).map(p=>[p.category,p.label]))];
 const results=useMemo(()=>criteria?recommend(products,criteria):[],[products,criteria]);
 function submit(event){event.preventDefault();setCriteria({category,query,budget:budget===""?null:Number(budget)});}
 return <main className="page beauty-assistant">
  <section className="page-hero"><p className="eyebrow">Votre beauté, votre signature</p><h1>Assistant beauté</h1><p>Découvrez les produits disponibles selon vos préférences et votre budget.</p></section>
  <form className="beauty-form" onSubmit={submit}>
   <label>Catégorie<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Toutes les catégories</option>{categories.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
   <label>Produit ou préférence<input value={query} maxLength={100} onChange={e=>setQuery(e.target.value)} placeholder="Crème, parfum, hydratant…"/></label>
   <label>Budget maximum (TND)<input type="number" min="0" step="0.001" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="Sans limite"/></label>
   <button className="dark-button" disabled={catalog.loading||!!catalog.error}>Trouver mes produits</button>
   <small>Les suggestions utilisent le catalogue et vos critères, sans diagnostic médical, profilage ni envoi de données à une IA externe.</small>
  </form>
  {catalog.loading&&<p role="status">Chargement du catalogue…</p>}
  {catalog.error&&<div role="alert"><p>{catalog.error}</p><button onClick={retry}>Réessayer</button></div>}
  {criteria&&!catalog.loading&&!catalog.error&&<section className="beauty-results" aria-label="Recommandations"><h2>Vos recommandations</h2><p role="status">{results.length} suggestion{results.length===1?"":"s"}</p>
   {!results.length&&<p>Aucun produit disponible ne correspond. Modifiez vos critères.</p>}
   <div className="beauty-grid">{results.map(({product:p,variant:v})=><article key={p.slug}><img src={p.image} alt={p.name}/><h3>{p.name}</h3><p>{v.name} — {money(v.price)}</p><button className="text-button" onClick={()=>go("/shop/"+p.slug)}>Voir {p.name}</button><button className="dark-button" disabled={(cart.find(x=>x.variantId===v.id)?.qty||0)>=v.limit} onClick={()=>add(p,1,v.id)}>Ajouter ce format</button></article>)}</div>
   <small>Le prix et le stock définitifs sont vérifiés lors de la commande. Vérifiez les ingrédients et les conseils du fabricant.</small>
  </section>}
  <BeautyChat products={products} add={add} go={go} cart={cart}/>
 </main>;
}
