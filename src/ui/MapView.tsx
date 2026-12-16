import { EventNote, eventsAt } from './EventNote'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { feature } from 'topojson-client'
import type { Topology } from 'topojson-specification'
import { AIRPORTS, aircraft, airport } from '../engine/data'
import { isFreighter, sizeOf } from '../engine/cargo'
import { greatCircle } from '../engine/geo'
import { dayFraction } from '../engine/actions'
import { routeRightsProblem } from '../engine/rules'
import { partnerIds, rivalName } from '../engine/ai'
import type { AircraftType, GameState, Livery } from '../engine/types'
import type { RangeCircle } from './uiState'
import { ICON_KINDS, iconKind, planeIcon } from './planeIcons'
import { SUB_DEFAULT_COLOR } from '../engine/subsidiary'
import { WEATHER_COLOR, lightSources, lightsGeo, nightGeo, sunAltitude, sunPos, weatherIcon, boltIcon } from './mapArt'
import { AIRPORT_PAX } from '../engine/airportTraffic'
import { itczLat, rainCellsAt, setStorms, allPressureSystemsAt, rainPoints, snowAtAirport } from '../engine/winds'
import { WindOverlay } from './windLayer'
import { alongTrack, flightTrack } from './tracks'
import { liveryOf, logoImage } from './Livery'
import type { WeatherKind } from '../engine/types'
import { useGame } from '../game'

maplibregl.setWorkerUrl(workerUrl)

/** Self-contained base map: countries from Natural Earth (world-atlas), no tile server needed. */
const STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'sea', type: 'background', paint: { 'background-color': '#cfe3f3' } }],
}

/** Map colours for the light and the dark look. */
function applyMapTheme(m: maplibregl.Map, dark: boolean) {
  const set = (layer: string, prop: string, value: unknown) => {
    if (m.getLayer(layer)) m.setPaintProperty(layer, prop as never, value as never)
  }
  const halo = dark ? '#1b222b' : '#fff'
  set('sea', 'background-color', dark ? '#0e1a26' : '#cfe3f3')
  set('land', 'fill-color', dark ? '#242c36' : '#f8f9fa')
  set('borders', 'line-color', dark ? '#6b7c8f' : '#ced4da')
  set('borders', 'line-width', dark ? ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.3] : 0.6)
  set('airports', 'circle-stroke-color', halo)
  set('airports', 'circle-color', ['case', ['==', ['get', 'kind'], 2], '#f08c00', ['==', ['get', 'kind'], 1], '#3b8fe0', ['==', ['get', 'no'], 1], dark ? '#39434f' : '#dee2e6', ['==', ['get', 'size'], 'L'], dark ? '#c3cad3' : '#495057', dark ? '#7d8894' : '#868e96'])
  set('airport-labels', 'text-color', dark ? '#d5dbe2' : '#343a40')
  for (const l of ['airport-labels', 'events-label', 'climate-label']) set(l, 'text-halo-color', halo)
  set('climate-label', 'text-color', dark ? '#91a7ff' : '#4263eb')
  // Many thin night bands are stacked, so each one is faint.
  set('night', 'fill-opacity', dark ? 0.03 : 0.0175)
  set('lights-glow', 'circle-color', dark ? '#ffa94d' : '#f59f00')
  set('lights-glow', 'circle-opacity', ['*', ['get', 'b'], dark ? 0.75 : 0.6])
  set('lights-halo', 'circle-opacity', ['*', ['get', 'b'], dark ? 0.28 : 0.2])
  set('lights-city', 'circle-color', dark ? '#ffe8a3' : '#fab005')
  set('lights-city', 'circle-opacity', ['*', ['get', 'b'], dark ? 0.95 : 0.85])
  set('night', 'fill-color', dark ? '#000000' : '#0b1d3a')
}

async function addCountries(m: maplibregl.Map, dark: boolean) {
  const topo = (await import('world-atlas/countries-50m.json')).default as unknown as Topology
  const geo = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection
  // Unwrap rings that cross the date line and keep away from the poles, so polygons draw cleanly.
  const fixRing = (ring: number[][]) => {
    let prev = ring[0][0]
    return ring.map(([lon, lat]) => {
      while (lon - prev > 180) lon -= 360
      while (lon - prev < -180) lon += 360
      prev = lon
      return [lon, Math.max(-85, Math.min(85, lat))]
    })
  }
  for (const f of geo.features) {
    const g = f.geometry
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map(fixRing)
    else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((poly) => poly.map(fixRing))
  }
  m.addSource('countries', { type: 'geojson', data: geo })
  // Land and borders go right above the sea, under everything else (weather circles, night, routes).
  const above = m.getStyle().layers.find((l) => l.id !== 'sea')?.id
  m.addLayer({ id: 'land', type: 'fill', source: 'countries', paint: { 'fill-color': '#f8f9fa' } }, above)
  // Borders go just above the night shading, so they stay visible at night.
  const overNight = m.getLayer('lights-halo') ? 'lights-halo' : above
  m.addLayer({ id: 'borders', type: 'line', source: 'countries', paint: { 'line-color': '#ced4da', 'line-width': 0.6 } }, overNight)
  applyMapTheme(m, dark)
}

