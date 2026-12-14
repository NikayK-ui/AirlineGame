const R = 6371
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Points along the great circle, with longitudes unwrapped so lines cross the date line cleanly. */
export function greatCircle(lat1: number, lon1: number, lat2: number, lon2: number, n = 64): [number, number][] {
  const p1 = [rad(lat1), rad(lon1)]
  const p2 = [rad(lat2), rad(lon2)]
  const d = distanceKm(lat1, lon1, lat2, lon2) / R
  const pts: [number, number][] = []
  if (d === 0) return [[lon1, lat1]]
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const A = Math.sin((1 - f) * d) / Math.sin(d)
    const B = Math.sin(f * d) / Math.sin(d)
    const x = A * Math.cos(p1[0]) * Math.cos(p1[1]) + B * Math.cos(p2[0]) * Math.cos(p2[1])
    const y = A * Math.cos(p1[0]) * Math.sin(p1[1]) + B * Math.cos(p2[0]) * Math.sin(p2[1])
    const z = A * Math.sin(p1[0]) + B * Math.sin(p2[0])
    const lat = deg(Math.atan2(z, Math.sqrt(x * x + y * y)))
    let lon = deg(Math.atan2(y, x))
    if (pts.length) {
      const prev = pts[pts.length - 1][0]
      while (lon - prev > 180) lon -= 360
      while (lon - prev < -180) lon += 360
    }
    pts.push([lon, lat])
  }
  return pts
}
