# 在 Paragon 旁使用 Real Estate Explorer

适用于桌面版 Chrome 116 及以上。扩展连接这台电脑上的网页，浏览器和本机服务需要同时运行。使用真实数据前请确认所属机构允许读取、本地保存和处理。

## 安装与打开

1. 在 `Real Estate Explorer` 项目目录运行 `npm ci`，再运行 `npm run build` 和 `npm start`。保留终端窗口，确认 [本地网页](http://127.0.0.1:4173/) 可以打开。开发时也可以用 `npm run dev`。
2. 打开 Chrome 的 `chrome://extensions`，开启「开发者模式」，点「加载已解压的扩展程序」，选择本项目内的 `extension` 文件夹。固定工具栏上的 Real Estate Explorer 图标。
3. 在准备分析的 Paragon 结果页点击扩展图标。侧边栏下半部分运行本地网页，点「独立网页」可在同一 Chrome 个人资料中继续。请统一使用 `http://127.0.0.1:4173`。改用 localhost、不同端口、其他浏览器或无痕窗口会进入另一份浏览器存储。

## 同时导入地址和特殊条件

适用于已配置个人 `Real Estate Explorer` 模板的 Residential Attached 出售搜索。两份文件都从同一次搜索导出，期间保留相同结果和勾选范围。无需安装扩展。

1. 在显示完整门牌和 Unit 的 Spreadsheet 上点 **Export → Export to CSV → All Listings**。保留 ML #、Status、City、Address、Price。核对导出总套数，第一页的行数可能更少。
2. 回到同一批结果，点 **Export → Manage Custom Exports → Agent**。选 **Real Estate Explorer → Next**，把 Paragon Class 和 Client Class 都选为 **Residential Attached**。确认右侧有 Faces S、Faces SE、Unit AIRCO、Public Remarks 等字段。点 **Export**，Pictures To Download 选 **None**，再点 **Export**。
3. 到[本地网页](http://127.0.0.1:4173/)点「导入房源」，同时选普通 CSV 和最新的 `.TMP.csv`，或者把两个文件一起拖入。保留下载原件即可。`.TMP.csv` 实际是 ZIP，网页会在本机读取其中唯一的 TXT、CSV 或 TSV 表格。每份文件及其解压后的表格上限均为 15 MB。
4. 在预览中核对套数、地址和「核对字段」下的 Coverage，再点「导入并分析」。试搜「列治文公寓，100 万以内，正好两卧，至少两卫，客厅朝南或东南，带空调」。

配对顺序不限。网页按 ML # 核对同一批出售房源的街名、城市、价格和状态。缺行、重号或身份冲突时请重新导出。完整地址和 Unit 来自普通表格，Unit 可能包含在 Address 中。Custom Export 只含街名，单独导入可以筛特殊条件，但不能拿街名定位楼栋。单独导入普通 CSV 时，缺失的 Exposure 和设备信息会保留为未知。

个人模板用 Street Name 表示 Paragon 的 Address，用 Faces E/N/NE/NW/S/SE/SW/W 八列表示 Directional Exp-Faces。Unit AIRCO、Amenities AIRCO、Heating GEOTH、Heating HPUMP、Seller CRTSL、View OCE/WAT、Site MARIN/WATFP 各自匹配对应的数值代码。请保留原始列名和分隔符，错列的代码会标成无效。其他账号需自行配置相同模板，或用下方通用 CSV 表头。

两张表都可提供图纸、附件、照片数量及图纸链接。配对会保留普通表一侧的 PID、评估总额和年份、多地块标记、评估及图纸核实标记。两份表的有效值冲突、PID 无效，或只能拼接两行得到一份完整评估时，先回原表复核。图纸标为未匹配或未确认北向时，导入的图纸方向不会作为判断依据。

## 导入的范围

- **Analyze Results** 仅读取当前 HTTPS Paragon 页面上已经呈现的结果表，包含未勾选的行。它不会滚动加载、翻页或推断搜索总数。已呈现的行可能包括滚动区域内暂时看不到的部分，也可能只占当前搜索的一部分。请在导入前核对行数、第一条和最后一条 ML # 以及关键字段。
- 仅支持 `paragonrels.com` 及其子域名。可识别带表头的 HTML 表格和部分 ARIA 表格，同源内嵌页也会尝试读取。支持 Paragon Spreadsheet 将表头和行分开的 jqGrid 布局，按列 ID 核对每一行。跨域内嵌页、其他分离式表头、合并列、图标、图片和隐藏链接可能无法识别。出现多张结果表或错位时，请改用手动导入。
- **只分析勾选的房源** 时，请在有权导出的前提下自行选择相应范围，导入 UTF-8 CSV，或从表格连同表头一起复制粘贴。切换到另一标签页后，如按钮无法读取，请在新标签页重新点击扩展图标。

## 表格准备

每行保留 ML #，并尽量附上 Address、Unit、City、Type of Dwelling、List Price、Year Built、Beds、Baths、Exposure、Features Included、Amenities、Fuel/Heating、Public Remarks。不要加入客户信息、经纪私密备注、登录信息或带访问凭据的链接。带逗号的价格和多行原文请按 CSV 规范加双引号。

```csv
ML #,Unit,Address,City,Type of Dwelling,List Price,Year Built,Beds,Baths,Exposure,AX1,AY1,Public Remarks
DEMO-A,808,100 Sample Road,Richmond,Apartment/Condo,"$905,000",2008,2,2,South,Yes,No,Air conditioning throughout the unit.
DEMO-B,809,100 Sample Road,Richmond,Apartment/Condo,919000,,2,2,,No,Yes,Air conditioned lobby.
```

在「导入房源」选择文件，或粘贴含表头的表格后点「核对数据」。先看首末两条编号、总行数和跳过数，再展开「核对字段」。例如，表格没有 Year Built 时显示「无此列」。有这一列时显示填了有效年份的套数，格式有误的格子另计。请回到原表核对后再决定是否导入。

- **追加或替换**　已有批次时默认追加。不同 ML # 分开保留。相同 ML # 需核对地址和 Unit，没有地址时需两边的 PID 一致。资料相符时只补空白或汇总 Features 和 View。房价、地址、Unit 或其他资料冲突时保留原记录并提示。手动核实过的字段也参与冲突检查。要更新价格，请重新整理完整表格再替换。替换会清除原批次的核实、收藏和搜索历史。
- **配对字段**　合并同一挂牌时，评估总额与评估年、学校与学年、纬度与经度各自要在同一行给全。比如一行只有 $1,000,000、另一行只有 2026 年，系统不会把两行拼成一份评估。可再追加一行完整且与原有资料相符的记录。
- **买租和房型**　Listing Type 或 Property Type 中的 Rental 表示出租，Residential Attached 和 Residential Detached 表示出售。房型另看 Type of Dwelling，例如 APTU 代表公寓。出租也可用 `mode` 填 `rent`，或保留 Monthly Rent、Rental Status 的值。买租类别留空时默认出售。明确填写 `mode` 为 `unknown` 或「未知」时会保留待核实状态。同一行同时标为出售和出租，或出现两个不同价格，会跳过这一行。
- **功能和方向**　出售表可用 BB5、AI8、AX1、AY1 等单列，填 Yes 或 No。出租表请保留完整描述，导入不会按出售房源的含义解释代码。A/C、AX1 和供暖设备仅作线索。自制模板小写 `ac` 表示核实过的户内制冷，填 true、false 或留空。从出售改到出租或未知后，原表的朝向只作线索。核对同一套房和图纸北向后才填写 `planDirection`。
- **公开资料**　备注请用 Public Remarks，或在本机模板的 `remarks` 列填写公开原文。大写开头的 Remarks 和经纪私密备注列会忽略。Floorplan URL 只接受 HTTPS 文字链接，不自动打开或下载。请自行确认链接和公开字段里没有私密内容。学区与分区的地图提示由本机地图生成，不能通过表格填写。
- **媒体线索**　可识别 `Floorplan URL` / `URL 3`、`Floor Plans Count` / `FlrPlnCt`、`Associated Document Count` / `Assoc Doc`、`Picture Count` / `PicCount`。只导入可见文字，链接图标和图片内容不会跟进来。`Public Photo Caption` 和 `Public Photo Description` 需明确标注公开。不会读取含义不明的 `Photo Caption`。导入后可用[待查清单](README.md#待查清单)分组核对。
- **建造年份**　支持 Year Built、Yr Blt 等表头。请用四位年份，不清楚可留空。Age、Year Renovated 和 Assessment Year 不会用于推算 Year Built。更新扩展后，请在 `chrome://extensions` 点一次重新加载，再打开侧边栏。

## 权限与验证范围

扩展通过工具栏点击获得当前标签页的临时访问权限，只有再点 Analyze Results 才运行表格读取。脚本按 [字段清单](extension/columns.js) 提取文字，传给本机网页供预览。扩展未申请后台访问 Paragon、读取 Cookie 或剪贴板的权限。Chrome 的本机访问权限按主机声明，侧边栏固定连接 127.0.0.1 的 4173 端口。

测试使用独立浏览器，临时扩展副本只为本机模拟的网页额外授权。已验证点击 Analyze Results、隐藏行和私密列排除、导入预览及侧边栏与网页双向同步。已在会员页面核对两页结果，并用真实下载文件验证本地网页导入。扩展的工具栏临时授权和 Analyze Results 在会员页面的实际执行仍需在安装扩展的 Chrome 中验证。

## 单独补充 BC Assessment

房源表可保留 PID、P.I.D.# 或 PropertyID 列。评估表可以单独导入，无需重新导入房源。在补充评估的窗口下载含本批次编号的模板，填写 Actual Total 和 Assessment Year，每套只留一行。也可粘贴带表头的 CSV 或制表符分隔表。下表为模拟数据。

```csv
ML #,PID,Actual Total,Assessment Year,Multi Parcel
DEMO-A,,1100000,2026,No
DEMO-B,,1000000,2026,No
```

- **匹配**　用 ML # 或 BC 的九位 PID。PID 可写作 001-002-003 或 001002003，须保留前导零。两项都填时，必须指向同一套挂牌。如果原房源没有 PID，只填写准确的 ML #。不要根据地址相似度猜编号。
- **核实**　Actual Total 是同一物业该年度的评估总额。Gross Taxes、Tax Year、地价或建筑单项均不能代替所需字段。请先核对 Unit、地块和评估年份。多块地请将 Multi Parcel 标记 Yes，不自动相加。
- **预览**　应用前检查可补充的套数、编号、年份和金额。房源或评估表标有出租或买租不明，以及重复或冲突的记录都会跳过。完整评估行可以补齐相符的金额或年份，既有值不会被覆盖。仅填了一部分模板时，未填金额的行也会显示在跳过清单中。点击「应用」后才写入本批次。

展开「Paragon Tax 待查」可以查看本批次待查的唯一 PID，点选后复制一组。分组大小由本地工具设置。尚未验证 Paragon Tax 是否可直接导出包含以上字段的 CSV。更多来源见[评估资料指南](docs/assessment-access.md)。
