"""Interpret explicit user actions carried by the native WorkSwarm composer."""

import json, re
from . import lab

SKILLS = {
    "idea-tree-team": "tree",
    "science-research-team": "design",
    "evolve-design": "evolve",
    "literature-searcher": "literature",
    "evidence-extractor": "review",
    "citation-reviewer": "review",
    "result-evaluator": "review",
    "computation-reviewer": "analysis",
    "report-writer": "report",
}
SKILLS.update({"sd-" + key: mode for key, mode in SKILLS.items()})
LABELS = {
    "研究树": "tree",
    "文献调研": "literature",
    "证据复核": "review",
    "实验设计": "design",
    "数据分析": "analysis",
    "研究报告": "report",
    "evolve": "evolve",
}


def message(text):
    # Only accept the host's top-level user envelope. Never parse nested notes,
    # attachments, tool returns, forwarded agent messages or model output.
    if not isinstance(text, str):
        return "", []
    intro, sep, raw = text.partition("\n")
    if not sep or intro not in ("你收到一条消息：", "You receive a new message:"):
        return "", []
    try:
        obj = json.loads(raw)
    except (TypeError, ValueError, RecursionError):
        return "", []
    if (
        not isinstance(obj, dict)
        or obj.get("type") != "user input"
        or obj.get("origin_kind") != "external_user_authored"
        or obj.get("source") not in ("web", "webui")
        or not isinstance(obj.get("content"), str)
    ):
        return "", []
    skills = obj.get("skills_to_use") or []
    return obj["content"].strip(), [
        x for x in skills if isinstance(x, str)
    ] if isinstance(skills, list) else []


# A whole, short question about the selected control is navigation. Never
# classify a research question ("怎么用数值积分验证…") by a prefix alone.
_USAGE = re.compile(
    r"(?:请问)?(?:这个|这个功能|这个技能)?(?:怎么用|咋用|如何使用|是什么|是啥|什么意思|"
    r"有什么用|怎么开始|如何开始|怎么操作|怎么使用|使用说明|帮助|help)(?:啊|呀|呢|吗)?[?？。!！]*",
    re.I,
)


def usage_question(text):
    return bool(_USAGE.fullmatch(text.strip(" \t\r\n：:\u200b\ufeff")))


def skill_control(mode, body):
    """Short controls after a skill chip are neither a topic nor a new design."""
    if mode not in ("tree", "evolve", "literature"):
        return False
    body = body.strip(" \t\r\n：:\u200b\ufeff")
    if conversational_reply(body, []):
        return True
    # A bare command in the active task still goes through its usual approval
    # checks. A chip or a task prefix starts a design, never grants approval.
    return bool(re.fullmatch(
        r"(?:确认[，, ]*继续|确认检查点\s*[123](?:/4)?(?:[，, ]*继续)?|"
        r"确认并启动|启动实验|确认运行|开始搜索|核对预算|启动研究|开始研究|"
        r"继续研究|继续下一轮|连续运行|检索并启动|运行全部轮次)[。！!]*", body
    ))


def usage_chip(query):
    """Only route non-mutating help and controls if beta1 dropped the skill list."""
    text = query.lstrip("/\ufeff\u200b")
    for name, mode in SKILLS.items():
        if mode in ("tree", "evolve", "literature") and text.startswith(name):
            body = text[len(name):]
            if usage_question(body) or skill_control(mode, body):
                return name
    return None


def old_controls_question(query):
    """Only questions about the two retired controls, not project phases."""
    if len(query) > 100:
        return False
    text = re.sub(r'[「」“”‘’"\s]', "", query).rstrip("?？。！!")
    if text in ("科研阶段怎么用", "科研接续怎么用", "接续研究怎么用"):
        return True
    return bool(re.fullmatch(
        r"(?:这些功能我?(?:都)?不知道(?:怎么|咋)用[，,。]?)?"
        r"(?:那个|旧版的|科研|SD的)?阶段(?:和|、|跟|与|及|/|，)接续(?:这两个按钮|两个按钮)?"
        r"(?:(?:根本|都)?不知道)?(?:是啥|是什么|什么意思|是什么意思|怎么用|咋用|有什么用|怎么操作)?"
        r"(?:啊|呀|呢)?[，,。?？]?(?:原(?:来|版)的?(?:SD|ScienceDiscovery)(?:里|里面|中)?(?:也)?有吗)?",
        text, re.I,
    ) and re.search(r"啥|什么|怎么|咋|有吗", text))


