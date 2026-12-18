import {useCallback, useLayoutEffect, useId, useRef, useState} from "react";
import {DocumentPreview} from "./views/DocumentPreview";
import "./report.css";

export type Reference = {
  kind:"evidence"|"artifact"|"sourcefile"; mime?:string; label:string; id:string; sha:string; text?:string;
  live?:"present"|"missing"|"ambiguous"; claims?:string[]; version?:number; error?:string; filename?:string; time?:string;
  origin?:string; path?:string[];
  paper?:{title:string; authors?:string[]; year?:string; identifier:string; source:string; url?:string; doi?:string};
};
export type Snapshot = {references:Reference[]; version:number; inline:boolean;
  focus?:string; limited?:boolean; linked?:Record<number,Snapshot>};
type Layer = {item:Reference; version:number};
type Open = (ref:Reference, version:number)=>void;

function Body({slot,snapshot,open}:{slot:any;snapshot:Snapshot;open:Open}) {
  const refs=snapshot.references;
  // A new handler makes the upstream Markdown renderer remount every chip.
  // Stable handlers preserve the original focus target behind a dialog.
  const choose=useCallback((ref:Reference)=>open(ref,snapshot.version),[open,snapshot.version]);
  return <>
    <DocumentPreview slot={{...slot,references:snapshot.inline?refs:[]}} expanded={true}
      onExpand={()=>{}} onReferenceClick={choose}/>
    <section className="sd-refs">
      <strong>引用与输入</strong><small>　v{snapshot.version} 保存时的记录</small>
      {snapshot.limited && <p>部分上游引用超出预览容量，可从成果列表单独打开。</p>}
      {refs.map(ref=><button type="button" key={ref.label} data-ref-id={ref.id} onClick={()=>choose(ref)}>
        <span>{ref.kind==="evidence"?"证据 "+ref.label.slice(8):ref.kind==="sourcefile"?"文件 v"+ref.version:"输入 v"+ref.version}</span>
        <span>{ref.paper?.title || ref.filename || ref.error || ref.text}</span>
        <span aria-hidden>›</span>
      </button>)}
    </section>
  </>
}

function Details({item,version,close,nested,open}:Layer & {close:()=>void;nested?:Snapshot;open:Open}) {
  const title=useId();
  function dismiss() {
    box.current?.close();
    close();
  }
  const slot={label:item.filename,path:item.filename,loading:false,content:item.text};
  const box=useRef<HTMLDialogElement>(null);
  const [trace,setTrace]=useState(false);
  const paper=item.paper;
  const evidence=item.kind==="evidence";
  const file=item.kind==="sourcefile";
  useLayoutEffect(()=>{
    const dialog=box.current!;
    const active=document.activeElement;
    const trigger=active instanceof HTMLButtonElement ? active :
      Array.from(document.querySelectorAll<HTMLButtonElement>(".sd-refs button"))
        .find(el=>el.dataset.refId===item.id);
    dialog.showModal();
    return ()=>{
      // Close before React detaches the dialog, while the parent is still mounted.
      dialog.close();
      if(trigger instanceof HTMLButtonElement && trigger.isConnected) {
        trigger.focus({preventScroll:trigger===active});
      }
    };
  },[]);
  return <dialog className="sd-detail" ref={box} aria-labelledby={title}
    onCancel={e=>{e.preventDefault();e.stopPropagation();dismiss()}}>
    <div className="sd-heading">
      <span>{evidence?"证据":file?"来源文件":"输入成果"}</span>
      <small>报告 v{version}　/　{item.label}</small>
      <button type="button" onClick={dismiss} aria-label="关闭引用">×</button>
    </div>
    <h2 id={title}>{evidence ? paper?.title || item.text : "v"+item.version+" · "+(item.filename||"输入版本")}</h2>
    <div className="sd-tabs">
      <button aria-pressed={!trace} onClick={()=>setTrace(false)}>预览</button>
      <button aria-pressed={trace} onClick={()=>setTrace(true)}>溯源</button>
    </div>
    <div className="sd-ref-body" key={String(trace)}>
      {!trace ? evidence ? <>
          {item.live==="missing" && <div className="sd-missing">
            <strong>没有找到这条记忆</strong>
            <p>当前分支中已无此记录。下面显示报告保存时的内容。</p>
          </div>}
          {item.live==="ambiguous" && <p>分支中有同名记录，请在主对话核对编号。</p>}
          <p>{item.text}</p>
          <small>{paper?"已收录题录 · 请核对原文":"分支笔记 · 保存时的内容"}</small>
          {item.live==="present" && <p><small>管理这条记忆　·　科研笔记 → 成果 → v{version} → 证据 {item.label.slice(8)}</small></p>}
          {item.claims?.map((t,i)=><blockquote key={i}>用户标注的原句　{t}</blockquote>)}
        </> : item.error ? <p role="alert">{item.error}</p> :
          file ? <>
            <small>保存时的正文 · 文件快照 v{item.version}</small>
            <pre>{item.text}</pre>
          </> : nested ? <Body slot={slot} snapshot={nested} open={open}/> :
          /\.html?$/i.test(item.filename||"") ? <pre>{item.text}</pre> :
          <DocumentPreview slot={slot} expanded={true} onExpand={()=>{}}/>
      : <>
        {paper ? <section className="sd-paper">
          <small>文献　·　{paper.source}　{paper.year}</small>
          {paper.authors?.length>0 && <p>{paper.authors.join(" · ")}</p>}
          <div>{paper.identifier}</div>
          {paper.doi && <div>DOI　{paper.doi}</div>}
          {paper.url && <p className="sd-url">{paper.url}</p>}
          <small>本次快照只保存了题录。可复制网址核对原文。</small>
        </section> : evidence ? <p>证据来自保存报告时的分支，未关联文献题录。</p> :
          <section><p>{file?"文件快照":"输入"} v{item.version} → 报告 v{version}</p>
          {file && !item.error && <><p>路径　{item.filename}</p><p>媒体类型　{item.mime}</p></>}
          {item.time && <p>{item.time}</p>}{item.origin && <p>接续自 {item.origin}</p>}
          {item.path?.length>0 && <p>{item.path.join(" / ")}</p>}
          {item.error && <p role="alert">{item.error}</p>}</section>}
        <div className="sd-hash"><small>{evidence?"证据文本":file?"快照正文":"输入版本"} SHA-256</small><code>{item.sha}</code></div>
      </>}
    </div>
  </dialog>
}

export function Report({slot,snapshot}:{slot:any;snapshot:Snapshot}) {
  const [stack,setStack]=useState<Layer[]>(()=>{
    const target=snapshot.references.find(ref=>ref.id===snapshot.focus && !ref.error);
    return target ? [{item:target,version:snapshot.version}] : [];
  });
  const open=useCallback((item:Reference,version:number)=>{
    setStack(previous=>[...previous,{item,version}]);
  },[]);
  return <>
    <Body slot={slot} snapshot={snapshot} open={open}/>
    {stack.map(({item,version},depth)=>
      <Details key={depth} item={item} version={version}
        nested={item.version && item.version<version && !item.error
          ? snapshot.linked?.[item.version] : undefined}
        open={open} close={()=>setStack(previous=>previous.slice(0,depth))}/>
    )}
  </>
}
