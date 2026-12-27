import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Gaps } from '../core/gaps.ts'

maplibregl.setWorkerUrl(workerUrl)

/** Room for the map's credits below. */
const PADDING = { top: 10, left: 10, right: 10, bottom: 40 }
/** From this zoom on a square is wide enough to show a shape. */
const CLOSE = 11.8
const bytes = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0

type Sheet = { id: string; side: number; canvas: HTMLCanvasElement }

/** A lit square fills its place. Close up, a dark one is only a small one in the middle, so the two differ in shape too. */
function paint({ canvas, side }: Sheet, gaps: Gaps, lit: Uint8Array, gu: number | null) {
  const { width, height } = gaps.file.grid
  const context = canvas.getContext('2d')!
  const image = context.createImageData(width * side, height * side)
  const pixels = new Uint32Array(image.data.buffer)
  const line = width * side
  const edge = side > 1 ? 2 : 0
  gaps.at.forEach((place, c) => {
    const corner = Math.floor(place / width) * side * line + (place % width) * side
    const alpha = gu === null || gaps.gu[c] === gu ? 255 : 60
    const gap = lit[c] ? 0 : edge
    const colour = lit[c] ? bytes(255, 209, 102, alpha) : bytes(76, 146, 203, alpha)
    for (let y = gap; y < side - gap; y++) pixels.fill(colour, corner + y * line + gap, corner + y * line + side - gap)
  })
  context.putImageData(image, 0, 0)
}

export default function GapMap({ gaps, lit, gu, spot, onSpot, onFail, label, side }: {
  gaps: Gaps
  lit: Uint8Array
  gu: number | null
  spot: [number, number] | null
  onSpot: (lon: number, lat: number) => void
  onFail: () => void
  label: string
  /** 0: Korean names, 1: English */
  side: 0 | 1
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const draw = useRef<() => void>(() => {})
  const sheets = useRef<Sheet[]>([])
  const tap = useRef(onSpot)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    tap.current = onSpot
  }, [onSpot])

  useEffect(() => {
    const [w, s, e, n] = gaps.bounds(null)
    sheets.current = [['far', 1], ['close', 6]].map(([id, size]) => {
      const canvas = document.createElement('canvas')
      canvas.width = gaps.file.grid.width * Number(size)
      canvas.height = gaps.file.grid.height * Number(size)
      return { id: String(id), side: Number(size), canvas }
    })
    let m: maplibregl.Map
    try {
      m = new maplibregl.Map({
        container: box.current!,
        style: 'https://tiles.openfreemap.org/styles/fiord',
        bounds: [w, s, e, n],
        fitBoundsOptions: { padding: PADDING },
        cooperativeGestures: true,
        attributionControl: { compact: true },
      })
    } catch {
      onFail() // no WebGL
      return
    }
    map.current = m
    let ok = false
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('click', (event) => tap.current(event.lngLat.lng, event.lngLat.lat))
    m.on('error', () => {
      if (!ok) onFail()
    })
    m.on('load', () => {
      ok = true
      const { layers } = m.getStyle()
      const names = layers.find((l) => l.type === 'symbol')?.id
      m.addLayer({ id: 'night', type: 'background', paint: { 'background-color': '#0b2c49', 'background-opacity': 0.6 } }, names)
      for (const { id, canvas } of sheets.current) {
        m.addSource(id, { type: 'canvas', canvas, animate: false, coordinates: [[w, n], [e, n], [e, s], [w, s]] })
        m.addLayer({
          id, type: 'raster', source: id, ...(id === 'far' ? { maxzoom: CLOSE } : { minzoom: CLOSE }),
          paint: { 'raster-fade-duration': 0, 'raster-resampling': 'nearest' },
        }, names)
      }
      // From afar the names that help are those of the districts.
      for (const l of layers) if (l.type === 'symbol') m.setLayerZoomRange(l.id, CLOSE, 24)
      m.addSource('gus', { type: 'geojson', data: { type: 'FeatureCollection', features: gaps.centres().map((at, i) => ({
        type: 'Feature', properties: { ko: gaps.file.gus[i][0], en: gaps.file.gus[i][1] }, geometry: { type: 'Point', coordinates: at },
      })) } })
      m.addLayer({
        id: 'gus', type: 'symbol', source: 'gus',
        layout: { 'text-field': ['get', 'ko'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 12, 12, 17], 'text-padding': 1 },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#0b2c49', 'text-halo-width': 2 },
      })
      setLoaded(true)
    })
    m.on('zoomend', () => draw.current())
    return () => {
      map.current = null
      m.remove()
    }
    // The map is made once for one set of data; `onFail` only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gaps])

  useEffect(() => {
    const m = map.current
    if (!m || !loaded) return
    const fresh = new Set<string>()
    draw.current = () => {
      const sheet = sheets.current[m.getZoom() < CLOSE ? 0 : 1]
      if (fresh.has(sheet.id)) return
      fresh.add(sheet.id)
      paint(sheet, gaps, lit, gu)
      const source = m.getSource(sheet.id) as maplibregl.CanvasSource
      source.play() // a still canvas is read again only between play and pause
      source.pause()
      m.triggerRepaint()
    }
    draw.current()
  }, [loaded, gaps, lit, gu])

  useEffect(() => {
    if (loaded) map.current?.setLayoutProperty('gus', 'text-field', ['get', side ? 'en' : 'ko'])
  }, [loaded, side])

  useEffect(() => {
    const m = map.current
    if (!m || !loaded) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    m.fitBounds(gaps.bounds(gu), { padding: PADDING, duration: calm ? 0 : 600 })
  }, [loaded, gaps, gu])

  useEffect(() => {
    const m = map.current
    if (!m || !loaded || !spot) return
    const el = document.createElement('div')
    el.className = 'spot-mark'
    const mark = new maplibregl.Marker({ element: el }).setLngLat(spot).addTo(m)
    return () => void mark.remove()
  }, [loaded, spot])

  return <div ref={box} className="map night" role="group" aria-label={label} />
}