def evolve_usage(query):
    """A question about running the experiment is not a request to create one."""
    return bool(re.search(
        r"(?:先别|不要|暂不|别|无需|不想|不需要)(?:自动|真的|实际)?(?:创建|启动|运行|执行|提交)(?:实验|搜索|任务)?(?=[，,。！？!?\s]|$)"
        r"|(?:会不会|是否会|会自动|需要我|要不要|要先|需要先).{0,15}(?:确认|启动|运行|执行|清单|费用|扣费)"
        r"|(?:会|能|要|可以)(?:自动)?(?:启动|运行|执行|扣费|确认)(?:实验|搜索)?吗"
        r"|(?:会不会|是否|要不要|需要|会|要|怎么|如何).{0,8}(?:扣费|付费|花钱|收费|消耗多少|多少(?:钱|额度|费用|\s*tokens?))"
        r"|(?:会不会|是否|要不要|会|要)?(?:消耗|花费|花|用掉|扣除)多少(?:钱|额度|费用|\s*tokens?)"
        r"|(?:收费|扣费|付费|花钱)(?:吗|么|不)[啊呀呢？?。！!]*$"
        r"|(?:是怎么回事|怎么用|是什么意思|有啥用|有什么用|行不行|可不可以|可以吗)[啊呀呢？?。！!]*$",
        query, re.I,
    ))


def node_request(body):
    """Match a full request for an experiment, not a mention of a hypothesis."""
    if not body or evolve_usage(body) or body.endswith(("？", "?")):
        return None
    return re.fullmatch(
        r"(?:请)?(?:帮我)?(?:(?:用|使用|通过|调用)\s*(?P<method>puct|openevolve|evolve(?:-design)?)\s*)?"
        r"(?:自动验证|验证|检验|实测)(?:研究树(?:的)?)?(?P<focus>当前(?:选中(?:的)?)?|这个)?节点"
        r"(?:[ \t]*#?[ \t]*(?P<number>[0-9]+))?"
        r"(?:\s*[，,:：。]\s*(?P<goal>.*))?", body.strip(), re.I | re.S
    )


def evolve_request(query):
    """An explicit iterative optimisation request, not an algorithm question."""
    node = node_request(query)
    if node and node["method"] and (node["number"] or node["focus"]):
        return True
    return bool(re.match(
        r"^(?:请|麻烦)?(?:帮我|给我)?(?:用|使用|通过|调用|启动|运行|发起)\s*"
        r"(?:一次|一个)?(?:evolve-design|程序演进实验|openevolve|puct|evolve)\s*"
        r"(?:技能|实验|搜索)?[，,：: ]*(?:帮我)?(?:优化|改进|迭代|最小化|最大化|设计|寻找|求解|提高|降低|比较|改写|压缩).+",
        query, re.I | re.S
    ) and not evolve_usage(query) and not re.search(r"能否|[？?]$", query))


