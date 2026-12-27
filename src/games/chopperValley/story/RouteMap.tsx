import { useEffect, useRef } from 'react'
import { searchRadius } from '../backcountry'
import { flightPath } from '../timberRoute'
import { jobSites } from '../jobs'
import { observeChart } from '../routeChart'
import { routeMetres } from './rates'
import type { Mission } from './schema'
import { route } from './library'

const sites = Object.fromEntries(jobSites().map((p) => [p.name, p]))

// Use the real survey so a new trip can be judged against the roads,
// the lake and the cliffs. The line follows the flight bearings.
export function RouteMap({ mission }: { mission: Mission }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const course = route(mission)
  const stops = course.split(' → ').map((name) => sites[name])
  const distance = routeMetres(flightPath(stops))
  useEffect(() => {
    const path = course.split(' → ').map((name) => sites[name])
    const line = flightPath(path)
    return observeChart(ref.current!, line, 'editor', (c, { x, y, zoom }) => {
      c.translate(x, y)
      c.scale(zoom, zoom)
      c.beginPath()
      for (const p of line) c.lineTo(p.x, p.y)
      c.setLineDash([6 / zoom, 4 / zoom])
      c.lineWidth = 2.5 / zoom
      c.strokeStyle = '#fff7df'
      c.stroke()
      c.setLineDash([])
      if (mission.type === 'sar') {
        c.beginPath()
        c.arc(path[0].x, path[0].y, searchRadius, 0, Math.PI * 2)
        c.fillStyle = '#ffb03155'
        c.fill()
        c.stroke()
      }
      path.forEach((p, i) => {
        if (path.indexOf(p) !== i) return
        c.beginPath()
        c.arc(p.x, p.y, 6.5 / zoom, 0, Math.PI * 2)
        c.fillStyle = !i ? '#17372f' : '#eb6728'
        c.fill()
        c.lineWidth = 2.5 / zoom
        c.stroke()
      })
    })
  }, [course, mission.type])
  return (
    <figure className="bw-map">
      <canvas ref={ref} aria-label={'Chart of ' + course} role="img" />
      <figcaption>
        <span>{course}</span>
        <b title="Straight-line distance">{Math.round(distance).toLocaleString('en')} m</b>
      </figcaption>
    </figure>
  )
}
