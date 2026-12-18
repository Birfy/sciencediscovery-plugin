import {useEffect, useRef, useState} from "react";

let ready: Promise<void> | undefined;
function loadViewer() {
  if (ready) return ready;
  const assets = document.getElementById("data")!.dataset;
  const css = document.createElement("link");
  const scripts = assets.molJs!.split(" ").map(src => {
    const script = document.createElement("script");
    script.async = false; // Preserve webpack registration order.
    script.src = src;
    return script;
  });
  css.rel = "stylesheet";
  css.href = assets.molCss!;
  const load = (node: HTMLScriptElement | HTMLLinkElement) => new Promise<void>((resolve, reject) => {
    node.onload = () => resolve();
    node.onerror = () => reject(new Error("Mol* asset unavailable"));
    document.head.appendChild(node);
  });
  ready = Promise.all([load(css), ...scripts.map(load)]).then(() => {
    if (!window.SDMolstar?.mount) throw new Error("Mol* unavailable");
  }).catch(error => {
    css.remove();
    scripts.forEach(script=>script.remove());
    ready = undefined;
    throw error;
  });
  return ready;
}

export function InspectStructure({name,content,format,crystal}) {
  const [open, setOpen] = useState(Boolean(crystal));
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const target = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!open) return;
    let active = true;
    let destroy: (()=>void) | undefined;
    const modal = dialog.current!;
    const container = target.current!;
    modal.showModal();
    loadViewer().then(()=>{
      if (!active) return;
      destroy = window.SDMolstar.mount(container, {content, format, name}, ()=>setOpen(false));
    }).catch(()=>{if(active)setError(true)});
    return ()=>{
      active = false;
      modal.close();
      // Mol* owns a separate React root. Unmount outside the reader commit.
      if (destroy) queueMicrotask(destroy);
    };
  },[open,name,content,format]);
  if (!document.getElementById("data")?.dataset.molJs) return null;
  return <>
    <button type="button" className="inspect-button" title={crystal?"用 Mol* 按对称性展开晶胞":"查看序列、测量与结构组件"}
      onClick={()=>{setError(false);setOpen(true)}}>{crystal?"查看晶胞":"Mol*"}</button>
    {open && <dialog ref={dialog} className="inspect" aria-label="Mol* 结构分析"
      onCancel={e=>{e.preventDefault();setOpen(false)}}
      onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setOpen(false)}}}>
      <div className="inspect-loading">
        <span role="status">{error ? "无法加载本地 Mol* 组件，请重新打开阅读器。" : "正在加载 Mol*…"}</span>
        <button type="button" onClick={()=>setOpen(false)}>返回预览</button>
      </div>
      <div ref={target} className="inspect-root"/>
    </dialog>}
  </>;
}
