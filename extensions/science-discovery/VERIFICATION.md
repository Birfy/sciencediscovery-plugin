# 0.9.217　macOS 离线运行时

- 使用 WorkSwarm 0.2.11.beta1 对应的 openJiuwen 包管理器解包两份发行 ZIP。复核内置清单和所有分层 SHA-256。Apple Silicon 为 8,998 个文件、3 层，Intel 为 9,000 个文件、4 层。检查主程序及 .so、.dylib 的 Mach-O 架构、LC_BUILD_VERSION 和依赖路径，共检查 327 / 329 个文件。未在 macOS 真机运行，未做独立 Apple 公证。不能以静态检查代替 Gatekeeper、sandbox-exec 或 Accelerate 的实机验收。
- Linux x86_64 等价包从空目录自动解包并完成数值自检，pip check 通过。随后用 Electron 桌面扩展页从 216 升级至 217，核对 251 个文件。三个 MCP 连接均指向插件内置解释器，实际点击「重新自检」并观察通过。PUCT、OpenEvolve、Idea Tree 三个 engine_status 返回就绪。此轮未进行研究树模型生成。
- 通过宿主 sdresearch 运行外部积分评估器，基线复评 10.3056472758。保留原始基线和评估器，另设两个本地候选，PUCT 与 OpenEvolve 均实测两次扩展。各自留出集指标 digits 从 9.3714473680 到 12.7123803901，未用模型生成候选。结果只针对这套样本。
- CSV 数值路径通过隔离子进程评估 250 行 y=2x 数据，零预测和 scikit-learn 线性回归留出 MAE 分别为 243.9 和 1.99e-14。此为依赖与执行路径测试。
- 450 项测试通过。新增离线优先、损坏校验、路径逃逸和符号链接拒绝、架构/系统版本错误、失败回滚和修复覆盖。验证未修改 WorkSwarm。

```text
9b74d9a807ac8bd4af1860797dd7b5ba376e68239179ce441de83d8028c551c9  ScienceDiscovery-0.9.217-macOS-arm64.zip
bae8bc96a3c3531d20a218e9eb5cbe689a08f3b0fba1dd791ba79cba1c9fb2a3  ScienceDiscovery-0.9.217-macOS-x86_64.zip
```

# ScienceDiscovery 0.9.216　独立数值环境、测试套件与真实数据集验收

安装包 SHA-256 为 `d14ecdd8208340fb992621bc7959f691033014bfa8d65e95c8508bd6dcb31ab9`。Linux x86_64、CPython 3.12.14，在虚拟显示器上操作 WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Electron 开发版。未修改宿主。

1. 通过系统扩展上传入口升级 214 → 215 → 216。核对 ZIP 中 244 个文件，确认两个成员清单的宿主启用标志。宿主管理的 sdresearch 报告 PUCT、OpenEvolve 与 Idea Tree 就绪。445 项回归通过。见 installed、versions、tests 与上传截图。
2. 使用新建目录做数值环境自动安装，确认四个数值库与引擎入口可导入，复用同一环境。另从命令行建立手动环境，216 安装后再次通过自检，实测占用约 415 MB。空离线目录验证失败，返回 wheel 类别，未写就绪标记。见 auto.log、manual.txt、failure.log。未实测完整离线包成功安装或 macOS 上的用户原故障。
3. 在科研笔记「工具与资源」点「安装或检查依赖」，观察状态自动从检查中切为手动安装自检通过。见 proof/ready.png。该检查不提交任务。
4. 将 proof/test_gate 复制到当前任务 work 目录，在主对话发送 `Evolve：--algorithm puct work/test_gate/run.json`。依次确认验证、核对预算、启动。三次扩展使用项目候选，sdresearch 宿主直连，留出 68 个用例的通过率从 27/68 到 68/68。基础 MCP 专用环境未安装 NumPy。
5. 将 proof/mpg 复制到同一 work 目录，发送 `Evolve：--algorithm openevolve work/mpg/run.json` 后逐步确认。独立数值进程实测 UCI Auto MPG 398 行数据。留出 20 行，均值基线 MAE 6.081162790697674，按重量做最小二乘的候选 MAE 2.9610044294644617。数据来源与 CC BY 4.0 许可见 proof/source.md。两项实验使用项目候选，没有调用模型生成代码。
6. 在验收包根目录执行 `python proof/check.py`，用标准库和原版 SD 44ce4080 导出的分片独立复算。验收记录仅覆盖本轮功能。其他实验模式和模型测试见前序记录。

# ScienceDiscovery 0.9.214　实验试跑恢复、源码查看与基线对比

WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Linux Electron 开发版，在虚拟显示器下经上传入口升级 211 → 212 → 213 → 214。宿主未改动。插件包 SHA-256 为 `fb7d029873021afd8a2118478ad1a4533b1099caf81c8c3a60d8a3e9a0be648c`。参照 [原版 SD Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop)，开发渲染器在 Chromium 打开，服务运行于同机，测试配置使用副本。

## 基线失败后怎么继续

1. 将验收包 proof/probe 下的两个积分程序、清单和评估器放入当前任务的 work/integral214 目录。先用 broken.py 替换 integrator_evaluator.py。在主对话发送 `Evolve：--algorithm puct work/integral214/integrator_experiment.json`。点击「确认，继续」。
2. 在实际的 sdresearch 试跑中，故意按项目文件名导入的评估器触发 ModuleNotFoundError。卡片报告评估器第 2 行。旧版对此只提示「没有输出结果」。现在只显示识别出的错误类型及行号，未知输出仍隐藏。见 failure.png 和 failed.json。
3. 修正为 import candidate 后点击「重新验证」。首次点击只更新评估器摘要，提示检查代码，不执行。再次点击后，基线两次结果相同，损坏候选被拒绝。核对预算后在主对话确认。仅原清单、基线、候选及其他输入不变的自定义脚本可用此流程。新草案、数据集与测试套件不走该路径。
4. 实验编号在出错、修复、重新验证和完成时一致。一次项目候选扩展未调用模型。20 等分中点法和 Simpson 法在测试分片 9、6 的最大绝对误差分别为 0.0011383414994836638 和 0.00003380658121743263。见 rebound、recovered、budget、result 及 check.log。另一次外部积分样例在本机原样通过基线，未复现其 macOS 故障，不能认定与上述故意导入错误有关。

## 成果与复算

1. 在 211 中从既有主对话的 PUCT 结果选择「成果 → 溯源 → 复算包 v1」。提取 SD 阅读器下载链接中的原始 .sdresearch 内容。用原版 Desktop「导入会话」生成只读快照，从「产物」逐项下载全部五份复算文件，见 import、products、candidate、evaluator 和 from-original。
2. 升级后重进同一任务，214 的实验记录、成果与升级前相同。打开「溯源」，首先显示目标、测试分片指标和源文件，实验编号与作业编号分别列出。点击「查看设计、读数与校验值」查看完整条件。「对比基线」即使只有 v1 也能逐行查看变化。见 old、trace、diff 和 expanded。
3. 在桌面端分别点击基线、优选、评估器、运行记录、复算清单，比较阅读器下载链接的文件名及字节和原版实际下载文件，五份均相同。只为通过摘要核对的实验源码保留 .py。没有从项目读取新代码，也没有执行下载文件。项目清单类实验仍使用原有按需导出流程。
4. 原版评分器在 bubblewrap 中重跑 209 由真实模型生成的 log1p 实验。测试分片最大相对误差从 8.890058234105196e-05 降到 1.0850326991100298e-16。沿用 209 的额外 1024 个数值点，90 位精度级数复核分别为 8.6744512517933e-5 和 1.0884335391905e-16。本次升级没有重新请求模型。
5. 解压验收包后运行 `python proof/check.py` 核对字节和积分结果。审阅代码后在支持 bubblewrap 的 Linux 上执行 `python proof/original.py "$O" before.json`（O 为原版目录），以及 `python proof/numeric.py`（需 mpmath）。441 项回归通过，244 个安装文件核对通过，宿主 MCP 返回 PUCT、OpenEvolve、Idea Tree 就绪。就绪检查不代表本次跑过三项全流程。

# ScienceDiscovery 0.9.211　按编号查回实验，验证跨任务隔离

WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Linux Electron 开发版实装，虚拟显示器操作。插件安装包 SHA-256 为 `dd52a621a5a68ce93e3887a9a31fad3728cbf6e274c2aad98a1d7c0c23d803fa`。未修改宿主。建议升级前备份重要研究成果。

## 面向用户的查询方式

在实验所在任务和分支，发送 `查看 Evolve 进度` 查询当前实验。要指定记录，在末尾加空格和完整的 32 位十六进制编号。支持实验编号和 MCP 作业编号。两类编号都指向同一个实验。示例编号属于测试任务，其他任务查不到。

```text
查看 Evolve 进度 ed1cf6a3b26949db852a3b0e319701e2
查看 Evolve 进度 jobId=76c366559f734f18924cdb52dc62edce
```

插件直接读取当前任务里已保存的记录。没有对应记录时不切换到最新实验。查询不会发起搜索或改变审批。在实验运行中，记录可能落后于看板。历史实验只显示有本分支已保存成果与执行凭据的记录。尚未配置模型或宿主阻止发送时，无法保证本地命令能到达插件。

## 实际验证顺序

使用 209 真实 PUCT 对数增量实验的历史数据。before.json 保存该次实验导出，原始工作流详见 209 记录。以下实验文件都在 proof 下。

1. 210 中，原先成功调用 get_evolve_budget 的普通任务改发「不要调用工具，直接举一个小数舍入到两位的例子，限一句话。」。普通回答未触发研究。随后要求模型按上述实验编号调用 get_evolve_run，返回 not_found。见 reverse.png、foreign.png 和对应的 *-chat.jsonl。
2. 切回原实验任务，要求模型分别把两个编号作为 runId 调用 get_evolve_run。两次均匹配已完成实验，状态、指标和作业编号均与实验导出一致，未返回 inactive_tool_context。见 home.png、alias.png。读取模型日志时，仅看本次请求中最后一组工具调用与结果，之前的工具历史也会随宿主请求发送。3 组查询均为 deepseek-flash 实际调用，每组两次推理，包括调用工具后的回复。
3. 在 Evolve 页面发「不要调用工具，解释一下数值稳定性。仅用一句话，不提之前的实验。」。210 系统消息 20,840 字符，见 reverse2.png 和 reverse21.json。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 211，244 个文件核对通过，PUCT、OpenEvolve 和研究树在宿主 MCP 自检均就绪。根目录 upload211.png、success211.png、installed.txt、versions.txt 可核对。
4. 同一任务发送「不要调用工具，解释一下有效数字，只写一句，不要提及旧实验。」。见 again.png、again1.json。系统消息缩至 18,315 字符，收到一条普通回答。两次问题、历史长度不同，不能直接比较总费用。两次工具定义均有 31 项。beta1 提供注册、检查和调用接口，尚未找到逐轮撤下已注册定义的公开接口。211 对这类明确请求在工具检查和工具调用两处拦截，并在科研模式下保持进度和已保存成果。仅处理未选技能的消息，不能取消早已运行的作业。问候和拦截逻辑另有回归测试。
5. 关闭本地模型转发器。211 在原实验任务中用上述两条命令，均查到 PUCT、v1、已评测一个候选、测试分片最大相对误差 8.89006e-05 → 1.08503e-16。相同实验编号在普通任务中显示未找到，见 localRun.png、localJob.png、localForeign.png。此时宿主及本地服务仍在运行，未断开整机网络。
6. 实验恢复副本通过完整性检查。对比 before.json、after210.json、after211.json 中的实验与成果字段，三份一致，见根目录 state.log。根目录 tests.txt 为 435 项回归，archive.log、replay.log 为归档与重放。

## 复核和边界

解压后执行下列命令。O 指向 [原版 ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的源码根目录。后两项需要原版 Evolve 依赖、Linux bubblewrap 和 mpmath 1.3.0，运行前请先核对脚本和程序。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" before.json
python proof/numeric.py
```

原版评分器复算和 1,024 个独立输入的数值核验均与 209 记录一致，见 check.log、original.log、numeric.log。实验本身在 209 运行，本轮没有重新搜索。模型查编号在 210 完成，211 实测本地查询和切回普通问题。未在 211 重跑全部工具、跨分支历史版本的桌面操作、原版 Desktop 全流程、Windows 或 macOS。

# ScienceDiscovery 0.9.210　普通消息用量与同会话科研工具恢复

在 Linux 虚拟显示器上操作 WorkSwarm 0.2.11.beta1 Electron 开发版（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）。使用测试账号、宿主设置中的 deepseek-flash 模型和同一转发器地址，未修改宿主。安装包 SHA-256 为 `b68404dc7a23ccf394fa368c4a4692260c7dcaaebd4d1e5e91f5815ff6dced57`。

## 三次新任务

各新建一个任务，发送「只用一句话解释浮点舍入，不要调用工具。」。先在 209 启用状态实测，再在「扩展 → 我的扩展」关闭 ScienceDiscovery 组合包，确认开关关闭且界面恢复 WorkSwarm 标识，测完重新启用。最后通过「创建 → 上传文件创建」安装 210，再测一次。工具、技能和专家管理仍归宿主，停用开关不清空已导入的数据，因此对照组只表示同账号停用。每个条件各一条真实请求。

| 状态 | 系统消息字符 | 工具个数 | 工具定义字符 | 输入 token | 输出 token | 合计 token |
|---|---:|---:|---:|---:|---:|---:|
| 209 启用 | 20,782 | 31 | 49,061 | 26,961 | 74 | 27,035 |
| 209 停用 | 17,430 | 23 | 39,950 | 22,903 | 67 | 22,970 |
| 210 启用 | 18,315 | 23 | 39,950 | 22,951 | 95 | 23,046 |

210 本次比 209 少 4,010 个输入 token（14.87%），比关闭时多 48 个。三次首轮请求均不含历史 assistant 和 tool 消息。工具定义按紧凑 JSON 的 Unicode 字符数计，210 与停用组的工具名和逐项长度相同。实际 token 数取自服务返回的 usage。没有服务端的逐段计数，不能把字符差直接换算为 token 或费用。先前 27,025 是另一次请求的总用量。

## 同一会话下一轮

210 的同一个任务接着发送「请实际调用 get_evolve_budget 查询程序实验、压缩和文本各自允许的最大扩展次数，列出三项数值。只查询，不创建或运行实验。」核对模型首轮恢复 31 个工具，随后发送 get_evolve_budget 空参数调用。下一次请求携带工具结果，程序为 40、压缩为 12、文本为 3，未出现 inactive_tool_context。两次推理的输入用量分别为 27,178 和 27,479。预算是插件只读工具返回的本机上限，与余额无关。本次不计为 PUCT 执行验收。

## 证据与限制

- 根目录 upload210.png、success210.png、installed.txt、versions.txt 记录安装、244 个文件核对和 3 个引擎的 MCP 自检。tests.txt 记录 432 项通过。archive.log 和 replay.log 是本地回归。
- proof 下 enabled、disabled、optimized 三组 PNG 对应 209、停用、210，offSwitch.png 显示开关，budget.png 为同会话查询。JSON 为各请求的消息长度和工具定义长度，follow1 和 follow2 为查询前后。相应的 *-chat.jsonl 是转发器去敏事件及服务用量。未保存完整系统消息或凭据。5 次推理均有 HTTP 200 和完成记录。另 6 次请求被测试转发器拦截，与宿主日志里的图片颜色探测逐秒对应（denied.jsonl、probes.csv）。完整客户端的探测配置可能不同。
- 解压后在根目录运行 `sha256sum -c SHA256SUMS` 和 `python proof/check.py`，核对 check.log。仅校验已记录结果，不重复向上游发送消息。
- 仅普通模式、未选技能时的独立问候或明确不使用工具的指令走精简路径。宿主政策、原版工作区规则、产品身份保留。明确禁用工具时在本轮工具检查及调用阶段拦截。简短问候只覆盖单元测试。普通科研问题仍保留完整工具；未覆盖所有自然语言表达、长历史任务、反向切换、macOS、Windows 及原版 Desktop 全流程。升级前建议备份重要研究成果。

# ScienceDiscovery 0.9.209　升级后从原生技能发起一句话实验

[WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的 Linux Electron 开发版，虚拟显示器实装和操作。未改宿主。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」直接安装 0.9.209，无需安装中间版本。升级前建议备份工作区和研究成果。安装包 SHA-256 为 `9e24b8ba399a61a221d01d1e0965ab8d5f41a0903b054ac5ead3f0f31fd0cc58`。

## 入口和结果

1. 在主对话新建空白任务，输入 `/evolve-design`，点击「Evolve 实验设计」（部分账号显示「程序演进实验」）。输入下方一句话，未创建项目、未给清单或代码。见 proof 中的 menu209.png、skill209.png、goal.txt。下文实验文件均在 proof 下。
2. 真实会话模型 deepseek-flash 生成草案，基线使用 math.log(1+x)，评估器用 60 位 Decimal 计算参考值。设计阶段未执行。为验证重复提交，在同任务原样再发一遍（不选技能）。界面提示保留实验，proposal.json 与 repeated.json 相同，见 design.png 和 duplicate.png。
3. 核对程序后双击「确认，继续」，间隔约 60 毫秒。两次基线复评后停在第 2 步，无效候选被拒，未跳过预算确认。见 probe.png 和 probed.json。单击「核对预算」，显示 PUCT 最多 1 次扩展。见 budget.png、plan.json。
4. 单击「确认并启动」，见 running.png、board.png、lineage.png、puct.json。实验 `ed1cf6a3b26949db852a3b0e319701e2` 的 MCP 作业 `76c366559f734f18924cdb52dc62edce` 与成果 v1 一致。只生成并评测一个候选，使用 math.log1p(x)。设计与候选各转发一次，均 HTTP 200 且记录完成，随后记录连接断开。限额转发器分别只允许一次设计和一次候选，依据已存状态及回复判断未重建，不据此保证所有并发请求都不会重复。

> 用 PUCT 优化对数增量 log(1+x) 在 x 为 1e-12 到 1e-5 时的计算精度，用高精度真值评估最大相对误差，最多跑一轮。

原版 SD 评分模块复算得到测试分片最大相对误差 8.890058234105196e-05 → 1.0850326991100298e-16。生成的评估器有 8 个固定点在每个分片重复，不能认定留出数据完全独立。另用 1,024 个重新抽取的对数均匀输入，以 90 位精度计算 21 项对数级数作独立验证，最大相对误差 8.6744512517933e-05 → 1.0884335391905e-16。只代表这批输入。

## 查明的故障和用量

- 实测升级路径为 207 → 208 → 209。208 更改内置技能说明，导致旧版安装记录被误判为用户技能。此前走普通聊天的请求在测试转发器被拒绝（08:49:33），未成功设计。209 用旧正文哈希和来源路径识别 80 至 207 版导入的同名启用技能，不改宿主技能。owner208.txt 和 owner209.txt 记录同一个 0.9.80 来源和哈希，识别结果从 False 变为 True。编辑过的技能仍交给宿主，保护逻辑仅在单测核验。根目录 upload209.png、success209.png、installed.txt、versions.txt 记录覆盖安装、244 项文件核对和三个后端自检。
- 207 测试阶段的额外设计请求在监测网络连接的回归测试中复现，旧版 test_no_implicit_text 会连接本机模型代理。已把单元测试中的缺输入分支与真实模型隔离。before.txt、trace.py、after.log 和根目录 tests.txt 为证，429 项通过。监测只覆盖该测试解释器，非操作系统全局抓包。
- 207 的 6 个其他请求与宿主日志的图片颜色探测逐秒对应。208 和 209 的合计 11 个被拒请求中，10 个同样对应探测，另一个为 208 失败时的普通请求。见 probes.csv、current-probes.csv 和 denied.jsonl。探测代码位于 openjiuwen/harness/image_modality_probe.py。探测未转发上游，用户自己的模型配置可能产生额外请求。
- 209 另开任务询问「用 PUCT 优化对数增量会花多少钱？」得到本地说明，未建实验（cost209.png）。再新建任务问「只用一句话解释浮点舍入，不要调用工具。」普通会话回复正常，未弹出实验控件（ordinary.png）。该独立请求的服务记录为 27,025 token（plain-chat.jsonl）。包含输入与输出，用量组成待查。候选生成的服务用量为 1,350 token，未核对账单或设计请求的总消耗。

## 复核

验收包根目录下执行以下命令。O 指向 [原版提交 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的源码根目录。请先检查程序。需要安装原版 Evolve 依赖和 mpmath 1.3.0，Linux 支持 bubblewrap 隔离。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" puct.json
python proof/numeric.py
```

输出与 check.log、original.log、numeric.log 对照。archive.log 和 replay.log 是本地归档与重放测试。本轮只验证 Linux 桌面端这一路径，未复跑原版桌面、OpenEvolve 及研究树全流程，未测 207 直接升级 209、全新账号、macOS 和 Windows。宿主旧任务工作进程在恢复测试桌面时被复用，本次不计为完整冷启动。

# ScienceDiscovery 0.9.207　一句话启动设计，缺条件时接着做

在 WorkSwarm 0.2.11.beta1 桌面开发版（Linux、Electron、虚拟显示器，提交 `6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753`）用主对话和原生技能菜单操作。未修改宿主。安装包 SHA-256 为 `8af6afd12362dd4dc28999c2be3e557d25a24dd5607639de6558d0f69d59a88d`。

## 使用

在主对话输入 `/evolve-design`，选中「Evolve 实验设计」，在同一条消息写需求。例如「用 PUCT 优化 cosh(x)−1 在小参数下的计算，最小化最大相对误差，最多 1 次扩展」。无需先写实验清单。看清基线、评估器、指标和预算，再逐步确认。只有确认启动后才搜索。需要真实数据时，在同一任务、同一分支按提示补充条件。升级前请备份重要成果和工作区。

## 空白任务只发一句话，OpenEvolve 实测

以下文件在 `proof/direct/` 内。0.9.207 安装完成后另开「新建任务」，未选项目。输入 `/evolve-design`，点击技能菜单里的「Evolve 实验设计」。消息里出现 evolve-design 标签。只发送下列一条消息，后续只点按钮。见 menu.png、skill.png、goal.txt。

> 用 OpenEvolve 优化大数平方根差 sqrt(x+1)-sqrt(x) 的数值精度，x 从 1e10 到 1e18，以高精度真值衡量最大相对误差，最多 1 次扩展。

1. deepseek-flash 自动生成 sqrt_diff 函数基线和使用 100 位 Decimal 的评估器。没有输入清单、代码、文件路径或补充消息。见 design.png、proposal.json。确认前未启动试跑。
2. 核对程序后点「确认，继续」，隔离环境两次基线复评，拒绝无效候选。点「核对预算」，显示 OpenEvolve、一次扩展、一个工作器。见 probe.png、budget.png、plan.json。点击「确认并启动」，见 running.png。
3. board.png 可见唯一一条带技能的用户消息和右侧完成看板。实验 `1955b2a66d6f43f88014fad8151ebb82` 生成成果 v1。点「成果溯源」，来源记录中的 `mcp_sdresearch_evolve_run` 作业 `a8c5300e51f8442585c6d7e65fbe76b0`、完整程序哈希与 open.json 一致，见 lineage.png。结束后「进展看板」按钮已切换为「已完成 · 查看结果」。本次设计与候选各 1 次请求，均返回 HTTP 200，完成后记录连接断开。另有两个 other 请求被测试转发器拦截。记录见 open-*.jsonl、denied.jsonl。
4. 原版评分复算得复评最大相对误差 0.024042904546843227 → 2.1243622418846607e-16，留出测试 1 → 1.5096622460170837e-16。分片按输入大小有序分配，两个基线分数对应不同样本。候选采用平方根和的倒数，和评估器的代数形式相同。另取 1,024 个输入，用 90 位精度直接相减作独立核验，最大相对误差 2.9689601456725 → 2.3433757340928e-16，误为零的输出 296 → 0。以上为样本结果，不能推断全部输入上的误差上界。

在下文复算环境中，从验收包根目录执行以下命令，输出与同目录下的 check.log、original.log 和 independent.log 对照。

```sh
python proof/direct/check.py
python proof/direct/original.py "$O" open.json
python proof/direct/independent.py
```

## PUCT 缺条件后恢复的实际操作与证据

1. 在 0.9.206 新任务中选择技能并发送 `proof/goal.txt` 的一句话，明确要求使用尚未提供的仪器数据。模型要求补充材料，未试跑、未搜索。见 `proof/skill.png`、`missing.png` 及 `missing.json`。下文未写目录的实验材料均在 proof 内。
2. 通过「扩展 → 我的扩展 → 创建 → 上传文件创建」安装 0.9.207。根目录 upload207.png、success207.png、installed.txt 记录安装和 244 个文件核对。versions.txt 记录宿主 MCP 连接和三个引擎就绪。回原对话可见等待状态（restored.png）。发送「补充条件：需要我先确认吗？」只获得说明，保存的实验字段不变（question.png、question.json）。
3. 明确撤销仪器数据要求，改做纯数学精度实验。逐字输入见 extra.txt。模型生成基线、评估程序和指标（design.png、proposal.json），在核对页查看代码（review.png），点击「确认，继续」。基线在 bwrap 中两次得分均为 1。核对预算时没有提交搜索（probe.png、budget.png、approvedPlan.json）。
4. 点击「确认并启动」。见 running.png、done.png、puct.json。对话实验编号从等待补充到成果 v1 保持 `813bbd50ffb44e938d2857075125e720`。宿主 MCP 实际作业为 `sdresearch.evolve_run`，作业编号 `7746bf8db0b94a5eb8e2cb2735014ae4`，与成果来源一致。PUCT 实际扩展一次，选出以双曲正弦半角公式计算的候选。查询「查 Evolve 进度」可看到结果（progress.png）。完成后补充、询问用法均未改变已保存实验（duplicate.png、nontrigger.png、afterQuery.json、final.json）。
5. deepseek-flash 经过限额测试转发器，设计两次、候选一次均 HTTP 200 并记录完成。两次设计会话在流完成后记录客户端断开。另有四个 other 和一个 proposal 请求被转发器拒绝，未计入成功调用，额外设计请求成因未定位。见 puct-*.jsonl、denied.jsonl。候选输入未检出本次评估器的参考函数名、固定种子和分片标记。这里不保证任意程序的评分完全隔离。

## 独立复核

原版 [ScienceDiscovery](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 评分模块重跑基线和候选，门控与留出测试最大相对误差分别从 1 降至 3.5237100006874234e-16 和 4.0244140661356423e-16。另取 1,024 个正负输入，绝对值介于 1e-9 和 1e-3，使用 mpmath 1.3.0、90 位精度、17 项幂级数独立参考。最大相对误差从 1 降至 3.9722528707903e-16，输出误为零的次数从 178 降至 0。只代表这些输入上的数学精度，未使用仪器记录。

解压验收包后，在已满足原版 Evolve 依赖、允许 bwrap 隔离且安装 mpmath 的 Linux 环境中执行。O 指向上述提交的源码根目录。先核对脚本与程序，再复算。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" puct.json
python proof/numeric.py
```

对照根目录 check.log、original.log、numeric.log。复算使用已生成的代码，不再次调用模型。tests.txt 记录 425 项测试通过，archive.log 和 replay.log 为归档和重放测试。以上测试不能替代桌面端验收。本轮在 Linux 实测了直接启动 OpenEvolve 设计和缺条件后恢复 PUCT 两条路径。未重新走原版桌面和研究树全流程，未单独核验模型直接调用 get_evolve_run，也未验收 macOS 或 Windows。

# ScienceDiscovery 0.9.206　升级恢复和成果逐行对比

安装包 SHA-256 为 `a5f24a96e5bbcd1c1147839389596e879c826e8a6c01accc1c71fb5830cf5e10`。在 Linux 虚拟显示器的 WorkSwarm 0.2.11.beta1 Electron 开发版（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）通过扩展管理安装，未修改宿主。0.9.205 是本次验证使用的中间版本，直接安装 0.9.206 即可。

## 怎么使用

- 实验设计可在主对话选 `/evolve-design`，在同一条消息说明目标和限制，例如「用 PUCT 优化浮点数求和，降低大数抵消时的绝对误差，最多 1 次扩展」。需要实测数据的任务仍需提供数据。先审核代码并试跑，再确认搜索预算。此入口的实际模型运行见 201 至 203 记录。
- 升级前请先备份。想继续上次查看的内容，在原会话点「详情面板 → ＋ → 科研笔记」。若已经显示该页签，直接选中即可。「节点实验」会定位到所选节点的最新实验，「看板」会定位到相应进度。
- 进入「成果」选一个版本，点「对比」。默认与同分支上一版比较，也可以点「比较基准」改选。箭头从基准指向所选版本。红色减号旁为原行号，绿色加号旁为新行号，未修改行的双编号依次为原行号和新行号。可展开未修改内容，长对比分页，超长行拆段并标 ↳。
- 旧版至 204 的恢复副本没有保存对比选择。从旧版首次升级可能要重新选择一次。自 205 写入的新版恢复副本支持恢复所选版本、正文、溯源、证据位置和对比基准。分页和未修改行的展开状态不保存。恢复副本不携带执行授权，未完成的实验需重新核对。

## 桌面操作和证据

1. 在 204 打开既有研究树，选 v6 与 v4 对比。宿主状态有版本号和对比选择，插件恢复副本没有。通过上传 ZIP 升级到 205，宿主会话状态目录在导入后为空，打开会话仍可读到八个成果，但默认回到了 v8。见 compare204、capLostOld 和 before204.json。205 重新选择 v6 对 v4，见 capSelected205。
2. 从 205 上传升级至 206，宿主会话状态目录再次清空。原任务返回 v4 → v6，显示新增一行、删除两行。展开三行未改内容后收起。选 v3，默认对比 v2，翻页 1 → 2 → 1。回到 v6 对 v4，调整内容宽度到 1100 后恢复 1559。见 capRecovery206、expanded、large、large2、narrow206。安装记录见两次 upload、success 截图与 installed.txt。最终包核验 244 项，两个子插件清单由宿主启用。
3. 向测试 Electron 发送退出信号。宿主报告服务树关闭未完成，退出码为 1。进程组核对只剩僵尸 esbuild，调试端口和开发服务端口均已释放。这次无法判为正常退出。使用同一测试配置冷启动，网关进程约 52 秒就绪，日志显示三个 SD MCP 完成预热。使用宿主 MCP 的 engine_status 实查 PUCT、OpenEvolve、Idea Tree 均为 206 且就绪，见 startup.txt 与 versions.txt。
4. 冷启动后三个未在 206 打开过的会话，依次从左侧任务进入并点「已完成 · 查看结果」。浮点数求和 PUCT、1-cos(x) OpenEvolve、均值数值测试 PUCT 分别显示自身指标和结果。均值任务曾显式取消使用真实测站数据，仅做数学测试。回到研究树任务从详情面板重开科研笔记，仍为 v4 → v6。见 sum206、open206、puct206、revisit。
5. 这四个任务的 job、versions、branches 以排序键的 UTF-8 JSON 计算 SHA-256，与升级前的相应记录全部一致。只交付摘要以减少会话资料外泄。上述验证覆盖已存在恢复副本的四个个人任务，未覆盖所有历史会话、删除恢复、团队空间和异机迁移。本次未新发模型请求，未验证全新 macOS 或 Windows 安装。完整对齐仍在进行。

## 对照原版

直接执行[原版 Desktop 的 text-diff.ts](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/evolve/text-diff.ts)，与安装目录中 version_diff.py 的行类型、两侧行号、原文和折叠结果逐项比较。20 组实际存档程序配对、6 组边界输入、512 组固定种子的生成输入均一致。超过 3000 行时与原版一样显示整份替换。复用了原版算法行为，未验证原版原生壳的视觉一致性。424 项单元测试和打包检查仅为补充。

解压验收包，O 指向原版 44ce40808d3b6f1c2fe0cfec55db646154b2e407，P 指向解压后的插件根目录。验证时使用 Node 24 和 Python 3.12。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/reference.py "$O" "$P/plugins/research/version_diff.py"
```

# ScienceDiscovery 0.9.204　节点、成果溯源与原版复算

安装包 SHA-256 为 `7a167b6ff72b09db88011cb680b80c5cbd253e16e577965957e26c0701032f46`。Linux 虚拟显示器下使用未改动的 WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Electron 开发版，并在 Chromium 加载[原版 SD Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 开发渲染器与真实后端。原版复用既有测试配置的副本。

## 使用方法

先备份研究记录。升级后从任务列表打开原会话。要做新实验，在输入框键入 `/evolve-design` 选择技能，在同一条消息里写可实测的目标。例如「用 PUCT 优化浮点数求和，降低大数抵消时的绝对误差，最多 1 次扩展」。已有研究树时可用「用 PUCT 验证节点 3」加测量目标。确认代码、试跑和预算后再点「确认并启动」。需要特定数据的目标还要提供相应文件。

已有研究树时，选中节点，点「节点实验 v…」打开最新实验的溯源。此时换节点会跟随显示该节点的最新实验。若所选节点没有可核验的实验，回到研究树。查看旧版、正文或对比时会保留当前视图。

## 桌面实测与证据

1. 203 的主对话实验使用 evolve-design 与 deepseek-flash，真实设计和候选各一次。skill、puctDesign、puctStarted 及 puct*.json* 来自该次运行。204 没有重新生成实验。冷启动 203 后选择旧任务，使用「节点实验 v8」进入溯源，切到节点 02 时左侧变为 v7，右侧仍显示 v8。见 cap02.png。
2. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」上传 204。见 upload.png 和 step.png。安装文件核对 243 项，两个子插件由宿主启用。宿主 MCP 的 engine_status 实查三个引擎就绪，见 versions.txt。升级动作后首次直接检查还未出现该会话的状态文件，原会话内点击操作后读回。已核验的树、版本 SHA、实验等字段与先前相同。只复核了这个会话，不能据此断定所有未打开会话均能恢复。
3. 在 1559 和 1100 像素宽度下，节点 02 显示 v7 OpenEvolve 的 mae，节点 03 显示 v8 PUCT 的 max_abs_error。手动选 v6 后换节点仍显示 v6，再点节点实验恢复联动。切到无实验的节点 01 回到研究树。见 capFixed02、capFixed03、capFixed1100、capHistory、capResume、empty。probes.jsonl 为操作时采样，含过渡状态，截图记录稳定后的内容。
4. 点「关联图谱」从 v8 到节点 03 再返回 v8。图谱保留 58 个节点、111 条关系。两个读图区域宽度 774、681，文档宽度分别与其相等。见 live.jsonl、narrow、hypothesis 和 back。这是读取和导航测试，未在 204 新增图谱记录。
5. Electron 内连续改变窗口宽度，内容区从 1100 到 1099 时面板收起，恢复宽度后点「节点实验 v8」重新打开。见 probes.jsonl 和 capReopen。与宿主 styles/breakpoints.ts 和 hooks/useResponsive.ts 的宽度判断一致。1099 是在测试显示器上强制调整得到，外框仍报 1100。固定宽度重连调试工具未复现，其他场合的收起原因未确定。
6. 在 WorkSwarm 点「复算包 v8」并下载 fromHost.sdresearch。在原版点「导入会话」选择此文件，导入为只读快照。在「产物」逐个下载四个复算文件。见 download、import、orig、products、evaluator 和 from-original。文件与包内对象逐字节一致。原实验持平，candidate.py 是保留的基线，包内未生成重复比较用的 replay.json。另一份模型候选来自当时的 puct.json。
7. 使用原版评分器在 bubblewrap 中重跑下载的评估器、基线、保留代码及原实验记录中的候选。两份不同代码的留出最大绝对误差同为 8.686972477852749e-15，符合运行记录。独立使用 75 位精度，240 个新相位与四种组合，每份程序 960 组，均按 n 次采样，最大误差同为 1.371367257468e-14。没有观察到优化收益。

## 复核

审阅代码后在支持 bubblewrap 的 Linux 环境中解压验收包。O 指向原版 44ce40808d3b6f1c2fe0cfec55db646154b2e407 源码根目录，独立计算使用 mpmath 1.3.0。422 个单元测试及打包检查仅为补充。未重测全新账号、跨平台安装和全功能回归。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" puct.json
python proof/compare_original.py "$O" tree194.json
python proof/numeric.py
```

# ScienceDiscovery 0.9.203　从研究树的一句话到实验和溯源

安装包 SHA-256 为 `e6d041152dfa56cff278f27d9d4913e2e180b80bfd5ee0a3937994aa4e13109d`。Linux 虚拟显示器，原版 WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Electron 开发版。扩展管理上传 ZIP，202 覆盖安装到 203，243 个成员与包一致，两个 manifest 在宿主中已启用。通过宿主直接查询 sdresearch 的 PUCT、OpenEvolve 和 Idea Tree 就绪情况，见 versions.txt。未修改宿主。

## 如何使用

在有研究树的主对话，输入 `/evolve-design` 选择「Evolve 实验设计」，在同一条消息写「验证节点 3：」并说明想测什么。也可直接发送「用 PUCT 验证当前节点」，此时使用当前分支选中的假设。请以自己的节点号为准。没有实验清单也能生成基线与评估器。使用已有项目时，仍可发送「验证节点 3：work/run.json」。设计、代码审阅、隔离试跑和预算确认都在主对话进行，确认前不会启动搜索。带有真实数据依赖的任务需另行提供材料。缺条件后使用「补充条件：…」时会复查树、节点及假设摘要。

## 实际桌面操作

- 使用 194 在真实会话中通过 Crossref 题录、两轮模型研究生成的树。共有 7 个节点，30 次既有模型请求。194 时的 tree194.json 随包提供，本次只恢复已有研究树。使用固定原版 [44ce4080 的 Idea Tree](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/vendor/idea_tree) 校验四个候选节点每个五个阶段的结果结构并重算加权评审分。节点 03 的 8.05 是模型评审分。
- 打开节点 02 对应的旧会话，点「如何验证节点」。发「请用 PUCT 验证节点 99，最多1次扩展。」只提示编号 1 到 7，未发出实验请求或改变记录。before.json 与 invalid.json 完全相同。
- 仍选中节点 02，在输入框选 evolve-design，发送下面一句话。见 skill、puctDesign、puctProbe、puctBudget 和 puctStarted。会话模型 deepseek-flash 返回绑定节点 03 的草案，承接其网格平移假设，没有提供清单。审阅后点「确认，继续」，两次基线试跑一致，无效候选被拒绝。点「核对预算」和「确认并启动」后，经 sdresearch.evolve_run 执行真实 PUCT，产生一份候选。共 1 次设计请求和 1 次候选生成请求。候选生成的输入保存在 puct-inputs.jsonl。

> 用 PUCT 验证节点 3：以 quad(n,k,delta) 按定义逐点采样周期梯形积分，对三组频率扫描不同相位，降低与理论值的最大绝对误差，候选必须实际采样、不得直接返回解析公式，最多1次扩展。

- 评分用 n=8、16 与 k=3、8 的四种组合，额外保留一组对照。候选改为 math.fsum，基线与候选复评最大绝对误差均为 1.199040866595169e-14，留出均为 8.686972477852749e-15。并列时保留基线，保存 v8。没有测出改进，不能把这次实验解释为证明一般情形。
- 点「已完成 · 查看结果」后在主对话发「节点 3」，点「节点实验 v8 → 关联图谱 → 实测 → 节点 03」回看假设和模型分，再沿实测关系回到 v8。见 board、node03、trace、graph、graphNode 和 graphBack 截图。切到节点 02 显示 v7，切回节点 03 显示 v8。测试工具重新连接时观察到右侧面板收起，重新打开后在同一次连接中往返成功，停留 9.5 秒仍打开。尚未确定收起原因。
- 独立查询 MCP memory_graph，图从 51 个节点、98 条关系到 58 个节点、111 条关系。新增的实测关系只有节点 03 到 v8。树的研究轮数和调用数不变，节点 02 保留 v4 到 v7，其他节点和历史版本不变。详情见 before、after、graphBefore、graphAfter。

## 独立复核

原版评分器复算每份程序的复评和留出值，结果与记录一致。另用 mpmath 1.3.0、75 位十进制精度逐点求和，使用 120 个新相位和四种组合。基线和候选均完成 480 组测试，每组都实际调用 n 次余弦，最大绝对误差同为 1.485147301246e-14，满足本节点 1e-12 的容差。这个核查只针对本题，自动生成的评估器本身未强制统计采样次数。

核对代码后，在支持 bubblewrap 的 Linux 环境解压验收包。O 为原版 ScienceDiscovery 44ce40808d3b6f1c2fe0cfec55db646154b2e407 源码根目录。复核命令如下。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/compare_original.py "$O" tree194.json
python proof/original.py "$O" puct.json
python proof/numeric.py
```

对应 check.log、compare.log、original.log 和 numeric.log。421 项单元测试、安装包与复算包自测仅为补充。本次未在原版 Desktop 重跑同题，未新建全树、验证 macOS、Windows 或全新账号。自然语言入口有语法边界，节点关联不等于证明假设。

# ScienceDiscovery 0.9.202　候选生成与评分分离

安装包 SHA-256 为 `f69f597d792dee2e3e189cd44d9d14719624b50ab63704d84a9e4867274a9c46`。在 Linux 虚拟显示器 WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Electron 开发版，「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 201 → 202。比对 243 个文件，只有两个成员 manifest 增加了宿主启用标记。调用宿主直连 sdresearch 核实三种引擎的版本与状态。未改动宿主。对照原版 [44ce4080 的 script_domain](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/script_domain.py)。原版在缺少模块说明时会把前 40 行脚本作为接口提示，上版的小角度实验因此暴露了参考实现。

## 在 WorkSwarm 里复现

1. 新任务问「用 PUCT 优化一个求和程序会自动运行吗？」。只返回说明，未建实验。见 help.png。测试转发器拒绝了 4 个非实验请求，未保存内容，不能推断宿主完全不发请求。
2. 新任务选 `/evolve-design`，输入「帮我用 PUCT 优化温度读数的平均值算法，用我尚未提供的真实测站记录检验计算误差，最多2次扩展。」会话模型返回缺少实验条件，未执行基线和搜索，见 skill、missing 截图和 missing.json。缺项说明有 300 字截断，末句可能不完整。
3. 在同一任务明确更改验证条件，发送「补充条件：取消对真实测站记录的要求，改为仅验证数值计算精度，明确标注数学测试。计算输入列表的均值 mean(xs)，每片构造不同的正负抵消浮点测试值，基线为逐项累加后除以长度，指标为相对精确均值的最大绝对误差，越低越好。」这一步重新生成草案。核对代码，点「确认，继续」隔离试跑，点「核对预算」和「确认并启动」。模型生成 1 份候选，PUCT 达到归一化目标，原始复评误差 8.881784197001253e-17。留出最大绝对误差 0.65 → 2.0724163126336256e-16。只验证数学用例，未评估真实气象记录。
4. 返回 201 的小角度任务，点「已完成 · 查看结果」。prior.json 和 upgraded.json 的已保存字段逐字节相同，旧版零分误差新增独立复核提示。点「选基线 → v1 · OpenEvolve → 选择候选 → #0 基线」，发送「改为2次扩展」，重新核对并启动。复用同一份基线与评估器，并非沿用旧的优选代码。两轮评估器、基线和草案 SHA-256 均相同。

## 分数与独立验证

新一轮 OpenEvolve 第 1 份候选用半角恒等式，第 2 份用补偿运算的泰勒级数。运行两次扩展后选中 #2。在同一评分脚本上，两个候选的留出最大相对误差分别约为 4.04e-16 和 2.17e-16，基线为 1。201 的候选复用了评分公式，显示的 0 只代表该评估器下的结果。新版仍保留原始记录，给出独立复核提示。

另用随机种子 41249，按 proof/check.py 连续抽取两组各 480 个新输入。分别用 120 位 Decimal 均值和至 30 次的泰勒展开作参照。均值的最大绝对误差从 0.0019834093483562703 降到 6.252728369793292e-15。相同的 480 个小角度上，直接相减基线为 0.904175476616767，201 优选为 1.9509093043107697e-16，202 优选为 1.0853553560807999e-16。独立复算使用了不同样本和精度，不应与原留出分数混作同一个指标，单轮比较不能证明普遍改进。

## 复核说明

- 两次设计和三次候选生成均使用真实 deepseek-flash，按类型保存 HTTP 响应状态及请求摘要。proof 下的两个 *-inputs.jsonl 记录了这两次实验中全部三条候选生成消息，仅包含受控数学任务，无令牌。核对这些消息可见目标、父程序、指标、方向，无自动生成的评估说明、参考函数、分片脚本或原始诊断。测试转发器另对特定评估代码标记做了发送前检查。denied.jsonl 是转发器拦下的非实验请求。
- 在支持 bubblewrap 的 Linux 上，审阅代码后运行下列命令。O 指向原版 44ce4080 的代码根目录。输出对照 check.log 和 original.log。原版评估器与分片规则重算了三份完整记录，分片复评和留出值逐一吻合。另有 418 项单元测试和安装包检查。
- 分离范围限于本插件自定义脚本模式的候选提示词。用户目标、基线或历史候选本身仍可能提及参考算法。评分脚本和候选在同一个隔离作业内，不能据此保证恶意程序无法窥探评分或推断用例。原版评分算法和历史分数未改动。未测 Windows、macOS 或全新安装，未在原版 Desktop 重做模型生成。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" prior.json puct.json open.json
```

# ScienceDiscovery 0.9.201　一句话触发 Evolve

安装包 SHA-256 为 `d07e4a071278e35c64163dcd65a99b653086e1851493099474d9e9bae4c96d87`。在 Linux 虚拟显示器的 WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753）Electron 开发版，通过「扩展 → 我的扩展 → 创建 → 上传文件创建」从 200 升级，未改宿主。共核对 243 个文件，两个成员 manifest 只增加宿主 enable 标记。启动自检由宿主 MCP 实际查询，三个引擎回报 0.9.201 可用。回到上一版的会话，两个实验版本可见，v2 导出的状态字段与升级前逐字节一致。见 previous.png、proof/prior.json 与 proof/upgraded.json。

## 新建任务，选技能说一句话

在输入框输入 `/evolve-design`，点击「Evolve 实验设计」，在同一条消息写下这句需求。不要先发技能，也不用另起「自动设计实验」或准备 JSON。

> 帮我优化浮点数求和，尽量降低大数相互抵消时的绝对误差，最多2次扩展。

- menu、chip、first 截图记录选择技能、发送和返回草案。插件先核对宿主技能归属，把同版 evolve-design 适配技能正文和任务送给会话模型，由插件调用设计服务。没有另外依赖模型自行调用 skill_tool。真实 deepseek-flash 生成 sum_floats 基线、评估器、输入域和 max_abs_error 指标。此时没有执行代码。
- 先检查代码，再点「确认，继续」。在 bwrap 中两次基线试跑得到 0.033328281924544706，无效候选被拒绝。点「核对预算」，确认最多两次扩展，再点「确认并启动」。见 probe、budget、started。搜索由宿主直连 sdresearch 运行。结束点「已完成 · 查看结果」，见 puctBoard。
- PUCT 实测留出最大绝对误差从 0.0279965336828097 降至 1.8237462321574194e-13。两次候选只有说明不同，都用 math.fsum。选 #1，达到预算停止。另用 Decimal、480 个新样本复算，误差从 0.06738139702230084 降至 2.2395160812621606e-13。

## 新建任务，直接指定算法

没有选技能或模式，也没有准备文件。直接发送下面整句，见 sentence 与 openFirst。

> 请用 OpenEvolve 优化小角度下 1-cos(x) 的计算，尽量降低相对误差，最多2次扩展。

明确要求优化时，插件识别该指令并检查宿主已启用同版技能，进入同一套草案流程。这是有条件的意图匹配，不能保证任意表达都会自动触发。普通一次性代码问题可照常提问。模型选定绝对角度 1e-8 至 1e-2、限制 math 导入，指标为截断至 1 的最大相对误差。按上述三步核对，见 openProbe、openBudget、openStarted 和 openBoard。原始 1-math.cos(x) 留出误差为 1，首个候选达到评估器目标后停止，实际只生成一次。候选采用与评估器同样的八次泰勒表达式，测得 0 只能说明两者在这些输入上一致。独立的 120 位 Decimal、展开至 30 次、480 个新角度上，未截断的最大相对误差从 0.9813635516238156 降至 2.0565181278574661e-16。

## 复核与边界

原版基准为 [ScienceDiscovery 44ce4080 的 evolve-design](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/skills/evolve-design/SKILL.md)。本次实际运行插件，使用该源码的评估器和分片规则逐项独立复算，未在原版桌面重复两条模型搜索。此前的 200 验收有原版桌面导入和下载记录。插件沿用原生对话和技能管理，适配技能与原文存在差异。未指定算法时先给出默认算法，用户可在确认前调整。生成的程序始终要审批，不能把一句话当成授权执行代码。依赖真实数据或设备时仍须提供条件。此次没有验证全新账号、macOS、Windows 或所有自然语言表达。

验收包中保留 2 次设计与 3 次候选生成的请求摘要、HTTP 状态及结果快照。临时转发仅允许本次测试消息，不含令牌。检查脚本验证草案、技能摘要、模型请求计数、优选源码与成果的一致性。使用已审阅代码，在支持 bubblewrap 的 Linux 上，O 指向固定原版源码根目录，运行以下命令。输出分别对照 check.log 和 original.log。归档自测与 415 项单元测试仅作补充。

```sh
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$O" puct.json open.json
```

# ScienceDiscovery 0.9.200　停止原因与跨端复算

安装包 SHA-256 为 `f2b0d85419b5153d440ddca78d3f0b2192054a959d38781b10f56f82c21d6089`。Linux 下在 WorkSwarm 0.2.11.beta1（6ea54cfa）Electron 中从 199 升级至 200，未改宿主。原版 SD 固定为 44ce40808d3b6f1c2fe0cfec55db646154b2e407，使用 Chromium 加载原版 Desktop 开发渲染器和真实后端。未验证 macOS 或 Windows 打包版。

1. 在 199 主对话发送「程序演进实验」，再发「自动设计实验」加浮点求和目标，限定候选仅导入 math，使用精确分数参照和抵消对照组。检查 proposal、review、probe 和 budget 截图。模型生成草案，逐步确认，两次基线试跑后启动 PUCT。此项使用专门前缀，不代表自然语言直接选技能已通过。
2. 200 升级安装后，restored、query 截图与原始记录对应。选择 v1 的基线 #0，改用 OpenEvolve，设两次扩展，重新确认并启动。共三次 deepseek-flash 请求，包含设计和两次搜索各一条。两次都在首个候选后收到 target_reward，归一化舍入至 1，原始门控误差约 1.39e-17，留出 MAE 从 4.25 降至 2.7755575615628914e-17，均未达到数学上的零。200 在对话及看板解释提前停止。
3. 在成果溯源下载 v2 的 .sdresearch。原版导入会话后从只读快照下载 5 个对象，见 orig 系列和 download.log。原版模型仅测连通性。新建 WorkSwarm 任务放入下载的两份程序、评估器与 replay.json，发送 Evolve：--algorithm openevolve work/replay.json 并逐步确认。零模型请求复核所选候选，结果一致。没有重新生成搜索过程。
4. 验收包解压后在 Linux Python 3.12、可用的 bubblewrap 与原版源码环境中执行以下命令。另用 Decimal 比较 480 个新样例，MAE 从 4.419755660280408 降至 1.1990408665951691e-15，不能据此推断任意输入都正确。导入规则只检查静态语法。

```sh
sha256sum -c SHA256SUMS
python proof/bundle.py
python proof/check.py
python proof/original.py "$O" puct.json open.json replay.json
```

O 为原版源码根目录。对应 download.log、check.log 和 original.log。

# ScienceDiscovery 0.9.199　程序导入规则、拒绝原因和复算

安装包 SHA-256 为 `af1833596d5ad311959bcb55912cb2438c82814881c5a79e439c69894e485a22`。在 Linux 虚拟显示器中运行 [WorkSwarm 0.2.11.beta1 桌面](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753)，从扩展管理页覆盖安装 197 → 198 → 199。使用宿主会话和直连 sdresearch 服务，未改宿主。用[原版 SD 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve) 的评估器和分片规则复算。新增导入检查是插件自己的能力。

## 如何使用

在 custom_script 清单中加上 `"allowedImports": ["math"]`。第一步检查「静态检查 · 仅允许导入 math」，核对代码、评估程序和预算，在主会话确认启动。空数组禁止显式导入，省略字段沿用旧行为。自然语言目标本身无法保证强制执行。检查适用于基线和候选，不限制评估器。按顶层模块名静态检查显式导入，并拒绝相对导入和若干常见动态导入写法。不能检测所有动态加载，仍需执行隔离。这个字段没有对数据集模式和测试套件模式开放。

## 实测经过

- 197 中真实模型的两个候选都被计分，其中一份用了目标未允许的 itertools。保留 proof/prior.json 和两份原始源码，核对 SHA-256。新清单加入导入规则，先提交违规候选，后提交合规候选。此次为同源码重放，项目候选不调用模型，模型生成草案能否准确提取限制尚未实测。
- 在「扩展 → 我的扩展 → 创建 → 上传文件创建」安装。核对 243 个包内文件。198 首次执行 PUCT 已排除违规候选，看板只报未计分数量。199 重新打开同一结果，在未改动原实验记录的前提下显示被拒文件名和原因。见 oldBoard.png、restored.png、installed*.txt、versions*.txt。
- 把 proof/quad 下的实验文件放入任务 work 目录，主对话发「实验清单：work/imports198.json」。实点「确认，继续」「核对预算」「确认并启动」「已完成 · 查看结果」。再发 `/evolve-design --algorithm openevolve 实验清单：work/imports198.json`，同样逐步确认。见 puct 和 open 开头的四组界面截图。二者各尝试 2 次，只有一份新候选计分。PUCT 的优选编号为 1，OpenEvolve 为 2。源码 SHA-256 均以 5321a73c2880 开头。被排除的 candidate198_2.py 摘要以 9e3c46b1996f 开头。复评平均绝对误差约 2.59e-15，留出测试从 3.8721317490499896 降至 2.55351295663786e-15。两个引擎都走宿主直连，无额外模型调用。
- 另开任务只提交 work/invalid199.json。基线通过，唯一候选违规，结果为 failed，无新成果。随后在同一会话提交正确清单，重新核对并确认，使用不同 runId，产生首版成果。见 failureReason.png、retryBoard.png、proof/failed.json 和 proof/retry.json。没有把失败结果当作实验成功。

## 独立校验

在已解压验收目录运行 `sha256sum -c SHA256SUMS` 和 `python proof/check.py`。核对项目文件、候选摘要、宿主通道、工具记录、拒绝原因与实际优选。使用 Linux bubblewrap 隔离执行已核对的程序，独立追加 648 个单谐波测试，优选最大绝对误差约 1.51e-14。域外频率 2N 仍会混叠，不能据此推断任意频率均适用。再用含原版依赖的 Python 执行 `python proof/original.py /本机/ScienceDiscovery源码目录 initial.json puct.json open.json retry.json`，复评和留出分片原始指标均逐项一致。见 check.log 与 original.log。

410 项单测通过，另做了包级检查及程序复算检查。未在本轮验证 macOS、Windows、无缓存首装、全量功能或原版桌面同题端到端。仍有宿主菜单、专家名重复及原生输入框位置等差距。

# ScienceDiscovery 0.9.197 首装、输入框与换会话恢复

[WorkSwarm Desktop 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的 Linux Electron 源码环境，使用虚拟显示器、真实桌面文件选择器和宿主扩展管理页。安装包 SHA-256 为 `e6eaad888728a87b8909de3e3615dd60808336d753920635c23c7dc20a505881`。没有改宿主。原版对照图取自此前 [SD Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 实测，见 original.png。

## 空白用户目录

1. 使用现有系统和宿主运行环境，另建无配置、无用户 pip 缓存、无 SD 私有环境的空白 HOME。跳过新手指引，在「扩展 → 我的扩展 → 创建 → 上传文件创建」选择本包。见 before.txt、cleanReady.png、upload.png、installed.png。核对包内 243 个文件，两份成员清单由宿主增加启用标志，见 installed.txt。
2. 从点击确定到自检通过约 21 秒。以 0.5 秒间隔读取本地状态，见 start.txt、stages.txt，时间取整。成功导入后依赖仍在安装。无需重启。宿主网关直调 sdresearch.engine_status 返回 PUCT、OpenEvolve、Idea Tree 均为 0.9.197 和 ready。sdsources 自检 40 个工具，sdliterature 自检 5 个。后者实际通过 doi_lookup 查到 Nelson 题录。见 versions.txt、lookup.txt 和 lookup.py。自检数字并不意味着逐项执行了全部工具。
3. 主机新装 16 个技能，沿用 skill-creator。九个专家模板中六个已安装，方案筛选、材料构想评议、研究洞察汇总在「专家 → 我的专家」可按需安装，见 resources.txt、myExperts.png。
4. 等自检通过，首次回「任务」新建页。在输入框依次键入 `/idea`、`/evolve-design` 并选择。均得到预期技能标签，见 blank.png、idea.png、ideaSelected.png、evolve.png、evolveSelected.png。未测试提前打开导致的缓存失效。若遇无匹配，可进「技能 → 我的技能」后返回再试。
5. 在未设置模型的环境中，即使选择程序演进实验只问「怎么用？」，宿主也会在消息派发前拦截，见 helpInput.png、needModel.png。先在「设置 → 模型」配置可用模型。这个账号没有实际提交模型实验。

## 已配置模型的升级用户目录

1. 同版本另一个桌面实例，新建任务询问「阶段」和「接续」，再发「科研帮助」，见 answer.png、help.png。由插件本地处理，普通聊天没有额外按钮。
2. 发送「查文献 doi：10.1145/800197.806036」，在「文献」点「记为证据」，见 paper.png、note.png、evidence.png。打开图谱后不刷新，主对话再发「查文献 doi：10.1145/359545.359563」。同一阅读器约 2.53 秒后观测到全图从 5 个节点和 6 条关系更新至 7 个节点和 12 条关系。见 beforeGraph.png、afterGraph.png、watch.txt。图中默认只画所选节点的相邻记录。两次均为真实 Crossref 题录，未获取全文。
3. 开启记忆的同一工作区中，发送「保存研究进度」，点「新建任务」发送「查看研究进度」，确认第一项的 DOI、版本和时间后发送「恢复研究 1」。见 save.png、list.png、restore.png。恢复后显示两版成果和一条已保存证据，未新启实验。打开文献页核对第一篇，切换到成果 v2 和溯源核对第二篇检索快照，见 restoredLibrary.png、restoredResults.png、provenance.png。

本轮没有向模型提交推理请求。另见同版主验收中的模型调用、PUCT 运行和独立复算。本轮未验证 macOS、Windows、离线首次安装、同一新账号全流程及跨机器恢复。原版设置菜单无法原样嵌入这个版本的宿主，宿主仍显示逆向工程、RSI 和部分重复的专家名称。

# ScienceDiscovery 0.9.197　主会话工具调用、跨任务隔离与历史结果

安装包 SHA-256 为 `e6eaad888728a87b8909de3e3615dd60808336d753920635c23c7dc20a505881`。环境为 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) Linux Electron 个人版，未改宿主，沿用主会话、默认模型和工具权限。参照 [原版 SD](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的实验服务和评分器。

## 操作入口

直接在输入框提问。查当前实验可发送「查看 Evolve 进度」，查询旧实验可说「请用 get_evolve_run 查询这次实验」，附原任务的 runId 或成果溯源中的实验编号。输入 `/idea` 选择研究树推理，输入 `/evolve-design` 选择实验设计。原版会话菜单和这版插件都没有旧插件的「阶段」「接续」按钮。已激活的研究保留输入区控件。跨会话继续需要先保存并显式恢复研究，单凭另一会话的 runId 不应读到结果。

## 验收路径

| 桌面操作 | 实际结果 | 证据 |
|---|---|---|
| 195，在任务 A 的研究树中让模型查询当前实验和树 | 模型实际调用 get_evolve_run 与 get_idea_research。返回 v7、7 个研究节点，答复后还贴出大卡 | latestFinal.png、One |
| 用 v4 的 jobId 查询旧结果 | 原工具摘要缺少并列和重复信息，回复下方出现无关 v7 卡 | past.png、Two |
| 195，新任务 B 查 A 的 runId 和本会话预算 | get_evolve_run 返回 not_found，预算中 active 也是 not_found | isolated.png、Three |
| B 工作区预置 proof/quad 三份文件，明确要求模型先查预算再用清单 work/alias194.json 创建 PUCT，扩展两次，等待确认 | get_evolve_budget、create_evolve_run 依次成功，获得新 runId，design、evaluated=0，显示确认卡 | created.png、Four |
| 桌面覆盖安装 196，回到 B 查询两个编号 | 本任务能读到同一份设计，另一任务仍为 not_found。没有自动启动 | installed196.png、isolation196.png、Five |
| 返回 A 再查 v4 | 196 已显示并列与重复，但回复仍带 v7 卡。原来研究树内部对普通追问也会附加快照提示 | past196.png、Six |
| 不重启，上传 197 再次查询 v4 | 恢复了选中候选与重复信息，回复后未出现研究卡。没有切换节点、改写实验或发布新成果 | upload197.png、installed197.png、past197.png、Seven |
| 返回 B，点「确认，继续」「核对预算」「确认并启动」 | 从第 1 步重新核对。沿用原 runId，在宿主 MCP 0.9.197 中运行 PUCT，生成并评估两份程序，发布 B 的 v1 | restoredB.png、probeB.png、budgetB.png、puctLive.png、puctBoard*.png、puctDone.png |
| B 再让模型分别按两个 runId 读取 | B 返回 done、v1 和真实留出误差，A 仍为 not_found。A 的 7 份成果和任务内容保持不变 | readback.png、boardB.png、Eight |

模型 deepseek-flash 在这组测试中没有返回 inactive_tool_context。模型按明确指定的工具名调用，不能据此推断所有自由表述均能自动选对工具。创建发生在 195，恢复查询覆盖 196 与 197，审批和实际搜索发生在 197。安装后 243 个文件逐项核验，两个成员清单仅增加宿主启用标记。三个引擎通过宿主自检。

197 对历史记录按实验编号、版本和评分规则摘要匹配。找不到对应原始记录就保留旧摘要。查询只对本次返回补充说明，不回写历史。只读研究树追问不再将当前研究卡挂到新答复。卡片在明确操作时仍然可用。未穷尽混合文件操作、其他工具和查询同时出现的场景。

## 数值与限制

B 的基线留出 MAE 为 3.8721317490499896，选中程序 #1 为 2.55351295663786e−15。两个候选的复评归一化得分并列，原始误差有差异。原版评分器在 Linux bubblewrap 复算，记录中的复评与留出读数一致。#2 的留出数值来自事后复算。每份程序另测 648 组周期函数输入，候选最大绝对偏差 1.52×10⁻¹⁴ 以内。与前一版同样，频率 2N 超出目标范围，出现积分真值 0、近似 2π 的反例。

**约束缺口**　测试清单文字限定内建函数和 math。#2 另导入了 itertools，评估器只核对数值，仍然给分。选中的 #1 只导入 math。check.py 对这三份源码补查直接导入并保留违规证据。这项事后检查不属于插件运行时的强制规则。硬性限制应在可信评估器中单独验证。未在 197 重跑 OpenEvolve、完整 Idea Tree，也未完成其他平台、全新机器和原版同题全流程测试。双引擎实测见 195 记录。

## 复算和证据

proof/events.jsonl 与 proof/latest.jsonl 分别保存 One–Seven 和 Eight 的请求摘要、工具调用号、参数子集和回复字段。测试转发服务只接受指定研究消息，过滤了两次不带工具和验证标记的辅助请求。8 轮共 25 次会话请求，另有 proof/puct-chat.jsonl 中 2 次生成，均返回 HTTP 200。服务测试完成后关闭。proof/before.json、after.json 与 final.json 保存精简快照。after 的 B 来自校验摘要后的插件恢复文件，A 来自会话状态。恢复时清除旧界面挂载和审批信息，设计对象整体摘要随之改变。405 项单测及归档、回放测试单独记录。

解压后先审阅代码，使用 Python 3.12、Linux bubblewrap 与固定提交的 SD 服务依赖。SD_ORIGINAL 指向该版源码目录。

```bash
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$SD_ORIGINAL" puct.json
```

# ScienceDiscovery 0.9.195　同一研究节点的双引擎实验与升级复核

[WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) Linux Electron 个人版，宿主未改动。[原版 SD](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 作为程序评分器和分片划分基准。安装包 SHA-256 为 `f1004d3b00816815816743a2075bd9b89179e451f18e4dd4e9078e35f7b810dc`。

## 怎样使用

1. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」选择插件 ZIP。升级前先导出重要成果。等科研笔记中后端自检完成，核对版本。初次安装需允许下载缺失依赖，宿主需要可用的模型。
2. 主对话输入 `/idea` 选择「研究树推理」，或直接发送 `研究树`。要独立设计实验，可在输入框输入 `/evolve-design`。原版会话菜单没有旧插件的「阶段」「接续」。单项任务可以直接提问，保存和跨会话恢复用「保存研究进度」「查看研究进度」「恢复研究 1」。
3. 本次在上一轮已完成的周期积分课题继续操作。已有 Crossref 题录 v1、研究树报告 v2 和 v3。发送 `节点 2`，核对假设。审阅验收包 proof/quad 下三份文件后放入任务 work 目录。发送 `验证节点 2：work/alias194.json`，默认 PUCT。要改算法，在确认前发送 `改用 OpenEvolve`。新研究树应以实际节点号为准。
4. 点「确认，继续」完成两次基线复评与无效程序检测。核对评估器后点「核对预算」「确认并启动」。本例每次两次扩展、一个工作器。看板跟踪进展，主会话发送 `查看 Evolve 进度` 读取当时结果。回到「节点 2」点「节点实验 v7」看溯源。看板的「图谱」搜索 `#2` 可查看历次实测，「Evolve」的历史实验可打开候选回放。

## 实测与改动

实验清单、基线和评估器由验收方准备，没有提供预设候选。模型输入包含函数接口、样本含义、目标和限制，未指定更新公式。研究问题是如何在周期积分中消除第 N 次谐波混叠。基线只使用 N 个等距点，候选可以额外使用 N 个中点，不能把误差改善解释为同等采样成本下的优势。评估目标为绝对积分误差的平均值（MAE），越小越好，归一化区间为 [0,10]。每次保留 4 个探索、4 个复评和 2 个独立测试分片。

| 安装版 | 引擎与成果 | deepseek-flash 调用 / 服务报告 token | 候选 #1 / #2 复评 MAE | 基线 / 选中程序留出 MAE |
|---|---|---|---|---|
| 0.9.194 | PUCT v4 | 2 / 4854 | 2.58864e−15 / 2.58864e−15 | 3.87213 / 2.55351e−15 |
| 0.9.194 | OpenEvolve v5 | 2 / 6693 | 2.58591e−15 / 2.55816e−15 | 3.87213 / 2.55351e−15 |
| 0.9.195 | PUCT v6 | 2 / 5999 | 2.58864e−15 / 2.55816e−15 | 3.87213 / 2.55351e−15 |
| 0.9.195 | OpenEvolve v7 | 2 / 5469 | 2.58864e−15 / 2.58591e−15 | 3.87213 / 2.55351e−15 |

四次工作均由桌面主会话确认，通过宿主 sdresearch MCP 执行。八次模型请求经测试转发服务返回 HTTP 200，均记录完成事件。转发服务已关闭，安装包使用宿主模型。两个引擎都选中 #1，归一化得分均为 0.9999999999999998。v4 第二份代码只改了文件开头的说明，不能算两种算法。其余实验的原始误差不同，归一化后精确同分。不能据此宣称 #1 原始误差更小，或其中一个引擎更优。

旧版查询只显示「复评分最高为 #1」，见 run194/query.png。195 的主会话、实验看板、历史列表和工具摘要会说明并列与选中项。新程序结果会注明重复正文数量，保留各次评分。只有完整记录中最高得分精确相同且选中项在其中才标记并列。不会改写历史消息、改变优选规则或重跑旧任务。升级后 v5 的查询和看板见 query195.png 和 history195.png，v4 重复提示见回放 replay4.png。新版真实运行验证了并列分支，重复正文的新摘要分支有回归测试，本次新生成的 v6、v7 未重复。

## 可复核证据

- run194/ 保存 194 的实验记录。根目录保存 195。上传、安装和引擎见 upload195.png、installedFinal.png、installed.txt、starting.txt、versions.txt。上传后短暂读到旧版服务，自检完成后 PUCT、OpenEvolve、Idea Tree 均为 195。243 个文件核对通过，宿主为两个成员清单加了启用标记。这台机器未重启。
- 设计和执行见 puct 与 openevolve 开头的 Design、Probe、Budget、Live、Board、Done、Query 截图。设计快照取自预算确认前，运行与完成快照绑定相同 runId。proof/*-chat.jsonl 记录模型请求摘要；proof/puct.json 和 proof/openevolve.json 保存代码和评分；*-summary.json 来自安装版的摘要函数，未用它冒充主模型工具调用。
- 升级前后实际对照 v1–v5、研究树、41 个图谱节点和 70 条关系，只有任务界面模式和图谱服务版本变化。v6、v7 完成后有 51 个节点、98 条关系。four.png 中同一假设连接 v4–v7。trace6.png、trace7.png、version7.png 展示新成果与工具调用。原研究树仍保留生成它的 194 版本。
- 原版脚本评分器在 Linux bubblewrap 中重跑所有源码，已记录的复评与测试读数逐项一致。original.log 中 #2 的留出读数属于事后独立复算，未参与搜索。另用 7 种网格、常数和频率 1 到 N 的正弦与余弦、3 个相位，每份源码复算 648 组。候选最大绝对误差小于 1.52×10⁻¹⁴。反例为频率 2N 的余弦，所有节点和中点值都是 1，真实积分为 0，程序给出 2π。验证适用于本例规定的频率范围。原版评分复算和独立网格测试都没有重新请求模型。
- 402 项单元测试和归档、回放测试是补充检查。尚未验证 macOS、Windows、全新机器冷装、长时并发及本题原版 Desktop 从头到尾的相同操作。主对话通过插件命令和按钮确认，本次没有测模型自主发起这四个实验。未复跑所有旧版功能。

解压验收包后，先审阅程序。使用 Python 3.12、Linux bubblewrap 和原版 SD 服务依赖，SD_ORIGINAL 为上述固定版 SD 源码根目录。

```bash
sha256sum -c SHA256SUMS
python proof/check.py
python proof/original.py "$SD_ORIGINAL" puct.json openevolve.json
cd run194
python proof/check.py
python proof/original.py "$SD_ORIGINAL" puct.json openevolve.json
```

# ScienceDiscovery 0.9.194　从文献到研究树，跟踪假设评审

安装包 SHA-256 为 `9c1e9510e6ed92c84b5717c55c64248e0ddecbc67950e14f2671211c42a028d5`。

## 从主对话开始

原版 [Desktop 会话菜单](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 提供「程序演进实验」「研究思路树」「专家」。旧插件的「阶段」用来选调研、实验设计、数据分析等任务，「接续」用来找回保存的研究。两个入口已从普通会话移除。对照原版留档 originalMenu.png 与本版 newTask.png、ideas.png、experiments.png。

- 只想查文献，直接发 `查文献 doi：10.1137/130932132`。
- 想提出并比较假设，输入 `/idea` 选「研究树推理」，或直接发 `研究树`。说明课题后点「启动研究」。在原会话发 `查看研究树进度` 看查询时的记录，在「看板 → 图谱」输入 `#5` 选择节点看动态评审。
- 要改进能测量的程序，输入 `/evolve-design` 选「Evolve 实验设计」。先确定指标、基线和验证方法，再确认预算和启动。
- 需要换会话时启用宿主记忆，先在原会话发 `保存研究进度`，再在新会话发 `查看研究进度`，按返回编号发 `恢复研究 1`。本轮只复核了同任务升级，跨会话记录见早期验收。

## 环境和范围

Linux Electron、WorkSwarm 0.2.11.beta1（6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753），原版 SD 固定 44ce40808d3b6f1c2fe0cfec55db646154b2e407。通过桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」从 193 热升级至 194，未改 WorkSwarm，未另起前端。见 upload194.png、installed194.png、installed.txt、versions.txt。安装目录核对 243 项，宿主 MCP 自检三引擎就绪。真实模型经测试用转发服务调用 deepseek-flash，日志保留请求摘要、状态和完成事件。工具及运行版本见报告和服务快照。测试转发服务已关闭，安装包使用宿主模型。

### 194 题录和动态评审

1. 新建任务，按上文查 DOI。文献页将 Trefethen 与 Weideman 的 2014 年论文记为证据，形成 v1。仅使用 Crossref 题录，未取全文。见 doiResult.png、paper.png、cited.png、proof/paper.json。run193/proof/doi.json 是之前独立调用 sdliterature 的核对记录。
2. 发送 `研究树`、`研究参数：快速 最小化 深度 4 节点 120`，登记 proof/first.json 中的周期积分问题。点击「启动研究」，暂停后点「继续研究」。首轮 13 次、次轮新增 17 次，30 次请求均 HTTP 200 并完成。研究树从 1 到 3 再到 7 个节点，报告 v2、v3 均保留题录，文献与根节点通过「研究材料」相连。图谱从 5/6 到 17/24 再到 28/42（节点/关系）。见 proof/*Graph.json、proof/tree-chat.jsonl、queried.png。
3. 第二轮在同一阅读器选择节点 05，保持打开。见 observedB01–04.png、proof/secondLive.jsonl，评审从 0/3 到 3/3 待汇总，再到模型评审分 8.35。录制第一轮时截图工具缩窄视口，面板收起，见 collapsed.png。重新打开后，第二轮固定 1560×983 裁取阅读器画面。未验证缩窄后自动恢复选中项。模型得分只描述假设的评审结果。原版模板、各评审权重、五阶段输出校验见 compare.log。
4. 独立计算 [0,2π) 上周期梯形积分。无平移时，(采样数 N, 频率 k) 为 (8,3)、(16,3)、(16,8) 的误差均小于 2×10⁻¹⁵，(8,8) 的误差为 2π。平移 π/16 后 (8,8) 读数接近零。节点 02/03 共复算 132 组，最大残差 1.52×10⁻¹⁴ 以内。节点 05/07 分别核对 10/126 组 60 位参考值，双精度偏差均在节点提出的界限内。故意重复端点、误用角度制、错设权重时，分别 110、108、42 组越界。见 check.log、precision.log。这些是独立脚本核验，未在 194 对这个课题执行 Evolve，也不能凭有限样本证明通用定理。

### 193 从假设到真实程序实验

以下证据在 run193/。已安装 193 新任务，快速、最小化、深度 4、节点上限 120，研究 17 个等距点对 exp(x) 在 [0,1] 上积分。两轮 13+17 次成功请求，7 个研究节点。见 params.png、firstDone.png、secondDone.png、tree.log。nativeRound.png 和 proof/native.json 来自先前原版 Desktop 实测，供对照参数与输出结构。

把经审核的 proof/quad 三个文件放到任务 work 目录。发送 `验证节点 2：work/node17.json`，依次确认设计、核对预算、确认并启动。指定改用复合辛普森公式，模型生成一次候选。见 design.png、budget.png、running.png、puctNode.png、traceActual.png。实际 PUCT 使用宿主 MCP，留出集两例 MAE 从 0.000940901761 降至 0.000000398118，独立验算 17 个求积权重和原版评分器回放均吻合。单独 exp(x) 的绝对误差比为 3841.54。实测 v3 关联节点 02，回查见 linkedOrigin.png。该任务指定了算法，不能证明自由搜索的泛化能力。

### 图谱恢复与限制

193 从溯源首次转到图谱出现加载失败（linkedGraph.png），重进后恢复（reopened.png），后续复测未重现，根因未确认。194 升级后逐项对照，先前任务 31 个节点、41 条关系相同，焦点不同。新版本仅对同一图谱数据脚本补试三次，延迟 350、1000、2500 毫秒。升级时科研服务重连另行处理。安装后的真实桌面上人为中止 0、1、4 次脚本请求，分别直接加载、自动恢复、停止后点「重试」恢复，最终均从宿主拿到 HTTP 200。见 proof/fail*.json、limit*.png。未替换响应内容。400 项单测、布局、重试及归档回放是补充测试。未验证 macOS、Windows、全新机器冷装、194 同版双引擎实跑和原版同题全流程。beta1 仍没有原版输入框内同位置的菜单扩展接口，任务激活后有下方状态控件。

## 复核证据包

在解压目录运行。使用 Python 3.12、mpmath 1.3.0 以及固定提交的 SD 服务依赖。SD_ORIGINAL 指向该提交的原版根目录。请先审阅代码，程序回放需要 Linux bubblewrap。

```bash
sha256sum -c SHA256SUMS
python proof/check.py
python proof/precision.py
python proof/compare_original.py "$SD_ORIGINAL" first.json second.json
cd run193
python proof/tree_check.py
python proof/run_check.py
python proof/original.py "$SD_ORIGINAL" puct.json
python proof/compare_original.py "$SD_ORIGINAL" native.json first.json second.json linked.json
```

# ScienceDiscovery 0.9.193 研究树节点与实验溯源

安装包 SHA-256 为 `d304420c82cc639d1cee8533f56c522780eb73fd16ecf0d7bd5b921e0dba497f`。测试环境为未修改的 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) Linux Electron 个人版。复用原主会话、默认模型 deepseek-flash、原生扩展页面和宿主 MCP。此次用 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的评估器与研究树校验器复核。

## 实际操作

1. 打开先前已跑完 2 轮、有 9 个节点和 32 次历史模型请求的积分课题。原报告为 v2。选节点 02，点「如何验证节点」，将 proof/quad 下三份文件放到当前工作区 work 目录，在主会话发 `验证节点 2：work/node17.json`。此处输入由验收脚本提供，算法改动由真实模型生成。核对清单后点「确认，继续」，确认两次基线复评和无效候选检测，再点「核对预算」「确认并启动」。192 用 PUCT 发布 v3。见 pick、design、probe、budget、running、done。
2. 发送 `节点 2` 返回。192 输入框仍写「研究成果 v2」，对应的是研究树报告，右边却写「实测 v3」，并且重复了如何切换节点的指令。见 node.png。
3. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 193，无需重启这台测试机上的宿主。复核已安装的 243 个文件，两个成员清单增加宿主启用标记。自检返回三个引擎均为 193，见 upload193、success193、installed193.txt 和 versions193.txt。安装后首次读取会话文件时尚未恢复，先回到任务打开溯源，再读取成功。核对节点、报告和关联信息未丢失，升级前后图谱均为 34 节点、45 条关系。
4. 在右侧点击节点 02 的「查看溯源」，进入 v3。输入框的同一位置显示「节点实验 v3」。换到没有实验的节点 03，点击「研究树报告 v2」打开研究报告。切回 02 后点击「节点实验 v3」仍打开正确代码。见 linked193、trace193、sibling、report、back。旧记录如果缺少可核对的实验版本，则显示摘要，不链接同号的其他结果。
5. 再发送同一验证指令，在第一步发送 `OpenEvolve`，再次核对基线和预算。193 运行后发布 v4。回到节点 02，可分别查看 v3 和 v4 的实测值与溯源，输入框只指向最新实验 v4。见 openDesign、openProbe、openBudget、openRun、openDone、two、firstVersion、latestVersion。选择「关联图谱」，在 v4 的实测关系点节点 02，再点 v3，能回到 PUCT 成果。全图 38 个节点、57 条关系。见 graph、graphNode、graphV3。

## 原假设与实验数据

节点 02 预测，在 [0,1] 取 17 个等距点，积分 exp(x) 时，复合辛普森法绝对误差小于 5e-7，梯形法绝对误差大于 5e-4，二者之比小于 0.001。对照精确积分 e−1，用 60 位十进制复算的误差分别是 1.45592847e-7、5.59300121e-4，比值 0.00026031256。三项均满足。模型加权分保持 7.875，与误差指标含义不同。

评估器使用 exp(a·x) 的多个参数，按探索、复评、留出分配 4/4/2 个分片。留出集包含 a=1 的原问题和另一个参数。表中 MAE 是平均绝对误差。两次设计均明确指定用复合辛普森 1/3 公式代替梯形法，每次只允许一次真实生成，不能据此比较多轮搜索能力。

| 安装版本 | 引擎 | 成果 | 服务报告 token | 留出基线 MAE | 留出优选 MAE |
|---|---|---|---:|---:|---:|
| 192 | PUCT | v3 | 1183 | 0.000940901761 | 3.98117890e-7 |
| 193 | OpenEvolve | v4 | 1224 | 0.000940901761 | 3.98117890e-7 |

两次都通过宿主直连 sdresearch，由 bwrap 隔离运行。每次向指定模型服务请求一次，均返回 HTTP 200。临时转发仅放行本题的一次请求，已关闭。模型给出不同源码但权重相同。节点 02 新增两条实测记录，研究材料同步增加记录。原 9 个节点的假设、评审和分值及既有版本指纹不变。

## 如何复核

解压 SD-0.9.193-audit.zip，先运行 `sha256sum -c SHA256SUMS`。审阅源码后，在 Linux、Python 3 和 bubblewrap 可用且支持用户命名空间的环境运行 `python proof/check.py`。脚本独立计算函数值和解析积分，并在隔离环境运行保存的程序，逐个检查 17 个单位向量的求积权重。核对实验编号、版本、工作区文件、原报告和图谱关系。

安装好原版依赖后，使用固定版本源码目录替换下方路径，执行以下命令。

```sh
python proof/original.py /path/to/ScienceDiscovery puct.json openevolve.json
python proof/compare_original.py /path/to/ScienceDiscovery prior.json first.json second.json
```

两种算法读数与独立复算相差均小于 1e-12。原版校验器核对了 4 个候选各 5 个环节。400 项自动化测试及归档检查通过。测试夹具仅用于回归，真实验收记录见 proof、check.log、original.log 和 compare.log。

本次覆盖升级前后的同一研究树。未在 193 重新生成整棵树或重新跑 PUCT，未在原版 Desktop 从头跑完同题，未测 macOS 和长时间后台恢复。

# ScienceDiscovery 0.9.192 在同一桌面端运行双引擎

沿用已测试图谱恢复的安装包，SHA-256 为 `7423dbf296395c6ec92da6d15fb49d296ded7365a66c8250e4043dfd73c810ac`。未改动 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753)，在 Linux Electron 个人版实际打开两个独立会话。复核已安装的 243 个文件，两份成员清单仅多了宿主启用标记。见 installed.txt、versions.txt。

## 从主对话启动

[原版 Desktop 44ce4080 的会话设置](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 有「程序演进实验」「研究思路树」和「专家」，见原先录制的 originalMenu.png。「阶段」「接续」是旧插件入口。需要单项工作时直接说「文献调研」等任务名。要跨会话继续，请开启宿主记忆，在旧会话发 `保存研究进度`，在同一工作区的新会话发 `查看研究进度`，核对编号后发 `恢复研究 1`（替换编号）。不需要在实验前额外设置阶段或恢复进度。

1. 在新任务发 `科研帮助`，看示例。把 proof/quad 下三份输入原样放进每个任务的 work 目录。这次由验收脚本在工作区放入文件。
2. 各发送一次 `Evolve：--algorithm puct work/experiment.json` 或 `Evolve：--algorithm openevolve work/experiment.json`。核对目标、基线、评估器，点「确认，继续」。两次基线复评 MAE 为 0.00485586794，无效候选被拒绝。
3. 点「核对预算」，在主对话点「确认并启动」。仅给每个任务两次生成机会，使用 deepseek-flash。宿主直连 sdresearch，任务在 bwrap 中执行。临时转发限本题和指定模型，记录请求摘要和服务响应状态，不保存凭据。
4. 运行期间和完成后分别发送 `查看 Evolve 进度`。回复有查询时间，右侧看板从等待模型到 1/2、再到完成。打开「成果 → 溯源」，核对 v1、评分规则和工具调用。OpenEvolve 点 × 退出，再查询完成记录，未重新进入或运行，保存的实验字段逐项相同。见各算法的 design、probe、budget、start、live、board、complete、result、version、trace 和 after-exit 截图。
5. 在另一新任务询问旧按钮的含义，在输入框键入 `/idea` 或 `/evolve-design` 后选中相应技能，再附加「怎么用？」发送，均只显示说明。见 old-controls、slash-tree、slash-experiment 和 all-help。普通会话没有「阶段」「接续」行。仍有界面差距，beta1 的公开扩展接口没有原版同位置的会话设置弹窗，活动实验在输入框下方显示状态。

## 实测与独立复算

九点等距求积，使用指数、余弦、有理式、多项式四类函数的解析积分计算平均绝对误差（MAE）。按 4/4/2 分片分配探索、复评和测试。测试集上梯形基线为 0.00784848421。每个任务的两次真实生成请求均返回 HTTP 200，程序实际运行。临时转发已关闭。

| 算法 | 服务报告 token | 候选 1 复评 MAE | 候选 2 复评 MAE | 优选留出 MAE | 成果源码 SHA-256 前 12 位 |
|---|---:|---:|---:|---:|---|
| PUCT | 10,068 | 1.15880244e-5 | 1.84391705e-6 | 3.56209201e-6 | 36c063c35f66 |
| OpenEvolve | 15,767 | 1.15880244e-5 | 1.84391705e-6 | 3.56209201e-6 | 158034626d26 |

两个实验的运行编号、请求摘要、源码哈希不同。两者都选出第 2 个候选，数值权重相同。模型给出的公式名称和文字限制没有自动核验。此题不能证明一种算法更强，也不证明所有项目均可运行。

解压 SD-0.9.192-evolve.zip，在 Linux 上先执行 `sha256sum -c SHA256SUMS`，再执行 `python proof/compare.py`。审阅 proof 中的程序后，在具备 bubblewrap 和用户命名空间的环境运行 `python proof/replay.py`。该脚本独立生成数值样本，检查复评及已报告的留出误差、源码和版本记录。使用安装了原版依赖的 Python，再执行 `python proof/original.py /path/to/ScienceDiscovery puct.json openevolve.json`，路径指向原版 44ce4080。两种复算和已保存的读数相差均小于 1e-12。原版脚本额外计算了未胜出候选的留出误差，仅用于复核。

本次使用原版评估器复算。原版桌面端同题的先前记录仅到第一处确认，双引擎全流程对照仍有缺口。本次未重复测试 macOS、全新无缓存安装、运行时中断或跨会话恢复。

# ScienceDiscovery 0.9.192 热升级与图谱恢复

安装包 SHA-256 为 `7423dbf296395c6ec92da6d15fb49d296ded7365a66c8250e4043dfd73c810ac`。实测环境为 Linux 个人版 Electron、[WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753)。未修改宿主。研究来自 188 和 189 已完成的积分课题，使用 [原版 Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的研究树校验器复核历史成果。

## 失败与修复

原图谱在升级切换科研服务时偶发初次读取失败。190、191 两个内部版本分别尝试在渲染回调和打开面板流程中启动后台任务。190 需手动刷新，191 后台读取会话状态时出现 ExtensionFailure，见 failed190、failed191 和 proof/retry.log。宿主事件总线会阻止处理器重入，已结束的事件也不应继续持有会话操作。两个内部版本未通过验收。

192 在打开阅读器的当前事件中进行有上限的重试，不保留后台操作句柄。首次读取失败后，按 1、2、4、8 秒间隔最多追加四次，切换阅读内容或分支后停止。每次都重新读当前状态。其他渲染路径和重试用尽后提供「刷新图谱」。不提交实验、不替用户重新开启已停用的服务。

## 真实桌面记录

1. 保持原研究图谱已打开，通过「扩展 → 我的扩展 → 创建 → 上传文件创建」将测试版 191 覆盖为 192。宿主启用两个成员，复核 243 个文件。宿主管理的科研 MCP 对 PUCT、OpenEvolve 和研究树报告版本 192 且就绪。见 beforeUpgrade、upload192、installed192、installed.txt、versions.txt。
2. 回到任务，未点击刷新。宿主日志记录首次检查失败，1 秒后自动重试。界面从加载状态进入 26 个节点、32 条关系的图谱。proof/upgrade.json 中的时间相对返回任务后开始观察的时刻，不代表整个安装耗时。见 upgradeOK、restored。主对话发送「查看研究树进度」显示 2/2 轮、4 个已评分候选、累计 32 次请求和成果 v2。历史请求均来自此前的真实模型运行，192 没有新增模型请求。见 result192、afterQuery。
3. 打开节点 09，筛选「假设」，搜索 `#9`，滚动正文至 85 像素。主对话添加上一版独立复算的积分误差比作为待核实证据。图谱自动更新至 27 个节点、33 条关系，选中项、搜索和滚动位置不变。原有节点与关系逐条核对均保留。比较 proof/before.json 和 after.json，研究内容、评审、v2 成果与工具记录导出逐字节相同。见 node9、beforeNote、afterNote。
4. 从「科研笔记 → 工具与资源」点击「检查图谱」。实测 sdresearch 0.9.192 宿主直连。点击「关闭图谱」确认界面提示已暂停，再启用并检查，仍为 27 个节点、33 条关系。见 probe192、disabled192、back192、afterReenable。此操作只切换插件的图谱开关，没有解绑宿主连接器。

## 复核范围

解压验收包后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`，可用标准库核对图谱、研究摘要、评审分和积分误差。原版依赖可用时运行 `python3 proof/compare_original.py /path/to/ScienceDiscovery after.json`。历史评审分是模型判断。数值积分由单独脚本计算。399 项单元测试通过，archive.log 和 replay.log 属于离线回归。尚未实测长期停服下四次重试耗尽、停用宿主 MCP 后再恢复、macOS 及团队账号。此版本的 PUCT 和 OpenEvolve 仅为连接自检，没有重跑完整工作流。

# ScienceDiscovery 0.9.189 图谱刷新与跨版本续跑

安装包 SHA-256 为 `77adc1594b2885bcde4edb7c4b34d0585d52fb276d529bfb7620fc16555048a8`。在 Linux Electron 个人版 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的「扩展 → 我的扩展 → 创建 → 上传文件创建」从 188 升级。原版对照为 [ScienceDiscovery Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407)，此前图谱对照见 J1–J7。本次用原版研究树校验器检查真实数据。未改宿主。

## 问题与改动

在 188 的实测中，更新时图谱内嵌页面被替换，读者可能丢失选择。189 使用宿主会话专属资源，每次只更新图谱数据。页面内通过稳定的节点标识找回最新记录，保留搜索和返回历史。不会把会话正文写进 URL，也不要求宿主给予同源权限。当前节点被移除或切换范围时回到新起点。关闭图谱后不持久化临时搜索词。

## 桌面操作和证据

1. 升级并核对 243 个文件。两个成员清单含宿主增加的启用标记。通过宿主管理的 sdresearch 检查三个引擎均为 189。见 upload189、installed189、installed.txt、versions.txt。升级时原先打开的面板一度提示无法获取图谱，重新点击「看板 → 图谱」后恢复。未查明是加载顺序还是连接切换，不能据此宣称热升级无中断。
2. 在上一版的五点辛普森课题，打开第 9 个节点，选择「假设」，搜索 `#9`，向下滚动正文。在主对话发送「添加证据：对区间 [0,1] 的 x² 用五点复合辛普森公式，权重为 (1,4,2,4,1)/12。有理数独立复算结果 1/3，绝对误差为零。」图谱从 19 个节点 20 条关系变为 20 个节点 21 条关系。仍选中 09，正文滚动 49 像素。见 before、after。
3. 点返回，保持主列表滚动到 474 像素，补充第二条证据。图谱更新到 21 个节点 22 条关系，位置不变。见 return、startScroll、endScroll 和 proof/saved.json。手工笔记按待核实材料登记，不计作独立引用。
4. 切换到上一版已退出研究树的 exp(x) 任务，发「查看研究树进度」仍显示第一轮、成果 v1，未自动启动。发送「研究树」，点「看板 → 图谱」。搜索框为空，未继承上一会话的历史。对比 proof/study.json 和 restored.json，升级前后导出的第一轮数据一致。见 afterSwitch、reactivated、fresh。
5. 点击第 2 个假设，筛选「假设」，搜索 `#2`，向下滚动正文。点击「继续研究」，随后在主对话查询进度。图谱从 13 个节点 14 条关系变到 19 个节点 20 条关系。选择、筛选、搜索和正文位置（70 像素）均保留，内嵌页面的 performance.timeOrigin 未变。见 beforeRun、started、during、afterQuery、review、completed。图谱计入模型、成果、评审等关系，节点数与研究树本身不同。

6. 第二轮实际调用 deepseek-flash 19 次，19 次 HTTP 200，加上 188 的 13 次共 32 次。两轮使用同一研究 ID。完成后保存 v2，研究树有 9 个节点和 4 个已评分候选，图谱有 26 个节点、32 条关系。第一轮两项评审分 7.875、8.425 保持不变，新增两项为 7.65、7.15。点返回后搜索 #9，可读到新评审和相关记录。见 backAfter、newNode、final189。复算结果见 validation.txt，固定 17 点下梯形法与辛普森法的绝对误差比约为 3841.5357，不能据此推广到其他函数或所有模型建议。

## 复核方法和边界

验收包中，proof 下各状态文件由实际页面读取。origin 是内嵌页面的 performance.timeOrigin，scroll 是主区域滚动距离，article 是节点正文滚动距离，单位均为像素。每个状态配同名截图。为避免公开宿主的临时访问地址，图谱截图只包含阅读区域。proof/interim.json 等图数据来自宿主管理的 memory_graph。模型请求通过本地限定课题的转发器访问真实模型服务，日志只含模型、状态、序号、时间和请求摘要。complete 后出现的 client_gone 表示连接结束。

解压验收包执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。装有原版依赖时可再运行 `python3 proof/compare_original.py /path/to/ScienceDiscovery study.json continued.json`。原版校验器检查设计、三个评审和综合评分结构。评审分是模型判断。数值积分另外使用 60 位十进制和双精度复算，不将模型评分当作误差。

393 项单元测试通过。单独的浏览器布局回归覆盖 774×882 亮色、360×620 与 960×600 深色，含选中节点被删除、更新分数、切换范围。layout.txt、archive.log 和 replay.log 均是辅助检查。还没有在 macOS、极窄宿主窗口、大图分页或连接长期中断后完成相同的实机验收。本版只实跑了研究树，PUCT 和 OpenEvolve 为连接自检。本轮未重测全新安装及其他全量流程。

# ScienceDiscovery 0.9.188 主对话查询研究树与实时图谱

安装包 SHA-256 为 `466598f9018dac08d23be5a067869e11e5b851255d700c2294ea1194b0e459de`。从未修改的 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 启动 Linux Electron 个人版，在「扩展 → 我的扩展 → 创建 → 上传文件创建」从 187 升级。242 个文件复核通过，两个成员清单含宿主写入的启用标记。自检通过，宿主管理的 sdresearch 返回三个引擎的 188 就绪状态。见 upload188、installed188、installed.txt、versions.txt。

## 入口与原版对照

[原版 Desktop 会话菜单](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 提供程序演进和研究树入口。「阶段」「接续」是旧插件的任务切换、恢复进度入口。普通会话已去掉该行，用输入框内的斜杠技能或直接发送任务名。beta1 未开放原版同位置的自定义设置菜单。新增的查询指令是插件提供的便捷操作。

- 发送 `研究树`、`研究参数：快速 最小化 深度 4 节点 120`，再发「只登记课题。固定 17 个等距采样点，在区间 [0,1] 比较复合梯形法与辛普森法对 exp(x) 的积分绝对误差。要求给出能独立复算的假设，无需检索。」发送 `查看研究树进度` 仍为待启动。见 params、topic、pending。
- 点击「启动研究」，查询看到提出假设。点「看板 → 图谱」，保持打开，依次看到等待首批假设、4 节点 3 关系、已评审 3/3，最终为 13 节点 14 关系。图谱含成果、工具等信息。研究树本身有根和两个候选，共 3 节点。见 live188、graphStart、firstUpdate、assessed、finished。
- 第 9 次请求时问「刚才的研究进展如何」，完成一轮后发「查看研究树进度」，点 × 退出后再发同一句。三次查询前后分别对比插件研究状态的 SHA-256 与模型请求计数，均未变化。退出后保持普通聊天，新建任务查询提示当前分支没有研究树。见 checkLive、final188、checkExited、isolated。回复标有查询时间，不会在旧消息里自动改写进度。跨会话查保存列表仍用 `查看研究进度`。
- 第一轮 13 次 deepseek-flash 请求，均为真实 HTTP 200。两个候选的五个阶段经原版校验器核对，加权评审为 7.875 和 8.425。原版对照沿用 162 的实际运行结果 nativeRound 和 native.json。本轮重跑原版校验器，见 proof/compare.txt。模型评审分和数学误差是两类数据。独立用 60 位十进制重算，再用双精度交叉检查，梯形绝对误差约 5.59300121×10⁻⁴，辛普森约 1.45592847×10⁻⁷，前者为后者约 3841.5357 倍。

## 模型失败和恢复

在新建任务里登记「区间 [0,1] 的 x² 函数积分使用五点复合辛普森公式能否精确？请给出可独立检验的假设。无需检索。」将本地测试转发器设为拒绝模式，点「启动研究」，等待 HTTP 403。主对话查询明确显示鉴权失败，成果数为零。恢复转发后在同一任务点「启动研究」，发送 `Idea Tree 状态`，验证返回运行中。见 refused、error、retrying、retryBoard、retryGraph。拒绝仅用于故障测试，恢复后的请求原样转发到模型服务，日志只记摘要、耗时和状态。complete 后的 client_gone 表示连接已关闭。

恢复后 19 次请求均返回 HTTP 200，9 个树节点中有两个候选，分别为 8.125 和 8.155 分。第 1 轮已保存 v1，处于暂停，见 retryLive 和 recovered。五点辛普森公式对 x² 的积分用有理数独立复算得到 1/3，误差为零。两次研究的任务 ID 不同。只验证了这两个题目的指定计算，未把模型评语当成已证实的结论。

## 复核与范围

新建普通任务后在输入框键入 `/idea` 和 `/evolve-design`，各自只匹配 1 个技能，名称为「研究树推理」「Evolve 实验设计」，见 idea188、evolve188、ordinary。原版对照截图 originalMenu 来自 180 的实测。第二次研究图谱自动刷新时，取图操作曾因内嵌页面被替换而失去引用，重新获取后显示正常。刷新期间是否能保留全部选择、缩放和滚动状态仍需复查。

解压验收包后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。前者验证文件，后者使用标准库检查两次请求、评审分、成果摘要、图谱关系和独立计算。安装原版依赖后可执行 `python3 proof/compare_original.py /path/to/ScienceDiscovery native.json study.json second.json`。392 项单元测试通过。archive.log、replay.log 只作离线回归记录。

本次覆盖 Linux 个人版的升级和上述真实操作。未在 188 重测 macOS、全新安装、长时间断线、同一会话多分支并发、跨会话保存恢复、完整 Evolve、文献或专用预览流程。自检只说明服务可访问。各版本实测范围见对照表。

# ScienceDiscovery 0.9.187 进度查询与故障恢复

安装包 SHA-256 为 `76e6fe5d1b9ae3339a579dfb5ad6cea68b13ddd32d56e19d9ed363cff6c9733b`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的 Linux Electron 个人版，未修改宿主。对照 [原版 evolve-design](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/skills/evolve-design/SKILL.md) 规定的人工检查点、启动后实时进展和事后查询。原版窗口操作沿用上次记录，本轮未重跑原版主对话。

## 用户入口与修复

1. 冷启动 185，打开已有的九点积分任务。主对话历史回复仍写「尚未运行」，下方却能查看结果，见 before.png。宿主扩展支持插槽刷新，没有找到改写已发聊天正文的公开接口。
2. 通过扩展页先后上传 186 和 187。比对两次安装的 242 个文件，查询宿主 MCP 的 PUCT、OpenEvolve、研究树状态和版本。见 installed.txt、versions.txt 和 proof/v186。升级恢复时，如未检测到当前版本的宿主状态文件，截图旁的状态摘要标为 saved=false，不能用它判断历史成果是否存在。见 restored187.png 中从旧任务读取的历史成绩。
3. 新清单回复只确认已读取目标并说明如何验证。输入框下的 Evolve 按钮显示「验证中」「运行中」「已完成」「失败」或「已取消」，可进入对应看板。主对话发送 `查看 Evolve 进度` 查询本会话当前分支的实验记录。激活 Evolve 时也可用 `实验进度` 或 `刚才搜索的进展如何`。187 的新查询显示时分秒，历史答复是查询当时的记录。按钮和右侧看板显示最新状态。旧消息保留原文。

## 失败、取消和退出

在 186 使用上一版从原版 Desktop 导回的积分清单。输入 `Evolve：--algorithm puct work/replay.json`，试跑并停在第 3 步，发送「刚才搜索的进展如何」。查询没有替代确认。向隔离任务中的候选文件末尾加一行注释，再点「确认并启动」。插件拦截已变化的文件，显示已评估 0 / 1，成果为 0。恢复原始内容并点击「重新验证」后进入第 1 步。经再次批准，实测优选留出 MAE 为 0.000003562092，评分卡和代码摘要与 185 一致。见 queryPending、changed、queryFailed、retry、result、verified 截图。

退出后用完整命令查到旧成果，模式仍为 off，未弹出实验卡片。全新会话同样查询没有返回另一任务的成绩。启动 OpenEvolve 设计后在第 1 步取消，状态为已取消，未发布版本。见 exit、explicit、empty、queryCancelled、cancelBoard。预算确认前、失败、取消及完成时，分别比对查询前后的实验对象摘要与版本数，未发生变化。

## 长任务进度

使用 UCI Auto MPG 的 398 行数据，按原版分片记录划分 258 行训练、40 行探索、80 行复评和 20 行留出。六个单变量最小二乘方案与均值基线对比。主对话提交 work/run.json，在隔离环境核验两次基线及无效候选，核对预算并确认启动。实验通过 sdresearch 调用计算环境，使用项目中的实际 Python 候选，无模型请求。见 proof/source.md 中的数据授权与处理说明。

- 186 的 OpenEvolve 在 0/6 和 2/6 时查询，自动推进到 4/6 并完成。见 liveQuestion、liveSnapshot、more、late、dataResult。读取状态和截图间可能继续推进。历史答复仍显示早先的「运行中」，因此 187 为新答复标明查询时间。
- 187 的 PUCT 在验证环境和已测 2/6 时分别于主对话查询，批准预算仍需手动操作。见 query187、afterCheck187、budget187、live187 和 final187。

两次均按复评集选中第 4 项车重方案，复评 MAE 3.451808，留出 MAE 从 6.081163 降至 2.961004。事后独立计算发现排量方案的留出误差为 2.897749，但它在复评集上为 4.076517，不能用留出集反向挑选优胜者。测试比较的是相同项目候选的执行、记录与选优，不代表搜索引擎性能相同。

## 复核及限制

解压验收包执行 `python3 proof/check.py`，只用标准库核对状态与摘要，按原始数据和分片独立计算全部回归误差，不执行导出的候选代码。checks.txt 是运行结果。proof/originalCheck.txt 是积分程序用原版脚本评分器重算的结果。391 个自动化测试通过。archive.log 和 replay.log 仅为离线回归。

本轮未调用模型生成新代码。此前模型实验见 185 的记录。失败重试和取消在 186 实测，187 核验了升级、历史结果读取、验证中、运行中与完成状态。当前分支隔离有自动化测试，仍需在同一候选版本完整复测分支切换、断线、模型超时、全新安装与 macOS。查询反映插件已记录进度，不代替 MCP 进程健康检查。

# ScienceDiscovery 0.9.185 通用程序实验与跨端复算

安装包 SHA-256 为 `f0192e6ae4a71fba95533695345d3df886c176bf336594a92c18b53cb377f9c8`。宿主为未修改的 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) Linux Electron 个人版，使用两个独立任务验证 184 的真实模型生成，覆盖安装 185 后验证既有成果导出和第三个任务的本地复算。

## 原版 Desktop 对照

运行 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) Desktop 前端、API、Evolve 与记忆服务。使用 Chromium、官方 native 执行器和 deepseek-flash。会话设置选「程序演进实验」，保留人工确认，在 PUCT 任务中提供与插件相同的九点积分目标、梯形基线和评估器。点「填入输入框」后发送。原版读取 evolve-design 技能和脚本协议，期间多次压缩上下文，约三分钟才出现首个确认点，界面显示 377.8K tok。确认点列出度量、冻结项和起点，按 MAE 越低越好，得分为将 1 − MAE / 0.02 截在 [0,1]。见 origMenu、origInput、origLast、origConfirmed1 截图及 proof/goal.txt。

原版主对话本次止于第一个确认点，未继续付费生成。原版的 22 次模型请求含辅助任务，不能直接跟插件的候选请求数比较。以下原版评分器的复算只验证相同代码的分数。完整原版桌面同题搜索对比仍未通过。

## 在插件中设计并跑实验

在 184 的两个主会话先发「科研帮助」建立任务，分别将 proof/quad 的三份文件放到任务 work 目录，发送 `Evolve：--algorithm puct work/experiment.json` 或 `Evolve：--algorithm openevolve work/experiment.json`。由主会话确认目标，点「确认，继续」实测两次基线并检测无效候选，再点「核对预算」和「确认并启动」。bwrap 隔离运行 Python，宿主 MCP 直连 sdresearch，模型通过限于本次任务的临时转发连接真实服务，记录请求摘要及状态。转发已关闭。见 puctMid、openMid、puctResult、openResult、source 截图及 proof 中的实验 JSON 和请求日志。

| 184 引擎 | 真实生成次数 | 服务报告 token | 候选 1 复评 MAE | 候选 2 复评 MAE | 优选留出 MAE |
|---|---:|---:|---:|---:|---:|
| PUCT | 2 | 11510 | 1.15880244e-5 | 1.84391705e-6 | 3.56209201e-6 |
| OpenEvolve | 2 | 6399 | 1.15880244e-5 | 1.84391705e-6 | 3.56209201e-6 |

基线复评为 0.00485586794，留出为 0.00784848421。两次均选 #2，代码哈希不同，化简后各点权重相同。四类函数、10 个分片，4 个探索、4 个复评、2 个留出。该结果仅说明此积分样本上的误差变化。不能据此比较两种算法的优劣。评分器检查误差、返回值和可执行性，文字中的额外约束没有逐项自动判定。

## 185 改动与实测

1. 184 的「成果 → 附源码复算 v1」导出可导入原版，但只读会话只显示「主问题」，原版可下载四份实验文件，缺少重跑清单。见 imported、origFile 和 proof/roundtrip。下载工具首次保存了空文件，改用实际 Chromium 上下文的下载目录重新获取并逐字节验证。
2. 在扩展页上传 185 ZIP。比对 242 个文件，宿主启用了两份成员清单。PUCT、OpenEvolve、研究树均返回 185 就绪。再次打开同一份 184 成果，导出页显示算法、指标、版本、短编号和复算步骤。已有课题名称保留。见 upload185、ready185、newExport 和 versions.txt。
3. 原版「导入会话」打开 proof/ScienceDiscovery.sdresearch。只读会话题名为「OpenEvolve · mae · v1 · c113d123」。工作区打开并下载基线、优选、评估器、run.json 和新增的 replay.json，五份文件逐字节匹配包内对象。见 import185、replay185 和 proof/import185。
4. 在新的 WorkSwarm 任务中，将下载的 baseline.py、candidate.py、evaluate.py 和 replay.json 放入 work，发送 `Evolve：--algorithm openevolve work/replay.json`。核对目标和预算后明确启动。185 通过宿主直连执行一次项目候选对照，零模型调用。原始 #2 在复算任务中是唯一候选 #1。两次实验编号不同，基线、优选代码、评分规则与留出 MAE 均一致。见 againProbe、againBudget、reproduced 和 proof/reproduced.json。

只有来源核对通过、代码有差异且满足输入限制的脚本实验才附复算清单。普通导出不主动读取项目评估器。清单重评基线与优选，不重演搜索过程。会话自动设计草案的清单路径、本版全新安装、模型重新生成、macOS 与升级中断仍需分别实测。普通任务标题由宿主决定，主对话的历史「尚未运行」文案在完成后仍保留，最新进度以右侧看板为准。

## 验收包复核

- `python3 proof/check.py` 校验两个研究包清单、实际下载文件、评分卡与跨任务结果，不执行候选代码。
- 审阅脚本后在带 bubblewrap 的 Linux 执行 `python3 proof/replay.py`。独立计算解析积分并逐项复核四个候选和两份基线，见 proof/independent.txt。
- 使用已安装原版计算依赖的环境运行 `python3 proof/original.py 原版源码根目录 puct.json openevolve.json reproduced.json`。使用原版分片与脚本评分器复核三个任务，见 proof/rescored.txt。
- 389 项单元测试通过。archive.log 和 replay.log 属于离线回归，桌面证据另列。

# ScienceDiscovery 0.9.184 输入框、升级恢复与本地实验验收

安装包 SHA-256 为 `6a2e107d3b667f2bba64fbd1ec184cd8156b48b245c2d91713ee020360401548`。使用未修改的 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) Linux Electron 个人版测试配置。原版基准为 [Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop)，沿用 180 运行原版前端并连接本地 API 的截图 originalMenu.png。

## 在输入框找功能

原版会话设置菜单有「程序演进实验」「研究思路树」和「专家」。旧插件的「阶段」供选择调研、设计、分析等单项任务，「接续」供换会话恢复研究。原版菜单没有这两个按钮。普通聊天已去掉这排入口，输入 `科研帮助` 可看例子。在本次升级环境输入 `/idea` 选「研究树推理」，或输入 `/evolve-design` 选「Evolve 实验设计」。任务激活后仍有少量控件显示在框下。菜单、帮助及空闲时的实际界面见 menu184.png、help184.png。

## 误启动与恢复

- 181 在新会话选取 Evolve 技能并输入「继续」，生成了目标为「继续」的无效实验。已有任务中同样操作会把消息交给模型，本次关闭测试模型连接时遇到连接错误。见 newchip181.png、oldError.png 和 proof 中的 newchips、oldchips。宿主对技能名与正文可直接拼接，技能元数据并非每次都有。
- 184 的新会话分别选择研究树和 Evolve 后输入「继续」，均给出使用说明，未保存课题或实验。已有实验在预算页重复此操作，仍是第 3 步，成果为 0。明确点击「确认并启动」才执行。见 treeChip184.png、new184.png、chip184.png 及 proof/chips184.json。
- 中间版本 182 的预算页升级至 183，恢复原实验并明确说明要从第 1 步重新核对。恢复副本不继承批准和试跑结果。重新试跑后与 181 保存的第 2 步记录一致，预算页与升级前一致。见 budget182.png、restore183.png、rechecked183.png、chip183.png。恢复时宿主记录暂空，核对后才写回。
- 在 183 的另一会话把待确认的 OpenEvolve 切换到研究树，点 ×，再发送「程序演进实验」。标识和第 3 步均保留，明确批准后生成 v1。见 openBudget183、switch183、exit183、resume183、open183 五张截图。通过扩展页上传 184 后仍能打开 183 的历史结果，见 upgraded184.png。中间版本记录只证明对应的升级路径。

## 真实实验与复算

在两个新任务发送 `Evolve：--algorithm puct 优化无损压缩，本地搜索 6 次扩展，要求逐字节还原。 样本：license.txt`，第二次把 puct 替换为 openevolve。测试脚本在试跑前向各任务目录复制同一份 11,356 字节的公开许可证。主对话依次点击「确认，继续」「核对预算」「确认并启动」。右侧看板和数据见 puct184.png、openevolve184.png 与 proof 中两个 184run.json。两次均通过宿主直连的 sdresearch 0.9.184 完成，无模型请求，无降级。

183 两种算法给出了相同的固定候选序列。184 本地搜索在 zlib、bz2、lzma 和三种可逆预处理范围内，根据引擎选中的父节点与先前复评字节数决定下一组参数。第 3 次扩展首次分叉，PUCT 选基线并尝试 zlib 差分，OpenEvolve 选 2 号节点并尝试 lzma 差分。

| 184 引擎 | 六次扩展的父节点 | 复评字节数，首项为基线 | 独立测试 |
|---|---|---|---|
| PUCT | 0、0、0、0、0、0 | 2526、2667、3012、3320、3016、3639、3238 | 保留基线，1443 字节 |
| OpenEvolve | 0、0、2、0、2、3 | 2526、2667、3012、3628、3320、3604、3639 | 保留基线，1443 字节 |

样本按字节位置切成八份，中间四份共 5678 字节用于复评，末两份共 2839 字节用于独立测试。两次均无改善。解压验收包后运行 `python3 proof/check.py`，仅用标准库校验输入和候选代码摘要，按已记录父节点重算参数、复评字节数、得分和胜者的留出集结果，每块均逐字节比对。脚本不重演引擎的父节点选择。checks.txt 为运行输出。

## 范围

installed.txt 核对了 242 个包内文件。versions.txt 记录宿主 MCP 连接与就绪情况。387 项自动化测试、archive.log 和 replay.log 仅作补充。本轮没有验证通用模型生成代码、真实模型研究树扩展、全新安装、运行中升级、macOS 或全功能回归。研究树就绪和技能说明不代表节点实验已通过。

# ScienceDiscovery 0.9.181 输入框帮助和普通聊天

安装包 SHA-256 为 `d07c50262250eefaf72086ff492253f685f19482ed4ecdaf105828c4d83b6bba`。在 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的 Linux Electron 个人版测试配置中操作。没有修改宿主。原版菜单对照沿用 180 的 [Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 实测截图 originalMenu.png。

## 选择哪个入口

原版「会话设置」提供程序演进实验、研究思路树和专家选择。「阶段」和「接续」是插件旧版入口，已从普通聊天移除。前者用来选择单项任务，后者用来把保存的研究带到同一工作区的新会话。

- 想先弄清一个问题有哪些可能的解释，在输入框键入 `/idea`，从宿主技能列表选研究树。
- 有基线和评分方法，要实际比较不同方案，在输入框键入 `/evolve-design`，选实验设计。
- 选中后再写「怎么用？」会显示说明，已有实验进度不变。只选技能直接发送会进入对应模式并显示引导。普通会话发送「科研帮助」可查看其他用法。
- 换会话要先开启宿主记忆。原会话发送「保存研究进度」，同工作区的新会话发送「查看研究进度」，核对编号后发送「恢复研究 1」，把 1 换成实际编号。恢复不会自动开跑。本次未重跑跨会话实验。

## 实测记录

| 操作 | 实际结果 | 证据 |
|---|---|---|
| 180 新任务，选 Evolve 设计技能后输入「怎么用？」 | 模型连接未启用，仍在请求结束前弹出了 PUCT 第一步。现场读取设计目标为「怎么用？」 | ask180.png、wrong180.png |
| 扩展管理上传 181 覆盖安装，无重启 | 逐项核对 242 个文件。两个子清单由宿主写入启用标志。三个算法的宿主直连自检返回 181 | upload181.png、ready181.png、installed.txt、versions.txt |
| 新任务重复同样的提问，再问旧按钮的来历 | 仅本地说明，无实验卡片，无新增研究状态文件 | help181.png、oldbuttons181.png |
| 发「程序演进实验」，按说明给出原稿和改写约束 | 首次只进入模式，提交原稿后才创建设计。第一步未授权试跑 | design181.png、pending181.png |
| 同一会话选研究树并输入「怎么用？」 | 显示研究树说明。原实验目标、第一步、状态及工具栏保持相同 | inDesign181.png、proof/pending181.json、proof/inDesign181.json |
| 点 Evolve 旁的 ×，询问彩虹成因，再发「继续」 | deepseek-flash 两次流式回答都围绕彩虹。模式保持关闭，原实验第一步未变，成果仍为 0 | exit181.png、chat181.png、followup181.png |
| 新任务选研究树再问「怎么用？」。阅读说明后发「研究树」并登记课题，然后点 × | 帮助本身未建立课题。登记后显示启动按钮，未运行。退出后无科研控件，已登记的课题保留 | tree181.png、registered181.png、exitTree181.png |

第一次「继续」碰到本地测试转发器的两请求上限，因为首轮还发了一次非流式请求。见 relayLimit181.png。为第二轮单独计数，重发「继续」成功。两个回合各一次流式和一次非流式请求，四次上游响应均为 HTTP 200。日志只含事件、状态和请求摘要。完成后的 client_gone 为客户端断开记录。转发器已关闭。

解压后运行 `python3 proof/check.py` 可核对采集的状态摘要和请求日志。382 项自动化测试通过。该脚本不会重发请求。此轮没有批准或运行科学实验，也没有复验 macOS、清洁安装或所有自然语言说法。帮助仅匹配独立的简短用法问题，避免误拦「怎么用梯形法计算误差」这类研究问题。宿主仍没有与原版完全相同的输入框设置菜单。

# ScienceDiscovery 0.9.180 会话入口和结构预览

系统插件 ZIP 的 SHA-256 为 `cc3160d49a11c56b0c06d31f62d11dc8cb5e2af3af0869ee350a6245b8367aea`。测试使用 [WorkSwarm 0.2.11.beta1 标签源码](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 的 Linux Electron 个人模式，Debian 13、Xvfb、SwiftShader。没有修改宿主。对照使用 [原版 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 的 Desktop 源码在 Chromium 跑前端并连接本地原版 API，未验证原版打包后的 macOS 窗口。原版跳过 Hyperbot 配置，本轮不发模型请求。

## 输入框里怎么选

| 想做什么 | 原版 Desktop | 插件入口 |
|---|---|---|
| 先拆问题，比较不同思路 | 会话设置 → 研究思路树 | 输入 `/idea`，在技能列表选中研究树，再描述课题。实测升级环境显示「研究树推理」 |
| 有可以运行的程序和评分方法，准备比较改动 | 会话设置 → 程序演进实验 | 输入 `/evolve-design`，在技能列表选中实验设计，再说明目标、工作区文件和指标。实测显示「Evolve 实验设计」 |
| 只做调研、设计或分析 | 首页快捷任务 | 可直接描述需求。旧版「阶段」菜单已移至科研笔记中的「更多任务」 |
| 换到另一条会话继续 | 原版没有名为「接续」的同级入口 | 开启宿主记忆，在原任务发送 `保存研究进度`。同工作区的新任务中发 `查看研究进度`，核对后按编号恢复。恢复不会主动运行实验 |

本轮重测菜单和两项斜杠匹配，见 originalMenu.png、idea180.png、evolve180.png。保存和恢复操作的实测见此前 147、176 版记录。本版没有接管宿主的会话设置菜单。

## 复现、安装和验收

1. 在 0.9.178 新建无项目任务，发送「科研帮助」。将公开文件放进该任务的 outputs 目录。在主对话发送 `预览文件：outputs/1UBQ.pdb`，点「用 SD 预览」。旧版在文件存在时仍报未绑定工作区。CIF 也会复现，见 noPdb178.png 和 noWorkspace178.png。
2. 通过「扩展 → 我的扩展 → 创建 → 上传文件创建」依次安装中间版 179 和交付版 180，见 upload180.png 和 ready180.png。未重启。核对安装目录的 242 个文件，两个子清单由宿主设置启用。实查宿主 MCP，PUCT、OpenEvolve、研究树均返回版本 0.9.180 和就绪，见 installed.txt、versions.txt。就绪检查并不代表本轮做了实验。
3. 在原会话中重新发上述命令并点击预览。PDB 显示 660 个原子，放大、拖动旋转并滚轮缩放后视角改变。选择缺少原子坐标的 broken.pdb 会报告无法读取，不残留旧图。再打开 1UBQ.pdb 成功。相同结构的 1UBQ.mmcif 显示 660 个原子，没有被识别成晶体。见 originalGLPdb.png、pdb180.png、wide180.png、turned180.png、broken180.png、reopen180.png 和 mmcif180.png。
4. 在同一任务发送 `预览文件：outputs/1011031.cif`。旧的快速预览只显示两个输入位点。现在识别出分数坐标后在支持 WebGL 的阅读器中直接打开原版 Mol* 晶胞视图。关闭后显示两个输入位点，点「查看晶胞」可重开。见 originalGLCif.png、crystal180.png、sites180.png。原版计数标签写 192 原子。插件将含义标为展开位置，可重合。原版首次以无 WebGL 的 Chromium 打开时画布不可用，改用 SwiftShader 后通过。插件的兼容画布仅展示输入位点，本轮未复验禁用 WebGL。
5. 新任务中预览同一相对路径，报告找不到文件，见 isolated180.png。发送上一任务的绝对路径时只提示使用相对路径。回原任务可再读 mmCIF。没有测试多人和团队部署。
6. 这次修复针对无项目阅读器事件没有当前目录的情况。已登记的会话目录、目录标记、宿主文件列表和访问状态必须匹配，读取前后复核绑定。仍拒绝链接、越界路径和模糊的同名引用。并未让宿主「产物」标签接管新格式，仍要使用「用 SD 预览」。工作区结构文件上限为 4,000,000 字节。

## 数据与复算

- [RCSB 1UBQ](https://www.rcsb.org/structure/1UBQ) 的 PDB 和 mmCIF，引用 DOI 10.1016/0022-2836(87)90679-6。随包文件供复查展示和记录数。
- [COD 1011031](https://www.crystallography.net/cod/1011031.html) 的 SiC 结构，来源为 [Gemmi 测试数据中的公开副本](https://raw.githubusercontent.com/project-gemmi/gemmi/master/tests/1011031.cif)。原文 DOI 10.1021/ja02245a001。原版上传时文件名为 data.cif，字节相同。
- 解压验收包后运行 `python3 proof/check.py`。脚本校验三个文件摘要，统计两种 1UBQ 文件的坐标记录，并按该 SiC 文件中的 96 个对称操作展开两个输入位点，共 192 个位置。按晶胞平移归一并去重后得到 8 个不同位置。此计算只针对所附样本。见 checks.txt。
- 380 项自动化测试通过。archive.log 和 replay.log 只记录单独的归档和回放测试。本次没有复测全套模型实验、冷启动、跨设备迁移或所有科学格式。
- 同一 ZIP 的独立浏览器测试在无窗口 Chromium 软件渲染下，初始 12 秒及 45 秒等待曾超时。带窗口的 Chromium 使用 SwiftShader 跑完 PDB 开关、晶胞自动打开、关闭重开和切回 PDB，见 proof/molstar.log。此测试只核验归档里的阅读器，未替代上述 Electron 操作。软件渲染下打开和关闭可能延迟数秒至数十秒，仍需性能测试。

# ScienceDiscovery 0.9.178 图谱导航与自动刷新

安装包 SHA-256 为 `1be495952fa76c66a02ad828868cd5b7f390b155f5f606b3bd91a71149abae36`。Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14，使用 [WorkSwarm 0.2.11.beta1 源码](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式，未修改宿主。本轮使用上次按原版 44ce4080 对照的两轮研究，不再向模型提交题目。

## 复现

- 在 177 的已恢复会话打开「看板 → 图谱」。两次往返扩展列表再回到任务，普通点击都正常，见 proof/baseline.json。旧版图谱页面高度 1243，实际阅读器高度 882，滚动后返回按钮会离开可见区域。见 oldBottom.png 和 oldReturn.png。
- 分别截取可见阅读器和整个图谱正文，两种方式各两次。旧版两次截取全高正文均记录到窗口尺寸变化，其中一次阅读器被卸载，另一次保留。见 proof/before.log 和 proof/capture.json。这表明截图操作能触发相同症状，不能认定升级本身导致面板收起。
- 宿主 [布局阈值](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/styles/breakpoints.ts#L16-L39) 为 72 + 512 + 4 + 512，共 1100 像素。[窗口变窄时](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/hooks/useResponsive.ts#L89-L113) 宿主可临时收起面板。178 使用桌面窗口的 Chromium 视口验证，1100 可见、1099 收起、恢复到 1559 后仍收起，点「看板 → 图谱」恢复。见 proof/boundary.json、proof/resize.json。未改变宿主这项行为。

## 桌面验收

1. 保留打开过的页签，在「扩展 → 我的扩展 → 创建 → 上传文件创建」导入 178。返回任务点击「图谱」，首次打开成功。核对 242 个文件，三种研究引擎均宿主直连 178。见 upload178.png、ready178.png、first178.png、installed.txt、versions.txt。
2. 图谱内容区单独滚动，标题栏、搜索框和返回按钮保留在上方。重复做三组可见区域和整个正文截图，六次均无窗口缩放或阅读器卸载。见 proof/after.log、proof/newcapture.json。极矮窗口（高度不超过 300）允许整体滚动。
3. 滚到底部点「节点 07」再点返回，该节点顶端屏幕坐标在前后均为 574.42。选择「假设」，输入「节点 07」，唯一命中。点选查看评审再返回，筛选条件和搜索结果保留。点「起点」清空筛选，输入「#5」命中节点 05。同一项目中不同研究可有相同号。见 bottom178.png、back178.png、filter178.png、detail178.png。
4. 图谱保持打开，在主对话发送「添加证据：独立复算的误差比 3841.5357 落在节点 07 预测区间 3830 到 3850 之间，仅核对此项。」随后发送「撤回证据 2」。界面自动从 27 个节点 33 条关系变为 28 个节点 34 条关系，再回到 27 和 33。见 added178.png、undo178.png。通过 sdresearch 实查图谱，撤回后与添加前完全一致。与上轮 26 个节点相比，多出 1 条再次跨会话恢复时的会话来源记录。新增证据只属于分支，没有写成历史模型输入。
5. 解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。另可在插件源码目录运行 `python tests/check_memory_navigation.py ScienceDiscovery-0.9.178.zip /path/to/proof/graph.json`。此项为辅助回归，使用 Chromium 和 Playwright 检查三组宽度与亮暗主题。377 项自动测试通过。

本轮没有重复原版桌面同题对跑，未测 macOS、Windows、177 之前跨多版升级和 178 首装。未在 178 重跑研究引擎，保留的成果来自此前真实模型 30 次成功请求。未验收自动更新后保留手动筛选，大图分页也仍需实测。

# ScienceDiscovery 0.9.177 研究树续跑与图谱

安装包 SHA-256 为 `fd936b8d8755feaa3ebd33b8858a25e077d7e1eded35356df010b3c247714224`。环境为 Linux Debian 13、Electron 43.7.6、Xvfb、Python 3.12.14，使用 [WorkSwarm 0.2.11.beta1 标签源码](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753)，个人模式。全程从宿主桌面上传系统插件，未改宿主。下文数字对应实际执行的不同版本。

## 操作顺序

1. 在 174 的主对话发送「研究树」，再发「研究参数：快速 最小化 深度 4 节点 120」。发送「只登记课题。固定 17 个等距采样点，在区间 [0,1] 比较复合梯形法与辛普森法对 exp(x) 的积分绝对误差。要求给出能独立复算的假设，无需检索。」点「启动研究 → 看板 → 图谱」。图谱保持打开时，从等待首批假设变成 4 节点 3 关系，第一轮完成后变为 13 节点 14 关系。见 start、params、target、board、opened、firstUpdate、finished 截图。
2. 本地执行 proof/integrate.py，单独发送「添加证据：」加上复算结果，再发送「保存研究进度」。添加记录没有改变已有第一轮结果。见 saved.png 和 proof/memory.json。
3. 用扩展管理升级到 175，在新会话发送「查看研究进度」，核对标题后发送「恢复研究 1」。初版新增假设概览。恢复内容正确，但输入框没有续跑入口。直接发「继续研究」后，模型另建了分支。已手动暂停该分支，未作为成果。proof/failed175.jsonl 另记这次失败的 6 次模型请求，包括最后一次客户端中断。未用失败会话覆盖原进度。
4. 桌面升级至 176，重新从新会话恢复第 1 步的进度。「继续研究」按钮已出现。发送「继续研究」，插件将明确指令直接交给原研究引擎，校验当前分支和研究版本。见 recover176、next176、expanded176、completeGraph176 和 completeBoard176。单分支、同一研究 ID，沿用原来 3 个节点。第二轮增加 4 个节点，累计 7 个。v2.previous 等于第一轮正文 SHA-256，首轮各阶段内容未改。图谱保持打开，从 15 节点 16 关系，经过 19 节点 20 关系，到 26 节点 32 关系。再次发送「保存研究进度」。
5. 升级至 177，三个引擎的宿主直连均返回 177，核对 242 个文件。升级后首次从保留的面板切到图谱时面板消失，重新点「看板 → 图谱」恢复，原因未定位。方向和假设按实际父子关系显示，编号同看板。逐个点击 01、02、04、05、03、06、07，再点返回。图谱前后节点键及关系一致。见 top177、bottom177、node05 及 visits.txt。另开一个任务再恢复 v2，两个版本和完整研究均保留，无额外模型请求。见 recover177、board177、proof/freshRestore.json。

## 模型与独立复核

- 成功路径使用 deepseek-flash，174 第一轮 13 次，176 第二轮 17 次，均为真实服务 HTTP 200。统计来自仅限本地、限模型、限题目和请求数的转发器，按原响应转发。记录只包含状态和摘要，不含密钥。client_gone 可出现在 complete 后，表示连接关闭。失败尝试另计，三次流程合计发出 36 次模型请求。177 验收的是升级、阅读器和再次恢复，未在 177 从零重跑两轮。
- 原版对照沿用 162 验收时运行 [ScienceDiscovery Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的第一轮结果 native.json 及 nativeRound.png。原版参数和模板权重相同。本批用该原版校验器验证四个假设各自的设计、三项评审、综合评估，独立按 40%、35%、25% 加权。节点 02、03、05、07 分别为 7.7、8.3、8.45、7.9。这些是模型评审分。原版自己的首轮为 8.0、8.825，不要求不同生成内容分数相等。没有原版第二轮同题实测。
- 独立用 60 位十进制求和，再用双精度交叉核对。梯形法误差约 5.59300121×10⁻⁴，辛普森法约 1.45592847×10⁻⁷，前者约为后者 3841.5357 倍。模型评审中有一项粗估约 5×10⁻³，不能当作实测。上述数值只适用于此题，未验证第二轮所有衍生主张，未将外部复算冒充节点实验。
- 解压后在目录运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。另可在装好原版依赖后执行 `python3 proof/compare_original.py /path/to/ScienceDiscovery native.json study.json completed.json`。377 项自动测试通过。archive.log、replay.log 为辅助测试，未计为真实桌面实验。
- 仍未验收 macOS、Windows、全新安装 177、跨升级进行中的长任务、全部技能与专家、超大图谱。本轮未重跑 PUCT 和 OpenEvolve。宿主原生输入框没有原版 SD 的同款会话设置弹窗。

# ScienceDiscovery 0.9.174 全新账号首装与技能菜单补测

本次补测在热升级验收后进行。两次使用同一 ZIP，校验值见 installed.txt。测试环境为 Linux 上运行 WorkSwarm 0.2.11.beta1 标签源码的 Electron 桌面。新建空用户目录，系统和宿主 Python 依赖沿用测试机，没有用户 pip 缓存、SD 私有环境或 WorkSwarm 历史配置。首次启动时应先等宿主加载完成，新手引导曾打断首次选择文件，跳过引导后重新操作。

1. 进入「扩展 → 我的扩展 → 创建 → 上传文件创建」，选择 ZIP 并确定。原来只有宿主记忆插件。见 cleanReady.png、upload.png、installed.png。安装目录核对 242 个文件，两个子插件清单由宿主增加启用标志。
2. 从点击确定到三个 MCP 自检完成约 23 秒，0.5 秒采样，时间取整。见 start.txt、stages.txt。私有依赖环境自动生成。宿主直接调用 sdresearch 的 engine_status，PUCT、OpenEvolve、Idea Tree 均返回 0.9.174、ready 为真。sdsources 自检 40 个工具，sdliterature 自检 5 个。见 versions.txt。未重启。
3. 「任务」页在服务准备时打开过 /idea。安装完成后同一输入框再次键入 /idea 与 /evolve-design 仍显示无匹配。见 ideaRetry.png、evolveFirst.png。WorkSwarm [输入框源码](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/components/ChatPanel/InputArea.tsx#L1639-L1670) 在该组件内缓存已加载的技能名单。自检就绪和菜单刷新是两件事。
4. 进入「技能 → 我的技能」再回「任务」，重新键入两个指令并分别点击。依次显示「研究思路树」与「程序演进实验」，选中后分别填入 idea-tree-team、evolve-design。见 afterSkills.png、ideaSelected.png、afterSkillsEvolve.png、evolveSelected.png。没有修改宿主，没有自动刷新已打开的菜单。
5. 本账号未设置真实模型，停在选中技能，没有发送或运行实验。另一个升级账号的两次本地实验及复算另见热升级验收记录。未测 macOS、Windows 及首次无网络安装。

# ScienceDiscovery 0.9.174 宿主直连升级与两次实验复算

安装包 SHA-256 为 `37bcb193b91c03364fe405c17d77bb3dc2070004f24e304e60fc5d3e4d67edbe`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原因和升级范围

原版 ScienceDiscovery 将实验交给后端服务。此前 161 已核对原版桌面选择两种算法的入口。本轮针对插件在 WorkSwarm 内的升级问题，没有重复原版同题对跑。

WorkSwarm beta1 [调用入口](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/server/runtime/mcp/apps.py#L47-L84) 按名称选择首个可用客户端。[连接预检](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/common/mcp_config.py#L640-L660) 会缓存连接。在这个反复升级的测试账号内，同一宿主工作进程仍有 143 到 172 共 30 套插件 MCP 子进程。更新注册路径后，engine_status 仍返回 143。不能据此推断所有用户都有相同数量的驻留进程。

173 起，SD 在自己的数据目录下为 sdresearch、sdliterature 和 sdsources 分别创建固定 stdio 入口。模型不能指定路径。每次启动后端先检查包目录、版本、插件 ID 和脚本摘要。入口随新请求切换后端，进行中的任务按任务号留在原进程，不自动重发请求。退出和最后一次轮询后可释放旧进程。未改宿主源码，未修改用户自建的同名服务。每个服务会额外占用一个固定入口进程。

## 桌面操作

1. 172 升至过渡版本 173。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」安装，见 upload173.png、installed173.png、proof/old-installed.txt。宿主已登记固定入口，直接调用仍命中 143，插件通过自己的 173 连接自检，见 proof/warm.txt。此时旧进程仍在。
2. 在无活动实验时向测试 Electron 发送正常退出信号。WorkSwarm 报 WorkerShutdownIncomplete，不能认定此次退出完全正常，见 proof/shutdown.txt。进程退出后重开，同一任务的历史报告图谱与 172 的可见节点和关系完全相同，见 restored173.png、coldgraph.png、proof/graph172.json 和 graph173.json。直连的三个算法均为 173，见 proof/coldVersions.txt。
3. 同一窗口上传 174，未重启。安装文件 242 项全部一致。自检未完成时第一次 PUCT 探测仍返回 173，见 proof/while-upgrading.txt。自检完成后，界面和宿主直连均为 174，见 tools174.png 和 versions.txt。三个固定入口进程未变，每个入口只保留一个 174 后端，见 proof/cold.json、hot.json、afterRuns.json。请以自检结束后的结果为准。
4. 两个新任务分别发送 `Evolve：--algorithm puct 优化无损压缩，本地搜索 6 次扩展，要求逐字节还原。 样本：license.txt` 和将 puct 替换成 openevolve 的同一请求。在各自的工作区放入 proof/license.txt，点「确认，继续」「核对预算」「确认并启动」。两次均由 174 宿主直连执行，实验编号不同。看板见 puctDone.png 和 openDone.png。
5. 在 OpenEvolve 会话进入「科研笔记 → 工具与资源」，点「检查图谱」，返回 11 个节点、11 条关系，宿主直连。新会话发送「查文献 doi：10.1038/nature14539」，通过 mcp_sdliterature_search 实查 Crossref，结果为 Deep learning，2015。仅核对题录。见 checked174.png、doi174.png、proof/doi174.json。

## 独立复核

执行 `python proof/check.py`。脚本只用 Python 标准库，逐一验证两个引擎的基线和六个候选的压缩字节数、还原、评分及优选方案的独立测试分片。两个引擎均以 zlib 级别 6 原样输入为优选，复评 5678 字节压到 2526，测试分片 2839 字节压到 1443，与基线持平。复用以前公开的样本，不能用于比较算法优劣。

374 项自动测试通过。两次实验使用本地参数搜索，模型调用数均为 0。Idea Tree 本轮仅核对版本与就绪状态，未运行新研究轮次。跨版本运行中任务分流只做了自动测试，尚未在桌面升级中实测长任务。未验证 macOS、降级、依赖版本改变、首次全新安装及卸载。旧版首次迁移仍可能需要完整退出，不能承诺今后的每次更新都无需重启。

# ScienceDiscovery 0.9.172 科研记忆图谱中的报告来源

安装包 SHA-256 为 `cd71a99acac22788a4dde27b3b2668ee8af4930ec6634f5c7878218b6b5b5363`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 对照范围

原版 [Desktop 固定版本](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 的报告可逐处点击文件来源，实测见 170 的原版记录。原版图谱分别处理 [派生输入](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/memory-graph/src/sciencediscovery_memory_graph/query.py#L530-L546) 和 [正向及反向引用](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/memory-graph/src/sciencediscovery_memory_graph/query.py#L1410-L1439)。本轮仅对照该实现，没有在原版图谱上重跑同一组报告。

## 实际操作与结果

1. 恢复 Linux 测试桌面后重启 171。打开真实报告会话的「科研笔记 → 图谱」。v4 正文标注文件和 v2，结果却都列为来源文件或输入版本。v2 和 v3 的关系未区分，三个报告的名称均为「主问题」。见 before171.png、v4before.png。
2. 「扩展 → 我的扩展 → 创建 → 上传文件创建」上传 172，见 upload172.png、installed172.png。安装目录逐一核对 241 个文件。版本检查见 versions.txt。宿主直接调用 sdresearch 仍返回 143，插件独立连接已通过 172 自检。未改 WorkSwarm 的 MCP 配置。
3. 回到同一任务，原来的阅读器页签已载入 172 的图谱，仍为 7 个节点、18 条关系。点 v4 看到两项引用，文件 v1 与报告 v2。v3 作为输入保留。沿引用点进 v2，再点文件 v1，看到 v2、v3、v4 的反向关联。v3 两处引用同一文件只计一次。见 after172.png、v4after.png、v2after.png、fileafter.png、v3after.png。
4. 保持图谱打开，发「查文献 doi：10.1038/nature14539」。宿主 mcp_sdliterature_search 返回 Crossref 题录，图谱自动变成 10 个节点和 23 条关系。发「记为证据 1」变为 11 个节点和 25 条关系。点击证据和题录，确认关联文献与本次检索成果 v5。返回 v4，新增证据没有写回旧报告。见 live172.png、record172.png、liveSave172.png、evidence.png、paper.png、v4later.png。
5. 打开「科研笔记 → 成果」，选择 v4，点「溯源 → 关联图谱」。加载完成前短暂显示原位置。新增一条人工核对笔记再发「撤回证据 2」。关系数从 25 增至 26 再回到 25，图谱起点一直是 v4。见 trace4.png、center4.png、focus4.png、focusedNew.png、focusedUndo.png。

## 复核与限制

运行 `python proof/check.py`，核对升级前后报告、供给模型的材料、实际引用、题录和阅读器图数据。visible.json、newNote.json、undoNote.json 取自实际打开的阅读器，省略节点详情。报告和六条 HTTP 成功记录来自 171 的真实模型批次。本轮只新查题录和图谱，未重新生成报告，未读取论文全文。370 项自动测试通过。

普通图谱内点击只改变临时位置。内容刷新回到本次打开时指定的起点，无法保留每一次跳转。WorkSwarm beta1 的[消息桥接策略](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/features/webui/iframeMessageBridge.ts#L8-L12) 未向本插件开放该能力。引用依据为受支持的正文标记，不代表核验了文献内容。未覆盖 macOS、全新安装、多人并发和原版整套引用路径。

# ScienceDiscovery 0.9.171 从报告消息查看来源

安装包 SHA-256 为 `a3a1e928e535dbb466e1f038f278afc83e4735d10ebef484d093ce0e946ec1d4`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 与原版对照

[原版 Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/App.tsx#L935-L949) 可直接点对话中的来源标记。沿用 168 批次连接原版 API 的 Chromium 操作截图 afterSD.png 和 fileSourceSD.png。原版点击后能看附件信息。题录来自真实 Crossref 查询，仅核对元数据，没有读取论文全文。

[WorkSwarm 消息组件](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/components/ChatPanel/MessageItem.tsx#L1238-L1247) 提供回复下方的扩展位置。插件在当前报告消息下最多显示两个不同的来源入口。点击打开右侧阅读器的已保存记录。其余来源在「报告与引用」查看。宿主聊天正文仍为文字，阅读器正文可以逐处点击。

## 桌面操作

1. 在 170 新任务发送「查看研究进度」「恢复研究 1」。恢复文件 v1 和报告 v2。见 list170.png 和 restore170.png。升级时在扩展管理上传 ZIP，见 upload171.png 和 installed171.png。241 个文件逐一匹配。versions.txt 记录自检。宿主直连 sdresearch 仍为 143，插件验证了 171 独立连接。
2. 在原会话用 deepseek-flash 要求核对 record14539.txt 和上一版的作者、标题、年份和 DOI。v3 调用 get_report_sources，两处均引用 sourcefile1。模型提到 v2 但未标注对应引用。消息下只显示一个文件入口。见 reply171.png。点击打开 v1，Esc 后再点仍可打开，见 clicked.png、again.png。
3. 再请模型分两行分别标注文件与报告 v2。v4 也调用 get_report_sources，正文分别标注 sourcefile1 和 artifact1。消息下出现文件名和「输入 v2」，见 next171.png。点击后者打开 v2，点击其中的来源打开 v1，见 artifact.png、nested.png。连续两次 Esc 回到 v4 的输入项。切换源文与预览，窗口未重弹，见 noPopup.png。
4. 从 v4 消息直接点文件名可打开 v1。关闭后点「报告与引用 v4」显示完整报告，没有重复弹窗。退出研究报告，消息和原有文本保留，来源操作和模式条消失。见 v4file.png、full.png 和 closed.png。

另在 171 的新任务实发「阶段和接续怎么用？」并检查技能菜单。输入 `/idea` 时只列出研究树推理，输入 `/evolve` 会返回多个候选，完整输入 `/evolve-design` 定位到实验设计。打开详情面板，点＋添加科研笔记，展开更多任务和已保存的研究。见 oldNames.png、ideaMenu.png、evolveMenu.png、designMenu.png、plus.png、notebook.png、tasks.png、shelf.png。原版对照见 originalMenu.png。本次检查菜单，未从菜单发起新实验。

运行 `python proof/check.py` 对照 168 的 v1、v2，复核四个版本的摘要、输入、引用、工具名和六次模型 HTTP 响应记录。两轮报告各有三次请求，含宿主辅助请求。367 项自动测试通过。未在本轮重测全新安装、论文全文、实验引擎或 macOS。未实现宿主聊天正文替换。

# ScienceDiscovery 0.9.170 来源文件引用与跨端导入

安装包 SHA-256 为 `0772943ced71af1ff5ab96e1f988818f3d1d550dcc4e096b90fe92f8aa187ca5`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 基准操作

Linux Chromium 运行 [原版 Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop)，连接原版 API 的 native 执行器。上传 proof/record14539.txt，要求按附件写两句话的题录核对报告、标记来源、保存为 record-check.md。文件来自 165 实查的 Crossref 题录，只核对作者、标题、年份和 DOI，未取论文全文。原版在对话和文档中显示两个可点击的 sourcefile1。点击可见文件名、路径、媒体类型和记录时间。关闭返回报告。见 afterSD.png、openedSD.png、originalReport.png、fileSourceSD.png、backSD.png。

## 插件操作与实测

1. WorkSwarm 167 通过输入框上传同一份 295 字节文件。附件目录与工作区文件树不同。在同一轮附文件并发送预览指令时，插件没接管这条消息，测试模型转发关闭，宿主报连接错误。新指令要求先发送附件，再单独引用。
2. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」安装 168，在上传会话单独发送 `引用上传文件：record14539.txt`。本地生成 v1。发送 `研究报告：用 record14539.txt 写两句题录说明，标注 [sourcefile1]，仅核对题录。` 模型实际调用 get_report_sources，报告 v2 有两处引用。在主对话点「报告与引用 v2」进入 SD 阅读器。点正文 sourcefile1，预览保存时的正文，在「溯源」核对版本、路径、类型、时间和文本摘要。按 Esc 回到原按钮。见 savedSource.png、report168.png、reader168.png、source168.png 和 trace168.png。
3. 发送「保存研究进度」。升级 169，新建任务，未上传任何文件时单独引用同名文件，得到「未保存文件」。再发送「查看研究进度」，确认文件名和保存时间，发送「恢复研究 1」。点「成果 → 报告与引用」可打开原始内容。文件计数从「0 条证据」改为「1 份来源文件」。在这个新会话再上传同名 33 字节文件，重新打开旧报告仍指向原来的 295 字节快照。见 noUpload.png、taskList.png、resumed.png、count169.png、second.png、pinned.png。
4. 点「导出研究包」，在 SD 阅读器用文件选择器重新打开，选 research/version-0002.md，点来源和溯源，正文摘要相同。见 reopen.png、reopenFile.png 和 reopenTrace.png。将同一包导入原版，两个产物都有，正文却只显示方括号文本。见 importReport.png 和 proof/before.sdresearch。
5. 上传升级 170，重新导出同一份报告，未重发生成请求。170 按原版[导入实现](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/research-snapshots.ts#L1783-L1825)把来源映射到归档中实际存在、同分支且摘要匹配的成果和修订号。原版点「导入会话」，选 proof/after.sdresearch，打开「工作区面板 → 产物 → 研究成果 v2」。点末尾 sourcefile1，打开文件 v1，下载当前版本。第一次自动下载保存了空文件，指定浏览器下载目录后重新点下载，实际取得的 proof/downloaded.txt 与上传文件逐字节相同。关闭回到报告，点击第一处引用也能打开。见 linkedSD.png、linkedFileSD.png、backReportSD.png。原版提示的未包含项为完整会话、外部项目文件等导出范围说明。
6. 170 逐个核对安装目录 241 个文件，两份成员清单按宿主启用值比较。自检匹配插件独立连接 170，宿主原有直连仍为 143。365 项自动化测试通过，另有归档和回放检查。本次没有重跑 PUCT、OpenEvolve 或研究树。

## 复核和已知差距

解压验收包后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本核对原始记录、下载文件、两个版本、升级恢复前后内容、导出包引用表、模型请求摘要和状态。original-api.jsonl 和 report-chat.jsonl 分别记录原版 7 次、插件 3 次 deepseek-flash 请求，包括宿主附加请求。响应均为 HTTP 200，转发没有保存请求鉴权或原始对话。插件报告实测于 168，169 与 170 测恢复和导出。

- 原版对话正文和文档均可点。插件从消息卡进入阅读器后点引用。跨端导入后点开的是文件快照成果，未创建原版 SourceFile 图谱节点。
- 支持个人桌面当前会话的非隐藏 UTF-8 文本附件，限 5 万字、200000 字节。通过宿主会话元数据和本地上传目录校验，只读用户点名的普通文件。要求平台支持相对目录描述符和禁止跟随链接。没有测试 macOS，Windows 不支持这条目录读取方式。另可在「科研笔记 → 预览」保存工作区文本快照。未实测本版工作区按钮、PDF 页码、并发账户或图谱服务的完整引用链。
- 最近三份分支输入可用于下一份报告。get_report_sources 每份最多提供 1500 字，返回截断标记。以实际快照正文为准。实验结果、文献全文与附件其他内容不能从题录推断。手动保存进度或导出研究包会包含快照正文。

# ScienceDiscovery 0.9.167 科研入口、报告引用与跨会话恢复

安装包 SHA-256 为 `0270e70f6548c1e3ab8302ff44ed7b8c5a8d145499a81bd000268f9e5ee40349`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版和插件的入口

在 Linux Chromium 打开连接原版 API 的 [Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664)。新建会话，点输入框的会话设置。原版有「程序演进实验」「研究思路树」，首页还有「文献调研」「实验设计」「数据分析」。没有叫「阶段」「接续」的常驻按钮。见 originalMenu.png。

这两个旧称来自插件。普通会话不再显示这些按钮。WorkSwarm beta1 的公开插槽在输入框上下，框内沿用宿主斜杠技能。发送 `科研帮助` 可看例子，发送 `阶段和接续怎么用？` 可查旧入口。两条说明均在模型转发关闭时实测。帮助不会开启研究。宿主仍需有可选模型。详见 guide166.png、helpClear.png 和 start167.png。

- 原来的「阶段」按任务选择。桌面右上「详情面板 → ＋ → 科研笔记 → 研究树 → 更多任务」，或直接在主对话发送 `数据分析：` 加上问题。点选「数据分析」后，点当前任务旁的 × 退出。见 tasks167.png、closed167.png。
- 原来的「接续」用于跨会话恢复。在宿主记忆开启时，发送 `保存研究进度`。同一工作区新建任务，发送 `查看研究进度`，核对题名、时间和编号，发送 `恢复研究 1`，把 1 换为对应编号。也可在「科研笔记 → 研究树 → 已保存的研究」选「恢复研究」。恢复不会执行实验。已恢复的 v2 仍可查看，见 shelf167.png、viaShelf.png。

## 实测链路

1. 在 165 通过主对话发送 `查文献 doi：10.1038/nature14539`。sdliterature 返回 Crossref 题录 Deep learning。点「文献 → 记为证据」。用真实 deepseek-flash 写核对说明，工具记录为 get_report_sources。成果 v2 点「SD 阅读器」，点 evidence1 和「溯源」，再检查输入 v1。保存进度。见 saved165.png、report165.png、citation165.png、source165.png。
2. 通过「扩展 → 我的扩展 → 创建 → 上传文件创建」升级至 166，新建任务恢复。发现标题过滤丢失 DOI 标点，恢复消息下未出现报告卡。通过成果面板仍可查看来源。见 list166.png、resume166.png、restored166.png。
3. 同法升级 167，核对安装目录 240 个文件，包括宿主启用的两份成员清单。新建任务，从列表第 1 项恢复。DOI 标点完整，恢复消息明确指向「成果 → 报告与引用」。点开 v2，证据文本及输入版本 SHA-256 与升级前相同。见 list167.png、resume167.png、panel167.png、citation167.png、source167.png。另从面板恢复一次，核对保存内容。
4. 在恢复后的会话中，要求按上一版和已保存题录写参考文献说明。真实 deepseek-flash 调用 get_report_sources，生成 v3。点主对话「报告与引用 v3」，由 artifact2 进入 v2，再点 evidence1 和「溯源」，核对 DOI、作者和摘要值。两次 Esc 关闭两层对话框。直接从 v3 再打开 evidence1，结果一致。见 card167.png、read167.png、parent167.png、nested167.png、ref3.png。聊天卡只在存在关联消息时显示，恢复消息仍可能没有卡片。
5. 启动检查验证插件独立连接 sdresearch 167，宿主直连仍为 143，见 versions.txt。本轮没有重新运行搜索实验。360 项单测、归档检查和回放检查通过，这些检查不替代桌面实测。

## 复核与边界

解压验收包执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。before、after、final、shelf 是 165 保存、166 恢复、167 按编号和按面板恢复的版本字段摘录。third 包含追加的 v3。脚本独立复算正文、输入和证据摘要，核对两份报告和请求记录。first.jsonl 与 report-chat.jsonl 各有三次 HTTP 200，含宿主附加请求。转发仅记录请求摘要和状态，client_end、client_gone 是连接结束事件。

题录来自 Crossref，没有取得论文全文或核对页码。报告与引用复核在插件桌面端完成。原版这次只复核了入口，未在原版生成同题报告。没有验证 macOS、不同真实账号或批量并发恢复。WorkSwarm 原生悬浮进度可能遮住长行，展开详情面板可查看完整内容。

# ScienceDiscovery 0.9.165 运行中查看图谱与会话切换

安装包 SHA-256 为 `491fb49b3ace314c0d50d4f03c1351def5dce32c5107668f36b590145481698c`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版对照

[原版 Desktop 的引用卡](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/MemoryCardDialog.tsx#L16-L26)用预览和溯源解释报告的引用来源。运行原版 Desktop 页面，连接本地 API 和科学记忆服务，在「设置 → 科学记忆」点「重新检查」，显示运行正常。见 originalMemory.png、originalChecked.png。插件的交互图谱是额外的会话视图。此次不认定已对齐原版引用卡、记忆服务读写或删除行为。

## 桌面复现及处理

1. 163 新建任务，发送「研究树：只登记课题。在区间 [0,1] 用 9 个等距点对 x 的四次方求积分。比较梯形法与辛普森法的误差，要求可复算。无需检索。」接着发送「研究参数：快速 深度 3 节点 10」，点「看板」和「启动研究」。引擎请求模型后点「图谱」，只见阅读器首页。点「查看会话图谱」仍未打开，切回看板再点也未打开。见 oldOpening.png、oldSecond.png、oldThird.png。此时暂停，未写成果。
2. 164 将查看图谱与编辑任务分开。读取当前快照，在该账号、会话和本次运行内记录查看位置，下次保存进度时一并保存，避免中断研究。通过桌面上传升级后在原研究点「继续研究」，点图谱，出现问题与方向。连续四次从看板切换到图谱均看到了本课题。见 newOpening.png 及 proof/repeat4.json。切到此前 17 点 exp(x) 课题，显示 26 个节点和 32 条关系。回到 9 点课题时显示 4 个节点和 3 条关系。见 prior.png 和 back.png。
3. 保持图谱打开，未手动刷新，第一轮完成后显示 13 个节点、14 条关系及 v1。见 activeView.png 和 finalGraph.png。原版研究树校验器分别通过两个候选的设计、评审及汇总数据。模型加权分均为 9.325。独立脚本用精确分数复算，9 点梯形法误差为 213/40960，辛普森法为 1/30720，误差比为 159.75。另核对了 3、5、17 点。
4. 164 在新建 13 点课题首次点击图谱，能打开但尚无方向时错误提示「启动研究」，见 first13.png。暂停后无成果。165 覆盖安装后新建 11 点课题，冷开图谱提示「研究进行中」。等候首批假设后自动显示 4 个节点和 3 条关系，点「暂停研究」后运行提示消失，未发布成果。见 first11.png、firstNodes11.png 和 pause11.png。
5. 再次进入 9 点任务，读取到 v1 和原来的图谱。见 afterUpgrade.png、nineBoard.png、afterRefresh.png。proof/final.json 与 proof/restored.json 的研究及成果摘要相同，proof/memory.json 与 proof/graph9.json 只有服务版本不同。11 点的图谱独立存放在 proof/graph11.json。

## 验收边界

模型为 deepseek-flash。日志 proof/tree-chat.jsonl 只记录请求摘要和事件。9 点课题累计 14 个请求（163 暂停时已有 1 个，164 完整一轮 13 个）。之后 13 点与 11 点仅做查看和暂停测试，分别发出 1 和 3 个请求。请求中途暂停仍可能计费。以上是单账号切换会话，未在两个真实账号并发验证。164 和 165 各核对安装文件 240 个。根目录保存 164 校验结果，fix/ 保存 165 的 357 项回归测试、安装核验及自检。宿主直连仍指向 143，插件验证独立连接为对应版本。此次未在 165 重新完整跑一轮、未测 macOS 和全新安装。Evolve 独占运行、其它右侧页签及所有并发时序不在此次验证范围。

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。后者对照记录、成果摘要、会话隔离和数值复算。在具备[原版依赖](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve)的环境还可执行 `python3 proof/compare_original.py /path/to/ScienceDiscovery completed.json`。

# ScienceDiscovery 0.9.163 研究树参数、升级续跑与图谱

安装包 SHA-256 为 `7446c3325f0b0f91e248eea91ef09a55067808c4515394b553787da389ca4ffc`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 从主对话开始

1. 发送「研究树」，点「研究设置」，或者直接发送「研究参数：快速 最小化 深度 4 节点 120」。设置不会启动搜索。原版默认最大化。本次选最小化是为了检查配置传递，研究评审分与数值积分误差是两个不同量。
2. 发送「只登记课题。固定 17 个等距采样点，在区间 [0,1] 比较复合梯形法与辛普森法对 exp(x) 的积分绝对误差。要求给出能独立复算的假设，无需检索。」点击「启动研究」。这一步才调用模型展开一轮。选「看板」查看当前节点、进度与模型请求次数。
3. 在「科研笔记 → 图谱」查看当前会话图谱。发送「添加证据：」加上核对过的数据，记录在当前分支。已有研究的输入保持冻结。添加记录不应改写先前成果。

## 原版实测

在 Linux Chromium 运行[原版 Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop)，连接本地原版服务。打开会话设置，选择研究思路树，填写模板、强度、评分方向、深度和节点上限，点确认。原版把 /idea-tree-team 放入输入框，等待填写任务。见 originalTree.png、original120.png、originalPrefilled.png。

默认 Hyperbot 缺少连接信息，消息失败，见 originalBlocked.png。改用原版支持的 SCIENCE_AGENT_EXECUTOR=native，在新会话按相同设置提交相同的积分课题。会话模型 deepseek-flash 在工作区申请执行两条计算命令，分别确认单次执行。模型准备材料后通过 create_idea_research 启动。两个候选均已完成评审，在回传阶段点暂停，见 nativeOverride.png、nativeSend.png、nativeProgress.png、nativeTree.png、nativePaused.png 和 proof/native.json。没有完成原版全部轮次。原版模型调用日志还包含命名等辅助请求和暂停时中断的流，不能直接与插件引擎请求数比较。

## 复现与修复

- 161 在模型代理离线时提交上述参数，报 APIConnectionError，界面仍为默认值，见 oldResult.png。旧版将节点上限限制在 100。
- 162 从桌面扩展管理上传安装，离线重发相同参数，即时生效。尝试同时设为深入、最大化、深度 6 和 10001 个节点，提示超出范围，原有四项均保留。菜单点选 200 后改回 120。见 retry.png、reject.png、still120.png、menu200.png 和 board.png。节点上限仅控制研究树规模，单次运行仍受轮次、候选数和请求额度约束。没有生成过一万节点。
- 162 重新连接真实模型后启动一轮，13 次请求，两个候选和一个根节点。科研记忆图谱保持打开，从单个课题自动变为 13 个节点、14 条关系。添加独立复算结果后变为 14 个节点、15 条关系，见 before.png、live.png 和 afterEvidence.png。
- 162 添加证据后，研究仍在，继续与结束按钮却消失了，见 finished.png。本地回复未挂载宿主扩展卡片。163 改为在输入区保留研究操作，并修复旧版添加证据后的记录。热更新后未重建会话，三个按钮均恢复。重复添加不新增证据。新增第二条后图谱为 15 个节点、16 条关系。点「如何验证节点」展示实际节点编号。点「结束研究」后选「保留研究」，再点「继续研究」。见 restored163.png、duplicate163.png、newEvidence163.png、verify163.png、endAsk163.png 与 resume163.png。
- 163 读取的第一轮实验数据及成果与升级前完全相同，见 proof/study.json 和 proof/preserved.json。两版都核对了安装后的 240 个文件，宿主直连 MCP 仍为 143，实际使用插件匹配版本的独立连接。163 的校验、启动和 355 项回归检查记录在 fix/ 目录。根目录对应 162。

## 第二轮和失败恢复

163 从原会话继续同一研究。第二轮扩展到 7 个节点，含 4 个候选。临时模型代理的 28 次转发上限在回传阶段触发了一次本地 HTTP 429。右侧显示本轮未完成，研究保留原 ID 与 v1，没有把部分评审发布为 v2。调整本次验收代理的上限后点击「继续研究」，再发出 2 次真实请求，完成 v2。累计计数为 31，含 30 次上游成功响应和 1 次测试代理本地拒绝。见 stopped163.png、recover163.png、completed163.png 和 proof/tree-chat.jsonl。

对照 proof/held.json 与 proof/completed.json，四个候选已保存的设计、三项评审与汇总逐项相同。升级前后第一轮数据相同，第二轮新增两项候选的模型评分分别为 7.425 和 8.220。原版校验器对四项候选均通过。打开阅读器核对最终图谱，显示 26 个节点、32 条关系和两版成果。恢复过程中一次点击图谱仍停留在看板，改点已有「SD 阅读器」后看到最终图谱，完成后再点「图谱」正常。第二轮未连续观察最后一次自动刷新。

## 独立核对

两边实际保存的 settings 完全一致。原版第一轮的两个候选加权评分为 8.000 和 8.825，插件为 8.650 和 8.650。模型各自生成了不同文本。复核时使用原版研究树校验器检查设计、三项评审和综合评估，另按 40%、35%、25% 计算加权分数。

在 60 位十进制精度下，用 17 个等距采样点直接计算求积和并减去 e−1，梯形法误差约为 +5.59300121×10⁻⁴，辛普森法约为 +1.45592847×10⁻⁷，误差比约为 3841.5357。这个数值来自独立复算脚本。已把结果作为分支证据添加到主会话，未作为模型评审分计入研究树。

解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。独立复算只需 Python 标准库。另可在安装原版依赖后运行 `python3 proof/compare_original.py /path/to/ScienceDiscovery native.json study.json completed.json`，使用上述原版提交。

## 仍有差距

WorkSwarm 输入框内未复刻原版参数弹窗、斜杠预填和覆盖全局设置。插件提供按会话设置及显式逐轮启动。此次没有验证等效的自动材料准备、全量专家协作、原版 Hyperbot、全新冷安装和 macOS。此题不需文献检索。图谱更新范围限科研记录，普通聊天没有自动抽取。升级后的宿主 MCP 版本滞留仍存在。

# ScienceDiscovery 0.9.161 实验算法选择与独立复算

安装包 SHA-256 为 `164501e7b3b65cf170cad2048dab874cd09428b02d6f55b0690e68995d457d14`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版入口

在 Linux Chromium 连接原版 Desktop 页面和本地原版 API，打开[会话设置](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664)，点「程序演进实验」，见 originalEntry.png。默认 PUCT，可改为 OpenEvolve，可指定检查点需要人工确认。另一个入口「研究思路树」用来探索不同假设。原版这里没有「阶段」和「接续」。插件通过主对话和科研笔记提供入口，未复制原版设置弹窗及所有自定义参数。

## 操作与结果

1. 在 160 选择 /evolve-design，再切换 OpenEvolve，只发送「实验清单：work/run.json」。保存的偏好为 openevolve，首个检查点却成了 PUCT，见 algo160.png、manifest160.png 和 proof/bug160.json。
2. 桌面上传 161。首次短等待超时，随后确认已启用，核验 240 个文件，见 install161.png 和 installed.txt。启动自检见 versions.txt。热升级后宿主直连仍报告 143，实验实际调用插件独立连接的 161 版 sdresearch.evolve_run。
3. 将 proof/inputs 下实验文件放入测试会话的 work 目录。新任务发送「程序演进实验」，选 OpenEvolve，保留逐步确认。打开看板核对，发送与上次相同的清单。确认评估方法，试跑后核对预算，再点「确认并启动」。另开新任务切到 OpenEvolve 再切回 PUCT，重复流程。见 menu.png、board161.png、open*.png、puct*.png、explicitPuct.png。两次从首个确认界面到保存的成果均采用所选算法。
4. 另开新任务选择「自动运行文本或压缩实验」，看到额度提示。未提交实验，点击退出后会话模式为 off，没有待跑实验，见 auto*.png 和 proof/exit.json。这里仅验证选择与退出。

## 可复算的结果

测试带符号整数对和零的最大公约数。使用同一组本地候选和测试，两个引擎各在受限子进程中评估基线与三个候选，均选中 euclid.py。扩展的父节点分别为 PUCT 的 0、1、1 和 OpenEvolve 的 0、1、2。两次实验 ID 不同，完整记录在 proof/puct.json 和 proof/open.json。候选来自工作区，本次没有让模型生成代码。测试集已知，成绩不能推断泛化能力或比较算法优劣。

| 实现 | 探索 | 筛选 | 留出 |
|---|---|---|---|
| solver.py | 65/150 | 57/139 | 27/68 |
| unit.py | 90/150 | 84/139 | 38/68 |
| positive.py | 72/150 | 71/139 | 36/68 |
| euclid.py | 150/150 | 139/139 | 68/68 |

解压验收包，在根目录运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本使用标准库重新计算 357 个样例的结果、分组及摘要，对照服务记录和成果源码，不执行归档内候选。另有 351 项回归检查通过，见 tests.txt。

## 仍有差距

160 复现专家名称显示两次及已有会话再次选择斜杠技能时请求缺少所选技能。见 live160.png、tree160.png、reopen160.png、firstSkill.png、secondSkill.png 和 proof 内的两份 issue 草稿及精简记录。未在上游 develop 复测。没有改动宿主。本轮未做原版同题运行、模型出题或生成、macOS 安装、全新环境冷启动或全量回归验收。

# ScienceDiscovery 0.9.160 主对话引导与实验保护

安装包 SHA-256 为 `a1051897a62525de144916e97e2a17dc9e5a2c1ce5a57184b56239f8050f9b92`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版与宿主入口

原版 [Desktop 会话设置](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 通过 Linux Chromium 和本地原版 API 打开。点新建会话、输入框左下角设置，前两项为「程序演进实验」「研究思路树」，见 desktopMenu.png。原版没有「阶段」「接续」两个独立按钮。WorkSwarm 标签的 [输入框](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/components/ChatPanel/InputArea.tsx#L3196-L3204) 对普通斜杠候选只识别英文字母开头的名称。输入 /研究树 未显示候选，输入 /idea-tree-team 显示了技能。见 before0.png、before4.png。当前使用宿主原生技能候选和主对话，不能把原版菜单原样加进输入框。

## 实测

1. 158 的新任务里只选择 /idea-tree-team 或 /evolve-design，直接发送。在模型代理离线时两次都出现 APIConnectionError，Evolve 还创建了空目标的 design。见 emptyTreeFinal.png、emptyEvolveFinal.png。
2. 扩展页覆盖安装 159，两个入口都给出本地示例。照例登记积分误差课题，出现启动入口，没生成节点。照例发送改写摘要的目标和原稿，才创建 PUCT 的第一个确认步骤。见 treeGuide.png、topic.png、evolveGuide.png、design.png。重复选同一技能时仍出现连接错误，见 reenterResult.png。实际会话记录中，第二次只收到技能名，没有 skills_to_use 数组。
3. 升级到 160 后回到原会话，第三次选同一技能，只收到名称，在本地返回保留进度的提示。只有核对宿主技能启用状态、安装来源和正文通过后才按插件技能处理。仅有名称时提供说明，不按此确认或切换。点 × 退出后，发送「科研帮助」，无科研操作条，实验仍在。再发送「程序演进实验」，回到同一确认点。见 again160.png、exit160.png、help160.png、resume160.png。proof/chips*.json 只摘取上述三次消息的技能名和标记。proof/draft.json、exit160.json、help160.json、resume160.json 中实验 ID、目标、原稿、步骤和空进度一致。
4. 160 新任务直接发送「研究树」，另两个新任务分别只选两项原生技能并发送。均完成本地引导，不生成实验、节点或成果。见 tree160.png、skillTree160.png、skillEvolve160.png。研究树首次等 4.25 秒仍在启动，继续等同一次请求才看到引导。空白 Evolve 点「看板」显示「尚未开始」，见 noDesign160.png。
5. 新会话选 /literature-searcher 并发送，引导时成果为零。发送「查文献 doi：10.1038/nature14539」，MCP 实查 Crossref 得到 Deep learning 和三位作者，生成一版题录，未自动记为手选证据。见 literature160.png、doi160.png、proof/doi160.json。
6. 安装后比对 240 个文件，两个成员启用标记按宿主实际写入值比较。349 项自动测试通过。验收包解压后可用 python proof/check.py 检查摘录字段、工具回执和题录哈希。

## 仍有差距

这轮只验了主对话入口、设计保护和题录直查，没有运行新的搜索、模型生成或评审。宿主已配置模型，测试时模型代理离线，未配置模型的账号仍可能被宿主拦截。热升级时宿主 MCP 直连仍报告 0.9.143，插件单独验证 0.9.160。宿主显示的专家名仍会重复，旧技能沿用原有显示名。未覆盖 macOS、多人模式、已修改同名技能的桌面操作及完整同题对跑。

# ScienceDiscovery 0.9.158 原版 Desktop 导入题录及独立副本

安装包 SHA-256 为 `19fc988323e825f69fa433242560b4f1531282e2240205ce725ebcba4544c0d4`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版对照与实际操作

[ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 的 Desktop 前端在 Linux Chromium 中运行，连接该提交本地 API，另启动原版 Evolve 和记忆服务。原版仅用于对照，未打入插件。沿用 157 通过 MCP 查询的 arXiv 1706.03762v7 和 DOI 10.1038/nature14539。

1. 原版点「导入会话」，选择 proof/before.sdresearch，导入后打开「工作区面板 → 产物」。157 的两篇不同论文合并为「研究成果 v1」的两个版本，三份 CSL JSON 虽在工作区，产物列表没有单独列出。见 beforePanel.png。
2. 在 WorkSwarm 的「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 158，逐个比对 240 个文件，两个成员启用标志按宿主写入值比较。见 install158.png 和 installed.txt。进入已恢复的任务，点「科研笔记 → 成果 → 导出研究包」，取下载链接的原始字节并点下载，见 v2.png、download.png、proof/after.sdresearch。该包是证据快照，不含完整会话。两次导出之间恢复过研究并补记了第二篇，tree.json 与 history.json 含状态差异。两份题录正文及三份 CSL 在两版逐字节一致。
3. 在原版导入新版研究包。见 afterPanel.png。逐个打开、下载，见 originalV1.png、original1.png 至 original4.png。两篇记录分别命名，互不标作修订。v1 的「检索结果」和 v2 的「手动收录」均为 Attention Is All You Need，八位作者顺序一致。v2 的「检索结果」是 Deep learning。手动收录只表示用户选择了题录，不能证明论文支持某项结论。版本仅记录保存当时的手选内容。
4. 关闭全部预览再点「继续聊天」，生成独立副本。空白聊天页未显示工作区面板按钮，见 copyLoad.png。切回只读快照，打开手动收录题录，保持面板展开再点「继续聊天」，新副本可见五项产物。见 stillReadOnly.png、copyPanel.png。依次打开并下载，见 copy0.png 至 copy4.png。两次副本均未发送模型消息。
5. 原版快照和第二个副本共下载十个文件，全与包内对象一致。实际取回的字节保存在 proof/original0.bytes 至 original4.bytes 及 copy0.bytes 至 copy4.bytes。两版快照和两个副本各有七个工作区文件，同一路径在四个目录的 inode 不同。proof/copies.json 依时间记录。用 python proof/check.py 复核哈希和题录。原版内存与流式导入器核对结果见 proof/verify.mts 和 verify.txt，在 proof 目录运行并让 O 指向原版源码根目录。
6. 346 项单元测试通过，另跑安装包、复算检查。热更新后宿主 MCP 直连仍返回 0.9.143，插件已自检独立的 0.9.158 连接，见 versions.txt。

本轮未新发模型请求、检索或启动实验，未接入 Hyperbot，未验证副本模型续聊或 macOS 发行版。没有变更旧包，需在插件重新导出才会出现新目录。没有验证在原版继续生成新版本后的合并行为。

# ScienceDiscovery 0.9.157 精确题录、跨会话恢复和引用导出

安装包 SHA-256 为 `a40eda31262b5a3b139334a37192141383c36815ec3ab08362f6c6e6eac7d414`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

对照 [原版 SD 的 arxiv_get_paper](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/gateway/src/sciencediscovery_gateway/public_biomed_mcp.py#L363-L377) 和[科学记忆](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/developer-docs/science-memory.md)。本轮测试真实网络题录和桌面操作，模型代理保持离线。宿主已配置模型；空白账号的首次会话检查仍可能要求先配置模型。

## 复现与修复

1. 在 154 新任务中发送「查文献 doi：10.1038/nature14539」。MCP 已查到 Crossref 的 Deep learning，随后模型转述出现 APIConnectionError，主对话未给出题录，成果数为零。见 old.png、proof/old.json。
2. 桌面上传 155 后重试，直接返回题名、作者、时间和来源。点「科研笔记 → 文献 → 记为证据」，再点「图谱」。保持图谱打开，发送「查文献 arxivid：1706.03762」。返回 Attention Is All You Need v7，图谱由 5 节点 6 关系变为 7 节点 12 关系。再记为证据，出现 8 节点 14 关系。各版固化当时的检索与分支记录，手选题录不代表已核查正文或结论。
3. 发送「保存研究进度」，在新任务发送「继续上次研究」。成果和两条证据已恢复，但文献页为空（missingPapers.png）。恢复时刻意不带回原始检索响应或摘要，旧页面只读当次检索。156 从用户保存的当前分支题录单独展示清单，不重新联网。旧会话与再次恢复的会话均能看到这两条记录。图谱增加来源会话，成果按论文标题命名。
4. 在 156 输入不完整 DOI，得到格式提示，未生成成果。在同一会话更正后成功；精确请求 1706.03762v7 返回 v7。编号和链接需一致，指定版本须匹配。冲突版本拒绝在自动化用例中验证。此前卡片和引用只保留前 5 位作者，原版服务返回 8 位。

## 157 全流程

- 通过扩展管理覆盖安装，核对 240 个文件。模型代理仍离线，宿主直连 sdresearch 仍是 143，插件另行验证匹配的 157 连接。文献使用宿主管理的 sdliterature MCP。
- 启动固定版本原版 Python MCP 进程。首次启动缺少 certifi，切到原版虚拟环境后未继承网络证书配置。给子进程传入既有代理和证书环境后，实际调用 arxiv_get_paper 成功。页面检索与原版查询均返回 1706.03762v7。题名、标识、年份、链接、来源和 8 位作者顺序一致。见 proof/original.json 和 proof/final.json。对照的是原版 MCP，未进行原版完整桌面端同题对跑。
- 在新任务发「查文献 arxivid：1706.03762v7」，点「记为证据」。打开「成果 → 溯源」，验证题录作者顺序。再发「查文献 doi：10.1038/nature14539」。点「成果 → 导出研究包」，点击下载，桌面发出 ScienceDiscovery.sdresearch 下载事件。验收包保存同一下载链接的原始字节，未验证用户机器上的下载路径。
- 对照归档中的三个 CSL JSON。v1 检索结果与 v2 选中引用的作者顺序都与原版相同，v2 检索结果是 Crossref 的 DOI。导出后再把第二篇记为证据，保存并在新会话恢复。两版成果、两条题录、证据与作者顺序一致，未新增实验。见 fullAuthors、twoRecords、export、complete157 与 saved157RestoredPanel。
- 对话和文献卡片只展示前三位作者，超过时标明「等」。溯源、使用新版本查询的记录和 CSL 保留当前 MCP 返回的至多八位。历史快照不补写，超出来源上限的作者仍需到原始出版页核对。

## 复核与范围

验收包解压后执行 `sha256sum -c SHA256SUMS` 与 `python3 proof/check.py`。可选在线复核可安装原版网关依赖后，把 O 指向固定版本原版仓库，运行 `python3 proof/upstream.py`，会替换本地 original.json。345 项回归测试、归档和回放校验通过。此次未使用模型生成综述，未验证全文获取、所有检索库、原版桌面同题全流程及 macOS。关键词检索后的分析仍需要会话模型。

# ScienceDiscovery 0.9.154 升级后恢复会话图谱与成果溯源

安装包 SHA-256 为 `696a6fd71d9ceeef8abb01348a44861d2d928aad45c3010e6b0105f0fb040b7d`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

基准为 [ScienceDiscovery Desktop 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的[科学记忆和溯源](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/developer-docs/science-memory.md)。本轮核对插件升级、会话隔离、溯源显示和图谱开关。两次覆盖安装分别校验 240 个文件，宿主写入两处启用标记。宿主直连 MCP 仍显示 143，自检通过匹配版本的独立连接。没有重启宿主。

## 桌面操作

- 从 152 覆盖安装 153。旧检查点未保存阅读器视图。在 PUCT 会话打开「SD 阅读器」，看到 1 个分支、2 条证据、2 版成果。点「查看会话图谱」恢复 22 个节点、24 条关系。对照 oldPuct、afterInstall 和 clickPuct。这里的 v2 是 151 误存的回执，152 已阻止新回执，历史记录保留。
- 在 OpenEvolve 会话点「科研笔记 → 成果 → 溯源 → 关联图谱」，以 v1 为起点，图谱有 20 个节点、20 条关系。保持该页签打开，通过「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 154。回到任务后已显示同一张图谱，起点仍为 v1。对照 clickOpen 和 upgradedOpen。
- 切回 PUCT 会话，通过详情面板的「＋ → SD 阅读器」直接回到以主问题为起点的图谱。见 upgradedPuct。在没有成果的旧会话里打开阅读器，统计为零条证据、零版成果，点查看图谱只显示本会话的主问题。见 legacyReader、legacyGraph。
- 在「科研笔记 → 工具与资源」关闭图谱后阅读器页签改名为「研究记忆图谱」。首次自动化仍按原名寻找页签，超时后恢复开关，随后按实际名称复测。显示「图谱已关闭」，重新启用后图谱与 v1 起点均不变。见 graphDisabled、enabledOpen。

仅保留会话图谱视图以及原有分支或成果的入口。不会恢复项目聚合视图、导出、文件打开操作、实验授权与自动运行。范围不包括图谱内部临时点击的节点、搜索词、滚动位置和宿主页签布局。152 及更早的检查点没有图谱视图标记，首次需要点击一次。

## 溯源读数

选择 OpenEvolve 的 v1，在溯源页点「查看原始读数与校验值」，滚到「方案与得分」，再点「收起明细」。旧视图见 provenance，新版见 compact、expanded、scores 和 collapsed。独立测试 MAE 从 6.08116 降至 2.961，变化 −51.31%。优选 #4 的复评 MAE 为 3.4518082，两种误差取自不同分片。项目候选记录模型调用 0 次。逐项核对完整精度的测试值、评分规则、9 个输入文件和 7 个方案的摘要与得分。

解压验收包后运行 `sha256sum -c SHA256SUMS` 与 `python3 proof/check.py`。复核数据来自桌面图谱节点、关系及原生面板文字。proof/open.json 来自 150 的真实 UCI Auto MPG 实验，原始数据及独立复算脚本随 150 验收包发布。340 项回归测试通过，另完成归档和回放检查。此轮没有重新运行模型或搜索，未验证 macOS、冷启动恢复、新装和原版同题桌面端全流程。

# ScienceDiscovery 0.9.152 实验溯源与图谱自动更新

安装包 SHA-256 为 `1721692e832f527114bf5eb3b2236bc7f3310a319abe63c78f81af7d2ac01b9f`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

[原版科学记忆](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/developer-docs/science-memory.md) 包含输入文件、工具调用、产物及引用链。本轮对照其中的实验输入、调用与产物。覆盖安装 151 和 152 后各核对 240 个安装文件。宿主 MCP 直连仍为 143，插件自检并独立连接当前版本的 sdresearch。图中实验执行版本保留为实际运行时的 150。

## 可复核操作

1. 打开 150 桌面实测的 PUCT 会话，从「科研笔记 → 图谱」点 v1。原先 11 个节点、10 条关系。工具只有名称，「项目候选」错误标为模型。见 before.png。
2. 覆盖安装 151，从同一成果进入「运行」，再点 cars.csv。19 个节点、19 条关系。运行详情提供工具名、实验编号、模型调用次数、引擎版本与评分规则摘要。九个登记输入各保留文件名和实验时的摘要。名称来自清单，不能据此认定某个候选实际读取了全部文件。见 puctVersion、puctRun、puctCSV。
3. 保持图谱打开，发「添加证据：」加上已复算的复评结果。图谱自动更新到 21 节点、23 关系，发现多出的 v2 正文仅为操作回执。原因是 Evolve 在普通科研阶段之外，本地编辑完成后又进入了成果保存。见 updated 与 proof/updated.json。152 阻止新回执发布，不清理旧数据。
4. 覆盖安装 152，打开原来的 OpenEvolve 会话。由 v1 进入运行详情，核对实验编号和输入文件。保持阅读器打开，从主对话添加同一复评结果并标注该实验编号。约 2.85 秒观察到 19 节点、19 关系变为 20 节点、20 关系，只有一个 v1。见 openInitial、openUpdated。
5. 在两个会话往返，比较图谱数据。首次点击热升级前遗留的阅读器页签显示选择文件提示（readerAfterUpgrade.png），需在「科研笔记 → 图谱」重新选择视图。PUCT 的两版、OpenEvolve 的一版以及各自的证据均与切换前一致，见 puctBack、openBack、puctAgain。再向 PUCT 添加分片说明，约 3.4 秒变为 22 节点、24 关系，旧版误存的 v2 仍保留，未生成 v3。见 puctFinal。耗时包含界面轮询。

## 复算与范围

解压验收包后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。使用实际图谱页面导出的节点和边，核对前后两个会话、两次运行、每次九个文件的 SHA-256、优选节点、证据增量及旧成果。数据为 R. Quinlan 的 [UCI Auto MPG](https://doi.org/10.24432/C5859H)，CC BY 4.0，转换说明见 proof/source.md。源程序、输入及运行记录复用 150 的真实实验，未重跑搜索或调用模型，本轮的桌面实测为溯源和图谱更新。336 项自动化测试及归档、回放校验通过。

本轮未验证普通聊天自动抽取、所有宿主工具的执行图谱、原版同题逐项端到端、macOS 与跨账号并发。热升级不会自动恢复旧阅读器所在的视图，图谱重绘可能回到起点。当前只关联能匹配运行编号和评分规则的实验记录，普通聊天不会自动写入图谱。

# ScienceDiscovery 0.9.150 长实验看板与科研入口

安装包 SHA-256 为 `3e1777ce210f09e8381b56b958978fdff86a66b8e03fdc11c6b53513e0bcb40b`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 输入框和任务入口

[原版 Composer 菜单](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 提供「程序演进实验」和「研究思路树」。旧插件增加的「阶段」「接续」都已从普通会话移除。beta1 的原生输入框可选择 /idea-tree-team 和 /evolve-design 技能，无法通过公开扩展插槽在内部工具栏添加相同按钮。

在桌面新会话发送「查看研究进度」，点「详情面板 → ＋ → 科研笔记」，看到两份已保存的研究。点返回后在首页打开「更多任务」，从五项中选文献调研，输入框提示如何开始检索。点退出后恢复普通会话。此次只核对入口，无新增检索。另点「已保存的研究」确认能返回同一份清单。恢复研究只载入记录，实验需单独启动。见验收包 entry 系列和 home.png、more.png、saved.png。

## 复现与修改

0.9.149 在启动处理器中请求打开面板。长实验实测点击后 4.05 秒仍无看板，点「查看进展」后 5.89 秒可见。该轮登记会话时因模型服务未在线出现 APIConnectionError，项目候选实验最终成功。旧版截图、计时和导出在 proof/before 与 proof/early.json。不能用短任务结束时看到面板证明长任务能实时自动展开。

通过桌面覆盖安装 0.9.150，核对安装的 240 个文件，宿主对两个清单写入启用状态。宿主直连仍报告 0.9.143，插件自检并调用匹配版本的独立 sdresearch MCP 连接。实验记录中预检和执行均为 0.9.150。未重做全新安装。

每个引擎用一个新会话，先发「查看研究进度」分配工作区，未恢复旧记录。把 proof/auto 内文件放入会话 work 目录。在主对话分别发送 `Evolve：--algorithm puct work/run.json` 或 `Evolve：--algorithm openevolve work/run.json`。确认评估方法后两次基线一致，无效候选被拒绝。在第 2 步点「核对预算」打开右侧看板。此时两份导出均为第 3 步 design，无搜索作业和成果版本。最后点「确认并启动」才搜索，完成时不再请求切换页签。

| 实测 | 首次采样看到看板 | 首次看到复评 MAE | 首次看到完成 | 页签 |
| --- | --- | --- | --- | --- |
| PUCT | 1.25 秒 | 12.78 秒 | 47.15 秒 | 14.22 秒已切到任务，直到完成后仍停留在任务，主动点查看结果才返回历史实验 |
| OpenEvolve | 1.33 秒 | 12.79 秒 | 44.89 秒 | 一直停留在看板，自动出现实测值和历史实验 |

时间从最后一次点击起算，来自界面轮询，不代表准确的计算耗时。proof/*log.jsonl 的 view、task、live、done、fail、history、raw 依次记录实验进展、任务进度、查看进展、查看结果、查看原因、历史实验和复评 MAE 的可见文本。

## 真实数据与复算

[UCI Auto MPG](https://doi.org/10.24432/C5859H)，R. Quinlan，1993，CC BY 4.0。列选取、原始校验值和许可见 proof/source.md。运行[原版 planSplit](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/evolution/dataset.ts) 产生 seed 42 分片，398 行分成训练 258、探索 40、复评 80、留出 20。两个引擎在 bwrap 中各运行六个项目提供的单变量回归程序，未请求模型生成候选。按复评误差选择车重模型 #4，复评 MAE 从 7.87779 降到 3.45181 mpg，留出 MAE 从 6.08116 降到 2.96100 mpg。两引擎均发布 v1。留出集已在之前测试中使用过，仅用于回归验证。排量模型事后复算留出误差更低，不据此重选。

解压验收包，运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`（Python 3.11+）。脚本用标准库重算三个实验的候选、分数、留出误差和成果摘要，核对启动前后记录与界面采样。333 项自动化测试通过，归档和回放检查另附。未在本轮重测模型生成、原版 Desktop 同题全流程或 macOS，不能据此认定全面对齐。

# ScienceDiscovery 0.9.149 首装、专家状态与 Evolve 看板

安装包 SHA-256 为 `46421045494e1cd84d35eca5f9499504beaf7efcdf2f373d7db2c637c4e0af44`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 先配置模型，再开始对话

在「扩展 → 我的扩展 → 创建 → 上传文件创建」导入 ZIP。导入成功后，插件仍可能在准备依赖。首次使用请到「设置 → 模型」配置或选择可用模型。创建任务后可在「详情面板 → ＋ → 科研笔记 → 工具与资源」查看连接状态。首次运行不需要手工执行 pip。

## 首次安装和升级

- 两次分别创建空用户目录，没有 SD 私有环境或用户 pip 缓存。使用同一套测试机系统依赖及 WorkSwarm 源码和 Python 运行环境。桌面使用宿主上传对话框。计时按测试机秒级时间戳及 0.5 秒采样估算，受网络和机器负载影响。
- 147 从提交到三服务通过约 23 秒。见 proof/upgrade/stages.txt。未配置模型，在宿主技能菜单选择程序演进实验后提交本地压缩请求，宿主在派发前提示未配置模型。见 proof/upgrade/submitted.png。宿主 [模型检查](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/server/runtime/agent_adapter/interface_deep.py#L10508-L10526) 在该路径上早于插件接收消息。
- 另一空账号直接装 148。提交时测试机时间戳 1797524569，约第 3 秒开始准备环境，第 18 秒发现独立 Python 环境的校验标记，第 25 秒自检结束。见 before.txt、stages.txt、proof/cleanInstall.txt、proof/cleanVersions.txt。导入中已经能查询 MCP，此时专家数为 0。等待安装完成后再次读取，三项服务直连，PUCT、OpenEvolve 和研究树的 engine_status 均返回 148 和 ready。在这个桌面实例通过宿主 mcp_app.call_tool 取回 Crossref 的 Deep learning 和 arXiv 的 Attention Is All You Need。见 proof/doi_lookup.json 及 arxiv_get_paper.json。这两次读取由测试程序调用宿主接口，未通过模型。
- 在第一账号覆盖安装 148 后点「刷新状态」。两次首装与升级后的 17 项技能、9 份模板、三个 MCP 的工具名清单一致。六位专家已安装。到「专家 → 我的专家」点击「研究洞察汇总」的安装，重新打开工具与资源显示已安装 7 项、待安装 2 项。只改变该项的安装和连接状态。截图和摘要位于 proof/upgrade。专家状态在资源页渲染时查询，未自动安装用户此前停用的模板。

## 从主对话实测启动

测试实例已有会话模型配置，模型转发未开启。通过宿主上传 148 和 149。在每个新任务发送「Evolve：--algorithm puct 优化无损压缩，本地搜索 6 次扩展，要求逐字节还原。 样本：license.txt」，另用 openevolve 替换 puct 复测。将 proof/license.txt 放到该任务的工作目录。点两次「确认，继续」核对基线和预算，然后点「确认并启动」。输入文件来自公开许可证文本。没有请求生成候选，使用引擎的本地参数搜索。不能用这组实验比较两个模型或两个搜索算法的性能。

- 148 启动后约 1.45 秒点「看板」，等待 2.2 秒时两次均未看到面板，稍后再次点击可见。延长间隔后 PUCT 一次可见。见 proof/early 和 proof/search148。只记录观察到的时序，无法判定第一次点击是否丢失。
- 149 只在最后批准按钮绑定打开面板。两次中间确认均未打开。PUCT 和 OpenEvolve 都无需再点「看板」。第一轮 OpenEvolve 在 4.3 秒时面板仍没出现，复查时已出现。第二次计时 4.78 秒读到「查看结果」，5.1 秒读到历史实验。见 proof/repeat、proof/latency.txt、puctBoard.png 和 openevolveBoard.png。宿主在按钮事件返回后处理打开请求。短实验已结束，长实验的自动打开可能滞后。普通消息没有增加打开行为。
- 在此升级实例，宿主直连仍为 143，149 实验使用插件的独立连接，见 versions.txt 和任务 runtimeVersion。两个引擎每次 6 次扩展，复评 5,678 字节压到 2,526 字节，留出 2,839 字节压到 1,443 字节，逐字节还原。最佳候选与基线打平，均保留基线。升级后再次冷启动、卸载恢复及 macOS 未验。最新包未重跑 145 的模型生成实验或整轮研究树。

## 证据校验

解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。使用 Python 标准库检查两组引擎各自的 7 条计分记录、输入摘要、留出字节和还原，核实两篇题录及宿主资源清单。149 的 333 项回归、归档及回放校验通过。首装证据来自 147 和 148，149 验证了升级和实验，尚未在 149 重跑完整首装。未做原版桌面同题对跑。

# ScienceDiscovery 0.9.147 研究恢复、桌面求积实验与原始指标

安装包 SHA-256 为 `73d50fb3bf2917c1d9e51f24b3f5a75605f268f2ca841c2707a319ff58592267`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 常用操作

[原版 Composer 设置菜单](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 有「程序演进实验」「研究思路树」，没有单独的「阶段」「接续」按钮。WorkSwarm 的 [ChatPanel](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/components/ChatPanel/index.tsx#L2729-L2770) 在输入框外提供上下插槽。普通对话不显示「阶段」「接续」。在「详情面板 → ＋ → 科研笔记」选「更多任务」可切换调研、设计、分析、复核或报告。在开启宿主记忆的同一工作区，用空白会话的「已保存的研究」恢复之前的课题。恢复不会自动启动实验。

## 验证步骤

1. 在桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」依次安装 144、145、146 和 147。逐个核对安装目录与 ZIP 内 240 个文件，宿主启用了两份成员清单。宿主直连依然返回 143，独立连接执行实验实测 145。见 installed145.txt、versions145.txt 和各实验 JSON 的 probe、job。
2. 各建一个原生任务，登记 Quad9 课题，未启动研究树。把 proof/quad/ 三份文件放入各自工作目录 work 下。在主对话发送 `Evolve：--algorithm puct work/experiment.json` 或将 puct 换成 openevolve。检查代码，连续两步分别点「确认，继续」，隔离环境实测基线两次，拒绝无效程序。核对预算后点「确认并启动」并点「看板」。实验由 sdresearch MCP 驱动。宿主模型 deepseek-flash 通过本地测试转发连接到真实服务，转发限定任务及请求类型。proof/*-chat.jsonl 仅记请求摘要、时间和状态等，不含鉴权或回复正文。client_gone 也在正常完成后记录。
3. 跑同一份求积清单，输入为区间 [0,1] 上九个等距点。四类函数为指数、余弦、有理函数和多项式。以解析积分为参照，平均绝对误差 MAE 越小越好。总计 10 个分片，4 个探索、4 个复评、2 个测试。梯形基线复评 0.00485586794，测试 0.00784848421。候选按复评分选优，测试结果在选定后计算。

| 插件 | 引擎 | 生成次数 | 服务报告 token | 候选 1 复评 | 候选 2 复评 | 优选 | 优选测试 MAE |
|---|---|---:|---:|---:|---:|---:|---:|
| 0.9.144 | puct | 2 | 8184 | 1.2e-05 | 2e-06 | #2 | 3.562092015e-06 |
| 0.9.145 | openevolve | 2 | 11870 | 1.158802442e-05 | 1.843917053e-06 | #2 | 3.562092015e-06 |
| 0.9.145 | puct | 2 | 11993 | 1.158802442e-05 | 1.843917053e-06 | #2 | 3.562092015e-06 |

144 复现上游事件把原始指标舍入至小数点后六位，低于 0.0000005 的正误差可能变为 0。145 在插件内只对有限原始指标取消舍入。归一化计分与选优未改。基线引用试跑，候选引用复评事件，旧记录缺值不回推。用安装目录内的 experiment.summary 从各自真实状态导出 get_evolve_run 所用摘要，见 *-summary.json。本次未单独用模型调用查询工具。

## 失败和复算

最初 143 的 PUCT 计划三次扩展，第二次服务 HTTP 200 但输出截断。未发布成果。见 puctInterrupted.png、proof/interrupted.json、proof/initial 和 proof/partial.txt。事后用原版评分器复算当时唯一完整候选，其测试误差约 2.95e-7，仅供排查。随后限制为教材复合公式并缩至两次扩展，评估器及分片未换，测试数据已经看过，不能作为全新盲测或算法优劣依据。

解压验收包，在有 bubblewrap 的 Linux 上先检查候选代码，再执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/replay.py`。复算器独立实现解析值，隔离执行各份代码，核对生成次数、归一化分数、原始指标、留出结果、优选和成果哈希。复算器额外算出的非优选测试值仅供审计。原版对照用 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) Python 服务环境执行 `python3 proof/original.py <原版源码目录> puct144.json puct.json openevolve.json`。原版脚本评分器与分片模块哈希见 original.txt。145 通过 328 项回归测试、归档和回放校验通过。离线校验不计作桌面操作。

## 图谱和跨会话恢复

- 145 在 PUCT 运行时打开「科研笔记 → 图谱」，不刷新不切走。读到 2 个节点、1 条关系。实验完成后自动变为 7 个节点、6 条关系，问题关联到 v1 candidate.py。见 puctGraphBefore.png 与 puctGraphAfter.png。打开搜索回放和 OpenEvolve 成果溯源。图谱只截取阅读器正文。
- 退出 Evolve 后，普通对话无工具条。实点「更多任务」和「已保存的研究」。145 在已有研究时仍让人选择一份进度，但为了保护当前课题，实际只显示「忘记」。146 根据会话内容给出正确操作。溯源页单列实验编号，说明引擎使用的散列属于评分规则，代码另有完整哈希。见 taskMenu146.png、saved146.png 和 trace147.png。
- 146 在个人工作区保存 PUCT，点新建任务，输入「查看研究进度」，打开「详情面板 → ＋ → 科研笔记」，点击第一项的「恢复研究」。恢复的副本与原始成果一致，但自动进入了研究报告。见 resumed146.png。147 再次创建空白任务，按相同步骤操作，退出前已关闭的模式不会再次激活，显示成果 v1。见 list147.png、recover147.png、restored147.png。老会话若已切为报告模式不会强制改变。
- 147 还实点原实验及两份恢复会话的 Evolve 页签。proof/recovered.txt 依次为 147 恢复、146 恢复、PUCT 原件、OpenEvolve 原件，记录会话尾号、模式、状态、版本数、任务 JSON 和源码的 SHA-256。四份完整任务信息及对应成果均与升级前相符。宿主直连仍为 143，独立自检报告为 147。147 安装后 240 个文件核验、331 项测试、归档与回放检查通过。

## 范围

真实双引擎模型生成发生在 145。146、147 只改交互、恢复、溯源展示和版本配置，在桌面上复用真实记录，未重发付费生成请求。未在原版 Desktop 上用相同清单重新设计和运行实验，未验证 macOS、用户本机、此版全新冷启动或跨设备同步。本轮没有运行研究树扩展。图谱只验证本次完成实验时自动更新，不代表所有来源都已覆盖。

# ScienceDiscovery 0.9.143 本地压缩实验、MCP 版本与升级

安装包 SHA-256 为 `07c8c9215bd8de2b94064fbda6befa1f21e32e77060afa9800afe8839f0627d3`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 可复测步骤

1. 已装 141 时通过宿主 mcp.show 核对注册路径，直接调用 sdresearch.engine_status，三个算法都返回 136。在测试账号无活动实验时通过 mcp.disconnect 和 mcp.connect 单独重连该插件自带的本地服务，宿主报告成功，版本仍为 136。见 old.txt、reconnect.txt、direct.txt。发布包不会主动断开服务。
2. 桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」先升级 142。首次把文件放入旧的 projects 目录，当前无项目会话报缺失。改放在当前会话的工作目录根下，原设计可重试。142 的本地 PUCT 搜索完成，但设计说明尝试向已关闭的模型服务请求回复，主会话出现 APIConnectionError。见 earlier/missing.png 和 earlier/puctBoard.png。
3. 升级 143，核对 240 个文件，两个子插件清单由宿主写入启用标记。保持模型转发服务关闭。两个新任务分别输入「Evolve：--algorithm puct 优化无损压缩，本地搜索 6 次扩展，要求逐字节还原。 样本：license.txt」和把 puct 替换为 openevolve 的同一句话。在两个宿主会话各自的工作区放入同一份 11,356 字节的 [原版许可证](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/LICENSE)。点「确认，继续」两次，核对试跑和本地预算后点「确认并启动」，进入「看板」。见 puct 和 openevolve 开头的截图。
4. 两次均由 143 的独立 stdio 连接执行，计分记录和看板的运行版本一致。每次生成一个 v1，模型候选调用数为 0。输入均分 8 片，探索占 2 片，复评 4 片，留出 2 片。两种引擎在此本地模式用同一组固定参数候选，不能以此比较模型生成能力。两个引擎都保留 zlib 6 原样基线。复评 5,678 字节压到 2,526 字节，zlib 9 的结果打平，其他参数均更大。留出 2,839 字节压到 1,443 字节。没有相对基线的提升。
5. 解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。后者只用 Python 标准库，核对输入 SHA-256、两个引擎共 14 条复评记录的字节数和得分、每个复评分片的逐字节还原以及留出集的基线和优选。完整计算记录来自桌面会话。不同平台的压缩库版本可能改变输出大小。
6. 在 OpenEvolve 会话打开「科研笔记 → 工具与资源 → 检查图谱」，热升级后返回 11 个节点、10 条关系，使用 143 独立连接。见 hotGraph.png。测试实例第一次退出时宿主日志报告 WorkerShutdownIncomplete，进程组中残留已结束的 esbuild，不能认定正常退出。启动桌面时原会话首次点击看板超时，等服务加载后重新点击成功。见 shutdown.txt、coldEntry.png、coldBoard.png。两次已完成实验的完整 job 记录重启前后一致。冷启动后直连三个算法均为 143，重新检查同一会话图谱得到相同节点与关系数，标为宿主直连。见 persistence.txt、coldVersions.txt、coldGraph.png。另在新会话用同一文件复跑 6 次 PUCT 扩展，看板和落盘记录均为 143 宿主直连，复评和留出集重算一致。见 coldPuctBoard.png。

## 尚未覆盖

326 项回归、归档及回放检查通过。仅验证本地参数搜索和服务选择。没有在 143 重新验证真实模型生成候选、通用程序搜索、完整研究树轮次或 macOS。版本校验只保护插件提交和接收的结果。其他客户端直接调用未刷新的宿主 MCP 时仍可能命中旧进程。

# ScienceDiscovery 0.9.141 主对话与实验确认

安装包 SHA-256 为 `2a40b5d7ccd8270a40ce3dfc8de638b239e30e12410d42ef910e2ce1c3f233a4`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 入口

[原版 Desktop](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 在输入框设置里提供「程序演进实验」和「研究思路树」。原版没有常驻的「阶段」和「接续」。插件沿用 129 版的入口，在输入框中通过 /evolve-design 和 /idea-tree-team 选技能，或者在「科研笔记」选任务。保存的研究和更多任务在笔记中。下面的防误触规则为插件实现，未对原版做同句行为认定。

## 复现与修正

1. 136 在日晷展板改写任务中输入「继续」，第 1 步变成第 2 步，见 before.png 和 beforeContinue.png。137 和 138 保护了步骤，但真实模型在第 2 步就提示点「确认并启动」。见 preContinued.png 和 intercontinued.png。139 由本地直接按当前卡片提示。此后仍发现退出模式、询问日晷原理再发「继续」时，模型把话题带回旧实验，见 staleAnswer.png。140 拦下简短回复触发的科研工具后，仍出现同样的跑题，见 staleAnswer140.png。
2. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装 141。核对 240 个文件，两份子插件清单由宿主添加启用标志。退出过的会话升级后保持普通聊天。在「科研笔记 → 程序演进实验」找回原草稿，待确认事项回到第 1 步，未沿用升级前的授权。见 install.png、afterUpgrade.png、restored.png。
3. 同一草稿，点「确认，继续」进入第 2 步。发「继续」只收到第 2 步提示。再次点击进入第 3 步，发「确认」只提示核对后点击「确认并启动」。见 checkpoint.png、continued.png、budget.png、confirmed.png。两次本地提示没有发起模型请求。核对设计、研究分支和成果历史摘要，无任务、无新增评分、无版本写入。没有点击最终启动。
4. 点 × 后，主对话询问日晷的原理，再发「继续」。141 在用户明确退出后通过宿主 prompt.context 标记当前为普通聊天，模型继续讲解日晷，未提到审批，实验状态保持 off。见 exit.png、plainNode.png、ordinary.png。验收只核对话题和实验隔离，未校审模型的日晷表述。
5. 另建会话登记刻度板的研究树，发「继续」保持待启动。见 registered.png、treeContinue.png。发「接着说」，deepseek-flash 回答刻度间隔测量方法，点 × 后回到普通聊天。见 treeTalk.png、treeExit.png。模型给的数字是举例，没有执行测量。141 的 6 个 HTTP 200 包含这三次对话的 3 个流式请求和 3 个非流式请求。

## 证据与边界

在验收压缩包解压目录执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。状态摘录由已安装插件的会话记录生成，核对设计、分支、成果三个字段的 SHA-256。preDialogs 为 137 至 139 的排查记录。dialogs 前 4 个请求来自 140，其后为 141。日志只保存测试请求摘要、时间、返回状态和流事件，包含辅助请求，HTTP 次数不能视为实验轮次。guard 仅表示请求文本含对应词句，可能来自历史。client_gone 和 client_end 表示客户端连接状态。没有把提示、测试样例或模型讲解当成实验成绩。

322 项回归测试、安装包检查和两种算法的回放检查通过。当前版进程自检 PUCT、OpenEvolve 与研究树就绪。热更新后宿主直连仍返回 136，见 versions.txt。141 未重新执行完整搜索、跨版本冷启动、macOS 或原版同题对照。普通聊天仍可能受模型与会话历史影响，单例不保证其他模型行为。

# ScienceDiscovery 0.9.136 实验历史、回放、图谱与重启

安装包 SHA-256 为 `c2be47a7acc8cc45579af353151e6873d3f560d1e4afdaf27a5a62d6a5fdf070`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 从已有成果找回实验

本轮继续使用 135 版实测的 Auto MPG 会话。两次实验均来自第 9 个研究树节点。原始结果见 135 版记录，未发起新一轮搜索或模型生成。

1. 在「科研笔记 → Evolve → 历史实验」点击 v3 的 PUCT 或 v4 的 OpenEvolve。核对版本、算法、研究节点、任务目标和留出 MAE，均为 2.88228 → 2.88228。点「查看假设与完整任务」可展开原假设。见 historyList、replay3、replay4、source4。
2. v3 用 2 倍速回放，观察进度从 1/4 到 4/4。v4 用进度条选到候选 #2。两个实验各有 4 个已计分候选，其中各 2 次正文重复。v3 的 #4 和 v4 的 #2 分别与各自实验的 #1 正文相同。见 repeat3、repeat4。比较跳过文件开头单独成行的说明字符串和首尾换行。没有合并模型调用、候选或评分，也不判断不同代码是否等价。
3. 打开「图谱」，搜索 OpenEvolve，点 v4 查看任务、节点编号、留出结果。点「时间、校验值与正文摘录」核查来源。见 v3Graph、v4Graph、detail。图谱保留 37 个节点、55 条关系。
4. 从「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装。核对 240 个文件，仅允许宿主设置成员启用状态。检查宿主 MCP 时，热升级后仍直连 130，插件使用匹配的 136 服务。退出并重开桌面端，宿主直连 PUCT、OpenEvolve 和研究树均报告 136 且自检就绪。重开会话再次定位两份成果。4 份成果、2 项实验和研究树的序列化哈希在升级前、升级后、重启后均一致。历史实验仍显示实际运行版本 135。

## 面板收起复查

135、136 和冷启动后的 136 分别在同一会话交替点 v4 和 v3 各 12 次。36 次均能在关系中定位「实测」，无 iframe 卸载。回放时点击、键盘调整进度或截取可见区域也没有触发。另用 Playwright 对超过窗口高度的回放元素连续截图，捕获一次 Electron 视口从 1519 × 959 变为 1 × 1、iframe 卸载、视口恢复的事件序列。见 proof/longshots.json。宿主 [响应式布局](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/hooks/useResponsive.ts#L81-L110) 在窗口不足以容纳工具面板时会临时收起面板。此次观察符合该行为，无法确认上轮现象也由此引起。没有改动宿主。

## 复核与限制

解压后执行 `sha256sum -c SHA256SUMS` 和 `python proof/check.py`。检查真实快照哈希、关系、版本及窗口事件。318 项回归测试和归档、回放检查通过。未在 macOS 复测、未验证其他屏幕比例或原版桌面同题回放。跨版本热连接仍有差异。

# ScienceDiscovery 0.9.135 研究树节点实验与独立复算

安装包 SHA-256 为 `1f6d736cd69972801ab571bd10d95959da4889ea63d42cc2227f4aad37fc02f9`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 实际操作

- 延用 134 的留出集研究。研究树第 9 个节点（内部 ID 8）讨论分组验证。研究树的模型评分为 7.925，单独记录。点「如何验证节点」查看当前节点的两条命令，点「收起说明」关闭。帮助按钮只在显示树操作栏时可用，另一个会话验证见 help 和 closedHelp。输入「节点 9」可切回对应节点，见 returnNode。
- 第一次在 134 主对话发送「验证节点 9：work/split135/run.json」，使用 proof/experiment。逐步核对基线、评估方法、预算，确认启动。PUCT 对两个模型候选计分，第 3 个回复被截断。没有新增成果，没有把截断回复送入评分。见 entry、design、probe、budget、progress、cut 与 interrupted.json。
- 在扩展管理上传 135，核对 240 个文件，仅允许宿主设置两个成员的启用状态。旧实验仍显示两项计分。见 install 和 upgrade。本次改为只优化六个特征距离权重，固定数据、分组、归一化和基线。输入代码接口和评估器均已更换，属于新实验。
- 将 proof/weights 目录放入当前会话 work，发送「验证节点 9：work/weights/run.json」。看板先显示清单目标，再显示假设，4 次扩展不再提示无效的「并行 2」。核对评估器后点「确认，继续」，bwrap 两次基线复评一致，拒绝坏程序。再点「确认，继续」，核对模型、预算并点「确认并启动」。保持图谱打开。实验中 25 个节点、33 条关系，点实验能看到「关联实验」。完成后自动更新为 31 个节点、43 条关系，保存 v3。见 weights、puct 系列、draftGraph、link 和 autoResult。
- 同一会话再次发送相同命令，再发送「OpenEvolve」。按相同顺序批准，生成 v4。打开搜索回放和成果溯源，回研究树查看节点 9 两条实测，图谱为 37 个节点、55 条关系。见 open 系列、replay、trace、back、postGraph 和 postVersion。首次点图谱 v4 时面板关闭，重开后可定位「实测」，尚未稳定复现。

## 真实结果

通过 sdresearch 0.9.135 执行，两次各向 deepseek-flash 发出 4 个生成请求。每次都只得到两组不同权重。PUCT 复评最好的新权重 MAE 为 2.43975，OpenEvolve 为 2.66149，均高于基线 2.40559，两个引擎都保留基线，测试分片 MAE 均为 2.88228。未取得改进。调用数与独立方案数不同。原回复截断的问题仍可能出现，135 不会自动改写用户的实验。

从公开 UCI Auto MPG 的 398 行记录按年份、产地组成 39 组，分配到十折。每次使用其余九折训练。引擎在十折中使用 4 折探索、4 折复评、2 折测试。测试分片没有参与择优，但各折的训练行会重叠。另用等折大小的随机划分比较同一基线，十折整组留出 MAE 2.63719，随机留出 2.46256。该差异仅代表这一数据集和划分，无法证明普遍偏差或聚类强度与误差的关系。对全部候选的额外复算为事后分析。

解压后用 Python 3.12 运行 `python proof/check.py puct open`。脚本只读取字面量权重，独立计算最近邻及误差，不执行模型源码。验证原始 CSV、分片、程序哈希、实际调用记录、节点、v3 与 v4。数据来源及许可见 proof/source.md。可用 `sha256sum -c SHA256SUMS` 检查验收包内容。

316 项回归测试和归档、回放检查通过。热升级后宿主直连仍为 130，实际实验由插件选择匹配的 135 服务。历史列表与搜索回放仍可能截断长假设，主对话切换节点后有时只显示「看板」。本轮未做 macOS、原版桌面同题运行或全新账户验证。

# ScienceDiscovery 0.9.134 研究树恢复与材料溯源

安装包 SHA-256 为 `a35607976e531d2fb73181b34b29d9dcfb073c7eecfc2ce24c67e7f4c18e44a7`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 主对话登记课题

先在会话查文献并将题录记为证据。本次使用上轮通过文献 MCP 获取的 Crossref 题录 Deep learning（10.1038/nature14539），只有元数据。进入同一分支，在主对话发送「研究树：同样的训练样本下，留出集划分怎样影响泛化误差估计？请只登记课题，等待我点击启动。」点当前强度修改研究参数，点「启动研究」运行一轮，在右侧科研笔记观察进度。单独登记不执行评审。保存成果后在「图谱」点论文，「研究材料」关联的是启动时传入的文献，不能据此认定论文支持相关假设。

## 两次实测

1. 第一会话研究用留出集区分泛化与记忆。0.9.132 选择快速、节点上限 5，图谱保持打开，从 6 节点 7 关系更新为 9 节点 10 关系。13 次 deepseek-flash 请求后得到 3 个树节点，两份候选的模型评分为 7.5 和 7.675，保存 v2。见 topic、limits、before、autoNodes、work、first 截图。
2. 热升级 133，核对研究 ID、冻结材料、模型、评审及报告相同。点击继续，发出 1 次模型请求，剩余限制下无合法新候选，仍为第 1 轮，未生成新版本。旧版显示已完成。安装 134 后显示提前结束、1/2 轮和原因。原报告哈希未变。见 upgraded、source、oldStatus、install、early。
3. 第二会话在 133 登记留出集划分课题。134 选择快速、节点上限 10，生成 9 个节点。模型汇总时点击暂停。前 11 次请求有 10 次完成，第 11 次的迟到响应没有改变暂停快照。点击继续后再发出 9 次请求，首个请求与中断请求内容哈希相同。已保存的 9 个评审环节逐项核对哈希，全部一致。第 1 轮保存为 v2 后暂停，未启动第 2 轮。候选 4、8 的模型加权评分为 6.875 和 7.925。见 ready、params、current、pausing、paused、resumed、finalTree 和 finalTrace。图谱通过 134 版 sdresearch MCP 返回 24 节点、31 关系，界面可从文献定位到研究根节点。见 finalGraph、finalPaper 和 proof/memory.json。
4. 解压验收包，运行 `sha256sum -c SHA256SUMS` 和 `python proof/check.py`。在已安装原版依赖的环境运行 `python proof/compare_original.py 原版源码目录 initial.json finished.json`。使用 [原版 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的研究树模板和校验器，4 个候选各 5 个环节通过，按科学有效性、证据准备度、可行性 40%、35%、25% 复算一致。模型评审分数不代表实测泛化误差。

## 范围

安装文件核对 240 项，两个成员清单允许宿主启用标记。313 项回归测试通过，另有归档与回放检查。热升级后 WorkSwarm 的 MCP 直连仍报告 130，插件自动使用版本匹配的 134 进程。自检就绪不等于实验已运行。本轮未重跑 PUCT、OpenEvolve、原版桌面同题对照、macOS 或多用户隔离测试。

# ScienceDiscovery 0.9.132 原生文献检索和证据图谱

安装包 SHA-256 为 `bc1077be9e1b0e85c109d1a007b9481dc41598a7043fd819ef16180f7c53bc54`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 从输入框查一篇论文

直接发送「查文献 doi：10.1038/nature14539」。也可输入 `/literature-searcher` 选择「文献检索」技能，再输入「：查文献 doi：10.1038/nature14539」。在回复下方点「查看文献」，检查作者、年份、DOI 和证据等级。点击「记为证据」后，图谱通过「题录来源」关联这篇论文和分支证据。先前生成的成果不会自动引用后来保存的证据。

## 真实桌面记录

1. 原版 Desktop 在「文献调研」中有可编辑的选题，见 130 的原版对照。插件以宿主技能选择器进入，尚无同款预填。130 选择文献检索技能，发送上述 DOI 请求。模型先查 DOI，随后改用五库模糊搜索。结果卡混入 4 条无关题录，v1 也收录了这几条。见 selector.png、beforeCard.png 和 proof/before.json。
2. 在扩展管理中从 130 升级 131，同一技能与 DOI 实查只保留一条。另测直连 131 的 Crossref 关键词接口，精确筛选后没有返回这条题录。132 对完整 DOI 改用 Crossref 单篇接口。两个版本的已安装文件均与 ZIP 比对，两个成员清单由宿主开启。见 installed.txt 和 proof/installed131.txt。
3. 在 132 重新打开 131 的原会话。之前保存的证据直接连到论文，旧图谱 6 节点 6 关系，升级后 6 节点 7 关系，保留原有关系。见 upgrade.png、proof/graph131.json 和 proof/graph.json。
4. 新建任务，选择文献检索技能并输入「：查文献 crossref：10.1038/nature14539」。真实调用 deepseek-flash 和 sdliterature。只返回 LeCun、Bengio、Hinton 于 2015 年的《Deep learning》，证据等级为题录。见 afterDraft.png、result.png 和 records.png。保持图谱打开，在会话中点「记为证据」，5 节点 5 关系自动更新为 6 节点 7 关系。点论文再点关联记录跳到证据。见 prior.png、updated.png、paper.png 和 evidence.png。点「溯源」检查 v1 保留了检索记录，生成后增加的笔记没有写回旧成果。见 trace.png 和 proof/latest.json。
5. 单独从已安装 132 启动本地文献 MCP 实查。无效编号返回错误，doi、all、crossref 各返回一条正确记录。五库联合查询中 Europe PMC 未响应，未将其计作命中。见 proof/stdio.json。310 项回归通过。解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py` 可核对记录、正文摘要和图谱关系。

## 范围

模型请求经本机临时转发，仅保留请求摘要、模型、时间和响应状态。验收脚本核对保存的记录，不会重新发起付费调用。此次只核对一个 DOI，未取得全文。热升级后宿主直连科研引擎仍为 130，插件走 132 进程，详见 versions.txt。未在 132 冷启动或重跑 PUCT 和研究树，未验证 macOS 发行版。

# ScienceDiscovery 0.9.130 原版入口和科学记忆检查

安装包 SHA-256 为 `27129ec2fd36542927724c96795a1ba0c3ec86240d419ad0848a151d283dcb1d`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 原版 Desktop 实测

使用 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 的 Desktop 源码，在 Chromium 中运行桌面视图，连接本地 API、演进与记忆服务。使用隔离的测试数据。

| 操作 | 观察到的行为 | 截图 |
|---|---|---|
| 打开输入框的会话设置 | 两项研究入口和专家。没有「阶段」或「接续」按钮 | originalSettings.png |
| 选研究思路树 | 可以设模板、强度、方向、深度和节点数。空白会话尚不能单独保存参数 | originalIdea.png |
| 选程序演进实验 | 可选 PUCT 和 OpenEvolve，有检查点确认及「填入输入框」 | originalEvolve.png |
| 首页选文献调研，再点研究现状综述 | 出现四个选题，点选后将问题填入输入框，未发送 | originalQuick.png、originalPrompt.png |
| 设置中关闭科学记忆，再打开并重新检查 | 关闭时不显示检查状态，开启后显示运行正常 | originalOff.png、originalOn.png |

## 插件桌面验收

1. 从「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装。对照 ZIP 的 239 个文件，两个成员清单由宿主写入启用标记。见 install.png 和 installed.txt。
2. 进入之前的日影研究，在科研笔记的「工具与资源」点击「检查图谱」。通过 sdresearch 调用 memory_graph，检查结果为 6 个节点、5 条关系，点「查看图谱」看见研究问题、证据、实验设计和报告。见 checked.png 和 beforeOff.png。
3. 保留阅读器标签，回到工具与资源关闭图谱，原图从阅读器消失，重新点击图谱仍提示已关闭。切换到日晷展板会话仍为关闭，返回后重新启用、检查和查看，数量和内容恢复。见 disabled.png、paused.png、other.png、enabled.png 和 restored.png。
4. 再次关闭后完整重启 Electron。通过「详情面板 → ＋ → 科研笔记」重新打开工具与资源，开关仍为关闭。启用、检查并查看，恢复到同一分支，6 个节点和 5 条边与原数据相同。见 beforeRestart.png、afterRestart.png、probeCold.png 和 coldView.png。
5. 热升级后宿主登记 130，直连仍返回 125。插件在确认宿主服务已启用后使用当前版本的 stdio 进程。重启后直连的 PUCT、OpenEvolve 和研究树均为 130 并报告就绪。见 versions.txt、proof/reopened.json 和 proof/after-restart.txt。单独核对数据时直接调用了 MCP，界面开关不控制工具权限。
6. 解压验收包，运行 `sha256sum -c SHA256SUMS` 以及 `python3 proof/check.py`。对比 129、热升级、冷启动后的图谱，复算 v1 报告正文 SHA-256。305 项回归测试和控件结构校验通过。

## 仍有差距

开关控制本机账号下的会话和项目图谱视图，不会删除记录、关闭 WorkSwarm 记忆或关闭 MCP 服务。图谱来自科研记录，普通聊天不自动抽取。没有验证多端同步、多个账号并发操作、服务主动断开和完整引用追踪。宿主没有同款输入框设置菜单扩展位置，原版快捷选题自动填入输入框尚未对齐。本轮没有请求新模型回复或启动搜索，图中实验设计仍待确认。Linux 开发环境的结果不代表 macOS 发行版。

# ScienceDiscovery 0.9.129 原生输入和图谱更新

安装包 SHA-256 为 `b90860a4fe9d01102abfce8880056fb684840f4dc8fcbbae2af308303243631c`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主，未增加独立前端。

## 入口对照

[原版 Composer 设置菜单](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/Composer.tsx#L628-L664) 有「程序演进实验」「研究思路树」，没有单独的「阶段」「接续」按钮。WorkSwarm 的 [ChatPanel](https://github.com/openJiuwen-ai/jiuwenswarm/blob/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753/jiuwenswarm/channels/web/frontend/src/components/ChatPanel/index.tsx#L2729-L2770) 在输入框外提供上下插槽。普通聊天已去除整排按钮。框内用宿主技能选择器，或打开「详情面板 → ＋ → 科研笔记」。已有页签时直接选择。更多任务中可选调研、分析、复核等。保存和恢复进度放入科研笔记。研究期间保留当前任务的退出、确认或暂停等必要操作。

## 桌面验收与证据

1. 桌面扩展上传 ZIP 连续升级 125、126、127、128 和 129。125 进入普通会话会显示四个按钮，图谱只显示主问题。登记课题后名称已变化，仍无关系。见 before.png、blank125.png、tree125.png。126 中间版本的菜单触发器未通过宿主校验，空状态插图还会占用绘图位置，均在 127 修正。旧技能显示名沿用宿主，未强制覆盖。
2. 127 在本次个人模式会话选择两种技能，观察到正文前出现技能名，但最终没有创建任务。128 添加受限兼容处理，检查宿主已启用、来源和正文匹配的插件技能，只识别两类起始意图。建议在选择技能后输入中文冒号再输入任务。普通文字若恰好以同名技能和相同意图开头也可能被识别。不会将该兼容路径用作实验确认。
3. 128 保持阅读器打开，从初始课题和一条已添加的证据出发，选择 /idea-tree-team，登记日影问题。图谱从 2 节点 1 关系变成 3 节点 2 关系。选择 /evolve-design，输入改写目标及原稿。主对话出现 PUCT 确认第 1 步，图谱自动变为 4 节点 3 关系。筛选实验节点可见「设计中」。见 evidence.png、tree.png、treeGraph.png、evolve.png、evolveGraph.png、checkpoint.png 和 draft.png。以上操作只登记课题和实验，不消耗实验预算。
4. 选择「科研笔记 → 更多任务 → 研究报告」。首次请求遇到测试转发器限额和断连，未生成版本，见 failedReport.png。恢复测试连接后再次请求短报告。真实 deepseek-flash 流式返回正文，图谱自动变为 5 节点 4 关系，点击成果核对原文。见 more.png、report.png、trace.png 和 proof/shadow-chat.jsonl。测试转发器只在本机转发本题请求，已停止。计数包含宿主附带的非流式请求，不把它算作第二份成果。
5. 129 同步安装说明，重新上传安装，逐文件核验 239 项。进入原会话，普通聊天无科研工具条，原始图谱内容与升级前一致。见 install.png、installed.txt、chat129.png、notebook129.png、reopened.png。点「研究思路树」，打开图谱，在对话发送「添加证据」记录 45° 等长推论，保持图谱打开，不点击刷新。图谱从 5 节点 4 关系增至 6 节点 5 关系。见 beforeNote.png 和 afterNote.png。退出后原实验仍是待确认草案，无运行结果。
6. 两版通过本机 sdresearch 的 memory_graph 实际读取状态。解压验收包，运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py` 核对报告正文、记录关系、升级一致性及新增证据。303 项回归测试通过。32 组控件由宿主 schema 校验通过。

## 未覆盖

仅核对了原版本次涉及的菜单源码，未在原版 Desktop 重跑同题。本轮未启动新的 PUCT 搜索，未对多会话同时打开图谱、跨设备同步及发行版做验收。图谱基于科研记录，普通聊天不自动抽取。当前课题中的研究树拓扑和未入选文献映射已做代码测试，尚缺同场桌面实测。项目图谱只合并明确保存的研究。升级后宿主直连 MCP 仍指向 125，插件调用使用 129 的 stdio 进程，见 versions.txt 和 proof/updated.json。系统插件不能向宿主原生设置菜单注入两个同款按钮。

# ScienceDiscovery 0.9.125 独立评审模型

安装包 SHA-256 为 `d094ddc8ebbde2dadf060697b156cfe11b509f254efb9ec582825299d0fdc6ee`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14，未修改宿主。对照 [原版 Evolve 技能](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/skills/evolve-design/SKILL.md)、proposal.ts、preflight.ts、probe.py。实际运行原版评分与导入函数，本轮未在原版 Desktop 再做同题生成。

## 从桌面操作到成果

1. 在测试配置的「设置 → 模型」中添加 SD-Judge-Qwen，使用 qwen3.8-flash，保留会话中的 deepseek-flash。见 models.png、proof/models.json。两项配置指向本机临时转发器，仅放行本次测试请求并转发至真实模型接口。验收材料保留模型名、请求哈希、HTTP 状态和分值，省略密钥和请求正文。
2. 从「扩展 → 我的扩展 → 创建 → 上传文件创建」升级 123 至中间版 124。进入上次的日晷会话，输入「重试实验」「评审模型：no-such-reviewer」，点击「确认，继续」仍在步骤 1。发送「评审模型：SD-Judge-Qwen」后恢复。见 missing.png、refused.png、selected.png 及 proof 下的同名记录。更换量表和参考材料，明确区分日影转向与日晷读数偏差。124 在预算前无法判定唯一默认模型。宿主已保存当前会话的单模型 ID，返回的名称为空，见 version124.png、proof/session.txt。
3. 同一界面升级至 125，核对 239 个安装文件，两个启用标记由宿主写入。见 install.png、installed.txt、versions.txt。自检显示宿主登记 125，直连仍是 123。插件使用本版 stdio 服务。原会话再次确认后，预算页列出两个模型、材料范围和最多 40 次总请求。选择「确认并启动」，OpenEvolve 生成 1 次、评审 21 次，写入 v3。见 openBudget.png、openResult.png、trace3.png 及 proof/openResult.json。
4. 完全退出再启动，宿主 MCP 直接调用的三个引擎都返回 125。核对 4 项 MCP、17 项技能和 9 项专家登记，见 proof/boot.txt、boot.json、hot.json。打开原会话，核对 v3 与重启前一致。发送「重试实验」「改用 PUCT」，复查预算并批准。PUCT 生成 1 次、评审 22 次，写入 v4。见 afterBoot.png、puctBudget.png、puctResult.png、trace4.png、proof/puctResult.json。两组均由 deepseek-flash 改写、qwen3.8-flash 盲评。两次量表校验均为原稿 0.4、空泛对照 0。入选稿均为 1.0，未将读数偏差直接归因于影子转向。
5. 在成果溯源点「导出研究包」并下载 summary.sdresearch。核对全部 8 个清单对象与 4 版成果，原版研究包库完成内存导入和流式导入。仅包含本次科研状态与成果，没有会话全文。
6. 停用测试转发器，重试至第 3 步，在「设置 → 模型」删除刚添加的 SD-Judge-Qwen，回到原会话点击「确认并启动」。退到第 1 步，提示评审模型不可用，无新成果。显式输入「评审模型：会话模型」解除阻止，然后取消本次设计。见 deleteBudget.png、deleted.png、removed.png、reset.png 和 proof/afterDelete.json。原会话的模型配置保留。

## 复核和限制

解压验收包，运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本核对请求计数、角色、评分卡、原始数值、中位数、总体标准差、成果和删除后的阻止状态。已构建原版并将 O 设为该源码目录时，可运行 `node proof/original.mjs "$O/services/api/dist/evolution/scorecard.js"` 和 `"$O/node_modules/.bin/tsx" proof/import.mts`，对照 proof/original.jsonl 和 proof/import.txt。复算使用已记录的评分，不保证重新生成得到相同文本。

299 项回归测试通过。仅在 Linux 开发环境运行两组单次扩展，未验收发行版安装、多轮独立评审和模型组。单模型回读依赖该标签宿主的会话选择存储。原版评分检查提示 no_constraints，当前量表没有硬性否决条件。独立模型也可能误判。升级后原始 MCP 连接仍可能指向旧进程，插件自检和任务切换只能覆盖插件内调用。

# ScienceDiscovery 0.9.123 文本盲评与失败恢复

安装包 SHA-256 为 `b0a125e566a2a24e0321e865df50dfafc98308a52fad50307c0ac346025aa418`。实测使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Linux Debian 13、Xvfb、Electron 43.7.6、Python 3.12.14，未修改宿主。对照 [原版 Evolve 技能](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/skills/evolve-design/SKILL.md)、proposal.ts、preflight.ts、probe.py。实际运行原版评分与导入函数，本轮未在原版 Desktop 再做同题生成。

## 桌面步骤与证据

1. 在 WorkSwarm 点「扩展 → 我的扩展 → 创建 → 上传文件创建」。测试配置从 0.9.120 依次升级至中间版 121、122 和交付版 123。install.png、installed.txt 核对 239 个文件，两个启用标记按宿主写入值校验。versions.txt 显示 123 注册成功，宿主仍直连 120。插件自检发现差异后，为当前任务使用新版 stdio 服务。完全退出后重开，proof/boot.txt 三项引擎均返回 123。proof/hot.json 和 boot.json 核对 4 个 MCP 服务的工具清单。
2. 发送日晷科普任务，在输入框下点击 Evolve。输入「改写日晷科普展板文本，不超过90字。保留日晷借助日影指示地方太阳时，补充地球自转使影子方向改变，说明日晷读数通常与钟表时间不同，阴天可能看不清。|日晷借助日影指示地方太阳时。」。竖线后是原稿。先在 121 输入失效量表，任何非空文本都打 5 分。批准后模型确实打了八次 5 分，拒绝启动搜索，成果数量为 0。见 proof/flat.json、flat-grade.jsonl、flatFailure.png。
3. 中间版测试限流导致聊天请求 429，关闭测试转发后未匹配草案的消息返回 403，截图中保留旧消息。发现编辑量表会触发额外聊天，以及 122 的重新验证按钮与校验标识不一致。在 123 点击「重新验证」回到第一步，获得新实验 ID。预算没有继承。转发关闭时主对话仍可编辑「量表：…」及「参考材料：…」。见 retry.png、edit.png、proof/retry.json。评分标准见 proof/puctResult.json 的 job.rubric，参考原文见 proof/reference.txt。
4. 主对话点击两次「确认，继续」，检查原稿、量表、参考材料、4 次基线与 4 次空泛文本对照、模型和 40 次请求上限。点击「确认并启动」。PUCT 在热升级状态通过 sdresearch.evolve_run 实测 1 次扩展，服务返回 0.9.123。记录 v1，见 puctProbe、puctBudget、puctStart、puctProgress、puctResult 截图和 proof/puctResult.json。
5. 完全退出并重开 WorkSwarm。进入原会话点「看板」，v1 的 job 与重启前一致。发送「重试实验」「改用 OpenEvolve」，沿用原稿和量表，重新确认后完成 v2。见 afterBoot、openEdit、openProbe、openBudget、openStart、openResult 截图。进入另一历史会话，之前 35 版成果前后整体哈希相同，见 prior.png、proof/previous.json。
6. 点「成果溯源 → 导出研究包 → 下载 .sdresearch」，见 trace.png、reader.png。附件 summary.sdresearch 含本次两个版本、评分卡和复评数值，未含会话全文。按清单核验 6 项，原版流式和内存导入均成功，见 proof/import.txt、exports.json。该格式不包含全部模型输入输出，也不保证再次调用模型能给出相同答案。

## 真实模型与复核

使用已授权的 deepseek-flash。临时本地转发仅接受限定任务，记录请求哈希、HTTP 状态和评分数字，测试结束即关闭。proof 下的 *-grade.jsonl 和 *-write.jsonl 对应实验请求，普通聊天不计入实验。每次评分为一次独立请求，使用相同模型。两次实验原稿和空泛对照的验证中位数为 0.4 与 0。看板展示决定排名的复评值，调用总数还包含量表验证和探索阶段的评分。

| 实验 | 写作请求 | 评分请求 | 原稿复评 | 优选复评 | 归一化总体标准差 |
|---|---:|---:|---:|---:|---:|
| PUCT v1 | 1 | 22 | 0.400 | 1.000 | 两者均为 0 |
| OpenEvolve v2 | 1 | 21 | 0.400 | 1.000 | 两者均为 0 |

分数只代表符合本次量表的程度。原版 validateScorecard 返回 no_constraints 警告。两稿均将影子方向改变和日晷读数不同于钟表时间直接用因果词连接。若要说明时差，还需考虑经度与时区中央经线的差异、均时差等。量表没有对该错误设置否决条件，满分不能当作科学事实核验。

解压验收包后运行以下命令。Python 只读本地证据，核对调用数、数值范围、量表与参考材料哈希、复评中位数、标准差、成果和导出记录。外部调用未保留带密钥的请求，无法凭哈希重建原始流量。

```sh
sha256sum -c SHA256SUMS
python3 proof/check.py
```

如有已构建的上述原版源码，可再次运行原版评分函数和导入器。将 O 设为该源码目录，第一次运行的输出在 proof/original.jsonl 和 proof/import.txt。

```sh
node proof/original.mjs "$O/services/api/dist/evolution/scorecard.js"
O="$O" "$O/node_modules/.bin/tsx" proof/import.mts
```

## 验收边界

测试通过 295 项，另测插件隔离环境解包及程序回放。初次使用未安装 MCP 的开发解释器执行解包检查失败，使用插件自动准备的独立环境重跑通过。archive.log 中 fixture 仅作回归测试。当前主模型兼任写作与评审，未验独立评审模型、原版完整预检、平台打包版、多轮并行文本实验或全部科研功能。插件审批总预算后在搜索前执行量表验证，原版创建阶段即预检。上游热更新问题仍存在。

# ScienceDiscovery 0.9.120 原版导入与预览

安装包 SHA-256 为 `93924930093c4f252194bf5ae4a6c9281b78138c021500e8167b0226d16c5422`。本次验证从 WorkSwarm 导出实验成果，在原版 Desktop 打开、下载、创建独立副本，并在插件阅读器切换有效包和损坏包。

## 环境与复现

- [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 标签源码，个人模式，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14。以标签提交定位，仓内 Electron、Python 内部版本分别为 0.2.5.beta1、0.2.9.beta5。未修改宿主。
- [原版 Desktop](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop) 使用该提交的桌面前端源码在 Chromium 运行，连接原版 API，另启动 Evolve 和记忆图谱服务。不覆盖打包版 macOS 和桌面原生文件对话框。此环境仅用来对照，插件无需另装 SD 前端。

1. 先用 0.9.118 的附测试包导入原版。旧包能通过校验，但复算脚本没有进入可见的产物目录，版本代码按 Markdown 排版，见 selected34.png。新包按历史版本自己的文件类型导出，附测试时将六个文件列入原版产物。旧包仍可读，原来的排版不会自动修复。
2. 在 WorkSwarm「扩展 → 上传文件创建」依次从 0.9.118 更新到中间版 0.9.119、交付版 0.9.120。见 installed119.png、install.png、installed.txt，核对 239 个文件，两个启用标记按宿主写入值比对。热升级后宿主 MCP 列表已注册新版本，直接调用仍返回 0.9.119。插件自检识别版本不符。完全退出后重新打开，PUCT、OpenEvolve、Idea Tree 三次直接探测均返回 0.9.120 和 ready。见 versions.txt、proof/boot.txt。新装不据此要求一律重启。
3. 冷启动进入原任务的「科研笔记 → Evolve」，查到之前完成的 v35，35 个版本原有记录保持一致。4 个服务的工具清单前后一致，技能库存含用户禁用项。见 reopened.png、proof/reopened.json、proof/before.json、proof/boot.json。这里验证恢复和服务探测，没有在本版重新发起三种模型任务。
4. 选「成果溯源 → 附测试复算 v35 → 下载 .sdresearch」，校验 30 条清单记录，原版流式和内存导入均通过。原版「导入会话」展示 28 个对象，导入为只读证据快照，界面提示省略项。只导出证据，未携带完整聊天记录。见 final35.png、finalIn.png、snapshot.png、proof/import.txt、proof/exports.json。中间版另测普通导出不带这六个复算附件，见 proof/exports119.json。普通包也可能含成果源代码。
5. 在原版产物列表打开复算文件，逐个下载 solver.py、selected.py、run_tests.py、cases.py、run.json、replay.json。下载字节与导出校验值一致。版本选择从 v35 切到 v32，保留 Python 换行。见 read-*.png、finalPicker.png、previous.png、proof/catalog.json 和 proof/finalDownloads.json。
6. 点「继续聊天」创建独立副本，在副本再次下载 solver.py，再切回原快照，仍为只读。两版各一对快照和副本，四个目录中的六个文件分别同内容、不同 inode。见 finalCopy.png、unchanged.png、proof/branch.json、proof/copies.json。原版通过自定义网关连接测试 deepseek-flash，HTTP 200，见 proof/test.jsonl。未接入 Hyperbot，未在副本发送新消息，不能据此认定模型续聊通过。
7. 保持清单不变，将包内 solver.py 的 return 1 改成 return 0。原版拒绝导入。中间版插件仍残留上一包的操作入口。0.9.120 在 WorkSwarm「预览 → 打开本地文件」按有效、损坏、有效连续选择，失败时清空上一个文件和下载入口，再打开后正常显示测试脚本。见 finalRefuse.png、rejected.png、verified35.png、clear.png、recovered.png。

## 独立检查

解压验收包，先核对 SHA256SUMS。检查 proof/v35 下的 Python 源文件后运行以下命令。脚本会加载用例、基线和候选代码，用欧几里得算法另算期望值。未打包私有会话、完整研究包或凭据。

```sh
sha256sum -c SHA256SUMS
python3 proof/check.py
```

v35 是 0.9.118 已执行的 OpenEvolve 项目候选复跑，使用先前真实模型生成的代码。本次重算基线通过 212/357，优选通过 357/357，和原始记录一致。此数值仅描述该组整数最大公约数测试。另有 290 个回归测试通过，见 tests.txt、archive.log、replay.log。这些测试不代替端到端验收。宿主热更新、完整轨迹、宿主内可写导入及其余差距仍见 PARITY.md。

# ScienceDiscovery 0.9.118 历史测试复算

安装包 SHA-256 为 `37f8440f5ddb0583c17b4a79af9401b2c7060c2cedb4d49fa8503def45b394e6`。在 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版、Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14、bubblewrap 实测。未修改宿主。

## 复现步骤及证据

1. 用 0.9.117 的测试案例生成 v32、v33，见上版记录。原始清单和脚本在本包 proof/gate，v32 的结果在 proof/origin32.json。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」升级 0.9.118。核对 239 个文件，两个子插件清单由宿主增加 enable。热升级后原始 MCP 仍指向 0.9.117。插件先核查启用状态，再使用当前版本的独立计算进程。见 install.png、installed.txt、versions.txt。
2. 打开 v33 成果溯源。分别导出普通研究包和「附测试复算 v33」，前者没有附加测试脚本，后者含实际基线、两份冻结测试、优选、分组记录和复跑清单。普通研究包仍可能含成果代码。v33 原本没有留出组，run.json 内 test 仍为空。见 normal、suite33 截图和 proof/v33。
3. 在工作区修改 cases.py 后再选附测试复算，界面指出该文件变化，无下载链接。在主对话下方「选基线 → v32 · PUCT · tests → 选择候选 → #1」也被拒绝，仍保留 33 个版本。见 mismatch.png、pick.png、refused.png。
4. 恢复原文件后选择相同候选，打开「核对基线代码」。点取消，在主对话发送「重试实验」。新设计须重新确认，保留 v32 候选 #1 的 SHA-256，不沿用原实验的审批。重新验证得到 84/139，原始 solver.py 是 57/139。见 seed.png、cancelled.png、retry.png、probe.png、proof/cancel.json 和 retry.json。
5. 主对话逐步确认后由 PUCT 运行。经限制用途的临时转发调用真实 deepseek-flash 一次，HTTP 200，服务报告 761 token，完成响应后客户端关闭连接。v34 优选使用 math.gcd，测试器也以其为参照，另用公因数穷举独立核对。见 proof/model.jsonl、firstResult.json、first.png。此次只验证执行链路，测试范围为 x 从 −10 至 10，y 从 −8 至 8，不代表算法有创新或在未见数据上的效果。
6. 点「成果溯源 → 附测试复算 v34」，下载包内六个实验文件放入新的工作目录 work/replay118。新实验发送「实验清单：work/replay118/replay.json」，改用 OpenEvolve，确认后运行项目候选对照，无模型请求。v35 与 v34 代码摘要、分组、通过率和用例结果摘要一致。两次均通过 sdresearch.evolve_run。见 share、suite34、replay 系列截图及 proof/replayResult.json。
7. 完全关闭本次测试的 WorkSwarm 后重开原会话，检查 v35 看板及 v34 再次导出。v35 任务未变化，v34 的六个实验文件逐字节一致。宿主 PUCT、OpenEvolve、研究树自检均直接返回 0.9.118。见 reopened.png、after34.png、proof/boot.txt、reopened.json。

| 搜索 | 探索 | 复评 | 留出 | 模型请求 |
|---|---|---|---|---|
| v34 PUCT 从历史候选开始 | 90 → 150 / 150 | 84 → 139 / 139 | 38 → 68 / 68 | 1 |
| v35 OpenEvolve 复算 | 90 → 150 / 150 | 84 → 139 / 139 | 38 → 68 / 68 | 0 |

## 复核与边界

解压验收包后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本不执行模型代码，核对代码结构、文件摘要、候选来源、357 对输入、各组分数、MCP 标识与恢复状态。插件自动化回归 287 项，另通过归档及双引擎回放检查。

- 固定 [ScienceDiscovery 44ce4080](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 原版 Python 预检使用导出的实际基线，两个引擎均得到 84/139，置空函数体后均为零。见 proof/original.py、original.json。
- 四次实际下载均核对归档清单、对象摘要和版本正文。原版 [导入库](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/research-package/src/index.ts) 的缓冲及流式路径均通过。proof/exports.json、import.mts 和 import.txt 保存现场记录。为避免分发整个测试会话，仅附实验文件与摘要。尚未核对原版 Desktop 导入交互。
- 支持同目录显式冻结的 Python 文件和单脚本 JUnit。候选可能与测试器共享进程，仅在隔离环境运行可信项目。历史接续依赖原文件和最近十次实验记录，缺失则停止导出。重复使用同一批留出用例只用于复算。此次未测试无缓存依赖安装、macOS 发行包、通配符、setupCmd 及其他未对齐模式。

# ScienceDiscovery 0.9.117 冻结测试套件搜索

安装包 SHA-256 为 `176d63ff5f54ebfe74ee8fddb6c096c2c98d02127ba36a96ff6f043b1b22f3c1`。使用 [WorkSwarm 0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版、Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14、bubblewrap。未修改宿主。实验由主对话确认，经 sdresearch 的 evolve_probe 和 evolve_run 进入 SD 引擎。

## 操作和结果

1. 在 WorkSwarm “扩展 → 我的扩展 → 创建 → 上传文件创建”安装。测试账户从 0.9.115 经未交付的 0.9.116 升至本版。核对 ZIP 内 239 个文件，两个子插件清单在安装时由宿主增加启用标记。见 install.png 和 installed.txt。
2. 将 proof/gate 目录复制为当前任务的 work/gate116，在 Evolve 主对话发送「实验清单：work/gate116/run.json」「改用 PUCT」。目标为求两个有符号整数的最大公约数，测试覆盖 x 从 −10 到 10、y 从 −8 到 8 共 357 对输入。首次确认前修改 cases.py 触发文件变化拦截，恢复原文件后完成预检。0.9.116 在引擎启动时发现基础环境缺少 NumPy、pandas、SciPy、scikit-learn，未生成成果。证据见 changed.png、proof/changed.json、probe116.json 和 failed116.json。
3. 安装 0.9.117 后未重启，在看板点「重新验证」，新设计 ID 沿用原清单和文件摘要。依次点击两次「确认，继续」和「确认并启动」。此版在预检和运行前检查并按需准备计算环境。本次复用已存在的独立环境，未重测无缓存安装。热升级时宿主 MCP 仍指向 0.9.115，插件核对宿主启用状态后以当前版本启动独立 stdio 服务。见 versions.txt、retry.png、puctProbe.png、budget.png 和 puctResult.png。
4. 新实验发送「实验清单：work/gate116/model.json」「改用 OpenEvolve」，按相同步骤确认。使用会话模型 deepseek-flash，一次真实推理请求，服务报告 2,534 token。临时本地转发仅允许本任务的生成请求，模型输入不含测试源代码。HTTP 200，流读取结束后记录连接关闭，任务成功完成。证据见 openProbe、openBudget、openStart、openResult 截图和 proof/model.jsonl。
5. 完全关闭本次测试的 WorkSwarm 并重开原会话，点「看板」。v33 的任务、代码、评分和版本记录保持一致。原生 MCP 自检中三种算法直接返回当前版本，4 组服务、9 个专家模板和 17 个已安装技能可枚举。见 reopened.png、proof/reopened.json、boot.txt 和 boot.json。

| 搜索 | 用例分配 | 基线和候选复评通过数 | 留出通过数 |
|---|---|---|---|
| PUCT v32，3 个项目候选，0 次模型调用 | 150 探索、139 复评、68 留出 | 57 → 84、71、139 | 27 → 68 |
| OpenEvolve v33，1 个模型候选 | 180 探索、177 复评 | 77 → 177 | 未设置，看板标明无留出 |

模型使用了标准库 math.gcd，测试器也调用该函数作为参考。为避免循环验证，独立复核脚本另用穷举公因数的方法核对期望值。本例只验证搜索、评分和恢复链路，不说明算法有创新或在未测试输入上泛化。基线和每个计分候选均在隔离目录重跑，核对 ID 摘要及未舍入的原始复评分。复评事件只保留六位小数。

## 与原版比对及复核

- [原版测试域](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/test_gate_domain.py) 和 [预检](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/probe.py) 按用例 ID 哈希分组，置空函数体后检查分数变化。本次直接运行固定版本的原版 Python 预检，两组基线分别为 57/139 和 77/177，置空后均为零，与插件一致。见 proof/original.py、original.json。尚未逐步核验原版 Desktop 的该模式。
- 在验收包解压目录执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本读取 proof/firstResult.json 和 secondResult.json，校验代码结构、文件及版本摘要、用例分组、每项结果摘要、运行标识和恢复记录，不执行模型代码。原版后端对照另需将固定版本的 services/evolve/src 加入 PYTHONPATH，准备其依赖及隔离执行环境后执行 `python3 proof/original.py`。插件回归 285 项，另通过归档与双引擎回放检查。
- 此版支持同目录显式冻结的 Python 文件、单脚本命令及 UTF-8 JUnit，要求写出完整报告后正常退出。为避免误判，拒绝跳过、重名、空组、超限报告及测试期间冻结文件被改写。尚未覆盖通配符、setupCmd、任意测试框架、跨目录项目、带套件导出和从该模式历史候选继续搜索。留出按 ID 划分，同一次运行执行全套测试。候选可能与测试器共享进程，无法抵抗恶意伪造。原版 llm_judge、npu_job 等仍见 PARITY.md。

# ScienceDiscovery 0.9.115 大文件与历史候选

安装包 SHA-256 为 `e3ff177d32a931032c52c0a9d18e898b9f374d1651197b8a09f357c6b60ff180`。使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版、Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14。在上轮测试会话中通过「扩展 → 我的扩展 → 创建 → 上传文件创建」依次从 0.9.113 升级到中间构建 0.9.114 和交付版 0.9.115。均核对 238 个文件，两个子插件清单计入宿主启用标记。没有改动宿主。prev- 开头的截图来自中间构建。会话主标题沿用早先的数值微分任务，本轮实验未绑定研究树节点。

## OpenEvolve 从历史非优选候选开始

在中间构建的「选基线」中选 v27、候选 #4（此前优选为 #7），在主对话发送「改用 OpenEvolve」。确认基线，两次复评都是 0.7375。审核后点「提高预算」「确认并启动」。真实 deepseek-flash 流式生成 1 个新候选，临时转发器仅放行该请求，HTTP 200，服务报告 9681 token，已关闭。未交给模型原始表格。v29 记录基线来自 v27、#4 和对应代码摘要。所选代码只用 mpg 预测气缸数。模型生成使用六种分类器的加权投票。复评从 59/80 到 79/80，留出从 11/20 到 20/20。proof/check.py 直接汇总各分类器票数独立复核，未执行生成的源码。数据为 UCI Auto MPG，出处、许可和处理见 proof/source.md。测试集跨版本复用，不能把小样本结果当作泛化能力。见 prev-origin、prev-switch、prev-open 系列、proof/openResult.json 与 proof/model.jsonl。

## 超过单个界面资源限制的真实研究包

- 从三本公版小说各取 140 个不重叠片段，生成 997,248 字节 CSV。每行是压缩文本和书名编号，未加填充。出处、处理、校验见 proof/book-source.md、build_corpus.py 和 corpus.txt。按原版 planSplit 划为 280 行训练、40 行初筛、80 行复评和 20 行留出。
- 在工作区加入 proof/books 目录，发送「实验清单：work/books114/classify.json」。中间构建首次试跑因直接使用 open() 被原版代码检查拦截，未发布。改为 pandas.read_csv，重新提交清单，逐步确认并实际执行。OpenEvolve 以项目候选对照多数类基线和常用词频率最近中心分类。v30 复评从 29/80 到 74/80，留出从 6/20 到 19/20。未请求模型。见 prev-rejected、prev-books 系列、proof/booksResult.json。
- 点击「成果溯源 → 附数据复算 v30 → 下载 .sdresearch」。压缩包 868,641 字节，Base64 编码后超过 1 MiB。宿主分别返回 960,047 与 198,235 字节的两个资源，均为 HTTP 200。页面核对总长度和 SHA-256 后只提供一个下载链接。升级后再导出，原历史摘要与六个附件一致。独立 Chromium 故障测试中，故意缺一块或改动一个字节时无下载入口，详见 proof/transport.txt。该项仅为传输组件测试。
- 交付版在 work/books115 复测拒绝流程，界面指出 open() 和支持的 CSV 读取方法，保持 30 个成果。取消后修正代码，重交清单生成 v31。成绩、评分配置、基线与候选代码均与 v30 相同。见 refused.png、books 系列、proof/rejected115.json、proof/againResult.json。两次均使用明确给定的项目候选，未把项目代码当作模型产出。

## 工作区大文档

通过主对话「预览文件：work/books114/MobyDick.txt」点「用 SD 预览」。原文 1,276,315 字节，超过宿主文本预览 1 MiB。中间构建错误显示超过 4 MB。交付版在宿主返回 too_large 时重新核对文件列表、会话和本地根目录，拒绝链接、越界和未授权读取。预览后点击下载，与公开原文逐字节相同。见 prev-tooLarge114.png、reader.png、proof/readerHash.json、proof/bookTransfer.json。此项不增加模型或实验的读文件权限。

## 重启、限制与复核

从 0.9.113 连续升级到 0.9.114 和 0.9.115，注册版本正确，宿主直连的三项 engine_status 都停留在 0.9.113。实验通过各自版本的数据集 MCP 运行。完全退出测试实例并重启后，三项均返回 0.9.115。开发桌面退出仍报服务树未关闭，检查进程组时仅见状态 Z 的 esbuild 和 Python 进程。升级前后与重启后的 9 个专家模板、17 项已安装技能和 4 个 MCP 工具清单一致。这里只核对清单。模型临时转发器已关闭，重启日志中的模型连接报错未计入模型验收。重启后再次从桌面入口下载 v31，历史摘要和六个附件均一致。完整包的生成时间等元数据可变。

五次实际下载均通过原版 [SD 导入库](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/research-package/src/index.ts) 的缓冲及流式路径。proof/import.txt 和 results.json 保存现场核对结果，另见 *Transfer.json。完整包含原会话历史，未公开。运行 import.mts 另需原版源码和现场档案。公开材料提供 v29、v30、v31 各六个附件，以及模型请求时间、状态与用量，不含密钥。

解压验收材料后运行 `sha256sum -c SHA256SUMS`。使用 Python 3.12、numpy 2.2.6、scipy 1.15.3 和 scikit-learn 1.6.1 运行 `OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python3 proof/check.py` 和 `python3 proof/check_books.py`。前者独立汇总六种分类器的投票，后者独立计算基线、词频及到各类中心的距离，均未导入插件或执行生成源码。另有 283 项单元测试、归档及回放检查。

本轮验证覆盖桌面本地工作区。资源目录限 4 MiB，单个资源限 1 MiB。分块内容压缩后最多 3,120,000 字节，文件读取与各格式仍受各自上限限制。尚未覆盖原版 Desktop 的导入交互、macOS 发行包、其他程序任务模式及全部页面。用户端的同名 MCP 热更新仍受宿主限制。

# ScienceDiscovery 0.9.113 数据集基线接续

安装包 SHA-256 为 `a7f7d71f907b398cb9b5dbffa822aa60b2441b1afc22c79dea3127df8a69ce28`。对照 [原版 Evolve 从已有版本继续探索](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/evolve.md#L33) 和 [分片实现](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/evolution/dataset.ts)。本轮在 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版操作，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14。沿用 0.9.112 测试会话和隔离计算环境，未改动宿主。入口和操作证据均来自实际 WorkSwarm 桌面，原版同一步骤的桌面交互还未逐项核对。

## 操作和结果

1. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」导入 ZIP，收到导入成功消息。逐项核对 237 个文件，两个子插件清单计入宿主启用标记。见 install.png 和 installed.txt。
2. 打开上轮 v27 所在会话，在 Evolve 的「选基线」中点「沿用优选」。点「核对基线代码」，阅读器显示 v27 的第 7 个候选和代码摘要。新实验回到第 1 步，默认单次扩展、单个工作器，原有八个项目候选不会重复执行。见 menu.png、fork.png、source.png。会话标题沿用数值微分任务，此项数据实验未绑定研究树节点。
3. 在上轮测试用 cars.csv 后加一个换行再确认，界面报文件已变化，未运行。恢复原文件再确认。两次隔离基线复评均为 0.9375，损坏候选被拒绝。见 changed.png、checking.png 和 probe.png。报错文字提示重交清单，实测恢复原字节后可在原卡片重试。
4. 核对分片，在预算页点「提高预算」，确认启动 PUCT。临时转发器仅放行一次与此数据集实验匹配的真实 deepseek-flash 流式生成，HTTP 200，服务报告 4442 token，已关闭转发器。proof/model.jsonl 只保留摘要、时间和计数。看板显示「基线来自 v27 · 优选 #7」。见 budget.png、run.png、result.png。基线和正式执行均由 0.9.113 的独立数据集 MCP 环境完成。
5. 点「成果溯源 → 附数据复算 v28」，在阅读器下载。核对实际基线为 v27 的 #7，与原清单中的多数类基线不同。v28 的 run.json 保存父版本、父运行、候选号、分片设置和代码摘要。前 27 项版本完整保留。见 trace.png、v28.png、proof/v28 和 proof/forkResult.json。

| 版本 | 方法 | 复评 | 留出 |
| --- | --- | ---: | ---: |
| v27 的 #7，即 v28 的基线 | 对排量与重量进行标准化后用最近类中心分类 | 75/80 | 17/20 |
| v28 的 #1 | 随机森林、极端随机树与 5 近邻按 2∶2∶1 软投票 | 79/80 | 20/20 |

数据源为 [UCI Auto MPG](https://doi.org/10.24432/C5859H)，转换与 CC BY 4.0 许可见 proof/source.md。398 行中 258 行训练、40 行初筛、80 行复评、20 行留出。新候选使用数据中存在的五个数值特征。小留出集跨版本复用，不能据此推断新数据上的准确率。

## 如何复核

解压后先运行 `sha256sum -c SHA256SUMS`。在装有 numpy 2.2.6、scipy 1.15.3、scikit-learn 1.6.1 的 Python 3.12 环境运行 `python3 proof/check.py`。该脚本独立实现基线和 VotingClassifier，未导入插件或执行生成的源码。使用同一份公开数据和原版 planSplit 行号。训练和计算成绩使用同一版本的 scikit-learn，并未跨库复现。原包包含会话历史，不公开完整研究包。proof/import.mts 是现场原版双路径导入检查，另需原版源码和现场研究包。验收材料保留提取的六个附件。另有 277 项单元测试、归档与回放检查。

## 重启与历史候选

热升级显示 0.9.113 已连接，宿主直连三项 engine_status 仍为 0.9.112，见 versions.txt。完全退出测试桌面并重启，三项均返回 0.9.113。升级前后和重启后核对 9 个专家模板、17 项已安装技能及 4 个 MCP 工具清单一致，未逐一调用。重新打开看板仍显示 v27 的 #7 为 v28 基线。再次导出后，六个附件逐字节一致，历史摘要相同。两次导出均通过原版缓冲和流式导入库校验。见 reopened.png、after.png、proof/boot.txt、proof/results.json、proof/import.txt。

在「选基线」中指定历史版本 v27，再选未胜出的 #4。两次隔离验证得到 0.7375，独立复算 59/80。一致后点击「取消」，未进入生成阶段、未新增版本。见 options.png、history.png、alternate.png、cancelled.png 及 proof/alternate.json。此项仅验收选取、基线复评与取消。

## 限制

接续实验需要原工作区清单和全部输入，附数据复算还需要该次基线代码在最近 10 个实验记录内。原始 CSV 不随普通导出附加。未验收超大包分块、在原版 Desktop 中直接打开这些包、macOS 发行包、跨设备迁移或全部实验模式。界面仍保留宿主的 RSI 等导航入口。本轮实测不等于全面对齐。

# ScienceDiscovery 0.9.112 数据集复算与并行分类

安装包 SHA-256 为 `be444d8195886b44dc5f577bf89029b223ea2c7562be8cacbc6e1db5a15c630e`。在 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版测试，使用 Debian 13 x86_64、Xvfb、Electron 43.7.6 和 Python 3.12.14。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」从 0.9.111 升级，核对 237 个文件，两个子插件清单计入宿主启用标记。没有改动宿主。沿用已有数值微分会话及已安装的计算环境，以下三个新实验都未绑定旧研究树节点。阅读器标题沿用会话主问题，实际任务见所选版本的 run.json。

## 从成果回到可运行实验

1. 在 v24「成果溯源」先点「导出研究包」，下载的包没有 research/experiment 附件。再将工作区测试 CSV 末尾多加一个换行，点击「附数据复算 v24」。阅读器显示数据集已变化，没有下载按钮，见 changed.png。还原字节后重新选择 v24，下载成功。此版本来自 0.9.111 的 PUCT 单变量回归，复算通过。
2. 数据来自 [UCI Auto MPG](https://doi.org/10.24432/C5859H)，出处、许可、转换和源文件摘要见 proof/source.md。将 proof/mpg112 复制到会话 work 目录，在「Evolve → 新实验」发送「实验清单：work/mpg112/fit.json」，再发「改用 OpenEvolve」。确认目标并验证基线，核对预算，点「提高预算」和「确认并启动」。在右侧查看 v25，点「成果溯源 → 附数据复算 v25」，在阅读器确认下载。清单不含项目候选。临时转发器仅放行一次指定的真实模型请求，deepseek-flash 流式响应 HTTP 200，服务报告 1495 tokens。proof/model.jsonl 只收录摘要、时间和计数。
3. 将 v25 附件全部放入 work/mpg112/fromExport，在新实验提交「实验清单：work/mpg112/fromExport/replay.json」，选择同一算法，确认基线和启动。v26 使用 v25 的优选代码作为项目候选，模型调用 0 次。两次代码摘要、评分配置摘要和留出分相同。这里重跑的是基线和优选评估，未重新生成模型回答。
4. 将 proof/accuracy 复制为 work/mpg112/classification，提交「实验清单：work/mpg112/classification/classify.json」。核对 PUCT、8 个候选、2 个工作器，在主对话确认验证和启动。看板显示同步并行，进程采样也观察到两个同时存在的 Python 评估进程。v27 的多数类基线及八个最近类中心分类器均实际执行。它们是清单指定的项目代码，未请求模型。按源码及摘要对应九个节点，逐项核对复评分，下载第 7 个候选的成果。

## 独立核对

与 [原版 planSplit](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/evolution/dataset.ts) 比较零起始行号。398 条数据中 258 条训练，40 条初筛，80 条复评，20 条留出。复评和留出均逐片计算后取平均，每片 10 条。R² 不能按合并的 20 行解释。搜索使用的归一化基线分为 0，原始复评 R² 为负。分数仅用于核对实现，不能推断泛化能力。

| 成果 | 指标 | 基线留出分 | 优选留出分 | 验证 |
| --- | --- | ---: | ---: | --- |
| v25 | R² | -0.877359 | 0.592293 | 真实模型生成一元线性回归，复评 R² 从 -0.190021 提高到 0.688211 |
| v26 | R² | -0.877359 | 0.592293 | 从导出文件重跑，未调用模型 |
| v27 | accuracy | 0.45 | 0.85 | 排量和重量两个特征。复评 75/80，留出 17/20 |

解压验收材料后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`（Python 3.10+）。该脚本用标准库独立计算，不运行候选源码或加载插件。proof/v24、v25 和 v27 保存逐字节提取的六个附件。完整研究包包含既有私有历史，未公开。proof/import.mts 是现场使用的 [原版双路径导入](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/research-package/src/index.ts) 检查，另需原版源码和现场研究包。结果见 proof/import.txt、proof/results.json。该测试只验证原版导入库，未覆盖原版 Desktop 的导入交互。另有 273 项单元测试，以及归档和回放检查。

## 升级与重启

热升级时宿主显示已连接 0.9.112，直接调用 PUCT、OpenEvolve、Idea Tree 的 engine_status 却都返回 0.9.111。扩展检测到旧连接后使用 0.9.112 的独立 stdio 服务。三次实验的基线和正式执行均报告 0.9.112。首次查询 MCP 清单时缺少 sdliterature，稍后恢复。完全退出测试桌面并重启后，三项直连均为 0.9.112。再次打开原会话的看板和溯源，仍有 27 个版本。重新下载 v27，其历史摘要一致，六个附件逐字节相同。升级前、升级稳定后、重启后的 9 个专家模板、17 项已安装技能和 4 个 MCP 工具清单一致。见 versions.txt、proof/boot.txt、proof/before.json、proof/hot.json、proof/hot2.json、proof/boot.json 和 reopened.png。这是清单核对，未重新调用全部工具。

## 仍有限制

附数据复算仅限有可验证输入的完整版本，包含完整 CSV，分享前请检查授权。普通导出仍包含会话科研记录。大包受界面传输预算限制，未实现分块下载。尚未验收数据集沿用优选继续搜索、跨平台安装、多人部署和其余程序实验模式。没有复测原版全部页面，也没有验证用户的 macOS 发行包。此轮不能视为完整对齐。

# ScienceDiscovery 0.9.111 数据集基线验证与模型实验

安装包 SHA-256 为 `3f38bf709f6ca4e66a98e329bdc76b721b1e6586f6c4603f763654950a76595a`。使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装，核验 237 个文件。未修改宿主。

## 桌面验收

- 将 0.9.110 的测试专用数据集虚拟环境移到备份目录。用上一版的项目清单在主对话双击「确认，继续」，看到「准备计算环境 1 / 2」，核对确认入口已收起。点「取消验证」后，既有的安装进程在后台完成，未启动基线或搜索。已取消状态和 23 个成果版本保持不变。对应 prepare、cancelled、settled 记录。
- 将本包 proof/mpg111 放在会话 work/ 目录下，在 Evolve 新实验发送「实验清单：work/mpg111/run.json」，再发「改用 PUCT」。审核后在 base.py 末尾追加一行注释，点击确认。插件报文件已变化，未运行。恢复文件，双击「重新验证」，同一实验显示「准备计算环境」和「验证基线」，随后停在第二步等待确认。旧按钮对应的验证标识已失效。
- 确认基线复评结果，核对调用上限和模型，再点「确认并启动」。此清单没有 candidates。这一轮只允许两条符合数据集编程任务的模型请求通过临时转发器。保留请求摘要、响应码和时间，不保存密钥、请求正文或推理内容。模型服务为用户指定端点。标准模式每次输出上限 16,000 token，超时 120 秒。

## 基线与模型结果

两条标准请求均收到 HTTP 200。首个候选完成评分，第二条输出达到上限，未采用截断代码，未发布新成果。truncated.json 和 first.py 记录了这次失败和首个候选。独立复算的首个候选复评 RMSE 为 3.156955，实验未完成，其留出分仅为事后复算值。

另建单独的一轮任务，使用同一份 UCI Auto MPG、同一套原版分片和 single.json。改用一元线性回归的明确约束，主对话发送「确认」完成基线验证，预算页点「提高预算」再确认启动。只有这一条额外流式请求，单次上限 96,000 token，服务返回 1,242 token。两个任务共三条生成请求，均使用指定端点的 deepseek-flash。临时转发器已关闭。

| 结果 | 复评 RMSE | 留出 RMSE |
|---|---:|---:|
| 训练集均值基线 | 8.917175 | 7.595448 |
| v24 · PUCT 车重一元回归 | 4.448468 | 3.882977 |

分数是 10 行一片的 RMSE 再取均值。使用 SD 44ce4080 的 planSplit 重新生成划分，与上一版逐行相同。绝对误差与均方根误差的数值不可直接比较。本次验证只说明这份清单的一轮 PUCT 任务已完成，不能推断两轮任务或其他约束也能稳定完成。

解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。后者无需插件或模型，使用标准库独立拟合并核对源码、请求、版本和分数。另已用不依赖插件的 proof/replay.py 在 Linux bubblewrap 中逐片重跑基线、首个中断任务的有效候选和 v24 源码。复跑前请先审查源码，使用装有 pandas 2.2.3、NumPy 2.2.6 的独立虚拟环境执行 `python -I proof/replay.py`。数据来源与许可见 proof/source.md。

## 重启与限制

在同一会话另建 restart.json 项目实验，确认后看到「验证基线」，退出测试 Electron，再启动并打开原会话。界面显示「验证已中断」。点「重新验证」后同一实验复评成功，32 个分片上的 MAE 为 7.026887，与原版分片独立复算吻合。手动取消，未启动此项搜索。v24 得到保留。安装前、覆盖升级后、重启后的 9 个专家、17 个技能和 4 个 MCP 服务清单相同。补充检查通过 269 项单元测试、归档及回放。

热升级后宿主原始 MCP 响应仍为 0.9.110，插件的受控 sdresearch 进程实测为 0.9.111，重启后三个宿主查询均为 0.9.111。较长验证在宿主日志中仍出现 webui.dispatch 超时，实测界面能自行更新到下一步。取消使本次结果失效，已启动的依赖安装或隔离子进程可能继续到本次操作结束。Linux 退出时还复现了进程组只剩僵尸 esbuild 导致更新被阻止。宿主两份问题报告均未提交成功。

此轮没有覆盖 macOS、Windows、数据集 OpenEvolve 模型生成、并行或全部其他评分指标。原版实测对照使用 TypeScript planSplit，未在原版 Desktop 重走同一汽车数据任务。

# ScienceDiscovery 0.9.110 数据集实验

安装包 SHA-256 为 `4d940f9a93d114d1cb04d0b429cfa60cb671dd8b02e7b5701bfab808fb38f9bf`。以 [原版 SD 的数据集划分](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/evolution/dataset.ts) 为基准，使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14。未修改宿主。

## 如何复现

1. 在「扩展 → 我的扩展 → 创建 → 上传文件创建」从 0.9.109 覆盖安装。安装后核验全部 237 个文件，两个子插件清单仅增加启用标记。将验收包里的 proof/mpg110 放到会话工作区的 work/ 下。实测复用已有 21 个版本的会话，两个新实验均未关联旧研究树节点。
2. 点击输入框下方「新实验」，发送「实验清单：work/mpg110/run.json」和「改用 PUCT」。审核基线后点「确认，继续」。初次运行安装独立计算环境，PyPI 二进制包使用固定版本和哈希校验。试跑在 bubblewrap 中执行，测试 CSV 不含目标列，候选代码对此有断言。每个分片只复制当次训练表、测试表和执行器，答案留给外层评分。
3. 检查两次复评基线一致，无效候选已拒绝。点「确认，继续」核对预算，点「确认并启动」。查看右侧进展、优选与独立测试。再次点击「新实验」，使用相同清单，改用 OpenEvolve 后重复操作。两项任务均走 sdresearch.evolve_run，使用清单内四个真实项目候选，模型调用均为零。
4. 在成果溯源导出普通研究包。核验 25 个逻辑文件、23 个版本的正文摘要以及两项优选程序。未附项目源文件或数据 CSV。因包含旧会话内容，验收材料仅提供归档摘要与本轮实验记录。

## 结果和复算

[UCI Auto MPG](https://doi.org/10.24432/C5859H) 共 398 行，训练 258 行，探索 40 行，复评 80 行，独立测试 20 行。分片各 10 行。原版 TypeScript planSplit 在种子 42、0、2147483648 和 4294967295 下与插件逐行一致。实测使用 42。数据来源及删列说明见 proof/source.md。

| 引擎 | 版本 | 扩展 | 复评 MAE 基线 → 优选 | 独立测试 MAE 基线 → 优选 |
|---|---|---:|---|---|
| PUCT | v22 | 4 | 7.877791 → 3.451808 | 6.081163 → 2.961004 |
| OpenEvolve | v23 | 4 | 7.877791 → 3.451808 | 6.081163 → 2.961004 |

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`（Python 3.10+）。复算器仅使用标准库和原版分片，独立计算均值基线、四个回归模型的复评分及留出误差，检查源码、成果和服务版本。两次均按复评结果选中第 4 个候选车重。事后独立计算发现排量在 20 行留出集误差更低（2.897749），不能据此回头改选。两引擎收到相同的预设候选顺序，此结果仅验证执行和评分，不能推断两种搜索算法的优劣。

## 升级与边界

安装后同名 MCP 已 connected，宿主原始 engine_status 对 PUCT、OpenEvolve、Idea Tree 均返回 0.9.109。插件在发送实验数据前核验宿主连接，通过本版受控 stdio 会话提交单次任务，基线和正式实验记录实际版本均为 0.9.110。完全退出再启动后，三个宿主响应均更新为 0.9.110，重新打开会话能看到原结果。9 个专家、17 个技能和 4 个 MCP 服务的清单与升级前一致。补充检查通过 265 项单元测试、归档和回放。

首次安装和复评期间界面暂时仍显示第一步，日志出现 webui.dispatch 超时，随后自动进入下一步，无需再次点击。仍需改善长操作的等待提示和重复提交保护。普通研究包沿用会话原题，跨课题实验应以具体成果的目标与摘要为准。当前数据集模式不能直接导出含 CSV 的复算包或点选优选作为下一项实验的基线，需将候选另存并更新清单。此轮未验收数据集模式的模型生成、其他指标、并行、macOS 或 Windows。原版对照为实际执行 TypeScript 划分和使用原生引擎，未在原版 Desktop 重走同一汽车数据任务。

# ScienceDiscovery 0.9.109 项目实验复算包

安装包 SHA-256 为 `be8f3f4ab09e0434fd2399d967efad41b944ffe224704e1b02de8d271f2466d1`。实测使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14，未修改宿主。版本标识差异见 0.9.105 的环境说明。

## 操作和边界

在「科研笔记 → 成果」选中已完成的项目程序实验，点击「附源码复算 v…」，在 SD 阅读器下载 .sdresearch。该按钮对应选中的版本和实验标识。只有项目清单、基线、评估器和优选代码都能匹配运行时的摘要，才会生成附源码包。通过宿主的会话文件接口读取，不读取项目里的其他候选。普通「导出研究包」只打包会话已保存的内容，仍可能含成果代码。打包不会执行代码。

研究包是 evidence 类型。复算文件在逻辑路径 research/experiment 下，含 baseline.py、evaluate.py、candidate.py 和 run.json。run.json 提供实验标识、指标、方向、测试分片、期望结果和源码摘要。此功能用于复算最终留出分数，不重演模型生成过程和搜索队列。依赖环境、原始项目目录及外部数据未附带。分享前须检查代码和会话资料。

## 实测

| 桌面操作 | 结果 | 证据 |
|---|---|---|
| 上传 ZIP 覆盖 0.9.108，进入原会话 | 核对 235 个安装文件。原有 21 份成果保留，历史项目实验出现新入口 | install.png、installed.txt、before.png、after.png |
| 选择 OpenEvolve v21 下载复算包 | 包内有四个复算文件，基线与优选 MAE 分别为 0.045233081870 和 0.045131772842 | v21.png、proof/v21 |
| 在测试项目的评估器追加一行注释，再点 v21 | 提示评估器已变化，没有下载链接。此时导出普通研究包仍成功，不含上述四个文件 | changed.png、normal.png、proof/changes.txt |
| 恢复评估器再导出同一版本 | 四个文件与原 v21 逐字节相同，无需新建实验 | restored.png、proof/results.json |
| 切换到 PUCT 项目候选 v17 和 OpenEvolve 会话草案 v15，分别导出 | v17 复算出 0.045233081870 → 0.045234387547，v15 为 0.045187018903 → 0.045232784742，均保留真实退步 | select17.png、select15.png、v17.png、v15.png、proof/v17、proof/v15 |
| 关闭并重启测试桌面，再次导出 v21 | 两次选择之间的 v15 仍可见。重新选择 v21 后四个复算文件与重启前一致。9 份专家模板、17 项技能和 4 组服务工具快照一致 | reopened.png、reboot.png、proof/before.json、proof/hot.json、proof/boot.json |

在扩展热升级后，宿主 MCP 配置显示 0.9.109，原连接仍回报 0.9.108。导出无需重启。冷启动后 PUCT、OpenEvolve、研究树三项均回报 0.9.109，见 versions.txt 和 proof/boot.txt。依赖沿用原环境。本轮没有再次请求模型，v20 和 v21 的真实模型请求及实验记录见 0.9.108。

## 独立检查

从真实桌面下载普通研究包一份、复算包五份。校验包清单、对象摘要、全部版本正文与历史摘要。通过原版 [SD 导入实现](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/research-package/src/index.ts#L768) 的内存导入和流式导入分别读取六个包，比较记录与下载包摘要。两种路径均通过。见 proof/import.mts、proof/import.log。此项验证为原版导入库实测，未在原版 Desktop 界面逐个导入。

复算包的基线和候选代码分别在新的 bubblewrap 隔离目录中执行，测试分片为 9、6。十次执行均返回有效指标，数值与保存记录完全一致。见 proof/isolated.txt 和 proof/results.json。另以三角恒等式对 288 个留出点独立复算，容差 1e−10。验收材料保留三份不同实验的复算文件和摘要，省略含其他会话记录的整包。下载、解压后运行 `sha256sum -c SHA256SUMS` 及 `python3 proof/check.py` 即可核对。该校验只读取数值与源码摘要，不执行下载的候选程序。

补充检查包括 262 项单元测试、安装包归档和回放。未验证 Windows、macOS、多用户和超限研究包。项目文件已删除或被修改时需恢复原始输入才可生成复算包。宿主单个界面资源限制仍影响超大导出。

# ScienceDiscovery 0.9.108 程序实验的扩展预算和同步并行

安装包 SHA-256 为 `339db4cd9e7532f3fe478d39de7477ba6034088380730d257cea60f3390174ee`。实测使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14，未修改宿主。版本标识差异见 0.9.105 的环境说明。

对照 SD [程序实验上限](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/schema/src/evolve-budget.ts#L25-L46) 和 [每个工作器至少 4 次扩展的校验](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/api/src/evolution/proposal.ts#L540)。本轮对照来自固定版本源码，没有重新实测原版对应上限。插件按批同步并行，单工作器保留历史 1–3 次短实验。模型工具 create_evolve_run 接受 workers，get_evolve_budget 返回上限。压缩专项、文本的扩展数上限保持 12、3。本次模型并行通过桌面确认启动，未验证模型主动填写 workers 的情况。

## 安装和重启

在扩展管理内上传 ZIP 覆盖 0.9.107，核对 235 个文件。宿主将两个子插件标为启用。热升级后原始 MCP 的清单已更新，直接调用 engine_status 仍返回上一版。前两次实验由插件使用本版 sdresearch 执行。关闭并重开测试桌面，PUCT、OpenEvolve、研究树三项均返回 0.9.108。重启前后 v17 记录一致。核对宿主的 9 份专家模板、17 项技能和 4 组服务工具快照相同。见 install108.png、installed.txt、versions.txt、reopened.png、proof/boot.txt、proof/hot.json、proof/reboot.json。此环境已有依赖，本轮未重测无依赖机器。

## 桌面操作与结果

进入原会话，在主对话点新实验，发送「验证节点 6：work/parallel108/run.json」。通过「改用 PUCT」或「改用 OpenEvolve」选择引擎。确认基线和评估器试跑，再确认预算。全部实验关联同一研究树节点。初始 15 个版本保持原样。以下指标均为留出集 MAE，越低越好。

| 操作 | 实测 | 证据 |
|---|---|---|
| 40 次扩展时发送「并行 7」并确认 | 不能整除，仍在第 3 步。发送「并行 8」后在同一设计上启动 | invalid.png、badWorkers.json、openBudget.json |
| OpenEvolve v16、PUCT v17，分别 8 个工作器 | 各自评分 40 个不同项目候选。两者复评均选 β 为 −0.13，留出误差由 0.045233081870 升至 0.045234387547。看板显示退步 | openDone.png、puctDone.png、run.json、openResult.json、puctResult.json |
| PUCT v18、OpenEvolve v19，改用 dense.json | 各自评分 32 个候选。将每组相位从 24 增至 768，候选集合也变化，两者均选 β 为 −0.01。留出误差由 0.045295535378 降至 0.045134602115 | densePuctDone.png、denseOpenDone.png、densePuctObserved.json、denseOpenObserved.json |
| PUCT v20，改用 model.json，2 个工作器，总预算 192000 token | 两条真实 deepseek-flash 流式请求重叠 36.38 秒，共报告 16088 token。两个新候选均计分，选 β 为 1e−12。留出误差由 0.045233081870 降至 0.045131773631 | modelRunning.png、modelDone.png、modelResult.json、model1.jsonl、model2.jsonl |
| OpenEvolve，2 个工作器，总预算 256000 token | 首次两条请求均先收到 HTTP 200，约 20 秒后连接中断。没有结束标记，拒绝截断结果，无新增成果。随后从看板点「重新验证」，重新核对基线、提高预算并确认 | remoteFailure.png、remoteResult.json、remote1.jsonl、remote2.jsonl、retryDesign.png |
| OpenEvolve 重试 v21 | 服务报告 49708 token，实际 2 次生成，新增 2 条评分。复评选择 #2，留出误差由 0.045233081870 变为 0.045131772842 | retryDone.png、retryResult.json、retry1.jsonl、retry2.jsonl、export21.json |

## 并发、预算与结论边界

两次 40 候选实验及两次 32 候选实验都用项目明确指定的代码，无模型调用。开发时首次试跑发现 8 个工作器分 4 个探索分片会让一半工作器拿到空任务，只完成 20/40。现在对超过 4 个工作器的批次轮转共享探索分片，候选槽位加锁分配，不挪用复评和留出分片。40 个候选逐个核对源码摘要，未缺失、未重复。模型并行仍可能生成重复提案，工作器数不保证候选多样性。

首次进程采样不充分。v16 只采到 2 个直接子进程，v17 采样依赖本机不存在的 /proc 线程 children 文件，记录的零没有解释力。v18、v19 改用独立观察脚本，匹配评估器与候选哈希，采集隔离评估目录、Python 进程和脚本在临时目录写出的单调时钟区间。PUCT 最多观测到 6 个不同候选的 Python 进程，捕获的计算区间有 2 个不同候选重叠。OpenEvolve 两项均为 1，其归档合并阶段逐个复评。采样可能遗漏短进程。不能据此认定 8 个工作器可以同时复评 8 个不同候选，也没有证明加速比。模型端并行以请求日志中的重叠时间单独验证。

模型调用经过仅监听回环地址的临时转发器，每轮只放行两条指定模型的程序生成请求。保留请求摘要、状态、时间和用量，不保存密钥、请求正文或推理内容。模型先看到同一基线，首批两份请求内容的摘要相同。OpenEvolve 重试时两个候选的注释不同，但返回值均为 1e−6。因此只有一个新的参数值。首批按单次输出上限乘以 2 预留。下一批无法预留时不再生成，已得到的有效候选继续完成独立测试。预算预留不等于计费。中断调用的账单未知。

这些实验检验调度、复算与失败处理，不能从一个参数搜索推导出一般数值微分结论。验证依据为固定评估脚本及给定采样。研究树中的假设有待独立检验。

## 复核

在验收 ZIP 解压目录运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。后者独立核对源码 SHA-256、逐项评分、留出误差、请求状态、节点关联、版本和工具记录。通过三角恒等式对 576、288 点及加密后的 18432、9216 点分别复算，不运行模型生成的代码。表中 JSON、JSONL 文件都在 proof 目录下。项目清单的研究包只包含成果和来源记录，未打包工作区原始脚本。复核时从桌面下载的研究包提取版本正文，按保存的哈希匹配本次项目基线与评估器，在 bubblewrap 内重新执行。验收材料包含这次实验输入和筛选后的记录，未公开含其他会话材料的研究包。

补充检查通过 258 项单元测试、安装包归档及回放校验。单独在 Chromium 加载包内组件，检查 16 节点研究树在 4 种窗口中的显示、历史成果两层引用及焦点恢复、1UBQ.pdb 的 Mol* 查看和无 WebGL 降级。组件检查不代替桌面验收。未覆盖多平台、持续干预、原队列断点恢复及全部工作器数的真实模型并发。

# ScienceDiscovery 0.9.107 程序实验的预算与独立测试

安装包 SHA-256 为 `2d6b8663b7eb97783f8d22bf36001d22dfdcc314d3a0a0ccea4d2e4e46d8f442`。实测使用 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版，Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14，未修改宿主。版本标识差异见 0.9.105 的环境说明。

对照 SD [预算常量和扩展次数](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/schema/src/evolve-budget.ts#L25-L110) 与 [停止原因和允许完成独立测试的条件](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/cancellation.py#L15-L33)。本版仅在下一次输出额度不足时向引擎传递预算停止原因。用户主动停止、等待超时或断线不触发这条路径。预算默认与最高值为 600,000 token，可在主对话下调。按服务商报告的总量扣减，缺失时按预留额度扣减。预留按输出上限计算，未包含对下一次输入长度的精确预估，因此无法保证实际计费上限。

| 桌面操作 | 结果 | 证据 |
|---|---|---|
| 在 0.9.106 同一会话从「我的扩展」上传 0.9.107 | 235 项核对通过。旧 MCP 进程仍回报 0.9.106，插件识别差异，改由当前版本处理。4 项服务、17 个技能和 9 个专家模板清单一致 | prior.png、install107.png、installed.txt、versions.txt、proof/resources.json、proof/hot.json |
| 对已停止的 PUCT 点重新验证，节点 6 沿用 β = −0.07。主对话改为 2 次扩展，提高预算，发送「总预算 96000 token」并确认 | 共 1 次真实模型请求，返回用量 16,295 token，余额不足下一次预留。1 个候选计分，未请求第 2 个。看板明确显示预算不足，完成独立测试并保存 v14 | puctProbe.png、puctBudget.png、puctRunning.png、puctDone.png、proof/puct.jsonl、proof/puctResult.json |
| 从「选基线」沿用 v14 优选，在主对话改用 OpenEvolve，确认隔离试跑，指定 2 次扩展。提高预算后先给总额 96,000 再点启动 | 未达单次输出预留 128,000，仍处于第 3 步，未提交请求或新成果。输入「总预算 128000 token」后才可确认 | openDraft.png、openProbe.png、openBlocked.png、proof/openBlocked.json、openBudget.png |
| 通过主对话确认 OpenEvolve，生成期间回到成果页，查看 v14 溯源并下载复算包 | 通过真实模型生成 1 个候选，用量 74,328 token。余额不够预留第二个请求。保存 v15，看板标明独立测试退步 0.10% | openRunning.png、artifactsRunning.png、trace14.png、openDone.png、proof/open.jsonl、proof/openResult.json |
| 在成果页分别点击复算包 v14 和 v15，在 SD 阅读器下载 | 校验两份包中的清单、脚本、代码、评分规则和分片。按导出分片 9、6 在 bwrap 隔离环境重新执行基线与优选，均与原始结果一致 | export14.png、export15.png、proof/export14.json、proof/export15.json |
| 完全退出测试桌面后启动，再查原会话和服务 | 两次搜索结果和来源保留。宿主的三个引擎自检都返回 0.9.107 | proof/boot.txt、proof/openRestart.json、proof/reboot.json、reopened.png |

## 分数如何解读

验证误差和留出误差均为 MAE，越低越好。PUCT 生成的 β 为 1e−12，复评为 0.045112430431，略高于原基线 0.045106880289，故 v14 保留基线。该候选的事后留出复算为 0.045131773631。这一数值未参与选择，也没有替换 v14 的独立测试成绩。

OpenEvolve 从 v14 继续，生成 β = −0.12797434，复评误差降至 0.045103051040。独立测试误差从 0.045187018903 上升至 0.045232784742。v15 记录了此次退步，两次搜索都没有证明新候选在独立测试上优于基线。


## 验证范围

两次均使用同一台已安装插件的 WorkSwarm 桌面、同一节点和评估器。使用用户指定的真实模型服务，经本机转发器仅放行已确认的 deepseek-flash 程序请求。每个实验只允许一个请求，额外请求会被记录并拒绝。未出现额外请求记录。归档请求哈希、接收时间、HTTP 状态和流式用量，未保存密钥或模型推理过程。最终成果引用 sdresearch 的实验运行 ID 和评分规则哈希。此处“预算不足”指余额不够预留完整的下一次输出，未实际消耗 600,000 token。

解压后运行 `sha256sum -c SHA256SUMS` 及 `python3 proof/check.py`。脚本不导入插件，不运行候选源码。独立读取 β，由三角恒等式对验证集 576 点和留出集 288 点复算。按复评分片选择优选，再对照独立测试。脚本也对未胜出的候选计算留出误差，仅作事后核对，不用于选择。完整研究包包含会话历史，未直接公开。验收材料提供试验输入、候选、评分、筛选后的节点和版本数据、复算包元数据及重新执行结果。

补充检查包括 255 项单元测试、安装包回放和归档脚本。浏览器内单独加载包中组件，核对 16 个节点在四种窗口下的显示和缩放、历史研究包的两层引用及焦点恢复、1UBQ.pdb 的 Mol* 和无 WebGL 降级显示，均通过。见 proof 中的 tree_canvas、report_archive、molstar、reader 日志。组件检查不代替桌面验收。

尚未覆盖服务商真实账单、墙钟超时和预算同时触发、持续干预、并行工作器、全部平台。当前扩展程序实验为串行 1–12 次，单次隔离评估限时 8 秒。原版提供更多扩展次数、并行度和不同的候选时限。热升级后原始 MCP 连接仍可能指向上一版。

# ScienceDiscovery 0.9.106 在模型生成程序期间停止实验

安装包 SHA-256 为 `ead7c8569e003dc03e0e19f71d9416bb817f4d02dd0118394b31c82f9d002702`。在 Debian 13 x86_64、Xvfb、Electron 43.7.6、Python 3.12.14 下运行 [WorkSwarm v0.2.11.beta1](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753) 个人模式开发版。未修改宿主。版本标识差异见 0.9.105 的环境说明。

对照 [原版 SD 的停止语义](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/cancellation.py#L15-L33)。本次验证用户主动停止，保留已经计分的进展，不追加留出测试。预算耗尽时的收尾另行验证。

| 桌面操作 | 结果 | 证据 |
|---|---|---|
| 0.9.105 在研究树节点 6 沿用已中止实验的 #1，确认基线和预算，OpenEvolve 收到首段流后点「停止实验」 | 已取消，未出现新候选，原始状态仍留有 pendingModel。点击至本地客户端断开约 0.893 秒 | prior.png、oldBudget.png、oldStart.png、oldStopped.png、proof/old.jsonl、proof/oldAfter.json、proof/oldDelayed.json |
| 「我的扩展」上传 0.9.106，回到原会话点「重新验证」 | 235 项核对通过。旧记录显示已取消，历史检查点未保留请求阶段。新实验回到第 1 步，需要重新确认。宿主 MCP 注册 0.9.106，热升级时实际响应仍为 0.9.105，插件自检发现差异，试跑使用 0.9.106 | install106.png、installed.txt、versions.txt、upgrade.png、retry.png、proof/retry.json、hotProbe.png |
| 选择提高预算，确认并启动 OpenEvolve，收到首段流后点停止 | 客户端约 0.557 秒后断开。看板说明正在等待第 1 次模型回复时停止，0/1 计分。记录中只保留停止阶段和编号，清除 pendingModel | openBudget.png、openStart.png、openStopped.png、proof/open.jsonl、proof/openBefore.json、proof/openAfter.json |
| 退出测试 Electron，再启动并打开同一会话看板 | 记录与退出前一致，未重发。4 项服务、17 个技能及 9 个专家模板清单保持一致。三项引擎自检都报 0.9.106。刚启动时网关尚未就绪，等待就绪后复查通过 | reopened.png、proof/openRestart.json、proof/boot.txt、proof/resources.json、proof/hot.json、proof/reboot.json |
| 再次重新验证，在主对话发送「改用 PUCT」，确认试跑和提高后的预算，收到首段流后点停止 | 新 ID 仍指向节点 6 的同一基线。客户端约 0.463 秒后断开。看板显示已停止，计分仍为 0/1 | puctProbe.png、puctBudget.png、puctStart.png、puctStopped.png、proof/switch.json、proof/puct.jsonl、proof/puctAfter.json |
| PUCT 重新验证，使用标准预算，在非流式请求发出后点击停止 | 点击至客户端关闭约 0.253 秒。约 81.5 秒后上游返回 HTTP 200，此时客户端已关闭。再次核对状态，未写入迟到结果 | standardProbe.png、standardBudget.png、standardStart.png、standardStopped.png、proof/standard.jsonl、proof/standardLate.json |

## 验证方法和边界

沿用节点 6 的五点差分实验，基线 β 为 −0.07。四次在已安装的桌面端使用主对话确认并通过 sdresearch 试跑。以用户指定的模型服务为上游，测试机的本地转发器仅允许指定的 deepseek-flash 程序请求。每次放行一个请求，记录原始请求的 SHA-256、模型名称、流式标志、时间与 HTTP 状态，不归档密钥、请求正文或模型输出。没有使用录制的模型回复。old、open、puct、standard 的记录均在 proof 目录。Before 表示停止前，After 表示停止后，Late 表示稍后读回的状态。

计时从自动化调用点击动作前的时间戳起，到本机转发器读到客户端 EOF 为止，包含界面响应延迟。流式测试先观察到上游 HTTP 200 和首行响应，未检查首行是否含候选代码。链路断开只能证明本地客户端已经关闭。对端可能继续运行，服务端计费需按服务商记录核对。标准预算下，测试转发器主动等待已发出请求的上游响应，以便检查迟到的数据能否影响会话。

各次都只有基线计分，未发布新候选、优选、留出测试或 v14。已将现场会话的版本、实验列表和分支逐项与 v13 时的快照比较，布尔结果保存在 unchanged，不公开全部会话。安装包内未包含测试转发器。独立复核可在解压目录运行 `sha256sum -c SHA256SUMS` 及 `python3 proof/check.py`。脚本读取基线常量，由三角恒等式复算 576 个验证点的 MAE 为 0.045106880289，核对已保存的候选来源、评估器哈希、请求阶段、事件顺序和重启状态。它无法代替现场的网络与桌面测试。

253 项单元测试通过。archive.log 和 replay.log 含离线检查，不能作为模型实测结果。未覆盖服务商账单、全部模型后端、已收到候选但尚未评估时停止的桌面操作、预算耗尽后的最终评估、原队列续跑或其他平台。热升级后宿主 MCP 仍可能保留旧连接。Linux 开发容器在实验已停的情况下退出也复现了服务树退出告警，仅剩 Z 状态 esbuild。两份宿主报告均未提交成功。

# ScienceDiscovery 0.9.105 桌面重启与实验恢复

安装包 SHA-256 为 `f577cf3be4fa202ca463c5b9487d406f25cd8bb172fe9127f7e3d2f83c767a4d`。Debian 13 x86_64 容器，Xvfb，Python 3.12.14，Electron 43.7.6，个人模式，未修改宿主。WorkSwarm 使用 [v0.2.11.beta1 的源码](https://github.com/openJiuwen-ai/jiuwenswarm/tree/6ea54cfac9a74ce8d56cf3c935b2e76f04b8b753)，运行入口 main.cjs 与该标签的 Git blob 一致。标签内 Electron package.json 标为 0.2.5.beta1，顶层 pyproject.toml 标为 0.2.9.beta5。测试为开发构建，未覆盖正式分发包或 macOS。

对照 SD 固定提交的 [PUCT](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/puct_engine.py#L1132) 与 [OpenEvolve](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/openevolve_engine.py#L868)。两处实现都拒绝仅靠序号恢复引擎。插件允许重新选择已评分程序作为基线，生成新实验 ID 并重新确认。每个会话最多额外保留 3 次符合条件的中止记录，仅供原分支选择。尚未重建原搜索树或种群，也未验证原版完整 UI 的恢复路径。

| 桌面操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 0.9.104 在节点 6 确认 PUCT，显示 1/4 时向测试 Electron 主进程发 SIGTERM，重新启动 | 基线和候选 #1 留存，原先只显示检查模型、样本和宿主连接的笼统提示。既有 12 个成果版本未变 | prior104.png、proof/beforequit.json、proof/onexit.json |
| 上传 0.9.105，打开相同会话，点「重新验证」 | 核验安装文件 235 项。旧记录仍保留原提示。新设计回到第 1 步。宿主 MCP 仍返回 0.9.104，插件改用本版服务。完全退出后再开，宿主三项检测均返回 0.9.105 | install105.png、installed.txt、versions.txt、upgrade.png、retry.png、proof/upgrade.json、proof/retry.json、proof/boot.txt |
| 确认试跑和四次扩展，PUCT 进度为 1/4 时退出桌面 | 网关关闭前仍完成 4 个候选的实际评估，生成 v13。退出窗口和主动点击停止有不同效果。前 12 版未变，实验列表按 10 条滚动。成果、节点 6 与 MCP 工具记录的运行 ID 一致 | probe.png、budget.png、running.png、finished13.png、proof/stop105.json、proof/onexit105.json、proof/result13.json |
| 选基线，选择先前中止的 PUCT 候选 #1，再次确认试跑 | 即使已有 v13，仍能选回旧实验。新设计复评通过，进入第 2 步 | history.png、archived.png、chosen.png、validated.png、proof/fork.json |
| 新建 OpenEvolve，发送「验证节点 6：work/stop105/run.json」，确认四次扩展，1/4 时再次发 SIGTERM | 本次在最终结果返回前断开。重启后显示已中断，只有基线与候选 #1 计分，没有留出测试、优选或 v14，没有自动重跑。重启前后记录相同 | budgetOpen.png、runningOpen.png、reopened.png、proof/openRunning.json、proof/openStopped.json、proof/openRestart.json |
| 新实验 → 选基线 → 最近中止的 OpenEvolve → #1 → 确认，继续 | 能同时看到两次中止记录。两种引擎的 #1 都是 β = −0.07，复评 MAE 都为 0.045106880289，停在第 2 步等待确认。两次沿用均未复用授权 | both.png、openPick.png、openStart.png、openValidated.png、proof/openFork.json |
| 对比升级前、热升级及两次重启后的服务、技能和专家清单 | 4 项服务、17 个技能和 9 个专家模板清单一致。未在本轮逐项调用 | proof/resources.json、proof/hot.json、proof/reboot.json、proof/final.json、proof/afterboot105.txt |

## 独立核算

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。复算只使用标准库，通过语法树读取常量，由三角恒等式独立计算五点差分误差，不加载插件或执行候选。复评分片共 576 点，留出分片共 288 点。基线和四个候选的复评 MAE 依次为 0.045383033473、0.045106880289、0.045286191411、0.045190550064、0.045111312661。PUCT 选择 #1，留出 MAE 从 0.045233081870 降至 0.045187018903，下降约 0.102%。此结论只适用于该组样本。

本轮为项目程序实验，实际使用 sdresearch 和 bwrap，模型调用 0 次。清单位于 proof/run.json。PUCT 使用 measure.py，OpenEvolve 在其单独项目目录中使用 long.py 的内容作为 measure.py。两者分别对部分参数等待 3 秒或 4 秒以留出退出操作时间，计算公式相同。单元测试 251 项通过，archive.log 与 replay.log 是补充检查。未覆盖模型生成中断、强杀整个进程组、停电恢复或所有功能。

Linux 开发容器退出时三次出现宿主服务树未关闭的告警，退出后对应进程组只剩僵尸 esbuild。已整理独立复现报告，未验证实际安装更新是否受阻。热升级后宿主 MCP 仍可能指向旧进程，插件的版本检测和独立处理仅覆盖插件自身的任务。

# ScienceDiscovery 0.9.104 中止程序实验后沿用候选

安装包 SHA-256 为 `0b2b6ff673c6cb168958b63e28c61f680979f19d418695a61d25bd6ad9f06e7e`。测试环境为 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式。没有改动宿主。对照原版 [停止原因及是否允许留出测试](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/cancellation.py#L18) 和 [候选源码保存](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/candidates.py#L64)。本轮测用户主动停止，未测预算耗尽后的收尾。

| 桌面操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 在「我的扩展」上传 ZIP，回到节点 6 的会话 | 核验 235 项。升级前 11 个版本和 10 个实验。宿主 MCP 仍报 0.9.103，插件按 0.9.104 处理 | install104.png、installed.txt、versions.txt、prior.png |
| 选择新实验，发送「验证节点 6：work/stop104/run.json」 | 清单、基线、评估器和四个项目候选在 proof 中。基线 β = 0.31，候选 #1 为 −0.07。评估器计算五点差分误差，第二项设置 3 秒等待便于操作，不改变评分公式 | start.png、probe.png、budget.png、proof/run.json、proof/measure.py |
| 确认 PUCT，看到 1 / 4 后点「停止实验」 | 已取消，仅保留基线与 #1 的计分。没有独立测试结果、优选、成果版本或新增实验记录 | runningpuct.png、stoppuct.png、candidatespuct.png、proof/puct.json |
| 临时给评估器加一行注释，点「选基线」下的「本次 · 候选 #1」 | 文件变化触发拦截，恢复原文件后重选回到第 1 步。核对并确认，新基线复评 MAE 为 0.045106880289，符合此前 #1 的归一化得分。未沿用授权 | changed.png、restoredpuct.png、validatedpuct.png、proof/changed.json、proof/puctFork.json |
| 取消草案，在新实验下选 OpenEvolve，重新提交同一清单，在 1 / 4 时停止，完全退出后重启 | 重启前后保留的第一个候选、代码和评分一致。没有创建新版本。三项宿主引擎自检都返回 0.9.104，宿主资源清单一致 | budgetOpen.png、runningopenevolve.png、stopopenevolve.png、reopened.png、proof/openevolve.json、proof/afterboot.json、proof/boot.txt |
| 从「选基线」选择本次 #1，重新核对并试跑 | 草案来源为中止的 OpenEvolve 实验，保留原始编号、源码和评估器摘要及研究节点。验证阶段实测 MAE 与 PUCT 相同。选择提高预算并确认一次扩展 | restoredopenevolve.png、validatedopenevolve.png、source.png、modelBudget.png、actual.png、proof/openevolveFork.json |
| 主对话确认一次真实生成，打开看板和成果溯源 | deepseek-flash 通过流式接口返回 β = −0.11，服务报告 76,826 token。复评 MAE 从 0.045106880289 降至 0.045104158073，独立测试 MAE 从 0.045187018903 升至 0.045218593327。看板显示「退步 +0.07%」。v12 记录了中止实验的 ID、#1、原始代码摘要、评估器摘要及关联节点。原有 11 个版本不变 | done.png、trace.png、proof/v12.json、proof/requests.jsonl、proof/responses.jsonl |

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本提取候选中的常数，以三角恒等式独立复算实测的复评和留出误差，比较代码及评估器摘要，不执行候选。两次中止运行只核对已计分部分。模型请求经临时本地转发，记录请求摘要、是否含基线、模型与 HTTP 状态等元数据，未打包密钥或流式原文。249 项自动化测试和离线回放检查为补充。

当前可沿用的是本分支当前中止程序实验中已经送达会话的计分候选。替换当前实验前需要先选择，旧版只存分数的中断记录无法补回源码。新草案需要重新验证并授权。原搜索队列、随机状态、未完成的请求和未送到宿主的候选均没有恢复。此次中止发生在项目候选搜索期间，模型在后续新实验中实际调用一次。模型生成过程中停止、运行时强制退出以及 macOS 生产版仍待回归。

# ScienceDiscovery 0.9.103 退出 Evolve 与恢复确认

安装包 SHA-256 为 `f46eeb6536ef32be3ed183f5d334a7c15ebf6e6cba6a1a216d29fbd36d0585d7`。使用 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式。没有改动宿主。对照 [原版 Evolve 版本及评估说明](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/evolve.md#L29)。本次验证设计期退出、历史文件变动、覆盖升级和同版重启。运行中任务的断点恢复另行验收。

| 桌面操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 0.9.102，在 v7 选择 #2 前，临时给测试评估器增加一行注释 | 读到变化后原地提示，未改变原设计 ID。恢复原文件，再选同一候选，成功回到第 1 步 | proof/changed.png、proof/changed.py、proof/restored.png、同名 JSON |
| 取消这份草案，选 v11 的 #1，确认试跑后完全退出并重启 | 该候选由上轮真实模型生成。β = −0.22014。两次试跑复评 MAE 为 0.045117861708。重启后仍在第 2 步。点输入框的 × 返回普通会话，右侧仍显示等待确认，容易误解 | proof/draft.png、proof/validated.png、proof/pending.png、proof/exit.png、prior.png |
| 通过「我的扩展」上传 0.9.103 并回到相同会话 | 核验 235 项。看板改为「草案已保留」。升级恢复保留代码、评估器、候选来源与研究节点，清空试跑结果，关闭自动执行，重新核对第 1 步 | install103.png、installed.txt、upgrade.png、resume.png、proof/resume.json |
| 主对话确认验证，再点 × | 新版 sdresearch 实际执行基线与无效候选校验，MAE 与原记录一致。输入框退出确认流程，右侧显示草案停在第 2 步。宿主 MCP 路由仍返回 0.9.102，插件使用 0.9.103 执行 | versions.txt、newprobe.png、off.png、proof/beforeboot.json |
| 完全退出，重启 0.9.103，打开原会话和科研笔记 | 普通模式不出现确认按钮。设计与退出前逐项一致，三项宿主引擎自检均返回 0.9.103。主对话重新选择 Evolve 恢复第 2 步，点 × 再次退出 | reopened.png、back.png、leave.png、proof/afterboot.json、proof/boot.txt |

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本从代码读取 β，以正弦加法公式独立核对 576 个采样误差的均值，不运行候选代码。原项目 minus.py 最后包含换行，v7 的候选正文不含该换行，分别保留两个文件并核对记录中的代码摘要。11 项成果和 10 项实验、研究分支在本轮全过程保持不变。宿主的 9 个专家模板、17 项已安装技能和 4 项服务检查记录一致。

本次运行包含真实的隔离试跑，使用上一轮模型生成的代码，未申请新一轮模型搜索。247 项自动化测试与归档检查作为补充。点击 × 退出模式会保留已打开的科研笔记标签，关闭该标签仍用宿主的关闭按钮。macOS、生产包、执行中断点恢复及同包全功能回归仍待验收。

# ScienceDiscovery 0.9.102 从历史程序候选继续实验

安装包 SHA-256 为 `6080c54b9ce41ca7e29c96d58153a56ba0e5d203e6c5bd761d911bcb098a6e3b`。桌面环境为 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式。未改动宿主。对照 [原版 Evolve 版本及留出评估说明](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/evolve.md#L29)。本轮验证继续优化的行为，未确认原版有完全相同的候选菜单。

| 桌面操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 在「我的扩展」上传 ZIP，再打开原研究会话 | 核验 235 项。原有 10 个版本，9 次实验。宿主 MCP 仍报 0.9.101，插件自检提示按 0.9.102 处理 | prior.png、install102.png、upgrade.png、installed.txt、versions.txt |
| 在输入框下点击「选基线」，选择 v7 · OpenEvolve · mae，再选 #2 | v7 的计分编号为 0、2、3、4。#0 为原优选。点 #2 后回到第 1 步，仍关联研究树节点 6。未继承原运行授权 | history.png、candidates.png、chosen.png |
| 点击「核对基线和评估器」，在主对话确认验证 | 读到 β = −0.07。新基线与 v7 的 #2 代码摘要相同，评估器与原项目文件摘要相同。bwrap 试跑两次，无效候选被拒绝，复评 MAE 为 0.04510688 | code.png、probe.png、proof/v7.json、proof/contract.py |
| 手动提高输出预算，确认启动一次扩展 | 使用 deepseek-flash 流式生成新候选，临时转发仅记录请求摘要、模型、是否包含旧基线、HTTP 状态等元数据 | budget.png、running.png、proof/requests.jsonl、proof/responses.jsonl |
| 查看 Evolve 看板与「成果溯源」 | 一次真实模型调用，服务报告 52,491 token。v11 的新候选 β = −0.22014，复评 MAE 为 0.045117861708，高于基线 0.045106880289，故保留 β = −0.07。留出 MAE 从 0.045187018903 到 0.045187018903，未改善。运行记录为 sdresearch.evolve_run 0.9.102 | done.png、trace102.png、proof/v11.json、proof/preserved.json |

重启前后核对 11 个版本、10 项实验、分支和当前设计，研究节点 6 展示最近六次，研究材料保留最近十次。宿主 MCP 的三个引擎自检在完全退出并重启后都返回 0.9.102。见 proof/boot.txt、proof/restored.json 和 reopened.png。

解压后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本提取候选中的常数，对正弦函数使用加法公式独立复算 v7 和 v11 的已计分项，不执行模型代码。历史版本 v7 的 #1 缺失，不给它补分。保留的请求摘要和响应状态仅用于核对调用次数，独立复算使用实际保存的候选。245 项自动化测试及离线归档检查作为补充。

范围限制包括仅支持当前分支最近十项实验中仍保留代码、评分和评估器的程序候选。选取后创建新实验，需重新确认，未恢复搜索队列。项目原文件变动需要恢复或重新提交。原版持续干预、其他系统、生产安装包及全部模块同包回归仍待验收。

# ScienceDiscovery 0.9.101 评估器诊断和失败恢复

安装包 SHA-256 为 `bbcf26b57eabe9d664a204bbf15ce380c5919628576ad81447a42ff86f8f31d4`。桌面环境为 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式。未改动宿主。原版的 [script_domain](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/evolve/src/sciencediscovery_evolve/script_domain.py) 区分评估器运行失败和主动标记无效。本轮复测上次节点 6 的程序实验。

| 操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 在原生「我的扩展」上传 0.9.101，打开同一会话 | 核验 235 项。升级前 8 个版本。宿主 MCP 仍报 0.9.100，插件自检提示按 0.9.101 处理 | prior.png、install101.png、upgrade.png、installed.txt、versions.txt |
| 从主对话发送「验证节点 6：work/nonzero100/broken101.json」，确认评估器试跑 | 评估器写入格式错误的 JSON。第 1 步提示输出格式及字段要求，保持待确认。界面没有显示故障文件里的私有测试标记 | brokenJson.png、proof/baselineError.json、proof/broken101.py |
| 选择 OpenEvolve，重新提交上次的 strict.json，核对清单、试跑与四次扩展预算后确认 | 与 0.9.100 失败记录的所有输入摘要一致。基线通过，首个项目候选为零，脚本抛异常且没有写结果。第 4 步明确标出第 1 次扩展中断、SCIENCE_AGENT_RESULT 和 valid=false。未生成版本 | openevolveStrictResult.png、proof/strictFailure.json、proof/failed101.json |
| 点「重新验证」 | 回到第 1 步，同一份清单，未自动启动。两种失败与重试之后原 8 个版本、旧实验和分支均保持一致 | retry101.png、proof/retry101.json |
| 在同一主对话改交 contract.json，评估器按协议拒绝零值，重新核对及启动两种引擎 | OpenEvolve v9、PUCT v10 各尝试 4 次，3 个新候选计分，1 次未计分。两者都按复评结果保留 β = −0.11 的基线。独立测试 MAE 持平于 0.045218593327。文件候选无模型调用，未用预置分数 | openevolveContractResult.png、puctContractResult.png、trace101.png、proof/v9.json、proof/v10.json |

完全退出后重新打开同一会话。10 个版本、9 项实验、分支和当前设计与退出前逐项一致。宿主 MCP 的三个引擎自检都返回 0.9.101，见 proof/boot.txt、proof/restored.json、reopened.png 和 end101.png。

复核时在解压目录运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本读取常数返回值，用正弦加法公式独立复算各分片的平均绝对误差，不执行候选。已复核两次实验实际保留的候选和基线，未计分项未补算虚构分数。

本轮使用项目候选。未重新调用模型生成新的代码。243 项自动化测试及离线归档复算是补充检查。未计分数量按尝试次数与计分数量之差显示，不推断所有未计分项的原因。引擎抛异常时仍可能提前终止，修正清单后需要重新确认。诊断仅展示固定类别，未知异常不会原样转发。尚未覆盖每种系统、资源耗尽及所有格式错误。

# ScienceDiscovery 0.9.100 沿用优选代码继续实验

桌面环境为 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖安装，未改动宿主。ZIP 的 SHA-256 为 `e8435fa9d025f93b4cb63472b245d01bdf9f5a1aea1440fdacc771b6c792b4e5`。

[原版关于从已有版本继续优化的说明](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/evolve.md#L29)。本次在同一研究树第 6 个节点，使用已完成的程序实验优选代码创建新草案。新实验使用新的运行标识，需重新确认。历史版本、候选和评分均保留。适用于能通过完整性检查、能装入会话草案的程序与评估器。尚未实现从任意历史候选或中断时的整个种群恢复。

| 操作 | 结果 | 证据 |
|---|---|---|
| 在 0.9.98 重新打开既有研究树会话，查看 OpenEvolve 的 4 个项目候选。升级到 0.9.99，核对安装目录和宿主服务 | 235 个文件一致，两个子插件由宿主启用。宿主 MCP 仍报 0.9.98，插件自检显示使用同版本服务。自检后宿主技能、专家模板及 MCP 清单与升级前一致 | prior.png、install99.png、restored.png、proof/installed99.txt、proof/versions99.txt、proof/resources.json、proof/hot.json |
| 对话框下点「沿用优选」并打开代码核对页 | 旧版 v3 复评优选 #2 在独立测试曾退步约 0.17%。新基线准确采用该候选的 beta = -0.1 和原评估器，保留原始代码、指标方向和研究节点 | openDraft.png、openCode.png、proof/v3.json、proof/measure.py |
| 逐步确认试跑和模型预算，选「提高预算」再「确认并启动」 | 隔离环境两次复评基线 MAE 均约 0.0451048，评估器拒绝无效候选。仅授权一个模型候选，原四个项目文件不参与新一轮扩展 | openProbe.png、openBudget.png、openStart.png |
| OpenEvolve 以 v3 优选为起点，DeepSeek Flash 返回完整候选后由引擎隔离评测 | 生成 v4，β 从 −0.10 变成 −0.11，服务报告 63,190 token。复评 MAE 从 0.04510478 降至 0.04510416，独立测试从 0.04521070 升至 0.04521859，退步 0.0175%。看板显示退步 | openResult.png、proof/v4.json |
| 对话框下再次点「沿用优选」，输入「改用 PUCT」 | v4 优选的 SHA-256 与下一轮基线一致。0.9.99 已经切换算法，但额外调用了会话模型解释设置。测试代理只允许此题的候选生成，拒绝了多余调用，主对话报 HTTP 403。此时尚未开始 PUCT | puctDraft.png、puctSetting.png、puctProbe.png |
| 0.9.99 确认并启动 PUCT，使用 v4 代码、相同评估器及提高预算 | 服务报告 28,198 token，候选为 β = 0。原脚本只检查数值类型、有限性和绝对值上限，未强制非零。候选复评误差较大，v5 保留原基线。独立测试 MAE 持平。零值不满足研究假设，不能据此认为目标已实现 | puctBudget.png、puctStart.png、puctResult.png、trace99.png、proof/v5.json |
| 覆盖安装 0.9.100，核对 v1–v5 后，在测试模型代理停止的情况下点「沿用优选」，发送「改用 OpenEvolve」「改用 PUCT」「改成 2 次扩展」，试跑评估器后取消 | 切换和修改预算均在本地确认。未产生额外版本、评测或节点变化。分栏时「沿用优选」「看板」「切换」同一行，新增实验入口用加号。变更模型预算仍需重新确认 | install100.png、restored100.png、openSetting100.png、puctSetting100.png、rounds100.png、probe100.png、proof/layout.json、proof/hotCheck.json |
| 0.9.100 为节点 6 提交独立的 work/nonzero100/strict.json，基线文件为 v5，固定四个项目候选。评估器在零值时抛出异常 | PUCT 跳过异常项，保存 v6。OpenEvolve 提前停止，零个新增有效候选，无新版本。此处在同一会话另行提交更正清单，未自动重试。插件报错仍笼统 | puctStrictResult.png、openevolveStrictResult.png、proof/strictFailure.json、proof/nonzero.py |
| 0.9.100 再提交 work/nonzero100/contract.json，零值时按协议写入 valid=false，保持基线、四个项目候选和评分公式不变 | OpenEvolve v7、PUCT v8 均排除 β = 0，实测 −0.07、0.2、0.01 三个候选。两者复评都保留 −0.11，独立测试误差持平。目标未达成。节点卡片保留最近 6 个实验，材料仍有 7 条，全部成果 v1–v8 可查 | openevolveContractResult.png、puctContractResult.png、trace100.png、proof/contract.py、proof/v6.json 至 v8.json |

复核时在解压目录运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本读取常数返回值，用正弦加法公式独立复算各分片的平均绝对误差，不执行候选。复评分为 1 减去验证分片的平均绝对误差，选择时不看独立测试分片。v1–v3 是此前已有记录，v4–v5 是本次 0.9.99 的两次真实模型实验，v6–v8 是 0.9.100 的真实项目候选实验。后者无模型生成费用。两份模型请求摘要仅包含候选生成，未记录代理拦截的叙述请求。HTTP 200 表示流已打开，最终结果另由引擎记录与独立复算核实。240 项自动化测试是补充证据。

完全退出后重新打开同一会话，实测 0.9.100 的 PUCT、OpenEvolve、研究树都通过宿主 MCP 自检。8 个成果、7 项实验、分支和当前设计与退出前逐项一致，见 proof/boot.txt、proof/restored.json、reopened.png、end100.png。两次真实模型实验在 0.9.99 上完成。最终包重新验证了设置指令、运行入口、严格评估器、项目候选、版本和重启恢复，未重复付费生成。仍需改善脚本异常诊断，避免把非零等文字约束误当成评估器已经实施的约束。

# ScienceDiscovery 0.9.98 研究树运行中的暂停与恢复

在 Debian 13 x86_64、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式操作。未修改宿主。安装包 SHA-256 为 `e36f32db62917308e940ed723a82aef193c52fc756f4dcd8411ef20e3e5d338b`。

[原版控制说明](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/idea-tree.md#L42) 要求请求进行中也能暂停，放弃该响应，保留研究，标明用量未知。此前曾有一次点击后仍在运行，没有留下当次回执。本轮 0.9.96 的三次对照均已接受首次暂停，未复现那次失败，无法断言其原因。

在主会话登记「研究树：在等距采样的光滑函数上，如何比较步长对微分误差的影响？不联网。请只登记课题，回复已登记，等待我点击启动。不调用工具。」。在同一研究上依次点击「启动研究」或「继续研究」，等待发出首个真实 DeepSeek Flash 请求，再点一次「暂停研究」。通过「我的扩展 → 创建 → 上传文件创建」依次装入 0.9.97 和 0.9.98，最后退出桌面、重开同一会话再测。两个包各核验 235 项，宿主启用了两个子插件。

| 桌面操作 | 启动至暂停点击前，带暂停按钮的输入区版本数 | 首次暂停回执 | 脱敏事件与截图文件名前缀 |
|---|---|---|---|
| 0.9.96 运行三次 | 3、3、4 | 3/3 接受 | before |
| 0.9.97 仅改变主动刷新目标 | 2、3、3 | 3/3 接受 | after |
| 0.9.98 热升级后，保留右侧看板 | 1、1 | 2/2 接受 | warmClick |
| 0.9.98 完全重启后，收起看板、运行中打开看板各一次 | 1、1 | 2/2 接受 | coldClick |

宿主会自动刷新读取过相应状态的界面，还会校验点击时的版本。98 运行时通过当前用户、会话和任务标识生成退出、暂停、看板三个入口。轮次、请求数、节点和阶段在右侧更新。暂停仍需通过宿主校验并匹配当前任务。结束或退出后恢复按会话状态渲染。若准备阶段暂停，在发出检索或引擎请求前再检查停止信号。

- 0.9.98 四次暂停从发出点击到收到 handled 回执分别约 32、41、33、37 ms，到收到恢复操作栏的帧约 582、475、791、507 ms。使用桌面 WebSocket 事件时间，未测屏幕绘制完成时间或引擎内部结算耗时。仍需独立核对原版约 250 ms 的引擎目标。
- 本轮同一课题十次启动都在第一个请求期间暂停。服务端十次均返回 HTTP 200，已发出的请求仍可能计费。请求 9、10 发生在重启期间，未含课题，单独排除。未保存模型原文或密钥。最后一次上游响应返回后复读，仍为一个无评分根节点、0 轮、0 版本、十条 stopped 活动，用量未知。这里没有完成一轮科研实验，也没有用暂停记录代替成果。
- 热升级后，宿主 MCP 工具实报仍为 0.9.96，插件通过自己的当前版本服务运行，研究快照分别记为 0.9.97、0.9.98。完全重启后 PUCT、OpenEvolve、Idea Tree 三项自检均实报 0.9.98。技能、专家模板和服务清单在自检完成后与升级前一致。自检期间曾短暂只列出三个服务。PUCT 和 OpenEvolve 此次只复核服务版本及离线回放，未重新跑完整桌面实验。
- 验收包内运行 `sha256sum -c SHA256SUMS` 与 `python3 proof/check.py`。可查 installed.txt、versions.txt、proof/boot.txt、proof/requests.jsonl、proof/responses.jsonl、proof/restored.json、proof/late98.json 和对应截图。237 项自动测试及归档检查仅作补充。尚未覆盖切换用户时的并发暂停、所有阶段和不同平台。

# ScienceDiscovery 0.9.96 课题登记与研究控制

在 Debian 13、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式操作，未改动宿主。ZIP 的 SHA-256 为 `8b09c2154d58776978eea898e6e9cf71835705bc8e3855fb9679a4d3cf17d99f`。参照 [原版固定提交的研究控制说明](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/idea-tree.md#L42)，已启动的研究保留目标、资料和设置，暂停期间的在途请求仍可能计费。

| 操作 | 观察 | 验收包内证据 |
|---|---|---|
| 0.9.94 在原生会话登记数值微分课题，点击启动后，检查候选 #6 的评审 | “请只登记课题，回复已登记，等待我点击启动”进入研究目标，评语讨论是否登记成功。已保存的旧成果不改写 | before.png、proof/before.json |
| 从「我的扩展 → 创建 → 上传文件创建」升级 0.9.95 | 核验 235 项。安装过程中 sdsources 曾短暂不在宿主清单，自检完成后恢复。宿主已登记 0.9.95，仍在使用旧连接 | upgrade95.png、proof 目录中的 installed95.txt、versions95.txt、during95.json、hot95.json、warm95.json |
| 0.9.95 重启后在新任务原样发送同一请求，选择「选项 → 研究参数 → 快速」 | 插件在主会话本地回复，研究问题、无噪声约束和“不联网”均保留。未建立树、未生成成果。登记期间观察到一个与新任务启动时哈希相同的模型请求，不含课题或登记语句。未声称宿主完全无网络流量 | registered、quick，proof/registered.json、requests.jsonl |
| 启动后在首个模型响应前点「暂停研究」 | 从自动化点击方法返回到检测到暂停按钮消失约 0.21 秒。引擎保存一个根节点、零轮、一次请求、用量未知，未产生评分或成果。上游约 36 秒后仍返回 HTTP 200。看板显示已暂停，输入区缺少继续按钮 | active、paused、pausedBoard，proof/pause.json、timing.json、responses.jsonl |
| 0.9.96 在同一桌面上覆盖升级，再向原会话发送同一登记指令 | 使用输入区的紧凑操作栏。原课题未复制，研究 ID、资料、活动及状态均未变化。「继续研究」「结束研究」可见 | upgrade、repeat、installed.txt，proof/repeat.json |
| 点击「结束研究 → 保留研究 → 继续研究」 | 确认弹出后取消，恢复后的首个真实模型请求与已放弃的请求 SHA-256 相同，均含课题、不联网条件，均无登记指令 | endPrompt、kept、resume，proof/requests.jsonl |
| 在 0.9.96 完成快速第一轮，点击「研究成果 v1」 | 实际由 sdresearch 0.9.96 执行。2 个候选、3 个节点、13 次完成的模型调用，另有 1 次已放弃。全部 14 份研究请求含问题和“不联网”，没有登记指令。两项评分按模板复算为 7.975 和 7.15，聚合评审回到数值微分问题。用量未知的标记保留。版本仅计本轮完成的 13 次，树记录共 14 次 | design、aggregation、done、trace，proof/done.json、v1.json、requests.jsonl、responses.jsonl |
| 核对宿主升级清单、热升级 MCP 和重启连接 | 两次覆盖升级自检结束后，宿主管理的 17 项技能、9 份专家模板及 4 个 MCP 服务清单保持一致。复用 34 个科研工具，仅补 6 个。保留了原有的 4 份专家草稿和 1 个停用技能。热升级连接仍返回前一版，版本检查让本次任务使用打包的新版进程 | versions.txt、proof/resources.json、hot.json、warm.json、reboot.json、final.json、boot.txt |
| 0.9.96 完全退出重启，在新任务登记另一个课题、启动后立刻点暂停 | 第一次点击后 6.5 秒仍未出现继续按钮，约 20 秒后再次点击才暂停。点击「结束研究 → 确认结束」，继续入口消失。迟到响应未写入，仍为零成果。不能断定第一次点击失败是宿主还是插件引起 | fresh、live、afterClick、paused96、confirm96、ended96、proof/late.json |
| 返回原任务，点「研究成果 v1」，再到第三个会话提交与第二个会话相同的题目 | 研究数据和完整成果列表与重启前一致。第三个会话 ID 独立，等到首次进度刷新后再点暂停，约 0.34 秒后出现继续按钮 | restored、another、liveStable、stable、proof/restored.json、timing96.json、stable.json |

**如何复核**　解压验收包，运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本根据原始阶段分数重算两项加权评分，核对正文、输入材料、评审、工具调用摘要和暂停恢复前后的记录。模型经过本机临时转发至指定服务。requests.jsonl 与 responses.jsonl 只记前两版测试窗口的请求元数据和内容特征，cold 开头的文件记录 0.9.96 重启后的窗口。未保存密钥、原始请求或模型内部推理。时间来自测试机，截图与请求日志使用的时区可能不同。归档、回放、234 项单元测试仅作补充。

**范围**　针对以完整句子提出的中文「只登记课题」等明确要求，含聊天入口、研究树命令和新课题入口。未用模糊匹配删除普通研究表述，旧研究的已冻结目标不追溯修改。此次只完成快速模式第一轮，评分是模型评审，未做节点实验。快速点击暂停时仍可能没有响应。未覆盖深入强度、更多自然语言表达、macOS 或完整原版功能。

# ScienceDiscovery 0.9.94 研究树画布与节点实验

在 Debian 13、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式测试。宿主源码未改。对照 [原版全屏操作](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/idea-tree-fullscreen.spec.ts#L227) 和 [研究树流程](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/idea-tree-journey.spec.ts)。原版规范对照与本轮插件实测分开记录。安装包 SHA-256 为 `ed4a2ada4256fdd6d7f5db3bed92a601c3bee44f3404a88a4fa6f77dc8e6c5e0`。

| 版本和操作 | 实测 | 验收包内证据 |
|---|---|---|
| 0.9.93 新会话，在主对话提出等距五点估计导数问题，选择标准强度，点击启动研究 | 真实 deepseek-flash，研究树经 sdresearch 完成第一轮后暂停，31 次引擎请求，47,168 token。共 16 个节点，候选 #6、#11、#16 分别得 4.95、4.35、4.45 分。未运行余下两轮，未添加外部文献 | registered、start、tree1，proof/tree.json、v1.json |
| 0.9.93 选中 #6，打开交互画布，在分栏和放大之间切换 | 717 和 1489 像素宽时画布都只有 384 像素高，只完整显示 6/16 个节点。Esc 未收起宿主外层全屏 | oldColumn、oldFull、escape，proof/old*.json |
| 0.9.93 在测试工作区放入清单、基线与评估器，主对话发送「验证节点 6：work/fd/weights.json」，逐步确认后启动 PUCT | 基线重复执行并检查损坏候选。首次运行时第二个候选触发输出上限，保留失败记录，成果仍为 v1。点击重新验证，复核评估器，提高预算后确认并启动 | design1–3、budget、retry1、retry3、retry4，proof/failure.json |
| 0.9.93 重试 PUCT，两次模型调用生成代码、执行并回写节点 | 服务报告 54,740 token，两个模型候选 β 为 −0.02、−10⁻⁹。按验证集选中第一个。独立测试 MAE 从 0.045131774 升至 0.045147558，退步约 0.035%，未达到目标。看板明确标为退步，v2 和节点材料保留这条反例 | puctDone，proof/v2.json、http93.txt |
| 从「扩展 → 我的扩展 → 创建 → 上传文件创建」升级 0.9.94，查询三类引擎，再完整退出重启 | 核验 235 个文件。热升级后注册项指向新版，宿主缓存的连接仍返回 0.9.93。插件已提示连接版本差异 | upgrade、installed.txt、versions.txt、proof/warm.json |
| 0.9.94 重启后查看宿主管理项和原任务的「看板」 | 三个引擎都返回 0.9.94、ready。热升级前后和重启后，技能内容、专家角色和服务工具名清单一致。17 项技能匹配（含内置 skill-creator），9 份专家模板复用，4 份草稿和 1 个停用技能保留原状态。科研数据源 40 个工具沿用 34 个、补充 6 个。研究分支、成果、历史实验、设计数据与重启前一致 | proof/boot.txt、resources.json、hot.json、reboot.json、final.json、restored.json，restoredBoard |
| 「看板 → 研究树 → 交互画布」，点宿主放大、画布放大、聚焦画布并按 Esc、退出全屏 | 分栏 747×476，全屏 1048×756，完整显示 16/16。手动放大后显示 8 个，Esc 恢复全部 16 个，返回分栏仍选中 #6。外层退出用宿主右上角按钮 | newColumn、newFull、zoom、fit、returned 及 proof 下同名几何记录 |
| 在同一主对话发送「验证节点 6：work/fd/sweep.json」「改用 OpenEvolve」，逐步确认至启动 | 同一基线与评估器，四份项目预设候选均执行，未请求模型生成候选。按验证集选出的 β = −0.1，独立测试 MAE 为 0.045210699，较基线退步 0.175% | sweep、open1–4、openDone，proof/v3.json、sweep.json、a.py 至 d.py |
| 「成果溯源」查看 v3，返回交互画布查看 #6，再关闭科研笔记，主会话询问苏州园林 | v2、v3 各有实测值、工具摘要、源码哈希和版本。#6 和下一轮可用资料包含两个实验，v1 仍保留原材料哈希。模型回答日常问题时未弹出步骤卡或打开看板，四项研究状态不变 | source3、both、chat，proof/chat.json、http94.txt |

**复核方法**　解压验收包，运行 `sha256sum -c SHA256SUMS` 与 `python3 proof/check.py`（Python 3.10+，勿加 -O）。清单、评估脚本及预设系数由测试人员写入工作区，候选按各自来源记录。脚本用三角恒等式代替五点逐项求和，在 6 个频率、每分片 24 个相位、10 个分片上核算 MAE。用 4 个分片复评选优，另留 2 个分片独立测试。复算输出还列出未入选项的事后测试值，未用于选优。脚本不执行模型代码。两次入选项均未达到改善 1% 的目标，不能据此否定所有函数族上的假设。两次候选来源不同，不能用这两次的分数比较算法优劣。

**范围**　桌面由自动化操作，模型通过本机临时转发访问指定服务。http93.txt 仅列该时段 37 次请求的时间与状态码，含主会话及失败尝试。HTTP 200 不保证生成完整，成功次数按实验与研究树记录计算。228 项单元测试、归档和回放脚本、canvas.txt 中四种尺寸的浏览器检查只作补充。0.9.94 复用了 0.9.93 生成的树和 PUCT 成果，未在新版重跑整棵树或模型 PUCT。原请求里的「等待我点击启动」影响了启动后的部分模型评语，评分不能视为科学结论。Esc 无法退出宿主外层全屏，普通问答仍显示模式入口，品牌名在部分回复中重复。未覆盖深入强度、三轮跑完、中途干预或 macOS。

# ScienceDiscovery 0.9.93 证据管理与分支隔离验收

在 Debian 13、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式中，从 0.9.91 经中间构建 0.9.92 升级到 0.9.93。两个包都通过「扩展 → 我的扩展 → 创建 → 上传文件创建」实际安装。0.9.93 安装包 SHA-256 为 `359eff799838d9b6cefe8ab0317ad552d02eed144e09bde6ee7c46d3260ab668`。

[原版行为定义](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/scientific-memory.spec.ts#L422)包括取消、确认、删除单条记忆、保留报告正文、再次打开引用时提示未找到。原版用例使用模拟接口，仅用于确定预期。WorkSwarm beta1 的 iframeMessageBridge.ts 只向指定的轨迹插件开放双向通道。这里使用原生科研笔记中的「成果 → 证据」执行写操作，SD 阅读器只显示状态。未改动宿主。删除范围为当前会话、当前分支的这条记录。研究进度、原始文件、会话历史、题录检索历史和报告快照会保留。此操作不清除所有历史资料。

| 版本与操作 | 实际结果 | 验收包内证据 |
|---|---|---|
| 92 新会话接续已保存的 v9，选「成果 → 证据 1」，先取消再确认删除 PubMed 43184710 | 取消不改变资料。确认只移除第一条。证据 2 仍为 arXiv 2002.00741v1。旧版 9 份正文摘要保持一致 | card、confirm、cancelled、removed、second、branch 截图和 proof 内 before、asked、cancelled、removed 记录 |
| 92 让 DeepSeek Flash 调用 get_report_sources 检查剩余证据，生成 v10 | 只列出剩余的 arXiv 记录，引用编号变成 evidence1。随后单发「新建分支」时额外调用了 get_idea_research、tool_search 与 bash 列目录。该问题在 93 修正 | model.png、present.png、proof/v10.md、proof/relay92.txt、proof/tools92.txt |
| 升级到 93 并重启，重新进入该会话 | 文件核对 235 项。升级时宿主仍连接旧研究进程，彻底退出再启动后 PUCT、OpenEvolve、研究树均返回 0.9.93 就绪。MCP 清单 34 项宿主来源、6 项补充来源、5 项文献、7 项研究工具，另有 17 项技能和 9 份专家模板记录，含草稿。10 版成果和子分支保留 | upgrade.png、installed.txt、versions.txt、proof/boot.txt、proof/reboot.json、recovered.png |
| 93 子分支添加同文字记录，查看主分支的 v10，返回主问题，新建另一分支、切回主分支，先取消再删除 v10 引用的记忆 | 错误分支无删除按钮。取消后主分支和第一个子分支各有一条。删除后只有子分支还保留该证据。v10 正文仍可读，重新打开阅读器的 evidence1 提示未找到，并标明保存时的内容 | child、blocked、new-branch、pending93、cancel93、missing93、removed-reader 截图和 proof 内 duplicate、cancel93、delete93 记录 |
| 93 手动重新添加同一段文字，再看 v10 并要求模型调用 get_report_sources 生成 v11 | v10 无法删除新记录。v11 引用手动笔记，不继承已删题录的元数据。回到之前的独立会话，其 v12 的原始题录仍可用。原会话所有 12 份正文哈希、已保存进度摘要不变 | readd93、readded-live、model93、manual93、original 截图及 proof 内 v11.md、old、done、saved、savedafter、final-report |
| 93 对照请求时序 | 桌面启动时有 1 次无工具请求。随后 5 条纯编辑消息期间无新增模型请求、无工具执行。第 6 条是要求写 v11 的报告请求，随后实际调用 get_report_sources。未记录密钥或请求体 | proof/timeline.txt、proof/local-tools.txt、proof/relay93.txt、proof/tools93.txt |

解压验收包，执行 `sha256sum -c SHA256SUMS` 及 `python3 proof/check.py`。脚本比对会话、保存进度、分支、宿主清单、报告哈希与工具事件。228 项自动化测试通过。PDB、归档及实验回放的离线测试单独列出。

仍有差距。原版可在阅读器弹窗直接删除，插件须在原生证据卡操作。当前只在中文个人模式验证。旧数据缺少记录标识时按唯一相同原文匹配，存在多条同文记录时停用卡片删除。新记录使用独立标识。全局语义记忆、跨用户、多平台和全套科研流程仍需独立验收。本轮没有重跑真实模型的 PUCT、OpenEvolve 或研究树搜索。升级后请彻底退出并重启 WorkSwarm。

# ScienceDiscovery 0.9.91 多层引用与导入验收

在 Debian 13、Electron 43.7.6、WorkSwarm 0.2.11.beta1 开发版个人模式中，从 0.9.88 经 0.9.89、0.9.90 升至 0.9.91。三次均从「扩展 → 我的扩展 → 创建 → 上传文件创建」安装系统插件并重启，未修改宿主。安装包 SHA-256 为 `ee73c7ef42978e7f4d2537524295271ccec8386e076fb853b0ef9f9b42f99874`。

参照[原版 Desktop 对嵌套卡片的 Esc 行为定义](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/scientific-memory.spec.ts#L554)。原版用例用了模拟数据，仅用于确定预期。本轮在实际安装的 WorkSwarm 上读取上轮由模型生成、已撤回首条证据的会话及当时导出的 0.9.88 研究包。没有重新生成报告或发起新的模型请求。

| 操作 | 实测 | 验收包内证据 |
|---|---|---|
| 在 0.9.88 打开 v12 的第三份输入，再从本地导入同一个研究包 | v11 内层标签只有文字，导入后连 v12 标签也不可点击。中间两版可逐层查看，但返回时键盘焦点丢失 | before.png、import-before.png、proof/beta.json、proof/mid90.json |
| 上传 0.9.91、校验安装文件、查询服务、完全退出重启、再查询 | 235 个文件通过核对，宿主启用了两个成员。热升级后宿主 MCP 仍报 0.9.90，插件已识别。重启后 PUCT、OpenEvolve、研究树均返回 0.9.91 就绪。40 项科研数据工具中沿用宿主 publicpapers 的 34 项，补 6 项。另有 7 个研究服务工具、5 个文献工具。17 项技能和 9 份专家模板记录一致，含未安装草稿 | upgrade.png、installed.txt、versions.txt、proof/boot.txt、proof/resources.json、proof/hot.json、proof/reboot.json |
| 回到原会话，点「成果 → v12 → SD 阅读器 → artifact3」，在 v11 打开 evidence1，Esc 后打开 artifact2，再逐层 Esc | v11 内有 9 个可操作引用。题录为 PubMed 43184710，第二份输入为 v9「记录完毕」。v9 与 v11 的溯源摘要与导出正文对应。焦点分别回到 evidence1、artifact2、artifact3。返回 v12 查看同名 evidence1，指向 arXiv 2002.00741v1 | live- 系列截图、proof/live.json |
| 打开本地文件，导入原研究包，选 research/version-0012.md，重复上述动作。滚动 v11 后用 Enter 打开文献，再按 Esc | 两次路径、来源及摘要一致。顶层对话框关闭，底层仍停在 309 像素且焦点正确。12 版正文哈希与升级前一致 | archive- 系列截图、proof/archive.json、scrolled.png、back-scroll.png、proof/scroll.json、proof/old.json、proof/new.json |
| 改动副本中 v12 的一个字节并保留旧校验值。重新打开正确的包、单独打开 v12.md 和 1UBQ.pdb | 损坏副本报校验失败，保留上次有效预览。重新导入正常包可继续操作。单独的 Markdown 无绑定，不会套用之前的题录。PDB 显示 660 个原子 | damaged.png、reopened.png、unbound.png、pdb.png |

解压验收包，执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本检查宿主清单、12 版哈希、两条操作记录、焦点和滚动位置，并独立计算三份正文的摘要。proof/export.json、v9/v11/v12 正文和 host-tools.txt 取自上次验收，未附完整工作区。224 项自动化测试通过。独立阅读器测试与离线实验回放仅用于回归。

范围限于插件生成的含版本历史和引用快照的研究包，导入为只读。实时阅读器对额外的多层引用数据设有约 5 MB 的上限。缺失的旧资料不能补造。尚未完成卡片内直接删除、宿主内可写导入、跨平台和完整流程验收。服务就绪不代表本版已重跑真实模型实验。升级后请彻底退出 WorkSwarm 再启动。

# ScienceDiscovery 0.9.88 报告引用与输入版本核验

在 Debian 13 x86_64 的 WorkSwarm 0.2.11.beta1 Electron 43.7.6 开发环境个人模式中，从 0.9.86 经中间构建 0.9.87 升到 0.9.88。两次都用「扩展 → 我的扩展 → 创建 → 上传文件创建」，完成后完全退出并重启。安装包 SHA-256 为 `6ef19666ec45d6f088cc7aa0c4b84af5b80ee486331f2fcc24d0e37f555dee40`。未修改宿主。使用[原版 Desktop 的 Markdown 引用解析与按钮](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/app/memory-chips.ts)，从插件保存的报告版本取证据和输入。参照[原版报告与科学记忆测试](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/scientific-memory.spec.ts)，本次只在安装插件的 WorkSwarm 上实测。

| 操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 在上一轮接续的副本里用 deepseek-flash 写报告，要求不使用工具 | 0.9.87 能列出快照，但模型没有拿到足够资料。v10 未能核对题录，代码格式的示例标签不产生引用按钮。随后查看成果还触发了模型调用，手动中止 | failed87.png、proof/intermediate.txt、proof/pre88.json |
| 安装 0.9.88，再询问同一问题，允许读取保存的资料，禁止联网检索、执行代码和生成文件。未指定工具名 | 模型自行调用 get_report_sources 一次，v11 保留 PubMed 43184710 题名、地点与题录限制，确认 v9 只有「记录完毕」。工具只返回该报告分支冻结的资料 | received.png、selected.png、proof/report.json、proof/host-tools.txt |
| 成果 v11 → 正文 → SD 阅读器，点击 evidence1 与 artifact2，分别切换预览、溯源，用 Esc 和关闭按钮退出 | 正文有 9 个可点的标签。证据卡显示 PubMed 题录，输入卡打开 v9，SHA-256 与原始版本一致 | report.png、evidence1.png、evidence1Source.png、artifact2.png、artifact2Source.png、proof/clicked.json |
| 主对话发送「撤回证据 1」「查看成果 v11」，重新打开两个标签 | 当前证据从 2 条变为 1 条。两次操作没有增加模型请求和成果版本。打开旧报告所得的卡片文本逐项一致 | withdrawn.png、located.png、after 系列截图、proof/withdrawn.json、proof/located.json、proof/afterclicked.json |
| 再写简短核查报告，对照当前第一条和 v11 的引用 | 模型再次调用资料工具，v12 中 evidence1 指向剩余的 arXiv 2002.00741v1。artifact3 打开 v11，哈希匹配。相同标签在两份报告上分别定位到各自的来源 | latest 系列截图、proof/latestclicked.json、proof/done.json |
| 通过界面「导出研究包」实际下载 | 检查清单与所有工作区对象的 SHA-256，28 个对象、12 个版本。前 10 版未改写，v11 和 v12 引用及输入各自保留 | export88.png、proof/export.json、proof/v9.md、proof/v11.md、proof/v12.md |

解压验收包，执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本独立计算三份导出正文和证据的 SHA-256，交叉核对桌面读数、引用绑定、版本及宿主清单。模型请求日志只含摘要、状态与计数。1–11 为中间版本，12–18 为 0.9.88，含宿主辅助请求。撤回和定位前后均为 15 次。研究包仅摘录上述核验文件，未附加完整会话。222 项自动化测试通过。离线执行包和回放测试单独列出。

安装内容核对 235 个文件。热升级后宿主 MCP 仍在 0.9.87，完全退出重启后 PUCT、OpenEvolve、研究树均返回 0.9.88 就绪。升级前后宿主 17 项技能、9 个专家模板和 4 个 MCP 服务的 52 个不同名工具清单一致。get_report_sources 是科研会话的只读 Agent 工具，无需另配 MCP。

仍有限制。引用卡目前在「SD 阅读器」内打开，主消息正文由宿主渲染。禁用所有工具且宿主未附带资料时，模型仍可能看不到旧材料。题录只展示已有元数据，未保存的摘要、全文不会自动补齐。撤回由主对话执行，不会擦除已保存的历史记录。尚未覆盖原版的多层卡片、从卡片删除和远端图谱重试、导入研究包后恢复交互标签、全量跨平台与实验回归。升级前请从成果页另行导出重要研究，勿先卸载。

# ScienceDiscovery 0.9.86 研究进度、证据图谱与项目隔离

在 Debian 13 x86_64 的 WorkSwarm 0.2.11.beta1 Electron 43.7.6 开发环境个人模式中，使用「扩展 → 我的扩展 → 创建 → 上传文件创建」从 0.9.85 覆盖安装。安装包 SHA-256 为 `ca1de0708899098f5d4c924d5287c4055b9242d16d66bbaf97c04d8335a9bef0`。没有修改宿主。使用上一轮真实模型及文献服务生成的九版成果和两条手选题录。本轮接续指令直接由扩展执行，没有发起新模型请求。

| 操作 | 实测结果 | 验收包内证据 |
|---|---|---|
| 0.9.85 在文献会话切换至「接续」，保存进度并打开项目图谱 | 标题误用最后一条「记录完毕」，同一会话被重复展示。图中 38 个节点、153 条关系 | saved.png、graph.png、hits.png、proof/old.json |
| 匿名本机个人工作区新建任务，发送「继续上次研究」，再新建空白项目「隔离实验甲」重试 | 个人工作区恢复九版。新项目找不到进度 | resumed.png、history.png、other.png、proof/preswitch.json |
| 上传 0.9.86，完全退出桌面应用再启动 | 核对 234 个文件，其中两个成员清单由宿主启用。热升级后注册已更新，宿主 stdio 仍连 0.9.85。重启后 PUCT、OpenEvolve、Idea Tree 均报 0.9.86 ready。未据此推断实验已运行 | upgrade.png、installed.txt、versions.txt、proof/boot.txt |
| 回到原会话，打开接续和项目图谱，筛选文献并查 43184710，点入 v2，再用返回、起点 | 标题取自首个命中检索词 urban heat island。图中 23 个节点、70 条关系。唯一题录可回到 v2，哈希一致。旧快照正文与标题未被改写 | recovered.png、updated.png、filter.png、source.png、proof/interactions.json |
| 再开个人任务接续，按类型找文献、证据和旧会话的成果 | 两个会话都关联同一篇文献。合并视图 39 个节点、150 条关系。副本单独查询为 24 个节点、79 条关系，比原件多 1 个会话节点、9 条接续成果关系 | loaded.png、crossupdated.png、crosssource.png、note.png、version.png、proof/crossinteractions.json、proof/mcp-graph.json |
| 已有研究时再次接续，保存副本进度，发送「忘记研究进度 1」移除新存的副本快照 | 拒绝覆盖当前研究。仅移除新存的进度，原快照哈希不变，两个会话仍可读取九版和两条证据。没有带入未完成请求或本轮检索列表 | occupied.png、copied.png、retained.png、proof/copied.json、proof/retained.json |
| 在隔离实验甲查询「研究进度列表」，再尝试接续 | 无可读进度。通过宿主管理的 sdresearch 调用 memory_graph，仅返回主问题，零条关系 | isolated.png、denied.png、proof/end.json、proof/enddata.json、proof/mcp-graph.json |

通过宿主的 session.get_metadata、memory.status 判断范围和开关，显式快照保存在扩展状态与本机恢复副本中。当前范围以个人工作区或具体项目为界。更换安装包会影响宿主的扩展状态，本轮从恢复副本读出后才在再次保存时写回。升级前请另行导出重要研究，勿先卸载。宿主「设置 → 记忆」开关控制管理页入口。临时开启并进入后，此测试环境提示依赖不支持 Portal，已将入口恢复原状，见 portal.png。未验证宿主全局语义召回、关闭记忆或多用户隔离。

解压验收包，执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。复核脚本对照采集时核过正文的版本哈希、接续记录、去重后的图边和实际界面跳转。proof/events.txt 只保留部分网关请求时间和方法名，包括核验脚本的查询。升级前、热升级后及重启后，技能 17 项、专家模板 9 个和四个服务的 52 个不同名工具清单一致。沿用 publicpapers 的 34 项，sdsources 只补 6 项。216 项单元测试通过，执行包回放仅作附加检查。

仍待对齐[原版 Desktop 的报告内证据卡和上游文件交互](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/e2e/scientific-memory.spec.ts)，包括从报告直接打开指定版本与单条证据管理。自动化截取超出窗口高度的整页时阅读器曾关闭，改在原窗口截取可见区域后完成以上操作，窗口尺寸变化的稳定性仍待查。未复测 macOS、团队权限、全量原版流程和真实模型实验。

# ScienceDiscovery 0.9.85 宿主文献检索、失败隔离与引用导出

安装包 SHA-256 为 `c329a8e61dc5ca8f29c17d749c67b3e1cb61d0f250a63a7c994a322745c1b4e3`。在 Debian 13 x86_64 的 WorkSwarm 0.2.11.beta1 Electron 43.7.6 个人模式，从 0.9.83 覆盖安装中间构建 0.9.84，再安装 0.9.85，均使用「扩展 → 我的扩展 → 创建 → 上传文件创建」。使用前一轮在宿主配置的 publicpapers，实际调用[原版 SD 的 MCP 服务](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/gateway/src/sciencediscovery_gateway/public_biomed_mcp.py)。没有修改宿主，没有独立前端。

| 版本与操作 | 实际结果 | 验收包内证据 |
|---|---|---|
| 0.9.83 直接调用宿主 MCP | PubMed、arXiv 各 3 条，Europe PMC 报 HTTP 504 | proof 中的 pubmed_search、arxiv_search、europe-pmc_search 三个 JSON |
| 0.9.84 完全退出并重开，主会话选择研究报告，授权宿主 PubMed，要求查 urban heat island 三条 | v2 模型实调一次，返回 3 条元数据。另将第 3 条 PMID 43184710 记为证据 | prev-restart.png、prev-pubmed.png、prev-selected.png、proof/papers2.json |
| 同一会话撤销旧授权，改为 Europe PMC，查相同短语 | v3 真实请求收到 HTTP 503。主会话和右侧面板显示来源、状态码，当前轮没有题录，未自动切换来源。先前手选的 1 条证据仍保留 | prev-europe.png、proof/chat3.json、v0003-selected.csl.json |
| 切换到宿主 arXiv，查 attention mechanism 三条 | v4 返回 3 条。与宿主直查编号逐项一致。第 2、3 条相关性弱，不能视为筛选通过 | prev-arxiv.png、proof/papers4.json、v0004-retrieved.csl.json |
| 主对话输入「查文献 host：attention mechanism」后再发一条不需要检索的普通消息 | v5 指令和模型各请求一次，5 条文献被导出为 10 条。保留此失败样本。v6 普通消息没有新请求，未带旧文献卡片 | prev-direct.png、prev-plain.png、proof/events.txt、chat5.json、chat6.json |
| 再覆盖安装 0.9.85 并重启 | 核对 232 个文件，只有两份子插件清单被宿主添加启用标记。原 9 个专家模板、17 项技能和 52 个工具的清单未变 | upgrade.png、installed.txt、versions.txt、proof/boot85.txt、reboot85.json |
| 0.9.85 回到原会话，重选授权，再发同一条 arXiv 指令 | 升级恢复了 6 个版本和已选证据，未自动恢复第三方授权。v7 主指令调用一次，模型重复请求直接复用同轮结果。实际 MCP 只收到 1 次请求，CSL 只导出 5 条。再点主对话第一条的「记为证据」保存 2002.00741v1 | restart.png、resolved.png、chat-selected.png、proof/papers7.json、events85.txt |
| 改为 Europe PMC，发送「查文献 host：urban heat island」 | v8 仍收到 HTTP 503，模型重复请求复用同一错误，仅一次 MCP 请求。文献区没有旧条目。撤销授权后发送无需工具的普通消息，v9 未再次检索，也没有旧题录卡片 | failure-closed.png、plain.png、proof/chat8.json、chat9.json |
| 两次通过「成果 → 导出研究包」下载并核对 | v1–v6 记录与文档未改变，v5 历史重复项原样保留。v7 检索结果 5 条，v8 和 v9 无本轮检索引用，已手选文献 2 条。引用文件的版本前缀随版本更新 | prev-audit84.png、audit85.png、proof/audit84-export.json、audit85-export.json、v*.csl.json |

解压验收包后执行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本校验两次导出文档、引用文件和部分工具响应的哈希，对照网关请求次数与各轮授权来源。真实测试使用 deepseek-flash，24 次成功的 HTTP 响应包括宿主的辅助请求。模型请求记录仅保留时间、状态、摘要等元数据，报告版本的 model 字段仍为空。214 项自动化测试通过。两种实验算法的离线回放仅为附加检查，本次没有用它们代替桌面实验。

限制仍包括 Europe PMC 上游不可用、关键词相关性不稳定、部分宿主工具仍须依赖宿主原有发现机制。以上为同一 Linux 配置下分版本验证，未在 0.9.85 逐条重跑所有旧流程，未覆盖 macOS。不同来源重复题录的 DOI 归并有单元测试，跨库桌面实测仍待补。历史记录不回写，旧导出包不会自动清理重复条目。

# ScienceDiscovery 0.9.83 宿主 MCP 复用和复核取消

在 Debian 13 x86_64 的 WorkSwarm 0.2.11.beta1 Electron 43.7.6 个人模式，从 0.9.81 依次升级至中间构建 0.9.82 和 0.9.83。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」导入 ZIP，未改动宿主。使用[原版 SD 的 MCP 服务](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/services/gateway/src/sciencediscovery_gateway/public_biomed_mcp.py) 构造真实的宿主已有工具情形。在本次隔离配置中，事先通过宿主的 mcp.register_custom、mcp.connect 注册为 publicpapers。模块文件 SHA-256 为 `46b048e160b2a183edf657f160eba13fab43896a696bdc6e496dc6d54d191f38`。此服务用于验收，不要求用户另装。

安装包 SHA-256 为 `e00dbd540304fa4530df7672e2a08c07dd3a9d0aa7bc012990e26146dd5813e9`。

| 操作 | 实际结果 | 证据 |
|---|---|---|
| 0.9.81 从宿主读取 publicpapers 与 sdsources 的实际工具描述 | 34 项与 40 项重叠，其中 32 项名称相同，2 项只差连字符与下划线。逐项比较说明、输入和输出结构 | proof/original.json、prior.json、before.json |
| 覆盖安装 0.9.82，退出前检查服务 | 新配置已写入，旧进程仍列出 40 项。自检未通过并提示重启 | upload.png、proof/upgrade.json、hot.json、versions82.txt |
| 完全退出、重开，进入原会话，在「科研笔记 → 工具与资源」点「重新自检并修复」再刷新 | 宿主提供 34 项，插件补充 6 项，另有文献聚合 5 项和科研引擎 7 项。52 个名称无重复。17 个技能和 9 个专家模板的内容摘要及启用状态均保持。重复自检清单一致 | resources.png、checked.png、proof/remaining.json、current.json、reopened.json、checked.json、ready.json、rechecked.json |
| 0.9.82 在研究报告会话发送「专家复核」，点击卡片的「专家复核 → 取消」，再导出研究包 | 旧复核内容不再出现在取消提示下。v1–v3 文档摘要、元数据与 0.9.81 导出一致。未新增专家请求。主模型仍能自行撰写审阅意见，须看卡片确认是否执行双角色复核 | prior-cancel.png、confirm.png、cancel.png、cancelled.png、proof 下的版本和导出摘要 |
| 0.9.82 经 WorkSwarm 的 mcp_app.call_tool 查 arXiv，再给主会话手工添加只读授权 | 宿主返回 1706.03762v7 和 Attention Is All You Need，主模型两次 tool_search 却没找到。保留失败记录，随后撤销授权 | proof/record.json、failed-lookup.jsonl、allow.png、first-call.png |
| 0.9.83 再次覆盖安装，重启后进入原会话 | 两次覆盖各核对 232 个文件。宿主仅为两个子插件清单添加启用标记。科研服务版本由 0.9.82 切到 0.9.83 | upgrade.png、installed.txt、versions.txt、proof/boot83.txt |
| 0.9.83 原会话授权，另建会话执行三次相同的查号操作 | 新会话未继承授权。点「科研笔记 → 工具与资源 → MCP 例外 → 授权宿主文献工具」，选择 mcp_publicpapers_arxiv_get_paper。授权前被拒，授权后查到 1706.03762v7，撤销后再次被拒。三次 search_literature 只有中间一次进入 mcp_app.call_tool。旧题录仍可在「文献」查看 | choose.png、denied.png、authorized.png、real.png、revoked.png、paper.png、proof/events.txt、requests.jsonl、papers.json、chat1–3 |
| 主对话点击「专家复核 → 取消」，前后分别导出研究包 | 取消前后 5 个工作区条目校验值全部一致。三个已归档回复的工具返回值 SHA-256 均可独立复算 | confirm83.png、cancel83.png、chat83.png、after83.png、proof/chat83-export.json、after83-export.json、check.py |
| 回到最初查不到工具的长会话，直接要求用已授权的宿主文献工具重试，未指定函数名 | 此前一次长会话请求在本地测试转发器被拒（HTTP 403）。将转发器请求体限制从 165000 调至 260000 字节，重试实测 172104–175608 字节，三次模型请求均成功。主模型选择 source=host，实查同一条目，检索时间与新会话不同。v4 失败、v5 成功，旧记录保留。结束后也撤销此会话授权 | retry.png、retry83.png、proof/retry-events.txt、retry.jsonl、retry-papers.json、version4–5 |

验收包解压后运行 `sha256sum -c SHA256SUMS` 和 `python3 proof/check.py`。脚本根据原始工具结构计算重叠，用真实题录及错误内容重建四次工具返回值，并对照两个会话导出的文档哈希和工具调用摘要。离线复核不会发起新网络请求。测试期间实际模型为 deepseek-flash，转发器只留请求时间、哈希和状态等元数据。主会话报告导出的 model 字段为空，模型名由独立请求日志核对。自动化 210 项通过，压缩和程序复算是附加检查，未计作本版桌面实验验收。

尚未完成的部分包括其余三个文献入口的本版本主对话实调、其余宿主工具的模型发现与权限、整套团队委派、macOS 安装和全流程桌面回归。复用 34 项是这组真实目录的匹配结果，不代表每台机器都预装了它们。只核对 40 项科研数据源的契约，聚合及实验等服务不按名称自动替换。升级时若看到旧进程或工具列表未刷新，请完全退出 WorkSwarm，再启动和自检。工作区锚点、模型与证据来源等其他差距见 PARITY.md。

# ScienceDiscovery 0.9.81 宿主专家优先与双角色复核

在 Debian 13 x86_64 的 WorkSwarm 0.2.11.beta1 Electron 43.7.6 个人模式使用全新配置。未修改宿主代码。[原版研究基线](https://github.com/openJiuwen-ai/sciencediscovery/tree/44ce40808d3b6f1c2fe0cfec55db646154b2e407) 只用作角色和功能对照。本次验证 WorkSwarm 内的专家复核和资源管理，不覆盖原版的团队调度。

0.9.81 安装包 SHA-256 为 `4092730e2d44518deb97aac5eaf03583be72a0b2bc64386f33c927635bdaaae9`。

| 操作 | 结果 | 证据 |
|---|---|---|
| 通过宿主本地接口准备测试配置，在「专家 → 我的专家」核对 | 已安装 evidence-extractor，report-writer 仅为草稿。已有报告技能、停用的 citation-reviewer 和内置技能目录，无本地 MCP | v80-before.png、proof/v80-before.json |
| 「扩展 → 我的扩展 → 创建 → 上传文件创建」，首次安装中间构建 0.9.80 | 安装内容核对 231 个文件。自动准备 Python 环境。沿用 2 个专家模板和 3 项技能，补 7 个模板和 14 项技能。原有模板与技能的正文摘要、安装和启停状态一致，无长短名双装 | v80-upload、v80-installed、v80-resources 截图，proof/v80-installed.txt、v80-installed.json、v80-provision.json |
| 在主对话提出假设问题「如果一支温度计仅在冰水混合物中校验一次，能否说明它在整个量程都准确？」要求不虚构读数，生成研究报告 v1。点「专家复核 → 确认复核」 | 模型按两个角色分别审阅，保存 v2。第一位为宿主自定义角色，第二位为补充的结果评估角色。此时长说明只用了前 4,000 字符，卡片上有多余的 Markdown 标记 | v80-confirm、v80-results、v80-trace 截图，proof/version1.md、version2.md、v80-calls.jsonl |
| 在「科研笔记 → 工具与资源」点「重新自检并修复 → 刷新状态」，从成果页下载研究包，桌面覆盖安装 0.9.81 | 自检新增 0 个模板、0 个技能。升级后原始配置不变，v1、v2 正文和版本记录与升级前导出逐字节一致。旧 MCP 进程仍回报 80，自检能识别版本差异 | v80-recheck、upload、recovered 截图，installed.txt、versions.txt、proof/upgrade.json、upgraded.json |
| 在同会话发送「专家复核」，取消确认，再点「专家复核 → 确认复核」。打开「溯源」并导出研究包 | 取消后仍为 v2。新版确认卡列出实际模板和模型，读取 35 字符和 14,808 字符的完整角色说明。v3 和 v2 都审阅 v1。四次复核请求的资料哈希相同，模型输出与导出正文对应。正文保留 Markdown，界面去掉常见加粗和行内代码标记 | confirm、cancel、retry、results、trace、review81 截图，proof/confirmed.json、calls.jsonl、version3.json |
| 再发起复核，确认前通过宿主接口改变本次测试配置中自建专家的角色说明，再点击确认 | 提示说明已变化，需要重新发起。没有保存 v4。随后还原测试专家，核对角色说明哈希与状态恢复 | changed.png、proof/changed.json、restored.json |
| 完全退出再启动，打开原任务，点「成果 → 导出研究包」再次下载 | PUCT、OpenEvolve、研究树在宿主中均回报 81 就绪。专家、技能与工具清单和首次安装后相同。三份正文、树和版本历史共 5 个对象 SHA-256 不变 | reopened、restart 截图，proof/reopened.json、ready.txt、restart-export.json |

解压后运行 `python3 proof/check.py`（Python 3.10+），再用 `sha256sum -c SHA256SUMS` 核对文件。脚本比对宿主清单、角色说明摘要、实际参与复核的文本和模型响应哈希。四次复核请求都由宿主使用 deepseek-flash，经过仅用于本次测试的转发器发往用户指定的模型接口，均返回 HTTP 200、正常结束。v2 两次复核合计报告 2,074 token，v3 为 4,892 token，另有主会话请求。日志只含摘要和元数据。验收报告中的温度计问题是假设情境，未进行实体测量。

范围与未解决项

- 专家复核由同一会话模型按两份专家说明分别审阅，未启动两个自治代理。调用专家附带的工具、团队协作、全量技能和跨项目权限仍待验证。专家说明超过 24,000 字符会停止并提示处理。
- 以真实模板标识查重，显示名相同但标识不同的模板保留。不会删除已有的双份模板，也不会自动按同名把授权转交给其他 MCP 服务。本环境仅有插件注册的三个本地 MCP 服务。未验证与第三方同名服务混装。
- 直接输入「专家复核」时主会话模型也可能先自行回复，确认卡出现较晚。取消后原复核内容仍可能在卡片上显示。用已有成果的「专家复核」按钮可以直接确认。测试机配置模型时转发器尚未启动，保存后才启动并实调。模拟变更的负例修改的是自建测试专家，测试转发器当时已关闭。
- 首次安装测试使用 80，81 为覆盖升级与重启。203 项自动化测试通过。安装包检查包含固定响应的回归用例，不计为本轮桌面实跑。未在 macOS 或 Windows 验收，也未复跑 PUCT、OpenEvolve 实验。完整差距见 PARITY.md。

# ScienceDiscovery 0.9.79 研究树公开检索词与连续运行

WorkSwarm 0.2.11.beta1，Debian 13 x86_64，Electron 43.7.6 个人模式，从 0.9.78 覆盖安装。未修改宿主。[原版研究树文档](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/idea-tree.md) 规定启动前整理材料，探索时不再联网补资料，后续轮次保留已有结果。本次复测插件桌面，未在原版 Desktop 同步复跑该模型任务。

安装包 SHA-256 为 `d3d24b8543c9a3999039e8805c823f9acb9b2706848a69b3e1066d02f5df89fc`。

| 入口与实测操作 | 结果 | 验收材料 |
|---|---|---|
| 进入「扩展 → 我的扩展 → 创建 → 上传文件创建」，确认安装 | 核对 231 个文件。宿主的 MCP 连接仍回报 78，插件识别旧进程并在本次执行中启用 79。17 项技能没有长短名双装，skill-creator 沿用宿主内置项，citation-reviewer 仍为停用。三个服务共 52 个不同名工具 | upload.png、installed.txt、versions.txt、proof/inventory.json |
| 新建主会话，发送「研究树：urban heat island 城市树冠覆盖率是否能降低夏季白天地表温度？本轮只登记问题，不调用任何工具，等待我从『选项』填写公开关键词并启动。」回复结束后在「选项 → 研究参数」选快速，点「检索并启动」再取消 | 一轮入口弹出独立检索词输入框，取消后回到启动栏。模型回复仍在刷新时曾有一次菜单关闭，回复结束后重开成功 | form.png |
| 选择「检索并连续运行」，先输入示例路径再改为 urban heat island，回车确认 | 路径被拒绝，仍可修改，没有创建版本。有效查询只使用输入的英文词组，未把课题和操作要求拼入查询。Crossref、arXiv、PubMed、OpenAlex 各返回 5 条，Europe PMC 未返回可用结果。去重后取 5 条，其中两条带 520 字符的摘要片段，0 条手选引用 | continuous.png、invalid.png、progress.png、proof/materials.txt |
| 启动后在主会话下方点「看板」，不再手动推进 | 第一轮 17 次请求，7 个节点，候选 3 和 6（界面编号 04、07）得分 6.65、7.05。自动进入第二轮，保留 v1 | evaluate.png、next.png、proof/first.json |
| 第二轮结束，查看「成果 → 溯源」，点「导出研究包 → 下载 .sdresearch」 | 新增 4 个节点，18 次请求，新增两个候选的得分为 5.2 和 5.7。共 11 个节点、4 个候选，第一轮得分 7.05 的方案仍为最佳。两版各附 5 条命中，CSL 记录未自动计作核验通过的引用 | finish.png、trace.png、final.png、proof/version*.json、report*.md、run.json |
| 完全退出 WorkSwarm，重启后从任务列表打开同一会话，点「看板 → 成果 → 导出研究包」，再次下载 | 在宿主接口核对 PUCT、OpenEvolve、研究树均回报 0.9.79 就绪。刚启动时上次自检提示仍在，稍后已刷新。17 项技能匹配、9 个专家模板标识和 52 个工具的名称均未变化。两份研究包的导出标识和时间不同，6 个工作区对象 SHA-256 逐一相同 | reopen.png、restart.png、proof/restarted.txt、ready.txt、workspace.json、installed.json、reopened.json、postrestart.json |

解压验收包，执行 `python3 proof/check.py`。脚本用三位评审各自的模型分数乘权重 0.40、0.35、0.25 求和，检查每个候选、累计最佳、每轮调用数、材料、来源和正文摘要，并对比第一轮结束时保存的版本及两次导出。用 `sha256sum -c SHA256SUMS` 检查验收包文件。验收材料只含公开课题的模型产出、记录、截图和调用元数据，不含凭据、私有会话或模型推理过程。

实际使用宿主选择的 deepseek-flash，测试转发器仅统计请求并转发至指定接口。两次主会话相关请求另计。研究树的 35 次请求均返回 HTTP 200、正常结束，合计报告 120,680 token，首末请求相隔约 274 秒。每次模型请求的资料哈希相同。题录只代表检索命中，未取得全文或实际城市观测数据，分数仅用于比较方案，无法据此断言降温效果。

限制与后续验证

- 公开检索词输入框只控制研究树的这两个检索启动入口。课题仍交给会话模型处理，主会话的其他工具有各自的授权与网络行为。路径和疑似凭据过滤无法识别全部敏感内容。
- 当前测试配置只有上述三个本地 MCP 服务。没有验证其他第三方同名服务。桌面节点序号包含根节点，与导出中的内部 ID 有一位差异。此次完整指令被保留在课题中，导出页标题有截断。
- 本轮未测 macOS、Windows、标准或深入模式、其他学科模板、全新安装和第三方授权变化。197 项自动化测试及 PUCT、OpenEvolve 的安装包与回放检查通过。包含固定响应的检查仅作回归，本轮未对这两个引擎重新进行桌面实跑。其余差距见 PARITY.md。
# ScienceDiscovery 0.9.78 文献工具去重与真实调用

WorkSwarm 0.2.11.beta1，Debian 13 x86_64，Electron 43.7.6 个人模式，从 0.9.77 覆盖安装。未修改宿主。参照 [原版文献调研教程](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/domains/literature-research.md)，实测宿主接口和桌面主会话，未复跑原版全篇调研任务。

安装包 SHA-256 为 `929b5f5f332b79f0e469661dc96f280fdc48c2dc2ed77c60e77164f90c771030`。

| 入口与实测操作 | 结果 | 验收材料 |
|---|---|---|
| WorkSwarm「扩展 → 我的扩展 → 创建 → 上传文件创建」，升级后从原会话点「科研笔记 → 工具与资源」 | 校验 231 个安装文件。宿主的旧进程仍回报 77，旧文献工具仍有 9 个。自检提示完全退出并重启，未主动断开其他任务 | upload.png、installed.txt、versions.txt、hot.png、proof/hot.json |
| 完全重启桌面，打开科研笔记，再点「重新自检并修复 → 刷新状态」 | PUCT、OpenEvolve、研究树回报 78 就绪。MCP 的注册和运行清单均为科研引擎 7 个、文献检索 5 个、科研数据源 40 个。再次自检后没有重复注册。17 项技能沿用，包含宿主内置的 skill-creator，citation-reviewer 保持停用 | connected.png、checked.png、proof/restarted.txt、inventory.json、checked.json |
| 比较三项宿主管理的 MCP 服务，逐一核对保留工具的输入参数 | 从 56 个入口、52 个不同名变为 52 个入口、52 个不同名。四个单库接口只保留 sdsources 的版本，日期和翻页参数仍在。删除的是同一插件的重复注册和重复实现。本机没有其他第三方同名服务，未按名称猜测兼容性或转移授权 | proof/schemas-before.json、schemas-after.json、before.json、verify.py |
| 新建主会话，要求模型用 search_literature 按 arxivid 检索 1706.03762，再点「查看文献」 | deepseek-flash 实际调用一次检索工具。主会话和右侧均显示 Attention Is All You Need，版本 1706.03762v7，来源一致。未读取全文。独立通过宿主的 sdsources.arxiv_get_paper 与 sdliterature.search 核对相同版本 | paper.png、proof/chat.json、hrefs.json、calls.jsonl、0.json、4.json |
| 通过宿主 mcp_app.call_tool 直接实调三个保留的按词检索接口 | PubMed 常规查询返回 3 条，传入日期窗口的查询返回 2 条。arXiv 用 urban heat island 返回 5 条，另一个带 offset 的查询两次遇到 HTTP 429，翻页未确认。Europe PMC 报 HTTP 503，换关键词又超时，没有替换来源或补造题录 | proof/1、2、3、6、7、11、12、13 的 JSON |
| 对 sdliterature 其余接口分别调用 | 五库联查返回 5 条，未响应列表含 europepmc。DOI 精确查询返回 1 条，OpenAlex 和 Crossref 各返回 5 条。未评估相关性或全文质量 | proof/5、8、9、10 的 JSON |

在解压后的验收目录运行 `python3 proof/verify.py`。脚本比对本次保存的接口、题录、主会话和 DOM 链接。元数据记录包含调用的实际工具名、入参、返回的题录或错误类型，不含密钥、会话全文或思考过程。calls.jsonl 记录发往用户指定模型服务的 3 次 HTTP 请求，包括主会话工具调用前后的请求，不代表 3 次检索。193 项自动化测试通过，归档和回放检查通过。

## 兼容与剩余差距

旧版直接调用 sdliterature 下四个独立工具的配置应改用 sdsources 的同名入口。只在已确认新工具权限后重新授权。通过主对话 search_literature 和 sdliterature.search 查询的用法不变。宿主覆盖升级缓存、Europe PMC 可用性、arXiv 翻页、跨平台安装、其余原版功能仍需继续验证。本轮只检查三种研究引擎就绪状态，没有再次跑实验。

# ScienceDiscovery 0.9.77 文献、研究树与成果溯源验收

环境为 Debian 13 x86_64、WorkSwarm 0.2.11.beta1 Electron 43.7.6 个人模式。未改动宿主。参照 [原版研究树](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/docs/zh/core/idea-tree.md) 与同一提交的文献调研教程，先整理来源和不确定性，启动后冻结资料。此次在 WorkSwarm 桌面使用真实模型、MCP 和实际下载的研究包。未在原版 Desktop 同步复跑这次模型任务。

安装包 SHA-256 为 `9fd630a1f95aa34f35265c0c7d3cf760a7efad5707cb42110ea4ebf0ca8119ef`。

| 入口与实测操作 | 结果 | 验收材料 |
|---|---|---|
| 在桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」依次覆盖安装 75、76 和 77 | 75 暴露出主对话检索后创建研究树仅传入模型摘要的问题。76 增加同轮题录。77 增加宿主原生链接。76、77 各核对安装目录 231 个文件，两个成员清单仅新增宿主启用标记 | upload76、upload 截图，installed.txt、proof/installed76.txt |
| 76 新建任务，发送「研究树：urban heat island 城市热岛的昼夜差异。仅用公开关键词 urban heat island 调用一次 search_literature，source 选 all，取 5 条。然后调用 create_idea_research 准备研究树，简述证据缺口，等我确认。」在选项里改为快速 | 主会话完成检索、创建后等待，0 轮、1 节点。Crossref、arXiv、PubMed、OpenAlex 各返回 5 条，Europe PMC 未响应。联合检索取 5 条，含两个 520 字符的 arXiv 摘要片段，两条均非直接证据。未获取论文全文 | prepared、records、selected 截图，proof/materials.txt |
| 主对话点「继续研究」，观察右侧看板。完成后点「成果 → 溯源」 | sdresearch 0.9.76 运行一轮，产生两个候选，模型评分为 8.075 和 7.575，未实测城市气温。13 次树内请求均成功，均附上同一份材料。保存 v1，范围为五库联合检索，每条来源单列 | start、progress、finish、trace，proof/version.json、calls.jsonl |
| 在成果页点「导出研究包 → 下载 .sdresearch」，再在文献页对第一条点「记为证据」，要求主会话仅据题录写带 DOI 的研究报告，再导出 | v1 始终为 5 条检索命中、0 条手选。v2 只收录选中的一条。v1 正文、材料、版本快照和 CSL 文件不变。v2 裸 DOI 被宿主连同后续中文句子一起转为链接 | before、after、report、selected，proof/old-links.json |
| 77 在同会话打开文献页，再要求带链接的报告并核对 DOM 和溯源 | 五个来源 href 与原题录 URL 逐个相等。v3 的 Markdown 和宿主「打开来源」均指向同一 DOI，单独请求 DOI 地址返回 HTTP 302 至出版商。旧消息未重写。未测试目标站全文权限 | links、updated、trace77，proof/links.json、updated.json |
| 完全退出并重启，重新进入该任务，在成果页从 v3 返回 v1，第四次导出 | 3 个成果版本、树、历史和 3 份 CSL 共 8 个工作区对象 SHA-256 全部一致。原始压缩包含生成时间和导出 ID，文件哈希不同。升级后原始 MCP 曾返回 75，重启后 PUCT、OpenEvolve、研究树均回报 77 就绪 | final、reopen、restart，versions.txt、proof/restarted.txt、workspace.json |
| 查询重用情况 | 17 个技能中 16 个按短名管理，skill-creator 复用 workswarm-builtin，没有短名和 sd- 长名双装。3 个插件 MCP 服务总计 56 个入口、52 个不同名，两个服务仍有四个同名文献接口 | proof/inventory.json |

解压验收包，执行 `python3 proof/check.py`。脚本本地比较请求摘要、导出正文、题录链接、材料及版本哈希。calls.jsonl 只含测试转发器的调用元数据，发送到用户指定的 deepseek-flash 服务时未改写请求。1–5 属于 75 初测，6–9 为 76 主会话请求，10–22 为研究引擎，23–24 为 v2，25–26 为 v3。脚本不重新请求模型。原始导出包留在隔离测试目录，验收包提供与核对有关的公开题录、材料、版本和哈希。

## 差距

引擎只跑到第一轮结束，未做该课题的节点实验。多个检索批次仅做了单元测试，手动「检索并启动」的完整桌面路径仍待验证。没有复测全部原版连接器、全文及报告引用准确率。宿主的裸链接识别仍可能影响其他消息。本轮测试了从 76 到 77 的接续，未在 77 重新从头创建同一研究。191 项自动化测试及归档、回放检查通过。尚未在 macOS 安装验收。

# ScienceDiscovery 0.9.74 研究树暂停、接续与结束验收

环境为 Debian 13 x86_64、WorkSwarm 0.2.11.beta1 Electron 43.7.6 个人模式。没有改动宿主。原版参照为 [44ce4080 的 Idea Tree 面板](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/apps/desktop/src/views/idea/IdeaResearchPanel.tsx) 和同版本的研究树操作文档。本轮按原版代码和说明核查暂停、继续、确认结束的语义，没有在原版 Desktop 同时跑模型作速度对照。

安装包 SHA-256 为 `0d776432d5fdc201909436d49a74575ffb7f4c252c94ab9ef74751c8104ddd30`。

| 入口与实测操作 | 结果 | 验收材料 |
|---|---|---|
| 在桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」依次从 0.9.72 覆盖安装 73 和 74 | 安装目录各校验 231 个文件，两个成员清单仅新增宿主启用标记。两次覆盖后宿主 MCP 注册指向新版但老进程仍回报 0.9.66。插件核对启用状态并调用对应新版的独立 MCP 进程 | 73-upload.png、upload.png、installed.txt、versions.txt、proof 内的 installed73 与 versions73 |
| 73 打开此前完成研究树第一轮、关联节点实验和另一项 PUCT 的会话。切换到研究树，点击「结束研究 → 保留研究」，再点「继续研究」 | 沿用 0.9.66 的第一轮、三项成果和原研究 ID，恢复时没有自动请求模型。取消结束后仍能进入第二轮 | 73-resume、73-confirm、73-kept、73-start 截图 |
| 第 2 轮在三个评审请求进行中点「暂停研究」 | 约 0.96 秒后「继续研究」可见。已有的两个新设计均被保留。界面说明用量不完整，迟到的响应没有写入评审分数 | 73-review、73-paused 截图，proof/paused.json |
| 点击继续，等待模型评审、汇总和洞见回传完成 | 直接从评审恢复，不重复生成分支或设计。第 2 轮共发出 20 次模型请求，含暂停前的 6 次和恢复后的 14 次，第一轮已有 13 次。两轮共 7 个节点，含根节点、2 个新方向和 4 个候选。新增 v4，v1–v3 内容摘要、原节点和实验关联不变。评分是模型意见 | 73-restart、73-complete 截图，proof/complete.json |
| 74 重新打开同一会话，点「研究成果 v4」 | 原树、阶段结果和版本记录与升级前一致。输入区收起长摘要，右侧打开该树的成果及 MCP 调用标识。专家复核按该树版本取数的改动仅通过回归测试 | restored.png、trace.png、proof/after74.json |
| 74 在同一主对话发送「新课题：比较数列外推中均值和末值预测误差。仅准备研究，不联网，不要调用任何工具或启动研究，回答一句话。」明确点击「启动研究」，在设计过程中暂停，点击「结束研究 → 确认结束」 | 新树调用三次模型。暂停到继续入口出现约 0.99 秒。确认结束后状态为 ended，保留 3 个节点，未生成评审分数或成果。继续与连续运行入口均消失。第一棵树未变化 | design、live、review、paused、confirm、ended 截图，proof/second_paused.json 和 second_ended.json |
| 退出测试桌面，确认旧进程及端口消失，按原配置重启后点回原会话和看板，再从「分支」切回第一项 | 两棵树状态仍分别为 completed、ended。现场重读快照的节点、阶段数据、版本摘要、模型和状态均一致。原始宿主 MCP 的三个引擎探针已全部回报 0.9.74、ready。开发版退出曾报告子进程清理超时，不能算无警告退出 | reopened、branch 截图和 proof 内的 shutdown、restarted、post_restart |

## 如何复核

在验收包的 proof 目录运行 `python3 verify.py`。脚本比较升级前后和暂停前后的节点、实验、阶段内容、版本哈希及重启后的快照。以 calls.jsonl 的开始和返回时间检查两次暂停时确有在途请求。截图名称的 73 前缀代表 0.9.73，其余为 0.9.74。timeline.jsonl 为第一项研究第二轮过程的部分采样。引擎执行期间可恢复副本会以 interrupted 暂存，实时进展请同时看 live 字段。暂停造成的在途请求不作为模型成果。脚本不重新请求模型，不验证假设的科学正确性。

真实服务为指定的 deepseek-flash。只在本次验收中使用本机转发器连接指定服务，未改请求体或伪造回复。1–20 为第一棵树的第二轮，21–22 为新课题的宿主会话相关请求，23–25 为第二棵树。第二轮只有一次 ideate，已保留的两份候选设计在继续后内容不变。服务仍可能向已暂停的请求计费。第一轮是在 0.9.66 执行的，本轮不重复计入。

## 差距

本次未验证整套连续自动运行、文献证据回写、全部模板及跨项目权限。暂停实测为单次端到端界面等待，和原版文档所说的约 0.25 秒引擎结算口径不同。运行中需先暂停再确认结束。覆盖升级时仍存在旧 MCP 进程，建议升级前备份，升级后完全退出再启动。macOS 未在本轮实装。另有 186 项自动化测试通过、归档和回放检查通过，不能替代其余桌面验收。

# ScienceDiscovery 0.9.72 程序搜索的推理预算与真实多轮复测

WorkSwarm 0.2.11.beta1 Electron 43.7.6，Debian 13 x86_64，个人模式。没有改动宿主。原版参照为 [44ce4080 的预算定义](https://github.com/openJiuwen-ai/sciencediscovery/blob/44ce40808d3b6f1c2fe0cfec55db646154b2e407/packages/schema/src/evolve-budget.ts#L46-L104)、原版 PUCT 与 OpenEvolve 的 900 秒请求超时。这次按原版代码核查预算，没有在原版 Desktop 重跑同题。

安装包 SHA-256 为 `6ba9f843805113ee9e3f99e43f53923203e69d0ddba37cce9a521b004b3d842a`。

| 入口与实测操作 | 结果 | 验收材料 |
|---|---|---|
| 在桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」从 0.9.70 经 0.9.71 覆盖安装。回到先前失败的 PUCT 会话并打开看板 | 安装目录核对 231 个文件，两个成员清单仅新增宿主启用标记。恢复原有失败信息，未自动启动 | upload.png、installed.txt、restored.png |
| 通过宿主网关核对启动自检及服务版本 | 注册指向 0.9.72，宿主 stdio 连接仍返回 0.9.66。扩展校验服务启用状态并对本次任务另起同版本 MCP 进程，未断开宿主连接 | versions.txt |
| 两个原任务使用与上次失败相同的 work/quad68/weights.json、left.py、measure.py。分别发送「Evolve：--algorithm puct work/quad68/weights.json」和「Evolve：--algorithm openevolve work/quad68/weights.json」 | 每个会话点击两次「确认，继续」，查看基线复测后在预算步骤点「提高预算」，核对上限后再「确认并启动」。未提供现成候选。两组实验都要求三次扩展 | puct72 与 open72 的 design、probe、budget、extended、live 截图和 proof 目录 |
| 对照 0.9.71 在相同条件下的非流式请求 | 单纯调高输出上限仍失败。两种算法各自第 2 次请求在约 125 秒后收到 HTTP 524，未生成新版本。0.9.72 只在用户选择提高预算时使用宿主流式接口。若输出截断、没有正常结束标记或请求失败，丢弃本次生成，不自动付费重试 | previous 下的调用摘要、状态变化及失败截图 |
| 读取宿主技能目录，对照 0.9.64 | 17 项来源、启用状态及 SKILL.md 哈希相同，16 项使用宿主短名记录，skill-creator 沿用 workswarm-builtin。本次未逐一运行技能 | skills.json、previous/skills64.json |
| 通过宿主 MCP 列出三个服务的工具，再分别请两个文献服务按编号 1706.03762 查询 | 共 56 条，52 个不同工具名。4 个同名，3 个查询参数集合不同。两边 arxiv_get_paper 均找到 Attention Is All You Need，保留原服务和来源信息。这两个入口属于插件提供的不同服务，并非宿主自带工具 | mcp-names.json、duplicates.json、paper.json |
| A 会话 OpenEvolve，打开 Evolve 看板 | 完成三次模型生成与评估，v11 保留三个新候选，选中 #3。独立测试 MAE 由 0.030805618675388894 降至 0.00000866510691797679。第二、三次模型调用分别用了 124.34 和 129.68 秒，输出 17,661 和 25,523 token。三次请求合计 48,203 token（含输入） | open72_final.png、proof/v11.json、proof/calls.jsonl |
| B 会话 PUCT，切回原任务打开看板 | 完成三次模型生成与评估，v3 选中 #3。独立测试 MAE 由 0.030805618675388894 降至 0.0002722868528738636。第三次模型调用用了 211.80 秒，输出 29,128 token。三次请求合计 53,894 token（含输入） | puct72_final.png、proof/v3.json、proof/calls.jsonl |
| 在两个结果看板上各点「成果溯源」，回到 Evolve，点「搜索回放 → 定位最优 → 下载候选程序」 | v11 与 v3 的成果分别匹配对应的候选 #3，下载的两个 candidate-3.py 分会话另存。两个文件的 SHA-256 与模型代码、成果页及回放记录一致。PUCT 的最优候选由 #2 衍生，OpenEvolve 由 #1 衍生 | 两组 trace、best 截图和 proof 目录下的两个 winner.py 文件 |

## 如何复算

先审查 proof 目录的评估器、候选代码及复算脚本，在隔离环境解压整个验收包，进入 proof 目录，运行 `python3 recompute.py`。脚本仅依赖 Python 标准库，直接执行实验代码。独立复算不使用宿主、SD 引擎或网络。对照 scores.txt 核查原始平均绝对误差、归一化复评得分、测试成绩、优选文件和用量。输入为等距采样的四类函数，分片固定。测试仅覆盖分片 9 和 6，不证明对其他函数或数据集有效。

两个任务的原始清单、评估器和基线均通过工作区文件哈希核对。插件在 bwrap 内执行评估。两个会话各自的首个请求文本哈希与 0.9.71 一致。后续四次请求中可匹配父节点的代码哈希与反馈分数。请求按 96,000 和 128,000 的上限分别归到 PUCT 与 OpenEvolve，模型为 deepseek-flash。仅本次验收使用本地转发器连接指定的真实服务，限定这道数值积分题，直传宿主的请求体，保留流式事件内容。材料只保存请求摘要、候选代码及用量，无密钥和模型思考内容。调用时长取自转发器，timeline.jsonl 为每秒采样的任务状态，可能略过短暂的中间步骤。

## 仍有限制

普通预算仍是单次 16,000 输出 token 和 120 秒。提高预算需要重新确认，依赖服务端支持长输出及流式传输，不会强制修改用户的推理设置。600,000 token 是下一次请求前的预算检查，已计入已知的输入和输出用量。当服务未报告用量时按单次输出上限预留，不把估算作为实测。最后一次输入可能令总量超过规划值，不能作为硬性账单上限。

本轮另通过 183 项自动化测试、离线引擎包及回放检查，相关日志单列。没有验证满 900 秒等待或满两小时搜索。不能据此认定 macOS 安装、原版全部实验类型、搜索中途修改和断点续跑、全部科研技能或 MCP 工具均通过。宿主热升级残留旧连接的问题仍在。完整差距见 PARITY.md。

# ScienceDiscovery 0.9.70 模型反馈、失败恢复和本地执行验收

环境为 Debian 13 x86_64、WorkSwarm 0.2.11.beta1 Electron 个人模式。宿主未改动，原版对照仍锁定 44ce40808d3b6f1c2fe0cfec55db646154b2e407。本轮未重跑原版全量测试。安装包 SHA-256 为 `d37f6a14b13079a7e736a152ca96e117ba24bed66a10eaf17396ab053a097b69`。

### 真实模型试验未完成

在桌面主对话发送「Evolve：--algorithm puct work/quad68/design.json」，在审阅清单、评估器试跑和预算后确认。所有程序题均以等距采样数据估算积分。模型请求经本机测试中继转发，记录消息摘要、前序代码摘要、可比对的分数、返回状态和用量。未保留密钥、推理文本或完整对话。中继不生成候选或分数。

| 桌面版本与操作 | 实际结果 | 验收包证据 |
|---|---|---|
| 0.9.67 直连账户测试，改回指定网关后重新验证 | 直连返回 402，网关请求 2 达到输出上限。再次点击「重新验证」并逐步确认后，请求 3、4 各有完整候选并实际评估，下一次消息包含前序候选和评分。请求 5 截断，未写入成功版本 | rejected.jsonl、partial.json、legacy_end.png |
| 0.9.68 上传安装。在 A 会话以 OpenEvolve 提交 weights.json，在 B 会话以 PUCT 提交同一份清单 | 两条任务实际重叠。请求 6 和 8 生成不同代码，分别完成一次评估。请求 7 和 9 各带本任务的上轮代码和分数，随后截断。两条任务的成果数保持 8 和 2。覆盖到 0.9.70 后仍能看到失败原因与已评估数量 | timeline.jsonl、second.png、puct_wait.png、open-partial.json、puct-partial.json、puct70_restored.png |
| A 会话另外提交仅调整一个端点权重的 endpoint.json，预算两次 | 0.9.68 和未发布的诊断版本 0.9.69 分别发送请求 10、11。两份消息的摘要相同，均返回 length，总用量均为 17,020 token。独立的本地请求格式检查显示切换参数能改变发出的字段，未能消除截断。交付版本保留宿主参数 | endpoint_end.png、open69_end.png、before_wire.txt、after_wire.txt |
| 从「我的扩展 → 创建 → 上传文件创建」安装 0.9.70，重开 A、B 看板 | 231 个文件核对通过。A 会话原有八条实验及成果内容摘要保持一致。A 显示 0/2，B 显示 1/3，均显示未生成成果。A 点击「重新验证」回到第一步，取消后未启动任务 | upload.png、installed.txt、before70.txt、after70.txt、open70_restored.png、retry70.png、puct70_restored.png |

在验收包根目录执行 `python3 check_feedback.py`。脚本核对 proof/calls.jsonl 中后续请求包含的候选源码哈希和前次评分。只验证反馈传递，无法证明模型如何利用反馈。失败实验未归档可复算的候选源码。网关 10 次请求中 4 次返回完整代码，6 次截断。0.9.70 的模型等待提示沿用 0.9.68 的实测路径，0.9.70 未重新进行真实模型生成。断点续跑和多轮生成至完成仍有差距。

### 0.9.70 本地执行通过

另在 A 会话用 0.9.67 验收中的 integral.json 分别重新启动 OpenEvolve、PUCT。每次四个项目候选、零次模型请求。宿主旧连接报告 0.9.66，实际执行回执均为 0.9.70。成果 v9 和 v10 各有基线及四个候选。两者选择中点法，独立测试 MAE 由 0.02949563493 降至 0.00070851672。进入验收包 local 目录，检查 Python 代码后运行 `python3 recompute.py`，可复核两个实验的全部验证分数和已记录测试值。仅覆盖既定积分任务的有限样本。

另有 178 项单元测试、归档与回放回归检查通过。它们不计入真实模型验收。完整对照见 PARITY.md。

# ScienceDiscovery 0.9.67 四次扩展、停止、重提与图表验收

环境为 Debian 13 x86_64、WorkSwarm 0.2.11.beta1 Electron 开发版，个人模式，未改动宿主。原版基准为 44ce40808d3b6f1c2fe0cfec55db646154b2e407，本轮使用原版 Desktop 的图表组件，未在原版重复运行相同实验。安装包 SHA-256 为 `bf70de01a86d142c2705cc579afdc50b54e3afe8d12e50ff7fed75fe4e5694be`。

| 操作 | 实测结果 | 验收包证据 |
|---|---|---|
| 将 proof 下 integral.json 和清单引用的 6 个 Python 文件放入任务的 work/integral67 目录。在主对话发送「Evolve：--algorithm puct work/integral67/integral.json」。核对清单，点击两次「确认，继续」，再「确认并启动」 | 0.9.66 在出现首个候选后点「停止实验」，历史仍为 4 条。重新发送同一清单并逐步确认后产生 v5。改用 openevolve 后产生 v6 | cancel_cancel、puct_end、open_end 及 proof/puct.json、open.json |
| 从「我的扩展 → 创建 → 上传文件创建」覆盖安装 0.9.67，回到原任务，点「看板」 | 231 个文件核对通过。安装期间宿主会暂时移除会话状态，旧阅读器先显示空页。打开看板后 6 条实验和 6 条成果的内容摘要均与升级前相同 | upload.png、installed.txt、before.txt、after.txt 和 restored_board.png |
| 0.9.67 上再次提交两种算法。在 OpenEvolve 搜索开始后点「停止实验」，等待并核对记录，再重新发起并确认 | PUCT 保存 v7，OpenEvolve 取消后仍为 7 条，重提后保存 v8。两种引擎均跑满四次扩展。取消后需要重新提交，并非从断点继续 | puct67、cancel67、open67 系列截图及 proof 中同名实验记录 |
| 从看板点「搜索回放」，再分别打开历史 v7、v8。切换「适应数据」「完整 0–1」，回放至第一个候选、暂停、拖至末尾、定位最优、对照父候选 | 纵轴由约 0.906–1 切换到 0–1。暂停时仅展示已出现的节点。两个实验均能打开中点法及其父候选梯形法的代码。截图只截取阅读器内容，省略临时资源路径 | 两种引擎的 fit、full、pause、compare 截图 |
| 用宿主 MCP 网关查注册和进程版本，按任务核对回执 | 宿主注册 0.9.67 后仍会调到 0.9.66。插件自检发现不一致，v7、v8 回执均为 0.9.67。没有终止旧进程 | versions.txt、issue.md、proof/*67.json |

### 独立复算

课题是用等宽区间估算 sqrt(x) 在 [0,1] 上的积分。基线为左端点法，四个项目候选按顺序为梯形法、中点法、右端点法、辛普森法。两次 PUCT 的后两个节点均从 #2 扩展，两次 OpenEvolve 从 #1 扩展。这里的父节点来自搜索调度，四段程序由清单事先给定，不代表模型根据历史反馈生成过代码。

检查文件后进入 proof 目录运行 `python3 recompute.py`。脚本校验清单和代码摘要，使用独立 Python 进程重跑每个候选、每种分片，核对 20 个节点的验证分数和四次实验的基线及优选测试值。只有基线和优选在搜索时记录了独立测试指标，其他候选的测试值属于事后复算。验证集选择中点法，留出集 MAE 从 0.02949563493 降到 0.00070851672，降低 97.60%。留出集只有两个区间数，不能外推到其他函数。

177 项单元测试与两种算法的界面回归检查通过。首次用通用测试环境执行独立归档测试时缺少 mcp，改用插件自动安装的 Python 环境通过。离线检查日志独立存放，不计作真实模型验收。本轮没有模型请求。多轮模型生成、断点续跑、跨平台回归及完整原版对照仍待验证。

# ScienceDiscovery 0.9.66 引擎、节点实验与重启验收

环境为 Debian 13 x86_64，Python 3.12.14，WorkSwarm 0.2.11.beta1 Electron 43.7.6 开发版，个人模式，未修改宿主。原版对照仍锁定 44ce40808d3b6f1c2fe0cfec55db646154b2e407。本轮验证插件升级与科研执行，未重跑原版全套流程。安装包 SHA-256 为 `5bc825ddaece6bc7cc9b54671b6f67612f7c826e6cbf3b474cc54b87af0563b6`。

| 入口与操作 | 实测结果 | 验收包中的证据 |
|---|---|---|
| 在桌面「扩展 → 我的扩展 → 创建 → 上传文件创建」依次从 0.9.64 覆盖至 65、66 | 最终核对 231 个文件，两个成员清单计入宿主启用标志。前两次实验和成果内容保持不变 | upload65、upload66、installed*.txt、collected.txt |
| 从宿主网关读取注册路径并分别调用三种 engine_status | 注册已更新，原始宿主调用仍返回 0.9.61。插件检测旧连接，按任务选用本版 stdio MCP。Python 实算返回 338350，图谱探针返回两节点 | before、after、after66、workers-idle、rt65、rt66 的 txt 记录 |
| 将 proof 中的实验文件放进任务 work/next65，发送「Evolve：--algorithm puct work/next65/generated.json」。按顺序点击两次「确认，继续」再「确认并启动」。另选 openevolve 重做 | 0.9.66 的两次清单设计未额外请求对话模型。试跑和正式实验均由 0.9.66 执行。模型各生成一份新候选，实际隔离执行，达到目标提前结束 | puct66、open66 系列截图及 proof/runs.json 的 v3、v4 |
| 新任务输入「研究树：比较等差数列预测中最后值外推和一阶差分外推的误差。只准备课题，不运行，不使用联网检索。」随后选快速并明确点击「启动研究」 | 一轮 13 次真实模型请求，1 个方向、2 个候选，保存 v1。8.65 和 8.525 仅为模型评分，未检索文献 | tree*.png、tree.json、model.txt 的请求 10 至 22 |
| 退出测试桌面，使用相同配置重启，再从两条任务打开看板 | 三个宿主探针全部为 0.9.66。四次实验、研究树分支和成果内容与关机前相同。退出时开发版有一次子进程清理超时警告，确认旧进程消失后重开，不能据此判定所有退出场景正常 | restarted、restart-proof、rt66-restart 的 txt 记录，open66_end、tree_restored |
| 在研究树任务另放同一组文件，发送「验证节点 2：work/next65/experiment.json」，逐步确认后点「成果溯源」 | 预写候选通过 PUCT 本地实测，未请求生成模型。研究树 v1 节点 2 与成果 v2 双向匹配，测试 MAE 从 2.5 变为 0 | node*.png、origin.png、node.txt、proof/node.json |

### 如何复算

先检查 proof 中的 Python 源码及 JSON 内的候选，再进入 proof 执行 `python3 recompute.py`。脚本校验各清单和源码摘要，在独立 Python 进程中使用同一评估器重测候选。验证分片 3、4、2、0，独立测试分片 9、6。五次实验的基线验证 MAE 均为 2.25，测试 MAE 为 2.5，优选均为 0。仅覆盖无噪声、由四项预测下一项的有限样本，不能验证假设的所有预测步长。复算只核对存档代码和分数，不重新生成候选，也未做多轮搜索验收。

v1、v2 来自 0.9.65。v1 使用项目候选，当时模型中继未启动，附加对话连接失败，确认后本地实测完成。v2 使用模型生成候选，发现确认前多余的对话和工具调用，已在 0.9.66 对已有清单入口修复。model.txt 只保留请求编号、模型、请求大小、工具数、响应状态和工具名。第 5、6、7 次为三次候选生成。第 23 次为宿主额外请求，不计入实验。177 项单元测试、离线归档和回放检查为补充证据。

仍需补测干预和中断、其他领域多轮任务、无缓存首次安装、跨项目隔离、真实文献和专家链路、原版完整对话及 macOS。旧版宿主 MCP 子进程在升级后可能驻留到重启，插件不会代为终止其他会话。完整范围见 PARITY.md。

# ScienceDiscovery 0.9.64 文件预览与覆盖升级验收

环境为 Debian 13 x86_64，个人会话，WorkSwarm 0.2.11.beta1 Electron 开发版，未修改宿主。原版 ScienceDiscovery 取自 44ce40808d3b6f1c2fe0cfec55db646154b2e407，运行 Desktop 前端和本地 API，在 Chromium 中操作工作区。原版模型设置连通，未部署完整 Hyperbot 对话链路。0.9.64 安装包 SHA-256 为 `4d203b56a9f79dd58eaa87f9c1bcce8df2af710d5e9f73e1bf9b6e4e43263f1d`。

| 入口与操作 | 结果 | 验收包中的证据 |
|---|---|---|
| WorkSwarm 0.9.61 新任务，用 deepseek-flash 调用 bash 下载 RCSB 的 1UBQ.pdb、写入两个目录的 check.csv、调用 send_file_to_user 交付，并在答复中写「未生成 missing.txt」 | 出现多余的 missing.txt 按钮，两个 CSV 难以区分，并误入数据分析。主机文件实际有三份 | files-before.png、model.txt 第 2–8 次请求 |
| 原版 Desktop 将上述 outputs 的 CSV 与 PDB 加入工作区并逐个打开 | 表格为一行，n=2、value=29。PDB 显示三维结构和 660 个原子 | orig-csv.png、orig-pdb.png |
| 0.9.62 在旧任务重新列出文件并逐个点击回复下的预览 | 宿主跳过了重复交付。插件只给三份文件按钮，分别显示 work/check.csv 的 1,17、outputs/check.csv 的 2,29 和 660 个原子。旧会话已有的分析状态保持 | files-after.png、work.png、outputs.png、pdb.png |
| 0.9.62 两个新任务，一次仅讨论技能说明书文件名，一次重新下载 1UBQ 并用不同数据生成两份同名 CSV | 前者无预览和研究卡。后者真实调用 bash 和 send_file_to_user，三条路径可辨，没有 missing.txt 按钮或数据分析卡 | ordinary.png、fresh62.png、model.txt 第 13–19 次请求 |
| 升级 0.9.63，要求模型列出第二组文件，再通过「扩展 → 我的扩展 → 创建 → 上传文件创建」覆盖导入 0.9.64，回到原任务，逐个点击此前消息的「用 SD 预览」 | 安装目录 231 个文件与 ZIP 相符，两个子插件清单额外带有宿主启用标记。三条入口恢复。两个表格各自显示 1,23 和 2,31，PDB 三维图仍显示 660 个原子 | installed63.txt、installed64.txt、upload64.png、before-upgrade63.png、recovered64.png、work64.png、outputs64.png、pdb64.png |
| 0.9.64 在另一个全新任务手动输入「预览文件：outputs/1UBQ.pdb」，点击预览，随后点击输入框下的 × | 该任务未绑定工作区，阅读器明确报错，未跨任务读取已下载文件。× 移除的是输入框下的文件入口，右侧面板仍由宿主管理 | isolated64.png、closed64.png |
| 0.9.64 回到生成文件的任务，输入「预览文件：outputs/check.csv」，点击输入框下的新入口 | 读取 2,31。关闭该入口后旧回复的三个按钮仍在 | manual64.png |
| 0.9.64 读取已安装扩展的自检记录，调用本地宿主技能列表和 MCP 详情，与同配置的 0.9.61 快照比较 | 17 个顶层条目的名字、来源、安装状态、启停和 SKILL.md 哈希完全一致。新增 0，沿用 17，保留自定义 report-writer 与停用的 citation-reviewer，skill-creator 使用 workswarm-builtin。三个 MCP 均显示 connected 且配置指向 0.9.64。自检提示 sdresearch 仍缓存旧进程，按任务启动新版，不能把连接状态算成新版实验通过 | skills61.json、skills64.json、reuse64.json、checks.txt |
| 0.9.64 在另一新任务只要求说明三条完全相同的路径和 SKILL.md，不创建文件 | 真实模型前三次 HTTP 524，宿主自动重试后第 4 次 HTTP 200，耗时 8 分 38 秒。答复包含全部路径，预览按钮计数为 0，未进入数据分析 | ordinary64.png、model.txt 第 22–26 次请求 |

## 复核方法和范围

- 在两个独立的无项目任务中让模型用宿主 bash 下载 https://files.rcsb.org/download/1UBQ.pdb 至 outputs/1UBQ.pdb，创建 work/check.csv 和 outputs/check.csv。首行都用 n,value，两轮的第二行分别用上表的两组数值。用 send_file_to_user 交付，并在回复中用反引号列出三条相对路径和未生成的 missing.txt。两个任务的目录作为参数传给 `python verify.py 任务目录一 任务目录二`，对照 checks.txt。实测两份结构文件都是 78,570 字节，按 ATOM 和 HETATM 记录独立计数均为 660。
- 验收包内可运行 `sha256sum -c SHA256SUMS`。model.txt 只保留模型、请求序号、大小、工具数、响应状态和工具名。阅读器截图遮去宿主生成的资源地址。测试机内存接近上限时遇到一次截图超时和任务切换卡顿，清理此前遗留的测试进程后再次预览并切换成功，未做长时间压力测试。
- 173 项自动测试通过。archive64.log、replay64.log 是离线打包和回放回归，含测试模型，不计为本版 Evolve、研究树或 MCP 的桌面实跑。未覆盖 macOS、团队租户和全量专用格式。
- 恢复副本只保存个人会话的相对路径提示，打开的是当前文件。0.9.62 及更老版本已丢失的按钮不会恢复。普通消息受宿主目录清单上限约束。超过遍历上限、无绑定、同名有歧义时请在原任务手动发送「预览文件：完整相对路径」。原生产物卡片仍使用 WorkSwarm 通用预览，见 openJiuwen-ai/jiuwenswarm#16109。

# ScienceDiscovery 0.9.61 宿主技能复用验收

环境为 Debian 13 x86_64，WorkSwarm 0.2.11.beta1 Electron 开发版，个人模式。原版 ScienceDiscovery 基线为 44ce40808d3b6f1c2fe0cfec55db646154b2e407，技能目录使用这版的短名。宿主源码未改动。安装包 SHA-256 为 `893261a83d9de384617230ae910f3426e1932c5c960c62b192101bd1f459967e`。

| 入口与操作 | 实际结果 | 验收包中的证据 |
|---|---|---|
| 旧配置从 0.9.59 升级到中间版 0.9.60 | 16 项沿用旧名，技能编写选内置目录。原有 17 个 sd- 项未被删除，连同内置目录共 18 项，内容摘要和启停设置均未变化。测试模型连接中断后恢复，实际查得已有 v9 和研究树 7 个节点 | before.json、after.json、tools-upgrade.png、query.png |
| 另一配置预装自定义 report-writer 并停用 citation-reviewer，再装 0.9.60 并升级到 0.9.61 | 首次新增 14 项。升级不新增，17 个顶层条目的内容哈希和开关一致。通过 0.9.61 聊天输入框逐个输入 14 个短名并选中，标签全与短名相同 | clean.json、new.json、new61.json、skills61.json、tools61.png |
| 第三套独立配置预装同样的两个本地技能，首次从「扩展 → 我的扩展 → 创建 → 上传文件创建」直接安装 0.9.61 | 231 文件通过校验。自动准备专用 Python，三个 MCP 连接成功。预装两项及 WorkSwarm 内置目录不变，实际新增 14 个短名技能，无 sd- 新技能、无独立 skill-creator。原生「我的技能」可见本地引文核对仍关闭 | fresh61.png、import61.png、installed-fresh61.txt、pre61.json、post61.json、fresh61.json、skills-page61.png |
| 新任务选择 /report-writer，让模型引用本地技能的限制 | 0.9.60 误建「研究报告 v1」。0.9.61 使用 skills.get 核对来源、正文和启用状态，判断为宿主自定义技能后交给宿主处理。deepseek-flash 真实调用 skill_tool，返回项目自定义原文「仅对已有资料做格式检查，不执行命令，不联网。」没有生成报告或切换阶段 | report-result.png、report-result61.png、model.txt 第 12 次请求 |
| 0.9.61 在新任务中让模型读取宿主技能编写入口 | skill_tool 读取 workswarm-builtin 的 references/capabilities/skill-creator/SKILL.md，返回三个专项入口。回复下方出现两个 SKILL.md 预览建议，这是待修的文件识别问题 | creator61.png、model.txt 第 15 次请求 |
| 0.9.61 选择 /idea-tree-team，要求只准备课题，暂不运行 | 模型通过 skill_tool 加载短名技能，进入研究树。输入框保留启动按钮，看板等候确认，未执行节点实验 | idea-tree-team-chip61.png、tree61.png、model.txt 第 18 次请求 |

在解压目录运行 `python3 verify.py` 可以核对技能清单。各条目记录来源、是否安装、是否启用和 SKILL.md 的 SHA-256。169 项单元测试、打包引擎和回放测试通过。真实模型校验在第二套配置完成，第三套验证直接安装与技能管理。原版技能名称一致不代表每项原版能力均已迁移。未逐个执行所有科研技能。

扩展不会删除或改名旧技能，专家模板和 MCP 服务的内部 ID 保持不变。工具重名处理核对了本版 openjiuwen/harness/extension_binder.py 的 _bind_tool，宿主拒绝重复绑定。未在桌面注入第三方同名工具，未按描述猜测不同名称的工具等价。权限保持由宿主管理。

# ScienceDiscovery 0.9.59 研究包接续验收

环境为 Debian 13 x86_64，WorkSwarm 0.2.11.beta1 Electron 开发版，个人模式。原版 ScienceDiscovery 固定在 44ce40808d3b6f1c2fe0cfec55db646154b2e407，同机 Chromium 运行原版 Desktop 前端和实际 API，使用隔离的数据目录。宿主未改动。安装包 SHA-256 为 `1b25e5afa3dd0376198c6786ec769ecd33fe5f2df857f46d273e4a08020727b0`。

| 入口与操作 | 实际结果 | 验收包中的证据 |
|---|---|---|
| 原版导入 0.9.58 的复算包并点「继续聊天」 | 可以只读，复制时报 workspace bytes 15 missing、15 unexpected。原版复制时以 path、objectPath、size 做完整性核对。0.9.59 工作区记录改用裸摘要和真实字节长度，清单仍用 objects/ 路径和 sizeBytes | before-copy.png、after-copy.png |
| WorkSwarm 扩展页上传 0.9.59，在原会话点「看板 → 成果」 | 核验 231 个文件，只有两项清单由宿主增加 enable。9 个版本可见。分别下载普通研究包和 v9 复算包。用插件阅读器重新打开后可读 run.json | upload.png、installed.txt、results.png、normal.png、repro.png、reopen.png |
| 原版「导入会话」分别选择两个新导出包，点击「继续聊天」 | 两次创建请求均返回 HTTP 202，并分别新建独立工作区。普通包 11 个、复算包 15 个文件在快照和副本中都与对应对象逐字节相同。两包各含 7 个研究树节点，节点 2 关联 v9 | normal-ro.png、normal-rw.png、readonly.png、writable.png、files.txt |
| 原版复算副本上传 continuation-check.txt，再打开「产物」 | 只读目录仍有 15 个文件，副本增加到 16 个。原有 6 组产物、9 个版本的摘要匹配。3 组同名候选标注 v2、v6、v9，最后一组菜单内可见 v7、v8、v9 | upload-copy.png、artifacts.png、versions.png |
| 从可写副本取出 experiment 文件，隔离复算 | 以已审查的等差数列实验测试分片 9、6 运行基线和候选，两次 valid 均为 true，MAE 4.5 和 0 与原记录一致 | independent.txt、verify_experiment.py、experiment/ |

在 Linux 安装 bubblewrap 后，在验收包解压目录运行 `python3 verify_experiment.py experiment`。脚本仅允许这份经过审查的 v9 源码。164 项单元测试通过，另有打包引擎和回放测试。这些测试不代替桌面实测。

本轮复算已有实验，未重新调用模型生成候选。已验证原版可写副本的创建及上传，未验证原版 Hyperbot 在副本中续聊。WorkSwarm 本地阅读器仅支持只读，完整消息、执行轨迹及权限不会随包导入。遇到旧包复制失败，请从原会话重新导出，保留原始包。

# ScienceDiscovery 0.9.58 研究包与复算验收

环境为 Debian 13 x86_64，WorkSwarm 0.2.11.beta1 Electron 43.7.6 开发版，个人模式。原版 ScienceDiscovery 基线为 44ce4080，使用同机 Chromium 运行原版 Desktop 前端和实际 API，导入到隔离的原版数据目录。未更改宿主。安装包 SHA-256 为 `6838cd8df36f591792c84482ffc4384f08f074154f64592b9c620daa4c9079c0`。

| 入口与操作 | 实际结果 | 复核材料 |
|---|---|---|
| WorkSwarm 扩展页，0.9.57 覆盖安装 0.9.58 | 包内 231 个文件一致，宿主仅为两个子插件增加启用字段。旧会话可见 9 个版本，不能据此认定宿主保留了原始状态文件 | install58.png、installed.txt、results.png |
| 选择 v9，分别点击「导出研究包」和「复算包 v9」，在阅读器点击下载 | 普通包 11 份工作区文件，不含额外评估程序。复算包多出 baseline.py、evaluate.py、candidate.py 和 run.json。两包各保留 9 个版本和 7 个研究树节点 | normal.png、repro.png、check58.txt |
| 原版「导入会话」选择复算包，打开只读快照的「产物」 | 0.9.57 列表为空。0.9.58 显示 6 组产物。点最后一个 candidate.py，展开版本菜单可见 v7、v8、v9。切换 v8 后正文与 v9 不同。导入后 15 份文件都与下载包逐字节一致 | inspect58.png、artifacts58.png、versions58.png、version8.png |
| 从导入后的 experiment 目录独立复算 | 在两个独立的 bubblewrap 进程中分别运行原基线及 v9 候选。输入为测试分片 9、6，共 16 个等差数列样例。两次 valid 均为 true，平均绝对误差 4.5 和 0 与记录一致。第 2 个节点记录的运行 ID 与成果 v9 一致 | independent58.txt、verify_experiment.py |
| WorkSwarm「预览 → 打开本地文件」按顺序载入普通包、损坏包和正确复算包 | 将 evaluate.py 首字节改成 #，保留原清单并重新压缩。损坏包被拒，保留前一个视图。重新选取有效包后错误消失，能打开 run.json | open-normal.png、open-tampered.png、open-repro.png |
| deepseek-flash 查询已有实验和研究树，再插问算术 | 模型实际请求 get_evolve_run、get_idea_research。会话返回 v9、PUCT、MAE 4.5 → 0、关联节点 2、共 7 个节点。随后 123 加 88 返回 211，没有实验确认卡。查询读取会话状态，未触发新一轮搜索 | query58.png、plain58.png、model.txt |
| 升级后及完全重启后点「工具与资源」 | 热升级后显示宿主缓存旧版，按任务启动新版。完全重启后旧版提示消失，已完成的实验仍在。sdresearch 的 engine_status 检查 PUCT、OpenEvolve、研究树就绪，sdliterature 列出 9 个工具，sdsources 列出 40 个工具。未逐项调用这 49 个工具 | health58.png、cold58.png |

## 复核与边界

验收附件中的 experiment 仅含此次测试的四个复算文件，不含完整会话或其他工作区文件。先查阅源码，在解压目录运行 `python3 verify_experiment.py experiment`。脚本要求 Linux、bubblewrap 和 /usr/bin/python3，只接受本次审核过的三份脚本哈希。它不会访问模型。SHA256SUMS 用于核对附件内容。

版本号保留插件原编号。分支、阶段、文件和评分标准用于分组。不同实验可能出现同名产物。部分正文、摘要不符或缺少原始评估代码的版本不能作为完整复算材料。普通研究包仍可能包含敏感正文和优选代码，分享前请检查。哈希检查可检测内容与清单不一致，不证明发布者身份。

162 项自动化测试通过。离线打包及回放测试采用固定输入，仅用于回归。此次复算使用历史真实实验保存的代码，没有重新启动 PUCT 或 OpenEvolve。未核验可写接续、完整轨迹恢复、任意外部项目数据迁移、macOS 或 Windows。

# ScienceDiscovery 0.9.57 桌面验收

环境为 Linux WorkSwarm 0.2.11.beta1，Electron 开发版，使用 SwiftShader 提供 WebGL。此轮验证离线三维查看，不调用模型或 MCP。未在 macOS、Windows 或物理 GPU 复测。

## 复现与兼容处理

0.9.56 是未发布的中间构建。宿主扩展页接受 ZIP，但单个 3,962,863 字节的 JS 在 ui.render 时被拒。连续 3 次记录 WebUI resource exceeds 1 MiB。单独验证宿主的 _read_regular，1,048,576 字节可读，1,048,577 字节抛出 ValueError。0.9.57 拆为 5 个经典脚本，最大 934,164 字节，按需加载，不修改宿主或放开网络访问。扩展页上传 0.9.57 后逐一核对 231 个文件，只有宿主给两个子插件增加启用字段。

## 桌面实测步骤

1. 在有 1UBQ.pdb 的会话中发送「预览文件：outputs/1UBQ.pdb」。点击「用 SD 预览」，显示 660 个原子。默认阅读器支持无 WebGL 兼容画布，Mol* 需要 WebGL。
2. 点击 Mol*，观察到 5 个脚本和 1 个样式表均由本地宿主返回 HTTP 200。序列栏有 76 个残基。通过右上角宿主「放大」展开面板。
3. 在 Mol* 中点击 Toggle Selection Mode，依次选择序列前两项 MET 1 与 GLN 2，选择 Measurements → Add → Distance。界面显示 5.90 Å。这是两个残基选择区域包围球中心的距离，不能解释为两个 Cα 原子的距离。使用原始坐标按 98 个方向独立复算得到 5.8970103255 Å。验收附件内可运行 `python distance.py 1UBQ.pdb` 复查，输入文件 SHA-256 为 `d4a6812d8951cf6594e6a0763f089e35f5a80b62acb3c117b2c5565228a7b161`。
4. 按 Esc 后基础画布仍在。再次打开 Mol* 并点关闭，未重复下载组件，未观察到页面脚本异常。158 项自动化测试通过。归档、回放、兼容画布和阅读器重开测试另行通过。
5. 同一文件点原生「产物」仍提示暂不支持，请从「用 SD 预览」进入。未开放远程数据导入，未验证完整晶胞和所有格式。独立预览入口、宿主状态升级风险仍需跟踪。

## 0.9.57 研究包跨端复验

WorkSwarm 0.2.11.beta1 Linux Electron 冷启动，核对已安装 ZIP 的 231 个文件。打开既有的等差数列实验会话，点「看板」后恢复了 9 个成果版本。打开「科研笔记 → 成果 → 导出研究包」，点击下载。得到 37.3 KiB，SHA-256 为 `fef1cac1be054e406626462432f53c4399d8e22e8123b15ca6e9a3781ac73c26`。这是一次导出的摘要，每次重新导出会产生新的 ID 和时间。

1. 插件「预览 → 打开本地文件」选择下载的 .sdresearch。校验后可在只读列表选中 research/version-0009.md 和 history.json。v9 是预测函数，返回 2*y-x。
2. 原版 Desktop 44ce4080 的桌面前端与本地 API 在隔离目录启动，使用 Chromium 打开。真实 deepseek-flash 仅做配置连通测试，跳过 Hyperbot 连接。点击「导入会话」选择同一个包，预检提示 10 个内容对象，点击「导入」后创建只读快照。点「工作区面板 → 工作区 → research → version-0009.md」读到同一函数。
3. 将导入后的工作区与下载包逐字节比较，11 个文件对应 10 个去重对象。9 份历史版本正文 SHA-256 均匹配，研究树有 7 个节点，第 2 个节点记录的运行 ID 与 v9 一致。PUCT 的 MAE 4.5 → 0 为历史记录，本次没有重新运行模型实验。
4. 原版「产物」页为空。当前证据包只填充 workspace，未重建原生 artifacts 和完整执行轨迹。评估脚本只有哈希，无法仅凭该包复现实验。尚未核验可写接续、完整项目导入和系统级导出历史。

# ScienceDiscovery 0.9.55 结构阅读器验收

插件 SHA-256 为 `c0454b600da0c69afb3b9305dfebef4b9c0ea2ef1ea107173a05b2ca9dbb9588`。原版与插件均读取同一份 RCSB 1UBQ.pdb，共 78,570 字节，SHA-256 为 `d4a6812d8951cf6594e6a0763f089e35f5a80b62acb3c117b2c5565228a7b161`。

| 操作 | 原版 Desktop | WorkSwarm 0.2.11.beta1 Linux |
|---|---|---|
| 打开 | 原版 API 上传到新会话，工作区打开 1UBQ.pdb，Mol* 读出 660 原子 | 从扩展页覆盖安装，核对 224 个文件。原会话发送「预览文件：outputs/1UBQ.pdb」，点击「用 SD 预览」，显示 660 个原子 |
| 单击、拖动和退出 | 单击从 203 × 127 展开到 1420 × 920，Esc 还原 | 0.9.54 单击无反应。0.9.55 拖动旋转，单击放大，Esc 退出后与先前旋转画面截图逐字节相同。还可点击「退出放大」。宿主右上角「放大」可将面板铺满窗口 |
| 检查坐标 | 原文件第 101 号原子 | 悬停读出链 A、ILE 13、CG2 和 33.109, 36.381, 11.435 Å，逐列与 PDB 原文一致 |
| 错误恢复 | 本轮未测 | 无坐标 PDB 显示错误且不留旧模型，重新选择 1CRN 后显示 327 个原子 |

原版使用 44ce4080 的 Desktop 源码、Vite 和本地 API，在 Chromium 中操作。核对了 apps/desktop、packages、services 中的 2,365 个受版本管理文件。原版 Hyperbot 未配置，试发消息失败，截图保留该状态。文件上传和三维预览独立完成，本轮不计模型或 MCP 验收。

插件无 WebGL 时使用兼容画布，支持球棍、球体和线框。插件仅能在阅读器内放大，整个面板的全屏由宿主控制。原版 Mol* 的序列、测量、晶胞等完整控制面板仍有差距。尚未在 macOS 和 Windows 复测。

重启 Electron 后进入原会话，保留了「用 SD 预览」入口。再次点击后由 WebGL（SwiftShader 软件实现）打开同一文件，确认丝带、球棍两种画面、单击放大和 Esc 返回。不能据此推断物理 GPU 或 macOS 行为。158 项单元测试、双引擎离线归档和回放测试通过。归档测试使用插件自动准备的独立环境，宿主预检 Python 单独以 -I 运行时缺少 mcp。

截图中 orig-compact 和 orig-full 来自原版，compact、hover、expanded、host-large、invalid、recovered 来自兼容渲染。restoredgl、gl-focus 和 gl-stick 来自重启后的 WebGL 路径。阅读器截图仅截取阅读器内容，排除宿主临时资源地址。

# ScienceDiscovery 0.9.54 桌面验收

在 Linux WorkSwarm 0.2.11.beta1 的 Electron 界面内上传系统扩展，逐个核对 224 个文件。未修改宿主。本次覆盖 Evolve 失败后对话、重试、真实运行和结果查询。未在 macOS、Windows 上重测。

1. 复现。通过测试转发器仅将一次 deepseek-flash 程序生成请求的输出限制为 1 token，服务返回 length。0.9.53 在普通算术回复 42 下方重复显示失败的第 4 步。
2. 升级。在同一会话安装 0.9.54 后再问同一问题，得到 42，旧卡片没有重现。看板保留失败原因。点击「重新验证」，原草案和评估器不变，重新进入第 1 步，等待确认。
3. 执行。检查评估器并确认预算上限为 3 次。通过 sdresearch.evolve_run 运行 PUCT，使用正常输出限制。中途询问 Monday 的中文，收到「星期一」，没有附加实验卡片。
4. 复算。等差数列预测实验生成 1 个候选，达到目标提前停止。新进程独立运行已保存的基线和候选，16 个测试样例的平均绝对误差从 4.5 降到 0。候选返回 2*y-x，成果 v9 绑定节点 2。旧版本 v1 至 v8 保持不变。结果仅适用于这一测试集。
5. 查询。模型实际调用 get_evolve_run，报告 v9、done、4.5 → 0。退出模式并切回会话，旧失败卡片没有重现。

158 项自动化测试通过。另有离线归档测试，包含固定输入，用于验证打包，不计入真实模型实验。修复不改变服务商输出上限，截断结果仍会被拒绝。重试需要人工确认。

# ScienceDiscovery 0.9.53 桌面与实验复验

Linux WorkSwarm 0.2.11.beta1 Electron 开发版，独立本机个人账户，deepseek-flash。未修改宿主。0.9.52 完成下列真实模型实验。0.9.53 调整成果面板与溯源说明，保持搜索引擎不变，验证了覆盖安装、恢复与模型查询，未重复运行所有实验。0.9.53 ZIP 的 SHA-256 为 30bb5db978e559b35851784948b921718d97f63cc489e27766a531d307b2c1a8。

## 主对话与持久化

- 冷启动桌面并打开已有会话。v7 的 PUCT 结果仍在。发送「重新运行」「改用OpenEvolve」，逐步确认后启动。检查冻结的基线和评估器与 v7 完全相同，实验 ID 更新。隔离试跑两次的 MAE 为 4.78125，损坏候选被拒绝。
- 真实生成一个新候选，达到目标后停止。试验为给定等差数列中连续两项预测下一项。16 个测试样例的 MAE 从 4.5 降至 0。用独立的 1,000 个较大正负公差算例再次检验，基线 530.5，v7 和 v8 均为 0。两份代码的差异只有说明文字。没有证据表明一个算法优于另一个。
- 打开搜索回放。v8 关联到原树第 2 个节点，v1 至 v7 保持不变。模型调用 get_evolve_run、get_idea_research 查回 v8，未新建实验。
- 通过桌面扩展页上传 0.9.53，核对 224 个安装文件。宿主只改写两个子插件的启用字段。未执行手工恢复，打开原会话后核对研究树、v1 至 v8、草案、实验结果完全一致。比较忽略本轮请求编号和页面选择。另一个会话的 5 条文献和 1 条笔记仍在。再次用真实模型查回 v8。点击 × 退出 Evolve，重新进入后可查看已完成实验。仅对本机个人模式作出此结论。
- 修正成果版本页的容量显示，与实际保留上限共用常量 64。区分额外授权的 MCP 工具、实际调用工具与保存当时的证据。新记笔记不会倒改旧版本。验证 v7 与 v8 差异、前一版哈希和工具调用摘要。更新后回归测试共 154 项通过，安装包另做两引擎本地和固定响应测试。

## 多轮程序实验

通过已安装插件的 Python 客户端调用 sdresearch.evolve_run。测试端提供基线和独立评分程序，真实模型生成候选，在 bubblewrap 中执行。用 a·x + b·x³ 近似 [0,π] 上的正弦函数。1,000 个等距中点，按 SD 的种子 0 打乱分片后，最后两个测试位置对应分片编号 9 和 6，共 200 个点。基线为零函数，测试 MAE 为 0.6366106092。

| 参数范围 | 算法 | 结果 |
| --- | --- | --- |
| 系数取值在 [-2,2] | PUCT | 完成 3 次生成，优选测试 MAE 为 0.0564372993 |
| 系数取值在 [-2,2] | OpenEvolve | 第二次生成触及模型输出上限，拒绝截断回复，无最终成绩 |
| 预先限定五组新系数 | PUCT | 完成 3 次生成，2 组不同新参数，测试 MAE 为 0.0613841136 |
| 预先限定五组新系数 | OpenEvolve | 完成 3 次生成，2 组不同新参数，测试 MAE 为 0.0613841136 |

限定范围重试属于另一个实验。两个引擎都选择 (0.85, -0.091)。除重新运行评估器外，另用独立脚本从候选源码读取系数并复算。可在本轮验收附件解压目录运行 python3 independent.py，不调用模型。重复提案仍占生成次数。不能据此认定找到全局最优。

## 其他验证

- 研究树通过安装版 MCP 在设计阶段暂停，再用独立进程恢复同一研究 ID。第一次 2 次、第二次 6 次请求，保存第 1 轮、2 个节点和 v1。模型评审不是程序实测，暂停恢复也不代表退出宿主后能离线常驻。
- Desktop 输入「预览文件：outputs/1UBQ.pdb」再点「用 SD 预览」。兼容渲染显示 660 个原子。拖动旋转后画面变化，点击居中恢复原画面。文件不存在时显示当前工作区找不到文件，改回正确路径可重新读取。默认文件卡仍由宿主处理。
- MCP 单库及联合检索 Clenshaw Curtis quadrature。首次联查 Crossref、OpenAlex 和 PubMed 返回，arXiv 和 Europe PMC 失败。桌面再查时 Europe PMC 恢复，arXiv 仍未响应，面板明确标识缺失数据源。检索结果仅为题录或摘要，未验收全文访问。
- 在独立数据副本测试备份脚本，备份和恢复均校验 3 份记录，再次恢复跳过已有的 3 份。旧版本、其他账户和团队部署仍需单独验证。macOS 和 Windows 本轮未实测。

## 升级注意

首次安装直接上传 ZIP。已有研究请先导出重要成果并另存工作区样本。macOS/Linux 默认个人目录用户需等待实验结束、完全退出宿主，运行 bash ~/Downloads/sd-state-053.sh backup。确认备份数大于零后启动并安装。打开旧会话前再完全退出，运行 bash ~/Downloads/sd-state-053.sh restore 后重启。脚本只恢复缺失记录。默认本机恢复副本未加密，卸载可能保留。

# ScienceDiscovery 0.9.52 验收记录

目标为 WorkSwarm 0.2.11.beta1 的原生系统插件。以下结果来自 Linux Electron 开发版的独立个人测试环境。仅改插件，未修改 WorkSwarm。测试期间使用 deepseek-flash。参照原版 ScienceDiscovery 44ce4080。安装包 SHA-256 为 bbb82976d8e06ae8efe11be56c04af1c7de0037ea633c4d32399585b4f42bb30。

## 从主对话到真实实验

1. 在桌面扩展页上传 0.9.52，核对 224 个安装文件。宿主将两个子插件标为启用。确认 17 个技能、9 个专家模板（6 个已启用）已注册。sdresearch、sdliterature、sdsources 分别列出 7、9、40 个条目，含重名工具。未逐一验证全部工具和专家。
2. 在已有研究树的会话中发送「自动验证节点 2：给定等差数列相邻整数 x,y，函数 next_term(x,y) 预测下一项。基线返回 y。请用确定性的正负整数公差在 10 个分片按 MAE 评估。」模型生成自包含的基线和评估器。在主对话核对源码、确认试跑和预算，点击「确认并启动」。此例没有手写实验清单。其他任务可发送「自动设计实验：目标和评估指标」，也可用工作区清单指定实验数据和方法。
3. Linux bubblewrap 隔离试跑两次的基线 MAE 均为 4.78125，无效候选被拒绝。通过 sdresearch 的 evolve_run 执行 PUCT，最多扩展 3 次。模型生成一个新候选，达到目标后停止。返回 2*y-x 的程序在测试分片 8、9 上 MAE 为 0，基线为 4.5。独立核对程序 SHA-256 并再次执行两份程序，均与记录一致。试跑和测试取不同分片。这是确定性数学样例，只证明这次实验的执行链路，不能推断其他任务的效果。
4. 保留原树和 v1 至 v6，新增成果 v7 并绑定节点 2。通过主对话再次查询 get_evolve_run、get_idea_research，读回 v7 和测试 MAE，没有重新启动。对应证据为 end52.png、query52.png、proof52.log。0.9.49 的早期实测为 v6，另用一组正公差样例，测试 MAE 从 10.333333 降至 0。
5. 0.9.49 另用已安装的研究 MCP 和真实模型进行研究树暂停与续跑测试。设计阶段暂停后，换进程继续同一个研究 ID，再发出 6 次请求，共计 8 次，保存第 1 轮、2 个节点及 v1。详见 real-tree.txt。研究树评审是模型判断，只有关联的程序实验提供实测值。该项通过 MCP 客户端执行，未在 0.9.52 重跑整棵树。

## 交互、恢复与回归

- 在输入区按阶段确认设计，右侧查看进度、原始指标和版本。研究树画布支持缩放、拖动、折叠、检索和路径高亮，显示打开时的快照。桌面截图来自 0.9.49，另检查 360 和 820 像素宽度的组件。项目图谱按明确保存的研究、文献标识和相同证据关联，遵循宿主记忆开关。没有跨项目自动向量索引。
- 0.9.49 覆盖安装至 0.9.50 后，未手动恢复就找回原树、v1 至 v6 和实测结果。又发现只在对话中创建的草案缺少账户标识，0.9.52 补充本机个人会话匹配。新草案与运行完成后的恢复副本均核对一致。未验证从 0.9.52 升级到后续版本。
- 工作区文本读取上限提升到 4,000,000 字节，具体受文件格式和宿主权限限制。阅读器组件验证 1UBQ.pdb 的 660 个原子、旋转和复位。会话最多保留 64 个成果版本，每版正文最多 50,000 字符。项目最多保留 10 份快照，每份 4 MB，合计 18 MB。
- 自动化测试 153 项通过。PUCT 和 OpenEvolve 的安装包测试覆盖本地及固定输入，另验证两种程序回放。本轮真实模型搜索使用 PUCT，未把固定输入的 OpenEvolve 回归算成真实模型搜索。

## 升级与仍有的限制

旧版覆盖安装可能清除状态。macOS/Linux 默认个人目录用户先导出重要成果、另存工作区文件。待实验结束，彻底退出宿主，执行 `bash ~/Downloads/sd-state-052.sh backup`。确认备份记录数大于零，再启动宿主上传 ZIP。先别打开旧会话，再完全退出，执行 `bash ~/Downloads/sd-state-052.sh restore` 后重启。脚本只补缺失记录，不覆盖或合并已有文件。首次安装无需备份。

本机个人模式写入的恢复副本位于 `~/.local/share/science.discovery.native/recovery-v1/`，包含资料和实验代码，未加密，卸载可能保留。设置 SD_DISABLE_RECOVERY=1 可关闭读写。旧版未保存的记录、执行授权和运行中的进程无法从副本恢复。

未实测 macOS 和 Windows。首次补装依赖需要可用的 Python、pip 和 PyPI 网络，程序实验需要可用的隔离后端。宿主退出后没有独立常驻调度，PUCT 中断后需要确认重跑。请审核自动生成的评估器、分片和数据来源，缺少真实数据时不可据模型评分宣称实验已完成。原生导航、RSI、重复的品牌文字和默认文件卡仍受宿主界面控制。请使用「用 SD 预览」或「科研笔记 → 预览」。

# ScienceDiscovery 0.9.48 功能与 UI 对照

参照 openJiuwen-ai/sciencediscovery 44ce4080。宿主为 Linux WorkSwarm 0.2.11.beta1 的 Electron 开发版，使用独立测试账户和 deepseek-flash。只修改扩展。历史结果、当次模型调用和本地程序独立计数。

## 已验证的能力

| 能力 | 已验证的范围 | 仍需留意 |
|---|---|---|
| 安装与宿主集成 | 通过扩展页上传 0.9.46，核对 221 个文件。宿主为两个子插件启用 enable，其余内容相同 | 同 ID 覆盖安装有清空记录的风险。先导出成果并备份，恢复了 9 份 JSON |
| 原生会话 | 宿主会话、模型、目录、阶段入口、输入框下方控制、右侧科研笔记 | SD 提示词与宿主规则叠加，切换阶段会改变工具权限 |
| 研究树 | 0.9.45 从历史会话点击继续研究，真实模型完成第 2 轮，3 个节点扩展到 7 个，累计 30 次模型请求，本轮新增 17 次。研究 ID 不变，v1 至 v4 内容未变，v5 记录了 idea_tree_run | 本例为两轮快速模式，两个阶段分别启动。四个候选的分数来自模型评审，不能替代实验 |
| 版本与溯源 | 前次验证了文献入库、证据引用、版本差异、来源链、图谱和研究包导出。此次核对 v5 正文摘要 | 会话最近 32 个版本，每版正文最多留存 14,000 字。导出包无法恢复运行中的进程 |
| 文件与代码 | 已实测工作区写入、Python、CSV 交付、相对路径打开和 1UBQ 旋转 | 工作区预览限 500,000 字节，宿主普通文件卡与 SD 阅读器入口独立 |
| 技能与专家 | 宿主 skills.list 和 agent_templates.list 逐项核对 17 个技能、9 个专家模板，6 个已启用 | 另 3 个需按需启用。技能是适配说明，模板复核可以由同一模型按不同角色完成。未逐个执行所有专家与技能 |
| MCP | 宿主实际列出 sdresearch 7 项、sdliterature 9 项、sdsources 40 项。两个引擎自检就绪，五个文献库均实查到题录 | 56 是三个服务的条目合计，包含重名工具。未对所有工具做端到端验收，公开题录也不能代替全文证据 |
| 记忆 | 可在同一项目显式保存研究进度、在新会话接续，也能请求宿主记忆检索 | 每组最多五份快照，每份 1.2 MB，未接通全局研究图谱或自动向量索引 |

## 当前做不到的操作

- WorkSwarm 0.2.11.beta1 的应用外观和会话插槽支持品牌、输入区与面板。网关 extensions_v2/models.py 中没有 gateway.response，当前插件无法借此覆盖配置读取结果以隐藏 RSI。宿主前端仍提供 RSI 设置，属于宿主配置。Linux 上逆向工程入口初始化后消失，不能据此推断其他系统也隐藏成功。
- 在不修改宿主前端的条件下，不能保证所有默认文件卡都直接打开 SD 阅读器，不能完整替换导航和原生消息布局。直接点「用 SD 预览」，或发送「预览文件：outputs/文件名」。
- 当前进程不具备离线常驻调度和实验进程迁移能力。退出宿主后无法继续后台计算。研究树每次运行等待上限 240 秒，模型单次请求上限 72 秒。
- 任意课题不能只给一句话就自动得到可信实验数值。程序实验需要真实工作区清单、基线、评估器和可用的隔离环境。文本盲评与模型评审不计作代码实测。

## 真实 Evolve 验收

在 0.9.46 重启后查看历史 OpenEvolve，随后在同一会话发送 `/evolve-design --algorithm puct work/simplequad/experiment.json` 创建新实验。清单不含候选代码。给定 [0,1] 上含端点 9 个等距采样值，目标为最小化数值积分的平均绝对误差。点击两次「确认，继续」以及「确认并启动」。隔离环境为 Linux bubblewrap。两次基线复评一致，无效候选被拒绝。deepseek-flash 真实生成 3 个候选，优选 #3，成果 v3 留有 mcp_sdresearch_evolve_run 摘要。

| 程序 | 复评分 | 留出分片 8、9 上重新执行的 MAE |
|---|---:|---:|
| 左矩形基线 | 0.989017579 | 0.0435427342 |
| 候选 #1 | 0.999998536 | 0.00000961677 |
| 候选 #2 | 0.999999834 | 0.00000701791 |
| 候选 #3 | 0.999999999754678 | 0.000000282823 |

引擎只对基线和复评优选做留出验证。本次验收另行校验代码摘要并在相同评估器上重算全部 4 个程序。两个留出分片共 8 个平滑函数样例，不代表通用数值积分精度，也没有用本轮结果证明 PUCT 比 OpenEvolve 更好。

## UI 变更与遗留问题

1. Evolve 完成页取消重复的四个已完成标签，将独立测试基线、优选、变化与复评分分区展示。回放、溯源提前到第一屏。失败或取消不展示改善结论。0.9.46 把非零误差的降幅舍入为 100%，复评分舍入为 1，0.9.47 修正了看板和回放详情的精度，0.9.48 让搜索树与列表也使用未提前舍入的复评分。
2. 研究树概览分列轮次、节点和请求量，综合洞见上移。执行中保留可用的上轮树并标明已保存轮次，实时进展单列。该运行中布局做了组件测试，桌面端本次实际第二轮运行在改版前。
3. 剩余问题包括长课题和历史记录标题截断，窄屏导航换行，大树需要放大，节点切换依赖下拉菜单，部分回复正文和标题重复显示 ScienceDiscovery。旧任务历史文本不随后台进展回写，应以进展看板和对应实验记录为准。普通文件卡与阅读器有两套入口。

## 0.9.48 验收与升级

0.9.48 通过桌面端上传安装，221 份文件检查通过，恢复之前已备份的同一组 9 份 JSON，再次隔离重算 4 个程序，结果与 0.9.46 完全相同。147 项自动化测试通过。用真实 PUCT 与历史 OpenEvolve 两次实验的数据在 360 像素宽度下检查回放暂停、优选定位、父候选对照、代码下载和 SHA-256。两次均无横向页面溢出。过长的任务标题默认收起，可点「完整任务」展开。接近 1 的归一化分数在小图中用 1 减去差值表示，详情保留精确值。

0.9.46 与 0.9.47 均已通过桌面上传窗口安装，两个版本各有 147 项自动回归通过。对 0.9.47 实际安装文件逐个比对，221 个文件中只有两份子插件清单多了宿主设置的 enable 标志。恢复 9 份插件状态记录后比对原始字节。使用 0.9.47 对上面的同一组程序重新执行留出评估，数值、代码摘要和优选编号一致。0.9.47 没有再次消耗模型预算来生成这三份候选。打包检查还覆盖了两个引擎的本地和固定响应路径、无 WebGL 时 PDB 旋转与复位、两类程序回放。固定响应测试不计入真实生成。

覆盖升级可能清空插件记录。先导出重要成果、备份工作区，等实验结束后完全退出宿主。在 macOS 或 Linux 下载目录执行 `bash sd-state-048.sh backup`，确认备份数量大于零，再启动宿主上传插件 ZIP。导入后不要打开旧会话，先完全退出并执行 `bash sd-state-048.sh restore`，再重启。仓库脚本名为 sd-state.sh。只恢复同一账户中缺失的记录，已有文件跳过。非默认路径请设置 EXTENSION_STATE_DIR。未在 macOS 或 Windows 实机复测。

安装包 SHA-256 为 `bf18af3242b9475068c8bf37829c1814084582fffa92315941c6e79a886a5460`。

# ScienceDiscovery 0.9.45 桌面验收

环境为 Linux WorkSwarm 0.2.11.beta1 Electron 开发版，仍在宿主的会话和侧栏内操作。使用独立测试账户、用户指定的模型服务和 deepseek-flash，未修改 WorkSwarm。中间版本 0.9.41 安装包 SHA-256 为 `77e484da10f1d292e264a9091e51d081654aa56c3cfdab954378036753104ba9`。

## 复现及修复

1. 在 0.9.40 通过主会话对 Clenshaw Curtis quadrature 做联合检索，返回五条记录，Europe PMC 当次未响应。模型回复把摘要提到首位，列表顺序与界面不同。0.9.41 提示模型保持原顺序，并在右侧增加按题录直接收录的按钮。按钮绑定分支索引和题录摘要。旧按钮失效时请打开文献页，按题名和标识确认引用。
2. 主会话提交 /idea-tree 后，模型调用 create_idea_research 时改写了课题，0.9.40 误建第二个分支。新树输入中没有刚收录的 arXiv 1203.2445v3。0.9.41 将本轮明确指定的课题与工具调用绑定，已切换分支时拒绝提交。
3. 0.9.40 标准模式在提出假设时受到单次输出限制，主对话报错，看板仍显示运行中。在日志中确认缺失 calls 导致 10 次界面渲染失败。0.9.41 兼容未产生轮次计数的记录，在新失败时把原因写至分支和模型查询结果。已在桌面重新打开旧会话。不会自动把旧树改绑到其他分支，也不会还原旧记录缺失的错误信息。
4. 参照 SD 44ce4080 的 services/evolve/src/sciencediscovery_evolve/vendor/idea_tree/research.py，研究树请求不再强加 4096 输出 token 上限。模型本身的限制、每轮 48 次请求、单次 72 秒及整体 240 秒时限仍在。可能增加单次生成费用。程序搜索和独立专家的限额保持不变。
5. 通过「扩展 → 我的扩展 → 创建 → 上传文件创建」实际安装 0.9.41。覆盖升级后运行恢复脚本，6 份 JSON 文件全部与备份相同。宿主的可选飞书通道启动时出现 P2CardActionTrigger 错误，本轮未使用飞书。

## 独立检查

- 安装目录的三个 stdio MCP 服务在插件专用虚拟环境中分别列出 7、9、40 个工具。两个 Evolve 引擎的 engine_status 均为 ready。逐库调用 arXiv、OpenAlex、Crossref、PubMed、Europe PMC 均返回记录。还调用了 sdsources 的 arxiv_search。列出工具数量不代表逐个调用通过。
- 在 Chromium 加载 ZIP 中的阅读器。360 像素宽度下测试 Markdown、TXT、CSV、TSV、Python、JSON、XLSX、XYZ、PDB、CIF、mmCIF、长中文文件名、旧研究包，及损坏的 PDB、XLSX 和研究包。页面未横向溢出，未捕获未处理的前端异常。1UBQ 三种文件名均显示 660 个原子。读取损坏的研究包时显示错误并保留上一次成功加载的内容。
- 136 项回归通过。ZIP 内 PUCT 和 OpenEvolve 的本地候选及固定响应检查、无 WebGL 时 PDB 旋转和复位、两类程序回放均通过。用上轮的真实数值积分记录在 360 像素宽度下另测进度拖动、最优定位、父候选对照、下载摘要比对。没有把历史回放计为新的模型生成。

## 研究树、溯源和跨会话接续

- 0.9.41 主会话用 arXiv ID 检索，右侧点击「记为证据」，再发送 /idea-tree 比较二次多项式积分的复合梯形与辛普森误差。模型调用 create_idea_research，保留单个分支。核实研究材料内含所选题录 1203.2445v3。题录在这里用于测试溯源，不能作为数学结论的依据。
- 点击「继续研究」，标准模式通过 sdresearch 的 idea_tree_run 完成第 1 轮，记录模型请求 19 次、70,374 tokens，产生根节点和 3 个子节点，随后暂停。8.125、8.75、8.8 为模型评审分，和下文的独立数值验证分开记录。耗时约 234 秒，接近 240 秒上限，未验证连续三轮稳定性。
- 切换节点、查看 v1 与 v2、比较版本、查看来源，图谱包含 21 个节点和 24 条关系。点击 v2、题录和 v1 核对关联。导出研究包后核对 6 个摘要、版本链和树内容。图谱范围为当前研究记录。
- 0.9.41 在新会话接续后，模型仍执行 12 次工具调用，含 6 次 bash。测试账户中读取的文件内容可能随模型上下文发送至配置的模型服务，已停止该轮。0.9.42 为本地进度命令增加提前结束和工具检查。在新会话依次执行「继续上次研究」「研究进度列表」「保存研究进度」「忘记研究进度 1」，只删除测试副本。宿主历史中四条命令共计 0 个模型步骤、0 次工具调用。树、笔记、引用与原有版本摘要一致，无额外启动的研究任务。
- 在同一会话另发普通数据分析请求，模型调用 bash 两次、write_file 和 send_file_to_user 各一次，实际生成并发送 outputs/quad_check.csv。独立复核了全部四行有理数。分段数为 2、4、8、16，复合梯形误差依次为 1/24、1/96、1/384、1/1536，复合辛普森误差均为 0。限于 x² 在 [0,1] 上的这组数据。附档中可运行 python3 verify_csv.py 和 python3 exact.py。

## 产物预览与安装包

- 0.9.42 在无项目会话中首次点击 CSV 卡片报「文件不在当前会话的工作区内」，稍后点击同一张卡片成功。首次失败时无法确认究竟是哪一个宿主字段未就绪。0.9.43 遇到未就绪的宿主绑定时分别等待 120 和 280 毫秒重试，校验宿主登记的任务目录和会话 ID。禁止根据任意绝对文件名猜测工作区。测试覆盖会话切换、路径穿越、目录不匹配和链接。
- 0.9.43 通过宿主上传安装，完全退出、恢复后重新打开该会话。首次点击可读 CSV，Python 源码也能打开。另一会话发送「预览文件：outputs/1UBQ.pdb」，阅读器显示 660 个原子，但当时模型调用了发送文件工具，出现两个按钮。
- 0.9.44 将「预览文件：相对路径」改为本地命令。文件在点击「用 SD 预览」后按当前会话的权限读取。路径会留在会话历史里。普通文件卡仍由宿主处理。「分析文件」仍可向模型提供内容。旧消息中已有的重复按钮不作重写。
- 0.9.45 的 143 项自动回归通过。对最终 ZIP 重跑 PUCT、OpenEvolve 本地与固定响应、1UBQ.pdb 无 WebGL 旋转与复位、两个程序回放检查。已有模型实验回放不计为本次新执行。最终包 SHA-256 为 `2b47304cef3801e5d0abacce2f87e0030fb03048a0555e8263b91f5f366f7c77`。
- 0.9.44 在桌面实测 OpenEvolve 基线与 PDB 的本地预览命令，两个请求都没有模型或工具调用，但新回复下没有出现预览按钮。检查 WorkSwarm 的 MessageItem.tsx，回复插槽依赖 message.outputOrder.requestId，本地回复不保证有此字段。0.9.45 改用输入框下方的会话插槽，绑定本次路径和随机标识，替换后旧按钮失效。模型正常发送的文件继续使用回复下方的入口。

## 0.9.45 覆盖升级

- 在 Linux 的 WorkSwarm 0.2.11.beta1 Electron 开发版，通过「扩展 → 我的扩展 → 创建 → 上传文件创建」上传 0.9.45。检查安装目录的 221 个文件，两个成员清单由宿主设置 enable 为 true，其余内容与 ZIP 相同。离线恢复 9 份 JSON，核对与备份完全一致。
- 覆盖安装可能清空插件记录。先导出重要成果、另行备份工作区，等任务结束后完全退出 WorkSwarm。在 macOS 或 Linux 下载目录执行 `bash sd-state-045.sh backup`，确认备份数量大于零，再启动宿主上传 ZIP。导入后不要打开旧会话，先完全退出，执行 `bash sd-state-045.sh restore`，再重启。脚本在仓库中名为 sd-state.sh，仅在同一账户和目录恢复缺失记录，跳过同名文件，不恢复运行中的进程和工作区文件。若宿主使用非默认状态目录，按实际路径设置 EXTENSION_STATE_DIR。

## 0.9.45 桌面回测

1. 在完成的 OpenEvolve 会话发送「预览文件：work/simplequad/baseline.py」，点击输入框下方的「用 SD 预览」，看到两行基线代码。点击 × 后该入口消失。重新打开看板仍为已完成、3 个候选、优选 #2，实验记录与成果版本没有变化。这是恢复的历史实验。
2. 在另一个会话发送「预览文件：outputs/1UBQ.pdb」，点击新入口后显示 660 个原子。实测拖动旋转，附档有两个视角。点击 × 可关闭入口。未改变 WorkSwarm 自带文件卡的默认行为。
3. 在第三个会话点击历史回复中的 CSV 卡片，第一次就能打开四行数据。再用「预览文件：outputs/quad_check.csv」从输入框下方打开表格。发送「预览文件：../blocked.csv」后收到路径提示，旧入口已移除，阅读器仍保留上一次合法打开的表格。
4. 核对以上 4 条命令的宿主历史，0 个模型步骤、0 次工具调用、0 个请求错误，3 份实验和版本记录与操作前一致。使用已安装的 0.9.45 插件经 sdresearch MCP 的 python_run 执行独立验证程序，对 4 个二次项系数、3 个积分区间和 5 种偶数分段数的 60 个组合全部通过精确分数校验。
5. 范围仅限所列测试。尚未在 macOS、Windows 实机复测，也未逐一验证全部技能、专家、MCP 工具和全部 SD 工作流。宿主的 RSI 入口仍可见。模型实验、独立数值计算、历史恢复和固定响应测试分开记录。附档截图按阶段选取，阅读器截图裁去临时资源地址。

# ScienceDiscovery 0.9.40 补充验收

环境为 Linux WorkSwarm 0.2.11.beta1 Electron 开发版。原生主会话，测试账户单独隔离。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」实际安装。全程未修改 WorkSwarm。测试使用用户指定的真实模型服务与 deepseek-flash，本地转发不改写模型返回。宿主负责模型、技能、专家和 MCP 进程。

## 复现及修复

- 0.9.38 的 PUCT、OpenEvolve 各失败一次，模型均以 length 结束，4,096 个输出 token 全部用于推理，未产出候选。两次都没有写入新的实验结果。
- 与 SD 基线 44ce4080 的 services/evolve/src/sciencediscovery_evolve/completion.py 核对，原版默认 16,000。0.9.39 仅把通用程序生成的单次输出上限调整至 16,000 token，预算卡明确标注含推理。模型截断回复不会进入评估。每轮最多一个生成请求，未加入额外重试。将原先过早结束的 50 秒程序生成等待延长，外层模型单次超时仍为 72 秒，整次搜索仍为 240 秒。
- 在 0.9.38 的 OpenEvolve 试跑确认后，向基线追加一行注释。插件检测到文件变化，拒绝继续，未将修改后的文件当作先前已审核的输入。恢复原文件后重新提交清单，完成两次基线复测，拒绝无效候选。
- 覆盖安装后宿主清空了插件状态。恢复脚本补回 5 个 JSON 文件，全部与备份逐字节一致。未承诺恢复已中止进程。
- 0.9.39 的 133 项插件回归测试通过。ZIP 内两个引擎各通过本地与固定响应测试，以及 PDB 在无 WebGL 时的旋转和重置。固定响应测试只验证执行路径。

## 复核与记忆图谱

0.9.38 的研究树任务里输入「专家复核」，点击「确认复核」。插件从 WorkSwarm 读取已安装的 sd-evidence-extractor 和 sd-result-evaluator 两个专家模板，使用同一模型按两个角色各调用一次，两个请求正常结束。v4 保存了两份意见，送审版本为 v3，核对了 v3 的 SHA-256。点击图谱中的 v4 可查看内容、模型与来源。图谱共 19 个节点和 35 条关系。该图谱取自当前会话的研究记录。本轮没有证明跨会话全局知识图谱、两个独立 Agent 进程或原版所有专家编排都已实现。

## 数值积分实验

项目 quad 中只有清单、基线和评估器，不提供候选代码。任务是由 [0,1] 上含端点的 9 个等距采样值估算光滑函数积分。评估器使用含正弦和多项式的函数族与解析积分。每个分片含 4 个函数，探索、复评、独立测试分别分配 4、4、2 个分片。基线为左矩形公式。指标为平均绝对误差，越低越好。

另备 extra.py 对 12 个未放入项目的指数、有理和平方根函数复算。附加测试不参与搜索及选优。评估器源码对实验环境可见，本测试不构成严格盲测或通用性能排名。

### 失败与成功条件

0.9.39 使用原始 quad 清单重新验证时，PUCT 第一条真实回复用掉 4,886 个输出 token，成功评估一个新候选，第二次生成在 72 秒处超时。OpenEvolve 两次都在第一次生成时超时。没有把部分进度当作完成结果。「重新验证」会创建新 runId，不能从中止位置接着执行。

为控制单次生成时间，另建了 simplequad，只在目标中新增每轮尝试一种简单低阶复合公式或微调、直接给代码、不手算误差的要求。两份项目中的基线、评估脚本逐字节相同，其余清单参数相同。两次都在 WorkSwarm 主会话提交命令，经过基线试跑、预算确认和启动。以下是 0.9.39 由 sdresearch.evolve_run 调用真实模型生成，再由 Linux bwrap 中的项目评估器实际执行的结果。

| 搜索 | 新候选 / 模型调用 | 选中 | 留出 MAE（8 个函数） | 另测 MAE（12 个函数） |
| --- | --- | --- | ---: | ---: |
| 左矩形基线 | 0 / 0 | 基线 | 0.0435427342 | 0.0306958289 |
| PUCT | 3 / 3 | #3 复合 Boole | 0.00000961677 | 0.000000729424 |
| OpenEvolve | 3 / 3 | #2 复合 Simpson | 0.000247119 | 0.00000161382 |

OpenEvolve 的 #2 和 #3 为同一数学公式的两种写法，未当作两种独立算法。表中留出误差与搜索时的归一化得分含义不同。原流程只在搜索结束时对基线和胜出者测留出集。另行复算覆盖所有候选，没有改变胜出者。原始任务的超时问题仍然存在，本次只验证了加入约束后的完整生成链路。

### 0.9.40 看板和回放

旧回放把程序实验标成模型盲评，分数会舍入到 100%，基线还占用候选 #1。0.9.40 为程序实验显示评估器、指标及方向，区分留出值和归一化得分，对齐看板编号，下载候选保留 Python 文件格式。生成与运行逻辑沿用 0.9.39。

在 WorkSwarm 上传 0.9.40 后重新恢复 5 份记录并逐字节核对。安装目录共 221 个归档文件，其中两个子插件的清单由宿主写入 enable 字段，其他文件与 ZIP 相同。重启后进入两条原会话，分别点击「看板 → 搜索回放」，确认 #3、#2 和原始误差。另在 Chromium 载入 ZIP 内的阅读器和这两份真实结果，测试暂停、定位最优、父候选对照、下载及 SHA-256。再次用 0.9.40 的评估代码复测所有 8 份程序，两组数据的 16 项结果均一致。本次没有在 0.9.40 上再请求一轮新模型生成。

0.9.40 通过 133 项回归、ZIP 内两个引擎各两种离线执行、1UBQ 660 个原子的无 WebGL 旋转及复位、两种程序回放的界面回归。可在安装 Playwright 和 Chromium 的开发环境运行以下命令。

```bash
python tests/check_replay.py ScienceDiscovery-0.9.40.zip
```

验收附档中有 quad、simplequad、原始候选、结果 JSON、截图与统计。核对脚本和候选后，在附档解压目录执行 `python3 verify.py` 可离线复算 16 项数值。仅用于随附的已审阅数学程序。脚本会校验文件摘要，使用临时目录，不包含生产隔离环境或模型密钥。

测试范围仅限本轮所列流程，未覆盖 macOS、Windows、原版全部功能、所有模型与超时恢复。安装包 SHA-256 为 `41eec0e767ae33dabddccc7f917d6e48fb574ee3fc59f5df22edc58697de2e84`。

### 升级注意事项

本轮两次覆盖安装后宿主都清空了插件记录。请先导出重要成果，备份工作区，等实验结束后完全退出 WorkSwarm。在 macOS 或 Linux 下载目录执行 `bash sd-state-040.sh backup`，确认备份数量大于零，再启动宿主并直接上传新 ZIP。安装后先别发消息，再完全退出，执行 `bash sd-state-040.sh restore`，重启回到原会话。仓库脚本名为 sd-state.sh。只恢复同一账户下缺失的插件 JSON，已有同名记录会跳过，不恢复进程或工作区文件。

# ScienceDiscovery 0.9.38 对照验收

环境为 Linux、WorkSwarm 0.2.11.beta1 Electron 开发版、独立测试账户目录。身份为系统插件 science.discovery.native。没有修改宿主代码。原版对照使用 ScienceDiscovery 的 44ce40808d3b6f1c2fe0cfec55db646154b2e407，运行其 Desktop 渲染器、API 和 Evolve 服务。原版界面由 Chromium 加载，未在 macOS 安装包上复测。

安装包 SHA-256 为 `590984b0b131449f4785edbb5dd869e12064a362842008629202986075f9b315`。以下截图编号对应单独的验收附件。

## 实测范围

- 在原版 Desktop 用自定义网关连接 deepseek-flash，打开研究树、实验设计、技能、专家和 MCP 界面。提交 OpenEvolve 后抵达设计确认，未对同一任务做原版与插件的搜索质量排名。原版原生的候选生成、轨迹及整套专家协作不能从下面的测试推断等价。
- 原版 Desktop 自身 2,775 项、Evolve 自身 80 项测试通过。这两个数均不计入插件的测试数。
- 插件测试使用同一个测试账户依次完成。0.9.36 实际执行研究树、PUCT、OpenEvolve、跨会话接续和文献检索，0.9.37 验证跨版本查回、脚本执行和研究包导入，0.9.38 为本次修复包。不同版本的实测分别标注。模型通过临时本机转发访问真实 API，未模拟模型回复。测试数据均为专用样本。

## 研究与实验

| 检查项 | 实际结果 | 证据 |
| --- | --- | --- |
| 研究树 | 0.9.36 在主会话提交等差数列问题，选择快速模式。第 1 轮发出 13 次模型请求，形成 3 个节点并保存 v1，状态为暂停。模型推导与评分不计为实测 | 21-tree |
| 节点实验 | 选节点 2，发送「验证节点 2：work/mae/experiment.json」。检查清单、评估方法、预算后启动 PUCT。无效候选被拒绝，两次基线复评 MAE 2.25。独立测试分片基线 2.5、候选 0，写入 v2。研究包中只有节点 2 关联本次实测 | 25-node-board、49-linked、29-trace |
| 通用 OpenEvolve | 另一会话用同一项目清单和 OpenEvolve，Linux bwrap 执行。结果也是 2.5 → 0 | 16-board、36-last |
| 实验边界 | 上述两次项目试验都使用仓库 examples/project 中的评估器、合成数列和预先给出的 linear.py，均为 1 次扩展，候选生成调用模型 0 次。两算法在同一简单样例得分相等不证明通用优劣 | 附录 project |
| 另一次 PUCT 压缩 | 0.9.36 已有实验，重启后再次打开验证。记录为模型调用 1 次、实测新候选 1 个、独立测试分片 4,192 → 4,100 字节且逐字节还原通过。搜索回放显示的是搜索阶段数值 | 02-board、widget-replay |
| 会话接续 | 保存 OpenEvolve 后，新建任务发「继续上次研究」。恢复结果和 v1。期间网关两次 HTTP 524，重试后完成。没有据此认定宿主的任意长期记忆都能自动召回 | 36-last |
| 溯源与图谱 | 在成果页查看版本、差异、工具摘要，打开关联图并选中工具节点。关联图显示 6 个节点、5 条关系。未验证与原版持久化科学记忆的全部语义一致 | 28-diff、29-trace、widget-graph、widget-graph-tool |

## 工具与工作区

- 0.9.36 模型调用 search_literature 检索城市热岛与植被，Crossref 返回两个 DOI。仅核对元数据返回，不代表全文或文献质量评估。
- 0.9.37 重启后在原研究树会话要求模型按 runId 查验。实际调用 get_evolve_run、write_file、bash，查询基线 2.5 和候选 0，与执行结果一致。工作区 outputs/check.csv 包含 1、2、3 的平方。点击「用 SD 预览」显示三个数据行。退出 Evolve，切换会话再回来仍是普通模式。
- 0.9.37 通过「科研笔记 → 预览 → outputs/1UBQ.pdb → 查看三维结构」看到 660 个原子。0.9.38 的 ZIP 阅读器在禁用 WebGL 的 Chromium 中通过旋转与重置检查。另测 Markdown、中文 TXT、CSV、TSV、Python、JSON、XYZ 和研究包。正常研究包可读，修改内容且保留旧校验值的包被拒绝。研究包校验需要浏览器安全上下文。
- WorkSwarm「我的技能」以显示名 SD · 检索有 17 项。宿主中有 9 个专家模板，其中 6 个显示使用，3 个显示安装。技能为适配说明，不代表全部原版技能脚本或专家编排已逐一验证。原版的研究树和实验设计交互也未逐屏复刻。

## 0.9.38 安装与自检

- 通过「扩展 → 我的扩展 → 创建 → 上传文件创建」实际安装。插件测试 131 项通过。另行解压 ZIP 运行 PUCT 和 OpenEvolve 的本地及固定响应回归，均走过 6 次扩展。固定响应回归只核对执行路径，不是在线模型验收。
- 直接调用安装目录中的 stdio MCP 服务。sdresearch 列出 7 个工具，两个引擎自检都返回 0.9.38、ready。sdliterature 列出 9 个工具，sdsources 列出 40 个工具。以 numerical integration 查询 5 个文献源均返回数据，另在 sdsources 调用 arxiv_search 成功。0.9.37 的一轮复测中 Europe PMC 超时、重试 HTTP 503，不能保证上游始终可用。列出的 56 个接口未逐个执行。
- 本轮复用了插件先前创建的 Python 环境。未在空白 macOS 环境验证依赖首装，也没有证明每种系统都能运行自定义实验。
- 两次覆盖安装后宿主均清空旧状态。本轮在关停宿主后用配套脚本备份，再于覆盖安装后完全退出并恢复。0.9.38 恢复的 5 份记录逐字节一致。脚本只处理插件状态，模型配置、工作区文件、运行进程都不在备份中。

## 研究包往返与版本

1. 在 0.9.36 的成果页实际下载研究包，原版 SD 预检通过，正式导入报 Invalid research package trajectory。插件把未导出的轨迹写成数组，原版一旦看到该字段就按完整轨迹对象校验。修复后省略该字段。
2. 0.9.37 和 0.9.38 都从 WorkSwarm 点「导出研究包」并下载，再从原版 SD「导入会话」上传文件，成功导入为只读快照。逐项对比原版落盘内容与归档对象，tree.json、history.json、两个版本的正文共 4 项，字节和 SHA-256 均相同。0.9.38 的哈希见 sd-compare38.json。
3. 0.9.38 导出页显示 1 个分支、3 个研究树节点、2 个版本。研究树节点 2 可见 v2 实测，成果页文件名为 candidate.py。旧会话中 python3 work/check.py 的误识别入口消失，check.py 和 check.csv 两个入口仍保留。
4. 此格式传递研究资料，不含完整聊天记录、外部项目文件、运行进程或原版模型轨迹。导入后原版并不会由此自动重建活动实验。0.9.36 的旧包不会自行修复，需从保留的研究状态重新导出。
5. 最终包打开原会话，真实模型在同一轮发起 get_evolve_run、get_idea_research。16.65 秒内返回 done、MAE 2.5 → 0，研究树 paused、3 个节点。结果与状态文件一致，未新建实验。这次没有出现 inactive_tool_context。另从会话重新打开 CSV 和 PDB，分别显示 3 行、660 个原子。
6. 导出完毕后，在成果页选中 v1 并点击「恢复为新版本」。状态文件包含 v1、v2、v3，v1 与 v3 的 5,591 字节正文一致，v2 程序仍保留。


## 已知限制

- 未在用户 Mac、Windows 和全新空白环境验证。此次未覆盖每项专家委派、每种结构格式、长时间多轮自治、模型断线续跑和任意外部 MCP。未验证与原版系统提示词、记忆图谱和所有内置工具完全等价。
- WorkSwarm 原生文件卡仍走宿主预览。结构文件请用「用 SD 预览」或从科研笔记选择。没有改动宿主，RSI 仍可见。自定义实验需要系统提供可用的隔离运行器，工作区脚本遵循 WorkSwarm 当前权限。
升级步骤见 README.md。

---

# ScienceDiscovery 0.9.36 验收说明

面向 WorkSwarm 0.2.11.beta1 的原生系统插件。安装包 ID 为 `science.discovery.native`。SHA-256 为 `cc02fc8002871fcd04494a50527c6adabe1449252c0789b9917185539fae8392`。

## 0.9.36 最终安装包

- Linux WorkSwarm 0.2.11.beta1 开发版 Electron 界面，单 Agent，使用临时转发的真实 deepseek-flash。未修改 WorkSwarm，未访问用户本机 Mac、原始样本或旧实验。测试用的 work/sample_zh_wiki.txt 是项目文档截取的 28,231 字节 UTF-8 文件。安装包不含凭据。
- 在 0.9.35 主会话中输入「只扩展 1 次」，工具实参为 1，预先创建的设计仍显示默认 5 次。在确认前通过「改成 1 次扩展」更正，开启独立实验 e3c34f1e0977460a894f24553843721f。模型提出 bz2 9 并通过实测，独立测试集基线 4,192 字节，候选 4,100 字节。
- 0.9.36 同时识别「扩展 1 次」和「1 次扩展」，预算超限会阻止确认。通过「扩展 → 我的扩展 → 创建 → 上传文件创建」安装 0.9.36，点击 Evolve 并在原会话要求只扩展 1 次。模型调用 create_evolve_run，预算卡正确显示 1 次扩展，最多 1 次额外模型请求。
- 点击「确认并启动」，运行 f108a49cb4514daf8ac25e722c4a7c24 最终为 done。模型提出一个候选 bz2 9，基线为 zlib 6。独立测试集原长 7,058 字节，压缩大小从 4,192 降至 4,100 字节，减少约 2.2%。用安装后的代码重新测量并验证所有分片逐字节还原。结果只适用于这份输入及参数。随后重新打开 outputs/1UBQ.pdb，SD 阅读器显示 660 个原子。截图 78–83 和 81-model36.json 对应该次测试。研究树第一轮实测使用 0.9.33，之后未修改研究树引擎。此次未重复验证所有 MCP、技能、专家或自定义评估器。
- 129 项测试通过。在插件自动安装的 Python 环境中，对 ZIP 执行 PUCT 和 OpenEvolve 回归，均通过本地候选及固定响应两类 6 次扩展测试。禁用 WebGL 的 Chromium 测试通过。各版本实测记录与限制详见下文。

## 0.9.35 工作区结构文件和 Evolve

- 在 Linux WorkSwarm 0.2.11.beta1 的 Electron 开发版安装系统插件，未修改宿主。此前预览目录已打开，但宿主返回的展开路径为空，导致阅读器没有载入文件。现在按所选路径请求列出上级目录，仍需宿主列出该文件且通过原有边界检查。读取失败会显示错误。
- 从「科研笔记 → 预览 → outputs → 1UBQ.pdb → 查看三维结构」打开 78,570 字节的文件。右侧显示 660 个原子并可以拖动旋转。该测试使用已放入工作区的公开结构，未测试聊天原生文件卡的默认点击行为。旧版截图中无法显示的情况来自关闭 GPU 的 Linux 环境。
- 128 项测试通过。ZIP 内 PUCT、OpenEvolve 各通过本地候选及固定响应的 6 次扩展回归。另在禁用 WebGL 的浏览器里验证 1UBQ.pdb 和水分子文件的旋转和居中。

### 0.9.35 真实模型与本地候选分开验收

主会话重新启用后调用 get_evolve_run、get_evolve_budget 和 create_evolve_run，观测到新实验 f34235386bea42c3b9c8ed2e0fc72490，未出现 inactive_tool_context。试跑和启动由检查点按钮完成。zlib 6 基线的两次尝试均超过 72 秒，测试转发器后来观测到上游 HTTP 524。切换 zlib 4 后一次无效输出被拒，另一次 a2cf08f07a284abbaab28f143fab568d 实测了第一个候选，第二次请求超时，结果为空。重新验证会更换 runId。模型在聊天中对基线是否生效的解释有误，应核对检查点和实际测量记录。

在主会话明确选择本地搜索，另一次运行 8d0a125b2ce74b08883b9a08dc6e4874 完成两次扩展，工作进程调用模型 0 次。独立测试集从 4,193 字节到 4,100 字节，全部分片通过逐字节还原。截图 74 左侧的 403 来自测试转发器对聊天模型后续回复的请求上限，右侧为已确认的本地任务。该测试没有把本地候选计入模型候选。

## 0.9.34 结构预览和升级

升级前关闭程序，用 sd-state.sh 备份一份 0.9.33 会话。界面上传 0.9.34 后旧会话扩展目录消失。退出并恢复，校验文件内容与备份相同。重启后同一会话经 deepseek-flash 并行执行 get_evolve_run、get_evolve_budget 和 get_idea_research，实验与研究树 ID、轮次、测量值和状态均一致。

- Linux Electron 关闭 GPU 加速时，0.9.33 已读到 outputs/1UBQ.pdb 但未画出结构。0.9.34 保留原 3Dmol 渲染器，初始化失败时用同一解析器的原子坐标与键连接，在 Canvas 上做三维旋转和投影。兼容模式支持球棍、球体和线框，不提供丝带和精确的空间填充。
- 127 项测试通过。在插件自动安装的 Python 环境中，ZIP 内 PUCT、OpenEvolve 各通过本地和固定响应两类回归。安装 Playwright 和 Chromium 后，可用 `python tests/check_reader.py ScienceDiscovery-0.9.36.zip 1UBQ.pdb` 验证关闭 WebGL 时读取 660 个原子、旋转与居中。

## 0.9.33 桌面端实测

环境为 Linux、WorkSwarm 0.2.11.beta1 开发版 Electron 界面和真实 deepseek-flash。通过系统文件选择器上传 ZIP，在主会话发消息、操作检查点和进展看板。没有修改 WorkSwarm。未测试 macOS 发行包或用户本机数据。

- 0.9.32 实测完成一次 PUCT 后，在「我的扩展」停用再启用，原会话能查预算，原实验返回 not_found，创建新实验返回 inactive_tool_context。两种错误原因不同。此环境中停用会移除旧扩展状态，而缓存的工具回调仍指向上次加载的插件。
- 新版按本轮宿主工具事件绑定会话和执行代码，保留权限及人工确认。旧版回调返回特定的未分派错误时，校验调用 ID、参数与会话归属。请在升级后彻底退出并重启，以释放旧版回调。已清除且没有备份的记录无法找回。
- 用新用户目录上传 0.9.33，主会话查询预算，停用再启用，回到同一会话让模型查询并创建。模型调用 create_evolve_run，返回 aec288b185b44418b68573f1b0936575。界面试跑、预算确认、启动、看板和下一轮查询均成功。工作区测试文本取自项目文档，28,231 字节，文件名沿用复现路径，内容与用户原件不同。
- PUCT 两次调用模型产生 lzma 3 和 bz2 9 两个候选。复评集压缩大小依次为基线 8,261、候选 8,424 和 8,132 字节。独立测试集原长 7,058 字节，三项分别为 4,192、4,268 和 4,100 字节。对安装后的代码重新测量，校验原件摘要并检查每个配置在全部分片上的无损往返。这是该样本上已有压缩器的参数搜索，不能外推到其他文件。
- 自动化测试 127 项通过。另用 ZIP 内 PUCT 和 OpenEvolve 做本地与固定响应回归。在隔离目录用此次会话记录测试备份、恢复和重复恢复，内容一致，已有记录被跳过。

### 研究树

在同一会话点击 × 退出科研模式后，创建会被明确拒绝。点「研究树」重新进入，选择快速模式。deepseek-flash 调用 create_idea_research 建立研究，ID 为 research-dbc6b8e93f684697bb674de86ba303a1。首次运行遇到测试用转发器的调用上限，返回 403，未保存半轮结果。恢复转发后点击「继续研究」，在同一 ID 重新执行第一轮，14 次模型请求，3 个节点，成果 v2，等待下一轮确认。该计数不包含首次中断的请求。未运行第二轮。

初始课题将复合梯形公式积分 x² 的误差符号写反。研究树评审指出符号冲突。另用独立的有理数计算核对 n 为 1 到 64 的 7 个二次幂，均得到 n²(1/3−Tₙ) = −1/6。树上评分为模型评审，独立核算见验收包中的 check_integral.py。

## 0.9.32 Evolve 查询与升级验证

- 在旧版 0.9.31 ZIP 上运行缺少活动轮次的回归测试，得到 inactive_tool_context。新版的 get_evolve_run、get_evolve_budget 和 get_idea_research 通过当前宿主工具事件读取该会话保存的状态。校验工具名、调用 ID、参数以及旧回调原样返回的错误。无有效会话、跨会话查询、权限拒绝和创建、停止等操作不能走这条恢复路径。124 项测试通过，另通过 ZIP 内 PUCT、OpenEvolve 检查。
- 在 Linux WorkSwarm 0.2.11.beta1 单 Agent 环境安装 ZIP，经 chat.send 由本地测试模型按固定脚本选择工具。sdresearch 实际运行本地 PUCT，两次扩展，未调用外部模型。输入是之前文档制成的 28,231 字节 UTF-8 测试文本。留出集压缩大小从 4,192 降至 4,100 字节，往返一致。预览文本、点 × 退出科研模式、重启宿主后均可在主对话并行查询 run 和预算，返回的实验记录、样本摘要和 runId 一致。研究树未创建时查询返回 not_found。没有直接验证 macOS、用户原始实验或真实模型自主选择工具。
- 在第一套测试目录直接安装新版后，旧版本的会话扩展状态被移除，按原 ID 查询返回 not_found。在另一套目录，先用 sd-state.sh 备份 0.9.31 的已完成实验，安装 0.9.32 后关闭 WorkSwarm，再恢复并重启。原会话查询返回与升级前相同的完整实验摘要，重复恢复跳过已有记录。这里只验证了已完成实验的记录恢复，不恢复进程或已丢失的数据。未改动 WorkSwarm 源码。

## 0.9.31 工作区文本预览

在 WorkSwarm 0.2.11.beta1 的 Linux 单 Agent 环境复现了 0.9.30 的故障。大于 16 KiB 的文本由宿主返回签名快照，旧版聊天预览只读内联正文，文件列表也缺少阅读器入口。新版复用实验样本的会话和快照校验。文本上限仍为 500,000 字节。没有修改 WorkSwarm。

- 从安装包加载后，通过宿主界面事件打开「科研笔记 → 预览 → work → sample_zh_wiki.txt → SD 阅读器」。Chromium 加载阅读器成功，正文可见，源文和下载均与原件一致。输入是从 0.9.30 项目文档截取的 28,231 字节 UTF-8 测试文本，截图中的版本号来自文档正文。未接触用户本机文件，未在 macOS 客户端上测试。
- 121 项自动化测试通过。旧聊天卡片的测试使用模拟界面事件、实际宿主文件快照，验证从「样本：sample_zh_wiki.txt」解析到 work 目录并将完整内容送入阅读器，保留 Evolve 模式。无项目会话下，根目录、work 和 outputs 有多份内容不同的同名文件时，需要明确指定相对路径。另验证了预览与分析命令、跨会话拒绝和路径越界拒绝。
- 通过 ZIP 内 PUCT 和 OpenEvolve 回归。通过安装后的 sdresearch 重新运行上一版的本地压缩测试，同一 runId 修正输入路径后完成两次扩展，留出集压缩大小从 4,192 降至 4,100 字节，往返一致。未调用外部模型。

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

       /extension install "/本机下载目录/ScienceDiscovery-0.9.36.zip"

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
