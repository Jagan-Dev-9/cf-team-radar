import {timingSafeEqual} from 'node:crypto';
import {IncomingMessage,ServerResponse} from 'node:http';

export type ApiRequest=IncomingMessage&{body?:unknown};
export type ApiResponse=ServerResponse;

export function sendJson(res:ApiResponse,status:number,value:unknown,cacheControl='no-store'){
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control',cacheControl);
  res.end(JSON.stringify(value));
}

export function requireTeamAccess(req:ApiRequest,res:ApiResponse){
  const expected=process.env.TEAM_ACCESS_CODE;
  if(!expected||expected.length<16){
    sendJson(res,503,{error:'Shared AI service is not configured. Set TEAM_ACCESS_CODE to a random value of at least 16 characters in Vercel environment variables.'});
    return false;
  }
  const header=req.headers['x-team-passphrase'];
  const provided=Array.isArray(header)?header[0]:header;
  if(typeof provided!=='string'){
    sendJson(res,401,{error:'Enter the team AI access code in Settings.'});
    return false;
  }
  const expectedBytes=Buffer.from(expected);
  const providedBytes=Buffer.from(provided);
  if(expectedBytes.length!==providedBytes.length||!timingSafeEqual(expectedBytes,providedBytes)){
    sendJson(res,401,{error:'Team AI access code is incorrect.'});
    return false;
  }
  return true;
}

export function requestBody(req:ApiRequest){
  const body=req.body;
  if(typeof body==='string'){
    try{return JSON.parse(body)}catch{return null}
  }
  return body;
}

export async function fetchJson(url:string){
  const response=await fetch(url,{signal:AbortSignal.timeout(12_000)});
  if(!response.ok)throw new Error(`Upstream returned HTTP ${response.status}`);
  return response.json();
}

export function decodeHtml(value:string){
  return value.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
}

export function csesAxis(section:string):string|null{
  const s=section.toLowerCase();
  if(s.includes('graph')||s.includes('tree'))return 'Graphs & Trees';
  if(s.includes('dynamic programming'))return 'Dynamic Programming';
  if(s.includes('math')||s.includes('counting')||s.includes('combinator'))return 'Math & Combo';
  if(s.includes('range quer')||s.includes('sorting and searching'))return 'Data Structures';
  if(s.includes('construct'))return 'Constructive & Greedy';
  if(s.includes('string')||s.includes('geometry'))return 'Strings & Geometry';
  return null;
}
