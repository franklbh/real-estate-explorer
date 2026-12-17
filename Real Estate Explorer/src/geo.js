import { canonicalCity } from './engine.js'
import { civicAddress } from './import.js'

// The application requests only the same-origin snapshots. See geo-guide.md
// for attribution, limitations and the manual refresh procedure.
const layerFields = {
  'surrey-secondary': 'SCHOOL_NAME',
  'surrey-elementary': 'SCHOOL_NAME',
  'surrey-zoning': 'ZONING_TEXT',
  'burnaby-zoning': 'ZONECODE',
  'burnaby-plan': 'LUDESC1',
  'vancouver-zoning': 'ZONECODE',
}
const layers = Object.keys(layerFields)

const locator = (district) => ({
  title: 'School Locator · SD' + district,
  url: 'https://mybaragar.com/index.cfm?event=page.SchoolLocatorPublic&DistrictCode=BC' + district,
})
const link = (title, url) => ({ title, url })
export function links(city) {
  const area = mapCity(city).toLowerCase()
  if (area === 'white rock')
    return [
      locator(36),
      link('White Rock · Zone Map', 'https://www.whiterockcity.ca/384/Zone-Map'),
      link(
        'White Rock · WROMS',
        'https://www.whiterockcity.ca/335/WROMS---White-Rock-Online-Mapping-System',
      ),
    ]
  if (/^(south )?surrey\b|^南?素里/.test(area))
    return [
      locator(36),
      link('Surrey · COSMOS', 'https://www.surrey.ca/services-payments/online-services/maps-cosmos'),
    ]
  if (/^burnaby\b|^本拿比/.test(area))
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
  if (area === 'vancouver')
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

const metresPerDegree = 111320
const schoolMargin = 15
const band = (lat) => Math.floor(lat * 500) // about 220 m
const validPin = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

// Keep each part with all its holes. Include the widest review margin in
// every latitude band so a pin across a band edge still sees nearby polygons.
function indexLayer({ features, retrieved }, key) {
  if (!features?.length || !retrieved) throw Error('Incomplete geometry layer')
  const field = layerFields[key]
  const bands = new Map()
  const pad = schoolMargin / metresPerDegree
  for (const { geometry, properties } of features) {
    if (typeof properties?.[field] !== 'string' || !['Polygon', 'MultiPolygon'].includes(geometry?.type))
      throw Error('Invalid geometry')
    const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    if (!parts.length) throw Error('Missing polygon')
    for (const rings of parts) {
      // One Burnaby OCP sliver rounds to A-B-A. Keep its boundary for review.
      if (
        !rings.length ||
        rings.some(
          (ring) =>
            !Array.isArray(ring) ||
            ring.length < 3 ||
            ring.some((p) => !Array.isArray(p) || !validPin(p[1], p[0])) ||
            ring[0][0] !== ring.at(-1)[0] ||
            ring[0][1] !== ring.at(-1)[1],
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
      const polygon = { west, east, south, north, rings, properties }
      for (let i = band(south - pad); i <= band(north + pad); i++) {
        if (!bands.has(i)) bands.set(i, [])
        bands.get(i).push(polygon)
      }
    }
  }
  return { bands, retrieved }
}

// Even-odd containment handles holes of either orientation. Coordinates on an
// edge or close enough for a small pin error to matter require manual review.
function intersect(layer, lng, lat, metres) {
  const scaleY = metresPerDegree
  const scaleX = scaleY * Math.cos((lat * Math.PI) / 180)
  const padX = metres / scaleX,
    padY = metres / scaleY
  let match
  for (const p of layer.bands.get(band(lat)) ?? []) {
    if (lng < p.west - padX || lng > p.east + padX || lat < p.south - padY || lat > p.north + padY)
      continue
    let inside = false
    for (const ring of p.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j],
          [bx, by] = ring[i]
        if ((ay < lat - padY && by < lat - padY) || (ay > lat + padY && by > lat + padY)) continue
        if (ay > lat !== by > lat && lng < ax + ((bx - ax) * (lat - ay)) / (by - ay)) inside = !inside

        if ((ax < lng - padX && bx < lng - padX) || (ax > lng + padX && bx > lng + padX)) continue
        // Project the pin onto this finite segment in local metre coordinates.
        const x = (lng - ax) * scaleX,
          y = (lat - ay) * scaleY
        const dx = (bx - ax) * scaleX,
          dy = (by - ay) * scaleY
        const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
        if ((x - t * dx) ** 2 + (y - t * dy) ** 2 <= metres ** 2) return { reason: '临近边界' }
      }
    }
    if (inside) {
      if (match && match !== p.properties) return { reason: '图层重叠' }
      match = p.properties
    }
  }
  return { match }
}

// Subareas and school districts do not always use the municipality's name.
function mapCity(city) {
  const name = canonicalCity(city)
  if (name === 'South Surrey') return 'Surrey'
  if (name === 'Vancouver West' || name === 'Vancouver East') return 'Vancouver'
  return name
}

function schoolName(record, level) {
  const name = record.SCHOOL_NAME.trim()
  if (!name) return
  return name.replace(/\s+(Elementary|Secondary)$/i, '') + ' ' + level
}

// Keep the narrower South Surrey lookup window even with a citywide address
// index. It limits suggestions, it does not define an MLS community boundary.
function subareaWarning(lat, lng, city) {
  if (
    canonicalCity(city) === 'South Surrey' &&
    (lng < -122.91 || lng > -122.73 || lat < 49 || lat > 49.067)
  )
    return {
      zoneUncertain: true,
      info: '位置超出本地 South Surrey 查询范围。请核对社区，或选择 Surrey 按全市门牌查询。',
    }
}

function lookup(data, lat, lng, city, address, unit) {
  if (!validPin(lat, lng)) return { info: '缺少有效的经纬度，请按地址核实。' }
  const warning = subareaWarning(lat, lng, city)
  if (warning) return warning
  const area = mapCity(city)
  const point = address ? civicPoint(data, address, city, unit) : null
  const hints = {}
  const notes = []
  const pinConflicts = []
  const credits = new Set()
  let conflict = false
  function find(key, label) {
    const school = layerFields[key] === 'SCHOOL_NAME'
    const layer = data[key]
    if (!layer) return
    const { match, reason } = intersect(layer, lng, lat, school ? schoolMargin : 2)
    if (!match && !reason) return
    const source = key.split('-')[0]
    credits.add(source[0].toUpperCase() + source.slice(1) + ' 市府地图 · ' + layer.retrieved + ' 下载')
    // Surrey's school district includes White Rock, its zoning layer does not.
    const expected = school && area === 'White Rock' ? 'surrey' : area.toLowerCase()
    if (match && expected && source !== expected) conflict = true
    if (reason) {
      if (key.endsWith('-zoning')) hints.zoneUncertain = true
      notes.push(label + reason + '，请核实')
    }
    // Check the two points against the same layer, not a distance cutoff.
    // A building may have several entrances. Only disagreeing, unambiguous
    // catchments invalidate that level, never a missing civic match alone.
    if (school && match && point?.lat != null && (point.lat !== lat || point.lng !== lng)) {
      const civic = intersect(layer, point.lng, point.lat, schoolMargin).match
      if (civic && civic.SCHOOL_NAME !== match.SCHOOL_NAME) {
        pinConflicts.push(label)
        return
      }
    }
    return match
  }

  const secondary = find('surrey-secondary', '中学学区')
  const elementary = find('surrey-elementary', '小学学区')
  const schoolCovered = credits.size > 0
  const zones = [
    find('burnaby-zoning', 'Burnaby 分区'),
    find('surrey-zoning', 'Surrey 分区'),
    find('vancouver-zoning', 'Vancouver 分区'),
  ].filter(Boolean)
  const plan = find('burnaby-plan', '规划用地')
  if (conflict)
    return {
      zoneUncertain: true,
      info: '坐标与房源城市不符，请核对城市和经纬度后再查学区与分区。',
    }
  if (secondary) hints.schoolHint = schoolName(secondary, 'Secondary')
  if (elementary) {
    hints.elementaryHint = schoolName(elementary, 'Elementary')
    if (hints.elementaryHint) notes.push(hints.elementaryHint)
  }
  if (pinConflicts.length) {
    notes.push(
      '坐标与市府门牌的' + pinConflicts.join('、') + '不一致，请核对位置并按学年查 School Locator',
    )
    hints.schoolPinConflict = true
    hints.zoneUncertain = true
  } else if (secondary || elementary) notes.push('地图未注明学年，请用 School Locator 查门牌')
  else if (!schoolCovered && credits.size) notes.push('本地学区未匹配，请用 School Locator 查门牌和学年')

  if (zones.length > 1) {
    notes.push('多市分区重叠，请核实所属辖区')
    hints.zoneUncertain = true
  }
  const zone = hints.zoneUncertain ? undefined : zones[0]
  const code = zone && (zone.ZONECODE ?? zone.ZONING_TEXT).trim()
  if (code) {
    hints.zoneHint = code
    if (/^CD(?:-|$)/.test(code))
      notes.push('综合开发分区，需查地块专属条款' + (zone.BY_LAW_01 ? ' · ' + zone.BY_LAW_01 : ''))
    if (zone.CD_ZONE) notes.push('CD · ' + zone.CD_ZONE)
    if (zone.OVERLAY_ZONE) notes.push('叠加分区 · ' + zone.OVERLAY_ZONE)
  }
  if (zone && !code) {
    hints.zoneUncertain = true
    notes.push('市府图层未标明分区代码，请核实地块')
  }
  if (plan?.LUDESC1) {
    notes.push('OCP 规划用途 · ' + plan.LUDESC1)
    if (plan.LUDESC2 && plan.LUDESC2 !== 'None')
      notes.push('叠加用途 · ' + plan.LUDESC2 + '，详见 OCP 条件')
    if (typeof plan.NOTES === 'string' && plan.NOTES && plan.NOTES !== 'None')
      notes.push('OCP 附加条件 · ' + plan.NOTES.trim())
  }
  if (zone || plan) notes.push('需核实现行法规与审批，不能据此确定可建规模')
  if (!credits.size) notes.push('本地地图未匹配，请按地址核实')
  if (layers.some((key) => !data[key])) {
    const missing = []
    if (!data['surrey-secondary']) missing.push('中学')
    if (!data['surrey-elementary']) missing.push('小学')
    notes.push('部分地图未加载' + (missing.length ? '，缺少' + missing.join('、') + '学区图' : ''))
  }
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
    PARKWAY: 'PKWY',
    JUNCTION: 'JCT',
  }),
)

