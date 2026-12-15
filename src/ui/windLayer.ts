import type { Map as MapLibre } from 'maplibre-gl'
import { windField } from '../engine/winds'

/** Moving streaks that follow the wind, drawn on a canvas over the map. Runs only while it is switched on. */
export class WindOverlay {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private parts: { lon: number; lat: number; age: number; max: number }[] = []
  private raf = 0
  private moving = false
  private map: MapLibre
  private clock: () => { month: number; t: number }
  private dark: () => boolean
  constructor(map: MapLibre, clock: () => { month: number; t: number }, dark: () => boolean) {
    this.map = map
    this.clock = clock
    this.dark = dark
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'wind-canvas'
    map.getContainer().appendChild(this.canvas)
    this.ctx = this.canvas.getContext('2d')!
    map.on('movestart', this.onMoveStart)
    map.on('moveend', this.onMoveEnd)
    map.on('resize', this.onMoveEnd)
    this.resize()
    this.raf = requestAnimationFrame(this.frame)
  }
  private onMoveStart = () => {
    this.moving = true
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
  private onMoveEnd = () => {
    this.moving = false
    this.resize()
    this.parts = []
  }
  private resize() {
    const c = this.map.getContainer()
    const dpr = window.devicePixelRatio || 1
    this.canvas.width = c.clientWidth * dpr
    this.canvas.height = c.clientHeight * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  private spawn() {
    const b = this.map.getBounds()
    const s = Math.max(-80, b.getSouth())
    const n = Math.min(80, b.getNorth())
    return { lon: b.getWest() + Math.random() * (b.getEast() - b.getWest()), lat: s + Math.random() * (n - s), age: 0, max: 40 + Math.random() * 60 }
  }
  private frame = () => {
    this.raf = requestAnimationFrame(this.frame)
    if (this.moving) return
    const c = this.map.getContainer()
    const w = c.clientWidth
    const h = c.clientHeight
    const want = Math.min(2500, Math.round((w * h) / 300))
    while (this.parts.length < want) {
      const p = this.spawn()
      p.age = Math.floor(Math.random() * p.max)
      this.parts.push(p)
    }
    if (this.parts.length > want) this.parts.length = want
    const ctx = this.ctx
    // Fade the old trails a little each frame.
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = 'rgba(0, 0, 0, 0.94)'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    const { month, t } = this.clock()
    const zoom = this.map.getZoom()
    const step = 0.0009 * Math.pow(2, -Math.max(0, zoom - 2) * 0.8) // degrees per km/h per frame
    ctx.lineWidth = 1.5
    const dark = this.dark()
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]
      const [u, v] = windField(p.lon, p.lat, month, t)
      const a = this.map.project([p.lon, p.lat])
      p.lon += (u * step) / Math.max(0.2, Math.cos((p.lat * Math.PI) / 180))
      p.lat += v * step
      const b = this.map.project([p.lon, p.lat])
      p.age++
      if (p.age > p.max || b.x < 0 || b.y < 0 || b.x > w || b.y > h || Math.abs(p.lat) > 85) {
        this.parts[i] = this.spawn()
        continue
      }
      const speed = Math.hypot(u, v)
      ctx.strokeStyle = speedColor(speed, dark)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
  }
  remove() {
    cancelAnimationFrame(this.raf)
    this.map.off('movestart', this.onMoveStart)
    this.map.off('moveend', this.onMoveEnd)
    this.map.off('resize', this.onMoveEnd)
    this.canvas.remove()
  }
}

/** Light streaks for slow wind, blue to purple for the jet streams. */
function speedColor(kmh: number, dark: boolean): string {
  if (kmh < 40) return dark ? 'rgba(220, 230, 255, 0.55)' : 'rgba(80, 100, 130, 0.45)'
  if (kmh < 80) return 'rgba(77, 171, 247, 0.8)'
  if (kmh < 120) return 'rgba(92, 124, 250, 0.9)'
  return 'rgba(174, 62, 201, 0.95)'
}
