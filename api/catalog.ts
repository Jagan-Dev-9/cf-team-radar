import {ApiRequest,ApiResponse,csesAxis,decodeHtml,fetchJson,sendJson} from '../src/server.js';

type CatalogProblem={id:string;title:string;url:string;source:'CP31'|'CSES'|'AtCoder';axis:string|null;rating?:number;tags?:string[]};
type Cached={expiresAt:number;problems:CatalogProblem[]};
const cache=new Map<string,Cached>();
const CACHE_MS=6*60*60*1000;

async function loadCp31():Promise<CatalogProblem[]>{
  const sheet=await fetchJson('https://raw.githubusercontent.com/codewithsathya/vscode-codeforces/main/data/cp31.json') as Record<string,string[]>;
  return Object.entries(sheet).flatMap(([rating,items])=>items.map(code=>{
    const [contest,index]=code.split(':');
    return {id:`cf:${contest}:${index}`,title:code,url:`https://codeforces.com/problemset/problem/${contest}/${index}`,
      source:'CP31' as const,axis:null,rating:Number(rating)};
  }));
}

async function loadCses():Promise<CatalogProblem[]>{
  const response=await fetch('https://cses.fi/problemset/',{signal:AbortSignal.timeout(12_000)});
  if(!response.ok)throw new Error(`CSES returned HTTP ${response.status}`);
  const html=await response.text();
  const result:CatalogProblem[]=[];
  const sections=html.split(/<h2\b[^>]*>/i).slice(1);
  for(const section of sections){
    const headingEnd=section.indexOf('</h2>');
    if(headingEnd<0)continue;
    const name=decodeHtml(section.slice(0,headingEnd).replace(/<[^>]+>/g,'').trim());
    const axis=csesAxis(name);
    if(!axis)continue;
    const content=section.slice(headingEnd+5).split(/<h2\b[^>]*>/i,1)[0];
    for(const match of content.matchAll(/<a\b[^>]*href="\/problemset\/task\/(\d+)"[^>]*>([\s\S]*?)<\/a>/gi)){
      const id=match[1];
      const title=decodeHtml(match[2].replace(/<[^>]+>/g,'').trim());
      if(!title)continue;
      result.push({id:`cses:${id}`,title,url:`https://cses.fi/problemset/task/${id}`,source:'CSES',axis});
    }
  }
  return result;
}

async function loadAtcoder():Promise<CatalogProblem[]>{
  const [problems,models]=await Promise.all([
    fetchJson('https://kenkoooo.com/atcoder/resources/problems.json') as Promise<{id:string;contest_id:string;problem_index:string;name:string;title?:string}[]>,
    fetchJson('https://kenkoooo.com/atcoder/resources/problem-models.json') as Promise<Record<string,{difficulty?:number}>>
  ]);
  return problems.flatMap(problem=>{
    const model=models[problem.id];
    if(!model||typeof model.difficulty!=='number'||!Number.isFinite(model.difficulty))return [];
    const title=(problem.title||problem.name||'').trim();
    if(!title)return [];
    return [{id:`atcoder:${problem.id}`,title,url:`https://atcoder.jp/contests/${problem.contest_id}/tasks/${problem.id}`,
      source:'AtCoder' as const,axis:null,rating:Math.max(0,Math.round(model.difficulty))}];
  }).sort((a,b)=>(a.rating||0)-(b.rating||0)).slice(0,1500);
}

const loaders:Record<string,()=>Promise<CatalogProblem[]>>={cp31:loadCp31,cses:loadCses,atcoder:loadAtcoder};

export default async function handler(req:ApiRequest,res:ApiResponse){
  if(req.method!=='GET'){sendJson(res,405,{error:'Use GET for problem catalogs.'});return}
  const source=new URL(req.url||'/api/catalog','https://app.invalid').searchParams.get('source')||'';
  const load=loaders[source];
  if(!load){sendJson(res,400,{error:'Choose a supported catalog: cp31, cses, or atcoder.'});return}
  const cached=cache.get(source);
  const cacheControl='public, s-maxage=21600, stale-while-revalidate=86400';
  if(cached&&cached.expiresAt>Date.now()){sendJson(res,200,{source,problems:cached.problems},cacheControl);return}
  try{
    const problems=await load();
    cache.set(source,{expiresAt:Date.now()+CACHE_MS,problems});
    sendJson(res,200,{source,problems},cacheControl);
  }catch{
    sendJson(res,502,{error:`Unable to load the ${source} catalog right now. Try again later.`});
  }
}
