// Input order is north tail → arrowhead, then inside → outside. Coordinates are
// image fractions; restoring the natural aspect ratio avoids skew on tall plans.
const octants = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

export function measureDirection(points, width, height) {
  if (
    !Array.isArray(points) ||
    points.length !== 4 ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    return null
  const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 1
  for (const p of points) if (!valid(p?.x) || !valid(p?.y)) return null
  const bearing = (from, to) => {
    const dx = (to.x - from.x) * width
    const dy = (to.y - from.y) * height
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return null
    // Screen y increases downwards. Bearings increase clockwise from image top.
    return (Math.atan2(dx, -dy) * 180) / Math.PI
  }
  const north = bearing(points[0], points[1])
  const outward = bearing(points[2], points[3])
  if (north === null || outward === null) return null
  const degrees = (outward - north + 360) % 360
  const direction = octants[Math.round(degrees / 45) % 8]
  // On either side of a 22.5° division, a slight marking error can change
  // the octant. Account for floating point rounding at the inclusive limits.
  const nearBoundary = Math.abs((degrees % 45) - 22.5) <= 3 + 1e-10
  const sector = Math.floor(degrees / 45)
  const between = nearBoundary ? [octants[sector], octants[(sector + 1) % 8]] : null
  return { direction, degrees, nearBoundary, between }
}
