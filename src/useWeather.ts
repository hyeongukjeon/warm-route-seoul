import { useEffect, useState } from 'react'

export type Weather = { temperature: number; feels: number | null }

/** The Korea Meteorological Administration's winter formula, defined for 10 °C or less and 1.3 m/s or more. */
export function windChill(t: number, wind: number): number | null {
  if (t > 10 || wind < 1.3) return null
  const v = (wind * 3.6) ** 0.16
  return 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * v * t
}

/** Always asks about the middle of Jongno, never about the places the visitor chose. */
export function useWeather(): Weather | null {
  const [weather, setWeather] = useState<Weather | null>(null)
  useEffect(() => {
    const stop = new AbortController()
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=37.573&longitude=126.979&current=temperature_2m,wind_speed_10m&wind_speed_unit=ms',
      { signal: stop.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const t = d?.current?.temperature_2m
        const wind = d?.current?.wind_speed_10m
        if (typeof t === 'number' && typeof wind === 'number') setWeather({ temperature: t, feels: windChill(t, wind) })
      })
      .catch(() => {}) // the walk does not depend on it
    return () => stop.abort()
  }, [])
  return weather
}
