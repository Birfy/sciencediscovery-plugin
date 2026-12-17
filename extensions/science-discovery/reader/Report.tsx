import {useEffect, useRef, useState} from "react";
import {DocumentPreview} from "./views/DocumentPreview";
import "./report.css";

type Reference = {
  kind:"evidence"|"artifact"; label:string; id:string; sha:string; text?:string;
  claims?:string[]; version?:number; error?:string; filename?:string; time?:string;
  origin?:string; path?:string[];
  paper?:{title:string; authors?:string[]; year?:string; identifier:string; source:string; url?:string; doi?:string};
};
type Snapshot = {references:Reference[]; version:number; inline:boolean};

function Details({item, version, close}:{item:Reference;version:number;close:()=>void}) {
  const box=useRef<HTMLDialogElement>(null);
  const [trace,setTrace]=useState(false);
  const paper=item.paper;
  const evidence=item.kind==="evidence";
  useEffect(()=>{
    const dialog=box.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog className="sd-detail" ref={box} aria-labelledby="ref-title"
    onCancel={e=>{e.preventDefault();close()}}>
    <div className="sd-heading">
      <span>{evidence?"证据":"输入成果"}</span>
      <small>报告 v{version}　/　{item.label}</small>
      <button type="button" onClick={close} aria-label="关闭引用">×</button>
    </div>
    <h2 id="ref-title">{evidence ? paper?.title || item.text : "v"+item.version+" · "+(item.filename||"输入版本")}</h2>
    <div className="sd-tabs">
      <button aria-pressed={!trace} onClick={()=>setTrace(false)}>预览</button>
      <button aria-pressed={trace} onClick={()=>setTrace(true)}>溯源</button>
    </div>
    <div className="sd-ref-body" key={String(trace)}>
      {!trace ? evidence ? <>
          <p>{item.text}</p>
          <small>{paper?"已收录题录 · 请核对原文":"分支笔记 · 保存时的内容"}</small>
          {item.claims?.map((t,i)=><blockquote key={i}>用户标注的原句　{t}</blockquote>)}
        </> : item.error ? <p role="alert">{item.error}</p> :
          <DocumentPreview slot={{label:item.filename,path:item.filename,loading:false,content:item.text}}
            expanded={true} onExpand={()=>{}}/>
      : <>
        {paper ? <section className="sd-paper">
          <small>文献　·　{paper.source}　{paper.year}</small>
          <strong>{paper.title}</strong>
          {paper.authors?.length>0 && <p>{paper.authors.join(" · ")}</p>}
          <div>{paper.identifier}</div>
          {paper.doi && <div>DOI　{paper.doi}</div>}
          {paper.url && <p className="sd-url">{paper.url}</p>}
          <small>本次快照只保存了题录。可复制网址核对原文。</small>
        </section> : evidence ? <p>证据来自保存报告时的分支，未关联文献题录。</p> :
          <section><p>输入 v{item.version} → 报告 v{version}</p>
          {item.time && <p>{item.time}</p>}{item.origin && <p>接续自 {item.origin}</p>}
          {item.path?.length>0 && <p>{item.path.join(" / ")}</p>}
          {item.error && <p role="alert">{item.error}</p>}</section>}
        <div className="sd-hash"><small>{evidence?"证据文本":"输入版本"} SHA-256</small><code>{item.sha}</code></div>
      </>}
    </div>
  </dialog>
}

export function Report({slot,snapshot}:{slot:any;snapshot:Snapshot}) {
  const [selected,select]=useState<Reference|null>(null);
  const refs=snapshot.references;
  return <>
    <DocumentPreview slot={{...slot,references:snapshot.inline?refs:[]}} expanded={true}
      onExpand={()=>{}} onReferenceClick={select}/>
    <section className="sd-refs">
      <strong>引用与输入</strong><small>　v{snapshot.version} 保存时的记录</small>
      {refs.map(ref=><button type="button" key={ref.label} onClick={()=>select(ref)}>
        <span>{ref.kind==="evidence"?"证据 "+ref.label.slice(8):"输入 v"+ref.version}</span>
        <span>{ref.paper?.title || ref.filename || ref.error || ref.text}</span>
        <span aria-hidden>›</span>
      </button>)}
    </section>
    {selected && <Details item={selected} version={snapshot.version} close={()=>select(null)}/>}
  </>
}
