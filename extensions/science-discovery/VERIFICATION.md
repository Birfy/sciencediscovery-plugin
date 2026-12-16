# ScienceDiscovery 0.9.30 验收说明

面向 WorkSwarm 0.2.11.beta1 的原生系统插件。安装包 ID 为 `science.discovery.native`。SHA-256 为 `0f67a6322a49885c029ffff32fc3587cf318ff5d50895d0925f7474de438a4c8`。

## 0.9.30 样本绑定与 PUCT

WorkSwarm 0.2.11.beta1 的文件接口将不超过 16 KiB 的文本放在 content 字段。更大文件会返回签名快照 downloadUrl。旧版缺少正文就会拒绝试跑，且创建工具会把失败的尝试标成已提交。新版通过宿主的 validate_file_download_token 验证当前会话和有效期，再核对快照类型、名称、大小及摘要。不会请求任意外部地址。通用实验的评估器也能读取签名快照，仍遵守各类文件原有的大小限制。

- 用户已指定文件时，模型可传入 samplePath。也可在当前设计中发送「样本：work/sample_zh_wiki.txt」。缺失或校验失败时允许同轮修正，保持 runId、算法和预算，已提交的搜索拒绝重复创建。需要确认的任务仍需确认。
- Linux 单 Agent 个人部署。新用户目录安装 ZIP 后，使用 WorkSwarm 的真实文件服务、插件工具入口与 sdresearch MCP。测试程序提供会话状态和工具参数，未自动操作 macOS 客户端。输入为项目说明文档截取的 28,231 字节 UTF-8 文件，没有用户原文。样本 SHA-256 为 `2062f07132059c10d60535824464a77a592b300a05fdd0c469d71c22a1ca0add`。
- 先传缺失路径，再传 work/sample_zh_wiki.txt。试跑及正式执行均通过签名快照读取，实验由 design 进入 queued，最后为 done。显式本地 PUCT 搜索评测两个新候选，模型调用 0 次。7,058 字节留出集压缩大小从 4,192 降至 4,100 字节，基线和候选均逐字节还原。
- 117 项测试通过，覆盖 16 KiB 两侧、28,231 字节、500,000 字节上限、UTF-8 BOM、不可变快照、跨会话拒绝、文件权限、重复提交及人工确认。另通过 ZIP 内 PUCT、OpenEvolve 回归。下文为历史版本验收记录。

## 0.9.29 验收

**升级前请从「成果」导出重要记录。** 重装可能清除旧会话的扩展状态。升级后请彻底退出并重新打开 WorkSwarm。进入「科研笔记 → 工具与资源 → 后端自检」查看最近检查结果，必要时点击「重新自检并修复」再刷新。自检不产生模型调用，服务就绪也不代表正在运行某个实验。

### 启动与依赖

Linux、Python 3.12、WorkSwarm 0.2.11.beta1。新用户目录通过宿主安装 ZIP，两个成员均激活。宿主解释器在隔离模式下缺少 mcp，桌面初始化事件触发补装。约 16 秒后插件专用环境通过检查，宿主解释器在隔离模式下仍未安装 mcp。三个 MCP 均连接成功，sdresearch 有 7 个工具，PUCT、OpenEvolve、研究树探针就绪，sdliterature 和 sdsources 分别发现 9 和 40 个工具。通过宿主界面事件验证了自检和刷新。工具发现不保证外部数据库可达。

安装依赖需要可用的 venv、ensurepip 或 pip、PyPI 和匹配的二进制包。手工停用的服务不会自动开启。插件不修改宿主源码，也不提供脱离宿主的常驻作业调度。自定义评估器还需要系统提供 Linux bubblewrap 或 macOS sandbox-exec。没有隔离能力时拒绝运行。

在另一份有旧服务的环境中验证升级。三个服务的启动路径已更新。WorkSwarm 仍缓存旧进程时，自检显示「宿主缓存旧版，按任务启动新版」，直至宿主重启。只有旧版插件自有、已连接且参数匹配的服务会自动迁移。

### 研究树第 0 轮中断

