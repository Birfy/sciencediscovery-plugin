import {useEffect,useRef,useState} from "react";
export default function Geometry({content,format,name}){
 const ref=useRef(null),viewer=useRef(null),stats=useRef(null);
 const [mode,choose]=useState("auto"),[warn,setWarn]=useState("");
 const styles={stick:{stick:{radius:.14},sphere:{scale:.24}},line:{line:{linewidth:1.6}},sphere:{sphere:{scale:.72}},cartoon:{cartoon:{color:'spectrum'}}};
 function style(v,key){
   const polymer=v.selectedAtoms({atom:"CA"}).length>2;
   let k=key==="auto"?(polymer?"cartoon":"stick"):key;
   if(k==="cartoon"&&!polymer)k="stick";
   v.setStyle({},styles[k]);
   if(k==="cartoon")v.setStyle({hetflag:true},styles.stick);
   v.render();
 }
 useEffect(()=>{
   let v;
   try{
     if(!window.$3Dmol)throw new Error("3D 组件未加载");
     ref.current.replaceChildren();
     v=window.$3Dmol.createViewer(ref.current,{backgroundColor:"#f6f9fd",antialias:true,backgroundAlpha:1});
     viewer.current=v;
     const mode=/\.pqr$/i.test(name)?"pqr":format;
     v.addModel(content,mode,{keepH:true});
     const atoms=v.selectedAtoms({});
     if(!atoms.length)throw Error("无法识别结构记录");
     stats.current.textContent=mode.toUpperCase()+"　·　"+atoms.length.toLocaleString()+" 个原子";
     style(v,"auto");v.zoomTo();v.render();
     const resize=new ResizeObserver(()=>{v.resize();v.render()});
     resize.observe(ref.current);
     return ()=>{resize.disconnect();v.clear();viewer.current=null};
   }catch(e){setWarn("无法显示该文件。请检查结构格式及 WebGL 支持，可切换至源文。");}
 },[content,format,name]);
 return <section className="geometry">
  <div className="tools"><span ref={stats}/><select aria-label="显示方式" value={mode} onChange={e=>{choose(e.target.value);style(viewer.current,e.target.value)}} disabled={!!warn}>
  <option value="auto">自动</option><option value="cartoon">丝带</option><option value="stick">球棍</option><option value="sphere">空间填充</option><option value="line">线框</option></select>
  <button onClick={()=>{viewer.current.zoomTo();viewer.current.render()}} disabled={!!warn}>居中</button></div>
  {warn?<p role="alert">{warn}</p>:null}
  <div className="stage" ref={ref}/>
  <div className="caption">拖动旋转　·　滚轮缩放　·　右键拖动平移</div>
 </section>
}
