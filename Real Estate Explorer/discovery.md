# Real Estate Explorer · 需求笔记

> 这份文件记录开发前的讨论。当前可用功能、验证范围与启动方法见 [使用说明](README.md)。

2026-12-16 · 访谈记录，功能范围还在讨论中

第一版是给爸爸个人使用的工具。他是大温地区的 Realtor，也是唯一直接使用 Agent 的人。客户向 Realtor 提出需求，由 Realtor 操作搜索、核实证据、挑选 Shortlist，并决定哪些房源推荐给客户。第一版不做客户登录、客户聊天或自动发送结果。以后如做 SaaS，目标用户仍是 Realtor。

最常见的任务是按客户条件尽量找全当下符合要求的房源。其次是客户已经看中一套，请 Realtor 核实细节。

## 已确定的产品形态 · 独立网页 + Chrome Extension

**第一版 · Semi-Automated**　Realtor 可以先在 Paragon 用地区、预算、房型等基础条件找出一批候选，再点 Chrome Extension 的 **Analyze Results**，由 Agent 处理复杂条件。独立网页可以继续查看和调整这批结果。

**长期目标 · Fully Automated**　Realtor 直接在独立网页输入客户需求，Agent 负责获取房源和分析，无需先打开 Paragon。保留侧边栏，方便在 Paragon 工作时使用。

以上是产品方向。能否从 Paragon 一次取得全部结果、能否直接查询挂牌，以及各字段的使用范围，仍待验证。具体步骤见[第一版行动计划](mvp-plan.md)。

| 入口 | 适合做的事 |
| --- | --- |
| 独立网页 | 第一版接续这批结果，编辑 Filters、比较候选、试改条件。长期支持直接发起全新搜索。 |
| Paragon 侧边栏 | 对当前房源或这批搜索结果提问，查看哪些条件缺证据，记录人工核实结果。 |

**接着上次的工作**　两个入口共用同一次 Search 的条件、候选清单和核实记录。例如在 Paragon 看完某套 Condo 的 Floor Plan，确认客厅朝南。回到网页后，同一条挂牌应显示“客厅朝南 · Realtor 已核实”，无需再次输入。换到另一套 Unit 时不沿用这条结论。

**显示搜索范围**　如果 Agent 只拿到 Paragon 当前选中的 20 套，就标明“仅分析选中的 20 套”。若修改预算或扩大区域超出了这批数据的范围，需要重新找房源。缺少新数据时，不能把“这批里没有”说成“市场上没有”。

## 已确认的工作流程

1. **第一轮找房**　Realtor 收到条件后，先把当前搜索范围内能找到的候选尽量查一遍。匹配的房源可能很少。先展示找到的几套，后台继续核实其余候选，不能因凑够推荐数量就停止。
2. **带看和反馈**　Realtor 与客户决定看哪些房子。客户有心仪的房子就可以考虑下 Offer。具体看几套不影响搜索逻辑。
3. **按需再找**　如果没有看中的，Realtor 和客户讨论是否更新条件。只有决定修改时，才按新条件再查。

**第一版建议**　保留上一轮 Filters 和结果，方便 Realtor 接着改。试改一个条件时，保留原搜索，优先展示因此多出的房源。把调整条件后才入选的房源与期间新挂牌的房源分开标注。定期提醒、带看安排和 Offer 流程可以后续再评估。

例如，原条件是 White Rock 独立屋、挂牌价不超过 300 万、Semiahmoo Secondary 学区。Realtor 可以问“预算和学区不变，加上 South Surrey 能多看哪几套？”新增候选仍要核实学区，缺少证据的继续列为待核实。

## 已确定的输入方式 · Chat + Filter Panel

Realtor 在 Chat 里描述需求，或粘贴客户的原话。Agent 将需求整理成可编辑的 Filters。Realtor 可以直接改某一项，也可以继续用 Chat 调整。两种操作更新同一组条件。遇到歧义，Agent 向 Realtor 提问。

