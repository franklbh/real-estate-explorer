// Build small local civic-address indexes. No queries depend on listing data.
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const areas = [
  {
    name: 'White Rock',
    source:
      'https://maps.whiterockcity.ca/server/rest/services/opendata/opendata_addintionalformats/MapServer/44',
    license: 'https://maps.whiterockcity.ca/Open%20Government%20Licence.html',
    fields: ['Addr_No', 'Street'],
    filter: { where: '1=1' },
    pageSize: 1000,
  },
  {
    name: 'Surrey',
    source: 'https://gisservices.surrey.ca/arcgis/rest/services/OpenData/MapServer/138',
    license: 'https://opendata-surrey.hub.arcgis.com/pages/55089a19491a4fe59a41e059fd8af708',
    fields: ['HOUSE_NO', 'GCROADS'],
    filter: {
      where: "ADDRESS_TYPE2='Standard Address' AND STATUS='Constructed'",
      geometryType: 'esriGeometryEnvelope',
      geometry: '-122.91,49.0,-122.73,49.067',
      inSR: 4326,
    },
    pageSize: 2000,
  },
]

async function collect({ name, source, license, fields, filter, pageSize }) {
  async function query(parameters) {
    const url = source + '/query?' + new URLSearchParams({ ...filter, f: 'json', ...parameters })
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error('HTTP ' + response.status)
    const data = await response.json()
    if (data.error) throw Error(JSON.stringify(data.error))
    return data
  }
  const { count } = await query({ returnCountOnly: true })
  if (!count || count > 25000) throw Error('Review address scope for ' + name)
  const ids = new Set(),
    points = []
  while (ids.size < count) {
    const { features } = await query({
      outFields: ['OBJECTID', ...fields].join(','),
      orderByFields: 'OBJECTID ASC',
      resultOffset: ids.size,
      resultRecordCount: pageSize,
      outSR: 4326,
      geometryPrecision: 6,
    })
    if (!features?.length) throw Error('Incomplete address download')
    for (const { attributes, geometry } of features) {
      if (ids.has(attributes.OBJECTID)) throw Error('Duplicate page')
      ids.add(attributes.OBJECTID)
      const [number, street] = fields.map((key) => attributes[key])
      if (number && street && Number.isFinite(geometry?.x) && Number.isFinite(geometry?.y))
        points.push([number + ' ' + street.trim(), geometry.y, geometry.x])
    }
  }
  if (ids.size !== count || !points.length) throw Error('Invalid address count')
  console.log(name, count, 'source records,', points.length, 'usable points')
  const attribution =
    'Contains information licensed under the Open Government License – City of ' + name + '.'
  return { name, source, license, attribution, filter, points }
}

const retrieved = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(new Date())
const cities = await Promise.all(areas.map(collect))
const bytes = gzipSync(JSON.stringify({ retrieved, cities }), { level: 9 })
await writeFile('public/geo/civic.json.gz', bytes)
console.log(retrieved, bytes.length, 'bytes')
