export async function logisticsRequest(kind,session,orderId,reason,request=fetch){
 if(!["details","return"].includes(kind)||!session?.token)throw Error("Connexion requise.");
 const res=await request("/logistics-api/"+kind,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.token},body:JSON.stringify({orderId,...(kind==="return"?{reason}:{})}),credentials:"same-origin",signal:AbortSignal.timeout(15000),redirect:"error"});
 if(!res.ok)throw Error("Service logistique indisponible ou demande non autorisée.");
 const data=await res.json();if(!Array.isArray(data.shipments)||!Array.isArray(data.returns)||kind==="return"&&(typeof data.returnId!=="string"||!data.returns.some(r=>r.id===data.returnId)))throw Error("Réponse indisponible.");return data;
}
