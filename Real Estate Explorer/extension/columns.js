// A common allowlist for pasted tables, CSV files and the side panel.
// Keep ambiguous headers (e.g. plain "Remarks") out of page capture.
export const missingValue =
  /^(?:[-—?]+|n\/?a|null|unknown|unconfirmed|tbc|tbd|未提供|未知|待核实|待确认)$/i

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
    'MLS Listing ID',
  ],
  pid: ['P.I.D.#', 'PID', 'Parcel ID', 'Parcel Identifier', 'PropertyID'],
  address: ['Address', 'Street Address', 'Property Address', 'Full Address'],
  unit: ['Unit', 'Unit #', 'Unit Number', 'Unit No.', 'Suite #', 'Suite Number'],
  city: ['City', 'City Name', 'Municipality', 'City/Town'],
  area: ['Sub-Area', 'Sub-Area/Community', 'Community', 'Neighbourhood', 'Neighborhood'],
  status: ['Status', 'Listing Status', 'MLS Status', 'ML Status'],
  type: ['Type of Dwelling', 'TypeDwel', 'Dwelling Type', 'Property Sub Type', 'Type', 'Dwelling'],
  listingType: ['Property Type', 'Property Class', 'Listing Type', 'Listing Class', 'Class'],
  mode: ['Listing Mode', 'Sale or Rent', 'Transaction Type'],
  price: ['List Price', 'Current Price', 'Price', 'LP', 'LP $', 'Asking Price'],
  monthlyRent: ['Monthly Rent', 'Rent Per Month', 'Monthly Rental Rate'],
  rentalStatus: ['Rental Status'],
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
    'Tot BR',
    'Bedrooms Total',
    '# of Bedrooms',
    '# of Bdrms',
    'Bdrms',
    'Bd',
    'Beds Total',
    'Total Beds',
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
    'Baths Total',
    'Total Baths',
    'Tot Baths',
    '# of Bth (Full + Half)',
  ],
  sqft: [
    'Sq Ft',
    'Square Feet',
    'Floor Area',
    'Living Area',
    'Total Floor Area',
    'TotFlArea',
    'Floor Area - Total',
    'Total Sq Ft',
    'Finished Floor Area',
    'Floor Area - Total (Sq.Ft.)',
    'Total Finished Floor Area',
    'Total Finished Area',
    'Floor Area - Total Finished',
  ],
  lotSqft: ['Lot Area (Sq.Ft.)', 'Lot Size (Sq Ft)', 'Lot SqFt', 'Lot Size Square Feet'],
  exposure: ['Exposure', 'Directional Exp-Faces', 'BB', 'BB - Directional Exp-Faces', 'Facing'],
  rear: ['Rear Yard Exposure', 'Directional Exp Rear Yard', 'AI', 'AI - Directional Exp Rear Yard'],
  remarks: ['Public Remarks', 'PublicRmrk', 'Remarks Public', 'Public Remarks - English'],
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
  view: ['View', 'View - Specify', 'VwSpecify', 'BI', 'View - Realtor.ca', 'BI - View - Realtor.ca'],
  zone: ['Zoning', 'Zoning Code', 'Zone'],
  planUrl: ['Floorplan URL', 'Floor Plan Link', 'Floor Plan URL 1', 'URL 3'],
  planCount: ['Floor Plans Count', 'Floor Plan Count', 'FlrPlnCt'],
  docCount: ['Associated Document Count', 'Associated Documents Count', 'Assoc Doc'],
  photoCount: ['Picture Count', 'PicCount', 'Photo Count', 'Photos Count'],
  photoCaption: ['Public Photo Caption', 'Public Photo Description'],
}

export const featureTags = {
  AX1: 'Air Conditioning',
  AY1: 'Air Cond./Central',
  AQ4: 'Geothermal',
  AQ5: 'Heat Pump',
  BI4: 'Ocean',
  BI8: 'Water',
  AB4: 'Court Ordered Sale',
  AO12: 'Marina Nearby',
  AO22: 'Waterfront Property',
}

for (const [code, label] of Object.entries(featureTags)) headings[code] = [label, code + ' - ' + label]
headings.AX1.push('A/C')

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

// Keep letters in all languages so e.g. a restricted heading cannot collapse to a public one.
// Chrome serializes the capture function without its imports. Keep its comparison in sync.
export const normalizeHeading = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
export const pageColumns = {}
for (const [key, labels] of Object.entries(headings)) {
  if (/^[A-Z]{2}\d+$/.test(key)) labels.push(key)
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
