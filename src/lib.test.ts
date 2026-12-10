import {describe,expect,it} from 'vitest';
import {analyze,genSet,Problem,Sub,trainingBaseRating,weight} from './lib';

const sub=(k:string,r:number,t:string[],v='OK'):Sub=>({k,r,t,v,p:'PRACTICE',s:1});

describe('radar scoring',()=>{
  it('gives 1200-level solves a small weight and excludes lower-rated problems',()=>{
    expect([1199,1200,1399,1400,1599,1600,1799,1800,1999,2000,2199,2200].map(weight))
      .toEqual([0,0.5,0.5,1,1,2,2,3.5,3.5,5,5,7]);
  });

  it('counts unique accepted problems from 1200 once per axis and ignores non-OK attempts',()=>{
    const graph=sub('1-A',1600,['graphs']);
    const stats=analyze([[
      graph,
      {...graph,s:2},
      sub('2-A',1900,['graphs'],'WRONG_ANSWER'),
      sub('3-A',1200,['graphs']),
      sub('3-A',1200,['graphs'],'WRONG_ANSWER'),
      sub('4-A',1800,['dp']),
    ]])[0];
    expect(stats[0].solved).toBe(2);
    expect(stats[0].score).toBe(4);
    expect(stats[0].acc).toBeCloseTo(2/3);
    expect(stats[1].solved).toBe(1);
    expect(stats[1].score).toBe(6);
  });

  it('caps the normalized score at 100',()=>{
    const solved=Array.from({length:10},(_,i)=>sub(`${i}-A`,2200,['graphs']));
    expect(analyze([solved])[0][0].score).toBe(100);
  });
});

describe('practice starting rating',()=>{
  it('uses the lower team median rounded down to a hundred',()=>{
    expect(trainingBaseRating([1299,1200,1400])).toBe(1200);
  });

  it('defaults to 1200 when nobody has a current rating',()=>{
    expect(trainingBaseRating([0,NaN])).toBe(1200);
  });
});

describe('mashup selection',()=>{
  it('excludes problems submitted with any verdict',()=>{
    const candidates:Problem[]=Array.from({length:20},(_,i)=>[1000+i,'A',`Problem ${i}`,1200,['graphs']]);
    const result=genSet(candidates,[[sub('1000-A',1200,['graphs'],'WRONG_ANSWER')],[],[]],null);
    expect(result.problems.some(p=>p.cid===1000&&p.idx==='A')).toBe(false);
  });

  it('reports when an empty rating band has to widen by 100',()=>{
    const result=genSet([[7,'A','Fallback',1000,['graphs']]], [[],[],[]],null);
    expect(result.problems[0]?.rating).toBe(1000);
    expect(result.notice).toMatch(/widened by ±100/);
  });
});
