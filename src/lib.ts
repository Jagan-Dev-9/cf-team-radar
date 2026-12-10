export const AXES=[
{n:'Graphs & Trees',t:['graphs','trees','dfs and similar','shortest paths','dsu','flows']},
{n:'Dynamic Programming',t:['dp','bitmasks','divide and conquer']},
{n:'Math & Combo',t:['math','number theory','combinatorics','probabilities','matrices']},
{n:'Data Structures',t:['data structures','binary search','two pointers','hashing']},
{n:'Constructive & Greedy',t:['greedy','constructive algorithms','sortings','games']},
{n:'Strings & Geometry',t:['strings','geometry','expression parsing']}];
export const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const CAP=60; // weighted points that equal a 100/100 regional-readiness score
export const weight=(r:number)=>r<1200?0:r<1400?0.5:r<1600?1:r<1800?2:r<2000?3.5:r<2200?5:7;
export function trainingBaseRating(ratings:number[]){
  const rated=ratings.filter(r=>Number.isFinite(r)&&r>0).sort((a,b)=>a-b);
  if(!rated.length)return 1200;
  return Math.max(800,Math.floor(rated[Math.floor((rated.length-1)/2)]/100)*100);
}
async function cf(path:string){
  let r:Response;try{r=await fetch('https://codeforces.com/api/'+path)}catch{throw new Error('Network/CORS error reaching Codeforces')}
  const j=await r.json().catch(()=>({status:'FAILED',comment:'Bad response (HTTP '+r.status+')'}));
  if(j.status!=='OK')throw new Error(j.comment||`Codeforces HTTP error (${r.status})`);
  if(!r.ok)throw new Error(`Codeforces HTTP error (${r.status})`);
  return j.result;}