旧版复测发现首个模型请求超时，以及读取 WorkSwarm 的 UsageMetadata 对象时误按字典处理的问题。两者都可能导致未保存首轮进展。缺少现场日志，无法确定截图中的具体触发原因。新版本支持字典和用量对象，后台结构化请求使用宿主能力表提供的最低推理档。模型超时、鉴权失败、限流、空正文和 MCP 连接错误分开提示，未识别的错误不回显服务商原文。并发评审中断时按本次失败的节点和角色提示。模型可能多次返回不合格式的内容，继续研究仍可能产生新的模型用量。

### 实际计算与模型请求

测试客户端读取磁盘项目文件，通过插件的执行接口和宿主管理的 sdresearch MCP 运行任务。客户端向 Qwen3.8-Flash 发出真实请求。客户端负责选择工具、确认实验和连接模型，未验证 macOS 桌面端、用户本机配置或模型自主选择工具的成功率。

| 任务 | 过程与结果 |
| --- | --- |
| Idea Tree 数值积分（0.9.28 → 0.9.29） | 现场按中点公式计算 7 个积分案例，未加入缺少原始题录的检索材料。标准强度第 1 轮生成 3 个候选。0.9.28 在节点 2 研究设计、证据准备度、综合评估先后中断，累计 28 次请求。测试程序将最后的记录交给全新安装的 0.9.29，通过继续研究的执行接口再请求 4 次，完成剩余汇总和三次回传。共 32 次，保存 v1 后按单轮模式暂停，节点 1 和 3 的原有评审逐项一致。未执行第 2、3 轮。此处复用的是测试检查点，不能据此推断重装可恢复个人会话。 |
| PUCT 压缩（0.9.29） | 全新安装后，通过宿主模型工厂调用真实模型两次。在同一份 README.md 数据上，新候选 lzma 1 级和 zlib 7 级加差分分别为 2,756 和 3,329 字节，均逐字节还原。保留基线 2,640 字节。 |
| PUCT 压缩（0.9.28） | 候选版 ZIP 连接全新用户目录的 WorkSwarm，使用 WorkSwarm 模型工厂和实际 API。两次模型调用选出 zlib 7 和 8 级。与 zlib 6 级使用相同的下述文件和分片。三者均为 2,640 字节，实际往返校验通过，无提升。 |
| PUCT 压缩（0.9.25，0.9.29 复算） | 使用 15,671 字节的项目 README.md 快照，SHA-256 为 `d67fd81224e9598829adc1bed0a586340010925c36a4f7e3126dcc8d9a87ac59`。两次模型请求给出两个新配置。3,918 字节留出数据上，基线和最终优选均为 2,640 字节，持平。两候选分别为 3,329 和 2,640 字节，逐字节还原通过。 |
| PUCT 自定义实验 | 任务是从前 8 行长度预测 Python 下一行长度。候选版通过两次模型请求生成两份 Python 程序。最终 ZIP 通过项目清单在隔离环境复跑这两个候选，未重复请求模型。原测试分片平均绝对误差由 23.2983 降至 19.9447。模型能看到评估器中的数值，原分片不算盲测。 |
| 独立检查 | 固定基线和上一步选出的程序，在另外 5 个源文件的 891 个窗口上隔离执行，平均绝对误差由 25.7890 降至 21.3227。只能反映这些文件上的表现。 |
| Idea Tree（0.9.25） | 用上面的行长观测作为材料。两轮共 15 次模型请求，包含根节点及两个候选。两者各完成设计、科学性、可行性、证据准备度和汇总评审。评分 6.675 和 7.25 来自模型，仍需实证检验。两轮各保存一版。 |

初次验收脚本要求整棵树只保存一版，实际两轮分别新增了不同节点，触发断言。复核逐轮评审和保存的节点 ID 后确认结果为两版。另在 0.9.29 将满额记录置于可继续状态，经同一 MCP 入口尝试执行，因节点上限停止，版本仍为 v2。

单元回归 110 项通过，另从 ZIP 解包验证 PUCT、OpenEvolve 的本地候选及固定模型响应路径。回归测试的测试数据与固定响应仅用于检查代码行为，未计入上述实测。当前版本不会用预置合成样本代替缺失的压缩输入。下方旧版记录仅供追溯。

## 0.9.24 验收

**升级前先保留旧结果。** 本次测试中，重新安装会清掉旧插件的会话状态。请先在原会话点 Evolve，查看已有实验并导出重要成果。导出包可留档，不能恢复运行中的进程。不要为查询旧结果点击「新实验」。

