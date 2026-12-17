import { canonicalCity } from './engine.js'

// City of Burnaby, R1 Small-Scale Multi-Unit Housing Summary Guide, July 2026.
// This screens a land-use scenario, not buildability or subdivision rights.
export const burnabyGuide =
  'https://www.burnaby.ca/sites/default/files/acquiadam/2026-10/R1-Small-Scale-Multi-Unit-Housing-Summary-Guide.pdf'
export function landReview(r) {
  if (canonicalCity(r.city) !== 'Burnaby') return null
  const code = (v) =>
    String(v || '')
      .trim()
      .toUpperCase()
      .replace(/^R[- ]1$/, 'R1')
  if (code(r.zone) !== 'R1' && code(r.zoneHint) !== 'R1') return null
  if (r.zoneUncertain)
    return { title: '先确认分区', detail: '地图位置或分区边界有疑问，核对地块和现行分区后再估算户数。' }
  if (r.zone && r.zoneHint && code(r.zone) !== code(r.zoneHint))
    return { title: '先确认分区', detail: '挂牌资料与市府地图给出的分区不一致，暂不估算户数。' }
  if (r.multiParcel || r.assessmentMatched === false || r.type !== 'house')
    return {
      title: '先核实地块',
      detail: '请确认地块资料属于同一宗独立屋用地。合并面积或单套住宅面积不能用于估算。',
    }
  if (!Number.isFinite(r.lotSqft) || r.lotSqft <= 0)
    return { title: '缺少地块面积', detail: '在「核实资料」补充整宗地的面积（ft²）。' }
  const sqm = r.lotSqft * 0.09290304
  const area = sqm.toFixed(2) + ' m²'
  const guide =
    (r.zone ? '' : 'R1 仅来自地图，请先核实分区。') +
    '仅按 R1 面积及 FTNA 初筛，仍需复核产权、退距、覆盖率等限制。'
  if (Math.abs(sqm - 280) < 0.1 || Math.abs(sqm - 281) < 0.1)
    return { title: '面积接近临界值', detail: area + ' · 请按测量图精确核对 280 和 281 m² 两个界线。' }
  if (sqm <= 280) return { title: '3 户档 · 初筛', detail: area + ' · 不超过 280 m²。' + guide }
  if (sqm < 281 || r.ftna === false)
    return { title: '4 户档 · 初筛', detail: area + ' · 大于 280 m²。' + guide }
  if (r.ftna === true)
    return {
      title: '6 户档 · 初筛',
      detail: area + ' · 至少 281 m²，已人工确认地块全部或部分位于 FTNA。' + guide,
    }
  return {
    title: '4 户档 · 另查 6 户条件',
    detail:
      area +
      ' · 如地块全部或部分落在 Frequent Transit Network Area（FTNA），可再核实 6 户条件。' +
      (r.ftnaHint
        ? '点位落在 FTNA 内，请核对地块边界。'
        : '请在 BurnabyMap 的 Planning & Building 下查看 Frequent Transit Network Areas。') +
      guide,
  }
}