例如，Realtor 输入“Richmond 两房，100 万以内，客厅朝南，有空调”，手动把预算改成 110 万，再说“东南也可以”。最终预算仍是 110 万，客厅朝向变为南或东南，其他条件保持不变。

## 目前怎么查

| 客户想知道什么 | Realtor 目前怎么查 | 哪一步费时间 |
| --- | --- | --- |
| 独立屋朝向 | 通常看后院。用 AUTOPROP 看地块形状、边界和前后院，点进去还能看评估价。 | 一套一套打开地图，拐角或不规则地块还得辨认哪边是后院。 |
| Condo 朝向 | 通常看客厅等主要生活空间。先查 My Condo Plans 的户型和地图，再翻 Listing Photos 和 Associated Documents 里的 Floor Plan。 | 部分新楼和老楼缺图。有图也可能没有指北针。按这位 Realtor 的估计，约七至八成 Condo 的 Exposure 为空，填了也可能有误。 |
| School Catchment | 这位 Realtor 现在从 Paragon 切到 School Locator，按地址查学校。 | 靠近边界时尤其需要核对门牌号。 |

南和东南是常见偏好。客户只说“朝南”时，Agent 先按南向筛选，由 Realtor 决定是否接受东南。Realtor 也可以修改独立屋看后院、Condo 看客厅的默认理解。

## 可能漏掉哪些房源

以下是筛选思路，例子均为模拟。先用地区、预算和房型圈定范围。如果先要求 Exposure 或 View 必须有值，后面再看 Remarks 也找不回被删掉的房源。

| 需求 | 值得找的线索 | 还要分清什么 |
| --- | --- | --- |
| Condo 有空调 | A/C、air conditioning、heat pump、geothermal、cooling | 这套 Unit 能不能制冷？写了设备名、允许加装或只有大堂有冷气，都不足以确认。 |
| 海景 | ocean、water、oceanfront、partial ocean view | 从客厅、阳台还是公共天台能看到？是海、湖还是河？客户接受局部海景吗？ |
| 独立屋有码头 | private dock、moorage、shared dock | 是自家可用、共用，还是只写了附近有码头？ |
| 法拍房 | foreclosure、court ordered sale、subject to court approval | 先标出原文，再核实交易性质。单独出现 court order 不足以下结论。 |

## 已确定的体验 · 边查边显示

采用方案 C。符合全部 Must-have 的房源一查到就显示。Agent 在后台继续查，陆续补充结果。部分条件符合、其余条件 Unknown 的房源也列出来，让 Realtor 能直接接手。不要因为缺资料就判定不符合。

### 已确定的 Condo 朝向规则

客户要求客厅朝南，Exposure 写着 South，找不到 Floor Plan 或图上缺少北向，且没有相反证据。只要其他 Must-have 也满足，就列入“已符合”，在房源旁直接标注 **Exposure · South ｜ 仅有 Exposure，客厅朝向未经交叉验证**。即使朝南是 Must-have，也按这条规则处理。若 Exposure 为空且没有其他依据，朝向仍为 Unknown。

### 建议的分组规则（待试用）

| 分组 | 判断和操作 |
| --- | --- |
| 已符合 | 每项 Must-have 都满足对应的筛选规则。单一来源的朝向按上面的规则标注。Preference 只影响排序。 |
| Agent 还在查 | 有资料还没查完。显示进度，不让 Realtor 重复查。 |
| 待人工核实 | 部分条件已满足，剩下的查不到或来源冲突。列出已知项、缺哪一项、查过的来源和建议下一步。 |
| 暂无资料 | 基础条件符合，额外要核实的项全部 Unknown。暂定默认折叠，保留数量和展开入口。 |
| 明确不符 | 至少一项 Must-have 有明确反证，保留原因，方便回看。 |

每套只计入一组。每个条件分别保留来源。建议允许 Realtor 单独确认、否定或撤销某一项，随即更新分组。后台新证据与人工记录冲突时，把两条都列出来让人复核。

