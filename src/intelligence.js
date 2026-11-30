export function recommend(products,{category="all",query="",budget=null,limit=6}={}){
 const norm=v=>String(v??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
 const words=[...new Set(norm(query).split(/\s+/).filter(Boolean))];
 if(budget!==null&&(!Number.isFinite(budget)||budget<0))return [];
 const rows=[];
 for(const p of products){
  if(category!=="all"&&p.category!==category)continue;
  const variants=(p.variants||[]).filter(v=>v.limit>0&&Number.isFinite(v.price)&&v.price>=0&&(budget===null||v.price<=budget)).sort((a,b)=>a.price-b.price);
  if(!variants.length)continue;
  const title=norm([p.name,p.label].join(" ")),body=norm([p.desc,...variants.map(v=>v.name)].join(" "));
  if(words.some(w=>!title.includes(w)&&!body.includes(w)))continue;
  const score=words.reduce((s,w)=>s+(title.includes(w)?2:1),0);
  rows.push({product:p,variant:variants[0],score});
 }
 return rows.sort((a,b)=>b.score-a.score||a.variant.price-b.variant.price||a.product.slug.localeCompare(b.product.slug)).slice(0,Math.max(0,Math.min(12,Number.isSafeInteger(limit)?limit:6)));
}

export function forecastOrders(orders,now=new Date()){
 const day=86400000,end=new Date(now);end.setUTCHours(0,0,0,0);
 const dates=Array.from({length:28},(_,i)=>new Date(+end-(28-i)*day).toISOString().slice(0,10));
 const counts=new Map(dates.map(d=>[d,0])),seen=new Set();
 for(const o of orders){
  if(typeof o.id!=="string"||!o.id||seen.has(o.id))continue;
  seen.add(o.id);
  if(!o.isPaid||["DRAFT","CANCELED"].includes(o.status))continue;
  const time=new Date(o.created);if(!Number.isFinite(+time))throw Error("Invalid order creation date");
  const date=time.toISOString().slice(0,10);
  if(counts.has(date))counts.set(date,counts.get(date)+1);
 }
 const history=dates.map(date=>({date,count:counts.get(date)})),sum=history.reduce((s,x)=>s+x.count,0);
 const nextDays=Array.from({length:7},(_,i)=>new Date(+end+i*day).toISOString().slice(0,10));
 const startMean=history.slice(0,21).reduce((s,x)=>s+x.count,0)/21;
 const mae=history.slice(21).reduce((s,x)=>s+Math.abs(x.count-startMean),0)/7;
 const mean=sum/28;
 return {history,observed:sum,method:"28-day mean",forecast:sum>=10?nextDays.map(date=>({date,expected:mean})):[],expectedSevenDays:sum>=10?mean*7:null,holdoutMae:sum>=10?mae:null};
}

export function stockAlerts(products,threshold=5){
 if(!Number.isSafeInteger(threshold)||threshold<0)throw Error("Invalid threshold");
 const result=[],seen=new Set();
 for(const p of products)for(const v of p.variants||[]){
  if(!v.trackInventory||typeof v.id!=="string"||seen.has(v.id)||!Number.isSafeInteger(v.quantityAvailable)||v.quantityAvailable<0)continue;
  seen.add(v.id);
  if(v.quantityAvailable<=threshold)result.push({name:p.name,variant:v.name,available:v.quantityAvailable});
 }
 return result.sort((a,b)=>a.available-b.available||a.name.localeCompare(b.name));
}
