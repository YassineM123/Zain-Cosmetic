// Shared process-local overload protection. A reverse proxy must still enforce client rate limits.
export function boundedHandler(handler,{limit=16,log=false,service="staff"}={}){
 if(!Number.isSafeInteger(limit)||limit<1)throw new Error("Invalid concurrency limit");
 let active=0;
 return async function(req,res){
  const started=performance.now();
  if(active>=limit){
   res.writeHead(503,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","Retry-After":"5","X-Content-Type-Options":"nosniff","Connection":"close"});
   res.end("Service temporarily busy");
   return;
  }
  active++;
  try{
   await handler(req,res);
  }catch{
   if(!res.headersSent){res.writeHead(500,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end("Request failed");}
   else res.destroy();
  }finally{
   active--;
   if(log)console.log(JSON.stringify({service,status:res.statusCode,durationMs:Math.round(performance.now()-started)}));
  }
 };
}
