export async function api<T>(path:string,method='GET',data?:unknown,signal?:AbortSignal):Promise<T>{
 const res=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal});
 const json=await res.json();if(!res.ok)throw new Error(json.error??'Request failed');return json as T;
}
export const telemetry=(event:string,details:Record<string,unknown>={})=>{void api('/telemetry','POST',{event,...details}).catch(()=>{});};
