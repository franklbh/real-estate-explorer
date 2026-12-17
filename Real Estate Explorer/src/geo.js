// The application requests only the same-origin snapshots. See geo-guide.md
// for attribution, limitations and the manual refresh procedure.
const layers = [
  'surrey-secondary',
  'surrey-elementary',
  'surrey-zoning',
  'burnaby-zoning',
  'burnaby-plan',
  'vancouver-zoning',
]

const locator = (district) => ({
  title: 'School Locator · SD' + district,
  url: 'https://mybaragar.com/index.cfm?event=page.SchoolLocatorPublic&DistrictCode=BC' + district,
})
const link = (title, url) => ({ title, url })
export function links(city) {
  const area = String(city || '')
    .trim()
    .toLowerCase()
    .replace(/[, ]+b\.?c\.?$/, '')
  if (/^white rock$|^白石市?$/.test(area))
    return [
      locator(36),
      link('White Rock · Zone Map', 'https://www.whiterockcity.ca/384/Zone-Map'),
      link(
        'White Rock · WROMS',
        'https://www.whiterockcity.ca/335/WROMS---White-Rock-Online-Mapping-System',
      ),
    ]
  if (/^(south )?surrey|^(南)?素里/.test(area))
    return [
      locator(36),
      link('Surrey · COSMOS', 'https://www.surrey.ca/services-payments/online-services/maps-cosmos'),
    ]
  if (/^burnaby|^本拿比/.test(area))
    return [
      locator(41),
      link('Burnaby · Zoning Map', 'https://gis.burnaby.ca/zoningmap/'),
      link('Zoning Bylaw', 'https://www.burnaby.ca/our-city/bylaws/zoning-bylaw'),
      link('Official Community Plan', 'https://www.burnaby.ca/our-city/official-community-plan'),
    ]
  if (/^richmond|^列治文/.test(area))
    return [
      locator(38),
      link('Richmond · Interactive Map', 'https://www.richmond.ca/services/digital/maps.htm'),
      link('Zoning Bylaw 8500', 'https://www.richmond.ca/city-hall/bylaws/zoning-bylaw-8500.htm'),
      link(
        'Development Applications',
        'https://www.richmond.ca/business-development/devzoning/currentdevapps.htm',
      ),
    ]
  if (/^vancouver( east| west)?$|^温哥华市?$/.test(area))
    return [
      locator(39),
      link('VSB · 学区图', 'https://vsb.bc.ca/catchment-boundaries'),
      link('Vancouver · Zoning Map', 'https://maps.vancouver.ca/zoning/'),
    ]
  if (/north vancouver|^北温/.test(area))
    return [
      locator(44),
      link('City · CityMap', 'https://www.cnv.org/City-Hall/About/Maps'),
      link('District · GEOweb', 'https://geoweb.dnv.org/maps/'),
    ]
  if (/west vancouver|^西温/.test(area))
    return [
      locator(45),
      link('WESTMap', 'https://westvancouver.ca/business-development/building-development/maps'),
    ]
  if (/langley|^兰里/.test(area))
    return [
      locator(35),
      link('Langley City · Maps', 'https://www.langleycity.ca/city-services/maps-open-data'),
      link('Township · Zoning Bylaw', 'https://www.tol.ca/building-development/zoning-bylaw'),
    ]
  if (/^port coquitlam|^poco$|^高贵林港/.test(area))
    return [locator(43), link('PoCoMap', 'https://www.portcoquitlam.ca/business-development/pocomap')]
  if (/^coquitlam|^高贵林/.test(area))
    return [locator(43), link('Coquitlam · Zoning Bylaw', 'https://coquitlam.ca/562/Zoning-Bylaw')]
  if (/^port moody|^满地宝/.test(area))
    return [
      locator(43),
      link('Port Moody · Zoning', 'https://www.portmoody.ca/business-development-and-planning/zoning/'),
    ]
  if (/delta|^tsawwassen|^ladner|^三角洲/.test(area))
    return [
      locator(37),
      link('DeltaMap', 'https://www.delta.ca/about-delta/deltamap'),
      link('Tsawwassen First Nation · Land Use Plan', 'https://landuseplan.tsawwassenfirstnation.com/'),
    ]
  if (/^new west|^新西敏/.test(area))
    return [
      locator(40),
      link(
        'New Westminster · Zoning Bylaw',
        'https://www.newwestcity.ca/building-development/development/zoning-bylaw',
      ),
    ]
  if (/^maple ridge|^枫树岭/.test(area))
    return [
      locator(42),
      link(
        'Maple Ridge · Zoning Bylaw',
        'https://www.mapleridge.ca/build-do-business/community-planning/zoning-bylaw',
      ),
    ]
  if (/^pitt meadows|^匹特草原/.test(area))
    return [
      locator(42),
      link(
        'Pitt Meadows · MapView',
        'https://www.pittmeadows.ca/business-and-building/zoning-and-land-use/pitt-meadows-mapview',
      ),
    ]
  return [link('BC · School Districts', 'https://bcschoolcontacts.gov.bc.ca/')]
}