在 Linux 上用 WorkSwarm 0.2.11.beta1 的会话和界面事件接口复测。主对话的模型响应由测试程序指定工具调用，实验引擎实际执行本地 PUCT。未使用外部模型自主选工具，也未验证 macOS 桌面端。

1. 0.9.23 完成实验后触发「×」退出，再在原会话同一轮调用 get_evolve_run 和 get_evolve_budget。两项均返回 `inactive_tool_context`。
2. 0.9.24 用 ZIP 安装，两个成员均为 active。在新测试会话执行 2 次本地扩展，留出集原始 40,160 字节，基线压缩至 5,971 字节，优选压缩至 4,272 字节。逐字节还原通过。压缩比按压缩后字节数除以原始字节数计算，模型调用数为 0。
3. 同一轮并发查实验及预算，退出后再查，两次返回的 runId、版本、指标与预算一致。退出后的创建请求被拒绝，另一会话用同一 runId 查询得到 not_found。普通会话保持原生提示词。退出前已在运行的任务仍按原行为请求取消。
4. 单元测试 93 项通过。另在独立环境从 ZIP 测试 PUCT 与 OpenEvolve，分别以本地搜索和固定测试响应完成 6 次扩展。会话可按 ID 查询最近 12 个已被替换的终态实验摘要，取决于插件状态是否保留。

## 安装和启动

1. 在 WorkSwarm 的扩展页上传插件 ZIP，保留原压缩格式。也可以把下方命令中的路径替换为本机下载路径，在 WorkSwarm 会话发送。

       /extension install "/本机下载目录/ScienceDiscovery-0.9.30.zip"

2. 关闭并重新启动 WorkSwarm，让升级前的后台 MCP 进程退出。进入新建的单 Agent 工作会话，检查 MCP 管理中的三个连接。首次启动会尝试导入 17 份技能与 9 个专家模板，其中 6 个默认启用，包含 SD 主会话身份。已存在的同名项会跳过。原有研究建议先导出备份。
3. 在主会话发送 `/idea-tree 城市绿地如何影响热岛强度？`，点击「启动研究」。通过「选项」设置参数、向五库发送公开课题检索或连续运行。选择「×」退出科研模式。工作会话的 SD 专家身份由宿主管理，需在宿主的专家选择器里单独更换。
4. 点击 Evolve，压缩实验请发送「样本：README.md」，使用项目中已有的 UTF-8 文件。自定义实验可发送 `/evolve-design --algorithm puct experiment.json`。使用项目自有评估器时需要支持隔离执行，Windows 无隔离环境时会拒绝该类实验。
5. 可发送 `查文献：urban heat island`、`查文献 doi：10.1038/nature14539` 或 `查文献 arxivid：1706.03762`。仅提交可公开的检索内容。其他原版数据源在宿主选择 sdsources。科研会话仍执行工具白名单，手动调用额外工具需按宿主授权并在「科研笔记 → 工具与资源」指定对应只读工具全名。

## 模型可调用的工具

七个工具由系统插件通过 WorkSwarm 的 ops.tool.register 注册到会话。模型从主会话工具列表获取它们。MCP 管理页中仍有三个 SD 服务，原先的 sdresearch 负责执行，其他两个负责检索。无需手工给这七项添加 MCP 例外。使用支持工具调用的模型，在默认单 Agent 工作会话里使用。

| 工具 | 功能 |
| --- | --- |
| search_literature | 调用 sdliterature 获取公开题录、可用摘要、链接与失败来源。可指定检索库、DOI 或 arXiv ID。 |
| get_evolve_budget | 返回本地扩展上限、模型请求次数上限、时限和当前实验。无法读取服务商余额或推理费用 |
| create_evolve_run | 创建实验并返回 runId。支持内置无损压缩、文本改进和项目 JSON 清单。项目清单和评估器必须由用户确认 |
| get_evolve_run | 按 runId 或最新实验查询状态、实际评测数、结果及成果版本 |
| stop_evolve_run | 按用户要求取消指定实验。需精确 runId，不能停止其他会话的任务 |
| create_idea_research | 用研究目标和材料初始化研究树，返回 researchId，状态区分等待确认和已排队 |
| get_idea_research | 读取研究树轮次、节点、阶段和候选评分 |

