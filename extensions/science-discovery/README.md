# ScienceDiscovery 科研工作区

[Desktop 功能对照与验收标准](PARITY.md) · [历次实测记录](VERIFICATION.md)

## 技能和工具如何复用

在输入框输入 `/idea-tree-team`、`/evolve-design` 或 `/literature-searcher`，选择技能。新导入的技能沿用原版短名。进入「科研笔记 → 工具与资源」查看本次检查沿用和新增的数量。

- 先查本机已安装的同名技能，再查 WorkSwarm 内置目录，最后检查旧版 `sd-` 项。只导入缺少的技能。已有项即使停用也不补装或重新开启。技能编写在 0.2.11.beta1 使用 `workswarm-builtin` 内置的 `skill-creator`。
- 选中宿主自定义的同名技能时由宿主处理，不根据名字自动切换研究阶段。需要独立进入科研流程时，从输入框下方的研究树或 Evolve 进入。用户修改过的技能、来源不可核实或宿主查询超时时也交给宿主处理。
- 旧版已安装的技能不会被改名或删除。宿主技能库可能仍显示 `sd-`。专家模板和 MCP 服务保留原标识以兼容已配置的引用。同名工具由宿主注册规则保留先绑定的实现，不根据相似描述替换工具或绕过权限。

## 使用已有实验清单

发送 `Evolve：--algorithm puct work/next65/generated.json`，路径按当前任务调整。可将算法替换为 `openevolve`。首次打开只解析设计，核对清单和代码、试跑评估器并确认预算后才开始搜索。清单没给候选时使用已配置的模型生成候选。

看板显示实际服务版本。模型生成候选时，等待回复和等待评估分别显示。请求次数与已评估数量单独计算。截断的代码不会用于评分。未完成的任务不生成成果，点击「重新验证」回到第一步，确认后重新运行。升级后若宿主连接仍指向旧版，插件在确认宿主授权和服务路径后为该任务启动本版 stdio MCP。不会自动重放已提交的任务。待其他任务结束后完全退出并重开 WorkSwarm，可释放宿主仍保留的旧连接。

## 导出研究包和复算材料

打开「科研笔记 → 成果」。点击「导出研究包」保存会话研究树、证据及成果版本。完整版本会登记到原版 Desktop 的产物列表，内容被截断的版本只保留工作区片段和历史摘要。未包含完整对话、执行轨迹或外部项目目录。包中可能有研究资料及代码，请在分享前检查。

选择已完成的会话程序实验。若能匹配草案、基线、评估器及优选代码的哈希，另有「复算包 v…」按钮。它在同一份会话研究包中额外放入该版本的四个复算文件。仅在当前草案或近期记录有匹配源码时可用，新实验保留最近十次实验范围内的会话草案。不会从项目路径重取脚本。

从「预览 → 打开本地文件」选择下载的 .sdresearch 可只读检查。原版 Desktop 使用「导入会话」进入只读快照，在「产物」切换历史版本，或从「工作区 → research → experiment」查看复算材料。点击原版「继续聊天」可创建独立工作区副本。若旧包提示 workspace bytes 校验失败，请从原会话重新导出。文件哈希只能检测内容变化。先审查源码，按包中说明在隔离环境运行。

## 查看结构

在回复里，插件按宿主当前任务的目录清单核对文件名。同名文件显示相对路径，只有文件名且有歧义时不加按钮。单独提到 PDB 不会再切换到数据分析。插件在点击时再次核对目录并按宿主权限读取当前文件，不能从按钮回看文件被覆盖前的版本。大目录被截断、路径过深或绑定未就绪时可能没有按钮，请手动指定相对路径。个人会话从 0.9.63 开始在恢复副本里保留最近 32 条含文件的回复，每条最多 6 个相对路径。更早已丢失的按钮不会自动补回。

主会话发送 `预览文件：outputs/1UBQ.pdb`（换成工作区里的实际路径），点击「用 SD 预览」。悬停查看原子坐标，拖动旋转，单击在阅读器内放大，Esc 返回。若要占满窗口，使用 WorkSwarm 面板右上角「放大」。有 WebGL 时点击「Mol*」按需加载离线结构分析组件。选中序列栏的两个残基后，用 Measurements → Add → Distance 测量两个选择区域的包围球中心距离。无 WebGL 时自动使用兼容画布，无法显示丝带或使用 Mol*。可用 `python tests/check_reader.py ScienceDiscovery-0.9.70.zip /path/to/1UBQ.pdb` 在安装 Chromium 和 Python Playwright 的环境中复测兼容路径。

