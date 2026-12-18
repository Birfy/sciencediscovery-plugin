const by = selector => document.querySelector(selector);
let data, graph, focused;
const svg = by("#plot svg"), historyStack = [];

function append(parent,tag,value,cls) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}
function visit(n, previous) {
  by("#query").value = previous?.query ?? "";
  by("#kind").value = previous?.kind ?? "";
  search();
  show(n,previous?.loaded);
  by("main").scrollTop = previous?.top ?? 0;
  const details=by("article details");
  if(details) details.open=!!previous?.expanded;
  by("article").scrollTop = previous?.article ?? 0;
  by("#matches").scrollTop = previous?.results ?? 0;
  window.scrollTo(0,0);
}
function position() {
  return {
    node:focused,query:by("#query").value,kind:by("#kind").value,
    top:by("main").scrollTop,article:by("article").scrollTop,results:by("#matches").scrollTop,
    expanded:by("article details")?.open,loaded:by("#tree .branches")?.childElementCount
  };
}
function locate(n) {
  if (n !== focused || by("#query").value || by("#kind").value) {
    historyStack.push(position());
    if(historyStack.length>60) historyStack.shift();
  }
  visit(n);
}
function nodeLabel(n) {
  return Number.isInteger(n.treeNumber) ? "节点 "+String(n.treeNumber).padStart(2,"0")+" · " : "";
}
// The overview and the selected hypothesis use the same verified review fields.
// All assessors may have returned while the aggregate is still pending.
function reviewStatus(n) {
  if (Number.isFinite(n.reviewScore)) return "模型评审分 "+n.reviewScore;
  if (!Number.isInteger(n.reviewTotal) || n.reviewTotal<1 ||
      !Number.isInteger(n.reviews) || n.reviews<0 || n.reviews>n.reviewTotal) return "";
  return "已评审 "+n.reviews+" / "+n.reviewTotal +
    (n.reviews===n.reviewTotal ? " · 待汇总" : "");
}
function row(parent,relation,n) {
  const b = append(parent,"button","","row");
  append(b,"small",relation);
  if(relation.startsWith("→ 引用") || relation.startsWith("← 引用")) b.classList.add("citation");
  append(b,"span",nodeLabel(n)+n.title);
  if(n.experiment) append(b,"small",n.experiment,"experiment");
  b.title = n.goal || n.title;
  b.onclick = () => locate(n);
}
function search() {
  const q = by("#query").value.trim().toLowerCase(), kind = by("#kind").value;
  const list = by("#matches");
  list.replaceChildren();
  if (!q && !kind) return;
  const number = /^(?:节点\s*|#)0*([1-9]\d*)$/.exec(q);
  const matches = data.nodes.filter(n => (!kind || n.kind === kind) &&
      (number ? n.treeNumber === Number(number[1]) :
        [nodeLabel(n)+n.kind,n.title,n.detail,n.experiment,n.goal,n.measurement].join(" ").toLowerCase().includes(q)));
  if (!matches.length) append(list,"small","没有匹配节点");
  matches.slice(0,60).forEach(n => row(list,n.kind,n));
  if (matches.length > 60) append(list,"small","仅显示前 60 项，请缩小检索范围");
}
function draw(parent,tag,attributes,text="") {
  const node = document.createElementNS(svg.namespaceURI,tag);
  for (const [k,v] of Object.entries(attributes)) node.setAttribute(k,v);
  node.textContent = text;
  parent.append(node);
  return node;
}
function dot(n,x,y,root=false) {
  const g = draw(svg,"g",{tabindex:"0",role:"button","aria-label":n.kind+" "+n.title});
  g.onclick = () => locate(n);
  g.onkeydown = event => {
    if (event.key === "Enter" || event.key === " ") {event.preventDefault();locate(n)}
  };
  draw(g,"title",{},n.title);
  const tone = {文献:"#087967",证据:"#087967",成果:"#6552b7",演化:"#99530b",工具:"#566276",运行:"#12637d",输入文件:"#4f6e49",来源文件:"#117868"};
  draw(g,"circle",{cx:x,cy:y,r:root?29:19,fill:root?"#215fce":tone[n.kind]||"#46688f"});
  draw(g,"text",{x,y:y+4,"text-anchor":"middle",fill:"white","font-size":n.kind.length>=4&&!root?8:n.kind.length>2?10:13},n.kind);
  const title = Array.from(n.title);
  draw(g,"text",{x,y:y+(root?46:35),"text-anchor":"middle",fill:"var(--fg)","font-size":12},
       title.length>9?title.slice(0,8).join("")+"…":n.title);
}
// The question and its root direction often share a long title. Show the
// actual children of that direction without adding synthetic graph edges.
function treeOverview(n, related, loaded) {
  const tree=by("#tree");
  tree.replaceChildren();
  const rootEdge=related.find(([a,b,t])=>a===n.key && t==="研究树" && graph.get(b)?.kind==="方向");
  if(n.kind!=="问题" || !rootEdge) return false;
  const direction=graph.get(rootEdge[1]);
  const descendants=new Map();
  for(const [a,b,relation] of data.edges) {
    const child=graph.get(b);
    if(relation!=="展开" || !child || !["方向","假设"].includes(child.kind)) continue;
    if(!descendants.has(a)) descendants.set(a,[]);
    descendants.get(a).push(child);
  }
  if(!descendants.has(direction.key)) return false;
  const title=append(tree,"button","","direction");
  append(title,"small",nodeLabel(direction)+"研究方向");
  append(title,"b",direction.title);
  title.onclick=()=>locate(direction);
  const list=append(tree,"div","","branches");
  // Use only recorded expansion edges. Iterate and page to keep deep trees bounded.
  const seen=new Set([direction.key]), stack=[];
  function enqueue(parent,depth) {
    const group=descendants.get(parent.key) || [];
    for(let i=group.length-1;i>=0;i--) stack.push([group[i],depth,parent]);
  }
  enqueue(direction,0);
  const more=append(tree,"button","显示更多节点","more");
  function batch(limit=24) {
    let count=0;
    while(stack.length && count<limit) {
      const [child,depth,parent]=stack.pop();
      if(seen.has(child.key)) continue;
      seen.add(child.key);
      count++;
      const card=append(list,"button","","hypothesis");
      card.style.setProperty("--depth",Math.min(depth,4));
      const line=append(card,"span","","line");
      append(line,"b",nodeLabel(child)+child.kind);
      const status=reviewStatus(child);
      if(status) append(line,"small",status);
      if(depth && parent.treeNumber) append(card,"small","从节点 "+String(parent.treeNumber).padStart(2,"0")+" 展开","parent");
      append(card,"span",child.title,"excerpt");
      card.title=child.title;
      card.onclick=()=>locate(child);
      enqueue(child,depth+1);
    }
    more.hidden=!stack.length;
  }
  more.onclick=()=>batch();
  batch(loaded);
  append(tree,"small","选择节点，查看完整内容和关联记录。");
  return true;
}
function show(n,loaded) {
  focused=n;
  by("#back").disabled=!historyStack.length;
  svg.replaceChildren();
  const box=by("#edges"), article=by("article");
  box.replaceChildren();
  article.replaceChildren();
  const status=reviewStatus(n);
  const heading=status ? append(article,"div","","review-line") : article;
  append(heading,"span",nodeLabel(n)+n.kind,"tag");
  if (status) append(heading,"span",status,"review-status").setAttribute("role","status");
  append(article,"b",n.title);
  if(Number.isInteger(n.referenceCount)) {
    append(article,"p","正文中有 "+n.referenceCount+" 项可追溯引用。输入版本和证据快照仅表示当时的可用材料。","reference-count");
    const details=append(article,"details","");
    append(details,"summary","保存时间、校验值与正文摘录");
    append(details,"small",n.detail);
  } else if(n.experiment) {
    append(article,"span",n.experiment,"algorithm");
    if(n.goal) append(article,"p",n.goal);
    if(n.measurement) append(article,"strong",n.measurement);
    const details=append(article,"details","");
    append(details,"summary","时间、校验值与正文摘录");
    append(details,"small",n.detail);
  } else if(n.detail) append(article,"small",n.detail);
  article.scrollTop=0;
  const nearby=new Set();
  const related=data.edges.filter(([a,b])=>a===n.key||b===n.key);
  const rank=([a,b,t])=>t.startsWith("引用") ? (a===n.key ? 0 : 1) : 2;
  related.sort((a,b)=>rank(a)-rank(b));
  for(const [a,b,t] of related) {
    const v=graph.get(a===n.key?b:a);
    if(!v) continue;
    nearby.add(v);
    row(box,(a===n.key?"→ ":"← ")+t,v);
  }
  by("#count").textContent=box.childElementCount+" 条";
  if(!nearby.size) append(box,"small","该节点暂时没有关联记录");
  const expanded=treeOverview(n,related,loaded);
  by("#tree").hidden=!expanded;
  by("#plot").hidden=expanded;
  article.hidden=expanded;
  if(expanded) return;
  // Keep the result and baseline reachable even with many input files.
  const ordered=Array.from(nearby);
  const visible=n.kind==="运行"
    ? ordered.sort((a,b)=>Number(a.kind==="输入文件")-Number(b.kind==="输入文件")).slice(0,8)
    : related.some(edge=>rank(edge)<2) ? ordered.slice(0,8) : ordered.slice(-8);
  const points=visible.map((v,i) => {
    const angle=i*2*Math.PI/visible.length-Math.PI/2;
    const x=230+158*Math.cos(angle),y=153+119*Math.sin(angle);
    draw(svg,"line",{x1:230,y1:153,x2:x,y2:y,stroke:"#a5bada","stroke-width":1.5});
    return [v,x,y];
  });
  points.forEach(point => dot(...point));
  dot(n,230,153,true);
  by("footer").textContent=nearby.size>8?"图中显示 8 个相邻节点，全部关系见列表":"";
}
function updateGraph(next) {
  const nodes=new Map(next.nodes.map(n=>[n.key,n]));
  if (!nodes.size) throw new Error("Empty graph");
  // History references the newest records only. A new center or scope is
  // deliberate navigation, never a request to restore the old selection.
  const keep=focused && nodes.has(focused.key) && data.focus===next.focus &&
      JSON.stringify(data.scope)===JSON.stringify(next.scope);
  const before=keep ? position() : null;
  const history=keep ? historyStack.filter(item=>nodes.has(item.node.key))
    .map(item=>({...item,node:nodes.get(item.node.key)})) : [];
  historyStack.splice(0,historyStack.length,...history);
  data=next;
  graph=nodes;
  focused=(keep && nodes.get(focused.key)) || graph.get(data.focus) || data.nodes[0];
  const empty = graph.size === 1 && data.edges.length === 0;
  const counts = graph.size+" 个节点 · "+data.edges.length+" 条关系";
  by("#stats").textContent = data.studying
    ? (empty ? "研究进行中" : "研究进行中 · "+counts)
    : (empty ? "当前会话" : "全图 "+counts);
  by("nav").hidden = by("main").hidden = empty;
  by("#empty").hidden = !empty;
  if (empty) {
    const initial = focused.title === "01 · 主问题";

    by("#empty h2").textContent = initial ? "从一个研究问题开始" : focused.title.replace(/^01 · /,"");
    by("#empty p").textContent = data.studying
      ? "正在生成研究方向。首批假设生成后，图谱会自动更新。"
      : initial
      ? "在对话中发送「研究树：你的问题」，也可从科研笔记选择任务。普通聊天不会自动写入图谱。"
      : "课题已登记，还没有关联记录。启动研究或发送「添加证据：内容」，图谱会随研究进展更新。";
  }
  by("#kind").options.length=1;
  for(const kind of new Set(data.nodes.map(n=>n.kind))) append(by("#kind"),"option",kind).value=kind;
  visit(focused,before);
}
by("#kind").onchange=search;
by("#query").oninput=search;
by("#back").onclick=()=>{
  const previous=historyStack.pop();
  if(previous) visit(previous.node,previous);
};
by("#home").onclick=()=>{historyStack.length=0;visit(graph.get(data.focus)||data.nodes[0])};

// A panel switch can overlap publication of the next immutable resource.
// Retry the current revision only. Never fall back to a different resource.
let pending, retryTimer;
const delays = [350, 1000, 2500];
function showFailure() {
  const status=by("#stats");
  status.textContent=data ? "更新失败，显示上次记录 " : "图谱未加载 ";
  const retry=append(status,"button","重试");
  retry.onclick=()=>loadGraph();
}
function receiveGraph(value) {
  if (!pending || document.currentScript !== pending || pending.dataset.revision !== location.hash) return;
  pending=null;
  try { updateGraph(JSON.parse(value)); }
  catch { showFailure(); }
}
function loadGraph(attempt=0) {
  clearTimeout(retryTimer);
  pending?.remove();
  pending=null;
  const revision=location.hash;
  const id=revision.slice(1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(id)) return showFailure();
  if (!attempt && by("#stats button")) by("#stats").textContent="正在加载…";
  const script=document.createElement("script");
  pending=script;
  script.dataset.revision=revision;
  script.src="../"+id+"/sd-memory-data.js";
  script.onerror=script.onload=()=>{
    script.remove();
    // A loaded script must also have supplied a matching receiveGraph call.
    if (pending!==script || revision!==location.hash) return;
    pending=null;
    if (attempt>=delays.length) return showFailure();
    by("#stats").textContent=(data?"更新":"加载")+"重试中 · "+(attempt+1)+" / "+delays.length;
    retryTimer=setTimeout(()=>{
      if (location.hash===revision) loadGraph(attempt+1);
    },delays[attempt]);
  };
  document.head.append(script);
}
if (document.currentScript?.src) {
  window.addEventListener("hashchange",()=>loadGraph());
  loadGraph();
}
