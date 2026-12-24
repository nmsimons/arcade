import { useLayoutEffect, useRef } from 'react'
import type { Booking } from './daybook'
import { flightPath } from './timberRoute'
import { routeSites } from './jobs'
import { observeChart } from './routeChart'
import { routeMetres } from './story/rates'

// An inset of the same north-up survey the pilot uses in flight. The
// endpoints are the advertised stops, even when a job starts on foot.
export function JobChart({ job }: { job: Booking }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    const sites = routeSites(job)
    const path = flightPath(sites)
    const length = routeMetres(path)
    return observeChart(canvas,path,'board',(c,{x,y,w,h,zoom})=>{
      c.fillStyle = '#ffffed25'
      for (let i = x % 36; i < w; i += 36) c.fillRect(i, 0, 1, h)
      for (let i = y % 36; i < h; i += 36) c.fillRect(0, i, w, 1)
      c.beginPath()
      for (const site of path) c.lineTo(x + site.x * zoom, y + site.y * zoom)
      c.lineWidth = 4
      c.strokeStyle = '#102e2b9c'
      c.stroke()
      c.lineWidth = 2
      c.strokeStyle = '#fff0c2'
      c.setLineDash([6, 4])
      c.stroke()
      c.setLineDash([])
      sites.forEach((site, i) => {
        c.save()
        c.translate(x + site.x * zoom, y + site.y * zoom)
        c.fillStyle = i ? '#ffb641' : '#fffbe1'
        c.strokeStyle = '#143c35'
        c.beginPath()
        if (i) {
          c.moveTo(0, 3)
          c.bezierCurveTo(-3, -1, -9, -5, -9, -11)
          c.arc(0, -11, 9, Math.PI, Math.PI * 2)
          c.bezierCurveTo(9, -5, 3, -1, 0, 3)
        } else c.arc(0, 0, 7, 0, Math.PI * 2)
        c.fill()
        c.stroke()
        c.beginPath()
        c.arc(0, i ? -11 : 0, 3.2, 0, Math.PI * 2)
        c.fillStyle = '#143c35'
        c.fill()
        c.restore()
      })
      c.font = 'bold 12px system-ui, sans-serif'
      c.fillStyle = '#fffbe1'
      c.textAlign = 'center'
      c.fillText('N', w - 19, 20)
      c.beginPath()
      c.moveTo(w - 19, 23)
      c.lineTo(w - 13, 39)
      c.lineTo(w - 19, 35)
      c.lineTo(w - 25, 39)
      c.fill()
      const measurement = length < 1000 ? Math.round(length) + ' m' : (length / 1000).toFixed(2) + ' km'
      c.textAlign = 'left'
      c.fillStyle = '#0b2826d9'
      c.beginPath()
      c.roundRect(8, h - 29, c.measureText(measurement).width + 14, 22, 4)
      c.fill()
      c.fillStyle = '#fffbe1'
      c.fillText(measurement, 15, h - 14)
    })
  }, [job])
  return <canvas ref={ref} className="valley-job-chart" aria-hidden="true" />
}
