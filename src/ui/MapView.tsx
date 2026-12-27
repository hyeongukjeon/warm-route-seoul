import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Route } from '../core/planner.ts'

maplibregl.setWorkerUrl(workerUrl)

type Line = { type: 'Feature'; properties: { kind: string }; geometry: { type: 'LineString'; coordinates: [number, number][] } }

function lines(route: Route | null, name: 'short' | 'warm'): Line[] {
  if (!route) return []
  return route.stretches.flatMap((s) =>
    s.steps.map((step): Line => ({
      type: 'Feature',
      properties: { kind: step.indoor ? `${name}-in` : name },
      geometry: { type: 'LineString', coordinates: step.shape as [number, number][] },
    })),
  )
}

const pin = (className: string, text: string) => {
  const el = document.createElement('div')
  el.className = className
  el.textContent = text
  return el
}

const tag = (name: string) => {
  const el = pin('end', '')
  el.append(document.createElement('span'))
  el.firstElementChild!.textContent = name
  return el
}

type Spot = { lon: number; lat: number }

export default function MapView({ shortest, warm, from, to, picking = false, onPick, onFail, names }: {
  shortest: Route | null
  warm: Route | null
  from: Spot
  to: Spot
  picking?: boolean
  onPick?: (lon: number, lat: number) => void
  onFail: () => void
  names: { from: string; to: string }
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pick = useRef<((lon: number, lat: number) => void) | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    pick.current = (picking && onPick) || null
    if (map.current) map.current.getCanvas().style.cursor = picking ? 'crosshair' : ''
  }, [picking, onPick])

  useEffect(() => {
    let m: maplibregl.Map
    try {
      m = new maplibregl.Map({
        container: box.current!,
        style: 'https://tiles.openfreemap.org/styles/positron',
        center: [126.985, 37.577],
        zoom: 14,
        cooperativeGestures: true,
        attributionControl: { compact: false },
      })
    } catch {
      onFail() // no WebGL
      return
    }
    map.current = m
    let ok = false
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('click', (e) => pick.current?.(e.lngLat.lng, e.lngLat.lat))
    m.on('error', () => {
      if (!ok) onFail()
    })
    m.on('load', () => {
      ok = true
      m.addSource('ways', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      const layer = (id: string, kinds: string[], paint: maplibregl.LineLayerSpecification['paint']) =>
        m.addLayer({
          id, type: 'line', source: 'ways', paint,
          filter: ['in', ['get', 'kind'], ['literal', kinds]],
          layout: { 'line-cap': 'butt', 'line-join': 'round' },
        })
      layer('short', ['short', 'short-in'], { 'line-color': '#5d7285', 'line-width': 5, 'line-dasharray': [1.2, 0.9] })
      layer('warm-edge', ['warm', 'warm-in'], { 'line-color': '#ffffff', 'line-width': 11 })
      layer('warm', ['warm'], { 'line-color': '#1b6ca8', 'line-width': 7 })
      layer('warm-in', ['warm-in'], { 'line-color': '#1b6ca8', 'line-width': 7, 'line-dasharray': [0.4, 0.4] })
      setLoaded(true)
    })
    return () => {
      map.current = null
      m.remove()
    }
    // The map is made once; `onFail` only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m || !loaded) return
    const source = m.getSource('ways') as maplibregl.GeoJSONSource
    source.setData({ type: 'FeatureCollection', features: [...lines(shortest, 'short'), ...lines(warm, 'warm')] })
    const ends = [
      new maplibregl.Marker({ element: tag(names.from), anchor: 'bottom', offset: [0, -6] }).setLngLat([from.lon, from.lat]),
      new maplibregl.Marker({ element: tag(names.to), anchor: 'top', offset: [0, 6] }).setLngLat([to.lon, to.lat]),
    ]
    const marks = [
      ...ends,
      ...((warm ?? shortest)?.stops ?? []).map((s, i) =>
        new maplibregl.Marker({ element: pin('lamp', String(i + 1)) }).setLngLat([s.shelter.lon, s.shelter.lat]),
      ),
    ]
    marks.forEach((x) => x.addTo(m))
    // A long name slides sideways to stay on the map, as far as it still touches its place.
    const keepInside = () => {
      for (const x of ends) {
        const half = x.getElement().offsetWidth / 2
        const at = m.project(x.getLngLat()).x
        const inside = Math.max(half + 4, Math.min(m.getContainer().clientWidth - half - 4, at))
        x.setOffset([Math.max(12 - half, Math.min(half - 12, inside - at)), x.getOffset().y])
      }
    }
    keepInside()
    m.on('move', keepInside)
    return () => {
      m.off('move', keepInside)
      marks.forEach((x) => x.remove())
    }
  }, [loaded, shortest, warm, from, to, names.from, names.to])

  // Moves the view only when the places change, so the map holds still while the time slides.
  const place = [from.lon, from.lat, to.lon, to.lat].join()
  useEffect(() => {
    const m = map.current
    if (!m || !loaded) return
    const bounds = new maplibregl.LngLatBounds([from.lon, from.lat], [from.lon, from.lat]).extend([to.lon, to.lat])
    for (const line of [...lines(shortest, 'short'), ...lines(warm, 'warm')])
      for (const p of line.geometry.coordinates) bounds.extend(p)
    const tall = Math.max(0, ...[...m.getContainer().querySelectorAll<HTMLElement>('.end')].map((e) => e.offsetHeight))
    m.fitBounds(bounds, { padding: { top: Math.max(60, tall + 16), bottom: Math.max(76, tall + 40), left: 56, right: 56 }, duration: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `place` stands for from and to
  }, [loaded, place])

  return <div ref={box} className="map" />
}