function airportsGeo(s: GameState) {
  const bases = new Set(s.bases.map((b) => b.iata))
  const served = new Set(s.routes.flatMap((r) => [r.from, r.to]))
  const forbidden = forbiddenSet(s)
  return {
    type: 'FeatureCollection' as const,
    features: AIRPORTS.map((a) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [a.lon, a.lat] },
      properties: {
        iata: a.iata, size: a.size, kind: bases.has(a.iata) ? 2 : served.has(a.iata) ? 1 : 0, no: forbidden.has(a.iata) ? 1 : 0,
        // snow today at one of your airports: a snowflake marks it
        snow: served.has(a.iata) && snowAtAirport(s, a.iata) > 0.08 ? 1 : 0,
      },
    })),
  }
}

const pathCache = new Map<string, [number, number][]>()
function path(from: string, to: string) {
  const k = from + to
  let p = pathCache.get(k)
  if (!p) {
    const a = airport(from)
    const b = airport(to)
    p = greatCircle(a.lat, a.lon, b.lat, b.lon, 80)
    pathCache.set(k, p)
  }
  return p
}

/** Route colour by flights per week: blue for a few, through green and yellow, to red for very busy routes. */
export const FREQ_STOPS: [number, string][] = [[1, '#1c7ed6'], [7, '#15aabf'], [14, '#40c057'], [28, '#fab005'], [49, '#fd7e14'], [70, '#e03131']]
const FREQ_COLOR = ['interpolate', ['linear'], ['get', 'weekly'], ...FREQ_STOPS.flat()] as unknown as string

function routesGeo(s: GameState, selected: string | null) {
  return {
    type: 'FeatureCollection' as const,
    features: s.routes.map((r) => {
      let weekly = 0
      for (const p of s.planes) for (const a of p.schedule) if (a.routeId === r.id) weekly += a.weekly
      const used = weekly > 0
      return {
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: path(r.from, r.to) },
        properties: { id: r.id, used: used ? 1 : 0, sel: r.id === selected ? 1 : 0, weekly },
      }
    }),
  }
}

/** Icon size on the map from the size of the aircraft: a 19-seater is small, a jumbo is big. */
function planeScale(t: AircraftType): number {
  const n = sizeOf(t)
  return Math.max(0.35, Math.min(1.25, 0.25 + Math.sqrt(n) * 0.045))
}

function planesGeo(s: GameState, showers: boolean) {
  const frac = dayFraction(s, Date.now())
  const now = s.day + frac
  const features = []
  for (const p of s.planes) {
    if (p.status !== 'active' || p.schedule.length === 0) continue
    const a = p.schedule[(s.day + p.id.length) % p.schedule.length]
    const r = s.routes.find((x) => x.id === a.routeId)
    if (!r) continue
    const trips = Math.max(1, a.weekly / 7)
    const offset = (parseInt(p.id.slice(1), 10) * 0.37) % 1
    const phase = (frac * trips + offset) % 1
    const t = aircraft(p.typeId)
    // Out and back fly their own tracks: bent by the jet stream and around showers.
    const back = phase >= 0.5
    const pts = back ? flightTrack(r.to, r.from, s.day, now, showers) : flightTrack(r.from, r.to, s.day, now, showers)
    const { at, bearing } = alongTrack(pts, back ? phase * 2 - 1 : phase * 2)
    features.push({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: at },
      properties: { bearing, scale: planeScale(t), icon: `${isFreighter(p) ? 'pc' : p.sub ? 'ps' : 'pp'}-${iconKind(t)}`, route: r.id },
    })
  }
  return { type: 'FeatureCollection' as const, features }
}

/** The tracks flown today on the selected route, as thin dashed lines beside the straight route line. */
function tracksGeo(s: GameState, selected: string | null, showers: boolean) {
  const r = s.routes.find((x) => x.id === selected)
  if (!r) return { type: 'FeatureCollection' as const, features: [] }
  const now = s.day + dayFraction(s, Date.now())
  return {
    type: 'FeatureCollection' as const,
    features: [flightTrack(r.from, r.to, s.day, now, showers), flightTrack(r.to, r.from, s.day, now, showers)].map((pts) => ({
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: pts },
      properties: {},
    })),
  }
}

function ring(lat: number, lon: number, km: number): [number, number][] {
  const R = 6371
  const lat1 = (lat * Math.PI) / 180
  const lon1 = (lon * Math.PI) / 180
  const d = Math.min(km, 5000) / R
  const pts: [number, number][] = []
  let prev = lon
  for (let i = 0; i <= 72; i++) {
    const brg = (i / 72) * 2 * Math.PI
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg))
    let lo = ((lon1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2))) * 180) / Math.PI
    while (lo - prev > 180) lo -= 360
    while (lo - prev < -180) lo += 360
    prev = lo
    pts.push([lo, Math.max(-85, Math.min(85, (lat2 * 180) / Math.PI))])
  }
  return pts
}

const EVENT_COLOR: Record<string, string> = { storm: '#5f3dc4', boom: '#2f9e44', recession: '#e8590c', closure: '#c92a2a', fuelCrisis: '#e67700', strike: '#c2255c' }

/** Shower cells right now (they grow, fade and drift), as heat map points, plus a label on the rain belt. */
/** Each thunderstorm flashes in one of these steps of the flash timer. */
const FLASH_PHASES = 9