function civicKey(address) {
  // The directional suffix is significant (e.g. BOUNDARY DR N / DR S).
  return String(address ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .replace(/ (NORTH|EAST|SOUTH|WEST)$/, (_, word) => ' ' + word[0])
    .replace(/\b[A-Z]+(?= [NESW]$|$)/, (word) => suffixes.get(word) || word)
}

function indexAddresses({ cities, retrieved }) {
  if (!cities?.length || !retrieved) throw Error('Missing civic data')
  const points = new Map()
  for (const { name, points: records } of cities) {
    for (const [address, lat, lng] of records) {
      if (!validPin(lat, lng) || typeof address !== 'string') throw Error('Invalid civic address')
      const key = name + '|' + civicKey(address)
      // Multiple official pins for the same civic address are ambiguous.
      points.set(key, points.has(key) ? null : { lat, lng })
    }
  }
  return { points, retrieved }
}

function civicPoint(data, address, city, unit) {
  const name = mapCity(city)
  if (!address || !['White Rock', 'Surrey'].includes(name)) return {}
  if (!data.civic) return { info: '本地门牌索引未加载，请填写经纬度或按地址核实。' }
  // Strip an apartment prefix only when it agrees with the separate Unit field.
  const street = civicAddress(address, unit)
  if (street === null) return { info: '单元号与地址不一致，请核对 Unit 和完整门牌。' }
  const point = data.civic.points.get(name + '|' + civicKey(street))
  if (point === null) return { info: '同一门牌有多个市府坐标，请核实地块后填写经纬度。' }
  if (!point) return {}
  return subareaWarning(point.lat, point.lng, city) || point
}

function lookupAddress(data, address, city, unit) {
  const point = civicPoint(data, address, city, unit)
  if (point.lat == null) return point
  const name = mapCity(city)
  const result = lookup(data, point.lat, point.lng, name)
  result.info =
    name +
    ' 市府门牌匹配 · ' +
    data.civic.retrieved +
    ' 下载。' +
    (unit ? '按楼栋门牌定位，未核实单元。' : '') +
    result.info
  return { ...point, ...result }
}

export async function loadGeo() {
  const data = {}
  await Promise.all(
    [...layers, 'civic'].map(async (key) => {
      try {
        const response = await fetch('/geo/' + key + '.json.gz', { redirect: 'error' })
        if (!response.ok) return
        // Vite sends Content-Encoding: gzip, which fetch has already decoded.
        // The local production server serves the original compressed bytes.
        const raw =
          response.headers.get('content-encoding') === 'gzip'
            ? await response.json()
            : await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
        data[key] = key === 'civic' ? indexAddresses(raw) : indexLayer(raw, key)
      } catch {
        // Missing or corrupt layers must not block the remaining search.
      }
    }),
  )
  return {
    lookup: (lat, lng, city, address, unit) => lookup(data, lat, lng, city, address, unit),
    lookupAddress: (address, city, unit) => lookupAddress(data, address, city, unit),
    links,
  }
}
