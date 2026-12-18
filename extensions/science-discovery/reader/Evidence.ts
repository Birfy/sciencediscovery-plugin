// Read-only preview. Never extract paths or restore instructions from another workspace.
import type {Reference,Snapshot} from "./Report";
type Doc = {name:string; bytes:Uint8Array; report?:Snapshot};
const fail = ():never => {throw Error("Invalid SD archive")};
const utf8=new TextDecoder('utf-8',{fatal:true});
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)), x=>x.toString(16).padStart(2,"0")).join("");
export async function inspect(f:File){
  const reader=f.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts:Uint8Array[]=[];let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>32*1024*1024)fail();
      parts.push(value)
    }
  }finally{await reader.cancel()}
  const tar=new Uint8Array(await new Blob(parts).arrayBuffer());
  const members=new Map<string,Uint8Array>();
  let i=0;
  while(i+512<=total && tar[i]){
    const h=tar.subarray(i,i+512); i+=512;
    const field=(p,n)=>utf8.decode(h.subarray(p,p+n)).split("\0")[0].trim();
    const octal=(p,n)=>{const s=field(p,n);return /^[0-7]+$/.test(s)?parseInt(s,8):fail()};
    const path=field(0,100), size=octal(124,12);
    if(![0,48].includes(h[156]) || h[345] || members.size>=1024 || members.has(path) || i+size>total ||
       !/^(?:manifest\.json|records\.json|README\.md|objects\/[a-f0-9]{64}|trajectory\/[a-f0-9]{64}\.json)$/.test(path) ||
       h.reduce((sum,c,j)=>sum+(j>=148&&j<156?32:c),0)!==octal(148,8))fail();
    members.set(path,tar.subarray(i,i+size));
    i+=Math.ceil(size/512)*512;
  }
  if(total-i<1024 || tar.subarray(i).some(c=>c!==0))fail();
  const json=path=>JSON.parse(utf8.decode(members.get(path) || fail()));
  const m=json("manifest.json");
  if(m.format!=="sciencediscovery-research-package" || ![1,2].includes(m.schemaVersion) ||
     !Array.isArray(m.inventory) || m.inventory.length!==members.size-1 || typeof m.source?.title!=="string")fail();
  const checked=new Set<string>();
  for(const entry of m.inventory){
    const p=entry.path, bytes=members.get(p);
    if(!bytes || p==="manifest.json" || checked.has(p) || bytes.length!==entry.sizeBytes ||
       await sha(bytes)!==entry.checksum || (p.startsWith("objects/")&&p!=="objects/"+entry.checksum) ||
       (p.startsWith("trajectory/")&&p!=="trajectory/"+entry.checksum+".json"))fail();
    checked.add(p)
  }
  const docs:Doc[]=[{name:"README.md",bytes:members.get("README.md")||fail()}];
  for(const session of json("records.json").sessions??[]){
    const local=new Map<string,Doc>();
    for(const row of session.workspace??[]){
      if(typeof row.path!=="string"|| !/\.(md|csv|tsv|txt|json|py|pdb|cif|mmcif|mcif|sdf|mol2?|xyz|ent|pqr)$/i.test(row.path))continue;
      const bytes=members.get("objects/"+row.objectPath?.replace(/^objects\//,""));
      if(bytes&&bytes.length<=2000000 && docs.length<512){
        const doc={name:row.path.slice(-200),bytes};
        docs.push(doc);
        if(m.producer?.plugin==="science.discovery.native" && /^research\/(history\.json|version-\d+\.(?:md|py|json|csv|tsv|txt|pdb|cif|mmcif|sdf|mol|xyz))$/.test(row.path)){
          if(local.has(row.path)||row.checksum!==row.objectPath||bytes.length!==row.size)fail();
          local.set(row.path,doc);
        }
      }
    }
    if(local.has("research/history.json")){
      await bindHistory(local);
    }
  }
  return {title:m.source.title.slice(0,120),docs};
}

// A package can contain several sessions with identical version numbers.
// Never join them, use live state or run file content to resolve a reference.
async function bindHistory(local:Map<string,Doc>){
  const rows=JSON.parse(utf8.decode(local.get("research/history.json")!.bytes));
  if(!Array.isArray(rows)||rows.length>64)fail();
  const byVersion=new Map<number,{row:any;doc:Doc;text:string}>();
  const snapshots:Record<number,Snapshot>={};
  const digest=(s:string)=>/^[a-f0-9]{64}$/.test(s) && typeof s==="string";
  const safe=(s:unknown)=>typeof s==="string"?s:"";
  for(const row of rows){
    const stem="version-"+String(row.id).padStart(4,"0")+".";
    const original=safe(row.file).split(".").pop()?.toLowerCase();
    if(!Number.isSafeInteger(row.id)||row.id<=0||byVersion.has(row.id)||
        !Number.isSafeInteger(row.branch)||row.branch<0||!digest(row.sha)||
        (row.document!==stem+"md" && (row.cut || !original || row.document!==stem+original)))fail();
    const doc=local.get("research/"+row.document);
    if(!doc||(!row.cut && await sha(doc.bytes)!==row.sha))fail();
    byVersion.set(row.id,{row,doc,text:utf8.decode(doc.bytes)});
  }
  for(const [version,{row,doc}] of byVersion){
    if(row.stage!=="report" || row.file || row.cut)continue;
    const refs:Reference[]=[];
    const notes=row.sources??[],citations=row.citations??[],inputs=row.inputs??[],claims=row.claims??[];
    if(![notes,citations,inputs,claims].every(Array.isArray)||
       notes.length>12||citations.length>12||inputs.length>3||claims.length>20)fail();
    for(const [i,note] of notes.entries()){
      if(typeof note!=="string"||note.length>1000)fail();
      const hash=await sha(new TextEncoder().encode(note));
      const matches=citations.filter(p=>Array.from(safe(p.identifier)+" · "+safe(p.title)).slice(0,280).join("")===note);
      const p=matches.length===1?matches[0]:null;
      refs.push({
        kind:"evidence",id:"note-"+(i+1)+"-"+hash,label:"evidence"+(i+1),sha:hash,text:note,
        claims:claims.filter(x=>x.source===i+1&&x.sha===hash).map(x=>safe(x.text)),
        paper:p?{title:safe(p.title),authors:Array.isArray(p.authors)?p.authors.map(safe):[],
          year:safe(p.year),identifier:safe(p.identifier),source:safe(p.source),url:safe(p.url),doi:safe(p.doi)}:undefined
      });
    }
    let files=0, artifacts=0;
    for(const input of inputs){
      if(!Number.isSafeInteger(input.id)||!digest(input.sha))fail();
      const source=byVersion.get(input.id);
      const file=input.sourcefile===true;
      const ref:Reference={kind:file?"sourcefile":"artifact",id:"v"+input.id+"-"+input.sha,
        label:file?"sourcefile"+(++files):"artifact"+(++artifacts),version:input.id,sha:input.sha};
      if(!source || source.row.branch!==row.branch || input.id>=version){
        ref.error="此输入版本已不在当前分支的可读历史中。";
      }else if(file && !(safe(source.row.file)&&safe(source.row.source_mime))){
        ref.error="此版本缺少来源文件记录。";
      }else if(source.row.cut){
        ref.error="输入版本只有部分正文，无法校验。";
      }else if(source.row.sha!==input.sha){
        ref.error="输入版本的内容校验失败，已停止预览。";
      }else{
        const v=source.row;
        Object.assign(ref,{text:source.text,mime:safe(v.source_mime),time:safe(v.time),origin:safe(v.origin?.title),
          filename:safe(v.file)||"成果-v"+input.id+".md",path:Array.isArray(v.path)?v.path.map(safe):[]});
      }
      refs.push(ref);
    }
    if(refs.length){
      const snapshot={version,references:refs,inline:row.reference_schema===1};
      snapshots[version]=snapshot;
      doc.report={...snapshot,linked:snapshots};
    }
  }
}
