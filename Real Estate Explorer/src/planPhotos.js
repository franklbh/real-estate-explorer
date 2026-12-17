// Adjacent rows through one thick wall count as a single line.
function lineBands(ink, width, height, vertical) {
  const across = vertical ? height : width
  const minimum = Math.max(10, Math.ceil(across * 0.12))
  let bands = 0
  let previous = false
  for (let i = 0; i < (vertical ? width : height); i++) {
    let run = 0
    for (let j = 0; j < across && run < minimum; j++) {
      run = ink[vertical ? j * width + i : i * width + j] ? run + 1 : 0
    }
    const line = run >= minimum
    if (line && !previous) bands++
    previous = line
  }
  return bands
}

// A sorting hint only. A pale background and several crossing wall-like strokes
// can also occur in tables. Rotated, faint or coloured drawings may be missed.
export function looksLikePlan({ data, width, height }) {
  const count = width * height
  if (Math.min(width, height) < 40 || data.length !== count * 4) return false
  const ink = new Uint8Array(count)
  let paper = 0
  let marks = 0
  for (let i = 0; i < count; i++) {
    const p = i * 4
    const low = Math.min(data[p], data[p + 1], data[p + 2])
    const high = Math.max(data[p], data[p + 1], data[p + 2])
    if (data[p + 3] < 220 || high - low > 32) continue
    if (low >= 220) paper++
    if (high <= 165) {
      ink[i] = 1
      marks++
    }
  }
  if (paper < count * 0.65 || marks < count * 0.005 || marks > count * 0.28) return false
  const horizontal = lineBands(ink, width, height, false)
  const vertical = lineBands(ink, width, height, true)
  return horizontal >= 2 && vertical >= 2 && horizontal + vertical >= 5
}

export function validatePhoto(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file?.type)) throw new Error('请选择 PNG、JPG 或 WebP 图片。')
  if (!file.size) throw new Error('图片文件为空，请重新选择。')
  if (file.size > 15_000_000) throw new Error('单张图片不能超过 15 MB。')
}

export async function inspectPhoto(file) {
  validatePhoto(file)
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const likelyPlan = looksLikePlan(ctx.getImageData(0, 0, canvas.width, canvas.height))
    return { thumbnail: canvas.toDataURL('image/jpeg', 0.85), likelyPlan }
  } catch {
    throw new Error('无法读取图片，请检查文件是否损坏或换用较小的图片。')
  } finally {
    bitmap?.close()
  }
}
