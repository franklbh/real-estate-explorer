// Run manually from the project root. No listing fields are used by this updater.
import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const surrey = {
  root: 'https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer',
  attribution: 'Contains information licensed under the Open Government License – City of Surrey.',
  license: 'https://opendata-surrey.hub.arcgis.com/pages/55089a19491a4fe59a41e059fd8af708',
}
const burnaby = {
  root: 'https://gis.burnaby.ca/arcgis/rest/services/OpenData/OpenData1/MapServer',
  attribution: 'Contains information licensed under the Open Government Licence – Burnaby.',
  license: 'https://data.burnaby.ca/pages/open-government-licence',
}
const sources = [
  ['surrey-secondary', surrey, 159, 'SCHOOL_NAME'],
  ['surrey-elementary', surrey, 157, 'SCHOOL_NAME'],
  ['surrey-zoning', surrey, 239, 'ZONING_TEXT,BY_LAW_01'],
  ['burnaby-zoning', burnaby, 8, 'ZONECODE,CD_ZONE,OVERLAY_ZONE'],
  ['burnaby-plan', burnaby, 11, 'LUDESC1,LUDESC2,NOTES'],
]

async function query(source, params) {
  const url = source + '/query?' + new URLSearchParams({ where: '1=1', ...params })
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) })
  if (!response.ok) throw Error(source + ' HTTP ' + response.status)
  const data = await response.json()
  if (data.error) throw Error(JSON.stringify(data.error))
  return data
}

async function download([name, { root, attribution, license }, id, fields]) {
  const source = root + '/' + id
  const { count } = await query(source, { f: 'json', returnCountOnly: true })
  const features = []
  while (features.length < count) {
    const page = await query(source, {
      f: 'geojson',
      outSR: 4326,
      geometryPrecision: 6,
      returnGeometry: true,
      outFields: 'OBJECTID,' + fields,
      orderByFields: 'OBJECTID ASC',
      resultOffset: features.length,
      resultRecordCount: 1800,
    })
    if (!page.features?.length) throw Error('Incomplete page from ' + source)
    features.push(...page.features)
  }
  return encode(name, source, attribution, license, count, features, fields)
}

async function vancouverZoning() {
  const source =
    'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/zoning-districts-and-labels'
  const attribution = 'Contains information licensed under the Open Government Licence – Vancouver.'
  const license = 'https://opendata.vancouver.ca/pages/licence/'
  const metadata = await (await fetch(source)).json()
  const { features } = await (await fetch(source + '/exports/geojson')).json()
  for (const feature of features) {
    const { object_id, zoning_district } = feature.properties
    feature.properties = { OBJECTID: object_id, ZONECODE: zoning_district }
    const round = (list) => list.map((x) => (Array.isArray(x) ? round(x) : Number(x.toFixed(6))))
    if (feature.geometry) feature.geometry.coordinates = round(feature.geometry.coordinates)
  }
  return encode(
    'vancouver-zoning',
    source,
    attribution,
    license,
    metadata.metas.default.records_count,
    features,
    'ZONECODE',
  )
}

function encode(name, source, attribution, license, count, features, fields) {
  if (
    !count ||
    count !== features.length ||
    count !== new Set(features.map((f) => f.properties.OBJECTID)).size
  )
    throw Error('Check missing or repeated features in ' + name)
  const omittedIds = []
  for (const feature of features) {
    const geometry = feature.geometry
    if (!geometry?.coordinates?.length) {
      omittedIds.push(feature.properties.OBJECTID)
      continue
    }
    if (!['Polygon', 'MultiPolygon'].includes(geometry.type))
      throw Error('Missing polygon in ' + name + ' #' + feature.properties.OBJECTID)
    for (const key of fields.split(',')) {
      if (!(key in feature.properties)) throw Error('Missing field ' + key)
    }
  }
  const retrieved = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(
    new Date(),
  )
  if (omittedIds.length) console.warn(name, 'empty geometry, omitted IDs', omittedIds)
  if (omittedIds.length >= count) throw Error('No usable geometry in ' + name)
  const data = {
    type: 'FeatureCollection',
    source,
    attribution,
    license,
    retrieved,
    omittedIds,
    features: features.filter((f) => f.geometry?.coordinates?.length),
  }
  const bytes = gzipSync(JSON.stringify(data), { level: 9 })
  console.log(name, retrieved, count, bytes.length, 'bytes')
  return [name, bytes]
}

await mkdir('public/geo', { recursive: true })
const snapshots = [await vancouverZoning()]
for (const source of sources) snapshots.push(await download(source))
// Keep the previous snapshots if a page is incomplete or a request fails.
for (const [name, bytes] of snapshots) await writeFile('public/geo/' + name + '.json.gz', bytes)
