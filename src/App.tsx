import {ChangeEvent,useEffect,useMemo,useState} from 'react';
import {Radar as RadarIcon,Settings,RefreshCw,Timer,Brain,Target,AlertTriangle,X,Crown,Download,Upload} from 'lucide-react';
import {AXES,syncTeam,analyze,hull,loadPS,genSet,coachSummary,heuristic,gemini,testGeminiKey,trimProblemset,Problem,Sub} from './lib';

type TeamData={handles:string[];info:{h:string;rating:number;max:number}[];subs:Sub[][];at:number};
type ContestState={set:{code:string;cid:number;idx:string;name:string;rating:number;tags:string[]}[];start:number|null;solved:Record<string,{by:number;min:number}>;wrong:Record<string,number>;notice?:string};
const DEFAULT_HANDLES=['','',''];
const ls=<T,>(k:string,d:T):T=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch{return d}};
const save=(k:string,v:unknown)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const COL=['#22d3ee','#fbbf24','#34d399'],HULL='#a78bfa',TOTAL=18000;
const fmt=(s:number)=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');

function isTeamData(value:unknown):value is TeamData{
  if(!value||typeof value!=='object')return false;
  const data=value as TeamData;
  return Array.isArray(data.handles)&&data.handles.length===3&&data.handles.every(h=>typeof h==='string')&&
    Array.isArray(data.subs)&&data.subs.length===3&&data.subs.every(list=>Array.isArray(list)&&list.every(s=>
      s&&typeof s.k==='string'&&typeof s.r==='number'&&Array.isArray(s.t)&&typeof s.v==='string'))&&
    Array.isArray(data.info)&&Number.isFinite(data.at);
}

function RadarChart({layers}:{layers:{name:string;color:string;v:number[];dash?:boolean}[]}){
  const C=200,R=140;const pt=(i:number,v:number)=>{const a=-Math.PI/2+i*Math.PI/3;return [C+R*v/100*Math.cos(a),C+R*v/100*Math.sin(a)]};
  const poly=(v:number[])=>v.map((x,i)=>pt(i,x).join(',')).join(' ');
  return <svg viewBox="-40 0 480 400" className="w-full max-w-lg mx-auto" role="img" aria-label="Team skills radar chart">
    {[25,50,75,100].map(r=><polygon key={r} points={poly(Array(6).fill(r))} fill="none" stroke="#3f3f46"/>)}
    {AXES.map((a,i)=>{const [x,y]=pt(i,100),[lx,ly]=pt(i,122);return <g key={i}><line x1={C} y1={C} x2={x} y2={y} stroke="#3f3f46"/>
      <text x={lx} y={ly} fill="#a1a1aa" fontSize="11" textAnchor="middle" dominantBaseline="middle">{a.n}</text></g>})}
    {layers.map(l=><polygon key={l.name} points={poly(l.v)} fill={l.color} fillOpacity=".14" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash?'6 4':undefined}/>)}
  </svg>;
}

function SyncPanel({handles,onHandles,data,busy,error,onDismiss,onSync}:{handles:string[];onHandles:(h:string[])=>void;data:TeamData|null;busy:string;error:string;onDismiss:()=>void;onSync:(force?:boolean)=>void}){
  return <section className="card space-y-3">
    <div className="grid sm:grid-cols-3 gap-2">{[0,1,2].map(i=><label key={i} className="text-xs text-zinc-400">Teammate {i+1}
      <input className="inp mt-1" style={{borderColor:COL[i]}} value={handles[i]} placeholder="codeforces handle" onChange={e=>onHandles(handles.map((h,j)=>j===i?e.target.value:h))}/></label>)}</div>
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn" disabled={!!busy} onClick={()=>onSync(false)}>Sync Team Data</button>
      <button className="btn2 flex items-center gap-1" disabled={!!busy} onClick={()=>onSync(true)}><RefreshCw size={14}/>Force Refresh</button>
      <span className="text-xs font-mono text-zinc-400" role="status">{busy||(data?`Last synced: ${new Date(data.at).toLocaleString()}`:'Not synced yet')}</span>
    </div>
    {error&&<div className="flex gap-2 items-start bg-red-950/60 border border-red-800 text-red-200 text-sm rounded-lg p-2" role="alert"><AlertTriangle size={16} className="mt-0.5 shrink-0"/><span className="flex-1">{error}</span><button aria-label="Dismiss error" onClick={onDismiss}><X size={14}/></button></div>}
  </section>;
}

