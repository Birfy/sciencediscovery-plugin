# literature-review

JiuwenSwarm v0.2.10 插件。安装本目录（包含 `manifest.json` 的这一层）。

技能：

- `skills/literature-review`：串联下面三个技能。
- `skills/literature-searcher`
- `skills/evidence-extractor`
- `skills/report-writer`

后三个技能与 ScienceDiscovery `5a621b4` 中的文件逐字节一致。`literature-searcher/scripts/` 一并保留，但该技能禁止在检索时直接运行这些脚本。

依赖：ScienceDiscovery 的 biomed 连接器（PubMed、arXiv、Europe PMC）。试点时与本插件一起安装，连接器本身不放进这个插件包。
