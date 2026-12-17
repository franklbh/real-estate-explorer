# 在 Paragon 旁使用 Real Estate Explorer

适用于桌面版 Chrome 116 及以上。扩展连接这台电脑上的网页，浏览器和本机服务需要同时运行。请先用模拟资料试用。真实数据的读取、本地保存和处理权限仍须向所属机构确认。

## 安装与打开

1. 在 `Real Estate Explorer` 项目目录运行 `npm ci`，再运行 `npm run build` 和 `npm start`。保留终端窗口，确认 [本地网页](http://127.0.0.1:4173/) 可以打开。开发时也可以用 `npm run dev`。
2. 打开 Chrome 的 `chrome://extensions`，开启「开发者模式」，点「加载已解压的扩展程序」，选择本项目内的 `extension` 文件夹。固定工具栏上的 Real Estate Explorer 图标。
3. 在准备分析的 Paragon 结果页点击扩展图标。侧边栏下半部分运行本地网页，点「独立网页」可在同一 Chrome 个人资料中继续。请统一使用 `http://127.0.0.1:4173`。改用 localhost、不同端口、其他浏览器或无痕窗口会进入另一份浏览器存储。

## 导入的范围

- **Analyze Results** 仅读取当前 HTTPS Paragon 页面上已经呈现的结果表，包含未勾选的行。它不会滚动加载、翻页或推断搜索总数。已呈现的行可能包括滚动区域内暂时看不到的部分，也可能只占当前搜索的一部分。请在导入前核对行数、第一条和最后一条 ML # 以及关键字段。
- 仅支持 `paragonrels.com` 及其子域名。可识别带表头的 HTML 表格和部分 ARIA 表格，同源内嵌页也会尝试读取。跨域内嵌页、分离式表头、合并列、图标、图片和隐藏链接可能无法识别。出现多张结果表或错位时，请改用手动导入。
- **只分析勾选的房源** 时，请在有权导出的前提下自行选择相应范围，导入 UTF-8 CSV，或从表格连同表头一起复制粘贴。切换到另一标签页后，如按钮无法读取，请在新标签页重新点击扩展图标。

## 表格准备

每行保留唯一 ML #，并尽量附上 Address、Unit、City、Type of Dwelling、List Price、Year Built、Beds、Baths、Exposure、Features Included、Amenities、Fuel/Heating、Public Remarks。不要加入客户信息、经纪私密备注、登录信息或带访问凭据的链接。带逗号的价格和多行原文请按 CSV 规范加双引号。

```csv
ML #,Unit,Address,City,Type of Dwelling,List Price,Year Built,Beds,Baths,Exposure,AX1,AY1,Public Remarks
DEMO-A,808,100 Sample Road,Richmond,Apartment/Condo,"$905,000",2008,2,2,South,Yes,No,Air conditioning throughout the unit.
DEMO-B,809,100 Sample Road,Richmond,Apartment/Condo,919000,,2,2,,No,Yes,Air conditioned lobby.
```

- 不同 ML # 分开保留。同一 ML # 的互补字段会合并，遇到不同 Unit 或其他矛盾时会提示并保留首次记录。请核对重复和跳过的行数。
- 交易类型缺失时默认出售。出租请加 `mode` 列并填 `rent`，或用 Monthly Rent。不同类别的功能代码可能含义不同，出租资料请保留完整文字。挂牌状态需自行核实，导入不会实时更新。
- 建造年份支持 Year Built、Yr Blt 等表头。请用四位年份，不清楚可留空。Age、Year Renovated 和 Assessment Year 不会用于推算 Year Built。已安装旧扩展时，先到 `chrome://extensions` 点一次重新加载，再打开侧边栏导入。
- AX1、AY1、A/C 和供暖类型仅提供线索。自制表格中的小写 `ac` 代表已核实的户内制冷，填 true、false 或留空。只有核对过同一套房和图纸北向后才填写 `planDirection`。Floorplan URL 只接受 HTTPS 文字链接，不自动打开或下载。

## 权限与验证范围

扩展通过工具栏点击获得当前标签页的临时访问权限，只有再点 Analyze Results 才运行表格读取。脚本按 [字段清单](extension/columns.js) 提取文字，传给本机网页供预览。扩展未申请后台访问 Paragon、读取 Cookie 或剪贴板的权限。Chrome 的本机访问权限按主机声明，侧边栏固定连接 127.0.0.1 的 4173 端口。

已在隔离的 Chrome 测试环境中用模拟页面验证扩展加载、侧边栏与本机页面通信、浏览器存储共享、表格解析及隐藏行和私密列排除。实际会员界面的结构、工具栏临时授权后的完整读取流程、真实导出字段和跨页覆盖范围均未现场验证。

## 单独补充 BC Assessment

房源表可保留 PID、P.I.D.# 或 PropertyID 列。评估表可以单独导入，无需重新导入房源。在补充评估的窗口下载含本批次编号的模板，填写 Actual Total 和 Assessment Year，每套只留一行。也可粘贴带表头的 CSV 或制表符分隔表。下表为模拟数据。

```csv
ML #,PID,Actual Total,Assessment Year,Multi Parcel
DEMO-A,,1100000,2026,No
DEMO-B,,1000000,2026,No
```

- **匹配**　用 ML # 或 BC 的九位 PID。PID 可写作 001-002-003 或 001002003，须保留前导零。两项都填时，必须指向同一套挂牌。如果原房源没有 PID，只填写准确的 ML #。不要根据地址相似度猜编号。
- **核实**　Actual Total 是同一物业该年度的评估总额。Gross Taxes、Tax Year、地价或建筑单项均不能代替所需字段。请先核对 Unit、地块和评估年份。多块地请将 Multi Parcel 标记 Yes，不自动相加。
- **预览**　应用前检查可补充的套数、编号、年份和金额。重复或冲突的记录会跳过，既有评估记录不会被覆盖。仅填了一部分模板时，未填金额的行也会显示在跳过清单中。点击「应用」后才写入本批次。

尚未验证 Paragon Tax 是否可直接导出包含以上字段的 CSV。这里处理用户已有且获准使用的表格。
