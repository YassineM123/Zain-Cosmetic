import {gql} from "../crm/lib.js";
import {forecastOrders,stockAlerts} from "../src/intelligence.js";
export const demandQuery=`query IntelligenceDemand($channel:String!,$after:String,$from:Date!,$to:Date!){orders(first:100,after:$after,channel:$channel,filter:{created:{gte:$from,lte:$to}}){pageInfo{hasNextPage endCursor} edges{node{id created status isPaid}}}}`;
export const inventoryQuery=`query IntelligenceInventory($channel:String!,$after:String){products(first:50,after:$after,channel:$channel){pageInfo{hasNextPage endCursor} edges{node{name variants{id name trackInventory quantityAvailable}}}}}`;
async function readPages(config,query,vars,field,request){
 const rows=[],seen=new Set();let after=null;
 for(let i=0;i<100;i++){
  const data=(await gql(config,query,{...vars,after},request))[field];
  if(!Array.isArray(data?.edges)||!data.pageInfo)throw Error("Invalid Saleor response");
  rows.push(...data.edges.map(e=>e.node));
  if(!data.pageInfo.hasNextPage)return rows;
  after=data.pageInfo.endCursor;
  if(!after||seen.has(after))throw Error("Invalid pagination cursor");
  seen.add(after);
 }
 throw Error("Result limit reached");
}
export async function runAgents(config,request=fetch,now=new Date()){
 const end=new Date(now);end.setUTCHours(0,0,0,0);
 const date=offset=>new Date(+end+offset*86400000).toISOString().slice(0,10);
 const [orders,products]=await Promise.all([
  readPages(config,demandQuery,{channel:config.channel,from:date(-28),to:date(-1)},"orders",request),
  readPages(config,inventoryQuery,{channel:config.channel},"products",request)
 ]);
 return {demand:forecastOrders(orders,now),stock:stockAlerts(products)};
}
export async function generateBrief(report,{key,model},request=fetch){
 if(!key||!model)throw Error("Model not configured");
 // Only aggregate counts, no names, order IDs, customer messages or personal data.
 const aggregate={observed:report.demand.observed,nextSevenDays:report.demand.expectedSevenDays,holdoutMae:report.demand.holdoutMae,lowStockVariants:report.stock.length,outOfStockVariants:report.stock.filter(x=>x.available===0).length};
 const response=await request("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model,messages:[{role:"system",content:"You are a French-language retail analyst. Use only the supplied aggregate metrics. Explain uncertainty, suggest up to three human-reviewed actions. Never invent facts, claim action was executed, or provide medical advice."},{role:"user",content:JSON.stringify(aggregate)}],max_completion_tokens:600}),signal:AbortSignal.timeout(15000),redirect:"error"});
 if(!response.ok)throw Error("AI provider unavailable");
 const data=await response.json(),text=data.choices?.[0]?.message?.content;
 if(typeof text!=="string"||!text.trim()||text.length>12000)throw Error("Invalid AI response");
 return text;
}
