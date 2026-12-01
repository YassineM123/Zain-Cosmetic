import test from "node:test";
import assert from "node:assert/strict";
import {login,customerOrders,authenticatedRequest,readFavorites,toggleFavorite,sendCustomerForm,register,finishAccount} from "../src/customer.js";
import {openCustomerStore,sendConfirmation} from "../customer-service/lib.js";
test("customer login rejects staff and requires server-issued token",async()=>{
 const user={id:"u1",email:"test@example.test",isStaff:false};const request=async()=>({tokenCreate:{token:"access",user,errors:[]}});
 assert.equal((await login(user.email,"password",request)).token,"access");
 await assert.rejects(login(user.email,"password",async()=>({tokenCreate:{token:"access",user:{...user,isStaff:true},errors:[]}})));
});
test("order ownership uses me and customer token, never arbitrary email",async()=>{
 const session={token:"access",user:{id:"u1"}};
 const request=async(q,v,s,t)=>{assert.equal(t,"access");assert.match(q,/me\{/);assert.deepEqual(v,{after:null});return {me:{id:"u1",isStaff:false,orders:{edges:[{node:{id:"o1",status:"FULFILLED"}}],pageInfo:{hasNextPage:false}}}};};
 assert.equal((await customerOrders(session,null,request)).orders[0].id,"o1");
 await assert.rejects(customerOrders(session,null,async()=>({me:{id:"another",isStaff:false}})));
 assert.equal(await authenticatedRequest(session,async(q,v,s,t)=>t)("q",{}),"access");
});
test("registration and password recovery links use storefront routes",async()=>{
 await register("test@example.test","password","https://shop.example",async(q,v)=>{assert.equal(v.input.redirectUrl,"https://shop.example/account/confirm");return {accountRegister:{requiresConfirmation:true,errors:[]}};});
 await finishAccount("reset","test@example.test","token","newpassword",async(q,v)=>{assert.equal(v.token,"token");return {setPassword:{errors:[]}};});
});
test("favorites are local, bounded and removable",()=>{assert.deepEqual(readFavorites({getItem:()=>"[1,\"a\",\"a\"]"}),["a"]);assert.deepEqual(toggleFavorite(["a"],"a"),[]);assert.equal(toggleFavorite(Array.from({length:200},(_,i)=>String(i)),"new").length,200);});
test("contact only reports success after backend acknowledgement",async()=>{await assert.rejects(sendCustomerForm("contact",{},async()=>({ok:true,json:async()=>({ok:true})})));assert.equal((await sendCustomerForm("contact",{},async()=>({ok:true,json:async()=>({ok:true,reference:"ref"})}))).reference,"ref");});
test("contact persists and resolves, newsletter requires consent and one-time confirmation",()=>{
 const s=openCustomerStore(":memory:");try{
 const ref=s.contact({name:"Test",email:"test@example.test",message:"Hello support"});assert.equal(s.tickets()[0].reference,ref);assert.equal(s.resolve(ref),true);assert.equal(s.tickets().length,0);
 assert.throws(()=>s.requestNewsletter({email:"test@example.test",consent:false}));
 const x=s.requestNewsletter({email:"TEST@example.test",consent:true},1000000);assert.equal(s.activeCount(),0);assert.equal(s.requestNewsletter({email:x.email,consent:true},1000001),null);
 assert.equal(s.confirm(x.confirm,1000002),true);assert.equal(s.confirm(x.confirm,1000003),false);assert.equal(s.activeCount(),1);assert.equal(s.unsubscribe(x.unsubscribe),true);assert.equal(s.activeCount(),0);
 const y=s.requestNewsletter({email:x.email,consent:true},2000000);assert.equal(s.confirm(y.confirm,2000000+86400001),false);
 }finally{s.close();}
});
test("transactional email contains both links, requires provider acknowledgment",async()=>{
 const entry={email:"test@example.test",confirm:"a".repeat(64),unsubscribe:"b".repeat(64)},config={origin:"https://shop.example",key:"key",from:"shop@example.test"};
 await sendConfirmation(entry,config,async(url,opts)=>{assert.equal(url,"https://api.resend.com/emails");const body=JSON.parse(opts.body);assert.match(body.text,/customer-api\/confirm/);assert.match(body.text,/customer-api\/unsubscribe/);return {ok:true,json:async()=>({id:"mail"})};});
 await assert.rejects(sendConfirmation(entry,config,async()=>({ok:false})));
});
