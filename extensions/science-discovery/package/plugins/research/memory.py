"""Rebuild SD's local property graph from the session's immutable snapshots."""

import json
from .sciencediscovery_memory_graph.local_graph import Graph
from .lab import digest


def project(state):
    g = Graph()
    nodes = {}

    def add(key, kind, title, detail=""):
        if key not in nodes:
            nodes[key] = g.create_node(
                [kind], dict(key=key, kind=kind, title=title, detail=detail)
            )
        return nodes[key]

    def link(a, b, t):
        g.create_rel(t, a, b, {})

    def note(s):
        return add("e" + digest(s), "证据", s)

    for i, b in enumerate(state["branches"]):
        n = add(
            "b" + str(i),
            "问题",
            f"{i + 1:02} · " + b["name"],
            "已剪枝" if b.get("pruned") else b.get("summary", ""),
        )
        if i:
            link(nodes["b" + str(b["parent"])], n, "展开")
        for s in b["notes"]:
            link(n, note(s), "记录")
    previous = None
    linked_sources = set()
    for v in state.get("versions", []):
        n = add(
            "v" + str(v["id"]),
            "成果",
            f"v{v['id']} · " + v.get("file", v["path"][-1]),
            v["time"] + " · " + v["sha"] + "\n" + v["text"][:360],
        )
        link(nodes["b" + str(v["branch"])], n, "形成")
        if v.get("origin"):
            origin = v["origin"]
            link(
                add(
                    "s" + origin["sha"],
                    "会话",
                    origin["title"],
                    origin["time"] + " · " + origin["session"] + " · " + origin["sha"],
                ),
                n,
                "接续成果",
            )
        if previous:
            link(previous, n, "下一版")
        previous = n
        if v.get("restored_from") and "v" + str(v["restored_from"]) in nodes:
            link(n, nodes["v" + str(v["restored_from"])], "恢复自")
        for s in v["sources"]:
            link(n, note(s), "证据快照")
        for i, claim in enumerate(v.get("claims", []), 1):
            evidence = v["sources"][claim["source"] - 1]
            if digest(evidence) != claim["sha"]:
                continue
            c = add(
                f"claim{v['id']}-{i}",
                "主张",
                claim["text"],
                f"v{v['id']} · 证据 {claim['source']} · 用户标注，待核查",
            )
            link(c, n, "出自")
            link(note(evidence), c, "依据标注")
        if v.get("file_input"):
            f = v["file_input"]
            link(add("f" + f["sha"], "输入文件", f["path"], f["sha"]), n, "分析输入")
        for vref in v.get("inputs", []) + (
            [v["reviewed"]] if v.get("reviewed") else []
        ):
            prior = nodes.get("v" + str(vref["id"]))
            if prior:
                link(n, prior, "输入版本")
        for x in v.get("citations", []):
            src = (x["identifier"] + " · " + x["title"])[:280]
            if src in v["sources"]:
                paper = add(
                    "p" + x["identifier"],
                    "文献",
                    x["title"],
                    x["identifier"] + " · " + x["url"],
                )
                if src not in linked_sources:
                    linked_sources.add(src)
                    link(paper, note(src), "题录来源")
            link(
                n,
                add(
                    "p" + x["identifier"],
                    "文献",
                    x["title"],
                    x["identifier"] + " · " + x["url"],
                ),
                "收录证据",
            )
        for x in v.get("literature", {}).get("rows", []):
            link(
                n,
                add(
                    "p" + x["identifier"],
                    "文献",
                    x["title"],
                    x["identifier"] + " · " + x["url"],
                ),
                "检索到",
            )
        for t in v.get("tools", []):
            link(n, add("t" + t["name"], "工具", t["name"]), "调用记录")
        if v.get("model"):
            link(n, add("m" + v["model"], "模型", v["model"]), "模型")
        research = v.get("idea")
        if research:
            for x in research.get("results", []):
                hypothesis = add(
                    "h" + research["id"] + "-" + x["id"],
                    "假设",
                    x["hypothesis"],
                    str(x["score"]) + " · " + x["stages"]["aggregate"]["text"][:450],
                )
                link(n, hypothesis, "评估")
                for spec in research["assessors"]:
                    score = x["stages"][spec["id"]]
                    link(
                        hypothesis,
                        add(
                            "a" + research["id"] + "-" + x["id"] + spec["id"],
                            "评审",
                            spec["label"] + " · " + str(score["score"]),
                            score["text"][:450],
                        ),
                        "权重 " + str(round(spec["weight"] * 100)) + "%",
                    )
        job = v.get("judgment")
        if job:
            if job.get("link"):
                key = "h" + job["link"]["tree"] + "-" + job["link"]["node"]
                link(add(key, "假设", job["link"]["hypothesis"]), n, "实测")
            prefix = "j" + job["id"]
            for x in job["nodes"]:
                c = add(
                    prefix + str(x["index"]),
                    "演化",
                    job["method"] + " #" + str(x["index"]) + " · " + str(x["score"]),
                    x["sha"],
                )
                if x["index"] == job["winner"]:
                    link(n, c, "优选")
                if x.get("parent") is not None and prefix + str(x["parent"]) in nodes:
                    link(nodes[prefix + str(x["parent"])], c, "变异")
    return dict(
        nodes=[n.props for n in nodes.values()],
        edges=[
            [g.nodes[r.src].props["key"], g.nodes[r.dst].props["key"], r.type]
            for r in g.rels.values()
        ],
        focus=state.get("memory_center", "b0"),
    )


