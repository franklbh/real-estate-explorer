# 在 Paragon 旁使用 Real Estate Explorer

适用于 Mac 上的 Chrome 116 或更新版本。插件自带侧边栏和大窗口，不需要 GitHub 账号、Terminal、Node.js 或本地服务。使用真实数据前请确认所属机构允许读取、本地保存和处理。

## 安装与打开

请向维护者拿 **Real Estate Explorer - Mac.zip**。插件还没有上架 Chrome Web Store，需要手动安装和更新。GitHub 的 Download ZIP 提供源码，维护者可以按[打包步骤](README.md#打包-chrome-插件)生成安装包。

1. 在 Finder 双击 ZIP 解压。打开 `Mac 安装指南.html`，把它旁边的 **Real Estate Explorer** 文件夹移到「文稿」（Documents）。以后请把它留在这个位置。
2. 打开平时登录 Paragon 的 Chrome，在地址栏输入 `chrome://extensions` 并按回车。打开右上角的「开发者模式」（Developer mode）。
3. 点「加载已解压的扩展程序」（Load unpacked），选「文稿」里的 **Real Estate Explorer** 文件夹。直接打开这个文件夹应能看到 `manifest.json`、`panel.html`、`index.html`。如果只看到指南和一个文件夹，进入下一层再选。
4. 点 Chrome 右上角的拼图，在 Real Estate Explorer 旁边点图钉。点紫色小房子，看到侧边栏就装好了。第一次点「打开大窗口」，可以用 27 套虚构房源[试一次搜索](README.md#七组快捷搜索)。

### 更新插件和保留记录

- **更新这个 ZIP 版**　先完成正在做的核实并保留原始文件和需要的导出。关闭侧边栏和大窗口。把新版 ZIP 解压，用新版文件夹在原路径、以原名称替换旧文件夹。到 `chrome://extensions` 找到插件，点「重新加载」，再点紫色小房子。请勿点「移除」，否则可能丢失本地记录。
- **从旧网页版或旧源码版升级**　按上面的步骤安装到独立文件夹，请保留旧项目。插件和旧本地网页各自保存数据。请用原始 CSV 在插件里重新导入房源。导出的筛选结果不能完整恢复收藏、搜索历史、备注和人工核实。
- **平时继续使用**　请用同一台 Mac、同一 Chrome 个人资料（Profile）和同一个插件。侧边栏和「打开大窗口」共享已保存的资料，未确认的导入预览需在原窗口完成。关闭后重新打开可以继续。

## 每天怎么筛房

1. 自己登录 Paragon，按地区、价格和房型搜出一批房源，打开 Spreadsheet。在这个标签页点紫色小房子，再点 **Analyze Results**。这个按钮只在侧边栏里。
2. 检查预览里的总套数、首末 ML #、地址和「核对字段」。**会读到未勾选行，不会自动翻页。** 只查当前表格时，核对后确认导入。要看整批或只查勾选的房源，按相应范围导出文件，再点「打开大窗口 → 导入房源」。
3. 展开「Agent」，试搜「列治文公寓，100万以内，正好两卧，至少两卫，客厅朝南或东南，带空调」。先看「已符合」，再打开[待查清单](README.md#待查清单)，看哪些只差核对一个条件。

**如果大部分结果是「暂无资料」**，先查导入预览里有没有 Exposure、设备和 Public Remarks。普通 CSV 可能只有价格、地址等基础资料。缺少朝向和空调线索时，系统无法判断这两项。能用 Custom Export 时，把下面两份文件一起选入，补齐更多线索。

## 同时导入地址和特殊条件

适用于已配置个人 `Real Estate Explorer` 模板的 Residential Attached 出售搜索。没有模板时可看[配置步骤和字段清单](README.md#从-paragon-导入)。两份文件都从同一次搜索导出，期间保留相同结果和勾选范围。

1. 在显示完整门牌和 Unit 的 Spreadsheet 上点 **Export → Export to CSV → All Listings**。保留 ML #、Status、City、Address、Price。核对导出总套数，第一页的行数可能更少。
2. 回到同一批结果，点 **Export → Manage Custom Exports → Agent**。选 **Real Estate Explorer → Next**，把 Paragon Class 和 Client Class 都选为 **Residential Attached**。确认右侧有 Faces S、Faces SE、Unit AIRCO、Public Remarks 等字段。点 **Export**，Pictures To Download 选 **None**，再点 **Export**。
3. 在侧边栏点「打开大窗口 → 导入房源」。**一次选中两份文件**，也可以一起拖进去。请保留普通 CSV 和同一批的 `.TMP.csv` 原件，后者实际是 ZIP，无需解压或用 Excel 另存。插件会在本机读取其中唯一的 TXT、CSV 或 TSV 表格。每份文件及其解压后的表格上限均为 15 MB。
4. 在预览中核对套数、地址和「核对字段」下的 Coverage，首次点「导入并分析」。已有批次时，请先了解[追加与替换](README.md#追加与替换)。分别导入两个文件无法完成上述配对。

配对顺序不限。插件按 ML # 核对同一批出售房源的街名、城市、价格和状态。缺行、重号或身份冲突时请重新导出。完整地址和 Unit 来自普通表格，Unit 可能包含在 Address 中。Custom Export 只含街名，单独导入可以筛特殊条件，但不能拿街名定位楼栋。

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
- **建造年份**　支持 Year Built、Yr Blt 等表头。请用四位年份，不清楚可留空。Age、Year Renovated 和 Assessment Year 不会用于推算 Year Built。

## 权限与验证范围

[插件权限](extension/manifest.json)只有 `sidePanel`、`activeTab` 和 `scripting`。点击工具栏图标时，Chrome 打开侧边栏并临时授权当前标签页。点 **Analyze Results** 后，插件检查网址，再按[字段清单](extension/columns.js)读取表格文字，在侧边栏预览。没有申请常驻网站访问权限、Cookie 或剪贴板权限。请在 Paragon 自己登录，无需把账号或密码填进插件。

测试在 Mac 上的 Chrome for Testing 里加载安装包，用两个模拟 Paragon 标签页分别触发工具栏操作。验证了每页的临时授权、原生侧边栏读取、隐藏行和私密列排除、导入预览、窗口同步和重启恢复。测试没有给插件额外的网站权限。

已用真实下载文件验证[整批房源导入和筛选](docs/verification.md#如何理解这次实测)。真实会员页面的 Analyze Results 仍待实测，使用时请核对表头、地址、ML # 和总数。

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
