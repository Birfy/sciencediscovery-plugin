import {cifTrajectoryFormat} from "../molecular";
import {InspectStructure} from "./InspectStructure";
import {canvasStructure} from "./CanvasStructure";
import {useEffect,useRef,useState} from "react";
export default function Geometry({content,format,name}){
 const crystal=format==="cif" && cifTrajectoryFormat(content)==="cifCore";
 const ref=useRef(null),viewer=useRef(null),stats=useRef(null);
 const [mode,choose]=useState("auto"),[warn,setWarn]=useState("");
 const [software,setSoftware]=useState(false);
 const [ready,setReady]=useState(false);
 const [expanded,expand]=useState(false);
 const toggle=useRef(null), start=useRef(null), detail=useRef(null);
 function inspect(atom){
   if(!detail.current)return;
   detail.current.textContent=atom ? [
     atom.chain && "链 "+atom.chain,
     [atom.resn,atom.resi,atom.icode?.trim()].filter(x=>x!=null && x!=="").join(" "),
     atom.atom || atom.elem,
     [atom.x,atom.y,atom.z].map(x=>x.toFixed(3)).join(", ")+" Å",
   ].filter(Boolean).join("　·　") : "";
 }
 // The host denies the fullscreen API. Expand inside the reader without
 // replacing the canvas, losing its camera, or touching the parent document.
 useEffect(()=>{
   if(!expanded)return;
   const close=e=>{
     if(e.key==="Escape"){e.preventDefault();e.stopPropagation();expand(false)}
   };
   const bars=ref.current.closest("main").querySelectorAll(":scope > header, :scope > .package");
   bars.forEach(bar=>bar.inert=true);
   toggle.current.focus({preventScroll:true});
   document.addEventListener("keydown",close);
   return ()=>{
     bars.forEach(bar=>bar.inert=false);
     document.removeEventListener("keydown",close);
   };
 },[expanded]);
 function down(e){
   start.current=!expanded && !warn && e.button===0 && e.isPrimary
     ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
 }
 function move(e){
   const origin=start.current;
   if(origin && (origin.id!==e.pointerId || Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>4)){
     start.current=null;
   }
 }
 function up(e){
   move(e);
   if(start.current && e.button===0){inspect(null); expand(true)}
   start.current=null;
 }
 const styles={stick:{stick:{radius:.14},sphere:{scale:.24}},line:{line:{linewidth:1.6}},sphere:{sphere:{scale:.72}},cartoon:{cartoon:{color:'spectrum'}}};
 function style(v,key){
   if(v.setMode) return v.setMode(key);
   const polymer=v.selectedAtoms({atom:"CA"}).length>2;
   let k=key==="auto"?(polymer?"cartoon":"stick"):key;
   if(k==="cartoon"&&!polymer)k="stick";
   v.setStyle({},styles[k]);
   if(k==="cartoon")v.setStyle({hetflag:true},styles.stick);
   v.render();
 }
 useEffect(()=>{
   let v;
   expand(false); setReady(false); inspect(null); setWarn(""); choose("auto"); setSoftware(false);
   stats.current.textContent="";
   const type=/\.pqr$/i.test(name)?"pqr":format;
   try{
     if(!window.$3Dmol)throw new Error("3D 组件未加载");
     ref.current.replaceChildren();
     v=window.$3Dmol.createViewer(ref.current,{backgroundColor:"#f6f9fd",antialias:true,backgroundAlpha:1});
     viewer.current=v;
     const mode=type;
     v.addModel(content,mode,{keepH:true});
     const atoms=v.selectedAtoms({});
     if(!atoms.length || atoms.some(a=>![a.x,a.y,a.z].every(Number.isFinite)))throw Error("无法识别结构记录");
     stats.current.textContent=mode.toUpperCase()+"　·　"+atoms.length.toLocaleString()+(crystal?" 个输入位点":" 个原子");
     v.setHoverable({},true,atom=>inspect(atom),()=>inspect(null));
     style(v,"auto");v.zoomTo();v.render();
     const resize=new ResizeObserver(()=>{v.resize();v.render()});
     resize.observe(ref.current);
     setReady(true);
     return ()=>{resize.disconnect();v.clear();viewer.current=null};
   }catch{
     try{v?.clear()}catch{}
     viewer.current=null;
     ref.current.replaceChildren();
     try{
       const cpu=canvasStructure(ref.current,content,type,inspect);
       viewer.current=cpu;
       setSoftware(true);
       stats.current.textContent=type.toUpperCase()+"　·　"+cpu.count.toLocaleString()+(crystal?" 个输入位点":" 个原子")+"　·　兼容渲染";
       return ()=>{cpu.clear();viewer.current=null};
     }catch{
       setWarn("无法读取结构，请检查文件格式与原子坐标，或切换至源文。");
     }
   }
 },[content,format,name]);
 return <section className={expanded?"geometry is-expanded":"geometry"} role="group" aria-label={name+" 的三维结构"}>
  {expanded && <strong className="geometry-name" title={name}>{name}</strong>}
  <div className="tools"><span ref={stats}/><select aria-label="显示方式" value={mode} onChange={e=>{choose(e.target.value);style(viewer.current,e.target.value)}} disabled={!!warn}>
  <option value="auto">自动</option>{!software && <option value="cartoon">丝带</option>}<option value="stick">球棍</option><option value="sphere">{software?"球体":"空间填充"}</option><option value="line">线框</option></select>
  <button onClick={()=>{viewer.current.zoomTo();viewer.current.render()}} disabled={!!warn}>居中</button>
  {ready && !software && !warn && <InspectStructure {...{name,content,format,crystal}}/>}
  <button type="button" ref={toggle} aria-expanded={expanded} disabled={!!warn}
    onClick={()=>{inspect(null);expand(!expanded)}}>{expanded?"退出放大":"放大查看"}</button></div>
  {crystal && !warn && <small>{software?"兼容模式仅显示输入位点，查看晶胞需要 WebGL。":"此处显示文件中的位点。点「查看晶胞」按对称性展开，重合位置可能重复计数。"}</small>}
  {warn?<p role="alert">{warn}</p>:null}
  <div className="stage" ref={ref} hidden={!!warn} onPointerDownCapture={down} onPointerMoveCapture={move}
    onPointerUpCapture={up} onPointerCancelCapture={()=>{start.current=null}}/>
  <div className="caption" hidden={!!warn}><span ref={detail}/><span>{expanded?"Esc 返回":"单击放大"}　·　拖动旋转　·　滚轮缩放　·　右键拖动平移</span></div>
 </section>
}
