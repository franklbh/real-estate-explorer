// Browser checks run by npm run test:extension in the isolated, offline test profile.
import assert from 'node:assert/strict'
import { parseListings } from '../src/import.js'

// Synthetic 28-column Spreadsheet layout. Omitted fields must stay out of the preview.
const labels = Array(28).fill('')
const values = Array(28).fill('IGNORE-ME')
for (const [i, label, value] of [
  [1, 'Private Remarks'],
  [2, 'Public Remarks'],
  [3, 'Unit'],
  [4, 'Private Photo Caption'],
  [5, 'Photo Caption'],
  [6, '内部 Public Photo Description'],
  [7, 'ML #', '<a href="/ignored">M04</a>'],
  [8, 'Status', 'A'],
  [9, 'City', 'Richmond'],
  [10, 'Address', '<div>101</div><div>500 Example St</div>'],
  [11, 'FlrPlnCt', '0'],
  [12, 'Assoc Doc', '3'],
  [13, 'PicCount', '20'],
  [14, 'Price', '$870,000'],
  [15, 'URL 3', '<a href="/IGNORE-ME">https://example.test/Plan</a>'],
  [16, 'Public Photo Caption', 'Balcony <span hidden>IGNORE-ME</span>view'],
  [17, 'Tot BR', '2'],
  [18, 'Tot Baths', '1.5'],
  [19, 'TotFlArea', '1,001'],
  [20, 'Yr Blt', '2002'],
  [25, 'TypeDwel', 'APTU'],
  [27, 'Exposure'],
]) {
  labels[i] = label
  if (value) values[i] = value
}
const hidden = (i) => ([2, 3, 27].includes(i) ? ' style="display:none"' : '')
const header = labels
  .map((label, i) => `<th role="columnheader" id="g_${i}"${hidden(i)}><div>${label}</div></th>`)
  .join('')
const record = values
  .map((value, i) => `<td role="gridcell" aria-describedby="g_${i}"${hidden(i)}>${value}</td>`)
  .join('')
const second = record.replace('M04', 'M05')
const body = `<table class="ui-jqgrid-btable" role="grid">
  <tr role="row" class="jqgfirstrow">${'<td></td>'.repeat(28)}</tr>
  <tr role="row" class="jqgrow" aria-selected="false">${record}</tr>
  <tr role="row" class="jqgrow" aria-selected="true">${second}</tr>
  <tr role="row" class="jqgrow" hidden>${record.replace('M04', 'IGNORE-ME')}</tr>
  <tr role="row" class="summary"><td colspan="28">IGNORE-ME</td></tr>
  </table>`
export const spreadsheet = `<div class="ui-jqgrid" role="grid">
  <table class="ui-jqgrid-htable"><tr class="ui-jqgrid-labels ui-sortable">${header}</tr></table>
  ${body}</div>`

export async function checkSpreadsheet(table, capture) {
  await table.setContent('<iframe src="/workspace"></iframe><iframe hidden src="/sheet"></iframe>')
  const result = await capture()
  assert.equal(result.count, 2)
  assert.doesNotMatch(result.text, /IGNORE-ME/)
  assert.deepEqual(
    parseListings(result.text).listings,
    ['M04', 'M05'].map((id) => ({
      id,
      status: 'A',
      city: 'Richmond',
      address: '101 500 Example St',
      planCount: 0,
      docCount: 3,
      photoCount: 20,
      planUrl: 'https://example.test/Plan',
      photoCaption: 'Balcony view',
      price: 870000,
      beds: 2,
      baths: 1.5,
      sqft: 1001,
      yearBuilt: 2002,
      type: 'condo',
      mode: 'sale',
    })),
  )
  return result
}

export async function checkAlignment(table, capture) {
  const heading = '<tr><th>ML #</th><th>Address</th><th>Public Remarks</th></tr>'
  const row = '<tr><td>M06</td><td>2 Example St</td><td>Bright</td></tr>'
  const section = `<table>${heading}${row}`
  const reordered =
    '<tr><td>City</td><td>ML #</td><td>Private Remarks</td></tr>' +
    '<tr><td>Richmond</td><td>M07</td><td>IGNORE-ME</td></tr></table>'
  await table.setContent(section + heading + row.replace('M06', 'M07') + '</table>')
  assert.equal((await capture()).count, 2)

  for (const [reason, html] of [
    [
      'shifted cell after valid row',
      spreadsheet.replace(second, second.replace('aria-describedby="g_10"', 'aria-describedby="g_1"')),
    ],
    [
      'missing role on a visible listing after a valid row',
      spreadsheet.replace('role="row" class="jqgrow" aria-selected="true"', 'class="jqgrow"'),
    ],
    ['missing hidden marker', spreadsheet.replace('aria-describedby="g_2"', '')],
    ['duplicate heading ID', spreadsheet.replace('id="g_1"', 'id="g_2"')],
    ['extra body table', spreadsheet.replace(body, body + body)],
    ['changed section', section + heading.replace('Public', 'Private') + row + '</table>'],
    [
      'changed plain section',
      section + heading.replaceAll('th>', 'td>').replace('Public', 'Private') + row + '</table>',
    ],
    ['reordered plain section', section + reordered],
    ['ML # moved into a previously ignored column', section.replace('Address', 'Other') + reordered],
    ['shifted row', section + row.replace('<tr>', '<tr aria-colindex="2">') + '</table>'],
  ]) {
    await table.setContent(html)
    const result = await capture()
    assert.equal(result.text, undefined, reason)
    assert.match(result.error, /错位/, reason)
  }
  await table.setContent(spreadsheet + spreadsheet.replaceAll('g_', 'other_'))
  assert.match((await capture()).error, /多个结果表/)
}
