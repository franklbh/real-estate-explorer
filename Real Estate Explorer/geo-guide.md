# 本地地图初筛

在「核实工具 → 学区」切到「整批」，可以一次查看已导入房源的中小学线索。点一套进入「学区与土地」看来源和要核对的项目。需要单查时，展开「单查门牌」，输入城市、门牌和街道。如果地址带单元号，请同时填写 Unit。

| 选择城市 | 输入门牌 | 本地中学提示 | 本地小学提示 |
| --- | --- | --- | --- |
| White Rock | `14970 Marine Drive` | Semiahmoo Secondary | WHITE ROCK Elementary |
| Surrey | `13450 104 Avenue` | Kwantlen Park Secondary | OLD YALE ROAD Elementary |

第二个例子是 Surrey 市政厅。市府门牌点和中小学图层都能单独查到这组结果。这个例子只演示定位和学区图形的匹配，不能据此判断入学资格。

有坐标时先查坐标。若还有唯一匹配的市府门牌，会按同一套地图交叉比对。只有经纬度都为空时才按门牌直接定位。网页不会把地址、经纬度或挂牌上传到地图服务。打开外部链接时，浏览器才会访问对应网站，链接中不含房源信息。

## 能查到什么

下表列出 2026-12-16 下载的公开地图快照。日期按 BC 当地时间计算。地图可能滞后，学年、学位、地块权属、现行分区和开发许可都要另行核实。