## 计算实验、画布与恢复

在主会话发送「自动设计实验：计算目标与评估指标」或「自动验证节点 2」。后者只针对当前研究树的第 2 个节点。插件会调用一次会话模型准备自包含的 Python 基线和评估器。数据不足时应停止。点击「核对基线和评估器」审阅源码，检查样本构造、分片独立性、真值和评分方法。此步骤不执行代码。三步确认后才能搜索。可发送「2次扩展」调整模型生成预算。草案保留在会话中，原有清单模式仍支持自备数据与评估方法。自动生成的实验可能存在评价偏差，仅可据实际验证范围解释结果。

在「研究树 → 看板 → 交互画布」缩放、折叠、按编号或标题查找节点。画布只显示打开时的快照。发起实验时以当前主会话中的分支和节点编号为准。在「接续 → 项目图谱」查看同一记忆范围内明确保存的研究，按相同文献标识和相同证据文本连接。关闭宿主记忆后无法读取项目快照。

从 0.9.49 起，写入时会在本机用户目录 `~/.local/share/science.discovery.native/recovery-v1/` 保存研究副本，包含资料、成果和实验代码，未加密。原会话和已保存项目分别隔离，宿主记录优先。此目录独立于扩展安装位置，卸载可能保留副本。设环境变量 `SD_DISABLE_RECOVERY=1` 可关闭读写。彻底退出宿主后可删除该目录清除全部副本。它不恢复操作授权或正在运行的进程。未在新版写入过的旧会话没有此副本，升级前仍需离线备份。


WorkSwarm 0.2.11.beta1 的系统插件，包 ID 为 `science.discovery.native`。保留宿主的会话和导航，研究树与 Evolve 在主对话中配置和确认，右侧提供进度、成果、回放、文献和图谱。插件包含外观和科研两个成员。宿主负责模型、技能、专家、项目权限和 MCP 管理。

## 保留旧实验记录

WorkSwarm 0.2.11.beta1 停用插件或上传新版时可能清除旧会话的扩展状态。请勿先停用或卸载。普通退出再启动会保留已完成记录。升级前请先从「成果」导出重要内容，单独保留工作区样本。导出包用于查阅，无法自动恢复 runId。

macOS 或 Linux 本机个人部署可使用本目录的可选脚本 `sd-state.sh`。请用同一系统账户，确认没有实验正在执行，并在两次运行脚本前都彻底退出 WorkSwarm。

1. 运行 `bash sd-state.sh backup`。看到已复制并校验的记录数量大于零后再继续。备份位于 `~/ScienceDiscovery-backup-0.9.70`，可能包含本机研究资料，请妥善保管。
2. 打开 WorkSwarm，直接安装新版 ZIP，先别在原会话发消息。彻底退出 WorkSwarm。
3. 运行 `bash sd-state.sh restore`，再重启 WorkSwarm，回到原会话查询实验状态。脚本只补回缺失的文件，已有同名记录会跳过，不合并或覆盖。

该工具只复制 `~/.jiuwenswarm/extension/state/science.discovery.research` 的会话及应用 JSON，不包含模型配置、工作区样本或运行进程。自定义目录请在两次操作中使用相同的 `EXTENSION_STATE_DIR` 绝对路径。已被清除且没有备份的记录无法通过此工具找回。

## 常见问题

- 点击 × 会退出科研模式。退出后只可查询，创建前请先在输入框下点击「Evolve」或「研究树」。若刚安装过新版，请彻底退出 WorkSwarm 再启动，让缓存的工具回调一并更新。查到预算只说明工具收到请求。查询返回 `not_found` 表示本会话未找到对应记录，不能据此推断实验正在运行。
- 实验遇到模型响应超时或无效参数时，主会话会显示失败状态。点击「重新验证」会保留设置并产生新的运行 ID。确认前请核对样本、模型和预算。对于压缩任务，也可在确认前发送「本地搜索」以实际评测本地生成的候选。两种生成方式分别标注。
- 打开工作区 PDB 请从「科研笔记 → 预览」选择文件，再点「查看三维结构」。不支持 WebGL 时使用兼容渲染，可拖动旋转和缩放，不能显示丝带。原生「产物」页仍由 WorkSwarm 渲染。

