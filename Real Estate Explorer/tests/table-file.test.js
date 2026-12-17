import test from 'node:test'
import assert from 'node:assert/strict'
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js'
import { readTableFile } from '../src/tableFile.js'

const table = 'MLS® #\tAddress\r\nR1\t示例街\r\n'
const listingName = 'ListingsResidential Attached-Residential Attached.txt'

async function archive(entries, options = {}) {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false, ...options })
  for (const [name, text] of Object.entries(entries)) await writer.add(name, new TextReader(text))
  return new File([await writer.close()], 'export.TMP.csv', { type: 'text/csv' })
}

test('plain text keeps UTF-8, delimiters and line breaks, removing only the leading BOM', async () => {
  for (const name of ['list.csv', 'list.tsv', 'list.txt']) {
    assert.equal(await readTableFile(new File(['\uFEFF', table], name)), table)
  }
  assert.equal(await readTableFile(new File(['PK,Address\n1,A'], 'list.csv')), 'PK,Address\n1,A')
})

test('recognizes a deflated Paragon ZIP by signature despite the CSV extension and MIME type', async () => {
  const file = await archive({ 'photos/1.jpg': 'photo', [listingName]: '\uFEFF' + table })
  assert.equal(await readTableFile(file), table)
  const stored = await archive({ 'nested/table.TSV': table }, { level: 0 })
  assert.equal(await readTableFile(new File([stored], 'export.zip')), table)
})

test('requires exactly one table, even across nested directories', async () => {
  for (const entries of [{}, { '1.jpg': 'photo' }, { 'a.csv': table, 'nested/b.TXT': table }]) {
    await assert.rejects(readTableFile(await archive(entries)), /只能有一个/)
  }
})

test('rejects truncated and corrupt ZIPs instead of returning partial data', async () => {
  const file = await archive({ 'a.txt': table }, { level: 0 })
  await assert.rejects(readTableFile(file.slice(0, -10)), /无法读取 ZIP/)
  const bytes = Buffer.from(await file.arrayBuffer())
  const start = bytes.indexOf(table)
  assert.ok(start >= 0)
  bytes[start] ^= 1
  await assert.rejects(readTableFile(new File([bytes], 'test.csv')), /无法读取 ZIP/)
})

test('limits both uploaded bytes and decompressed bytes, including understated ZIP sizes', async () => {
  const oversized = 'X'.repeat(15_000_001)
  await assert.rejects(readTableFile(new File([oversized], 'test.txt')), /15 MB/)
  const zip = await archive({ 'a.txt': oversized }, { dataDescriptor: false })
  assert.ok(zip.size < 15_000_000)
  await assert.rejects(readTableFile(zip), /解压后的表格不能超过 15 MB/)

  // Understate the uncompressed byte count in both the local header and central directory.
  const bytes = Buffer.from(await zip.arrayBuffer())
  const directory = bytes.indexOf('PK\x01\x02')
  assert.ok(directory > 0)
  bytes.writeUInt32LE(1, 22)
  bytes.writeUInt32LE(1, directory + 24)
  await assert.rejects(readTableFile(new File([bytes], 'test.csv')), /无法读取 ZIP/)
})
