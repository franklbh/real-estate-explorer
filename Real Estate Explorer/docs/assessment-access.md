# BC Assessment 估值资料怎么补

2026-12-17 核对公开资料。适用场景是 Realtor 在本机为客户初筛出售房源。**先用已有权限的报告或评估表。** 只要有匹配的挂牌编号或 PID、评估总额和评估年，Explorer 就可以批量计算挂牌价低于估值多少。网页不会自动登录、向外部提交地址或购买资料。

## 已有 Paragon 权限时

1. 导入挂牌时尽量保留 `P.I.D.#`。点「本地批次 → 补充 BC Assessment」，展开「Paragon Tax 待查」。这里会从**整批**出售记录中挑出缺总额或评估年、能唯一匹配的九位 PID。前导零会保留，缺 PID、重复编号、已知多地块或资料冲突的房源要另查。
2. 如所属机构和数据提供方允许，选取少量编号在 Paragon **Tax → British Columbia → PropertyID** 复核。本地界面每组最多显示 10 个编号，便于对照。点击编号栏可全选本组，复制由你操作。查询数量请以会员页面实际提示为准。对照完整地址、Unit、PID、对应年度及地块数量。即使同一栋楼，不同 Unit 也可能有不同的评估总额。
3. 下载含本批次编号的模板。核对后填 `Actual Total` 和 `Assessment Year`，一套一行。未知金额留空。不要用 Gross Taxes、Tax Year、挂牌价或地价单项代填。[示例与匹配规则](../extension-guide.md#单独补充-bc-assessment)。
4. 导入评估表，先看预览里的 ML #、本批次地址、年份和金额。确认无误后点「应用 … 套评估」。再到「核实工具 → 估值」，选择同一评估年并填 `15`，看[可比较和达标套数](../README.md#估值和评估表)。已有完整评估的房源即使年份较早，也不会自动重查或覆盖。

[此前的会员页核对](../paragon-review.md#估值与挂牌价)在单套报告里看到了 Actual Totals，PropertyID 输入提示支持逗号分隔多个编号。多套查询上限、是否能导出包含明确评估年及总额的表，以及能否批量使用，仍需分别确认。这里只生成待查清单，贴回前要检查结果，不能按行号配对。

## 还有哪些数据来源

| 来源 | 能拿到什么 | 使用范围和费用 |
| --- | --- | --- |
| [BC Assessment 免费查询](https://info.bcassessment.ca/faq) | 官方说明可查到多数应税物业的资料，包括 PID、总额和评估日期。 | FAQ 将免费查询限定为私人、个人、非商业用途。Realtor 为客户筛房属于业务场景，不能只凭个人登录就把免费查询当作批量数据源。 |
| [BC Assessment 商业查询](https://info.bcassessment.ca/services-and-products/Pages/Request-property-information.aspx) | 官方列有 Assessment Search Subscription 和 BC OnLine 单套报告。 | 标价为订阅每月 CAD 1,000，最多 500 次查询。BC OnLine 的 Level 2 评估报告每个 folio（评估记录）CAD 9.50，另计税费及交易费。订阅用于内部业务，未确认附带自动化 API、批量导出或转售权。 |
| [BC Assessment Data Extracts](https://info.bcassessment.ca/services-and-products/Pages/Custom-data-extracts.aspx) | 可按需求申请独立屋和公寓等物业资料，适合评估长期批量接入。 | 按物业数量、字段、使用范围、更新频率和期限报价。内部使用和对外提供产品要分别确认许可。参见[费率表](https://info.bcassessment.ca/Shared%20Documents/Appendix-1-Data-Fees.pdf)和[授权政策](https://info.bcassessment.ca/Shared%20Documents/Data-Access-Conditions-of-Access-for-Specialized-Users-Policy-BP-02-0149.pdf)。 |
| [Richmond Property Inquiry](https://richmond.ca/city-hall/finance/rates/property.htm) | 市府提供免费的非认证单套 Property Report，列出 assessed value、folio number 和税款。 | 可作为人工复核入口。先确认适用年份、Unit 及使用条款，未验证允许自动化采集或商业再利用。 |
| [Vancouver Property Tax Report](https://opendata.vancouver.ca/explore/assets/property-tax-report/) | 市府提供开放数据。[字段定义](https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/property-tax-report)列出 PID、folio、`current_land_value`、`current_improvement_value` 和 `tax_assessment_year`。 | [市府许可](https://opendata.vancouver.ca/pages/licence/)允许符合署名等条款的商业使用。限温哥华市，不能覆盖 Richmond。所查字段未列单独的 Actual Total。程序不会自行把分项相加写成已核实总额，也不会拿 `report_year` 当评估年。 |

若考虑购买批量数据，先确认能否提供一小份授权样本，包含 PID、评估年、同一物业的实际总额、必要的 Unit 校验信息和多地块标记。核对年份口径、重复 PID、修订记录、是否允许本地保存及客户服务，再比较费用。无需业主姓名或联系方式。

本轮未购买订阅、调用付费服务或取得真实的批量评估文件。上述价格仅用于初步比较，签约前以供应方确认为准。
