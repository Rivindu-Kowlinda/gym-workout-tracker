import { useEffect, useState } from 'react'
type Point = [number, number]
function between(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
function limb(points: Point[], width: number, color: string) {
  return (
    <polyline
      points={points.map((p) => p.join(',')).join(' ')}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}
const skin = '#dbb59c',
  shirt = '#92ab80',
  shorts = '#454f51',
  shoe = '#bcc6bb',
  machine = '#798178'
export function Movement({
  type,
  playing,
}: {
  type: string
  playing: boolean
}) {
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    if (!playing) return
    const start = performance.now()
    let frame = 0,
      last = 0
    const tick = (time: number) => {
      if (time - last > 32) {
        setPhase((1 - Math.cos(((time - start) * Math.PI) / 1900)) / 2)
        last = time
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, type])
  const t = phase,
    p = (a: Point, b: Point) => between(a, b, t)
  let content
  if (type === 'diagram-split') {
    const hip = p([160, 123], [149, 157]),
      shoulder = p([162, 73], [150, 107]),
      knee = p([179, 168], [192, 161]),
      backKnee = p([115, 165], [116, 196]),
      hand: Point = [217, 100]
    content = (
      <>
        <path
          d="M226 38v173h-22m22-111h-18"
          stroke={machine}
          fill="none"
          strokeWidth="7"
        />
        {limb([hip, backKnee, [82, 198]], 12, '#a88978')}
        {limb(
          [
            [82, 198],
            [95, 201],
          ],
          8,
          shoe,
        )}
        {limb([hip, knee, [179, 198]], 14, skin)}
        {limb([hip, between(hip, knee, 0.44)], 18, shorts)}
        {limb(
          [
            [178, 199],
            [199, 199],
          ],
          9,
          shoe,
        )}
        {limb([hip, shoulder], 28, shirt)}
        {limb([shoulder, p([188, 101], [182, 116]), hand], 9, skin)}
        <circle cx={shoulder[0] + 2} cy={shoulder[1] - 22} r="13" fill={skin} />
        <path d="M58 206h198" stroke={machine} strokeWidth="2" />
      </>
    )
  } else if (type === 'diagram-lateral') {
    const shoulder: Point = [169, 83],
      elbow = p([175, 117], [204, 83]),
      hand = p([160, 144], [235, 77])
    content = (
      <>
        <path
          d="M64 38v161h34m-42 0h20"
          fill="none"
          strokeWidth="8"
          stroke={machine}
        />
        <rect x="70" y="139" width="16" height="48" fill="#444b42" rx="3" />
        <circle cx="69" cy="179" r="7" fill="#b5beb1" />
        <path
          d={'M69 179L' + hand.join(' ')}
          stroke="#cbcec8"
          strokeWidth="2"
        />
        {limb(
          [
            [152, 133],
            [146, 166],
            [140, 198],
          ],
          14,
          skin,
        )}
        {limb(
          [
            [165, 133],
            [172, 168],
            [179, 198],
          ],
          14,
          skin,
        )}
        {limb(
          [
            [140, 199],
            [129, 199],
          ],
          8,
          shoe,
        )}
        {limb(
          [
            [179, 199],
            [191, 199],
          ],
          8,
          shoe,
        )}
        {limb(
          [
            [153, 129],
            [149, 147],
          ],
          17,
          shorts,
        )}
        {limb(
          [
            [164, 129],
            [168, 147],
          ],
          17,
          shorts,
        )}
        {limb(
          [
            [159, 125],
            [157, 85],
          ],
          31,
          shirt,
        )}
        {limb(
          [
            [145, 85],
            [133, 112],
            [144, 132],
          ],
          9,
          skin,
        )}
        {limb([shoulder, elbow, hand], 10, skin)}
        <circle cx="156" cy="60" r="14" fill={skin} />
        {limb(
          [
            [hand[0] - 4, hand[1] + 2],
            [hand[0] + 4, hand[1] - 2],
          ],
          5,
          '#454c42',
        )}
        <path d="M45 206h218" stroke={machine} strokeWidth="2" />
      </>
    )
  } else {
    const left = p([91, 120], [137, 56]),
      right: Point = [320 - left[0], left[1]],
      elbow = p([78, 148], [120, 99])
    content = (
      <>
        <rect x="119" y="132" width="82" height="63" rx="12" fill="#555d53" />
        <path
          d="M59 163v33h202v-33"
          stroke={machine}
          strokeWidth="7"
          fill="none"
        />
        {limb([[59, 166], left], 6, machine)}
        {limb([[261, 166], right], 6, machine)}
        <ellipse cx="160" cy="154" rx="40" ry="18" fill={shirt} />
        <circle cx="160" cy="158" r="15" fill={skin} />
        {limb([[128, 149], elbow, left], 12, skin)}
        {limb([[192, 149], [320 - elbow[0], elbow[1]], right], 12, skin)}
        {limb(
          [
            [left[0] - 7, left[1]],
            [left[0] + 7, left[1]],
          ],
          6,
          '#41483e',
        )}
        {limb(
          [
            [right[0] - 7, right[1]],
            [right[0] + 7, right[1]],
          ],
          6,
          '#41483e',
        )}
        <circle cx="59" cy="166" r="6" fill="#d2d9ca" />
        <circle cx="261" cy="166" r="6" fill="#d2d9ca" />
      </>
    )
  }
  return (
    <svg
      className="movement"
      viewBox="0 0 320 225"
      role="img"
      aria-label={
        type === 'diagram-split'
          ? 'Supported split squat with a fixed handhold, lowering and rising in a split stance'
          : type === 'diagram-lateral'
            ? 'Single-arm lateral raise against a low cable, front view'
            : 'Converging machine press, viewed from above. Both handles travel forwards and inwards.'
      }
    >
      <rect width="320" height="225" fill="#171b18" />
      {content}
    </svg>
  )
}