def flattened_entry(query, state):
    """Recognise only the two start intents when beta1 drops the skill list.

    Never use a bare name or general skill mentions as authorization. The
    caller checks installation and ownership. Only a new design is allowed.
    """
    d = state.get("design") or {}
    if d.get("status") in ("running", "checking") or state.get("idea_live"):
        return None
    hit = re.fullmatch(r"(idea-tree-team|evolve-design)([\u4e00-\u9fff：:].{1,1999})", query, re.S)
    if not hit:
        return None
    name, body = hit.groups()
    if body.startswith(("是什么", "怎么用", "是什么意思", "有什么", "的", "为什么", "如何使用", "报错")):
        return None
    if (name == "evolve-design" and d.get("status") == "unsupported" and "missingGoal" in d
            and re.match(r"补充条件[：:]", body)):
        return name
    if name == "evolve-design" and d.get("status") == "design" and d.get("step"):
        return None
    if body[0] in "：:":
        task = body[1:].strip()
        return name if task and not task.startswith("-") else None
    if name == "idea-tree-team":
        return name if re.search(r"登记课题|[？?]$|^(?:研究|比较|分析|探索|请展开)", body) else None
    return name if (node_request(body) or evolve_request(body) or re.match(
        r"(?:请)?(?:帮我)?(?:改写|优化|压缩|改进|迭代|比较|最小化|最大化|设计|求解|寻找|提高|降低)", body
    )) else None


def brief_turn(query, skills, state):
    """Skip SD schemas only for a social turn or an explicit no-tool instruction.

    No general topic classifier. All other messages keep model-driven discovery.
    A quoted example, question or instruction about just one tool is not an opt-out.
    """
    if skills or not query:
        return None
    if re.fullmatch(r"(?:你好|您好|嗨|谢谢(?:你)?|多谢|早上好|晚上好|hi|hello|thanks|thank you)[。！!~～]*",
                    query.strip(), re.I):
        return "social"
    if re.search(
        r"(?:^|[，,。；;！!])\s*(?:请|本轮|这次|本次)?(?:不要|禁止|请勿|勿|别|不允许)\s*"
        r"(?:调用|使用|用)(?:任何)?工具(?=$|[，,。；;！!])"
        r"|(?:^|[.,;!])\s*(?:please )?(?:do not|don't|never) (?:use|call) (?:any )?tools(?=$|[.,;!])",
        query.strip(), re.I,
    ):
        return "no_tools"
    return None


def conversational_reply(query, skills):
    """Short acknowledgements do not authorize a checkpoint or a research round."""
    return not skills and bool(re.fullmatch(
        r"(?:继续|确认|同意|好的?|可以|行|接着说|继续说|ok|yes|continue)[。！!,.，]*", query.strip(), re.I
    ))


def command(query, skills):
    # Native chips are flattened into a concatenated prefix by the desktop client.
    # Check explicit selection as well as the text. Merely mentioning a skill is inert.
    selected = next((s for s in skills if s in SKILLS), None)
    if selected:
        for s in skills:
            query = query.removeprefix(s).lstrip()
        body = query.lstrip("：: \u200b\ufeff")
        if SKILLS[selected] == "tree":
            body = re.sub(r"^(?:请展开)?研究树\s*[:：]\s*", "", body)
        if selected in ("evolve-design", "sd-evolve-design"):
            body = body.removeprefix("/" + selected).lstrip("：: \u200b\ufeff")
        return SKILLS[selected], body
    match = re.match(
        r"^(?:/sd\s+|请展开)?(研究树|文献调研|证据复核|实验设计|数据分析|研究报告|evolve)\s*[:：]\s*(.+)$",
        query,
        re.I | re.S,
    )
    if match:
        return LABELS[match[1].lower()], match[2].strip()
    match = re.fullmatch(
        r"/sd\s+(tree|evolve|review|report|literature|design|analysis)\s+(.+)",
        query,
        re.I | re.S,
    )
    if match:
        return match[1].lower(), match[2].strip()
    return None, query


class Notice(str):
    """An edit or navigation turn that should not grow the research graph."""


class LocalEdit(Notice):
    """Reply with the result of a user edit, without asking the model for work."""


