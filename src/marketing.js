const env = import.meta.env || {};
const consentKey = "zain-marketing-consent";
const campaignKey = "zain-meta-campaign";
const campaignPattern = /^\d{5,25}$/;
export function marketingChoice(storage) {
  try { const value = storage.getItem(consentKey); return ["yes","no"].includes(value) ? value : null; }
  catch { return null; }
}
export function readCampaign(search) {
  const params = new URLSearchParams(search);
  const source = (params.get("utm_source") || "").toLowerCase();
  const id = params.get("utm_id") || params.get("campaign_id") || "";
  return ["facebook","instagram","meta","fb","ig"].includes(source) && campaignPattern.test(id) ? id : null;
}
export function saveChoice(value, storage, session, search) {
  try {
    storage.setItem(consentKey, value ? "yes" : "no");
    if (!value) session.removeItem(campaignKey);
    else { const id = readCampaign(search); if (id) session.setItem(campaignKey, id); }
  } catch { /* Marketing is optional; checkout remains available. */ }
}
export function captureCampaign(search, storage, session) {
  if (marketingChoice(storage) !== "yes") return;
  try { const id = readCampaign(search); if (id) session.setItem(campaignKey,id); } catch {}
}
export function attributionMetadata(storage, session) {
  if (marketingChoice(storage) !== "yes") return [];
  const result = [{key:"zain_marketing_consent",value:"yes"}];
  try { const id = session.getItem(campaignKey); if (campaignPattern.test(id || "")) result.push({key:"zain_meta_campaign_id",value:id}); } catch {}
  return result;
}
let initialized = false;
export function pixelConfigured() { return /^\d{5,25}$/.test(env.VITE_META_PIXEL_ID || ""); }
export function track(event, data = {}, win = globalThis.window) {
  try {
    if (!pixelConfigured() || !win || marketingChoice(win.localStorage) !== "yes") return;
    if (!initialized) {
      if (!win.fbq) {
        const fbq = function(...args){ if(fbq.callMethod) fbq.callMethod.apply(fbq,args); else fbq.queue.push(args); };
        fbq.push=fbq; fbq.loaded=true; fbq.version="2.0"; fbq.queue=[];
        win.fbq=fbq; if(!win._fbq) win._fbq=fbq;
        const script=win.document.createElement("script");script.async=true;script.src="https://connect.facebook.net/en_US/fbevents.js";win.document.head.appendChild(script);
      }
      win.fbq("set","autoConfig",false,env.VITE_META_PIXEL_ID);
      win.fbq("init",env.VITE_META_PIXEL_ID);
      initialized=true;
    }
    win.fbq("consent","grant");
    win.fbq(event==="OrderPlaced"?"trackCustom":"track",event,data);
  } catch { /* Never block customer operations because of tracking. */ }
}
export function revokePixel(win=globalThis.window) {
  try { if(initialized) win.fbq("consent","revoke"); } catch {}
}
export function lineEvent(lines, total) {
  const contents = lines.map(x=>({id:x.variantId,quantity:x.qty,item_price:x.price}));
  const value = total ?? lines.reduce((sum,x)=>sum+x.price*x.qty,0);
  return {content_type:"product",content_ids:contents.map(x=>x.id),contents,currency:"TND",value:Math.round(value*1000)/1000};
}
