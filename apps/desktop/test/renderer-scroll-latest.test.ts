import { expect, it } from 'vitest'
import {
  FAR_FROM_END_PX,
  distanceFromEnd,
  isFarFromEnd,
} from '../src/renderer/src/lib/scroll-latest.js'

const at = (scrollTop: number) => ({ scrollHeight: 2000, clientHeight: 600, scrollTop })

it('the distance is what is left below the visible part', () => {
  expect(distanceFromEnd(at(1400))).toBe(0)
  expect(distanceFromEnd(at(1200))).toBe(200)
  expect(distanceFromEnd(at(0))).toBe(1400)
  expect(distanceFromEnd({ scrollHeight: 300, clientHeight: 600, scrollTop: 0 })).toBe(-300)
})

it('the button shows only when the viewport is more than 200px from the end', () => {
  expect(FAR_FROM_END_PX).toBe(200)
  expect(isFarFromEnd(at(1400))).toBe(false)
  expect(isFarFromEnd(at(1200))).toBe(false)
  expect(isFarFromEnd(at(1199))).toBe(true)
  expect(isFarFromEnd(at(0))).toBe(true)
  // A thread shorter than the viewport has nowhere to go back from.
  expect(isFarFromEnd({ scrollHeight: 300, clientHeight: 600, scrollTop: 0 })).toBe(false)
})