研究树和实验工具使用当前插件的实验数据结构。原版的全部参数、外部计算集群和服务商令牌预算未完整移植。

### 可以直接在主对话发送

1. 「请查询 Evolve 预算，以真实项目文件 README.md 为 samplePath，使用会话模型优化无损压缩参数，使用 PUCT，扩展两次。」工具返回 queued 后，主会话回复完成才会启动计算。随后可问「查询刚才实验的运行状态、留出集成绩和成果版本」。
2. 「用研究树研究城市树荫对地表温度的影响，使用当前资料，不查文献。」等待确认时点击启动，或明确说「立即启动研究树」。模型生成的候选评分和程序实测分数须分别解释。
3. 对已有附件，在生成该文件的会话发送「预览文件：outputs/1CRN.pdb」，点击回复下的「用 SD 预览」。新发送的文件会自动附加预览按钮。文件须仍在当前工作区且不超过 500 KB。WorkSwarm 的原生文件卡仍会打开通用「产物」页，该页不支持 PDB。未修改宿主前端。
4. 阅读器按点击时的工作区文件内容显示。对于模型只返回完整 PDB 文本的情况，仍可使用会话附件的「三维预览与下载」。

## 主对话里的文件和计算

在 WorkSwarm 中选择项目目录，按需选择权限。可以发送「在当前项目创建 mean.py，计算 2、4、9 的均值。执行脚本，把均值写到 result.txt，再读取结果并报告相对路径」。项目需要可用的 Python 解释器。模型会根据当前会话和工具返回决定如何执行。

- 通过原生 write_file、edit_file 和 bash 请求文件操作及代码执行。插件不代替宿主进行授权。选用完全访问权限时，命令可以访问工作区之外的内容。处理不可信资料时建议采用需审批的权限。
- 对于示例水分子，可以发送「将一个水分子的示意几何写到当前项目的 water.pdb，请用 write_file，注明它是非实测示例」。核对 WorkSwarm 的工具结果与实际文件。附件按钮表示会话已有可用的内容，不能据此认定已写盘。
- 如果模型仅返回完整的 PDB 代码块，可在回复下选择三维预览与下载。单个结构限 96000 个字符，按固定列检查坐标。每条回复最多提取三份会话附件。
- 如果模型仅给出 Python 代码块，可审核代码后点击「确认运行 Python」。这是另一条离线计算路径，限 12 KB 的数值标准库脚本、8 秒，不能读写项目，限 Linux bubblewrap 或 macOS sandbox-exec。程序打印的数值仍需核查计算方法。相同研究分支下一轮能收到最近一次快速计算的数值摘录。
- 研究树与 Evolve 的自动评测仍各自走实验流程。执行项目自定义评估器依然需要可用的隔离环境。未授权的 MCP 和委派工具仍受限制。

## 0.9.23 验收

在 Linux 的 WorkSwarm 0.2.11.beta1 网关和 AgentServer 上安装，两个成员均为 active。90 项回归测试通过。解压 ZIP 并禁用外部 AgentDescent 后，两个引擎各完成本地参数与测试模型两组 6 次扩展。固定响应只用于回归和界面测试。

### 模型与执行验证

在 0.9.22 的 Evolve 运行测试中，测试客户端向 Qwen3.8-Flash 发送真实请求，执行通过 sdresearch MCP 完成。0.9.23 对这些候选重新计算压缩与还原结果，并在 bubblewrap 隔离环境重新执行预测代码，复测结果一致。没有验证 macOS、用户本地模型的工具选择或外部模型在聊天界面自主启动的成功率。

| 任务 | 模型请求 | 结果 |
| --- | ---: | --- |
| PUCT 压缩参数 | 6 | 独立分片 5,971 → 4,272 字节，6 个新候选，均逐字节还原 |
| OpenEvolve 压缩参数 | 3 | 独立分片 5,971 → 4,784 字节，3 个新候选，均逐字节还原 |
| PUCT 生成 Python 预测程序 | 1 | 去除清单中的 candidates，预算 2 次，首个模型候选达到目标后提前结束。等差数列测试分片 MAE 从 2.5 降至 0 |

