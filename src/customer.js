import {graphql,channel} from "./commerce.js";
export const accountQueries={
 login:`mutation CustomerLogin($email:String!,$password:String!){tokenCreate(email:$email,password:$password){token user{id email firstName lastName isStaff} errors{code}}}`,
 register:`mutation CustomerRegister($input:AccountRegisterInput!){accountRegister(input:$input){requiresConfirmation errors{code}}}`,
 confirm:`mutation CustomerConfirm($email:String!,$token:String!,$password:String){confirmAccount(email:$email,token:$token,password:$password){errors{code}}}`,
 recover:`mutation CustomerRecover($email:String!,$channel:String!,$redirectUrl:String!){requestPasswordReset(email:$email,channel:$channel,redirectUrl:$redirectUrl){errors{code}}}`,
 reset:`mutation CustomerReset($email:String!,$token:String!,$password:String!){setPassword(email:$email,token:$token,password:$password){errors{code}}}`,
 orders:`query CustomerOrders($after:String){me{id email isStaff orders(first:20,after:$after){pageInfo{hasNextPage endCursor} edges{node{id number created status isPaid total{gross{amount currency}} fulfillments{status trackingNumber} lines{productName variantName quantity}}}}}}`
};
function payload(data,field){const p=data?.[field];if(!p||!Array.isArray(p.errors)||p.errors.length)throw Error("La demande a été refusée. Vérifiez les informations saisies.");return p;}
export async function login(email,password,request=graphql){
 const p=payload(await request(accountQueries.login,{email,password}),"tokenCreate");
 if(!p.token||!p.user?.id||p.user.isStaff!==false||!p.user.email)throw Error("Connexion client indisponible.");
 return {token:p.token,user:p.user};
}
export async function register(email,password,origin,request=graphql){
 return payload(await request(accountQueries.register,{input:{email,password,channel,redirectUrl:new URL("/account/confirm",origin).href}}),"accountRegister");
}
export async function recover(email,origin,request=graphql){
 payload(await request(accountQueries.recover,{email,channel,redirectUrl:new URL("/account/reset",origin).href}),"requestPasswordReset");
}
export async function finishAccount(mode,email,token,password,request=graphql){
 if(!["confirm","reset"].includes(mode)||!email||!token)throw Error("Lien invalide.");
 payload(await request(accountQueries[mode],{email,token,...(password?{password}: {})}),mode==="confirm"?"confirmAccount":"setPassword");
}
export function authenticatedRequest(session,request=graphql){
 return (query,variables,signal)=>request(query,variables,signal,session?.token);
}
export async function customerOrders(session,after=null,request=graphql,signal){
 if(!session?.token)throw Error("Connectez-vous.");
 const {me}=await request(accountQueries.orders,{after},signal,session.token);
 if(!me||me.isStaff!==false||me.id!==session.user.id||!Array.isArray(me.orders?.edges)||!me.orders.pageInfo)throw Error("Session expirée ou historique indisponible.");
 const {edges,pageInfo}=me.orders;
 if(pageInfo.hasNextPage&&(!pageInfo.endCursor||pageInfo.endCursor===after))throw Error("Historique incomplet.");
 return {orders:edges.map(e=>e.node).filter(o=>o.status!=="DRAFT"),pageInfo};
}
export function readFavorites(storage){try{const raw=JSON.parse(storage.getItem("zain-favorites")||"[]");return Array.isArray(raw)?[...new Set(raw.filter(x=>typeof x==="string"&&x.length<=200))].slice(0,200):[];}catch{return [];}}
export function toggleFavorite(items,slug){return items.includes(slug)?items.filter(x=>x!==slug):[slug,...items].slice(0,200);}
export async function sendCustomerForm(kind,body,request=fetch){
 if(!["contact","newsletter"].includes(kind))throw Error("Action invalide.");
 const res=await request("/customer-api/"+kind,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:"error"});
 if(!res.ok)throw Error("Service indisponible ou demande invalide. Réessayez plus tard.");
 const data=await res.json();
 if(data.ok!==true||kind==="contact"&&typeof data.reference!=="string")throw Error("Demande non confirmée.");
 return data;
}
