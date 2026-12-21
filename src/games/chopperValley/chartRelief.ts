// The same ink is used on the flight instruments and on the dispatch chart.
export function chartRelief(boundary: number, elevation: (x: number, y: number) => number, depth = boundary) {
  const canvas = document.createElement('canvas')
  const n = 576,
    unit = (2 * boundary) / n
  canvas.width = n
  canvas.height = Math.round(n * depth / boundary)
  const c = canvas.getContext('2d')!,
    data = c.createImageData(n, canvas.height)
  const last = new Float32Array(n)
  for (let j = 0; j < canvas.height; j++) {
    let prev = 0
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * unit - boundary,
        y = (j + 0.5) * unit - depth
      const z = elevation(x, y)
      const slope = ((i ? z - prev : 0) + (j ? z - last[i] : 0)) / unit
      const shade = Math.min(1.34, Math.max(0.6, 1 + slope * 0.64)) * (z > 6 && z % 40 < 2 ? 0.87 : 1)
      last[i] = prev = z
      const t = Math.min(1, Math.max(0, z / 48)),
        u = Math.min(1, Math.max(0, (z - 110) / 310))
      const color = [156 - 95 * t + 125 * u, 176 - 68 * t + 75 * u, 119 - 30 * t + 87 * u]
      const k = (j * n + i) * 4
      for (let a = 0; a < 3; a++) data.data[k + a] = color[a] * shade
      data.data[k + 3] = 255
    }
  }
  c.putImageData(data, 0, 0)
  return canvas
}
