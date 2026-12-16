export function createBrand(env={}){
 const value=(key,fallback)=>typeof env[key]==="string"&&env[key].trim()?env[key].trim():fallback;
 const name=value("VITE_BRAND_NAME","Zain Cosmetic"),custom=name!=="Zain Cosmetic";
 const social=(key,fallback)=>{const raw=value(key,custom?"":fallback);if(!raw)return undefined;try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}};
 const tagline=value("VITE_BRAND_TAGLINE","Votre beauté, votre signature"),description=value("VITE_BRAND_DESCRIPTION",name+" — parfums, soins et maquillage sélectionnés en Tunisie.");
 // What Google shows for the home page: the words shoppers type, not the slogan.
 const seoTitle=value("VITE_BRAND_SEO_TITLE",custom?name+" — "+tagline:"Parfums inspirés pas chers en Tunisie"),seoDescription=value("VITE_BRAND_SEO_DESCRIPTION",custom?description:"Zain Cosmetic : parfums inspirés des grandes fragrances à petit prix. Livraison partout en Tunisie et paiement à la livraison.");
 return {name,wordmark:value("VITE_BRAND_WORDMARK",custom?name:"ZAIN"),subtitle:value("VITE_BRAND_SUBTITLE","COSMETIC"),tagline,description,seoTitle,seoDescription,instagram:social("VITE_BRAND_INSTAGRAM","https://www.instagram.com/zain_cosmetic7/"),facebook:social("VITE_BRAND_FACEBOOK","https://www.facebook.com/p/Zain-Cosmetic-61556159926852/"),tiktok:social("VITE_BRAND_TIKTOK","")};
}
export const brand=createBrand(import.meta.env||{});
