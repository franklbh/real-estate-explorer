const maxBytes = 15_000_000
const chooseOne = 'ZIP 中需要且只能有一个 CSV、TSV 或 TXT 表格。请解压后单独选择表格。'

class TableFileError extends Error {}

async function readZip(file) {
  const { BlobReader, TextWriter, ZipReader } = await import('@zip.js/zip.js/lib/zip-core-native.js')
  const zip = new ZipReader(new BlobReader(file), { useWebWorkers: false, checkCrc32: true })
  try {
    let table
    for await (const entry of zip.getEntriesGenerator()) {
      if (entry.directory || !/\.(csv|tsv|txt)$/i.test(entry.filename)) continue
      if (table) throw new TableFileError(chooseOne)
      table = entry
    }
    if (!table) throw new TableFileError(chooseOne)
    // zip.js also aborts the stream if actual output exceeds this declared size.
    if (table.uncompressedSize > maxBytes) throw new TableFileError('解压后的表格不能超过 15 MB。')
    return await table.getData(new TextWriter())
  } finally {
    await zip.close()
  }
}

export async function readTableFile(file) {
  if (file.size > maxBytes) throw new TableFileError('请选择 15 MB 以内的文件。')
  let isZip = false
  try {
    // Paragon can name a ZIP archive *.TMP.csv and give it a CSV MIME type.
    const header = await file.slice(0, 4).text()
    isZip = ['PK\x03\x04', 'PK\x05\x06', 'PK\x07\x08'].includes(header) || /\.zip$/i.test(file.name)
    return isZip ? await readZip(file) : await file.text()
  } catch (error) {
    if (error instanceof TableFileError) throw error
    throw new TableFileError(
      isZip ? '无法读取 ZIP，请重新导出或解压后选择表格。' : '无法读取文件，请改用粘贴。',
    )
  }
}
