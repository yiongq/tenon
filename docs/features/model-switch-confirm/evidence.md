# 切换公网模型前确认历史去向 · 核实依据

无新增厂商事实。以下是既有探针结论和仓库内核对结果，原始材料不入库。

### E1 · 菜单读取和选择生效之间可以建立历史

基线 `8cc87577`。渲染端 `apps/desktop/src/renderer/src/lib/data-flow.ts` 的 `confirmHostFor` 遇到空历史端点不问。`packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn` 排在首发预建之后，原先直接记选择。`apps/desktop/src/main/run-assembly.ts` 的 `createRunConnector` 在下轮解析时信任显式选择。

什么时候重核：修改首发排队、端点来源、显式选择或默认值解析顺序时。

### P1 · 首发预建期间切公网

判据：如果菜单没问且恢复后新主机收到首轮文本，就须在选择生效前复核端点。

实际结果：既有模拟探针观察到次轮请求带有首轮文本。探针使用的任务形态限制了本机模型选项，回归用例改在界面允许的对话形态暂停第一次装配，记录请求主机和正文。修复后结果待运行验收 1。

### P2 · 专用目录预存链接

判据：如果链接目标被当作专用目录，就须在首次选用和回落前核对原路径各级及解析结果。

实际结果：既有探针观察到目标目录被标为专用。`packages/kernel/src/loop/mailbox.ts` 的 `dedicatedWorkspace` 原先接受了 `acceptedFolder` 返回的其他真实位置。修复后结果待运行 02 验收 32 的回归用例。
