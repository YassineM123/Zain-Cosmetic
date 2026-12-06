import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProduct, loadCatalog, readCart, reconcileCart, cartReferences, addCartItem, prepareCheckout, selectDelivery, refreshQuote, completeCheckout, CommerceError, hasPendingOrder, beginOrderAttempt, finishOrderAttempt, filterCatalog } from "../src/commerce.js";

const money=(amount,currency="TND")=>({amount,currency});
const variant=(id,amount,quantityAvailable=5,currency="TND")=>({id,name:id,trackInventory:true,quantityAvailable,pricing:{price:{gross:money(amount,currency)}}});
const node=(overrides={})=>({slug:"cream",name:"Crème",category:{slug:"skin",name:"Soins"},isAvailable:true,description:'{"blocks":[{"data":{"text":"Un <b>soin</b>"}}]}',variants:[variant("50ml",18.9),variant("100ml",25,2)],defaultVariant:{id:"50ml"},...overrides});
const product=normalizeProduct(node());
const cart=[{...reconcileCart([{slug:"cream",variantId:"100ml",qty:2}],[product])[0]}];
const form={fullName:"Test Client",email:"test@example.com",phone:"+21620123456",governorate:"Tunis",delegation:"Le Bardo",postalCode:"2000",address:"Rue de test"};
const checkout={id:"checkout",subtotalPrice:{gross:money(50)},shippingPrice:{gross:money(8)},totalPrice:{gross:money(58)}};

