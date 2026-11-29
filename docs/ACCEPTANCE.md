# MoonPathspec 0.2.2 验收自查

检查日期：2026-11-29。依据参赛者提供的十一月九项验收指南。结论：以下九项工程条件均有实际验证证据，当前未发现发布阻断。本报告是维护者自查，不表示组委会已批准初审或终审，也不要求额外提交表格、视频或其他附件。

| 验收要求 | 已完成内容与证据 |
| --- | --- |
| 1. MoonBit 为主要实现语言，moonc ≥ 0.10.16 | 解析、匹配、属性、选择、预算、JSON 协议均由 MoonBit 实现；Node 仅负责宿主 I/O。稳定 0.10.22 及官方 1.0.0-rc1 均实际验证，最终整套使用后者。[本地记录](../evidence/validation-0.2.2.json) |
| 2. 公开仓库、清晰提交记录 | [GitHub](https://github.com/2111950632/MoonPathspec) 公开，默认分支为 main；已有超过十次有内容提交，申报者与主要维护者一致。未用空提交增加次数。 |
| 3. 结构与核心功能 | 模型、解析、通配、选择、协议分层；支持 Git 2.43.0/2.56.0 完整公共 pathspec 兼容目标。候选、属性输入与物理文件系统适配边界写入[兼容说明](COMPATIBILITY.md)，未把合法转义排除为自定义子集。 |
| 4. 可复现 README | [README](../README.md) 包含目标、工具版本、安装、CLI/API、预期输出及失败边界；输入为自编清单，不依赖维护者机器的路径。 |
| 5. 检查、构建、测试 CI | [Linux/Windows](https://github.com/2111950632/MoonPathspec/actions/runs/46256285408) 全流程成功；[固定 Git 双版本](https://github.com/2111950632/MoonPathspec/actions/runs/46256285470) 原生 Linux 对照成功。[CI 记录](../evidence/github-validation-0.2.2.json) |
| 6. 可运行示例 | [原生 MoonBit](../examples/api/main.mbt) 通过 `moon run examples/api --target js` / `--target wasm-gc` 运行并检查预期结果；另有 [13 个转义组合](../examples/escaped-pathspec/README.md)及 [CI 发布清单](../examples/ci-package/README.md)。 |
| 7. 核心路径测试 | 核心各后端 76 项、Node 50 项；固定 Git 每版本 444＋362 项对照，平台专属 not_run 单列；解压包公开 API 各 9 项。测试覆盖正常选择、magic/属性/转义组合、非法输入、资源限制、输入快照与实际 I/O 失败。 |
| 8. Mooncakes 发布 | [2111950632/moonpathspec@0.2.2](https://mooncakes.io/docs/2111950632/moonpathspec%400.2.2) 已发布，注册表构建成功；全新独立项目实际下载、两后端各 9 项公开 API 与原生示例成功，91 个归档文件逐字节一致。[发布证据](../evidence/mooncakes-validation-0.2.2.json) |
| 9. 开源与来源 | 根 [Apache-2.0 LICENSE](../LICENSE)，[THIRD_PARTY](../THIRD_PARTY.md)、[NOTICE](../NOTICE) 及原样上游 [MOONBIT_CORE_NOTICE](../MOONBIT_CORE_NOTICE) 随包保留。Git 为独立测试工具，不打包实现或可执行文件。 |

本轮修复了路径清单首文件名 U+FEFF 被丢弃、输出失败退出码不符、辅助请求脚本无界读取、官方预发布编译器版本误判，并增加真实回归；同时补充原生 API 示例、准确的 git_version 文档和上游通知核验。

以前初审要求的“完整兼容目标”和“字面特殊字符与通配混用案例”已落实到文档、实现与固定版本独立测试。有限测试不能证明所有可能的输入；发现合法语义差距仍作为缺陷处理。项目不宣称实现整个 Git CLI、任意非 UTF-8 文件名或文件系统发现。

复现入口：仓库根目录运行 `npm run verify`。注册表下载验证独立于本地解压验证，版本与实际源码提交在各证据文件中分开记录。已有申报书见[项目申报书](../项目申报书.md)，无需为本自查另行增加提交材料。