function climateGeo(s: GameState, on: boolean, t: (k: string) => string, wind = false) {
  const features: GeoJSON.Feature[] = []
  const now = s.day + dayFraction(s, Date.now())
  setStorms(s.events)
  // With the wind on, an L marks each low and an H each high, like on a weather map.
  if (wind) {
    for (const p of allPressureSystemsAt(now)) {
      if (p.speed < 15) continue
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { kind: 'press', text: p.kind === 'low' ? 'L' : 'H', low: p.kind === 'low' ? 1 : 0 } })
    }
  }
  if (on) {
    const cells = rainCellsAt(now)
    for (const p of rainPoints(cells)) features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { kind: p.kind ?? (p.snow ? 'snow' : p.cb ? 'storm' : 'rain'), w: p.w } })
    // Lightning in the strong thunderstorms: each flashes now and then, at its own moment (see the flash timer).
    for (const c of cells) {
      if (!c.cb || c.snow || c.strength < 0.45) continue
      const ph = c.seed % FLASH_PHASES
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lon + ((c.seed % 7) - 3) * 0.08 * c.size, c.lat + ((c.seed % 5) - 2) * 0.1 * c.size] }, properties: { kind: 'flash', ph } })
    }
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [-30, itczLat(s.day % 365) - 7] }, properties: { kind: 'label', text: t('map.itcz') } })
  }
  return { type: 'FeatureCollection' as const, features }
}

/** Day and night at the current moment of the game day. */
/** Your planes on the map wear the tail colour, unless it is too pale to see. */
function mapPlaneColor(l: Livery | undefined): string {
  const v = liveryOf(l)
  const n = parseInt(v.tail.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.85 ? v.accent : v.tail
}

function basesGeo(s: GameState) {
  return {
    type: 'FeatureCollection' as const,
    features: s.bases.map((b) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [airport(b.iata).lon, airport(b.iata).lat] }, properties: {} })),
  }
}

/** City and airport lights in the part of the world where it is night. */
function lightsNow(s: GameState, on: boolean) {
  if (!on) return { type: 'FeatureCollection' as const, features: [] }
  return lightsGeo(lightSources(AIRPORTS, AIRPORT_PAX), dayFraction(s, Date.now()), s.day % 365, new Set(s.bases.map((b) => b.iata)))
}

function nightNow(s: GameState, on: boolean) {
  if (!on) return { type: 'FeatureCollection' as const, features: [] }
  return nightGeo(dayFraction(s, Date.now()), s.day % 365)
}

/** Events with a region (storms, closures, booms, regional recessions) as circles. */
function eventsGeo(s: GameState, on: boolean) {
  const features: GeoJSON.Feature[] = []
  if (on) {
    for (const e of s.events) {
      if (!e.region) continue
      const pts = ring(e.region.lat, e.region.lon, e.region.radius)
      const w = e.kind === 'storm' ? ((e.weather ?? 'storm') as WeatherKind) : null
      const color = w ? WEATHER_COLOR[w] : e.organizer ? '#f59f00' : EVENT_COLOR[e.kind] ?? '#495057'
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: { color } })
      const spin = w === 'hurricane' || w === 'typhoon' || w === 'cyclone'
      // Storms on the southern half of the world turn the other way.
      const rot = spin ? ((e.region.lat < 0 ? 1 : -1) * Date.now() / 25) % 360 : 0
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [e.region.lon, e.region.lat] }, properties: { color, label: (w ?? (e.organizer ? 'event' : e.kind)) + '|' + e.endDay, icon: w ? 'wx-' + w : '', rot } })
    }
  }
  return { type: 'FeatureCollection' as const, features }
}

/** Routes of the computer airlines: all of them, your partners, or one chosen airline. */
function rivalsGeo(s: GameState, all: boolean, allies: boolean, focus: string | null) {
  const features: GeoJSON.Feature[] = []
  const partners = partnerIds(s)
  for (const ai of s.ai) {
    const kind = ai.id === focus ? 'focus' : allies && partners.has(ai.id) ? 'ally' : all && !focus ? 'rival' : null
    if (!kind) continue
    const color = kind === 'ally' ? s.alliances.find((a) => a.id === ai.alliance)?.color ?? ai.color : ai.color
    for (const r of ai.routes) {
      features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: path(ai.hub, r.to) }, properties: { color, kind } })
    }
  }
  return { type: 'FeatureCollection' as const, features }
}

/** Airports you may not fly to from any of your bases under the traffic rights. */
let forbiddenCache = { key: '', set: new Set<string>() }
function forbiddenSet(s: GameState): Set<string> {
  if (s.settings.trafficRights !== 'realistic') return new Set()
  const key = Math.floor(s.day / 30) + ':' + s.bases.map((b) => b.iata).join(',')
  if (forbiddenCache.key === key) return forbiddenCache.set
  const set = new Set<string>()
  for (const a of AIRPORTS) if (s.bases.every((b) => b.iata === a.iata || routeRightsProblem(s, b.iata, a.iata))) if (!s.bases.some((b) => b.iata === a.iata)) set.add(a.iata)
  forbiddenCache = { key, set }
  return set
}

