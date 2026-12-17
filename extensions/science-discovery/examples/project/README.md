# ScienceDiscovery · 时序预测示例

将压缩包解压到独立目录，在 WorkSwarm 中选择该目录为项目。检查清单、评估脚本与候选代码，再在主会话发送以下命令。

    /evolve-design --algorithm puct experiment.json

逐次确认基线试跑、复评结果和启动预算。也可以改用以下命令。

    /evolve-design --algorithm openevolve experiment.json

要把结果关联到研究树，先在同一会话发送研究问题。

    /idea-tree 如何比较线性外推和零增长预测在等差数列上的误差？

点击「启动研究」。选择关于此问题的节点后，按实际编号发送命令。

    验证节点 2：experiment.json

本例用十条合成等差数列，前四项为输入，预测第五项。基线返回末项，候选按最后两项的差值线性外推。评估器使用 SD 分配的分片，按平均绝对误差 MAE 评分。基线复评为 2.25，测试分片为 2.5，候选在测试分片为 0。该示例只能验证执行流程，无法证明其他研究假设。

## 换用自己的程序

清单中的 Python 路径相对于清单所在目录。metric 需要和评估器返回的指标名一致。direction 可取 minimize 或 maximize，range 规定归一化范围。使用 candidates 时按清单提供候选，expansions 如填写需与候选数一致。删除 candidates 后，默认由会话模型生成候选，expansions 可设置 1 至 12。模型会接收任务信息、程序和测量反馈，可能产生费用。不要包含私密资料。

评估器通过 SCIENCE_AGENT_SHARDS 读取本次分片，通过 SCIENCE_AGENT_RESULT 写入 JSON。请确保无效候选返回 valid=false，只有评估器遵循分片约定时才有留出评估意义。候选文件按 candidate.py 导入。单次评估限时 8 秒。实验脚本与候选都要先审核。Linux 需要可用的 bubblewrap，macOS 需要 sandbox-exec。没有隔离环境时不运行自定义脚本。内置压缩示例无需此环境。

清单上限 8192 字节，基线和每份候选上限 12000 字节，评估器上限 64000 字节。使用宿主可完整读取的 UTF-8 文件。程序运行在临时目录，仅传递指定文件。修改清单或脚本后需重新发起并确认。
