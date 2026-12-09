import {afterEach,describe,expect,it,vi} from 'vitest';
import handler from './catalog';
import {ApiRequest,ApiResponse} from '../src/server';

function request(url:string){
  return {method:'GET',url,headers:{}} as unknown as ApiRequest;
}

function response(){
  const headers=new Map<string,string>();
  const result={statusCode:0,body:'',headers,
    setHeader(name:string,value:string){headers.set(name,value)},
    end(value?:string){this.body=value||''}};
  return result as unknown as ApiResponse&{body:string;headers:Map<string,string>};
}

describe('public source catalogs',()=>{
  afterEach(()=>vi.unstubAllGlobals());

  it('normalizes CSES sections and links to the original problem page',async()=>{
    const html='<h2>Dynamic Programming</h2><ul><li><a href="/problemset/task/1633">Dice Combinations</a></li></ul>';
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(html,{status:200})));
    const res=response();
    await handler(request('/api/catalog?source=cses'),res);
    const result=JSON.parse(res.body);
    expect(result.problems[0]).toMatchObject({id:'cses:1633',title:'Dice Combinations',axis:'Dynamic Programming',source:'CSES'});
    expect(result.problems[0].url).toBe('https://cses.fi/problemset/task/1633');
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=21600');
  });

  it('converts the CP31 rating list to Codeforces links',async()=>{
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({'800':['1903:A']}),{status:200})));
    const res=response();
    await handler(request('/api/catalog?source=cp31'),res);
    expect(JSON.parse(res.body).problems[0]).toMatchObject({
      id:'cf:1903:A',title:'1903:A',source:'CP31',rating:800,
      url:'https://codeforces.com/problemset/problem/1903/A'
    });
  });

  it('normalizes AtCoder difficulty and task URLs without inventing topic tags',async()=>{
    vi.stubGlobal('fetch',vi.fn(async(url:RequestInfo|URL)=>new Response(JSON.stringify(
      String(url).endsWith('problems.json')
        ?[{id:'abc001_a',contest_id:'abc001',problem_index:'a',name:'Task A',title:'A - Task A'}]
        :{abc001_a:{difficulty:1200}}
    ),{status:200})));
    const res=response();
    await handler(request('/api/catalog?source=atcoder'),res);
    expect(JSON.parse(res.body).problems[0]).toMatchObject({
      id:'atcoder:abc001_a',title:'A - Task A',source:'AtCoder',axis:null,rating:1200,
      url:'https://atcoder.jp/contests/abc001/tasks/abc001_a'
    });
  });
});