test("catalog uses actual variant prices, stock and description",()=>{
 assert.equal(product.price,18.9);assert.equal(product.variants[1].price,25);assert.equal(product.variants[1].limit,2);assert.equal(product.desc,"Un soin");
});
test("product gallery lists every product image and falls back to the thumbnail",()=>{
 const media=[{url:"http://localhost:8000/thumbnail/a/1024/",alt:"A",type:"IMAGE"},{url:"https://youtu.be/x",alt:"",type:"VIDEO"},{url:"/thumbnail/b/1024/",alt:"B",type:"IMAGE"}];
 const withMedia=normalizeProduct(node({thumbnail:{url:"http://localhost:8000/thumbnail/a/512/"},media}));
 assert.deepEqual(withMedia.images,["http://localhost:8000/thumbnail/a/1024/","http://localhost:8000/thumbnail/b/1024/"]);
 assert.equal(withMedia.image,"http://localhost:8000/thumbnail/a/512/");
 assert.deepEqual(normalizeProduct(node({thumbnail:{url:"http://localhost:8000/t.jpg"}})).images,["http://localhost:8000/t.jpg"]);
});
test("unavailable product cannot be purchased",()=>assert.equal(normalizeProduct(node({isAvailable:false})).limit,0));
test("foreign currency is rejected",()=>assert.equal(normalizeProduct(node({variants:[variant("usd",10,2,"USD")]})),null));
test("stock and quantity limits are enforced",()=>{
 const p=normalizeProduct(node({variants:[{...variant("50ml",10,8),quantityLimitPerCustomer:2}]}));
 assert.equal(addCartItem([],p,10)[0].qty,2);
 assert.deepEqual(addCartItem([],p,1,"unknown"),[]);
 assert.deepEqual(addCartItem([],normalizeProduct(node({isAvailable:false})),1),[]);
});
test("variants remain independent and cart is repriced from catalog",()=>{
 let entries=addCartItem([],product,2,"50ml");entries=addCartItem(entries,product,1,"100ml");
 entries=addCartItem(entries,product,5,"100ml");
 const updated=normalizeProduct(node({variants:[variant("50ml",20),variant("100ml",26,1)]}));
 const lines=reconcileCart(entries,[updated]);
 assert.deepEqual(lines.map(x=>[x.variantId,x.qty,x.price]),[["50ml",2,20],["100ml",1,26]]);
 assert.deepEqual(cartReferences(lines),[{slug:"cream",variantId:"50ml",qty:2},{slug:"cream",variantId:"100ml",qty:1}]);
});
test("legacy ambiguous cart entries are not assigned arbitrary variants",()=>{
 assert.deepEqual(reconcileCart([{slug:"cream",qty:1}],[product]),[]);
 const single=normalizeProduct(node({variants:[variant("only",10)]}));
 assert.equal(reconcileCart([{slug:"cream",qty:1}],[single])[0].variantId,"only");
});
test("invalid storage and invalid entries are handled",()=>{
 assert.deepEqual(readCart({getItem:()=>"{broken"}),[]);
 assert.deepEqual(readCart({getItem:()=>'[{"slug":"cream","qty":-1},null,{"slug":"cream","qty":2,"price":1}]'}),[{slug:"cream",variantId:null,qty:2}]);
});
test("catalog fetches each page and preserves real product records",async()=>{
 let calls=0;const items=await loadCatalog(async(q,v)=>({products:{edges:[{node:node({slug:++calls===1?"first":"second"})}],pageInfo:{hasNextPage:calls===1,endCursor:"cursor"}}}));
 assert.equal(calls,2);assert.deepEqual(items.map(x=>x.slug),["first","second"]);
});
test("catalog rejects repeated cursor",async()=>{
 await assert.rejects(loadCatalog(async()=>({products:{edges:[],pageInfo:{hasNextPage:true,endCursor:"same"}}})),CommerceError);
});
test("checkout sends actual selected variant, real address and email; calculates delivery explicitly",async()=>{
 const calls=[];const result=await prepareCheckout(cart,form,async(q,v)=>{
  calls.push([q,v]);return calls.length===1?{checkoutCreate:{checkout:{id:"checkout"},errors:[]}}:{deliveryOptionsCalculate:{deliveries:[{id:"disabled",shippingMethod:{active:false}},{id:"delivery",shippingMethod:{active:true,name:"Livraison",price:money(8)}}],errors:[]}};
 });
 assert.deepEqual(calls[0][1].input.lines,[{variantId:"100ml",quantity:2}]);
 assert.equal(calls[0][1].input.email,form.email);assert.equal(calls[0][1].input.shippingAddress.postalCode,"2000");
 assert.match(calls[1][0],/deliveryOptionsCalculate/);assert.deepEqual(result,{id:"checkout",methods:[{id:"delivery",name:"Livraison",price:8}]});
});
test("checkout keeps the governorate in a field Saleor stores for Tunisia",async()=>{
 // Saleor's TN address format only keeps name, street address, postal code and city; area fields are discarded.
 let input;await prepareCheckout(cart,form,async(q,v)=>{input??=v.input;return input===v.input?{checkoutCreate:{checkout:{id:"checkout"},errors:[]}}:{deliveryOptionsCalculate:{deliveries:[{id:"d",shippingMethod:{active:true,name:"L",price:money(7)}}],errors:[]}};});
 for(const address of [input.shippingAddress,input.billingAddress]){
  assert.equal(address.city,"Le Bardo");assert.equal(address.streetAddress2,"Tunis");
  assert.equal(address.cityArea,undefined);assert.equal(address.countryArea,undefined);
 }
});
test("checkout rejects invalid quantities before requests",async()=>await assert.rejects(prepareCheckout([{...cart[0],qty:3}],form,()=>assert.fail("network called")),CommerceError));
test("checkout stops on mutation errors",async()=>await assert.rejects(prepareCheckout(cart,form,async()=>({checkoutCreate:{errors:[{message:"Out of stock"}]}})),/Out of stock/));
test("checkout stops if no delivery is active",async()=>{
 let n=0;await assert.rejects(prepareCheckout(cart,form,async()=>++n===1?{checkoutCreate:{checkout:{id:"checkout"},errors:[]}}:{deliveryOptionsCalculate:{deliveries:[],errors:[]}}),/Aucune livraison/);
});
test("delivery quote and refresh use server total",async()=>{
 const q=await selectDelivery("checkout","delivery",async(query,variables)=>{assert.equal(variables.deliveryMethodId,"delivery");return {checkoutDeliveryMethodUpdate:{checkout,errors:[]}};});
 assert.deepEqual(q,{subtotal:50,shipping:8,total:58});
 assert.deepEqual(await refreshQuote("checkout",async()=>({checkout})),q);
});
test("foreign currency quote cannot be confirmed",async()=>await assert.rejects(refreshQuote("checkout",async()=>({checkout:{...checkout,totalPrice:{gross:money(58,"USD")}}})),CommerceError));
test("completion requires a real order",async()=>{
 assert.deepEqual(await completeCheckout("checkout",async()=>({checkoutComplete:{order:{id:"order",number:"123"},errors:[],confirmationNeeded:false}})),{id:"order",number:"123"});
 await assert.rejects(completeCheckout("checkout",async()=>({checkoutComplete:{order:null,errors:[],confirmationNeeded:false}})));
 await assert.rejects(completeCheckout("checkout",async()=>({checkoutComplete:{order:null,errors:[{message:"Payment required"}]}})),CommerceError);
});