// Index each polygon separately, with the outer ring and any holes together.
// Bounding boxes skip nearly all detailed geometry for a typical lookup.
function indexLayer({ features, retrieved }) {
  if (!features?.length || !retrieved) throw Error('Incomplete geometry layer')
  const polygons = []
  for (const { geometry, properties } of features) {
    if (!geometry || !properties || !['Polygon', 'MultiPolygon'].includes(geometry.type)) continue
    const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const rings of parts) {
      if (!rings[0]?.length) continue
      if (
        rings.some(
          (ring) =>
            !Array.isArray(ring) ||
            ring.some((p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])),
        )
      )
        throw Error('Invalid polygon')
      let west = Infinity,
        east = -Infinity,
        south = Infinity,
        north = -Infinity
      for (const [x, y] of rings[0]) {
        west = Math.min(west, x)
        east = Math.max(east, x)
        south = Math.min(south, y)
        north = Math.max(north, y)
      }
      polygons.push({ west, east, south, north, rings, properties })
    }
  }
  if (!polygons.length) throw Error('No polygons')
  return { polygons, retrieved }
}

// Even-odd containment handles holes of either orientation. Coordinates on an
// edge or close enough for a small pin error to matter require manual review.
function intersect(layer, lng, lat, metres) {
  const scaleX = 111320 * Math.cos((lat * Math.PI) / 180)
  const scaleY = 111320
  const padX = metres / scaleX,
    padY = metres / scaleY
  let match
  for (const p of layer.polygons) {
    if (lng < p.west - padX || lng > p.east + padX || lat < p.south - padY || lat > p.north + padY)
      continue
    let inside = false
    for (const ring of p.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j],
          [bx, by] = ring[i]
        if (ay > lat !== by > lat && lng < ax + ((bx - ax) * (lat - ay)) / (by - ay)) inside = !inside

        // Project the pin onto this finite segment in local metre coordinates.
        const x = (lng - ax) * scaleX,
          y = (lat - ay) * scaleY
        const dx = (bx - ax) * scaleX,
          dy = (by - ay) * scaleY
        const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
        if ((x - t * dx) ** 2 + (y - t * dy) ** 2 <= metres ** 2) return { uncertain: true }
      }
    }
    if (inside) {
      if (match && match !== p.properties) return { uncertain: true }
      match = p.properties
    }
  }
  return { match }
}