内置压缩实验优化标准库参数，不能据此推断在其他数据上的表现。项目实验需提供基线、评估器和清单。希望由模型生成代码时，省略清单中的 candidates。模型模式遇到重复或无效压缩参数时停止，不用预设候选补齐。

### 结构文件预览

用 RCSB 的 1UBQ.pdb 在无项目会话复现旧版读取失败。工作目录 work 与产物目录 outputs 同级。0.9.23 核对宿主登记的会话根目录，在原会话分别通过「预览文件：outputs/1UBQ.pdb」和发送文件后的「用 SD 预览」显示 660 个原子。下载文件和原件均为 78,570 字节，SHA-256 为 `d4a6812d8951cf6594e6a0763f089e35f5a80b62acb3c117b2c5565228a7b161`。

测试中的重新安装清除了旧插件会话状态。升级前请先导出重要成果、保存相关文件。旧按钮缺失时可以在原会话发送上述预览命令，文件必须仍在该任务的工作区。

### 已有能力和限制

- 通过主对话工具调用 search_literature 查询 urban heat island，从工具回复和当前分支存档均读回链接。返回结果包括 Crossref DOI 10.1016/b978-0-323-85539-6.00009-3、arXiv 2211.00355v1、PubMed 43187029 等。Europe PMC 在这次联合查询中未响应。题录只用于验证检索通路，不代表已核实论文结论。
- 主会话搜索使用宿主启用的 sdliterature，保留付费检索限制。没有从 tool_search 发现 MCP 时仍可调用 search_literature。已停用的连接不会自动开启。若连接不可用，请在宿主的 MCP 管理中查看 sdliterature 是否已连接。缺少服务时可在科研笔记的工具与资源中点击「重新自检并修复」。
- 针对第 4 步中断，移除了对临时模块搜索路径的依赖，并在请求开始前检查引擎。旧版在移除该路径后可以复现找不到 agentdescent 的错误。原始截图缺少具体模块名，尚不能确定现场原因。升级后请彻底退出再启动 WorkSwarm，回到原会话发送「重试」，核对第 3 步预算后再确认。

## MCP 工具清单

新进程合计有 56 个工具条目。热升级后宿主可能暂留旧版的 55 项列表，完全重启后再核对。有些数据库在文献入口和原版入口都能查。sdresearch 通过一次性任务凭证调用，由主对话、确认卡片和图谱视图触发。sdsources 覆盖 SD 内置的 13 个来源。sdliterature 提供跨库检索、去重及标识符查询。

### sdresearch · 7

- `engine_status` 检查引擎版本和可用性

- `evolve_run`
- `idea_tree_run`
- `evolve_probe`
- `python_run`
- `memory_graph`
- `task_step`

### sdsources · 40

- `arxiv_get_paper`
- `arxiv_prepare_paper_download`
- `arxiv_search`
- `biorxiv_lookup_doi`
- `biorxiv_prepare_paper_download`
- `biorxiv_search_preprints`
- `chembl_search_activities`
- `chembl_search_molecules`
- `chembl_search_targets`
- `chembl_similarity_search`
- `clinvar_get_assertions`
- `clinvar_lookup_accession`
- `clinvar_search_variants`
- `ensembl_lookup_gene`
- `ensembl_lookup_transcript`
- `ensembl_overlap_region`
- `ensembl_variant_consequence`
- `europe_pmc_prepare_paper_download`
- `europe_pmc_search`
- `geo_list_files`
- `geo_lookup_accession`
- `geo_prepare_dataset_download`
- `geo_search_studies`
- `medrxiv_lookup_doi`
- `medrxiv_prepare_paper_download`
- `medrxiv_search_preprints`
- `pdb_lookup_structure`
- `pdb_prepare_structure_download`
- `pdb_search_structures`
- `pubmed_prepare_paper_download`
- `pubmed_search`
- `reactome_enrichment`
- `reactome_lookup_pathway`
- `reactome_search_pathways`
- `uniprot_lookup`
- `uniprot_prepare_sequence`
- `uniprot_search`
- `wiki_get_page`
- `wiki_get_pages`
- `wiki_search`

### sdliterature · 9

- `search_all`
- `doi_lookup`
- `arxiv_get_paper`
- `search`
- `arxiv_search`
- `pubmed_search`
- `europe_pmc_search`
- `crossref_search`
- `openalex_search`
