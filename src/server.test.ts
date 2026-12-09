import {describe,expect,it} from 'vitest';
import {csesAxis,decodeHtml} from './server';

describe('external practice catalog normalization',()=>{
  it('maps CSES sections into the radar topic taxonomy',()=>{
    expect(csesAxis('Graph Algorithms')).toBe('Graphs & Trees');
    expect(csesAxis('Dynamic Programming')).toBe('Dynamic Programming');
    expect(csesAxis('Range Queries')).toBe('Data Structures');
    expect(csesAxis('String Algorithms')).toBe('Strings & Geometry');
    expect(csesAxis('Introductory Problems')).toBeNull();
  });

  it('decodes source titles without retaining markup',()=>{
    expect(decodeHtml('A &amp; B &quot;quoted&quot; &#39;text&#39;')).toBe('A & B "quoted" \'text\'');
  });
});
