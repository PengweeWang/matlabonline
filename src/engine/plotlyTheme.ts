// MATLAB-style dark theme for Plotly

import type { Template } from 'plotly.js-dist-min'

const MATLAB_COLORS = [
  '#0072bd', // blue
  '#d95319', // orange
  '#edb120', // yellow
  '#7e2f8e', // purple
  '#77ac30', // green
  '#4dbeee', // light blue
  '#a2142f', // dark red
]

export const matlabPlotlyTheme: Partial<Template> = {
  layout: {
    paper_bgcolor: '#1e1e1e',
    plot_bgcolor: '#1e1e1e',
    font: {
      family: 'Consolas, monospace',
      size: 12,
      color: '#cccccc',
    },
    colorway: MATLAB_COLORS,
    xaxis: {
      gridcolor: '#3e3e42',
      zerolinecolor: '#3e3e42',
      tickfont: { color: '#cccccc' },
      title: { font: { color: '#cccccc' } },
    },
    yaxis: {
      gridcolor: '#3e3e42',
      zerolinecolor: '#3e3e42',
      tickfont: { color: '#cccccc' },
      title: { font: { color: '#cccccc' } },
    },
    legend: {
      bgcolor: 'rgba(30,30,30,0.8)',
      bordercolor: '#3e3e42',
      font: { color: '#cccccc' },
    },
  },
}
