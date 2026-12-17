// Input order is north tail → arrowhead, then inside → outside. Coordinates are
// image fractions; restoring the natural aspect ratio avoids skew on tall plans.
const octants = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

export function measureDirection(points, width, height) {
  if (
    points.length !== 4 ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    return null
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
  return { direction, degrees, nearBoundary: Math.abs((degrees % 45) - 22.5) <= 3 }
}
