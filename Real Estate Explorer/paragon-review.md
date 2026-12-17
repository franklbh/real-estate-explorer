# Paragon 5 实测 · 哪些房源会漏掉？

2026-12-16 · 大温 BC Residential · 在会员本人登录的界面中测试。下方记录保留当日的搜索范围和数字。[2026-12-17 的导入及核实结果](docs/verification.md)使用另外一批 330 套出售公寓。

**最有用的两招**　查朝向时，给没填方向的房源留一组。查空调时，分两次搜，再按 ML # 去重。在同一批 333 套 Richmond 公寓里，第一招能保留 199 套待查房源，第二招比两个条件一起勾多找出 58 套有空调线索的房源。

## 公寓朝向怎么查

**Search → Residential Attached → Features → BB - Directional Exp-Faces**。点 Features 旁边的放大镜可以看分类。在 Features 的输入框也可以直接输入代码，从下拉列表选中。

测试条件为 Richmond（VRI），Apartment/Condo（APTU），CAD 100 万以内，正好两卧，至少两卫，ML Listing。只选 A（Active），去掉默认勾选的 U（Active Under Contract，已有合约）。其他条件都相同。

| 想得到的清单 | Features 操作 | 实测套数 |
|---|---|---:|
| 所有符合基本条件的公寓 | 不加方向 | 333 |
| 只看标为南向的 | Must Have 1 or More 选 BB5 | 30 |
| 标为南或东南的 | Must Have 1 or More 选 BB5、BB6 | 54 |
| 标了八个方向之一的 | Must Have 1 or More 选 BB1 至 BB8 | 134 |
| **单列方向未知的** | **Must Not Have 选 BB1 至 BB8** | **199** |
| **南、东南或方向未知的** | **Must Not Have 选 BB1、BB2、BB3、BB4、BB7、BB8** | **253** |

方向代码依次是 1 东、2 北、3 东北、4 西北、5 南、6 东南、7 西南、8 西。公寓用 BB，独立屋后院用 AI。这里的 AI 是 Paragon 分类代码。

本次有 59.8% 的公寓没有命中任何 BB 方向。抽查 Full Realtor 1 Page 时，BB5 组的第 1、15、30 套都显示 Exposure 为 South。无方向组的第 1、100、199 套都为空白。此前猜测报表与筛选字段不一致，这次抽查没有发现这种现象。样本无法证明所有挂牌都一致，也无法证明客厅朝南。

如果客户偏好南向但也会考虑其他方向，先看 54 套，再看 199 套待查房源。保留 333 套基础清单，方便检查误填或有多个朝向的房源。

## 空调怎么查

同一批 333 套公寓。最容易踩坑的是 **Must Have 1 or More**。南和东南都在 BB 组里，一起选能扩大结果。以下两个空调选项分属 AX 和 AY，两次交换选择顺序，结果都只剩 121 套。

| 搜索方法 | 套数 |
|---|---:|
| AX1 · Features Included → Air Conditioning | 149 |
| AY1 · Amenities → Air Cond./Central | 151 |
| AX1、AY1 一起放入 Must Have 1 or More | 121 |
| Must Have 选 AX1，Must Not Have 选 AY1 | 28 |
| Must Have 选 AY1，Must Not Have 选 AX1 | 30 |
| 任一空调标签出现，按以上结果计算 | **179** |
| AQ4 · Geothermal 或 AQ5 · Heat Pump | 148 |
| 有 AQ4 或 AQ5，同时排除 AX1 和 AY1 | **7** |

**不需要导出也能避免重复。** 第一轮查 AX1，得到 149 套。第二轮 Must Have 选 AY1，Must Not Have 选 AX1，补上 30 套。第三轮 Must Have 1 or More 选 AQ4、AQ5，Must Not Have 选 AX1、AY1，另有 7 套需要问清楚能否制冷。标签只提供线索，公共区域有空调不一定代表 Unit 内有空调。

## 海景怎么查

同一批公寓，先清除其他 Features。每次单独查一条线索，除非明确要找交集。

| 搜索入口 | 套数 |
|---|---:|
| Features → BI - View - Realtor.ca → BI4 Ocean | 2 |
| 同组 BI8 Water | 15 |
| Must Have 1 or More 同时选 BI4 和 BI8 | 17 |
| Advanced Criteria → Word Search → View - Specify → Add，输入 ocean | 1 |
| 上述文字条件和 BI4 Ocean 同时生效 | 0 |

Ocean 标签命中的两套和文字命中的一套没有重合。文字那套是否在 Water 的 15 套中没有验证。Water 可能是河景或湖景。还要看从客厅、阳台还是公共天台能看到水。Word Search 的字段列表中没有看到 Public Remarks，搜索页 Customize → Fields 可以找到这个独立条件。

## White Rock 独立屋与学区

**Search → Residential Detached**。选 A（Active）、ML Listing、White Rock（Sub-Area F54）、House/Single Family、CAD 300 万以内。这里把“东西向”按后院朝东或朝西处理。

