# 项目交接记录

更新时间：2026-08-11 18:30（Asia/Shanghai）

## 已完成的内容

- 项目当前本地版本已推进到 V2.6.20 方向：固定导出列由 A～M 调整为 A～L，移除“引导支付金额”列，UV 改为 L 列；相关改动已落在 `shared/data-model.js`、`preview.js`、`manifest.json` 和文档中。
- 已实现“上传模板后重置 Excel 预览行选择”：只选中成功匹配的当前页面行，取消未匹配行的旧选择，并在后续模板顺序、授权快照和复选框状态中使用重置结果。
- 已补充对应单元测试和源码级回归断言；计划文档见 `docs/superpowers/plans/2026-08-10-template-upload-selection-reset.md`。
- 已生成本地构建产物 `outputs/sycm-decoration-exporter-v2.6.23-template-selection-reset.zip` 及同名解压目录。
- JavaScript 语法检查通过：`background.js`、`content.js`、`preview.js`、`xlsx-export.js` 未发现语法错误。

## 当前问题

- `node tests/run-tests.cjs` 当前失败，位置为 `tests/run-tests.cjs:778`：实际表头已是 A～L，但测试仍期待“引导支付金额”列，导致期望 13 列、实际 12 列。需要先确认 A～L 列调整是否为最终产品口径，再同步测试和剩余文档。
- `git diff --check` 当前发现 `功能与使用指南.md:3` 存在尾随空白；此外仓库仍有多处未提交修改、4 个旧 ZIP 删除状态和多个 BaiduSync 冲突副本，均未在本次复盘中处理。
- `docs/superpowers/plans/2026-08-07-tools-1to1-preview-cookie-migration.md` 仍未完成：tools 兼容读取、页面桥接、Cookie 兼容、预览共享快照和 Excel 同源导出尚未闭环。
- 尚未完成真实“7.11 冠美”页面上的端到端验证，尤其是页面预览、模板上传、Excel 预览和最终导出的一致性。

## 下一步计划

1. 先确认并锁定 A～L 还是 A～M 的产品列契约；若 A～L 正确，更新 `tests/run-tests.cjs` 及所有残留的 A～M/引导支付金额说明，再重新跑完整测试和 `git diff --check`。
2. 按 2026-08-07 tools 迁移计划实现兼容层、页面注入/消息桥接和 Cookie 兼容路径，补齐异常 JSON、Cookie API 不可用及超时测试。
3. 让页面预览、Excel 预览、模板和最终导出继续消费同一份动态 page snapshot，并增加 `snapshotId`、行数和关键指标一致性断言。
4. 在真实“7.11 冠美”页面完成一次只读审计和一次授权的端到端回归；确认无误后再讨论提交、发布或清理历史 ZIP/冲突文件。

## 注意事项

- 未经用户明确确认，不推送 GitHub、不覆盖远端内容、不清理旧 ZIP 或冲突副本。
- 保持页面结构、官方指标归属、轮播触点策略、零值/缺失值规则和模板稳定 ID 匹配规则不变；不要把“接口存在但无数据”伪造成真实 0，除非已确认当前产品契约就是统一补 0。
- 浏览器审计仅限用户已打开的外部淘宝店铺页，遵守 `docs/browser-readonly-audit.md` 的只读边界；不读取 Cookie、令牌或会话存储，也不跨 origin 读取扩展预览页 DOM。
- 当前工作区的改动与冲突文件可能属于用户正在进行的工作，后续操作前先区分“待保留”与“可清理”范围。
