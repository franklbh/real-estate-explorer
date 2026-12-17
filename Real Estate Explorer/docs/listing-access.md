# 房源、图纸和照片能自动查到哪一步

2026-12-17 查阅公开资料，适用于大温单个 Realtor 的本地筛选场景。[使用手册](../README.md)介绍已上线的操作。这里区分已有的导入能力、可申请的接口，以及还要手动查的部分。

**先用获得许可的 Paragon 导出表。** 对同一批公寓，按 ML # 配对完整地址和挂牌细节。遇到朝向或空调资料不全，先看能否找到同一 Unit 的图纸或设备说明。不要为了补空白，直接把整批地址发给外部网站。

## 各个来源怎么用

| 来源 | 可行路径 | 限制和费用 |
| --- | --- | --- |
| Paragon · BC Residential | [普通 CSV 和 Custom Export](../extension-guide.md#同时导入地址和特殊条件)已用出售公寓做过配对验证。使用前核对所属 Board 和 Brokerage 对导出、本地处理及保留期限的要求。 | 本地导入无需购买额外 API。能看见会员页面或导出按钮，无法证明可后台翻页、抓取附件或长期留存数据。其他报表要另验。 |
| GVR / FVREB 数据接口 | [GVR 的 WebAPI 说明](https://member.gvrealtors.ca/en/newsletter/member-update-emails/transitioning-to-webapi-faq-for-vendors-and-developers.html)列出通过 Bridge 申请 Residential 数据的方式，适合评估将来自动更新的可行性。 | [Bridge](https://bridgedataoutput.com/docs/platform/Introduction/Signing-up-with-Bridge-API) 由数据方按应用和用途授权，可能涉及协议和费用。未核实本项目能取得哪种 feed、字段或报价。 |
| AUTOProp | 由会员本人在获准范围内查看地块、地界和报告。用于筛选的地址、地块面积和估值可优先从有处理许可的独立来源取得。 | [官网条款入口](https://autoprop.ca/privacy-policy-and-terms-of-use)所链的[使用条款](https://ap-content.s3.amazonaws.com/tos_doc_2.pdf)第 5.3、5.4 条要求遵守上游条款，禁止自动采集和提取，包括用 deep link 采集。第 11.2 条仅允许为个人、内部、非商业用途下载或打印报告副本。未确认另有适用于本项目的 API 授权或报价。 |
| myCondoPlans | [官方帮助](https://www.mycondoplans.com/help)说明部分协会提供会员访问，图纸可能缺失，也可能因改建、合并或记录错误而不准确。逐套确认楼栋、Unit 和图纸版本。 | [.ca 条款](https://www.mycondoplans.ca/terms)允许下载自用，复制、修改、发布或转发需书面许可。[.com 条款](https://www.mycondoplans.com/legal)还明确禁止批量收集。按实际站点和协议使用，暂不做批量取图。未核实批量 API 或价格。 |
| Floorplan URL 和 Associated Documents | [GVR 的 Listing FAQ](https://support.gvrealtors.ca/hc/en-us/articles/27492781959437--Paragon-Listings-FAQ)说明 Floorplan URL 只发送给 REALTOR.ca 和部分供应商，挂牌下架后附件也会被清理。由 Realtor 从原始挂牌核对内容。 | 有链接不保证能打开。附件可能是其他文件。没有确认可批量下载附件的授权，也没有确认某个 feed 包含所有图纸。 |
| Listing Photos | [GVR 的 Restb.AI 指南](https://members.gvrealtors.ca/news/Photo-Loading-RestbAI-Paragon-Pro.pdf)介绍挂牌方上传时可选的标签和描述功能。若获准使用照片或文字，可用来找线索。 | 标签可跳过或编辑。尚未确认可在搜索导出里批量拿到它们。[BCREA 的照片使用说明](https://www.bcrea.bc.ca/legally-speaking/legal-use-of-photographs-in-real-estate-transactions-597/)提醒核对摄影师、经纪公司和使用者之间的授权范围。不要默认会员可批量复制、分析或转发他人照片。 |

## 核实时如何避免误判

- **图纸**　[Paragon 的字段检查](../paragon-review.md#哪些信息可以批量查看)见过 Floor Plans Count、Associated Document Count 和 Picture Count。数量只帮助决定先看哪套。空白与 0 分开看。图纸属于邻居、镜像户型、没标北向或找不到客厅主窗时，保留待核实。取得本地处理许可的图纸可用[图纸测向](../geo-guide.md#图纸测向)。
- **照片**　墙上有室内机，仍要确认它属于出售的 Unit、已经安装并且能制冷。海景照片要确认拍摄位置和视线，大堂、公共屋顶或航拍画面不足以证明客厅有海景。没有拍到也不能据此排除。
- **记录**　在「核实资料」写清核对日期、来源和确认的事实。不同来源互相矛盾时保留疑点。避免把附件原文、客户资料或带访问凭据的链接写进备注，备注可能随 CSV 导出。

## 真要接 API 时先确认什么

1. 向所属 Board 的数据服务部门说明应用仅供 Realtor 内部筛选。GVR 的 WebAPI 说明列有数据申请和字段核对渠道。[FVREB 的 VOW 协议](https://www.fvreb.bc.ca/fvreb-vow-requests/)针对 Virtual Office Website，内部工具需要单独确认适用的授权。
2. 先拿获批的字段清单和测试样本，核对 Unit、Exposure、户内设备、公开描述、坐标、图纸链接和媒体用途。GVR 特别提醒映射文档含未实际提供的字段，少数挂牌也缺坐标。
3. 确认能否保存和分析、多久要刷新或删除、是否允许多用户和第三方处理，再比较报价。若考虑把资料交给外部 AI，先按 [BCFSA 指南](https://www.bcfsa.ca/industry-resources/real-estate-professional-resources/knowledge-base/guidelines/artificial-intelligence-guideline)核对客户知情同意、隐私和结果复核要求。

本次只核对公开说明与项目已有的验证记录，未申请付费服务、下载会员图纸或测试获批的 Bridge 数据。以上结论以适用的现行协议为准。