function circleGeo(r: RangeCircle | null) {
  if (!r) return { type: 'FeatureCollection' as const, features: [] as GeoJSON.Feature[] }
  const a = airport(r.iata)
  const R = 6371
  const lat1 = (a.lat * Math.PI) / 180
  const lon1 = (a.lon * Math.PI) / 180
  const d = Math.min(r.km, 19900) / R
  const pts: [number, number][] = []
  let prev = a.lon
  for (let i = 0; i <= 180; i++) {
    const brg = (i / 180) * 2 * Math.PI
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg))
    const lon2 = lon1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2))
    let lon = (lon2 * 180) / Math.PI
    while (lon - prev > 180) lon -= 360
    while (lon - prev < -180) lon += 360
    prev = lon
    pts.push([lon, Math.max(-85, Math.min(85, (lat2 * 180) / Math.PI))])
  }
  const kmToPole = (90 - a.lat) * 111.2
  const kmToSouth = (a.lat + 90) * 111.2
  const ring = [...pts]
  const north = r.km > kmToPole
  const south = r.km > kmToSouth
  // A circle around a pole cannot close on a flat map: close it along the top or bottom edge instead.
  if (north && !south) ring.push([pts[pts.length - 1][0], 85], [pts[0][0], 85])
  if (south && !north) ring.push([pts[pts.length - 1][0], -85], [pts[0][0], -85])
  const features: GeoJSON.Feature[] = [{ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: {} }]
  if (!(north && south)) features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} })
  return { type: 'FeatureCollection' as const, features }
}

interface Props {
  s: GameState
  tick: number
  range: RangeCircle | null
  selectedRoute: string | null
  onAirport: (iata: string) => void
  onRoute: (id: string) => void
  /** A click on empty map: nothing under the pointer, so the selected route lets go. */
  onEmpty?: () => void
  focusAirline: string | null
  onFocusAirline: (id: string | null) => void
  /** Whose airline the map shows ('me', or the profile key of the airline you watch along with). */
  viewKey?: string
  /** Shown on top of the map (the bar while watching another airline). */
  banner?: ReactNode
}

