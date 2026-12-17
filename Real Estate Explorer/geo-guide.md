# 本地地图初筛

在「核实工具」的「学区」页展开「单查门牌」，选 White Rock，输入 `14970 Marine Drive`。本地快照会显示 Semiahmoo Secondary 和 WHITE ROCK Elementary。输入带单元号的地址时，请同时填写 Unit。此功能也覆盖部分 South Surrey 门牌。

已导入的房源可直接在详情里的「学区与土地」查看地图线索。有坐标时先查坐标，只有经纬度都为空时才尝试门牌。遇到部分坐标、城市与图层不符或门牌重复，请先核对原资料。其他地区可使用详情中的 School Locator 和市政府链接。网页不会把地址、经纬度或挂牌上传到地图服务。打开外部链接时，浏览器才会访问对应网站，链接中不含房源信息。

## 能查到什么

下表列出 2026-12-16 下载的公开地图快照。日期按 BC 当地时间计算。地图可能滞后，学年、学位、地块权属、现行分区和开发许可都要另行核实。

| 来源与范围 | 有几条可用记录 | 核实方法 |
| --- | ---: | --- |
| Surrey [中学](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/159) 与 [小学](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/157) 学区，部分图形延伸到 White Rock | 中学 21，小学 100 | 按 [SD36 School Locator](https://www.surreyschools.ca/school-locator) 查门牌和学年，参见 [Semiahmoo 入学说明](https://www.surreyschools.ca/semiahmoo/admissions)。中学和小学分别匹配，每个学段都要按学年复查。 |
| [Surrey Zoning Boundaries](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/239) | 4,278 | 通过 [COSMOS](https://www.surrey.ca/services-payments/online-services/maps-cosmos) 查地块。来源的 4,279 条记录中有一条空几何记录，编号 220991，已跳过。White Rock 另查[该市分区图](https://www.whiterockcity.ca/384/Zone-Map)。 |
| Burnaby [Zoning](https://gis.burnaby.ca/arcgis/rest/services/OpenData/OpenData1/MapServer/8) 与 [OCP Land Use Designation](https://gis.burnaby.ca/arcgis/rest/services/OpenData/OpenData1/MapServer/11) | 分区 906（其中 2 条代码为空），规划用途 17,671 | 先查[现行分区条例](https://www.burnaby.ca/our-city/bylaws/zoning-bylaw)，再查 [Official Community Plan](https://www.burnaby.ca/our-city/official-community-plan) 的规划用途、叠加用途及条件。规划中的层数和户数不能直接当作可获批的规模。 |
| [Vancouver Zoning districts and labels](https://opendata.vancouver.ca/explore/dataset/zoning-districts-and-labels/) | 1,637 | 按 [Vancouver 分区图](https://maps.vancouver.ca/zoning/) 复核。遇到 CD 综合开发分区还需查地块专属条款。 |

### 本地门牌匹配

- [White Rock 市府门牌](https://maps.whiterockcity.ca/server/rest/services/opendata/opendata_addintionalformats/MapServer/44)有 4,722 条记录，其中 4,720 条有门牌、街道和坐标。[Surrey 市府门牌](https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/138)采用 South Surrey 附近的子集，经度 −122.91 至 −122.73，纬度 49.0 至 49.067，限已建成的标准门牌，18,741 条中有 18,740 条资料完整。
- 使用城市、门牌号与完整街道名。满足条件的市府坐标作为初筛依据。大小写、空格与常见街道后缀可以不同，例如 `14970 Marine Drive` 和 `14970 MARINE DR`。同一门牌有多个坐标时提示人工核查。街道残缺、拼写错误或城市不符时不猜测坐标。
- 例如 `301-14970 Marine Drive` 需在 Unit 栏另填 `301`，才会按楼栋门牌查找。Unit 缺失或冲突时不拆分前缀。像 `14864 17 Avenue` 这样的数字街道保留完整门牌。坐标不能证明单元匹配或学区归属。
- Burnaby 的市府门牌点未包含完整街道名，本地初筛仍需填写经纬度。

**手动核实入口**覆盖 SD35 至 SD45，包括 Langley、Surrey、White Rock、Delta、Tsawwassen、Richmond、Vancouver、New Westminster、Burnaby、Maple Ridge、Pitt Meadows、Coquitlam、Port Coquitlam、Port Moody、North Vancouver 和 West Vancouver。Langley 和 North Vancouver 分别有两个市政辖区。Tsawwassen 需区分 Delta 与 Tsawwassen First Nation。不能识别的城市可从 [BC 学区通讯录](https://bcschoolcontacts.gov.bc.ca/) 查起。

Richmond 和 Burnaby 暂未找到明确许可再使用的官方学区多边形。[Vancouver School Board](https://vsb.bc.ca/catchment-boundaries) 提供下载，其[网站条款](https://vsb.bc.ca/terms-of-use)限制复制和商业用途。本项目只提供这些学区的核实链接。

## 如何理解结果

- 使用 WGS84 十进制度。纬度在前，经度在后，大温的经度为负数。示例坐标 `49.0261, -122.8112` 落在 Semiahmoo Secondary 图形内，`49.2251, -122.9542` 落在 Burnaby R1 内。这两个点用市政府 ArcGIS 查询作过对照。示例房源地址为虚构，未按门牌定位。
- 通过点与多边形的位置关系查找线索，保留多部分图形与内部空洞。距学区边界约 15 米内或距分区、规划边界约 2 米内时，应用保留人工核实提示。这是应用的保守处理，未获学区或市政府认可为精度标准。相同图层有多个重叠结果时，也不指定唯一结果。
- 中学与小学分别使用 `schoolHint` 和 `elementaryHint`。某一学段临近边界或图层重叠时，只保留另一学段有把握的线索。分区使用 `zoneHint`。分区临近边界、重叠、代码空白或坐标与城市冲突时，`zoneUncertain` 会暂停 Burnaby R1 户数初筛。现行分区和 OCP 规划用途需分开核实。
- R1 面积初筛只适用于单宗独立屋地块。多地块、PID 异常或评估资料标记为未匹配时，先核实是否为同一宗地。
- 地图线索不会自动写入已核实的学校、分区或开发潜力。地图定位错误、数据缺失或未覆盖都可能导致没有结果，不能据此排除房源。核实前检查坐标是否落在该物业上。
- [地图来源与许可](public/geo/credits.txt)包含四市的署名与许可链接。每个压缩文件还保留了来源网址、下载日期、许可、署名和排除的空几何编号。

## 图纸测向

在房源详情点「测客厅朝向」或「测后院朝向」。请使用同一单元的户型图或同一宗地的地块图。没有明确北向时取消测向，不能假定图的上方是北。

1. 先点指北针尾部，再点指向北方的箭头尖端。
2. 公寓先点客厅主窗内侧，再沿窗户的垂直方向向外点。独立屋先点住宅中心，再点后院中心。两点太近时可放大或沿同一方向延长箭头。
3. 方向标反时点「反转北向」或反转另一条箭头。点「撤销」退回上一个点，点「重标」清除全部标记。也可用方向键移动、回车落点。
4. 工具按原图宽高计算相对北向的顺时针角度，分为八个方向。距两个方向的分界不超过 3° 时，暂不提供采用按钮。这个范围只用于提示复核。确认采用后，应用记录该房源的方向，原图不会保存。

## 更新和测试

应用从本站 `/geo/` 加载六个压缩 GeoJSON 图层和一个压缩门牌索引，共约 2.8 MB。本地生产服务直接提供压缩字节，应用使用 `DecompressionStream` 解压。Vite 开发服务标注 `Content-Encoding: gzip` 时，浏览器已自动解压，应用直接读取 JSON。单个图层缺失或格式错误时，其他图层和人工核实链接仍可用。

手动更新时，在项目目录运行 `node scripts/geo-refresh.mjs`。另运行 `node scripts/geo-addresses.mjs` 更新门牌索引。这两个脚本访问四个市政府的公开服务，获取公开图层，与导入的房源无关。脚本核对条数、编号、字段与几何类型，保留六位小数，压缩后保存至 `public/geo/`。如果请求失败或分页不完整，脚本会在写入前停止。检查日志中的空几何编号，复核许可，并同步更新本页和署名页的日期和记录数。

运行 `node --test tests/geo.test.js tests/land.test.js tests/orientation.test.js` 离线核对门牌、导入后的学区线索、示例点、多边形空洞、重叠、边界、缺失文件、手动入口、本地请求路径、R1 临界面积和图纸角度。更新后若示例点所属分区或学区发生变化，先到市政府地图核对，再调整测试预期。