## 构建和安装

在本目录用 Python 3.12 执行以下命令。构建仅使用标准库和已提交的资源，不需要启动独立前端。

```bash
python3 build.py
```

生成的 `ScienceDiscovery-0.9.70.zip` 可以直接在 WorkSwarm 的「扩展 → 上传文件创建」中安装。系统插件会运行 Python 代码，请先核对来源。测试中重新安装曾清除旧扩展状态。升级前请导出重要成果并保留原始文件。直接安装新版后完全退出并重启宿主。也可以在 WorkSwarm 会话中使用绝对路径，例如在 macOS 上输入以下命令，替换用户名和实际目录。

```text
/extension install "/Users/你的用户名/Downloads/ScienceDiscovery-0.9.70.zip"
/extension query science.discovery.native
```

详细用法、权限和功能限制见[安装包说明](package/README.md)。[项目示例](examples/project/)包含基线、评估脚本和清单。普通文件卡仍使用宿主预览，在插件回复下点击「用 SD 预览」打开支持的结构，已有文件可发送 `预览文件：outputs/1CRN.pdb`。

## 首次启动和实测

打开桌面端或进入主会话，插件会试载三个 MCP 服务。缺少依赖时，插件在用户目录创建专用虚拟环境并从 PyPI 安装经过哈希校验的依赖。三个服务都可以使用专用环境，文献服务也无需向宿主 Python 手动安装 mcp。详细要求见安装包说明的「后端环境与自检」。在「科研笔记 → 工具与资源 → 后端自检」查看连接、运行环境和引擎。自检不调用模型，实验仍需在会话中确认。手动停用的服务会保持停用。

- 运行 PUCT 时可以给出项目清单，例如 `/evolve-design --algorithm puct experiment.json`。自定义代码须先审查并通过隔离执行检查。无损压缩任务需要提供真实的项目文本文件，例如在主会话发送「样本：README.md」。
- 发送 `/idea-tree 如何检验历史行长对预测下一行长度的影响？`，加入材料并确认启动。树上分数来自模型评审。请用项目评估器另行检验假设。

## 验证

[验收记录、模型工具及 MCP 清单](VERIFICATION.md)

用干净的 Python 3.12 环境复测内置压缩实验。脚本解压刚构建的 ZIP，阻止加载环境中同名的 AgentDescent，检查 PUCT 和 OpenEvolve 各自使用本地候选及固定模型响应时的基线和六次扩展。无需配置模型密钥。

```bash
python3 -m venv .venv
.venv/bin/python -m pip install mcp==1.30.0 fastapi==0.168.1 websockets==15.0.1
.venv/bin/python -I tests/check_archive.py ScienceDiscovery-0.9.70.zip
```

完整测试还需 WorkSwarm 0.2.11.beta1 开发环境，确保当前 Python 可以导入该版本的 `jiuwenswarm`、`openjiuwen` 等依赖。测试使用模拟模型响应。项目程序运行需可用的隔离后端。

```bash
python -m unittest discover -s tests -p 'test_*.py'
```

## 维护

- [科研插件](package/plugins/research/)包含实验、工具注册、工作区和 MCP 适配器。两个成员共用的 `setup_sd.py` 以科研成员为准，构建时同步到外观成员的归档条目。
- [阅读器源码](reader/)基于 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的 Desktop 组件。若修改阅读器，先在该提交对应的上游检出目录安装锁定的 pnpm 依赖，在本目录运行 `npm ci --prefix reader --ignore-scripts`，再运行 `bash reader/build.sh /path/to/sciencediscovery` 并重新执行构建。仅将适配过的阅读器组件装入宿主面板。
- 第三方声明见 [Reader-Licenses.md](package/Reader-Licenses.md)、[Molstar-Licenses.md](package/Molstar-Licenses.md)、[ScienceDiscovery](package/plugins/research/LICENSE-ScienceDiscovery.md)、[AgentDescent](package/plugins/research/LICENSE-agentdescent.md) 和 [3Dmol](package/plugins/research/LICENSE-3Dmol.md)。