| 来源与范围 | 有几条可用记录 | 核实方法 |
| --- | ---: | --- |
| Surrey [中学](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/159) 与 [小学](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/157) 学区，部分图形延伸到 White Rock | 中学 21，小学 100 | 按 [SD36 School Locator](https://www.surreyschools.ca/school-locator) 查门牌和学年，参见 [Semiahmoo 入学说明](https://www.surreyschools.ca/semiahmoo/admissions)。中学和小学分别匹配，每个学段都要按学年复查。 |
| [Surrey Zoning Boundaries](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/239) | 4,278 | 通过 [COSMOS](https://www.surrey.ca/services-payments/online-services/maps-cosmos) 查地块。来源的 4,279 条记录中有一条空几何记录，编号 220991，已跳过。White Rock 另查[该市分区图](https://www.whiterockcity.ca/384/Zone-Map)。 |
| Burnaby [Zoning](https://gis.burnaby.ca/arcgis/rest/services/OpenData/OpenData1/MapServer/8) 与 [OCP Land Use Designation](https://gis.burnaby.ca/arcgis/rest/services/OpenData/OpenData1/MapServer/11) | 分区 906（其中 2 条代码为空），规划用途 17,671 | 先查[现行分区条例](https://www.burnaby.ca/our-city/bylaws/zoning-bylaw)，再查 [Official Community Plan](https://www.burnaby.ca/our-city/official-community-plan) 的规划用途、叠加用途及条件。规划中的层数和户数不能直接当作可获批的规模。 |
| [Vancouver Zoning districts and labels](https://opendata.vancouver.ca/explore/dataset/zoning-districts-and-labels/) | 1,637 | 按 [Vancouver 分区图](https://maps.vancouver.ca/zoning/) 复核。遇到 CD 综合开发分区还需查地块专属条款。 |

### 本地门牌匹配

- 2026-12-17 的[White Rock 市府门牌](https://maps.whiterockcity.ca/server/rest/services/opendata/opendata_addintionalformats/MapServer/44)有 4,722 条记录，其中 4,720 条有门牌、街道和坐标。[Surrey 市府门牌](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/138)按全市已建成的标准门牌取数，99,566 条中 99,558 条资料完整。同一门牌可能有多个点，记录数不等于住宅套数。新楼或非标准门牌仍可能查不到。
- 选择 Surrey 会查全市索引，包括 South Surrey。选择 South Surrey 时，仅在经度 −122.91 至 −122.73、纬度 49.0 至 49.067 的范围内提示。这个查询窗口只用于缩小查找范围，不代表正式社区边界。超出范围时可选 Surrey 再查，并另行核对社区。
- 使用城市、门牌号与完整街道名。满足条件的市府坐标作为初筛依据。大小写、空格与常见街道后缀可以不同，例如 `14970 Marine Drive` 和 `14970 MARINE DR`。同一门牌有多个坐标时提示人工核查。街道残缺、拼写错误或城市不符时不猜测坐标。
- 例如 `301-14970 Marine Drive` 需在 Unit 栏另填 `301`，才会按楼栋门牌查找。Unit 缺失或冲突时不拆分前缀。像 `14864 17 Avenue` 这样的数字街道保留完整门牌。街道方向也要保留，`Boundary Drive South` 可以写成 `Boundary Dr S`，不能漏掉 S。坐标不能证明单元匹配或学区归属。
- Burnaby 的市府门牌点未包含完整街道名，本地初筛仍需填写经纬度。

**手动核实入口**覆盖 SD35 至 SD45，包括 Langley、Surrey、White Rock、Delta、Tsawwassen、Richmond、Vancouver、New Westminster、Burnaby、Maple Ridge、Pitt Meadows、Coquitlam、Port Coquitlam、Port Moody、North Vancouver 和 West Vancouver。Langley 和 North Vancouver 分别有两个市政辖区。Tsawwassen 需区分 Delta 与 Tsawwassen First Nation。不能识别的城市可从 [BC 学区通讯录](https://bcschoolcontacts.gov.bc.ca/) 查起。

### School Locator 与数据授权

截至 2026-12-17，能在本机自动完成的是**批量查地图线索**。没有确认可直接批量调用下列 School Locator 的公开 API、价格或授权。需要学校确认的部分保留人工核实。

| 地区 | 可以怎么用 | 还需核实什么 |
| --- | --- | --- |
| Surrey 和 White Rock · SD36 | [Surrey Open Data](https://www.surrey.ca/services-payments/online-services/open-data) 的门牌和学区图层可依[开放许可](https://opendata-surrey.hub.arcgis.com/pages/55089a19491a4fe59a41e059fd8af708)署名使用。White Rock 门牌另依[市府许可](https://maps.whiterockcity.ca/Open%20Government%20Licence.html)。下载公开快照后离线匹配，无需 API Key。 | 市府边界未标明适用学年。[SD36 使用说明](https://www.surreyschools.ca/demographicsandfacilitiesplanning/school-locator)要求用户选街道，完成页面验证，再选正确的门牌范围。程序不会代替用户提交查询。 |
| Richmond · SD38 和 Burnaby · SD41 | 查看 [Richmond Locations & Catchments](https://sd38.bc.ca/schools/locations-catchments/) 和 [Burnaby 学校与 Attendance Area Maps](https://burnabyschools.ca/elementary-school-addresses/)。 | 未确认可在本项目内重新分发的官方学区多边形。按门牌和学段核对，特殊课程可能另有范围。 |
| Vancouver · SD39 | [Vancouver School Board](https://vsb.bc.ca/catchment-boundaries) 提供地图下载。 | [使用条款](https://vsb.bc.ca/terms-of-use)限制复制和商业用途，本项目只提供核实链接。 |
| North Vancouver · SD44 | 可查[学区地图](https://www.sd44.ca/schools/district-map/)和 [School Locator](https://www.sd44.ca/schools/school-locator/)。 | 学区说明若两者不一致，以 School Locator 为准。[DNV 公开数据站](https://geoweb.dnv.org/)本次核实时正在维护，未接入该地图。 |
| Langley · SD35 和 Delta · SD37 | [Langley 学区图](https://www.sd35.bc.ca/catchment-maps)和 [Delta 学区图](https://www.deltasd.bc.ca/schools/student-registration/catchment-area-maps/)可供复核。 | 市府能显示地图不代表每个图层都有公开再分发许可。本次未在 [Langley](https://data-tol.opendata.arcgis.com/) 或 [Delta](https://www.delta.ca/city-hall/municipal-information/open-data-catalogue) 的开放目录中确认相应学区数据集。 |

核实完成后，打开「核实资料」，填入学校全名、学年，在「核实来源与备注」写清核对日期和来源。不要用下载日期代替入学学年，也不要用附近学校或同街其他门牌推断学区。

## 如何理解结果

- 使用 WGS84 十进制度。纬度在前，经度在后，大温的经度为负数。示例坐标 `49.0261, -122.8112` 落在 Semiahmoo Secondary 图形内，`49.2251, -122.9542` 落在 Burnaby R1 内。这两个点用市政府 ArcGIS 查询作过对照。示例房源地址为虚构，未按门牌定位。
- 通过点与多边形的位置关系查找线索，保留多部分图形与内部空洞。距学区边界约 15 米内或距分区、规划边界约 2 米内时，应用保留人工核实提示。这是应用的保守处理，未获学区或市政府认可为精度标准。相同图层有多个重叠结果时，也不指定唯一结果。
- 如果表格坐标与市府门牌点明确落在同一学段的两个不同学区内，该学段暂不显示建议学校，分区提示也会暂停。另一学段若结果一致仍会保留。请先核对门牌、Unit 与坐标，必要时在「核实资料」修正坐标。两点即使落在同一学区也不能证明是同一宗地。
- 中学与小学分别使用 `schoolHint` 和 `elementaryHint`。某一学段临近边界或图层重叠时，只保留另一学段有把握的线索。分区使用 `zoneHint`。分区临近边界、重叠、代码空白或坐标与城市冲突时，`zoneUncertain` 会暂停 Burnaby R1 户数初筛。现行分区和 OCP 规划用途需分开核实。
- R1 面积初筛只适用于单宗独立屋地块。多地块、PID 异常或评估资料标记为未匹配时，先核实是否为同一宗地。
- 地图线索不会自动写入已核实的学校、分区或开发潜力。地图定位错误、数据缺失或未覆盖都可能导致没有结果，不能据此排除房源。核实前检查坐标是否落在该物业上。
- [地图来源与许可](public/geo/credits.txt)包含四市的署名与许可链接。每个压缩文件还保留了来源网址、下载日期、许可、署名和排除的空几何编号。

## 图纸测向

在房源详情点「测客厅朝向」或「测后院朝向」。请使用同一单元的户型图或同一宗地的地块图。没有明确北向时取消测向，不能假定图的上方是北。

多选同一套房已获准使用的本机图片时，网页会先检查缩略图，把疑似图纸排在前面。请按原始序号核对图片，换图后需重新落点。详见[支持的格式和识别限制](README.md#有图纸时怎样量)。

1. 先点指北针尾部，再点指向北方的箭头尖端。
2. 公寓先点客厅主窗内侧，再沿窗户的垂直方向向外点。独立屋先点住宅中心，再点后院中心。两点太近时可放大或沿同一方向延长箭头。
3. 方向标反时点「反转北向」或反转另一条箭头。点「撤销」退回上一个点，点「重标」清除全部标记。也可用方向键移动、回车落点。
4. 工具按原图宽高计算相对北向的顺时针角度，分为八个方向。距两个方向的分界不超过 3° 时，暂不提供采用按钮。这个范围只用于提示复核。确认采用后，应用记录该房源的方向，原图不会保存。

## 更新和测试

应用从本站 `/geo/` 加载六个压缩 GeoJSON 图层和一个压缩门牌索引，共约 3.8 MB。本地生产服务直接提供压缩字节，应用使用 `DecompressionStream` 解压。Vite 开发服务标注 `Content-Encoding: gzip` 时，浏览器已自动解压，应用直接读取 JSON。单个图层缺失或格式错误时，其他图层和人工核实链接仍可用。

手动更新时，在项目目录运行 `node scripts/geo-refresh.mjs`。另运行 `node scripts/geo-addresses.mjs` 更新门牌索引。这两个脚本访问四个市政府的公开服务，获取公开图层，与导入的房源无关。脚本核对条数、编号、字段与几何类型，保留六位小数，压缩后保存至 `public/geo/`。如果请求失败或分页不完整，脚本会在写入前停止。检查日志中的空几何编号，复核许可，并同步更新本页和署名页的日期和记录数。

运行 `node --test tests/geo.test.js tests/land.test.js tests/orientation.test.js` 离线核对门牌、导入后的学区线索、示例点、多边形空洞、重叠、边界、缺失文件、手动入口、本地请求路径、R1 临界面积和图纸角度。更新后若示例点所属分区或学区发生变化，先到市政府地图核对，再调整测试预期。
