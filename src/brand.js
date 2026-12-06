export function createBrand(env={}){
 const value=(key,fallback)=>typeof env[key]==="string"&&env[key].trim()?env[key].trim():fallback;
 const name=value("VITE_BRAND_NAME","Zain Cosmetic"),custom=name!=="Zain Cosmetic";
 const social=(key,fallback)=>{const raw=value(key,custom?"":fallback);if(!raw)return undefined;try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}};
 return {name,wordmark:value("VITE_BRAND_WORDMARK",custom?name:"ZAIN"),subtitle:value("VITE_BRAND_SUBTITLE","COSMETIC"),tagline:value("VITE_BRAND_TAGLINE","Votre beauté, votre signature"),description:value("VITE_BRAND_DESCRIPTION",name+" — parfums, soins et maquillage sélectionnés en Tunisie."),instagram:social("VITE_BRAND_INSTAGRAM","https://www.instagram.com/zain_cosmetic7/"),facebook:social("VITE_BRAND_FACEBOOK","https://www.facebook.com/p/Zain-Cosmetic-61556159926852/"),tiktok:social("VITE_BRAND_TIKTOK","")};
}
export const brand=createBrand(import.meta.env||{});
