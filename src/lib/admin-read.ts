// Bound read-only requests on slow or interrupted connections. Never retry a write.
export async function readAdminJson(url:string,timeoutMessage:string,invalidMessage:string,timeoutMs=30000){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetch(url,{method:"GET",cache:"no-store",credentials:"same-origin",headers:{Accept:"application/json"},signal:controller.signal});
  const data=await response.json().catch((error:unknown)=>{if(controller.signal.aborted)throw error;throw new Error(invalidMessage);});
  return {response,data};
 }catch(error){
  if(controller.signal.aborted)throw new Error(timeoutMessage);
  throw error;
 }finally{clearTimeout(timer);}
}
