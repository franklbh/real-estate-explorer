# Real Estate Explorer

给大温 Realtor 的单人本地筛选工具。先在 Paragon 选地区、预算和房型，再对这批房源做细筛。Web App 和 Chrome 侧边栏共用这台电脑同一个 Chrome Profile 里的本地记录。

## 先试用

在 Mac 双击 [启动 Real Estate Explorer.command](<启动 Real Estate Explorer.command>)，或打开已经运行的 [本地网页](http://127.0.0.1:4173/)。启动器打开的 Terminal 窗口用于维持服务，按 Control + C 停止。启动器首次构建需要 Node.js 和 npm。

1. 默认看到 27 套虚构房源中的 Richmond 候选。点「待核实」打开一套，查看证据，试试「确认符合」和撤销。配图仅用于示意。
2. 点「快捷搜索」换到 White Rock 学区房。在 Chat 输入「预算和学区不变，加上 South Surrey」，再点「比较」，查看因此新增的房源。换一单需求请点 Agent 旁的 + 清空上一轮条件。
3. 试「Burnaby 开发潜力」，查看房源详情里的「学区与土地」。窄屏和侧边栏可点「Agent」展开对话。
4. 点右上「导入房源」，选择 CSV 或粘贴含表头的表格。先核对编号、范围和跳过行数。替换整批数据会清空旧批次的核实记录、收藏和历史。追加时同一 ML # 保留原记录。
5. 评估表可通过「本地批次 → 补充 BC Assessment」单独匹配。点击爱心保存房源。「导出」会导出当前分组的完整 CSV，含内部核实备注，分享前请检查。

**Chrome Extension**　打开 Chrome 的 `chrome://extensions`，开启开发者模式，加载已解压的 [extension](extension/) 文件夹。首次安装需由本人操作。详见 [安装、表格示例和读取范围](extension-guide.md)。

## 功能与证据

| 需求 | 本地处理方式 | 需要 Realtor 判断的地方 |
| --- | --- | --- |
| P0 · Condo 朝向 | 结合 Exposure、Remarks 和已核实的 Floor Plan。单一 Exposure 符合时标明来源。 | 点「测客厅朝向」，在本机图片上标出北向和主窗向外的方向。没有北向时保留 Unknown。 |
| P0 · School Catchment | 用经纬度匹配 Surrey 中小学边界，含部分 White Rock。White Rock 和部分 South Surrey 也可按门牌定位。 | 按学年和完整地址用 School Locator 复核。其他地区可点详情中的核实链接。 |
| P0 · A/C | 合并 AX1、AY1、供暖和 Remarks 线索。 | Heat pump、Geothermal、大堂空调和允许加装都不能单独确认户内制冷。 |
| P1 · 低于评估价 | 输入或导入年份和评估总额。用挂牌价与 BC Assessment 原金额计算差幅，等于 15% 也达标。 | 核实同一物业、Unit 和评估年。评估价不等同于市价。 |
| P1 · 独立屋后院 | 查 Rear Yard 和 Remarks。支持对地块图手动标北向和后院方向。 | 特殊形状的地块需先确认后院位置。 |
| P1 · 海景、法拍、私人码头 | 结合挂牌标签和原文。明确描述和间接线索分组显示。 | Water、Court Ordered Sale、Marina Nearby 分别不足以证明海景、Foreclosure 或私人码头。 |
| P2 · Zoning 与开发潜力 | Surrey、Burnaby、Vancouver 离线分区，Burnaby OCP 规划用途和 R1 面积初筛。 | 需复核地块界线、FTNA、法规和审批。初筛结果不承诺可建户数或可分地。 |

Burnaby R1 初筛参考[市府 2026 年 7 月指南](https://www.burnaby.ca/sites/default/files/acquiadam/2026-10/R1-Small-Scale-Multi-Unit-Housing-Summary-Guide.pdf)。面积最多 280 m² 参考 3 户，大于 280 m² 参考 4 户，至少 281 m² 且全部或部分位于 FTNA 时再查 6 户。面积接近临界值需按测量图核实。请在 [BurnabyMap](https://gis.burnaby.ca/burnabymap/index.html) 查看 Frequent Transit Network Areas，再在「核实资料」记录。地图来源、精度和更新时间见 [地图说明](geo-guide.md)。

## 数据边界

- 本版的 Chat 使用本地中英文规则提取筛选条件。看不懂的条件可能被忽略，请以可编辑 Filters 为准。房卫数按下限处理。偏好影响推荐排序。系统没有接入云端模型或实时 MLS 数据源。
- 侧边栏由用户点击触发，仅读取页面当前已呈现的结果行，含未勾选行。它不自动翻页、不下载附件、不自动登录。需核实 MLS 与第三方资料许可。跨页搜索、扩大地区或上调预算后，需要补充缺少的房源。
- 真实 MLS 结果需另行验证。本地测试使用模拟表格和独立测试浏览器。挂牌状态不实时刷新，未提供状态时请先在 Paragon 选 Active 或 Rental Available。
- 服务器仅监听 127.0.0.1。当前批次、最近 25 次条件、人工核实与收藏保存在浏览器 IndexedDB。图纸在本机读取，原图不会保存。点顶部的数据按钮可清除本地记录。请勿导入客户身份、账号密码和私密备注。
- [示例照片来源](public/photos/credits.txt) · [市府地图来源与许可](public/geo/credits.txt) · [产品需求](discovery.md) · [早期 Paragon 实测](paragon-review.md)

## 本地开发

建议使用 Node.js 22.12+ 或 24+。在本文件夹执行以下命令。

```sh
npm ci
npm run dev
```

生产预览使用 `npm run build` 后接 `npm start`。两种运行方式共用端口 4173，同一时间只开一个。修改源代码后请重新构建生产预览。

- `npm test` 检查匹配规则、GIS、CSV、估值匹配、朝向和多轮搜索。
- 本机服务运行时，`npm run test:ui` 使用安装的 Chrome 运行全新测试窗口。
- `npm run test:extension` 加载未打包的扩展，使用拦截到本地的模拟表格测试读取、侧边栏和双向同步。运行前可用 `npx playwright install chromium` 准备 Chromium，或通过 `REE_CHROMIUM` 指定兼容的 Chrome for Testing 可执行文件。此测试不操作个人浏览器，也不测试真实 Paragon 授权。
