// A common allowlist for pasted tables, CSV files and the side panel.
// Keep ambiguous headers (e.g. plain "Remarks") out of page capture.
const headings = {
  id: [
    'ML #',
    'MLS #',
    'MLS® Number',
    'ML Number',
    'MLS No',
    'ML No',
    'Listing ID',
    'Listing Number',
    'MLS ID',
  ],
  pid: ['P.I.D.#', 'PID', 'Parcel ID', 'Parcel Identifier', 'PropertyID'],
  address: ['Address', 'Street Address', 'Property Address', 'Full Address'],
  unit: ['Unit', 'Unit #', 'Unit Number', 'Suite #'],
  city: ['City', 'City Name', 'Municipality', 'City/Town'],
  area: ['Sub-Area', 'Neighbourhood', 'Neighborhood'],
  status: ['Status', 'Listing Status', 'MLS Status'],
  type: ['Property Type', 'Type of Dwelling', 'Dwelling Type', 'Property Sub Type', 'Type'],
  mode: ['Listing Mode', 'Sale or Rent', 'Transaction Type'],
  price: ['List Price', 'Current Price', 'Price', 'LP', 'LP $', 'Asking Price'],
  monthlyRent: ['Monthly Rent'],
  yearBuilt: [
    'Year Built',
    'Year Built Actual',
    'Yr Built',
    'Year Blt',
    'Yr Blt',
    'Built Year',
    'Year Constructed',
    'Construction Year',
    'Year of Construction',
  ],
  beds: [
    'Bedrooms',
    'Beds',
    'BR',
    'Bedrms',
    'Total Bedrooms',
    'Bedrooms Total',
    '# of Bedrooms',
    '# of Bdrms',
    'Bdrms',
    'Bd',
  ],
  baths: [
    'Bathrooms',
    'Baths',
    'BA',
    'Total Bathrooms',
    'Bathrooms Total',
    '# of Bathrooms',
    '# of Baths',
    'Bth',
  ],
  sqft: [
    'Sq Ft',
    'Square Feet',
    'Floor Area',
    'Living Area',
    'Total Floor Area',
    'Floor Area - Total',
    'Total Sq Ft',
    'Finished Floor Area',
    'Floor Area - Total Finished',
  ],
  lotSqft: ['Lot Area (Sq.Ft.)', 'Lot Size (Sq Ft)', 'Lot SqFt', 'Lot Size Square Feet'],
  exposure: ['Exposure', 'Directional Exp-Faces', 'BB', 'BB - Directional Exp-Faces', 'Facing'],
  rear: ['Rear Yard Exposure', 'Directional Exp Rear Yard', 'AI', 'AI - Directional Exp Rear Yard'],
  remarks: ['Public Remarks', 'Remarks Public', 'Public Remarks - English'],
  features: [
    'Features',
    'AX',
    'Features Included',
    'AX - Features Included',
    'AY',
    'Amenities',
    'AY - Amenities',
    'AQ',
    'Heating',
    'Fuel/Heating',
    'AQ - Fuel/Heating',
    'Heating Type',
  ],
  view: ['View', 'View - Specify', 'BI', 'View - Realtor.ca', 'BI - View - Realtor.ca'],
  zone: ['Zoning', 'Zoning Code', 'Zone'],
  planUrl: ['Floorplan URL', 'Floor Plan Link'],
  AX1: ['Air Conditioning', 'AX1 - Air Conditioning', 'A/C'],
  AY1: ['Air Cond./Central', 'AY1 - Air Cond./Central'],
  AQ4: ['Geothermal', 'AQ4 - Geothermal'],
  AQ5: ['Heat Pump', 'AQ5 - Heat Pump'],
  BI4: ['BI4 - Ocean'],
  BI8: ['BI8 - Water'],
  AB4: ['AB4 - Court Ordered Sale'],
}

export const directions = [
  'East',
  'North',
  'Northeast',
  'Northwest',
  'South',
  'Southeast',
  'Southwest',
  'West',
]
for (const prefix of ['BB', 'AI']) {
  directions.forEach((direction, i) => {
    const code = prefix + (i + 1)
    headings[code] = [code + ' - ' + direction]
  })
}

export const normalizeHeading = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
export const pageColumns = {}
for (const [key, labels] of Object.entries(headings)) {
  if (/^[A-Z]{2}\d$/.test(key)) labels.push(key)
  for (const label of labels) pageColumns[normalizeHeading(label)] = key
}

// Only the user's own template can supply conclusions and cross-source data.
export const fileColumns = { ...pageColumns }
const verified = {
  planDirection: ['Verified Floor Plan Direction'],
  yardDirection: ['Verified Yard Direction'],
  ftna: ['Verified FTNA'],
  planMatched: [],
  planHasNorth: [],
  assessmentMatched: [],
  multiParcel: ['Multiple Parcels', 'Multi-Parcel'],
  schoolHint: [],
  zoneHint: [],
  ac: ['Verified In-Unit AC', 'In Unit Cooling Verified'],
  ocean: ['Verified Ocean View'],
  foreclosure: ['Verified Foreclosure'],
  dock: ['Verified Private Dock'],
  school: ['Verified School', 'Verified Catchment'],
  schoolYear: ['School Year'],
  assessed: [
    'BC Assessment Total',
    'Actual Total',
    'Actual Totals',
    'Assessment Total',
    'Total Assessed Value',
    'Assessed Value',
  ],
  assessmentYear: ['Assessment Year', 'BC Assessment Year'],
  development: ['Verified Development Potential'],
  lat: ['Latitude'],
  lng: ['Longitude'],
}
for (const [key, labels] of Object.entries({ ...headings, ...verified })) {
  fileColumns[normalizeHeading(key)] = key
  for (const label of labels) fileColumns[normalizeHeading(label)] = key
}