def html(state, graph=None):
    data = json.dumps(
        graph if graph is not None else project(state), ensure_ascii=False
    ).replace("<", r"\u003c")
    return (
        """<!doctype html><html lang="zh"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>*{box-sizing:border-box}body{margin:0;padding:20px;font:14px/1.6 system-ui;color:#192f4a;background:#fafbfd}header{display:flex;align-items:center;justify-content:space-between}b{font-size:18px}small{color:#60748d}input,button,article{font:inherit;border:1px solid #dfe6f0;border-radius:10px;background:white;padding:10px;width:100%;text-align:left;color:inherit;overflow-wrap:anywhere}input{margin-top:16px}article{padding:16px;margin-bottom:12px;white-space:pre-wrap}button{margin:3px 0;cursor:pointer}button:hover{background:#edf5ff;border-color:#76a5fa}svg{display:block;max-height:390px;width:100%;font-size:12px}g{cursor:pointer}g:hover circle{stroke:#94b8f5;stroke-width:4}#matches{max-height:180px;overflow:auto}#edges{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:5px}</style>
<header><b>研究记忆图谱</b><small id="stats"></small></header>
<input type="search" placeholder="查找会话、主张、证据、成果或 DOI" id="query"><div id="matches"></div>
<svg viewBox="0 0 460 338"></svg><article></article><div id="edges"></div>
<script>
const data="""
        + data
        + """,by=k=>document.querySelector(k),all=new Map(data.nodes.map(n=>[n.key,n])),svg=by('svg');
by('#stats').textContent=all.size+' 个节点 · '+data.edges.length+' 条关系';
function el(tag,props,parent,text=''){let e=document.createElementNS(svg.namespaceURI,tag);for(let k in props)e.setAttribute(k,props[k]);e.textContent=text;parent.append(e);return e}
function btn(n,rel,box){let b=document.createElement('button');b.textContent=rel+'　'+n.title;b.onclick=()=>{show(n);window.scrollTo(0,0)};box.append(b)}
function dot(n,x,y,root=false){let g=el('g',{},svg);g.onclick=()=>show(n);el('title',{},g,n.title);el('circle',{cx:x,cy:y,r:root?29:19,fill:root?'#184acb':({文献:'#028573',证据:'#028573',成果:'#7054b9',演化:'#a26511'}[n.kind]||'#467298')},g);el('text',{x,y:y+4,'text-anchor':'middle',fill:'white'},g,n.kind);el('text',{x,y:y+(root?47:36),'text-anchor':'middle',fill:'#253f61'},g,n.title.slice(0,10))}
function show(n){svg.replaceChildren();let box=by('#edges');box.replaceChildren();by('#matches').replaceChildren();by('#query').value='';let nearby=[];
for(let [a,b,t] of data.edges)if(a===n.key||b===n.key){let v=all.get(a===n.key?b:a);btn(v,(a===n.key?'→ ':'← ')+t,box);if(!nearby.includes(v))nearby.push(v)}
let pts=nearby.slice(0,8).map((v,i)=>{let r=i*2*Math.PI/Math.min(8,nearby.length)-Math.PI/2,x=230+157*Math.cos(r),y=158+117*Math.sin(r);el('line',{x1:230,y1:158,x2:x,y2:y,stroke:'#b5c8e3','stroke-width':1.5},svg);return [v,x,y]});pts.forEach(p=>dot(...p));dot(n,230,158,true);by('article').textContent=n.kind+'　'+n.title+'\\n'+n.detail}
by('#query').oninput=e=>{let q=e.target.value.toLowerCase(),m=by('#matches');m.replaceChildren();if(q)data.nodes.filter(n=>(n.title+n.detail).toLowerCase().includes(q)).slice(0,60).forEach(n=>btn(n,n.kind,m))};show(all.get(data.focus)||data.nodes[0]);</script></html>"""
    )


def merge(graph, sessions):
    """Join explicitly saved studies by exact source/evidence, never fuzzy names."""
    nodes = {n["key"]: n for n in graph["nodes"]}
    edges = list(graph["edges"])
    root = "saved-studies"
    nodes[root] = dict(key=root, title="已保存的研究", kind="项目",
                       detail="只包括当前范围内显式保存的研究快照和当前会话。")
    edges.append([root, "b0", "当前会话"])
    for token, label, other in sessions:
        prefix = token + "/"
        keys = {}
        for node in other["nodes"]:
            old = node["key"]
            key = old if node["kind"] in ("文献", "证据") else prefix + old
            keys[old] = key
            nodes.setdefault(key, dict(node, key=key))
        nodes[prefix] = dict(key=prefix, kind="快照", title=label, detail="手动保存")
        edges.extend([[root, prefix, "接续记录"], [prefix, keys["b0"], "研究问题"]])
        edges.extend([keys[a], keys[b], rel] for a, b, rel in other["edges"] if a in keys and b in keys)
    return dict(nodes=list(nodes.values()), edges=edges, focus=root)
