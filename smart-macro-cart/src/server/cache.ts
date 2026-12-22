// Swap this interface for Redis GET/SET EX in production.
// Cache contains nutrition data only, never private daily health logs.
export interface Cache<T>{ get(key:string):T|undefined; set(key:string,value:T,ttlMs:number):void; delete(key:string):void; }
export class TtlCache<T> implements Cache<T>{
  private values=new Map<string,{value:T;expires:number}>();
  constructor(private now=Date.now,private capacity=128){}
  get(key:string){const v=this.values.get(key);if(!v)return;if(v.expires<=this.now()){this.values.delete(key);return;}return v.value;}
  set(key:string,value:T,ttlMs:number){if(this.values.size>=this.capacity&&!this.values.has(key)){const first=this.values.keys().next().value;if(first!==undefined)this.values.delete(first);}this.values.set(key,{value,expires:this.now()+ttlMs});}
  delete(key:string){this.values.delete(key);}
}
export function cachedLookup<T>(cache:Cache<T>,key:string,ttlMs:number,dbLookup:()=>T):T{
  const hit=cache.get(key); if(hit!==undefined)return hit;
  // Expired data is never served if DB fallback fails: callers return 503.
  const fresh=dbLookup();cache.set(key,fresh,ttlMs);return fresh;
}
