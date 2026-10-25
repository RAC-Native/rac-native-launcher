import { useMemo } from 'react'

/** The background's stars: fixed places (the same every start), a few of them twinkling. */
export function Stars(): React.JSX.Element {
  const stars = useMemo(() => {
    let seed = 7
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    return Array.from({ length: 90 }, (_, i) => ({
      x: rnd() * 100,
      y: rnd() * 100,
      r: 0.6 + rnd() * 1.1,
      twinkle: i % 4 === 0,
      delay: rnd() * 6,
      dur: 3 + rnd() * 4
    }))
  }, [])
  return (
    <svg className="stars" width="100%" height="100%" aria-hidden="true">
      {stars.map((s, i) => (
        <circle
          key={i}
          cx={`${s.x}%`}
          cy={`${s.y}%`}
          r={s.r}
          fill="#EAF0FF"
          opacity={s.twinkle ? undefined : 0.35 + s.r * 0.2}
          className={s.twinkle ? 'twinkle' : undefined}
          style={s.twinkle ? { animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` } : undefined}
        />
      ))}
    </svg>
  )
}
