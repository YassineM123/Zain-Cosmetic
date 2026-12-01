import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {openLogistics,eligibleFulfillment,verifyOwner,syncTracking,verifyCarrier,bookShipment,notifyShipment,publicDetails} from "../logistics/lib.js";
import {logisticsRequest} from "../src/logistics.js";
const config={url:"https://saleor.example/graphql/",token:"staff",channel:"tn"};
const fulfillment={id:"f1",status:"FULFILLED",trackingNumber:"",lines:[{quantity:1,orderLine:{productName:"Crème",variantName:"50 ml"}}]};
const order={id:"o1",number:"123",status:"FULFILLED",isPaid:true,channel:{slug:"tn"},total:{gross:{currency:"TND",amount:25}},shippingAddress:{firstName:"Test",lastName:"Client",phone:"+21620123456",streetAddress1:"Rue",city:"Tunis",postalCode:"1000",country:{code:"TN"}},fulfillments:[fulfillment]};
const response=data=>({ok:true,json:async()=>data});
test("only eligible actual Saleor fulfillment can ship",()=>{
 assert.equal(eligibleFulfillment(order,"f1"),fulfillment);assert.throws(()=>eligibleFulfillment({...order,status:"CANCELED"},"f1"));assert.throws(()=>eligibleFulfillment(order,"foreign"));
});
test("shipment reservation is unique, uncertain requires reconciliation",()=>{
 const s=openLogistics(":memory:");try{const x=s.begin("o1","f1","Carrier",100);assert.throws(()=>s.begin("o1","f1","Carrier"));s.uncertain(x.id);assert.equal(s.get(x.id).state,"uncertain");s.register(x.id,"TRACK",110);assert.equal(s.get(x.id).tracking,"TRACK");assert.throws(()=>s.register(x.id,"OTHER"));}finally{s.close();}
});
test("signed carrier events, replay, late event and invalid transition",()=>{
 const secret="x".repeat(32),raw=Buffer.from('{"test":true}'),sig="sha256="+createHmac("sha256",secret).update(raw).digest("hex");assert.equal(verifyCarrier(raw,sig,secret),true);assert.equal(verifyCarrier(Buffer.from("different"),sig,secret),false);
 const s=openLogistics(":memory:");try{const x=s.begin("o1","f1","Carrier",100);s.register(x.id,"TRACK",110);const event={eventId:"e1",state:"in_transit",at:120};assert.equal(s.event(x.id,event,200).changed,true);assert.equal(s.event(x.id,event,200).changed,false);assert.equal(s.event(x.id,{eventId:"e2",state:"delivered",at:130},200).changed,true);assert.equal(s.event(x.id,{eventId:"e3",state:"in_transit",at:125},200).changed,false);assert.equal(s.event(x.id,{eventId:"e4",state:"failed",at:140},200).changed,false);assert.equal(s.get(x.id).state,"delivered");}finally{s.close();}
});
test("ownership is verified using customer token and channel, not staff token",async()=>{
 const request=async(url,opts)=>{assert.equal(opts.headers.Authorization,"Bearer customer");return response({data:{me:{id:"u1",isStaff:false},order:{id:"o1",status:"FULFILLED",channel:{slug:"tn"},user:{id:"u1"}}}});};
 assert.equal((await verifyOwner(config,"o1","customer",request)).user,"u1");
 await assert.rejects(verifyOwner(config,"o1","customer",async()=>response({data:{me:{id:"u2",isStaff:false},order:{...order,user:{id:"u1"}}}})));
});
test("carrier adapter sends real reference and idempotency key, never invents tracking",async()=>{
 const shipment={id:"ref",carrier:"Carrier"},bridge={url:"https://carrier.example/book",token:"secret"};
 assert.equal(await bookShipment(order,fulfillment,shipment,bridge,async(url,opts)=>{assert.equal(opts.headers["Idempotency-Key"],"ref");const b=JSON.parse(opts.body);assert.equal(b.recipient.country,"TN");assert.equal(b.items[0].quantity,1);assert.equal("cod" in b,false);return response({reference:"ref",trackingNumber:"TRACK"});}),"TRACK");
 await assert.rejects(bookShipment(order,fulfillment,shipment,bridge,async()=>response({reference:"wrong",trackingNumber:"TRACK"})));
 await assert.rejects(bookShipment({...order,isPaid:false},fulfillment,shipment,bridge,()=>assert.fail("unpaid booking attempted")));
});
test("Saleor tracking sync does not overwrite a different existing reference",async()=>{
 const s={order_id:"o1",fulfillment_id:"f1",tracking:"TRACK"};let calls=0;
 const request=async(url,opts)=>{const body=JSON.parse(opts.body);calls++;if(calls===1)return response({data:{order}});assert.deepEqual(body.variables.input,{trackingNumber:"TRACK",notifyCustomer:false});return response({data:{orderFulfillmentUpdateTracking:{fulfillment:{id:"f1",trackingNumber:"TRACK"},errors:[]}}});};
 assert.equal(await syncTracking(config,s,request),true);assert.equal(calls,2);
 await assert.rejects(syncTracking(config,s,async()=>response({data:{order:{...order,fulfillments:[{...fulfillment,trackingNumber:"OTHER"}]}}})),/differs/);
});
test("notification requires consent, provider acknowledgement and no duplicate send",async()=>{
 const s=openLogistics(":memory:");try{const x=s.begin("o1","f1","Carrier",100);s.register(x.id,"TRACK",110);const r=s.event(x.id,{eventId:"e1",state:"in_transit",at:120},200).shipment;
 const meta={token:"key",phoneId:"1234",version:"v23.0",language:"fr",templates:{in_transit:"shipment_update"}};
 assert.equal(await notifyShipment(s,r,meta,config,()=>assert.fail("no consent")),false);
 s.consent(x.id,true,"Verified customer opt-in");let calls=0;
 const request=async(url,opts)=>{calls++;if(calls===1)return response({data:{order}});const body=JSON.parse(opts.body);assert.equal(body.type,"template");assert.equal(body.to,"21620123456");return response({messages:[{id:"wamid.test"}]});};
 assert.equal(await notifyShipment(s,r,meta,config,request),true);assert.equal(await notifyShipment(s,r,meta,config,request),false);assert.equal(calls,2);assert.equal(s.notices(x.id)[0].status,"accepted");
 s.consent(x.id,false,"");const delivered=s.event(x.id,{eventId:"e2",state:"delivered",at:130},200).shipment;assert.equal(await notifyShipment(s,delivered,{...meta,templates:{delivered:"done"}},config,()=>assert.fail("revoked")),false);
 }finally{s.close();}
});
test("return workflow is persisted and cannot skip receipt, public output redacts notes",()=>{
 const s=openLogistics(":memory:");try{const id=s.requestReturn("o1","Product damaged");assert.throws(()=>s.requestReturn("o1","Another reason"));assert.throws(()=>s.advanceReturn(id,"closed","too soon"));s.advanceReturn(id,"approved","Verified policy");s.advanceReturn(id,"received","Inspected parcel");s.advanceReturn(id,"closed","Saleor reference");const p=publicDetails(s,"o1");assert.equal(p.returns[0].state,"closed");assert.equal("reason" in p.returns[0],false);assert.deepEqual(publicDetails(s,"o2").returns,[]);}finally{s.close();}
});
test("customer logistics client uses bearer and rejects false acknowledgement",async()=>{
 const s={token:"customer"};const p=await logisticsRequest("return",s,"o1","Reason",async(url,opts)=>{assert.equal(url,"/logistics-api/return");assert.equal(opts.headers.Authorization,"Bearer customer");assert.equal(JSON.parse(opts.body).orderId,"o1");return response({shipments:[],returns:[{id:"ret"}],returnId:"ret"});});assert.equal(p.returnId,"ret");await assert.rejects(logisticsRequest("details",s,"o1",null,async()=>response({ok:true})));
});
