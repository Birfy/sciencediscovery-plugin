const by = selector => document.querySelector(selector);
const graph = new Map(data.nodes.map(n => [n.key,n]));
const svg = by("#plot svg"), historyStack = [];
let focused = graph.get(data.focus) || data.nodes[0];
function append(parent,tag,value,cls) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}
function locate(n) {
  if (n !== focused) historyStack.push(focused);
  by("#query").value = "";
  by("#kind").value = "";
  search();
  show(n);
  window.scrollTo(0,0);
}
function row(parent,relation,n) {
  const b = append(parent,"button","","row");
  append(b,"small",relation);
  if(relation.startsWith("→ 引用") || relation.startsWith("← 引用")) b.classList.add("citation");
  append(b,"span",n.title);
  if(n.experiment) append(b,"small",n.experiment,"experiment");
  b.title = n.goal || n.title;
  b.onclick = () => locate(n);
}
function search() {
  const q = by("#query").value.trim().toLowerCase(), kind = by("#kind").value;
  const list = by("#matches");
  list.replaceChildren();
  if (!q && !kind) return;
  const matches = data.nodes.filter(n => (!kind || n.kind === kind)
      && [n.title,n.detail,n.experiment,n.goal,n.measurement].join(" ").toLowerCase().includes(q));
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
function show(n) {
  focused=n;
  by("#back").disabled=!historyStack.length;
  svg.replaceChildren();
  const box=by("#edges"), article=by("article");
  box.replaceChildren();
  article.replaceChildren();
  append(article,"span",n.kind,"tag");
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
const empty = graph.size === 1 && data.edges.length === 0;
const counts = graph.size+" 个节点 · "+data.edges.length+" 条关系";
by("#stats").textContent = data.studying
  ? (empty ? "研究进行中" : "研究进行中 · "+counts)
  : (empty ? "当前会话" : counts);
if (empty) {
  const initial = focused.title === "01 · 主问题";
  by("nav").hidden = by("main").hidden = true;
  by("#empty").hidden = false;
  by("#empty h2").textContent = initial ? "从一个研究问题开始" : focused.title.replace(/^01 · /,"");
  by("#empty p").textContent = data.studying
    ? "正在生成研究方向。首批假设生成后，图谱会自动更新。"
    : initial
    ? "在对话中发送「研究树：你的问题」，也可从科研笔记选择任务。普通聊天不会自动写入图谱。"
    : "课题已登记，还没有关联记录。启动研究或发送「添加证据：内容」，图谱会随研究进展更新。";
}
for(const kind of new Set(data.nodes.map(n=>n.kind))) append(by("#kind"),"option",kind).value=kind;
by("#kind").onchange=search;
by("#query").oninput=search;
by("#back").onclick=()=>{if(historyStack.length) show(historyStack.pop())};
by("#home").onclick=()=>{historyStack.length=0;by("#query").value="";by("#kind").value="";search();show(graph.get(data.focus)||data.nodes[0])};
show(focused);
