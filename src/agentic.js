export async function askBeauty(question,budget,request=fetch){
 const response=await request("/agent-api/beauty",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,budget,consent:true}),credentials:"same-origin",signal:AbortSignal.timeout(30000),redirect:"error"});
 if(!response.ok)throw Error("Assistant indisponible. Utilisez la recherche catalogue.");
 const data=await response.json();
 if(!Array.isArray(data.items)||!["ai","catalogue"].includes(data.source)||![null,"category","budget","support"].includes(data.clarification)||data.items.some(x=>typeof x.id!=="string"||typeof x.slug!=="string"))throw Error("Réponse indisponible.");
 return data;
}
