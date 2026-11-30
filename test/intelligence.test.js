import test from "node:test";
import assert from "node:assert/strict";
import {recommend,forecastOrders,stockAlerts} from "../src/intelligence.js";
import {runAgents,generateBrief} from "../intelligence/agents.js";
const products=[{"slug":"cream","name":"Crème visage","label":"Soins","category":"skin","desc":"hydratant","variants":[{"id":"a","name":"50 ml","price":18.9,"limit":2},{"id":"b","name":"100 ml","price":25,"limit":0}]},{"slug":"perfume","name":"Parfum","label":"Parfum","category":"perfume","variants":[{"id":"c","name":"30 ml","price":12,"limit":1}]}];
test("recommendations enforce category, budget, stock and normalized preferences",()=>{
 assert.equal(recommend(products,{query:"creme",budget:20})[0].variant.id,"a");
 assert.deepEqual(recommend(products,{query:"100 ml"}),[]);
 assert.deepEqual(recommend(products,{category:"perfume",budget:10}),[]);
 assert.deepEqual(recommend(products,{budget:-1}),[]);
 assert.deepEqual(recommend(products,{query:"inexistant"}),[]);
 assert.equal(recommend(products,{limit:1})[0].product.slug,"perfume");
 const two={...products[0],variants:[...products[0].variants,{id:"larger",name:"200 ml",price:40,limit:1}]};
 assert.equal(recommend([two],{query:"200 ml"})[0].variant.id,"larger");
});
const now=new Date("2026-11-30T11:00:00Z");
const orders=Array.from({length:14},(_,i)=>({id:String(i),isPaid:true,status:"FULFILLED",created:"2026-11-15T12:00:00Z"}));
test("forecast uses complete UTC days, deduplicates and excludes unpaid or canceled orders",()=>{
 const f=forecastOrders([...orders,orders[0],{id:"cancel",isPaid:true,status:"CANCELED",created:"2026-11-15"},{id:"unpaid",isPaid:false,status:"UNFULFILLED",created:"2026-11-15"},{id:"today",isPaid:true,status:"FULFILLED",created:"2026-11-30"}],now);
 assert.equal(f.observed,14);assert.equal(f.expectedSevenDays,3.5);assert.equal(f.history.length,28);assert.equal(f.forecast.length,7);assert.equal(f.forecast[0].date,"2026-11-30");assert.ok(Number.isFinite(f.holdoutMae));
 assert.equal(forecastOrders([],now).expectedSevenDays,null);
});
const inventory=[{name:"Crème",variants:[{id:"1",name:"50 ml",trackInventory:true,quantityAvailable:0},{id:"2",name:"100 ml",trackInventory:false,quantityAvailable:0},{id:"3",name:"200 ml",trackInventory:true,quantityAvailable:6}]}];
test("stock agent ignores untracked and healthy variants",()=>assert.deepEqual(stockAlerts(inventory),[{name:"Crème",variant:"50 ml",available:0}]));
test("agents query read-only paginated Saleor data without customer identity",async()=>{
 const seen=[];
 const report=await runAgents({url:"https://example.test/graphql/",token:"token",channel:"tn"},async(url,opts)=>{
  const {query,variables}=JSON.parse(opts.body);seen.push(query);
  assert.equal(variables.channel,"tn");assert.doesNotMatch(query,/mutation|userEmail|shippingAddress/);
  const isOrders=query.includes("IntelligenceDemand");
  if(isOrders)assert.equal(variables.from,"2026-11-02");
  const rows=isOrders?(variables.after?orders.slice(7):orders.slice(0,7)):inventory;
  return {ok:true,json:async()=>({data:{[isOrders?"orders":"products"]:{edges:rows.map(node=>({node})),pageInfo:{hasNextPage:isOrders&&!variables.after,endCursor:"second"}}}})};
 },now);
 assert.equal(report.demand.observed,14);assert.equal(report.stock.length,1);assert.equal(seen.length,3);
});
test("model receives aggregates only and errors propagate",async()=>{
 const report={demand:forecastOrders(orders,now),stock:stockAlerts(inventory)};
 const brief=await generateBrief(report,{key:"test",model:"configured"},async(url,opts)=>{
  assert.equal(url,"https://api.openai.com/v1/chat/completions");
  const input=JSON.parse(opts.body);const data=JSON.parse(input.messages[1].content);
  assert.deepEqual(Object.keys(data),["observed","nextSevenDays","holdoutMae","lowStockVariants","outOfStockVariants"]);
  assert.equal(data.outOfStockVariants,1);
  return {ok:true,json:async()=>({choices:[{message:{content:"Vérifier le stock."}}]})};
 });
 assert.equal(brief,"Vérifier le stock.");
 await assert.rejects(generateBrief(report,{},()=>assert.fail("provider called")));
 await assert.rejects(generateBrief(report,{key:"test",model:"configured"},async()=>({ok:false})),/unavailable/);
});