export function MapView({ s, tick, range, selectedRoute, onAirport, onRoute, onEmpty, focusAirline, onFocusAirline, viewKey = 'me', banner }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const { t, date, dark } = useGame()
  const darkRef = useRef(dark)
  darkRef.current = dark
  const [showRivals, setShowRivals] = useState(() => localStorage.getItem('airline-game-rivals') === '1')
  const [showAllies, setShowAllies] = useState(() => localStorage.getItem('airline-game-allies') === '1')
  const [showEvents, setShowEvents] = useState(() => localStorage.getItem('airline-game-events') !== '0')
  const [showNight, setShowNight] = useState(() => localStorage.getItem('airline-game-night') !== '0')
  const [showRain, setShowRain] = useState(() => localStorage.getItem('airline-game-rain') !== '0')
  const [showWind, setShowWind] = useState(() => localStorage.getItem('airline-game-wind') === '1')
  const sRef = useRef(s)
  sRef.current = s
  // On phones the legend starts folded; the fold button is only shown there (CSS).
  // A note on the map about the events at the airport you clicked.
  const [noteAt, setNoteAt] = useState<string | null>(null)
  const [legendOpen, setLegendOpen] = useState(() => !window.matchMedia('(max-width: 800px)').matches)
  const evText = (geo: ReturnType<typeof eventsGeo>) => {
    for (const f of geo.features) {
      const p = f.properties as { label?: string; text?: string }
      if (p.label) {
        const [kind, end] = p.label.split('|')
        p.text = t('map.ev.' + kind) + '\n' + t('map.evUntil', { date: date(Number(end) - 1) })
      }
    }
    return geo
  }
  const ready = useRef(false)
  const cb = useRef({ onAirport, onRoute, onEmpty })
  cb.current = { onAirport, onRoute, onEmpty }

  useEffect(() => {
    if (!el.current) return
    const home = airport(s.settings.homeIata)
    const m = new maplibregl.Map({ container: el.current, style: STYLE, center: [home.lon, home.lat], zoom: 3.2, minZoom: 1, renderWorldCopies: true, attributionControl: { compact: true, customAttribution: 'Natural Earth · OurAirports' } })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    m.on('load', () => {
      for (const k of ICON_KINDS) {
        m.addImage(`pp-${k}`, planeIcon(k, mapPlaneColor(s.livery)), { pixelRatio: 4 })
        m.addImage(`pc-${k}`, planeIcon(k, '#e8590c'), { pixelRatio: 4 })
        m.addImage(`ps-${k}`, planeIcon(k, s.subsidiary?.color ?? SUB_DEFAULT_COLOR), { pixelRatio: 4 })
      }
      m.addSource('routes', { type: 'geojson', data: routesGeo(s, selectedRoute) })
      m.addSource('airports', { type: 'geojson', data: airportsGeo(s) })
      m.addSource('mybases', { type: 'geojson', data: basesGeo(s) })
      m.addSource('planes', { type: 'geojson', data: planesGeo(s, showRain) })
      m.addSource('tracks', { type: 'geojson', data: tracksGeo(s, selectedRoute, showRain) })
      m.addSource('range', { type: 'geojson', data: circleGeo(range) })
      m.addSource('rivals', { type: 'geojson', data: rivalsGeo(s, showRivals, showAllies, focusAirline) })
      m.addSource('events', { type: 'geojson', data: evText(eventsGeo(s, showEvents)) })
      m.addSource('night', { type: 'geojson', data: nightNow(s, showNight) })
      m.addSource('lights', { type: 'geojson', data: lightsNow(s, showNight) })
      m.addSource('climate', { type: 'geojson', data: climateGeo(s, showRain, t, showWind) })
      // Ordinary (layered) rain: soft purple, blue and green, never a red heart. Planes fly straight through it.
      m.addLayer({
        id: 'rain', type: 'heatmap', source: 'climate', filter: ['==', ['get', 'kind'], 'rain'],
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 5, 1.6],
          'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, 7, 3, 18, 6, 100],
          'heatmap-opacity': 0.7,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.08, 'rgba(95,61,196,0.3)', 0.25, 'rgba(28,126,214,0.75)', 0.55, '#51cf66', 1, '#2f9e44'],
        },
      })
      // Thunderstorms (cumulonimbus) look like a satellite picture: blue at the edges, through green and yellow to red
      // in the heart. Planes fly round these.
      m.addLayer({
        id: 'storm', type: 'heatmap', source: 'climate', filter: ['==', ['get', 'kind'], 'storm'],
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 5, 1.6],
          'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, 7, 3, 18, 6, 100],
          'heatmap-opacity': 0.8,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.08, 'rgba(95,61,196,0.35)', 0.2, '#1c7ed6', 0.4, '#37b24d', 0.6, '#fcc419', 0.8, '#f76707', 1, '#e03131'],
        },
      })
      // Snow: pale blue at the edges to white in the heart, like snow on a radar picture.
      m.addLayer({
        id: 'snowfall', type: 'heatmap', source: 'climate', filter: ['==', ['get', 'kind'], 'snow'],
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 5, 1.6],
          'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, 7, 3, 18, 6, 100],
          'heatmap-opacity': 0.9,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.08, 'rgba(116,192,252,0.35)', 0.25, '#74c0fc', 0.5, '#a5d8ff', 0.75, '#e7f5ff', 1, '#ffffff'],
        },
      })
      // Freezing rain: pink to magenta, as on winter radar pictures. Fog: a soft grey veil. Dust: a sandy brown cloud.
      for (const [id, kind, opacity, radius, ramp] of [
        ['icefall', 'ice', 0.85, 1, [0.08, 'rgba(230,73,128,0.3)', 0.3, '#f783ac', 0.6, '#e64980', 1, '#a61e4d']],
        ['fogveil', 'fog', 0.75, 1.6, [0.05, 'rgba(134,142,150,0.2)', 0.3, 'rgba(134,142,150,0.5)', 0.7, 'rgba(173,181,189,0.75)', 1, 'rgba(206,212,218,0.85)']],
        ['dustcloud', 'dust', 0.8, 1.4, [0.05, 'rgba(201,160,99,0.15)', 0.3, 'rgba(201,160,99,0.5)', 0.7, '#c9a063', 1, '#a47844']],
      ] as const) {
        m.addLayer({
          id, type: 'heatmap', source: 'climate', filter: ['==', ['get', 'kind'], kind],
          paint: {
            'heatmap-weight': ['get', 'w'],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 5, 1.6],
            'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, 7 * radius, 3, 18 * radius, 6, 100 * radius],
            'heatmap-opacity': opacity,
            'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', ...ramp],
          },
        })
      }
      m.addImage('bolt', boltIcon(), { pixelRatio: 2 })
      m.addLayer({
        id: 'lightning', type: 'symbol', source: 'climate', filter: ['all', ['==', ['get', 'kind'], 'flash'], ['==', ['get', 'ph'], 0]],
        layout: { 'icon-image': 'bolt', 'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.3], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      })
      for (const w of Object.keys(WEATHER_COLOR) as WeatherKind[]) m.addImage('wx-' + w, weatherIcon(w), { pixelRatio: 2 })
      m.addLayer({ id: 'night', type: 'fill', source: 'night', paint: { 'fill-color': '#0b1d3a', 'fill-opacity': 0.0175, 'fill-antialias': false } })
      // Lights: a soft glow around each airport (bigger for busy ones), a scatter of city lights, and your own bases pulse.
      m.addLayer({
        id: 'lights-halo', type: 'circle', source: 'lights', filter: ['>', ['get', 'g'], 2],
        paint: {
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, ['*', ['get', 'g'], 2.2], 4, ['*', ['get', 'g'], 7], 7, ['*', ['get', 'g'], 26]],
          'circle-blur': 1, 'circle-color': '#ff922b', 'circle-opacity': ['*', ['get', 'b'], 0.22],
        },
      })
      m.addLayer({
        id: 'lights-glow', type: 'circle', source: 'lights', filter: ['>', ['get', 'g'], 0],
        paint: {
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 1, ['+', 2, ['*', ['get', 'g'], 0.9]], 4, ['+', 5, ['*', ['get', 'g'], 3]], 7, ['+', 14, ['*', ['get', 'g'], 10]]],
          'circle-blur': 0.9, 'circle-color': '#f59f00', 'circle-opacity': ['*', ['get', 'b'], 0.6],
        },
      })
      m.addLayer({
        id: 'lights-city', type: 'circle', source: 'lights', filter: ['==', ['get', 'g'], 0], minzoom: 2,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 1, 5, 2, 8, 3.5],
          'circle-blur': 0.4, 'circle-color': '#fab005', 'circle-opacity': ['*', ['get', 'b'], 0.85],
        },
      })
      m.addLayer({ id: 'events-fill', type: 'fill', source: 'events', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.15 } })
      m.addLayer({ id: 'events-line', type: 'line', source: 'events', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-dasharray': [3, 2] } })
      m.addLayer({ id: 'rivals', type: 'line', source: 'rivals', paint: { 'line-color': ['get', 'color'], 'line-width': ['match', ['get', 'kind'], 'focus', 2.5, 'ally', 1.5, 1], 'line-opacity': ['match', ['get', 'kind'], 'focus', 0.9, 'ally', 0.6, 0.35] } })
      m.addLayer({ id: 'range-fill', type: 'fill', source: 'range', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#f08c00', 'fill-opacity': 0.08 } })
      m.addLayer({ id: 'range-line', type: 'line', source: 'range', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#f08c00', 'line-width': 2, 'line-dasharray': [2, 2] } })
      m.addLayer({
        id: 'routes', type: 'line', source: 'routes',
        paint: {
          'line-color': ['case', ['==', ['get', 'sel'], 1], '#f08c00', ['==', ['get', 'used'], 1], FREQ_COLOR, '#adb5bd'],
          'line-width': ['case', ['==', ['get', 'sel'], 1], 4, ['interpolate', ['linear'], ['get', 'weekly'], 1, 1.5, 28, 3, 70, 4]],
          'line-opacity': 0.85,
        },
      })
      m.addLayer({ id: 'tracks', type: 'line', source: 'tracks', paint: { 'line-color': '#f08c00', 'line-width': 1.5, 'line-opacity': 0.9, 'line-dasharray': [2, 2] } })
      m.addLayer({
        id: 'airports', type: 'circle', source: 'airports',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, ['case', ['==', ['get', 'kind'], 2], 6, ['==', ['get', 'size'], 'L'], 3, 1.5], 7, ['case', ['==', ['get', 'kind'], 2], 10, ['==', ['get', 'size'], 'L'], 7, 4]],
          'circle-color': ['case', ['==', ['get', 'kind'], 2], '#f08c00', ['==', ['get', 'kind'], 1], '#1c7ed6', ['==', ['get', 'no'], 1], '#dee2e6', ['==', ['get', 'size'], 'L'], '#495057', '#868e96'],
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 1,
        },
      })
      m.addLayer({
        id: 'airport-labels', type: 'symbol', source: 'airports', minzoom: 4,
        filter: ['any', ['==', ['get', 'size'], 'L'], ['>', ['get', 'kind'], 0]],
        layout: { 'text-field': ['get', 'iata'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-font': ['Noto Sans Regular'] },
        paint: { 'text-color': '#343a40', 'text-halo-color': '#fff', 'text-halo-width': 1.2 },
      })
      // A snowflake beside your airports where snow falls today (it delays and cancels flights there).
      m.addLayer({
        id: 'airport-snow', type: 'symbol', source: 'airports', filter: ['==', ['get', 'snow'], 1],
        layout: { 'icon-image': 'wx-snow', 'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.4, 6, 0.65], 'icon-offset': [22, -22], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      })
      // Your logo floats above each of your bases.
      m.addLayer({
        id: 'base-logos', type: 'symbol', source: 'mybases', minzoom: 2,
        layout: { 'icon-image': 'my-logo', 'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 6, 0.8], 'icon-offset': [0, -40], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      })
      m.addLayer({
        id: 'planes', type: 'symbol', source: 'planes',
        layout: { 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.8, ['get', 'scale']], 6, ['*', 2, ['get', 'scale']]] },
      })
      m.addLayer({
        id: 'events-label', type: 'symbol', source: 'events', filter: ['==', ['geometry-type'], 'Point'],
        layout: { 'text-field': ['get', 'text'], 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true, 'text-offset': ['case', ['!=', ['get', 'icon'], ''], ['literal', [0, 2.4]], ['literal', [0, 0]]] },
        paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
      })
      m.addLayer({
        id: 'events-icon', type: 'symbol', source: 'events', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'icon'], '']],
        layout: { 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'rot'], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.8, 6, 1.3] },
      })
      m.addLayer({
        id: 'climate-label', type: 'symbol', source: 'climate', filter: ['==', ['get', 'kind'], 'label'],
        layout: { 'text-field': ['get', 'text'], 'text-size': 11, 'text-font': ['Noto Sans Regular'] },
        paint: { 'text-color': '#4263eb', 'text-halo-color': '#fff', 'text-halo-width': 1.2, 'text-opacity': 0.8 },
      })
      m.addLayer({
        id: 'pressure', type: 'symbol', source: 'climate', filter: ['==', ['get', 'kind'], 'press'],
        layout: { 'text-field': ['get', 'text'], 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 16, 5, 26], 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true },
        paint: { 'text-color': ['case', ['==', ['get', 'low'], 1], '#e03131', '#1c7ed6'], 'text-halo-color': '#fff', 'text-halo-width': 1.5, 'text-opacity': 0.85 },
      })
      // A plane is small, so it gets a generous hit box. Clicking it shows its route and today's track,
      // and it wins over the airport or route line underneath.
      let planeHit = false
      m.on('click', (e) => {
        const pad = 10
        const box: [[number, number], [number, number]] = [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]]
        const f = m.getLayer('planes') ? m.queryRenderedFeatures(box, { layers: ['planes'] })[0] : undefined
        planeHit = !!f
        if (f) cb.current.onRoute(f.properties.route as string)
        else {
          const near: [[number, number], [number, number]] = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]]
          const layers = ['airports', 'routes'].filter((l) => m.getLayer(l))
          if (!m.queryRenderedFeatures(near, { layers }).length) cb.current.onEmpty?.()
        }
      })
      m.on('click', 'airports', (e) => {
        const f = e.features?.[0]
        if (f && !planeHit) {
          setNoteAt(f.properties.iata as string)
          cb.current.onAirport(f.properties.iata as string)
        }
      })
      m.on('click', 'routes', (e) => {
        const f = e.features?.[0]
        if (f && !planeHit) cb.current.onRoute(f.properties.id as string)
      })
      for (const l of ['airports', 'routes', 'planes']) {
        m.on('mouseenter', l, () => (m.getCanvas().style.cursor = 'pointer'))
        m.on('mouseleave', l, () => (m.getCanvas().style.cursor = ''))
      }
      ready.current = true
      applyMapTheme(m, darkRef.current)
      void addCountries(m, darkRef.current)
    })
    return () => {
      ready.current = false
      m.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m || !ready.current) return
    ;(m.getSource('routes') as GeoJSONSource).setData(routesGeo(s, selectedRoute))
    ;(m.getSource('tracks') as GeoJSONSource).setData(tracksGeo(s, selectedRoute, showRain))
    ;(m.getSource('airports') as GeoJSONSource).setData(airportsGeo(s))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.routes.length, s.bases.length, selectedRoute, s.planes.length, tick % 10 === 0, viewKey])

  // Watching another airline (or back to your own): fly to its home base.
  const firstView = useRef(true)
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false
      return
    }
    const m = map.current
    const home = airport(s.settings.homeIata)
    if (m && home) m.flyTo({ center: [home.lon, home.lat], zoom: Math.max(2.5, Math.min(m.getZoom(), 4)), duration: 1200 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey])

  useEffect(() => {
    const m = map.current
    if (!m || !ready.current) return
    ;(m.getSource('planes') as GeoJSONSource).setData(planesGeo(s, showRain))
    if (tick % 5 === 0) (m.getSource('tracks') as GeoJSONSource).setData(tracksGeo(s, selectedRoute, showRain))
    // The night edge moves less than half a degree per second, so it is redrawn every few seconds only: each redraw
    // re-cuts 34 big polygons, which is costly.
    if (tick % 5 === 0 || !showNight) (m.getSource('night') as GeoJSONSource).setData(nightNow(s, showNight))
    if (tick % 10 === 0 || !showNight) (m.getSource('lights') as GeoJSONSource).setData(lightsNow(s, showNight))
    // The showers move a little every few seconds.
    if ((showRain || showWind) && tick % 3 === 0) (m.getSource('climate') as GeoJSONSource).setData(climateGeo(s, showRain, t, showWind))
    if (showEvents && s.events.some((e) => e.weather === 'hurricane' || e.weather === 'typhoon' || e.weather === 'cyclone')) (m.getSource('events') as GeoJSONSource).setData(evText(eventsGeo(s, showEvents)))
  }, [s, tick, showNight, showRain, showWind])

  // Lightning: every few hundred milliseconds another group of thunderstorms flashes. Only the filter of one small
  // layer changes, so this costs next to nothing.
  useEffect(() => {
    if (!showRain) return
    let step = 0
    const id = window.setInterval(() => {
      const m = map.current
      if (!m || !ready.current || !m.getLayer('lightning')) return
      step = (step + 1) % (FLASH_PHASES * 2)
      // every other step is dark, so a flash is short
      m.setFilter('lightning', ['all', ['==', ['get', 'kind'], 'flash'], ['==', ['get', 'ph'], step % 2 ? -1 : step / 2]])
    }, 220)
    return () => window.clearInterval(id)
  }, [showRain])

  useEffect(() => {
    localStorage.setItem('airline-game-rain', showRain ? '1' : '0')
    const m = map.current
    if (!m || !ready.current) return
    ;(m.getSource('climate') as GeoJSONSource).setData(climateGeo(s, showRain, t, showWind))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRain, showWind, s.day])

  // Repaint your planes and the logo above your bases when the livery changes.
  const liveryKey = JSON.stringify(s.livery ?? null) + s.settings.airlineName + (s.subsidiary?.color ?? '')
  useEffect(() => {
    const m = map.current
    if (!m) return
    let stop = false
    const paint = async () => {
      const img = await logoImage(s.livery, s.settings.airlineName, 96)
      if (stop) return
      if (m.hasImage('my-logo')) m.updateImage('my-logo', img)
      else m.addImage('my-logo', img, { pixelRatio: 2 })
      for (const k of ICON_KINDS) if (m.hasImage(`pp-${k}`)) m.updateImage(`pp-${k}`, planeIcon(k, mapPlaneColor(s.livery)))
      for (const k of ICON_KINDS) if (m.hasImage(`ps-${k}`)) m.updateImage(`ps-${k}`, planeIcon(k, s.subsidiary?.color ?? SUB_DEFAULT_COLOR))
      if (m.getSource('mybases')) (m.getSource('mybases') as GeoJSONSource).setData(basesGeo(s))
    }
    if (ready.current) void paint()
    else m.once('load', () => void paint())
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveryKey, s.bases.length, viewKey])

  // Your bases breathe softly at night. This is a CSS animation on a small marker per base, so the map itself does
  // not have to redraw for it (redrawing all the night layers many times a second made the whole page slow).
  const pulses = useRef(new Map<string, maplibregl.Marker>())
  useEffect(() => {
    const m = map.current
    const have = pulses.current
    const want = new Map<string, number>()
    if (showNight && m) {
      const { sunLon, decl } = sunPos(dayFraction(s, Date.now()), s.day % 365)
      for (const b of s.bases) {
        const a = airport(b.iata)
        const alt = sunAltitude(a.lon, a.lat, sunLon, decl)
        if (alt < -1) want.set(b.iata, Math.min(1, (-1 - alt) / 9))
      }
    }
    for (const [iata, mk] of have) {
      if (!want.has(iata)) {
        mk.remove()
        have.delete(iata)
      }
    }
    for (const [iata, dark] of want) {
      let mk = have.get(iata)
      if (!mk && m) {
        // The marker moves its element with a CSS transform, so the animation goes on a child.
        const el = document.createElement('div')
        el.className = 'base-pulse-wrap'
        el.appendChild(document.createElement('div')).className = 'base-pulse'
        const a = airport(iata)
        mk = new maplibregl.Marker({ element: el }).setLngLat([a.lon, a.lat]).addTo(m)
        have.set(iata, mk)
      }
      if (mk) mk.getElement().style.opacity = String(dark)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showNight, Math.floor(tick / 4), s.bases.length, viewKey])
  useEffect(() => () => {
    for (const mk of pulses.current.values()) mk.remove()
    pulses.current.clear()
  }, [])

  // The wind streaks: a canvas over the map that only runs while switched on.
  useEffect(() => {
    localStorage.setItem('airline-game-wind', showWind ? '1' : '0')
    const m = map.current
    if (!showWind || !m) return
    const o = new WindOverlay(m, () => {
      const g = sRef.current
      const doy = g.day % 365
      return { month: Math.min(11, Math.floor(doy / 30.42)), t: g.day + dayFraction(g, Date.now()) }
    }, () => darkRef.current)
    return () => o.remove()
  }, [showWind])

  useEffect(() => {
    const m = map.current
    localStorage.setItem('airline-game-rivals', showRivals ? '1' : '0')
    localStorage.setItem('airline-game-events', showEvents ? '1' : '0')
    localStorage.setItem('airline-game-night', showNight ? '1' : '0')
    localStorage.setItem('airline-game-allies', showAllies ? '1' : '0')
    if (!m || !ready.current) return
    ;(m.getSource('rivals') as GeoJSONSource).setData(rivalsGeo(s, showRivals, showAllies, focusAirline))
    ;(m.getSource('events') as GeoJSONSource).setData(evText(eventsGeo(s, showEvents)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRivals, showAllies, focusAirline, showEvents, s.day, s.events.length, s.ai.length])

  useEffect(() => {
    const m = map.current
    if (!m || !ready.current) return
    ;(m.getSource('range') as GeoJSONSource).setData(circleGeo(range))
    if (range) {
      const a = airport(range.iata)
      const zoom = Math.max(1, Math.min(5, 8.5 - Math.log2(range.km / 50)))
      m.easeTo({ center: [a.lon, a.lat], zoom, duration: 600 })
    }
  }, [range])

  // Fly to the hub of the airline you pick.
  useEffect(() => {
    const m = map.current
    const ai = s.ai.find((a) => a.id === focusAirline)
    if (!m || !ai) return
    const h = airport(ai.hub)
    m.easeTo({ center: [h.lon, h.lat], zoom: 2.2, duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAirline])

  // Light or dark map.
  useEffect(() => {
    const m = map.current
    if (m && ready.current) applyMapTheme(m, dark)
  }, [dark])

  // Resize the map when the layout changes.
  useEffect(() => {
    const ro = new ResizeObserver(() => map.current?.resize())
    if (el.current) ro.observe(el.current)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="map">
      <div ref={el} className="map-canvas" />
      {banner}
      {noteAt && eventsAt(s, noteAt).length > 0 && (
        <div className="map-note">
          <div className="row spread">
            <b>{noteAt} · {airport(noteAt).city}</b>
            <button className="plain-btn" onClick={() => setNoteAt(null)}>✕</button>
          </div>
          <EventNote s={s} iata={noteAt} />
        </div>
      )}
      <button className={`map-legend-fold${legendOpen ? ' open' : ''}`} onClick={() => setLegendOpen((o) => !o)}>{legendOpen ? '✕' : `☰ ${t('map.legend')}`}</button>
      <div className={`map-legend${legendOpen ? '' : ' folded'}`} data-help="map.legend">
        <span>{t('map.freq')}</span>
        <div className="map-legend-bar" style={{ background: `linear-gradient(90deg, ${FREQ_STOPS.map(([, c]) => c).join(', ')})` }} />
        <div className="map-legend-scale"><span>1</span><span>14</span><span>70+</span></div>
        <label className="map-toggle"><input type="checkbox" checked={showRivals} onChange={(e) => setShowRivals(e.target.checked)} /> {t('map.rivals')}</label>
        <label className="map-toggle"><input type="checkbox" checked={showAllies} onChange={(e) => setShowAllies(e.target.checked)} /> {t('map.allies')}</label>
        <select className="map-select" value={focusAirline ?? ''} onChange={(e) => onFocusAirline(e.target.value || null)}>
          <option value="">{t('map.oneAirline')}</option>
          {[...s.ai].sort((a, b) => Number(!!b.player) - Number(!!a.player) || a.name.localeCompare(b.name)).map((a) => <option key={a.id} value={a.id}>{rivalName(a)} ({a.hub})</option>)}
        </select>
        <label className="map-toggle"><input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} /> {t('map.events')}</label>
        <label className="map-toggle"><input type="checkbox" checked={showNight} onChange={(e) => setShowNight(e.target.checked)} /> {t('map.night')}</label>
        <label className="map-toggle"><input type="checkbox" checked={showRain} onChange={(e) => setShowRain(e.target.checked)} /> {t('map.rain')}</label>
        <label className="map-toggle"><input type="checkbox" checked={showWind} onChange={(e) => setShowWind(e.target.checked)} /> {t('map.wind')}</label>
        {s.settings.trafficRights === 'realistic' && <div className="map-legend-scale"><span>● {t('map.forbidden')}</span></div>}
      </div>
    </div>
  )
}
