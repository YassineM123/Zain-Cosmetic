import {dateRange,summarize,loadMeta} from "../marketing-server/lib.js";
import {gql} from "../crm/lib.js";
import {DatabaseSync} from "node:sqlite";
import {readFile,stat} from "node:fs/promises";
const DAY=86400000, day=t=>new Date(t).toISOString().slice(0,10);
const valid=o=>o?.id&&!["DRAFT","CANCELED","EXPIRED"].includes(o.status);
const unique=rows=>[...new Map(rows.filter(valid).map(o=>[o.id,o])).values()];
const mills=m=>{if(m?.currency!=="TND"||!Number.isFinite(m.amount)||m.amount<0||!Number.isSafeInteger(Math.round(m.amount*1000)))throw Error("Invalid TND amount");return Math.round(m.amount*1000);};
const money=m=>m/1000;
const ratio=(a,b)=>b>0?a/b:null;
export const queries={
 orders:`query AnalyticsOrders($channel:String!,$after:String,$from:Date!,$to:Date!){orders(first:50,after:$after,channel:$channel,filter:{created:{gte:$from,lte:$to}}){pageInfo{hasNextPage endCursor} edges{node{id created status isPaid user{id} total{gross{amount currency} net{amount currency}} totalRefunded{amount currency} metadata{key value} lines{id productName productVariantId variantName quantity totalPrice{net{amount currency}}}}}}}`,
 stock:`query AnalyticsStock($channel:String!,$after:String){products(first:50,after:$after,channel:$channel){pageInfo{hasNextPage endCursor} edges{node{name variants{id name trackInventory quantityAvailable}}}}}`
};
export function ranges(from,to,compare="previous",now=new Date()){
 const end=day(+now-DAY),start=day(Date.parse(end)-6*DAY);
 const current=dateRange(from||start,to||end);
 if(current.to>end||!["previous","year"].includes(compare))throw Error("Choose complete dates and valid comparison");
 const length=(Date.parse(current.to)-Date.parse(current.from))/DAY+1;
 let previous;
 if(compare==="previous")previous={from:day(Date.parse(current.from)-length*DAY),to:day(Date.parse(current.from)-DAY)};
 else{
  // Shift start by 364 days to preserve weekdays and exactly equal duration.
  previous={from:day(Date.parse(current.from)-364*DAY),to:day(Date.parse(current.to)-364*DAY)};
 }
 return {current,previous,length,compare};
}
export function delta(current,previous){
 if(current===null||previous===null)return {current,previous,absolute:null,percent:null};
 return {current,previous,absolute:current-previous,percent:previous===0?null:(current-previous)/Math.abs(previous)*100};
}
async function pages(config,query,variables,field,request){
 let after=null;const seen=new Set(),rows=[];
 for(let i=0;i<100;i++){
  const data=(await gql(config,query,{channel:config.channel,...variables,after},request))[field];
  if(!Array.isArray(data?.edges)||!data.pageInfo)throw Error("Invalid page");
  rows.push(...data.edges.map(e=>e.node));
  if(!data.pageInfo.hasNextPage)return rows;
  after=data.pageInfo.endCursor;if(!after||seen.has(after))throw Error("Invalid cursor");seen.add(after);
 }
 throw Error("Result limit exceeded");
}
export async function orders(config,range,request=fetch){
 const data=await pages(config,queries.orders,range,"orders",request);
 if(data.some(o=>!o?.id||!Number.isFinite(Date.parse(o.created))))throw Error("Invalid order record");
 return unique(data.filter(o=>{const d=day(Date.parse(o.created));return d>=range.from&&d<=range.to;}));
}
export function sales(rows,range){
 const all=unique(rows),paid=all.filter(o=>o.isPaid),series=new Map();
 for(let t=Date.parse(range.from);t<=Date.parse(range.to);t+=DAY)series.set(day(t),{date:day(t),orders:0,paid:0,gross:0});
 let gross=0,refund=0,units=0;
 for(const o of all){const p=series.get(day(Date.parse(o.created)));if(!p)throw Error("Order outside range");p.orders++;
  if(!o.isPaid)continue;const value=mills(o.total.gross);gross+=value;refund+=mills(o.totalRefunded);p.paid++;p.gross+=value;
  for(const l of o.lines||[]){if(!Number.isSafeInteger(l.quantity)||l.quantity<1)throw Error("Invalid quantity");units+=l.quantity;}
 }
 return {placed:all.length,paid:paid.length,gross:money(gross),refunds:money(refund),grossAfterRefunds:money(gross-refund),aov:paid.length?money(gross)/paid.length:null,paidRate:ratio(paid.length,all.length),units,series:[...series.values()].map(p=>({...p,gross:money(p.gross)}))};
}
export function validateCosts(raw){
 const data=JSON.parse(raw);
 if(data?.currency!=="TND"||!data.lines||Array.isArray(data.lines)||typeof data.lines!=="object"||!data.orders||Array.isArray(data.orders)||typeof data.orders!=="object")throw Error("Invalid historical cost ledger");
 for(const cost of [...Object.values(data.lines),...Object.values(data.orders)])if(!Number.isSafeInteger(cost)||cost<0)throw Error("Costs must be nonnegative TND millimes");
 return data;
}
export function margin(rows,ledger){
 const paid=unique(rows).filter(o=>o.isPaid),products=new Map();let known=0,eligible=0,coveredOrders=0,net=0,cost=0;
 for(const o of paid){
  // Refunds lack per-line cost recovery allocation; do not report their product margin.
  const refundable=mills(o.totalRefunded)>0||["PARTIALLY_RETURNED","RETURNED"].includes(o.status);
  const lines=o.lines||[];let complete=!!ledger&&!refundable&&lines.length>0&&Object.hasOwn(ledger.orders,o.id),orderNet=0,orderCost=0;
  for(const l of lines){
   const id=l.productVariantId||"deleted:"+l.productName+":"+l.variantName,r=products.get(id)||{id,name:l.productName+" — "+l.variantName,units:0,net:0,cost:0,covered:0,total:0,margin:null};
   const value=mills(l.totalPrice.net);r.units+=l.quantity;r.net+=value;r.total++;eligible++;
   const recorded=ledger&&Object.hasOwn(ledger.lines,l.id)&&!refundable;
   if(recorded){const c=ledger.lines[l.id];known++;r.covered++;r.cost+=c;orderCost+=c;orderNet+=value;}else complete=false;
   products.set(id,r);
  }
  if(complete){coveredOrders++;net+=orderNet;cost+=orderCost+ledger.orders[o.id];}
 }
 const complete=paid.length>0&&coveredOrders===paid.length;
 return {coverage:eligible?known/eligible:null,coveredOrders,paidOrders:paid.length,contribution:complete?money(net-cost):null,products:[...products.values()].map(r=>({...r,net:money(r.net),cost:r.covered===r.total?money(r.cost):null,margin:r.covered===r.total?money(r.net-r.cost):null})).sort((a,b)=>b.net-a.net)};
}
export function rfm(rows,asOf){
 const groups=new Map();let guest=0;
 for(const o of unique(rows).filter(x=>x.isPaid)){
  if(!o.user?.id){guest++;continue;}
  const date=day(Date.parse(o.created)),r=groups.get(o.user.id)||{last:date,f:0,m:0};r.last=date>r.last?date:r.last;r.f++;r.m+=mills(o.total.gross)-mills(o.totalRefunded);groups.set(o.user.id,r);
 }
 const segments={champions:0,loyal:0,new:0,atRisk:0,other:0};for(const r of groups.values()){
  const recency=(Date.parse(asOf)-Date.parse(r.last))/DAY;
  const label=recency<=30&&r.f>=3&&r.m>=100000?"champions":recency<=60&&r.f>=2?"loyal":recency<=30&&r.f===1?"new":recency>60?"atRisk":"other";segments[label]++;
 }
 return {customers:groups.size,guestOrders:guest,segments};
}
export function marketingMetrics(meta,orders){
 const rows=summarize(meta,unique(orders)),spend=rows.reduce((n,r)=>n+r.spend,0),attributed=rows.filter(r=>r.id!=="unattributed"),revenue=attributed.reduce((n,r)=>n+r.paidRevenue,0),paid=attributed.reduce((n,r)=>n+r.paid,0);
 const clicks=rows.reduce((n,r)=>n+r.clicks,0),impressions=rows.reduce((n,r)=>n+r.impressions,0);
 return {spend,revenue,roas:ratio(revenue,spend),cpa:ratio(spend,paid),ctr:ratio(clicks,impressions),rows};
}
export function logistics(path,range){
 if(!path)return null;let db;try{db=new DatabaseSync(path,{readOnly:true});db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=1000");
  const start=Date.parse(range.from),end=Date.parse(range.to)+DAY;
  const returns=db.prepare("SELECT count(*) n FROM returns WHERE created>=? AND created<?").get(start,end).n;
  // Current state snapshot only, because event rows can include rejected/late transitions.
  const states=db.prepare("SELECT state,count(*) n FROM shipments GROUP BY state").all();
  return {returnRequests:Number(returns),snapshot:Object.fromEntries(states.map(r=>[r.state,Number(r.n)]))};
 }finally{db?.close();}
}
export function forecast(rows,asOf){
 const end=Date.parse(asOf),range={from:day(end-55*DAY),to:asOf};
 const history=sales(rows,range).series.map(x=>x.paid);
 const train=history.slice(0,42),holdout=history.slice(42);
 if(train.reduce((a,b)=>a+b,0)<20)return {history,method:null,mae:null,forecast:[]};
 const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const predict=(xs,method,i)=>method==="weekday"?mean(xs.filter((_,j)=>j%7===i%7)):mean(xs);
 const score=method=>mean(holdout.map((actual,i)=>Math.abs(actual-predict(train,method,42+i))));
 const method=score("weekday")<score("mean")?"weekday":"mean";
 return {history,method,mae:score(method),forecast:Array.from({length:7},(_,i)=>({date:day(end+(i+1)*DAY),expected:predict(history,method,56+i)}))};
}
export function replenishment(rows,products,lead=7,safety=3){
 if(!Number.isSafeInteger(lead)||lead<1||lead>90||!Number.isSafeInteger(safety)||safety<0||safety>30)throw Error("Invalid supply assumptions");
 const demand=new Map();
 for(const o of unique(rows).filter(o=>o.isPaid&&!["RETURNED","PARTIALLY_RETURNED"].includes(o.status)&&mills(o.totalRefunded)===0))for(const l of o.lines||[])if(l.productVariantId&&Number.isSafeInteger(l.quantity)&&l.quantity>0)demand.set(l.productVariantId,(demand.get(l.productVariantId)||0)+l.quantity);
 const result=[],seen=new Set();
 for(const p of products)for(const v of p.variants||[]){
  if(!v.trackInventory||seen.has(v.id)||!Number.isSafeInteger(v.quantityAvailable)||v.quantityAvailable<0)continue;seen.add(v.id);
  const sold=demand.get(v.id)||0,rate=sold/28,available=v.quantityAvailable;
  result.push({id:v.id,name:p.name+" — "+v.name,available,sold,coverage:rate?available/rate:null,reorder:rate?Math.max(0,Math.ceil(rate*(lead+safety))-available):null});
 }
 return result.sort((a,b)=>(b.reorder??-1)-(a.reorder??-1));
}
const capture=async fn=>{try{return {status:"ok",data:await fn()};}catch{return {status:"unavailable",data:null};}};
function bounded(request){const timeout=AbortSignal.timeout(25000);return (url,opts={})=>request(url,{...opts,redirect:"error",signal:opts.signal?AbortSignal.any([opts.signal,timeout]):timeout});}
export async function buildBI(config,range,request=fetch){
 const call=bounded(request),saleor={url:config.saleor?.saleorUrl,token:config.saleor?.saleorToken,channel:config.saleor?.channel};
 const configured=!!(saleor.url&&saleor.token),missing={status:"not_configured",data:null};
 const a=configured?capture(()=>orders(saleor,range.current,call)):Promise.resolve(missing);
 const b=configured?capture(()=>orders(saleor,range.previous,call)):Promise.resolve(missing);
 const ledger=config.costFile?await capture(async()=>{const info=await stat(config.costFile);if(!info.isFile()||info.size>16*1024*1024)throw Error("Cost ledger exceeds size limit");return validateCosts(await readFile(config.costFile,"utf8"));}):missing;
 const [current,previous]=await Promise.all([a,b]);
 const salesPair=await Promise.all([current,previous].map((s,i)=>s.status==="ok"?capture(()=>sales(s.data,i?range.previous:range.current)):s));
 const marginPair=await Promise.all([current,previous].map(s=>s.status==="ok"?capture(()=>margin(s.data,ledger.data)):s));
 const ads=await Promise.all([current,previous].map((s,i)=>!config.marketing?.metaToken?missing:s.status!=="ok"?{status:s.status,data:null}:capture(async()=>marketingMetrics(await loadMeta(config.marketing,i?range.previous:range.current,call),s.data))));
 const log=await Promise.all([range.current,range.previous].map(r=>config.paths?.logistics?capture(()=>logistics(config.paths.logistics,r)):Promise.resolve(missing)));
 return {range,sales:salesPair,margin:marginPair,ads,log,ledgerStatus:ledger.status};
}
export async function buildDS(config,lead,safety,request=fetch,now=new Date()){
 const end=day(+now-DAY),saleor={url:config.saleor?.saleorUrl,token:config.saleor?.saleorToken,channel:config.saleor?.channel};
 if(!saleor.url||!saleor.token)return {status:"not_configured"};
 const call=bounded(request),history=await capture(()=>orders(saleor,{from:day(Date.parse(end)-179*DAY),to:end},call));
 if(history.status!=="ok")return {status:"unavailable"};
 const slice=n=>history.data.filter(o=>day(Date.parse(o.created))>=day(Date.parse(end)-(n-1)*DAY));
 const inventory=await capture(()=>pages(saleor,queries.stock,{},"products",call));
 try{return {status:"ok",asOf:end,rfm:rfm(history.data,end),forecast:forecast(slice(56),end),stock:inventory.status==="ok"?await capture(()=>replenishment(slice(28),inventory.data,lead,safety)):inventory,lead,safety};}catch{return {status:"unavailable"};}
}
