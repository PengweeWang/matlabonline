// MATLAB LineSpec parser
// Parses strings like 'r--', 'go:', 'b-*' into Plotly trace properties

const COLOR_MAP: Record<string, string> = {
  r: '#ff0000',
  g: '#00aa00',
  b: '#0000ff',
  c: '#00ffff',
  m: '#ff00ff',
  y: '#ffff00',
  k: '#aaaaaa',
  w: '#ffffff',
}

const DASH_MAP: Record<string, string> = {
  '-': 'solid',
  '--': 'dash',
  ':': 'dot',
  '-.': 'dashdot',
}

const MARKER_MAP: Record<string, string> = {
  o: 'circle',
  '+': 'cross',
  '*': 'star',
  '.': 'circle-dot',
  x: 'x',
  s: 'square',
  d: 'diamond',
  '^': 'triangle-up',
  v: 'triangle-down',
  '>': 'triangle-right',
  '<': 'triangle-left',
  p: 'pentagon',
  h: 'hexagon',
}

export interface LineSpecResult {
  color?: string
  dash?: string
  marker?: string
  mode?: string // 'lines', 'markers', 'lines+markers'
}

export function parseLineSpec(spec: string): LineSpecResult {
  const result: LineSpecResult = {}
  let s = spec.trim()
  if (!s) return result

  // Try to extract color (first char if it matches)
  if (s.length > 0 && COLOR_MAP[s[0]]) {
    result.color = COLOR_MAP[s[0]]
    s = s.slice(1)
  }

  // Try to extract line style (must come before marker)
  let foundDash = false
  for (const [key, val] of Object.entries(DASH_MAP)) {
    if (s.startsWith(key)) {
      result.dash = val
      s = s.slice(key.length)
      foundDash = true
      break
    }
  }

  // Remaining chars are marker
  if (s.length > 0) {
    const marker = MARKER_MAP[s]
    if (marker) {
      result.marker = marker
    }
  }

  // Determine mode
  const hasLine = foundDash || (!result.marker && !foundDash) // default is line
  const hasMarker = !!result.marker

  if (hasLine && hasMarker) {
    result.mode = 'lines+markers'
  } else if (hasMarker) {
    result.mode = 'markers'
  } else {
    result.mode = 'lines'
  }

  return result
}
