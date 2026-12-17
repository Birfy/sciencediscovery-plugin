// Orthographic fallback for Electron sessions where the GPU cannot create a
// WebGL context. Keep 3Dmol's parser and inferred bonds identical to the GL view.
export function canvasStructure(container, content, format, inspect) {
  const model = new window.$3Dmol.GLModel(0);
  model.addMolData(content, format, {keepH: true});
  const atoms = model.selectedAtoms({});
  if (!atoms.length || atoms.some(a => ![a.x,a.y,a.z].every(Number.isFinite))) {
    throw Error("无有效坐标");
  }
  const axes = ["x","y","z"];
  const center = axes.map(k => {
    let lo = Infinity, hi = -Infinity;
    for (const a of atoms) { lo = Math.min(lo,a[k]); hi = Math.max(hi,a[k]); }
    return (lo+hi)/2;
  });
  const colors = {O:"#e44955", N:"#3867c9", C:"#526880", H:"#d7e1ed", S:"#d9a426", P:"#ed793c", Cl:"#1e9775"};
  const points = atoms.map(a => ({
    atom:a, x:a.x-center[0], y:a.y-center[1], z:a.z-center[2],
    color:colors[a.elem] || "#438f98", hydrogen:a.elem === "H",
    edges:(a.bonds || []).filter(j => j > a.index && j < atoms.length)
  }));
  const radius = points.reduce((r,a)=>Math.max(r,Math.hypot(a.x,a.y,a.z)),1);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas 不可用");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab";
  canvas.setAttribute("aria-label", "分子结构，可拖动旋转、滚轮缩放");
  container.replaceChildren(canvas);
  let yaw = 0, pitch = 0, zoom = 1, dx = 0, dy = 0, drag, frame = 0;
  let mode = "auto", visible = [];
  function draw() {
    frame = 0;
    const w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(devicePixelRatio,2);
    if (!w || !h) return;
    if (canvas.width!==Math.round(w*dpr)) canvas.width=Math.round(w*dpr);
    if (canvas.height!==Math.round(h*dpr)) canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    const scale=.44*Math.min(w,h)*zoom/(radius+.7);
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const projected=points.map(a=>{
      const z=cy*a.z-sy*a.x;
      return {x:w/2+dx+scale*(cy*a.x+sy*a.z), y:h/2+dy-scale*(cp*a.y-sp*z), z:sp*a.y+cp*z, a};
    });
    ctx.lineCap="round";
    if (mode!=="sphere") {
      ctx.lineWidth=mode==="line"?1:Math.max(1.3,Math.min(14,scale*.19));
      for (const p of projected) for (const j of p.a.edges) {
        const q=projected[j];
        ctx.strokeStyle="#8fa3b8";
        ctx.beginPath(); ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
      }
    }
    visible = projected;
    projected.sort((a,b)=>a.z-b.z);
    for (const p of projected) {
      const r=mode==="line"?1.5:Math.max(1.3,scale*(mode==="sphere"?1.1:.34)*(p.a.hydrogen ? .68 : 1));
      p.radius = r;
      ctx.globalAlpha=Math.max(.4,Math.min(1,.8+.32*p.z/radius));
      ctx.fillStyle=p.a.color;
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fill();
      if(r>2.5) {
        ctx.fillStyle="rgba(255,255,255,.36)";
        ctx.beginPath();ctx.arc(p.x-.28*r,p.y-.32*r,.32*r,0,2*Math.PI);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  const render=()=>{if(!frame) frame=requestAnimationFrame(draw)};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    inspect(null);
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,pan:e.button===2};
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onpointermove=e=>{
    if (!drag) {
      // The last sphere painted owns the pixel, even after pan or rotation.
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      for (let i = visible.length - 1; i >= 0; --i) {
        const p = visible[i];
        if ((x-p.x)**2 + (y-p.y)**2 <= Math.max(p.radius, 3)**2) {
          inspect(p.a.atom);
          return;
        }
      }
      inspect(null);
      return;
    }
    const x=e.clientX-drag.x, y=e.clientY-drag.y;
    if(drag.pan){dx+=x;dy+=y}else{yaw+=x*.012;pitch+=y*.012}
    drag.x=e.clientX;drag.y=e.clientY;
    render();
  };
  canvas.onpointerleave=()=>inspect(null);
  canvas.onwheel=e=>{
    inspect(null);
    e.preventDefault();
    zoom=Math.max(.15,Math.min(12,zoom*Math.exp(-e.deltaY*.0015)));
    render();
  };
  const observer=new ResizeObserver(render);
  observer.observe(container);
  render();
  return {
    count:atoms.length,
    setMode(key){mode=key;render()},
    zoomTo(){yaw=pitch=dx=dy=0;zoom=1},
    render,
    clear(){observer.disconnect();cancelAnimationFrame(frame);canvas.remove()}
  };
}
