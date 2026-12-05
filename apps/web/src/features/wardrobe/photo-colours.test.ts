import { describe, expect, it } from 'vitest'
import { photoPalette, combineProductColours } from './photo-colours'

function pixels(...groups: [number, number, number, number, number][]) {
  return Uint8ClampedArray.from(groups.flatMap(([r,g,b,a,count]) => Array.from({ length: count }, () => [r,g,b,a]).flat()))
}
describe('photo colour estimates', () => {
  it('finds a prominent contrasting stripe without counting lighting variations or transparent background', () => {
    const photo = photoPalette(pixels([169,201,233,255,100], [170,202,234,255,80], [255,255,255,255,90], [0,0,0,0,200], [220,10,10,255,3]))
    expect(photo).toEqual(['#A9C9E9','#FFFFFF'])
    expect(combineProductColours(['#A9C9E9'], photo, true)).toEqual(['#A9C9E9','#FFFFFF'])
    expect(combineProductColours(['#A9C9E9'], photo, false)).toEqual(['#A9C9E9'])
  })
  it('prefers explicit metadata and does not add colours from an unrelated image', () => {
    expect(combineProductColours(['#172D50'], ['#FFFFFF','#E1BC53'], true)).toEqual(['#172D50'])
    expect(combineProductColours(['#172D50','#FFFFFF'], ['#E1BC53'], true)).toEqual(['#172D50','#FFFFFF'])
    expect(combineProductColours([], ['#172D50','#FFFFFF'], false)).toEqual(['#172D50'])
    expect(photoPalette(pixels([255,255,255,0,100]))).toEqual([])
  })
})
