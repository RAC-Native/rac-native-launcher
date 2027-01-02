// Which of two versions is the newer one, by semver's rules: 0.1.0 comes after 0.1.0-beta.4, beta.10 after beta.4.

/** true when `a` is a newer version than `b` ("0.1.0", "0.1.0-beta.4"; a build's "+..." does not count). */
export function newer(a: string, b: string): boolean {
  const split = (v: string): { nums: number[]; pre: string[] } => {
    const m = /^v?([\d.]+)(?:-([^+]*))?/.exec(v.trim())
    return { nums: (m?.[1] ?? '').split('.').map((x) => parseInt(x, 10) || 0), pre: m?.[2] ? m[2].split('.') : [] }
  }
  const va = split(a)
  const vb = split(b)
  for (let i = 0; i < Math.max(va.nums.length, vb.nums.length); i++) {
    const d = (va.nums[i] ?? 0) - (vb.nums[i] ?? 0)
    if (d) return d > 0
  }
  // (the same numbers: the release is newer than its own pre-releases)
  if (!va.pre.length || !vb.pre.length) return !va.pre.length && vb.pre.length > 0
  for (let i = 0; i < Math.max(va.pre.length, vb.pre.length); i++) {
    const x = va.pre[i]
    const y = vb.pre[i]
    if (x === y) continue
    if (x === undefined || y === undefined) return y === undefined
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny) return +x > +y
    return nx === ny ? x > y : ny // (a number comes before a word)
  }
  return false
}