function RadarSkeleton(){
  return <div className="grid lg:grid-cols-2 gap-4 animate-pulse" aria-label="Loading team data" role="status">
    <div className="card space-y-4"><div className="h-5 w-48 rounded bg-zinc-800"/><div className="aspect-square max-w-sm mx-auto rounded-full border-8 border-zinc-800"/><div className="h-3 w-full rounded bg-zinc-800"/></div>
    <div className="space-y-4"><div className="card h-52 bg-zinc-900"/><div className="card h-40 bg-zinc-900"/></div>
  </div>;
}

function InsightsPanel({stats,hv,names}:{stats:{score:number;acc:number;solved:number}[][];hv:number[];names:string[]}){
  return <div className="space-y-4">
    <div className="card"><h2 className="font-semibold flex items-center gap-2 mb-2"><Target size={16} className="text-amber-400"/>Tag Ownership (contest-day routing)</h2>
      {AXES.map((a,i)=>{const o=[0,1,2].sort((x,y)=>stats[y][i].score-stats[x][i].score||stats[y][i].acc-stats[x][i].acc)[0];
        return <div key={i} className="flex justify-between text-sm py-1 border-b border-zinc-800 last:border-0"><span>{a.n}</span>
          <span className="font-mono flex items-center gap-1" style={{color:COL[o]}}><Crown size={12}/>{names[o]} · {stats[o][i].score} · {Math.round(stats[o][i].acc*100)}% acc</span></div>})}</div>
    <div className="card"><h2 className="font-semibold flex items-center gap-2 mb-2"><AlertTriangle size={16} className="text-red-400"/>Critical Blindspots</h2>
      {hv.every(v=>v>=50)?<p className="text-sm text-emerald-400">No axis below 50 — team hull is balanced.</p>:
        AXES.map((a,i)=>hv[i]<50&&<p key={i} className="text-sm mb-1 text-red-300">⚠ <b>{a.n}</b> hull = <span className="font-mono">{hv[i]}</span> — add full templates to the 25-page TRD ({a.t.slice(0,3).join(', ')}…).</p>)}</div>
  </div>;
}