test("checkout rejects fabricated or incomplete contact information",async()=>{
 await assert.rejects(prepareCheckout(cart,{...form,email:"invalid"},()=>assert.fail("network called")),CommerceError);
 await assert.rejects(prepareCheckout(cart,{...form,postalCode:""},()=>assert.fail("network called")),CommerceError);
});

function memoryStorage() {
 const values = new Map();
 return { getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,value), removeItem: key => values.delete(key), values };
}
test("pending order survives remount and prevents repeat confirmation",()=>{
 const storage=memoryStorage();
 assert.equal(hasPendingOrder(storage),false);
 assert.equal(beginOrderAttempt(storage),true);
 assert.equal(hasPendingOrder(storage),true);
 assert.equal(beginOrderAttempt(storage),false);
 assert.deepEqual([...storage.values.entries()],[["zain-order-pending","1"]]);
 assert.equal(finishOrderAttempt(storage),true);
 assert.equal(hasPendingOrder(storage),false);
 assert.equal(beginOrderAttempt(storage),true);
});
test("order confirmation fails closed if persistent storage is unavailable",()=>{
 const storage={getItem:()=>null,setItem:()=>{throw new Error("storage unavailable");}};
 assert.throws(()=>beginOrderAttempt(storage),/storage unavailable/);
 assert.equal(hasPendingOrder({getItem:()=>{throw new Error("storage unavailable");}}),false);
 assert.equal(finishOrderAttempt({removeItem:()=>{throw new Error("storage unavailable");}}),false);
});

test("catalog filters by accent-insensitive search, variant and category",()=>{
 const second=normalizeProduct(node({slug:"perfume",name:"Parfum",category:{slug:"perfume",name:"Parfums"},variants:[variant("100ml",15)]}));
 assert.deepEqual(filterCatalog([product,second],{query:"creme 50ml"}).map(p=>p.slug),["cream"]);
 assert.deepEqual(filterCatalog([product,second],{category:"perfume",query:"parfum"}).map(p=>p.slug),["perfume"]);
 assert.deepEqual(filterCatalog([product,second],{query:"inexistant"}),[]);
});
test("catalog availability and price sorting preserve original order",()=>{
 const unavailable=normalizeProduct(node({slug:"sold-out",variants:[variant("only",10,0)]}));
 const expensive=normalizeProduct(node({slug:"premium",variants:[variant("only",50)]}));
 const catalogue=[expensive,product,unavailable];
 assert.deepEqual(filterCatalog(catalogue,{inStock:true}).map(p=>p.slug),["premium","cream"]);
 assert.deepEqual(filterCatalog(catalogue,{sort:"price-asc"}).map(p=>p.slug),["sold-out","cream","premium"]);
 assert.deepEqual(filterCatalog(catalogue,{sort:"price-desc",inStock:true}).map(p=>p.slug),["premium","cream"]);
 assert.deepEqual(catalogue.map(p=>p.slug),["premium","cream","sold-out"]);
});
