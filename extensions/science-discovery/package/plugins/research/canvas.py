"""Read-only, offline Idea Tree. Actions that can spend budget stay in chat."""
import json


def html(branch):
    record = branch["research"]
    nodes = []
    for n in record["nodes"]:
        details = []
        for role, step in n.get("stages", {}).items():
            if step.get("text"):
                details.append([role, step["text"][:3000]])
        nodes.append(dict(id=n["id"], parent=n.get("parentId"), title=n["hypothesis"],
                          direction=n["kind"] == "direction", score=n.get("score"),
                          pruned=n.get("searchStatus") == "pruned", info=n.get("insight"),
                          details=details, results=[f"v{x['version']} · {x['summary']}"
                          for x in n.get("experiments", [])]))
    data = json.dumps(dict(nodes=nodes, active=branch.get("focus", 0), round=record["round"]),
                      ensure_ascii=False, allow_nan=False).replace("<", r"\u003c")
    return PAGE.replace("/*DATA*/", data)


PAGE = r"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
*{box-sizing:border-box}body{margin:0;color:#142339;background:white;font:14px/1.6 system-ui;overflow-wrap:anywhere}
header,nav,footer{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
header{padding:16px 16px 8px;justify-content:space-between}b{font-size:17px}
nav{padding:4px 14px 12px}button,input{font:inherit;background:white;color:inherit;border:1px solid #dae1eb;border-radius:8px;padding:4px 10px;cursor:pointer}
input{width:125px;min-width:80px;flex:1;cursor:text}button:hover,button:focus-visible{color:#1264d5;border-color:#85b4ff}
#viewport{height:clamp(240px,45vh,620px);position:relative;overflow:auto;background:radial-gradient(#dce4ee 1px,transparent 1px) 0 0/14px 14px,#f7f9fc;border-block:1px solid #e5e9f1;cursor:grab}
#world{position:absolute;inset:0 auto auto 0;transform-origin:top left}svg{position:absolute;inset:0}
.node{position:absolute;width:196px;height:99px;background:white;border-radius:12px;padding:9px 12px;text-align:left;box-shadow:0 2px 6px #19305008}
.node strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;line-height:1.45}
.node.active{background:#edf5ff;border:2px solid #2676e5}.node.route{border-color:#82b5fd}
.node small,span,small{font-size:12px;color:#60718b}em{color:#06795b;font-style:normal}
article{padding:14px 18px 30px}h3{font-size:16px;line-height:1.55;margin:9px 0}
#trail{display:flex;gap:6px;flex-wrap:wrap}#trail button{border:0;background:#f2f6fc;color:#195ec7;padding:2px 7px;font-size:12px}
p,details{margin:9px 0;white-space:pre-wrap}summary{cursor:pointer;color:#285db1}code{color:#1257ae;user-select:all}
footer{padding:10px 0}#matches{padding:0 14px}#matches button{display:block;width:100%;margin-bottom:5px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
<header><b>研究思路树</b><span id="stats"></span></header>
<nav><input id="query" type="search" placeholder="查找假设或编号"><button id="minus" aria-label="缩小">−</button><button id="plus" aria-label="放大">＋</button><button id="locate">定位</button><button id="fit">全图</button></nav>
<div id="matches"></div><div id="viewport"><div id="size"><div id="world"></div></div></div>
<article><div id="trail"></div><div id="info"></div></article>
<script>
const data=/*DATA*/, list=data.nodes, by=id=>document.getElementById(id);
const view=by('viewport'), world=by('world'), folded=new Set(), ix=new Map(list.map((n,i)=>[n.id,i]));
let focus=data.active, scale=1, w,h,pts,drag;
const kids=list.map(()=>[]);list.forEach((n,i)=>{if(ix.has(n.parent))kids[ix.get(n.parent)].push(i)});
function el(p,t,v){let x=document.createElement(t);x.textContent=v??'';p.append(x);return x}
function route(i){let a=[];while(i!=null&&!a.includes(i)){a.unshift(i);i=ix.get(list[i].parent)}return a}
function pick(i){focus=i;route(i).slice(0,-1).forEach(n=>folded.delete(n));by('query').value='';by('matches').replaceChildren();draw();center()}
function center(){let p=pts[focus];view.scrollLeft=(p.x+98)*scale-view.clientWidth/2;view.scrollTop=(p.y+50)*scale-view.clientHeight/2}
function zoom(x){scale=Math.min(2,Math.max(0.02,x));world.style.transform='scale('+scale+')';by('size').style.cssText='position:relative;overflow:hidden;width:'+Math.ceil(w*scale)+'px;height:'+Math.ceil(h*scale)+'px';center()}
function draw(){
 world.replaceChildren();let col=0;pts={};h=0;
 function place(i,d){const kidsHere=folded.has(i)?[]:kids[i].map(j=>place(j,d+1));
 const mid=kidsHere.length?(kidsHere[0]+kidsHere.at(-1))/2:col++;
 pts[i]={x:18+mid*220,y:18+d*140};h=Math.max(h,pts[i].y+117);return mid}
 place(0,0);w=col*220+12;world.style.width=w+'px';world.style.height=h+'px';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');world.append(svg);svg.setAttribute('width',w);svg.setAttribute('height',h);
 let path=route(focus);by('stats').textContent='第 '+data.round+' 轮 · '+Object.keys(pts).length+' / '+list.length+' 节点';
 list.forEach((n,i)=>{let p=pts[i];if(!p)return;let a=pts[ix.get(n.parent)];
 if(a){let line=document.createElementNS(svg.namespaceURI,'path');let y=p.y-20;line.setAttribute('d','M'+(a.x+98)+' '+(a.y+98)+' V'+y+' H'+(p.x+98)+' V'+p.y);line.setAttribute('stroke',path.includes(i)?'#3180ed':'#bacbdc');line.setAttribute('stroke-width',path.includes(i)?2:1.3);line.setAttribute('fill','none');svg.append(line)}
 let b=el(world,'button');b.className='node '+(focus===i?'active':path.includes(i)?'route':'');b.style.left=p.x+'px';b.style.top=p.y+'px';b.onclick=()=>pick(i);b.title=n.title;
 el(b,'small','#'+(i+1)+' · '+(n.pruned?'已剪枝':n.direction?'研究方向':'候选假设')+(folded.has(i)?' · 已折叠':''));el(b,'strong',n.title);
 el(b,n.results.length?'em':'small',n.results.length?'实测 '+n.results.length+' 次':n.score==null?'下级 '+kids[i].length+' 项':'模型评分 '+n.score)
 });
 let trail=by('trail');trail.replaceChildren();path.forEach(i=>{el(trail,'button','#'+(i+1)).onclick=()=>pick(i)});
 let n=list[focus],box=by('info');box.replaceChildren();el(box,'h3',n.title);
 n.results.forEach(x=>el(box,'p','实测 · '+x).style.color='#06795b');
 if(n.info) el(box,'p',n.info);
 const controls=el(box,'footer');
 if(kids[focus].length)el(controls,'button',folded.has(focus)?'展开下级':'折叠下级').onclick=()=>{folded.has(focus)?folded.delete(focus):folded.add(focus);draw();center()};
 if(n.score!=null)el(controls,'span','模型评分 '+n.score+' · 不代表实测');
 el(box,'span','主对话发送 ');el(box,'code','自动验证节点 '+(focus+1));el(box,'span',' 可生成实验草案，核对后运行。');
 for(let [name,v] of n.details){let a=el(box,'details');el(a,'summary',({design:'研究设计',aggregate:'综合评估',review:'同行评审'})[name]||name);el(a,'p',v)}
 zoom(scale)
}
by('query').oninput=e=>{let q=e.target.value.trim().toLowerCase(),m=by('matches');m.replaceChildren();if(!q)return;list.forEach((n,i)=>{if(m.childElementCount<8&&(n.title.toLowerCase().includes(q)||q.replace('#','')==String(i+1)))el(m,'button','#'+(i+1)+' '+n.title).onclick=()=>pick(i)});if(!m.childElementCount)el(m,'p','没有匹配节点')};
by('plus').onclick=()=>zoom(scale*1.25);by('minus').onclick=()=>zoom(scale/1.25);by('locate').onclick=()=>zoom(1);by('fit').onclick=()=>zoom(Math.min(view.clientWidth/w,view.clientHeight/h,1));
view.onpointerdown=e=>{if(e.target.closest('button')||e.pointerType!=='mouse')return;view.setPointerCapture(e.pointerId);drag=[e.clientX+view.scrollLeft,e.clientY+view.scrollTop]};
view.onpointermove=e=>{if(drag){view.scrollLeft=drag[0]-e.clientX;view.scrollTop=drag[1]-e.clientY}};view.onlostpointercapture=()=>drag=null;
pick(focus);
</script></html>"""
