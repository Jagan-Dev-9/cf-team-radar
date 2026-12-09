import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import handler from './coach';
import {ApiRequest,ApiResponse} from '../src/server';
import {AXES} from '../src/lib';

const TEAM_CODE='team-code-test-0123456789';
const GEMINI_KEY='fake-test-key-never-use';

function request(body:unknown,code=TEAM_CODE){
  return {method:'POST',url:'/api/coach',headers:{'x-team-passphrase':code},body} as unknown as ApiRequest;
}

function response(){
  const headers=new Map<string,string>();
  const result={statusCode:0,body:'',headers,
    setHeader(name:string,value:string){headers.set(name,value)},
    end(value?:string){this.body=value||''}};
  return result as unknown as ApiResponse&{body:string;headers:Map<string,string>};
}

describe('shared Gemini function',()=>{
  beforeEach(()=>{
    process.env.TEAM_ACCESS_CODE=TEAM_CODE;
    process.env.GEMINI_API_KEY=GEMINI_KEY;
  });
  afterEach(()=>{
    delete process.env.TEAM_ACCESS_CODE;
    delete process.env.GEMINI_API_KEY;
    vi.unstubAllGlobals();
  });

  it('rejects callers without the team code before contacting Gemini',async()=>{
    const fetcher=vi.fn();
    vi.stubGlobal('fetch',fetcher);
    const res=response();
    await handler(request({action:'test'},'wrong-team-code'),res);
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain('incorrect');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('keeps the Gemini key in the upstream header and returns a safe readiness result',async()=>{
    const fetcher=vi.fn(async(_input:RequestInfo|URL,_options?:RequestInit)=>new Response(JSON.stringify({
      steps:[{type:'model_output',content:[{type:'text',text:'OK'}]}]
    }),{status:200}));
    vi.stubGlobal('fetch',fetcher);
    const res=response();
    await handler(request({action:'test'}),res);
    const [url,options]=fetcher.mock.calls[0]!;
    const payload=JSON.parse(String(options?.body));
    expect(String(url)).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(String(url)).not.toContain(GEMINI_KEY);
    expect(new Headers(options?.headers).get('x-goog-api-key')).toBe(GEMINI_KEY);
    expect(new Headers(options?.headers).get('Api-Revision')).toBe('2026-05-20');
    expect(payload).toMatchObject({model:'gemini-3.5-flash-lite',store:false,input:'Reply with exactly: OK'});
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Shared Gemini service is ready');
  });

  it('does not expose service details when required Vercel secrets are missing',async()=>{
    delete process.env.GEMINI_API_KEY;
    const res=response();
    await handler(request({action:'test'}),res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toContain('GEMINI_API_KEY');
  });

  it('rejects a generated plan that references problems outside the supplied candidates',async()=>{
    const fetcher=vi.fn(async(_input:RequestInfo|URL,_options?:RequestInit)=>new Response(JSON.stringify({steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({
      overview:'Practice plan',
      topics:[{axis:'Graphs & Trees',reason:'Build fundamentals',steps:[{problemId:'invented:problem',objective:'Practice'}]}]
    })}]}]}),{status:200}));
    vi.stubGlobal('fetch',fetcher);
    const topics=AXES.map(axis=>({axis:axis.n,score:20,candidates:[{
      id:`candidate:${axis.n}`,title:'Practice problem',url:'https://codeforces.com/problemset/problem/1/A',source:'Codeforces'
    }]}));
    const res=response();
    await handler(request({action:'plan',topics}),res);
    expect(res.statusCode).toBe(502);
    expect(res.body).not.toContain('invented:problem');
    const [,options]=fetcher.mock.calls[0]!;
    expect(JSON.parse(String(options?.body)).response_format).toMatchObject({type:'text',mime_type:'application/json'});
  });

  it('rejects candidate links outside canonical problem pages',async()=>{
    const fetcher=vi.fn();
    vi.stubGlobal('fetch',fetcher);
    const topics=AXES.map((axis,index)=>({axis:axis.n,score:20,candidates:[{
      id:`candidate:${axis.n}`,title:'Practice problem',
      url:index===0?'https://codeforces.com.attacker.test/problemset/problem/1/A':'https://codeforces.com/problemset/problem/1/A',
      source:'Codeforces'
    }]}));
    const res=response();
    await handler(request({action:'plan',topics}),res);
    expect(res.statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