- 共有 **94 套**。在 Features → AI - Directional Exp Rear Yard 中，Must Have 1 or More 选 AI1 和 AI8 命中 **8 套**。八个方向一起选命中 39 套，因此有 **55 套**无法通过该组方向标签判断。
- 这 8 套还没有核实 Semiahmoo 学区。搜索字段中看到了 Dist to School/School Bus。地图有校址、Polygon、Radius 和区域边界，所查图层没有看到 School Catchment。距离近不代表属于该校。
- 可以用 [Surrey 公开的 Secondary School 边界](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/159)辅助初筛。先确认适用学年及 White Rock 覆盖范围，再按 [Semiahmoo 学校说明](https://www.surreyschools.ca/semiahmoo/admissions) 用 School Locator 核实具体地址。
- **法院出售**可从 AB4 Court Ordered Sale 找候选。[BCFSA](https://www.bcfsa.ca/industry-resources/real-estate-professional-resources/knowledge-base/practice-resources/listing-information-checklist)也把离婚列为法院下令出售的原因之一。要另行确认是否为 Foreclosure。
- **私人码头**可查 AO12 Marina Nearby、AO22 Waterfront Property 及 Public Remarks。未在本次查看的住宅 Features 中找到专门确认私人码头的选项。临水、靠近游艇会和自带码头是三件不同的事。

## Rental 要分开处理

**Search → Rental → Rental Status → Available**。Richmond 共 86 套，加 Apartment/Condo 后为 **46 套**。只统计这个 MLS 搜索范围内的挂牌。可选 Date Available、短租、宠物、押金、卧室和卫生间等条件。

本次 Rental 结果表的 Feature Categories 中只看到 Features Included、Fuel/Heating、Outdoor Area、View - Realtor.ca 四组，没有看到 BB 或 AI。**同一个代码在不同类别可能有不同含义**。例如 AX8 在 Rental 里是 Furnished，在 Residential Attached 里是 Disposal - Waste。导入时要一起保留房源类别和完整字段名。

## 哪些信息可以批量查看

| 入口 | 本次确认 | 还没有验证 |
|---|---|---|
| Residential Attached 结果表 → Customize → Fields → Group 选 Listing | ML #、Address、Public Remarks、View、View - Specify、Floorplan URL、Floor Plans Count、Associated Document Count、Picture Count 等 | 每列实际有多少套填了，链接能否在 Paragon 外使用 |
| 同一窗口 → Feature Categories 或 Features | 可选整个 BB、AI、AX、AY、AQ、BI 组，也可选 BB5 等单项 | 自定义列写入 CSV 后的内容和编码，本次没有保存设置 |
| 结果表 → Export → Export to CSV | 公寓 17 套和 Rental 46 套两次都看见 All Listings、数量和 Spreadsheet 模板选择 | 两次都点了 Cancel。未生成文件，未验证最大导出量或外部工具使用许可 |
| 公寓 → Actions → My Condo Plans | 一个样本直接定位到 Unit，有 Free View、Free Download。展开的筛选器只看到价格、面积、卧室和卫生间 | 未下载图纸，未测试整体覆盖率。[使用条款](https://www.mycondoplans.ca/terms)允许个人下载自用，复制、修改、发布或再分发另有书面许可要求 |
| 独立屋 → Actions → AUTOPROP | 一个样本直接定位到地块，显示卫星图、地块轮廓、Zoning 和报告入口 | 未生成报告，未验证评估值能否批量读取 |
| Actions → Associated Docs | 两类出售房源都看到了入口 | 未打开附件。数量大于零不能证明内有户型图或北向 |

**12 月 17 日补充。** 在出售公寓的 Spreadsheet 字段选择器中核对了 `Floorplan URL`（`URL 3`）、`Floor Plans Count`（`FlrPlnCt`）、`Associated Document Count`（`Assoc Doc`）、`Picture Count`（`PicCount`）。在 Custom Export 可选字段中也找到了 393 Floorplan URL、399 Associated Document Count、446 Floor Plans Count。这些编号用于在列表中查找字段。本次没有修改模板，只有 `PicCount` 在新下载的普通 CSV 里验证过实际数值。详见[导入步骤](extension-guide.md#同时导入地址和特殊条件)。

## 估值与挂牌价

会员界面里的独立屋和公寓搜索字段都能看到 Price、Gross Taxes、P.I.D.#，公寓结果表也有 List Price。所查字段里未看到可以直接按挂牌价相对评估价的百分比筛选的选项。SP/LP 和 SP/OLP 比较的是成交价与挂牌价。

在 **Tax → British Columbia** 输入此前一个 White Rock 样本的 PropertyID，匹配到一条记录。**Reports → Custom Views** 下的 ML - Tax Report Short View 和 ML - Detailed Tax Report 都显示 Actual Totals。这个样本的 Land 加 Improvement 等于 Actual Total。页面另列了 Tax Year 和 Gross Taxes，Tax Year 本身不足以证明估值的基准日。

PropertyID 输入提示允许用逗号分开多个值。当前 Tax Spreadsheet 的字段选择器里没有看到 Actual Total，也没有看到和住宅结果表一样的 CSV 导出入口。未实测多套匹配、跨年度准确性和批量使用许可。客户说“低于估值 15%”时，要先明确比较基准是哪个评估年的 BC Assessment，还是当前市场估价。

12 月 16 日这批 333 套的方向与空调是分开统计的，未计算二者都满足的套数。当日的搜索测试未联系客户、保存查询、修改报表或导出数据。普通搜索可能出现在 Paragon 自动维护的最近查询记录中。以上数字只代表这次查询的样本。