export type Sub={k:string;r:number;t:string[];v:string;p:string;s:number};
export type Problem=[number,string,string,number,string[]];
export async function syncTeam(handles:string[],onStep:(s:string)=>void){
  const hs=handles.map(h=>h.trim());if(hs.some(h=>!h))throw new Error('Enter all 3 handles first.');
  onStep('Fetching user info…');const info=await cf('user.info?handles='+hs.join(';'));
  const subs:Sub[][]=[];
  for(const h of hs){
    const all:any[]=[];let from=1;
    while(true){
      await sleep(2100);onStep(`Fetching submissions for ${h}…`);
      const raw=await cf(`user.status?handle=${encodeURIComponent(h)}&from=${from}&count=10000`);
      all.push(...raw);from+=raw.length;
      if(raw.length<10000)break;
    }
    subs.push(all.map((s:any)=>({k:`${s.problem.contestId}-${s.problem.index}`,r:s.problem.rating||0,t:s.problem.tags||[],v:s.verdict||'',p:s.author?.participantType||'',s:s.creationTimeSeconds||0})));
  }
  return {handles:hs,info:info.map((u:any)=>({h:u.handle,rating:u.rating||0,max:u.maxRating||0})),subs,at:Date.now()};
}
export function analyze(subs:Sub[][]){
  return subs.map(list=>{const solved=new Map<string,Sub>(),att=new Map<string,Sub>();
    for(const s of list){if(s.r<1200)continue;att.set(s.k,s);if(s.v==='OK')solved.set(s.k,s);}
    return AXES.map(a=>{let pts=0,sc=0,at=0;
      att.forEach((s,k)=>{if(s.t.some(x=>a.t.includes(x))){at++;if(solved.has(k)){sc++;pts+=weight(s.r)}}});
      return {score:Math.min(100,Math.round(pts/CAP*100)),acc:at?sc/at:0,solved:sc};});});
}
export const hull=(a:{score:number}[][])=>AXES.map((_,i)=>Math.max(...a.map(t=>t[i].score)));
export async function loadPS():Promise<Problem[]>{
  await sleep(0);const r=await cf('problemset.problems');
  return r.problems.filter((p:any)=>p.rating).map((p:any)=>[p.contestId,p.index,p.name,p.rating,p.tags||[]]);
}
const CURVE:[number,number][]=[[1100,1300],[1100,1300],[1400,1600],[1400,1600],[1700,1800],[1700,1800],[1900,2000],[1900,2000],[2100,2300],[2100,2300]];
export function genSet(ps:Problem[],subs:Sub[][],weakAxis:number|null){
  const banned=new Set(subs.flat().map(s=>s.k));const used=new Set<string>();
  const sh=[...ps].sort(()=>Math.random()-.5);
  const extraRanges:[number,number][]=weakAxis!==null?[[1700,2000],[1900,2200]] as [number,number][]:[];
  const ranges:[number,number][]=[...CURVE,...extraRanges];
  let widened=false;
  const problems=ranges.map(([lo,hi],i)=>{
    const tags=i>=10&&weakAxis!==null?AXES[weakAxis].t:undefined;
    const matches=(p:Problem,min:number,max:number)=>!banned.has(`${p[0]}-${p[1]}`)&&
      !used.has(`${p[0]}-${p[1]}`)&&p[3]>=min&&p[3]<=max;
    const p=(tags&&sh.find(p=>matches(p,lo,hi)&&p[4].some(t=>tags.includes(t))))||
      sh.find(p=>matches(p,lo,hi))||
      (widened=true,sh.find(p=>matches(p,lo-100,hi+100)));
    if(!p)return undefined;
    used.add(`${p[0]}-${p[1]}`);
    return {code:String.fromCharCode(65+i),cid:p[0],idx:p[1],name:p[2],rating:p[3],tags:p[4]};
  }).filter((p):p is NonNullable<typeof p>=>Boolean(p));
  const notice=widened?'Some rating bands had too few unused problems, so they were widened by ±100.':'';
  return {problems,notice};
}
export function trimProblemset(ps:Problem[],perRating=250):Problem[]{
  const counts=new Map<number,number>();
  return ps.filter(p=>{
    const count=counts.get(p[3])||0;
    if(count>=perRating)return false;
    counts.set(p[3],count+1);
    return true;
  });
}
export function coachSummary(subs:Sub[][],names:string[]){
  return subs.map((list,i)=>{
    const bad=list.filter(s=>s.v==='WRONG_ANSWER'||s.v==='TIME_LIMIT_EXCEEDED').sort((a,b)=>b.s-a.s).slice(0,100);
    const ax=AXES.map(a=>{const m=bad.filter(s=>s.t.some(x=>a.t.includes(x)));
      return {axis:a.n,WA:m.filter(s=>s.v==='WRONG_ANSWER').length,TLE:m.filter(s=>s.v==='TIME_LIMIT_EXCEEDED').length};});
    const rated=bad.filter(s=>s.r);
    return {handle:names[i],total:bad.length,WA:bad.filter(s=>s.v==='WRONG_ANSWER').length,TLE:bad.length-bad.filter(s=>s.v==='WRONG_ANSWER').length,
      avgRating:rated.length?Math.round(rated.reduce((a,s)=>a+s.r,0)/rated.length):0,
      contestRatio:bad.length?+(bad.filter(s=>s.p==='CONTESTANT'||s.p==='OUT_OF_COMPETITION').length/bad.length).toFixed(2):0,axes:ax};});
}
const TRD:Record<string,string>={'Graphs & Trees':'DSU, Dijkstra, LCA/binary lifting, Tarjan SCC/bridges, Dinic max-flow, HLD','Dynamic Programming':'Bitmask DP, digit DP, D&C/Knuth/CHT optimisations, DP on trees','Math & Combo':'Modular inverse/nCr, sieve, Miller-Rabin/Pollard, CRT, FFT/NTT, matrix expo','Data Structures':'Segment tree (lazy), Fenwick, sparse table, sqrt/Mo, ordered set, treap','Constructive & Greedy':'Exchange-argument checklist, sorting/event sweeps, brute-force-then-pattern routine, Sprague-Grundy','Strings & Geometry':'KMP/Z, suffix array, hashing, Aho-Corasick, convex hull, line/segment intersection (integer-safe)'};
export function heuristic(sum:any[],hullV:number[]){
  let o='⚙ Offline heuristic analysis (add a Gemini key for AI coaching)\n\n';
  for(const t of sum){o+=`── ${t.handle}: ${t.total} recent WA/TLE (WA ${t.WA}, TLE ${t.TLE}), avg rating ${t.avgRating}, ${Math.round(t.contestRatio*100)}% in contests ──\n`;
    const top=[...t.axes].sort((a:any,b:any)=>(b.WA+b.TLE)-(a.WA+a.TLE)).slice(0,3).filter((a:any)=>a.WA+a.TLE>0);
    o+='Pre-contest bug checklist:\n';
    for(const a of top)o+=`  ☐ ${a.axis}: ${a.WA>=a.TLE?`WA-heavy (${a.WA}) → re-read constraints, test n=1/edge/overflow (long long), brute-force compare`:`TLE-heavy (${a.TLE}) → estimate complexity before coding, check O(n²) loops, fast IO, avoid map/endl abuse`}\n`;
    o+='  ☐ Clear globals between test cases  ☐ Use long long where sums/products appear  ☐ Submit only after samples + 1 custom edge\n\n';}
  o+='── Prioritised 25-page TRD checklist ──\n';
  const order=hullV.map((v,i)=>[v,i]).sort((a,b)=>a[0]-b[0]);
  order.forEach(([v,i],n)=>{o+=`${n+1}. ${AXES[i].n} (team ${v}${v<50?' ⚠ blindspot':''}): ${TRD[AXES[i].n]}\n`;});
  return o+'\nAlso: C++ template (fast IO, macros), modint, binary search patterns, stress-test script, compile flags (-O2 -std=c++17).';
}
export type PracticeSource='CP31'|'CSES'|'AtCoder';
export type CatalogProblem={id:string;title:string;url:string;source:PracticeSource;axis:string|null;rating?:number};
export type PracticeCandidate={id:string;title:string;url:string;source:string;rating?:number;tags?:string[]};
export type PracticeTopicInput={axis:string;score:number;candidates:PracticeCandidate[]};
export type PracticePlan={overview:string;topics:{axis:string;reason:string;steps:{problemId:string;objective:string}[]}[]};