def apply(state, text):
    q, skills = message(text)
    if not q and not skills:
        return None
    mode, body = command(q, skills)
    if mode:
        state["mode"] = mode
        if mode in ("evolve", "tree"):
            state["page"] = mode
        current = state["branches"][state["active"]]
        if (
            mode == "tree"
            and state["active"] == 0
            and current["name"] == "主问题"
            and body
        ):
            current["name"] = body.splitlines()[0][:60].strip() or "主问题"
            current["objective"] = body[:2000]
        if mode == "evolve" and not current.get("run"):
            terms, sep, seed = re.sub("｜", "|", body, count=1).partition("|")
            words = list(
                dict.fromkeys(t.strip() for t in re.split("[,，]", terms) if t.strip())
            )
            if (
                sep
                and 1 <= len(words) <= 12
                and max(map(len, words)) <= 60
                and 0 < len(seed.strip()) <= 1800
            ):
                current["run"] = dict(
                    method=state.get("method", "puct"), items=[], terms=words
                )
                lab.candidates(current["run"], [seed], None)
                return "已创建评分目标和基线，开始第一轮。"
            if body:
                experiment(state, body)
                return "已创建实验。准备一份不超过450字的基线草稿作为本次回答，说明假设与约束。等待用户确认才可启动搜索。"
            return "请提供任务描述和约束。"
        return "已按本条消息选择科研阶段，直接处理用户的问题。"
    if state["mode"] == "off":
        return None
    # Control grammar cannot switch back to unrestricted tools or grant MCP access.
    branches = state["branches"]
    match = re.fullmatch(
        r"(?:切换到?|进入)?(?:分支|节点)\s*#?(\d{1,2})(?:\s*[:：，,]\s*(.*))?", q, re.S
    )
    if match:
        ix = int(match[1]) - 1
        if not 0 <= ix < len(branches):
            return LocalEdit(
                "节点编号不存在，仍在原分支。"
            )
        state.update(active=ix, page="tree", mode="tree")
        return (
            "已切换节点，按本次选中分支处理后续问题。"
            if match[2]
            else LocalEdit(f"已切换到分支 {ix+1}。")
        )
    if q in ("返回上一级", "回到主问题"):
        state.update(
            active=0
            if q == "回到主问题"
            else branches[state["active"]].get("parent", 0),
            page="tree",
            mode="tree",
        )
        return LocalEdit(f"已返回分支 {state['active']+1}。")
    match = re.fullmatch(r"(新建分支|添加证据|记证据)\s*[:：]\s*(.+)", q, re.S)
    if match:
        value = match[2].strip()
        if match[1] == "新建分支":
            n = len(branches)
            lab.fork(state, value)
            if n == len(branches):
                return LocalEdit(
                    "分支未创建。检查名称是否重复、超过 60 字、已剪枝或达到深度和节点预算。"
                )
            state.update(page="tree", mode="tree")
            return LocalEdit(
                "已新建并进入子分支。"
            )
        notes = branches[state["active"]]["notes"]
        if not 0 < len(value) <= 280 or len(notes) >= 12:
            return LocalEdit("记录未保存，每条上限 280 字，每节点 12 条。")
        state["page"] = "tree"
        if value in notes:
            return LocalEdit("该记录已在当前分支中，未重复添加。")
        lab.remember(branches[state["active"]], value)
        return LocalEdit(f"已添加为当前分支的证据 {len(notes)}，内容待核实。")
    return None


