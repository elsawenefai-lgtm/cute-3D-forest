import { useCallback, useEffect, useState } from 'react'
import { LocateFixed } from 'lucide-react'

/** 目前天氣 + 氣溫的小方塊（資料來自 Open-Meteo，免金鑰） */

interface Place {
  lat: number
  lon: number
  name: string
}

interface Now {
  temp: number
  code: number
  isDay: boolean
}

/** 沒有定位權限時用台北 */
const DEFAULT_PLACE: Place = { lat: 25.033, lon: 121.565, name: '台北' }
const REFRESH_MS = 15 * 60 * 1000

/** WMO 天氣代碼 → 圖示與中文 */
function describe(code: number, isDay: boolean): { icon: string; text: string } {
  if (code === 0) return isDay ? { icon: '☀️', text: '晴天' } : { icon: '🌙', text: '晴朗' }
  if (code === 1) return isDay ? { icon: '🌤️', text: '大致晴朗' } : { icon: '🌙', text: '大致晴朗' }
  if (code === 2) return { icon: '⛅', text: '多雲' }
  if (code === 3) return { icon: '☁️', text: '陰天' }
  if (code === 45 || code === 48) return { icon: '🌫️', text: '起霧' }
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: '毛毛雨' }
  if (code >= 61 && code <= 67) return { icon: '🌧️', text: '下雨' }
  if (code >= 71 && code <= 77) return { icon: '❄️', text: '下雪' }
  if (code >= 80 && code <= 82) return { icon: '🌦️', text: '陣雨' }
  if (code === 85 || code === 86) return { icon: '🌨️', text: '陣雪' }
  if (code >= 95) return { icon: '⛈️', text: '雷雨' }
  return { icon: '🌈', text: '天氣' }
}

async function fetchNow(p: Place): Promise<Now> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}&current=temperature_2m,weather_code,is_day&timezone=auto`
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const j = await res.json()
  return { temp: j.current.temperature_2m, code: j.current.weather_code, isDay: j.current.is_day === 1 }
}

function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: '目前位置' }),
      reject,
      { timeout: 8000, maximumAge: 30 * 60 * 1000 },
    )
  })
}

export function WeatherBox() {
  const [place, setPlace] = useState<Place>(DEFAULT_PLACE)
  const [now, setNow] = useState<Now | null>(null)
  const [error, setError] = useState(false)

  // 已經允許過定位的話就直接用目前位置（不會跳出詢問視窗）
  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((st) => {
        if (st.state === 'granted') locate().then(setPlace, () => {})
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    const load = () =>
      fetchNow(place).then(
        (n) => {
          if (!alive) return
          setNow(n)
          setError(false)
        },
        () => alive && setError(true),
      )
    load()
    const id = window.setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [place])

  const useMyLocation = useCallback(() => {
    locate().then(setPlace, () => {})
  }, [])

  const d = now ? describe(now.code, now.isDay) : null
  return (
    <div className="weather glass" role="status" aria-label="目前天氣">
      <span className="weather__icon" aria-hidden>
        {d ? d.icon : error ? '🌈' : '⏳'}
      </span>
      <div className="weather__text">
        <strong>{now ? `${Math.round(now.temp)}°C` : '--°C'}</strong>
        <span>{d ? `${place.name} · ${d.text}` : error ? '天氣讀取失敗' : '讀取天氣中…'}</span>
      </div>
      {place.name !== '目前位置' && (
        <button className="weather__locate" onClick={useMyLocation} title="使用我的位置" aria-label="使用我的位置">
          <LocateFixed size={14} strokeWidth={2.4} />
        </button>
      )}
    </div>
  )
}
