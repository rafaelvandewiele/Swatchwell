type RGB = [number, number, number]
type Cluster = { count: number; sum: RGB }

const average = (bin: Cluster): RGB => bin.sum.map(value => value / bin.count) as RGB
const distance = (a: RGB, b: RGB) => Math.hypot(...a.map((value, i) => value - b[i]))
const hex = (rgb: RGB) => '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('').toUpperCase()
const rgb = (colour: string): RGB => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16)) as RGB

// Sample only opaque pixels. Merge lighting variations so near-identical shades
// do not become "extra colours"; ignore tiny areas and isolated details.
export function photoPalette(pixels: ArrayLike<number>): string[] {
  const bins = new Map<string, Cluster>()
  let count = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue
    const values: RGB = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const key = values.map(value => Math.floor(value / 24)).join(',')
    const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] as RGB }
    bin.count++
    values.forEach((value, j) => { bin.sum[j] += value })
    bins.set(key, bin)
    count++
  }
  if (count < 64) return []
  const clusters: Cluster[] = []
  for (const bin of [...bins.values()].sort((a, b) => b.count - a.count)) {
    const candidate = average(bin)
    const group = clusters.find(entry => distance(average(entry), candidate) < 55)
    if (group) {
      group.count += bin.count
      bin.sum.forEach((value, i) => { group.sum[i] += value })
    } else clusters.push({ count: bin.count, sum: [...bin.sum] as RGB })
  }
  return clusters
    .sort((a, b) => b.count - a.count)
    .filter((cluster, i) => cluster.count >= count * (i === 0 ? 0.18 : 0.15))
    .slice(0, 3)
    .map(cluster => hex(average(cluster)))
}

// Retailer colour metadata is preferred. Only supplement a single known colour
// with prominent distinct photo colours for a patterned item, and only if a
// photo cluster corroborates the retailer's main colour.
export function combineProductColours(metadata: string[], photo: string[], patterned: boolean): string[] {
  if (!metadata.length) return photo.slice(0, patterned ? 3 : 1)
  if (metadata.length > 1 || !patterned || !photo.some(colour => distance(rgb(colour), rgb(metadata[0])) <= 75)) return metadata
  const result = [...metadata]
  for (const colour of photo) {
    if (result.every(existing => distance(rgb(colour), rgb(existing)) >= 70)) result.push(colour)
    if (result.length >= 3) break
  }
  return result
}