def facts(state):
    b = state["branches"][state["active"]]
    data = {
        "path": lab.route(state),
        "notes": b["notes"],
        "node": state["active"] + 1,
        "count": len(state["branches"]),
    }
    if state["mode"] == "literature" and b.get("papers"):
        data["papers"] = b["papers"]
    from . import conversation

    data.update(conversation.facts(state))
    for v in reversed(state.get("versions", [])):
        if v.get("branch") == state["active"] and v.get("calculation"):
            data["calculation"] = dict(
                version=v["id"], code_sha=v["sha"], **v["calculation"]
            )
            break
    if state["mode"] == "tree":
        from .ideas import config

        data["settings"] = config(state)
        r = b.get("research")
        if r:
            x = r["nodes"][b.get("focus", 0)]
            data["research"] = dict(
                node=x["hypothesis"],
                experiments=x.get("experiments", []),
                score=x.get("score"),
                insight=x.get("insight"),
                version=r.get("version"),
            )
        data["children"] = [
            dict(node=i + 1, title=x["name"])
            for i, x in enumerate(state["branches"])
            if x.get("parent") == state["active"]
        ]
    r = b.get("run")
    if state["mode"] == "evolve" and state.get("design"):
        from . import experiment

        data["experiment"] = experiment.facts(state["design"])
    elif state["mode"] == "evolve" and r and not r.get("paused"):
        parent = lab.search(r)
        data.update(
            objective=r.get("objective"),
            rubric=r.get("rubric"),
            terms=r["terms"],
            parent=r["items"][parent]["text"] if parent is not None else "",
        )
    if state.get("mcp"):
        data["allowed_mcp"] = state["mcp"]
    return (
        json.dumps(data, ensure_ascii=False)
        .replace("<", r"\u003c")
        .replace(">", r"\u003e")
    )


def experiment(state, objective, seed=""):
    r = dict(
        method=state.get("method", "puct"),
        objective=objective.strip()[:500],
        items=[],
        terms=[],
        rounds=1,
        rubric="0 分为偏离目标或捏造事实，5 分为部分满足，10 分为满足全部约束、表达清晰且可核查。",
    )
    state["branches"][state["active"]]["run"] = r
    state.update(mode="evolve", page="evolve")
    if seed.strip():
        lab.candidates(r, [seed], None)


def lookup_command(query, stage, body):
    """Resolve a direct search even when WorkSwarm prepends a selected skill."""
    direct = bibliography(query)
    if direct or stage != "literature" or not body:
        return direct
    nested = bibliography(body)
    if nested:
        return nested
    if query.startswith(("/literature-searcher ", "/sd-literature-searcher ")):
        return "all", body
    return None


def bibliography(q):
    m = re.fullmatch(
        r"查文献(?:\s+(all|arxiv|crossref|pubmed|europepmc|openalex|doi|arxivid|host))?\s*[:：][ \t]*([^\n]+)",
        q,
        re.I,
    )
    if m:
        return (m[1] or "all").lower(), m[2].strip()


def identifier_reply(source, query, papers):
    """Render a direct identifier lookup without asking a model to restate it."""
    from .literature.identifiers import exact_doi
    from urllib.parse import quote

    arxiv = source == "arxivid" or (source == "host" and papers.get("source") == "arxivid")
    if not (arxiv or source == "doi" or
            (source in ("all", "crossref") and exact_doi(query))):
        return None
    if papers.get("error"):
        return papers["error"]
    if not papers["rows"]:
        return ("未取得与编号和版本一致的 arXiv 题录，请核对编号或稍后重试。" if arxiv else
                "未取得与 DOI 一致的题录，请核对编号或稍后重试。")

    def literal(value):
        # Metadata is external content. Never interpret titles as Markdown.
        return "`" + " ".join(value.replace("`", "ʼ").split()) + "`"

    lines = []
    for i, record in enumerate(papers["rows"], 1):
        name = record.get("title") or record["identifier"]
        names = record.get("authors") or []
        authors = "、".join(names[:3]) + (" 等" if len(names) > 3 else "")
        label = "arXiv 预印本" if arxiv else record["source"]
        identifier = record["identifier"] if arxiv else exact_doi(query)
        base = "https://arxiv.org/abs/" if arxiv else "https://doi.org/"
        link = base + quote(identifier, safe="/")
        heading = (f"{i}. " if len(papers["rows"]) > 1 else "") + literal(name)
        metadata = " · ".join(literal(s) for s in (authors, record.get("year"), label) if s)
        lines.append(heading + "\n\n" + metadata + "\n\n" +
                     ("arXiv " if arxiv else "DOI ") + literal(identifier) + f" · [打开原始记录]({link})")
    lines.append("仅核对题录，未核查全文。可在「科研笔记 → 文献」中点「记为证据」。")
    return "\n\n".join(lines)
