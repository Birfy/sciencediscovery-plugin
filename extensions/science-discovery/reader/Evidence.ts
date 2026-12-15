// Read-only preview. Never extract paths or restore instructions from another workspace.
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
  const docs=[{name:"README.md",bytes:members.get("README.md")||fail()}];
  for(const session of json("records.json").sessions??[]){
    for(const row of session.workspace??[]){
      if(typeof row.path!=="string"|| !/\.(md|csv|tsv|txt|json|py|pdb|cif|mmcif|mcif|sdf|mol2?|xyz|ent|pqr)$/i.test(row.path))continue;
      const bytes=members.get("objects/"+row.objectPath?.replace(/^objects\//,""));
      if(bytes&&bytes.length<=2000000 && docs.length<512)docs.push({name:row.path.slice(-200),bytes})
    }
  }
  return {title:m.source.title.slice(0,120),docs};
}