async function postAI<T>(teamCode:string,body:Record<string,unknown>):Promise<T>{
  if(!teamCode.trim())throw new Error('Enter the team AI access code in Settings.');
  let response:Response;
  try{
    response=await fetch('/api/coach',{method:'POST',headers:{'Content-Type':'application/json','x-team-passphrase':teamCode},body:JSON.stringify(body)});
  }catch{throw new Error('Cannot reach the shared AI service. Open the deployed Vercel app and try again.')}
  const result=await response.json().catch(()=>({error:'The shared AI service returned an unreadable response.'}));
  if(!response.ok)throw new Error(result.error||`Shared AI service error (${response.status}).`);
  return result as T;
}

export async function gemini(teamCode:string,sum:any[],hullV:number[]){
  const result=await postAI<{text:string}>(teamCode,{action:'analyze',sum,hull:hullV});
  if(!result.text)throw new Error('Gemini returned an empty response.');
  return result.text;
}

export async function buildPracticePlan(teamCode:string,topics:PracticeTopicInput[]){
  return postAI<{plan:PracticePlan}>(teamCode,{action:'plan',topics});
}

export async function testSharedAI(teamCode:string){
  const result=await postAI<{message:string}>(teamCode,{action:'test'});
  return result.message;
}

export async function loadCatalog(source:'cp31'|'cses'|'atcoder'):Promise<CatalogProblem[]>{
  let response:Response;
  try{
    response=await fetch(`/api/catalog?source=${source}`);
  }catch{throw new Error('Cannot reach the shared problem catalog. Open the deployed Vercel app and try again.')}
  const result=await response.json().catch(()=>({error:'The problem catalog returned an unreadable response.'}));
  if(!response.ok)throw new Error(result.error||`Catalog request failed (${response.status}).`);
  return result.problems as CatalogProblem[];
}