访谈中的“先找到 5 套”是体验示例。实测的 199 套是没命中方向标签的房源，不能直接当作最后需要人工核实的数量。

## 现场验证与公开资料

- [Paragon 5 实测记录](paragon-review.md)列出了本账号的实际搜索入口、可选列和对照结果。333 套 Richmond 公寓里，199 套没有命中任何 BB 方向，约占 60%。这是一次特定查询，和访谈中的长期经验估计分开看。空调两栏同时勾选只得到 121 套，分开合并可得到 179 套有标签的候选。
- 在售和出租结果页都进入了 CSV 导出窗口，随后取消。公寓结果表里可以选择地址、Public Remarks、BB 朝向、View 和 Floorplan URL。还要验证实际文件中的值、图纸链接和使用许可。可参考 [Paragon 操作说明](https://help.paragonrels.com/P5/MLS_Paragon_Working_with_Listing_Results.htm)和 [GVR 字段说明](https://support.gvrealtors.ca/hc/en-us/articles/27492781959437--Paragon-Listings-FAQ)。
- [GVR 的 WebAPI 说明](https://member.gvrealtors.ca/en/newsletter/member-update-emails/transitioning-to-webapi-faq-for-vendors-and-developers.html)介绍了通过 Bridge 申请数据的方式。开发前要确认哪些数据允许给个人工具使用、保存和处理。测试可以先用模拟数据。
- Surrey 市政府提供 [Elementary](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/157) 和 [Secondary](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/159) 的边界数据，查询可取得 Semiahmoo 的多边形。地图可用于初筛，尚未核实适用学年及 White Rock 范围的准确性。[Semiahmoo 的入学说明](https://www.surreyschools.ca/semiahmoo/admissions)要求用 School Locator 确认地址。

## 让 Realtor 少做几步

产品定位是给 Realtor 日常使用的房地产 Agent。与通用工具有功能重叠也可以。选功能时，优先看能替 Realtor 省掉多少重复核实的步骤，以及会不会漏掉值得推荐的房子。

**建议的 Agent 流程（尚未实现）**

1. 把客户原话拆成 Must-have 和 Preference，允许 Realtor 单独改一项。例如“客厅必须朝南”和“最好朝南”会影响同一套房子的去留。
2. 按房型和条件选资料。查 Condo 客厅朝向时，先看 Exposure 和 Remarks，再从可用的 Floor Plan 核对 Unit、北向和客厅窗户。查独立屋则默认看后院。查学区时按学年和地址核对 School Locator。
3. 先展示有依据的结果，再继续查资料不全的候选。分开列出“还没查”和“查过但证据不足”。只把需要人判断的地方交给 Realtor，附上原始资料和具体疑点。自动读取哪些资料仍取决于数据权限和实际可用性。

**数据展示建议**　筛选低于评估价的房源时，每套都能看到当前挂牌价、估值来源及年份、差额和待核实项。重复导出和上传 CSV 会增加日常操作，先把 CSV 留作核对数据的备选方式。

**估值筛选**　暂以同一物业、同一评估年的 BC Assessment 总额为参照。要求至少低 15% 时，用当前挂牌价与评估总额的 85% 比较，包含刚好达标的情况。先用原金额比较，再对显示结果取整。评估额缺失、年份不明、单位不匹配或涉及多块地时，先列待核实。不要拿地税、上次成交价或原挂牌价当评估总额，也不能据此断言低于当前市价。详见 [Tax 实测](paragon-review.md#估值与挂牌价)。

## 下一次访谈

找一个最近真实发生的例子，不需要客户姓名或具体门牌。第一轮客户怎么提要求？带看后如果调整过条件，具体改了哪一条？用同一个例子核对第一轮有没有漏掉值得推荐的房子、第二轮哪些房子是调整后才符合的，以及两轮一共省了多少次手动核实。
