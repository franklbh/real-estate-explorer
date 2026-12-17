// City of Burnaby, R1 Small-Scale Multi-Unit Housing Summary Guide, July 2026.
// This screens a land-use scenario, not buildability or subdivision rights.
export const burnabyGuide =
  'https://www.burnaby.ca/sites/default/files/acquiadam/2026-10/R1-Small-Scale-Multi-Unit-Housing-Summary-Guide.pdf'
export function landReview(r) {
  if (
    !/^(?:burnaby|本拿比|本那比)$/i.test(
      String(r.city || '')
        .replace(/,?\s+BC$/i, '')
        .trim(),
    )
  )
    return null
  const code = (v) =>
    String(v || '')
      .toUpperCase()
      .replace(/[- ]/g, '')
  if (code(r.zone) !== 'R1' && code(r.zoneHint) !== 'R1') return null
  if (r.zone && r.zoneHint && code(r.zone) !== code(r.zoneHint))
    return { title: '先确认分区', detail: '挂牌资料与市府地图给出的分区不一致，暂不估算户数。' }
  if (r.multiParcel || r.type !== 'house')
    return {
      title: '先核实地块',
      detail: '需要单宗独立屋地块的面积，不能用合并面积或单套住宅面积来估算。',
    }
  if (!(r.lotSqft > 0))
    return { title: '缺少地块面积', detail: '在「核实资料」补充整宗地的面积（ft²）。' }
  const sqm = r.lotSqft * 0.09290304
  const area = sqm.toFixed(2) + ' m²'
  const guide = '仅按 R1 面积及 FTNA 初筛，仍需复核产权、退距、覆盖率等限制。'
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