function RadarTab({stats,hv,names,show,onShow}:{stats:{score:number;acc:number;solved:number}[][];hv:number[];names:string[];show:boolean[];onShow:(s:boolean[])=>void}){
  const layers:{name:string;color:string;v:number[];dash?:boolean}[]=stats.map((s,i)=>({name:names[i],color:COL[i],v:s.map(a=>a.score)})).filter((_,i)=>show[i]);
  if(show[3])layers.push({name:'Team Hull',color:HULL,v:hv,dash:true});
  return <div className="grid lg:grid-cols-2 gap-4">
    <div className="card">
      <div className="flex flex-wrap gap-3 text-sm mb-2">{[...names,'Team Hull'].map((n,i)=><label key={i} className="flex items-center gap-1 cursor-pointer">
        <input type="checkbox" checked={show[i]} onChange={()=>onShow(show.map((v,j)=>j===i?!v:v))}/><span className="font-mono" style={{color:i<3?COL[i]:HULL}}>{n}</span></label>)}</div>
      <RadarChart layers={layers}/>
      <p className="text-xs text-zinc-500 mt-2">Score = Σ weights of unique solved problems rated ≥1400 (1400-1500:1, 1600-1700:2, 1800-1900:3.5, 2000-2100:5, 2200+:7) ÷ 60 pts × 100, capped at 100.</p>
      <div className="mt-4 overflow-x-auto"><h2 className="font-semibold mb-2">Per-teammate axis scores</h2>
        <table className="w-full min-w-[32rem] text-sm"><thead><tr className="text-left text-zinc-400"><th className="py-1 pr-3">Teammate</th>{AXES.map(a=><th key={a.n} className="px-2 py-1 text-right">{a.n}</th>)}</tr></thead>
          <tbody>{stats.map((row,i)=><tr key={names[i]} className="border-t border-zinc-800"><th className="py-2 pr-3 text-left font-mono" style={{color:COL[i]}}>{names[i]}</th>{row.map((v,j)=><td key={j} className="px-2 py-2 text-right font-mono" title={`${v.solved} unique solved problems`}>{v.score}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
    <InsightsPanel stats={stats} hv={hv} names={names}/>
  </div>;
}

function ContestTimer({contest,setContest,names}:{contest:ContestState;setContest:(c:ContestState)=>void;names:string[]}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{if(!contest.start)return;const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[contest.start]);
  const elapsed=contest.start?Math.min(TOTAL,Math.max(0,Math.floor((now-contest.start)/1000))):0;
  const over=elapsed>=TOTAL;
  const solvedCodes=Object.keys(contest.solved);
  const penalty=solvedCodes.reduce((sum,code)=>sum+contest.solved[code].min+20*(contest.wrong[code]||0),0);
  const mark=(code:string,who:number)=>{if(!contest.start||over)return;setContest({...contest,solved:{...contest.solved,[code]:{by:who,min:Math.floor(elapsed/60)}}})};
  const unmark=(code:string)=>{const solved={...contest.solved};delete solved[code];setContest({...contest,solved})};
  const wrong=(code:string)=>{if(!contest.start||over)return;setContest({...contest,wrong:{...contest.wrong,[code]:(contest.wrong[code]||0)+1}})};
  return <div className="card">
    {contest.notice&&<p className="mb-3 rounded-lg border border-amber-800 bg-amber-950/50 p-2 text-sm text-amber-200" role="status">{contest.notice}</p>}
    <div className="flex flex-wrap gap-6 font-mono mb-3"><div><div className="text-xs text-zinc-500">TIME</div><div className={`text-2xl ${over?'text-red-400':'text-cyan-300'}`}>{fmt(elapsed)} / 05:00:00</div></div>
      <div><div className="text-xs text-zinc-500">SOLVED / PENALTY</div><div className="text-2xl text-amber-300">{solvedCodes.length} / {penalty}</div></div></div>
    <div className="space-y-1">{contest.set.map(p=>{const s=contest.solved[p.code];return <div key={p.code} className={`flex flex-wrap items-center gap-2 text-sm rounded-lg px-2 py-1.5 ${s?'bg-emerald-950/50':'bg-zinc-950'}`}>
      <span className="font-mono font-bold w-5">{p.code}</span>
      <a className="flex-1 min-w-40 hover:underline text-cyan-300" target="_blank" rel="noreferrer" href={`https://codeforces.com/problemset/problem/${p.cid}/${p.idx}`}>{p.name}</a>
      <span className="font-mono text-zinc-400">{p.cid}{p.idx} · {p.rating}</span>
      {s?<><span className="font-mono" style={{color:COL[s.by]}}>✔ {names[s.by]} @{s.min}m (+{20*(contest.wrong[p.code]||0)})</span><button className="btn2 !py-0.5" onClick={()=>unmark(p.code)}>undo</button></>:
      <>{[0,1,2].map(i=><button key={i} className="btn2 !py-0.5 font-mono" disabled={!contest.start||over} style={{color:COL[i]}} onClick={()=>mark(p.code,i)}>T{i+1}</button>)}
      <button className="btn2 !py-0.5 text-red-300" disabled={!contest.start||over} onClick={()=>wrong(p.code)}>WA +20 ({contest.wrong[p.code]||0})</button></>}</div>})}</div>
    {!contest.start&&<p className="text-xs text-zinc-500 mt-2">Press Start to begin logging solves. Elapsed time is restored from the saved start timestamp; penalty counts wrong attempts only for solved problems.</p>}
  </div>;
}

function MashupTab({busy,data,bias,onBias,weakest,contest,setContest,onGenerate}:{busy:string;data:TeamData|null;bias:boolean;onBias:(v:boolean)=>void;weakest:number|null;contest:ContestState|null;setContest:(c:ContestState|null)=>void;onGenerate:()=>void}){
  return <div className="space-y-4">
    <div className="card flex flex-wrap items-center gap-3">
      <button className="btn" disabled={!!busy||!data} onClick={onGenerate}>Generate Zero-Overlap Set</button>
      <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={bias} onChange={e=>onBias(e.target.checked)}/>Bias toward weakest axis{weakest!==null&&<span className="text-zinc-500">({AXES[weakest].n}, +2 problems)</span>}</label>
      {contest&&<><button className="btn2" disabled={!!contest.start} onClick={()=>setContest({...contest,start:Date.now()})}>▶ Start 5h Contest</button>
        <button className="btn2" onClick={()=>confirm('Reset contest?')&&setContest(null)}>Reset</button></>}
    </div>
    {contest&&<ContestTimer contest={contest} setContest={setContest} names={data?.handles||DEFAULT_HANDLES}/>}
  </div>;
}

function CoachTab({data,keyValue,hv,busy,coach,onAnalyze}:{data:TeamData|null;keyValue:string;hv:number[]|null;busy:string;coach:string;onAnalyze:()=>void}){
  return <div className="card space-y-3">
    <div className="flex flex-wrap items-center gap-3"><button className="btn" disabled={!!busy||!data} onClick={onAnalyze}>{keyValue?'Analyze with Gemini':'Analyze (offline heuristic)'}</button>
      <span className="text-xs text-zinc-500">Last 100 WA/TLE per teammate{keyValue?' → gemini-2.5-flash':' · add a Gemini key in Settings for AI coaching'}</span></div>
    {coach&&<pre className="whitespace-pre-wrap font-mono text-xs bg-zinc-950 rounded-lg p-3 max-h-[60vh] overflow-auto">{coach}</pre>}</div>;
}

function SettingsPanel({onClose,keyValue,onKeyChange,onTestKey,keyTest,onExport,onImport,onClear}:{onClose:()=>void;keyValue:string;onKeyChange:(v:string)=>void;onTestKey:()=>void;keyTest:string;onExport:()=>void;onImport:(file:File)=>void;onClear:()=>void}){
  const importFile=(event:ChangeEvent<HTMLInputElement>)=>{const file=event.target.files?.[0];if(file)onImport(file);event.target.value=''};
  return <div className="fixed inset-0 bg-black/60 z-10 flex justify-end" onClick={onClose}>
    <div className="w-full max-w-sm bg-zinc-900 border-l border-zinc-800 p-4 space-y-3 overflow-y-auto" onClick={e=>e.stopPropagation()}>
      <div className="flex justify-between"><h2 className="font-semibold">Settings</h2><button aria-label="Close settings" onClick={onClose}><X/></button></div>
      <label className="text-xs text-zinc-400">Gemini API key (stored only in this browser's localStorage)
        <input className="inp mt-1" type="password" autoComplete="off" value={keyValue} onChange={e=>onKeyChange(e.target.value)} placeholder="AIza…"/></label>
      <div className="flex items-center gap-3"><button className="btn2" disabled={!!keyTest&&keyTest==='Testing key…'} onClick={onTestKey}>Test key</button><span className="text-xs text-zinc-400" role="status">{keyTest}</span></div>
      <p className="text-xs text-zinc-500">The key stays in localStorage and is sent only to generativelanguage.googleapis.com. Leave blank to use the offline analyzer.</p>
      <div className="border-t border-zinc-800 pt-3 space-y-2"><h3 className="text-sm font-medium">Export/Import data (JSON)</h3>
        <p className="text-xs text-zinc-500">Shares synced teammate submissions and handles. The Gemini key is never included.</p>
        <div className="flex gap-2"><button className="btn2 flex items-center gap-1" onClick={onExport}><Download size={14}/>Export JSON</button>
          <label className="btn2 flex items-center gap-1 cursor-pointer"><Upload size={14}/>Import JSON<input className="sr-only" type="file" accept="application/json,.json" onChange={importFile}/></label></div>
      </div>
      <button className="btn2 text-red-300" onClick={onClear}>Clear all local data</button>
    </div>
  </div>;
}

export default function App(){
  const [handles,setHandles]=useState<string[]>(()=>ls('icpc.handles',DEFAULT_HANDLES));
  const [data,setData]=useState<TeamData|null>(()=>ls('icpc.data',null));
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');const [notice,setNotice]=useState('');
  const [tab,setTab]=useState<'radar'|'mashup'|'coach'>('radar');
  const [show,setShow]=useState([true,true,true,true]);
  const [key,setKey]=useState<string>(()=>ls('icpc.gemini',''));const [drawer,setDrawer]=useState(false);
  const [contest,setContest]=useState<ContestState|null>(()=>ls('icpc.contest',null));
  const [bias,setBias]=useState(false);const [coach,setCoach]=useState('');const [keyTest,setKeyTest]=useState('');
  const names=data?data.handles:handles.map((h,i)=>h||`T${i+1}`);
  const stats=useMemo(()=>data?analyze(data.subs):null,[data]);
  const hv=useMemo(()=>stats?hull(stats):null,[stats]);
  const weakest=hv?hv.indexOf(Math.min(...hv)):null;
  useEffect(()=>{if(!save('icpc.handles',handles))setNotice('Unable to save handles: browser storage is full.')},[handles]);
  useEffect(()=>{if(!save('icpc.contest',contest))setNotice('Unable to save contest state: browser storage is full.')},[contest]);

  async function sync(force=false){
    setErr('');setNotice('');
    if(data&&!force&&JSON.stringify(data.handles)===JSON.stringify(handles.map(h=>h.trim())))return;
    try{const d=await syncTeam(handles,setBusy);setData(d);if(!save('icpc.data',d))setNotice('Sync completed, but localStorage is full; this data will not survive a refresh. Export a copy or clear browser storage.')}
    catch(e){const message=e instanceof Error?e.message:'Unexpected error while syncing Codeforces.';
      setErr(/not found|handles/i.test(message)?`Invalid handle: ${message}`:message)}
    finally{setBusy('')}
  }
  async function newSet(){
    if(!data){setErr('Sync team data first.');return}
    setErr('');setNotice('');
    try{
      let ps=ls<Problem[]|null>('icpc.ps',null);
      if(!Array.isArray(ps)||!ps.every(p=>Array.isArray(p)&&p.length>=5)){
        setBusy('Fetching problemset…');ps=await loadPS();
        try{localStorage.setItem('icpc.ps',JSON.stringify(ps))}
        catch{
          try{localStorage.setItem('icpc.ps',JSON.stringify(trimProblemset(ps)));setNotice('The full problemset exceeded browser storage; a trimmed cache was saved.')}
          catch{setNotice('The problemset could not be cached because browser storage is full; this set was generated from the downloaded data.')}
        }
      }
      const {problems,notice:rangeNotice}=genSet(ps,data.subs,bias&&weakest!==null?weakest:null);
      const incomplete=problems.length<10+(bias&&weakest!==null?2:0)?` Only ${problems.length} problems were available after widening bands.`:'';
      setContest({set:problems,start:null,solved:{},wrong:{},notice:[rangeNotice,incomplete].filter(Boolean).join('')});
    }catch(e){setErr(e instanceof Error?e.message:'Unable to generate a mashup.')}
    finally{setBusy('')}
  }
  async function analyzeCoach(){
    if(!data||!hv){setErr('Sync team data first.');return}
    setErr('');const sum=coachSummary(data.subs,data.handles);
    if(!key){setCoach(heuristic(sum,hv));return}
    setBusy('Asking Gemini…');
    try{setCoach(await gemini(key,sum,hv))}catch(e){setErr(`Gemini failed: ${e instanceof Error?e.message:'Unknown error'} — showing offline analysis.`);setCoach(heuristic(sum,hv))}finally{setBusy('')}
  }
  async function runKeyTest(){
    setKeyTest('Testing key…');
    try{setKeyTest(await testGeminiKey(key))}
    catch(e){setKeyTest(`Test failed: ${e instanceof Error?e.message:'Unknown error'}`)}
  }
  function exportData(){
    if(!data){setErr('Sync team data before exporting.');return}
    const blob=new Blob([JSON.stringify({version:1,data},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='icpc-team-data.json';link.click();URL.revokeObjectURL(url);
  }
  async function importData(file:File){
    try{
      const parsed:unknown=JSON.parse(await file.text());
      const candidate=parsed&&typeof parsed==='object'&&'data'in parsed?(parsed as {data:unknown}).data:parsed;
      if(!isTeamData(candidate))throw new Error('File must contain three handles and three submission lists from a team sync.');
      setData(candidate);setHandles(candidate.handles);
      if(!save('icpc.data',candidate)||!save('icpc.handles',candidate.handles))setNotice('Data was imported for this session, but localStorage is full; it may not survive a refresh.');
      else setNotice('Team data imported successfully.');
      setErr('');
    }catch(e){setErr(`Could not import JSON: ${e instanceof Error?e.message:'Invalid file.'}`)}
  }
  const setKeyValue=(value:string)=>{setKey(value);setKeyTest('');if(!save('icpc.gemini',value))setNotice('Unable to save the Gemini key: browser storage is full.')};

  return <div className="min-h-screen max-w-6xl mx-auto p-4 space-y-4">
    <header className="flex items-center justify-between gap-2">
      <h1 className="text-xl font-bold flex items-center gap-2"><RadarIcon className="text-cyan-400"/>ICPC Regional Radar <span className="text-zinc-500 font-normal text-sm hidden sm:inline">Mathura & Amritapuri trainer</span></h1>
      <button className="btn2 flex items-center gap-1 shrink-0" onClick={()=>setDrawer(true)}><Settings size={16}/>Settings</button>
    </header>
    <SyncPanel handles={handles} onHandles={setHandles} data={data} busy={busy} error={err} onDismiss={()=>setErr('')} onSync={sync}/>
    {notice&&<p className="rounded-lg border border-amber-800 bg-amber-950/50 p-2 text-sm text-amber-200" role="status">{notice}</p>}
    <nav className="flex flex-wrap gap-2">{([['radar','Radar',RadarIcon],['mashup','Mashup & Contest',Timer],['coach','AI Coach',Brain]] as const).map(([k,label,Icon])=>
      <button key={k} onClick={()=>setTab(k)} className={`btn2 flex items-center gap-1 ${tab===k?'!bg-cyan-700':''}`}><Icon size={15}/>{label}</button>)}</nav>
    {!data&&busy&&<RadarSkeleton/>}
    {!data&&!busy&&<div className="card text-zinc-400 text-sm">Enter three handles and press <b>Sync Team Data</b>. Codeforces requests are spaced by at least 2.1 seconds; accounts with more than 10,000 submissions are fetched in additional pages.</div>}
    {data&&tab==='radar'&&stats&&hv&&<RadarTab stats={stats} hv={hv} names={names} show={show} onShow={setShow}/>}
    {tab==='mashup'&&<MashupTab busy={busy} data={data} bias={bias} onBias={setBias} weakest={weakest} contest={contest} setContest={setContest} onGenerate={newSet}/>}
    {data&&tab==='coach'&&<CoachTab data={data} keyValue={key} hv={hv} busy={busy} coach={coach} onAnalyze={analyzeCoach}/>}
    {drawer&&<SettingsPanel onClose={()=>setDrawer(false)} keyValue={key} onKeyChange={setKeyValue} onTestKey={runKeyTest} keyTest={keyTest} onExport={exportData} onImport={file=>void importData(file)} onClear={()=>{if(confirm('Clear all saved data?')){localStorage.clear();location.reload()}}}/>}
  </div>;
}
