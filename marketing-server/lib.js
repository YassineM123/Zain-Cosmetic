import {createHash,timingSafeEqual} from "node:crypto";
export const sha256 = value=>createHash("sha256").update(value).digest("hex");
export const equalSecret=(a,b)=>typeof a==="string"&&typeof b==="string"&&timingSafeEqual(Buffer.from(sha256(a)),Buffer.from(sha256(b)));
const validId = value=>typeof value==="string"&&/^\d{5,25}$/.test(value);
export function metadata(order){return Object.fromEntries((order.metadata||[]).map(({key,value})=>[key,value]));}
export function dateRange(from,to){
  const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||"")&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
  if(!valid(from)||!valid(to)||from>to||Date.parse(to)-Date.parse(from)>92*86400000)throw new Error("Choose a valid date range of at most 93 days.");
  return {from,to};
}
export function purchaseEvent(order,issuedAt,now=Date.now()){
  const meta=metadata(order), gross=order.total?.gross;
  if(!order.isPaid||["CANCELED","DRAFT"].includes(order.status)||(order.chargeStatus!=null&&!["FULL","OVERCHARGED"].includes(order.chargeStatus))||meta.zain_marketing_consent!=="yes")return null;
  if(gross?.currency!=="TND"||!Number.isFinite(gross.amount)||gross.amount<0)return null;
  const timestamp=Math.floor(Date.parse(issuedAt)/1000);
  if(!Number.isFinite(timestamp)||timestamp>Math.floor(now/1000)+60||timestamp<Math.floor(now/1000)-7*86400)throw new Error("Event outside Meta's accepted time window.");
  const email=String(order.userEmail||"").trim().toLowerCase(),phone=String(order.shippingAddress?.phone||"").replace(/\D/g,"");
  const user_data={};
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))user_data.em=[sha256(email)];
  if(/^216\d{8}$/.test(phone))user_data.ph=[sha256(phone)];
  if(!Object.keys(user_data).length)return null;
  return {event_name:"Purchase",event_time:timestamp,event_id:"zain-paid-"+sha256(order.id),action_source:"system_generated",user_data,
    custom_data:{currency:"TND",value:gross.amount,order_id:order.id}};
}
export function summarize(campaigns,orders){
  const rows=new Map();
  const row=id=>{if(!rows.has(id))rows.set(id,{id,name:id==="unattributed"?"Non attribué":id,spend:0,impressions:0,clicks:0,placed:0,paid:0,paidRevenue:0});return rows.get(id);};
  for(const campaign of campaigns){
    if(!validId(campaign.campaign_id))throw new Error("Invalid Meta campaign ID.");
    const r=row(campaign.campaign_id);r.name=campaign.campaign_name||r.name;
    for(const key of ["spend","impressions","clicks"]){const value=Number(campaign[key]??0);if(!Number.isFinite(value)||value<0)throw new Error("Invalid Meta metric.");r[key]+=value;}
  }
  const seen=new Set();
  for(const order of orders){
    if(!order.id||seen.has(order.id)||["DRAFT","CANCELED"].includes(order.status))continue;
    seen.add(order.id);
    const m=metadata(order),id=m.zain_marketing_consent==="yes"&&validId(m.zain_meta_campaign_id)?m.zain_meta_campaign_id:"unattributed";
    const gross=order.total?.gross;if(gross?.currency!=="TND"||!Number.isFinite(gross.amount)||gross.amount<0)throw new Error("Saleor order currency or amount is invalid.");
    const r=row(id);r.placed++;
    if(order.isPaid){r.paid++;r.paidRevenue+=gross.amount;}
  }
  return [...rows.values()].map(r=>({...r,roas:r.spend>0?r.paidRevenue/r.spend:null,cpa:r.paid>0?r.spend/r.paid:null,afterAds:r.paidRevenue-r.spend})).sort((a,b)=>b.spend-a.spend);
}
export async function graphJSON(url,options={},request=fetch){
  const response=await request(url,{...options,signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("Provider request failed.");
  const data=await response.json();if(data.errors?.length||data.error)throw new Error("Provider returned an error.");return data;
}
export async function loadMeta(config,range,request=fetch){
  const root="https://graph.facebook.com/"+config.version+"/act_"+config.account;
  const headers={Authorization:"Bearer "+config.metaToken};
  const account=await graphJSON(root+"?fields=currency",{headers},request);
  if(account.currency!=="TND")throw new Error("Meta account currency must be TND; no implicit FX conversion.");
  const rows=[];let after=null;
  for(let page=0;page<100;page++){
    const query=new URLSearchParams({level:"campaign",fields:"campaign_id,campaign_name,spend,impressions,clicks",time_range:JSON.stringify({since:range.from,until:range.to}),limit:"100"});
    if(after)query.set("after",after);
    const data=await graphJSON(root+"/insights?"+query,{headers},request);
    if(!Array.isArray(data.data))throw new Error("Invalid Meta response.");
    rows.push(...data.data);
    if(!data.paging?.next)return rows;
    const cursor=data.paging?.cursors?.after;if(!cursor||cursor===after)throw new Error("Invalid Meta pagination.");after=cursor;
  }
  throw new Error("Meta result exceeds pagination limit.");
}
export const ordersQuery=`query MarketingOrders($channel:String!,$after:String,$from:Date!,$to:Date!){
 orders(first:100,after:$after,channel:$channel,filter:{created:{gte:$from,lte:$to}}){
 pageInfo{hasNextPage endCursor} edges{node{id status isPaid total{gross{amount currency}} metadata{key value}}}
 }}`;
export const orderQuery=`query MarketingPaidOrder($id:ID!){order(id:$id){id status isPaid chargeStatus channel{slug} total{gross{amount currency}} metadata{key value} userEmail shippingAddress{phone}}}`;
export async function saleor(config,query,variables,request=fetch){
  const data=await graphJSON(config.saleorUrl,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.saleorToken},body:JSON.stringify({query,variables})},request);
  if(!data.data)throw new Error("Invalid Saleor response.");return data.data;
}
export async function loadOrders(config,range,request=fetch){
  const rows=[];let after=null;
  for(let page=0;page<100;page++){
    const data=await saleor(config,ordersQuery,{channel:config.channel,after,from:range.from,to:range.to},request);
    const result=data.orders;if(!Array.isArray(result?.edges)||!result.pageInfo)throw new Error("Invalid Saleor response.");
    rows.push(...result.edges.map(edge=>edge.node));
    if(!result.pageInfo.hasNextPage)return rows;
    const cursor=result.pageInfo.endCursor;if(!cursor||cursor===after)throw new Error("Invalid Saleor pagination.");after=cursor;
  }
  throw new Error("Saleor result exceeds pagination limit.");
}
export async function sendPurchase(config,event,request=fetch){
  const body={data:[event],...(config.testCode?{test_event_code:config.testCode}:{})};
  const result=await graphJSON("https://graph.facebook.com/"+config.version+"/"+config.pixel+"/events",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.capiToken},body:JSON.stringify(body)},request);
  if(result.events_received!==1)throw new Error("Meta did not acknowledge the event.");
}
