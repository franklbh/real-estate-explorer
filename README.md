# Real Estate Explorer

**给大温 Realtor 用的本地房源筛选工具。** 在 Paragon 找出一批在售或出租的房源，导入后，用中文或英文告诉 Agent 客户的要求。先看哪些房源符合，再看剩下的每套还差哪一项资料、值得去哪儿查。

[快速启动](#快速启动) · [详细使用手册](Real%20Estate%20Explorer/README.md) · [从 Paragon 导入](Real%20Estate%20Explorer/README.md#从-paragon-导入) · [Chrome 侧边栏](Real%20Estate%20Explorer/extension-guide.md) · [地图覆盖范围](Real%20Estate%20Explorer/geo-guide.md)

> 客户想在 Richmond 买一套 100 万以内的两房公寓。客厅要朝南或东南，屋里还要有空调。

有的挂牌只在 Exposure 填了 South，有的在 Public Remarks 写了客厅朝向。还有的只写了 Heat Pump，需要确认这套 Unit 能不能制冷。Real Estate Explorer 把这些信息放在同一套房的「匹配依据」里，方便你决定先查哪几套。

![Real Estate Explorer 示例界面，左侧是 Agent 和筛选条件，右侧是 Richmond 的 11 套候选](Real%20Estate%20Explorer/docs/workspace.png)

*上图来自内置 Demo。27 套虚构房源中，6 套已符合，5 套待核实。地址和配图仅供体验。*

## 快速启动

### Mac 上直接用 Chrome 插件

**只需要 Chrome 116 或更新版本，以及维护者发来的 `Real Estate Explorer - Mac.zip`。** 无需 GitHub 账号、Terminal、Node.js 或本地服务。插件尚未上架 Chrome Web Store，首次安装要打开 Chrome 的开发者模式。

1. 双击 ZIP 解压。打开 `Mac 安装指南.html`，把旁边的 **Real Estate Explorer** 文件夹移到「文稿」（Documents）。装好后保留在原处。
2. 用平时登录 Paragon 的 Chrome 打开 `chrome://extensions`，开启「开发者模式」（Developer mode），点「加载已解压的扩展程序」（Load unpacked）。选刚放进「文稿」的文件夹，里面应有 `manifest.json` 和 `panel.html`。
3. 点 Chrome 右上角的拼图，固定 Real Estate Explorer。以后点紫色小房子就能用。第一次可以点「打开大窗口」体验 27 套示例房源。
4. 用自己的房源时，在 Paragon 结果页点紫色小房子 → **Analyze Results**。核对套数、地址和 ML # 后再导入。这个按钮只看当前页已加载的行，**包含未勾选的房源**。要查全部结果，请导出 CSV，再点「打开大窗口 → 导入房源」。

更新时保留插件，用新版文件夹原名原位替换，再到 `chrome://extensions` 点「重新加载」。[详细安装、更新和旧版数据说明](Real%20Estate%20Explorer/extension-guide.md#安装与打开)

<details>
<summary><strong>开发者使用 GitHub 源码打包，或单独运行网页版</strong></summary>

GitHub「Code → Download ZIP」提供源码，需要先构建才能安装。准备 [Node.js](https://nodejs.org/) 24 LTS 或 22.12 以上的兼容版本和 npm。使用 Git 时依次执行以下命令。已经解压源码时，在含 `package.json` 的 `Real Estate Explorer` 文件夹从 `npm ci` 开始。

```sh
git clone https://github.com/franklbh/real-estate-explorer.git
cd "real-estate-explorer/Real Estate Explorer"
npm ci
npm run build:extension
```

把 `release/Real Estate Explorer - Mac.zip` 发给使用者。自己测试可直接加载 `release/Real Estate Explorer/`。源码目录 `extension/` 缺少构建后的页面，无法直接加载。

只想运行网页版时，在 `npm ci` 后运行 `npm run build` 和 `npm start`，或在 Mac 双击[网页版启动器](Real%20Estate%20Explorer/启动%20Real%20Estate%20Explorer.command)。保留 Terminal，打开[本地网页](http://127.0.0.1:4173/)。结束时按 `Control + C`。[开发与测试说明](Real%20Estate%20Explorer/README.md#本地开发与测试)

</details>

## 第一次打开，先试这三件事

| 想知道什么 | 在大窗口怎么做 | 在原始 Demo 里会看到什么 |
| --- | --- | --- |
| 为什么这套还需要查？ | 选「快捷搜索 → Richmond 公寓」，切到「待核实」，打开推荐排序第一套 `1108 · 3711 Harbour Way` | Exposure 是南向，只有 Heat Pump 线索。需要确认户内制冷。 |
| 哪些房源刚好超预算？ | 选「新搜索」，输入下方的白石需求，再问「其他的房子呢？」 | 4 套白石独立屋中，2 套需要查建造年份，另外 2 套超预算。点「筛选明细」可逐套看。 |
| 哪些房子的挂牌价低于估值 15%？ | 点「核实工具 → 估值」，范围改成「整批」，输入 `15`，评估年选「按每套资料」 | 27 套里有 17 套能比较，14 套达标。试算不会改动刚才的搜索。 |

可以复制这段白石需求发给 Agent。

> 帮我找一套在白石的独立屋，预算是两百五十万以内，要求 Semiahmoo 学区，房子必须是在一九九零年到二零一零年之间建成的。

接着发「预算改成 270 万，其他条件不变」，点「比较」。候选从 2 套增加到 3 套，能看到具体加进来的是哪一套。详见 [White Rock 操作示例](Real%20Estate%20Explorer/README.md#跟着做一次白石搜索)。

**已经导入过自己的房源？** 「快捷搜索」只换条件，会继续筛你当前这批房源。想重新体验原始 Demo，可以另开一个浏览器 Profile，避免清掉现有工作。

## 日常能帮你做什么

| 客户的要求 | Explorer 能帮到哪一步 | Realtor 最后要查什么 |
| --- | --- | --- |
| 价格、地区、房型、几房几卫、面积、年份 | 组合多个条件，区分出售和出租，支持范围和精确房数 | 核对挂牌状态、CAD 总价或月租、室内面积和建造年份 |
| Condo 客厅朝南，或独立屋后院朝东 | 在本机图片里把疑似图纸排在前面，按你标出的北向和窗户或后院位置计算方向，对照 Exposure 和公开描述 | 核对同一套 Unit 的 Floor Plan 或地块图，确认北向 |
| 在指定学校的 Catchment | 匹配已核实的学校。White Rock 和 Surrey 可按门牌批量查本地中小学地图，核对坐标冲突 | 按完整地址和学年查 School Locator，尤其是边界附近 |
| 必须有户内 A/C | 汇总设备、设施、供暖和公开描述，找出值得跟进的 Heat Pump、Geothermal 等线索 | 确认 Unit 已安装且能制冷，区分大堂空调和预留线路 |
| 挂牌价至少低于 BC Assessment 15% | 列出待查的 PID，按 ML # 或 PID 补充评估表，计算差额、差幅和达标价格上限 | 确认同一物业、评估总额和年份 |
| 海景、私人码头、Foreclosure | 查挂牌标签和原文，把明确描述和间接线索分开 | 核实景观、码头使用权、交易文件与出售性质 |
| Burnaby 独立屋有开发潜力 | 查看 Zoning、OCP 和 R1 地块面积提示 | 查地界、交通区、现行条例与市府审批条件 |
| 客户改了预算或地区 | 调整现有条件，比较新增、退出和状态变化，保存收藏并导出 CSV | 若新范围超出原始搜索，回 Paragon 补齐房源 |

可以在导入的批次里筛 Richmond、White Rock、Surrey、Burnaby、Vancouver、North Vancouver、West Vancouver、Delta、Tsawwassen、Langley、Coquitlam 等地区。**本地学区图只覆盖部分区域。** [地图说明](Real%20Estate%20Explorer/geo-guide.md) 列出各地覆盖范围、数据日期和官方查询入口。

## 怎样用自己的 Paragon 房源

**先在 Paragon 粗筛，再在本地细查。** 例如先选 Active、Richmond、Apartment/Condo 和预算。很多挂牌的 Exposure 或设备栏会留空，太早要求这些字段有值，可能漏掉在公开描述里写明条件的房子。

| 你手头有什么 | 建议的入口 |
| --- | --- |
| 同一批公寓出售结果，有个人 Custom Export 模板 | 同时导入普通 Spreadsheet CSV 和 Custom Export 下载原件。前者保留完整地址和 Unit，后者补朝向、设备和公开原文。[双文件步骤](Real%20Estate%20Explorer/README.md#从-paragon-导入) |
| 只有一个表格，或想先练手 | 在「导入房源」选 UTF-8 CSV、TSV，或连表头一起粘贴。[复制 4 套练习数据](Real%20Estate%20Explorer/README.md#用四套房练习导入) |
| 正在 Chrome 查看 Paragon | 在[插件侧边栏](Real%20Estate%20Explorer/extension-guide.md)点 Analyze Results 预览已加载的行。包括未勾选行，跨页结果要另行补齐。 |
| 已经有评估总额和年份 | 在「本地批次 → 补充 BC Assessment」匹配到现有房源。[评估表示例](Real%20Estate%20Explorer/README.md#估值和评估表) |

导入前核对总套数、首末 ML #、跳过行和「核对字段」的覆盖情况。导入后，把客户要求发给 Agent 或点「筛选」，再核对左侧条件。

- **全部候选 = 已符合 + 待核实**。推荐排序先显示已符合，再优先列出已有部分证据的候选。
- **暂无资料** 可以单独点开。没有足够线索时，仍然能找回这些房源。
- **不符合** 包含已知违反必需条件的房源。打开「筛选明细」可按原因检查。
- **已符合** 表示按现有资料满足条件。例如仅有 Exposure 也能入选，详情会标明尚未交叉验证。重要条件建议在安排看房前复核。

## 几百套房，先查哪几套

点「房源结果」下面的 **[待查清单](Real%20Estate%20Explorer/README.md#待查清单)**。它会把只差一项、有线索的房源排在前面。例如，在原始 Richmond Demo 里，有 2 套只差户内 A/C，另有 2 套只差朝向。点对应按钮就能逐套核对，改完再关掉详情，清单自动更新。

确认符合的先看。查完一轮后，再按图纸链接、来源冲突或暂无资料排查其余房源。点「导出清单」可以保存当前范围里所有待查项、判断依据与资料数量。只有照片数量时，仍需查看获准使用的原图。

## 使用范围和数据安全

- Agent 在本机按中英文规则理解要求。请核对「筛选条件」。目前没有接入云端模型或实时 MLS，不会替你登录、翻页、读取附件或自动向客户发送结果。
- 搜索、调整和比较都基于当前批次。导入后挂牌价格和状态不会自动更新。已用一批真实 Residential Attached 出售公寓验证双文件导入和本地筛选。其他报表、出租和独立屋请先用少量记录核对。
- 插件侧边栏和「打开大窗口」共用同一 Chrome Profile 下的本地记录。单独运行的网页版有自己的存储。旧网页版的房源请用原始文件重新导入，收藏、历史和核实记录不会自动迁移。
- 使用前请确认有权导出、保存和处理这些资料。只导入需要的字段。请勿把真实房源表、登录信息、客户资料或内部备注提交到 GitHub。
- 「导出」含当前分组的核实摘要和内部备注，分享前请先检查。另行保留原始文件。替换批次或清除本地数据会删除原批次相关记录。

## 继续阅读

| 文档 | 适合什么时候看 |
| --- | --- |
| [完整操作手册](Real%20Estate%20Explorer/README.md) | 从 7 组 Demo、Agent 追问到人工核实、收藏和导出 |
| [Paragon 与 Extension 指南](Real%20Estate%20Explorer/extension-guide.md) | 在 Mac 安装、更新插件，检查字段、文件配对和表格读取限制 |
| [地图与测向指南](Real%20Estate%20Explorer/geo-guide.md) | 查 School Locator、市府规划、门牌覆盖和图纸测向方法 |
| [数据来源与自动化评估](Real%20Estate%20Explorer/docs/verification.md) | 查哪些步骤已验证、哪些要手动核实，以及付费数据的选项 |
| [常见问题](Real%20Estate%20Explorer/README.md#常见问题) | 打不开网页、数据不见了、导入数不对、结果太少 |
| [本地开发与测试](Real%20Estate%20Explorer/README.md#本地开发与测试) | 运行开发服务、测试规则、Web App 和 Extension |
