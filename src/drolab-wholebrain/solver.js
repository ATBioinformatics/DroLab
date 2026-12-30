// Fixed 0.1 ms grid, matching the Brian2 schedule (integration, spikes, synapses, reset).
// Potentials measured in mV relative to resting potential.
function makeSolver(n,csr,groups,monitor){
 const V=new Float64Array(n),G=new Float64Array(n),until=new Int32Array(n),marked=new Uint8Array(n),
 work=new Uint32Array(n),events=Array.from({length:19},()=>[]),stim=new Int8Array(n).fill(-1)
 groups.forEach((q,k)=>{for(let i of q)stim[i]=k})
 const am=Math.exp(-.005),ag=Math.exp(-.02),conv=(am-ag)/3
 let len=0,t=0,seed=2026
 function wake(i){if(!marked[i]){work[len++]=i;marked[i]=1}}
 function advance(dt,rates,spike,clamp=null,blocked=false){
  for(let end=t+dt;t<end;t++){
   const now=events[(t+18)%19],due=events[t%19]
   let next=0
   for(let m=0;m<len;m++){
    const i=work[m]
    if(t>=until[i]){
     V[i]=am*V[i]+conv*G[i];G[i]*=ag
     if(V[i]>7&&!(clamp&&stim[i]>=0&&rates[stim[i]]))now.push(i)
     if(Math.abs(V[i])+Math.abs(G[i])<1e-9){marked[i]=0;V[i]=G[i]=0;continue}
    }
    work[next++]=i
   }
   len=next
   if(clamp){for(let i of clamp[t]||[])now.push(i)}
   if(!blocked)for(let i of due){
    for(let j=csr[i],end=csr[i+1];j<end;j++){
     const z=csr[n+1+j],dest=z&262143
     if(t<until[dest])continue
     if(monitor && monitor.outputMask[dest]) monitor.delivered(i)
     G[dest]+=(z>>18)*.275;wake(dest)
    }
   }
   due.length=0
   if(!clamp)for(let k=0;k<groups.length;k++){
    if(!rates[k])continue
    for(let i of groups[k]){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0
     let rate=typeof rates[k]==='number'?rates[k]:rates[k](i)
     if(seed/4294967296<rate/10000){V[i]+=68.75;wake(i)}
    }
   }
   for(let i of now){
    V[i]=G[i]=0;until[i]=t+(stim[i]>=0&&rates[stim[i]]?0:22)
    spike(i,t)
   }
  }
 }
 return {advance,reset(){seed=2026;t=len=0;for(let a of [V,G,until,marked])a.fill(0);for(let q of events)q.length=0}}
}
if(typeof module!=='undefined')module.exports=makeSolver