function lookup(data, lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return { info: '缺少有效的经纬度，请按地址核实。' }
  const hints = {}
  const notes = []
  const credits = new Set()
  function find(key, label, distance = 2) {
    const layer = data[key]
    if (!layer) return
    const { match, uncertain } = intersect(layer, lng, lat, distance)
    const city = key.split('-')[0]
    if (match || uncertain)
      credits.add(city[0].toUpperCase() + city.slice(1) + ' 市府地图 · ' + layer.retrieved + ' 下载')
    if (uncertain) notes.push(label + '临近边界或图层重叠，请核实')
    return match
  }
  const secondary = find('surrey-secondary', '中学学区', 15)
  const elementary = find('surrey-elementary', '小学学区', 15)
  if (secondary?.SCHOOL_NAME) hints.schoolHint = secondary.SCHOOL_NAME + ' Secondary'
  if (elementary?.SCHOOL_NAME) notes.push(elementary.SCHOOL_NAME + ' Elementary')
  if (secondary || elementary) notes.push('地图未注明学年，请用 School Locator 查门牌')

  const zones = [
    find('burnaby-zoning', 'Burnaby 分区'),
    find('surrey-zoning', 'Surrey 分区'),
    find('vancouver-zoning', 'Vancouver 分区'),
  ].filter(Boolean)
  if (zones.length > 1) notes.push('多市分区重叠，请核实所属辖区')
  const zone = zones.length === 1 ? zones[0] : undefined
  const code = (zone?.ZONECODE || zone?.ZONING_TEXT || '').trim()
  if (code) {
    hints.zoneHint = code
    if (/^CD(?:-|$)/.test(code))
      notes.push('综合开发分区，需查地块专属条款' + (zone.BY_LAW_01 ? ' · ' + zone.BY_LAW_01 : ''))
    if (zone.CD_ZONE) notes.push('CD · ' + zone.CD_ZONE)
    if (zone.OVERLAY_ZONE) notes.push('叠加分区 · ' + zone.OVERLAY_ZONE)
  }
  const plan = find('burnaby-plan', '规划用地')
  if (plan?.LUDESC1) {
    notes.push('OCP 规划用途 · ' + plan.LUDESC1)
    if (plan.LUDESC2 && plan.LUDESC2 !== 'None')
      notes.push('叠加用途 · ' + plan.LUDESC2 + '，详见 OCP 条件')
  }
  if (zone || plan) notes.push('需核实现行法规与审批，不能据此确定可建规模')
  if (!credits.size) notes.push('本地地图未匹配，请按地址核实')
  if (layers.some((key) => !data[key])) notes.push('部分地图未加载')
  hints.info = [...credits, ...notes].join('。') + '。'
  return hints
}

const suffixes = new Map(
  Object.entries({
    STREET: 'ST',
    AVENUE: 'AVE',
    AV: 'AVE',
    DRIVE: 'DR',
    ROAD: 'RD',
    PLACE: 'PL',
    CRESCENT: 'CRES',
    CR: 'CRES',
    LANE: 'LN',
    COURT: 'CRT',
    CT: 'CRT',
    BOULEVARD: 'BLVD',
    CLOSE: 'CL',
    HIGHWAY: 'HWY',
  }),
)

function civicKey(address) {
  return String(address ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .replace(/\b[A-Z]+$/, (word) => suffixes.get(word) || word)
}

function indexAddresses({ cities, retrieved }) {
  const points = new Map()
  for (const { name, points: records } of cities) {
    for (const [address, lat, lng] of records) {
      const key = name + '|' + civicKey(address)
      // Multiple official pins for the same civic address are ambiguous.
      points.set(key, points.has(key) ? null : { lat, lng })
    }
  }
  return { points, retrieved }
}

function lookupAddress(data, address, city) {
  if (!data.civic || !address || !city) return {}
  const area = String(city)
    .trim()
    .toLowerCase()
    .replace(/[, ]+b\.?c\.?$/, '')
  const name = /^(white rock|白石市?)$/.test(area)
    ? 'White Rock'
    : /^((south )?surrey|南?素里)$/.test(area)
      ? 'Surrey'
      : null
  if (!name) return {}
  const key = name + '|' + civicKey(address)
  const point = data.civic.points.get(key)
  if (point === null) return { info: '同一门牌有多个市府坐标，请核实地块后填写经纬度。' }
  if (!point) return {}
  const result = lookup(data, point.lat, point.lng)
  result.info = name + ' 市府门牌匹配 · ' + data.civic.retrieved + ' 下载。' + result.info
  return { ...point, ...result }
}

export async function loadGeo() {
  const data = {}
  await Promise.all(
    [...layers, 'civic'].map(async (key) => {
      try {
        const response = await fetch('/geo/' + key + '.json.gz', { redirect: 'error' })
        if (!response.ok) return
        const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
        const raw = await new Response(stream).json()
        data[key] = key === 'civic' ? indexAddresses(raw) : indexLayer(raw)
      } catch {
        // Missing or corrupt layers must not block the remaining search.
      }
    }),
  )
  return {
    lookup: (lat, lng) => lookup(data, lat, lng),
    lookupAddress: (address, city) => lookupAddress(data, address, city),
    links,
  }
}
