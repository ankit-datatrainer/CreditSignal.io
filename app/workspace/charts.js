'use client';

import { useEffect, useRef } from 'react';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Legend, Tooltip);
ChartJS.defaults.font.family = '"Karla Variable", Arial, sans-serif';
ChartJS.defaults.font.size = 14;

const tones = {
  dark: { gold: '#d2b477', green: '#8dbaaa', blue: '#87a7d5', red: '#dd9295', muted: '#aaaebc', grid: '#292e3d', tooltip: '#232838', text: '#f9f1e2' },
  light: { gold: '#8c651f', green: '#437c67', blue: '#4066a0', red: '#9f474d', muted: '#545969', grid: '#e1dbd3', tooltip: '#fffdf9', text: '#232335' },
};

const marker = {
  id: 'selectedQuarter',
  beforeDatasetsDraw(chart, _args, options) {
    if (!Number.isInteger(options?.index) || !chart.scales.x) return;
    const x = chart.scales.x.getPixelForValue(options.index);
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.strokeStyle = options.color;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

export function Trend({ labels, lines, theme, max, min, unit = '', selected, mini = false, format, onSelect, accessibleLabel }) {
  const chart = useRef(null);
  useEffect(() => {
    document.fonts.load('14px "Karla Variable"').then(() => chart.current?.update('none')).catch(() => {});
  }, []);
  const colors = tones[theme] || tones.dark;
  const dataset = {
    labels,
    datasets: lines.map(({ label, values, color = 'gold', fill = false }) => ({
      label, data: values, borderColor: colors[color], backgroundColor: fill ? colors[color] + '1b' : colors[color],
      fill, tension: .28, spanGaps: false, borderWidth: mini ? 1.6 : 2.1,
      pointRadius: mini ? 0 : values.filter(Number.isFinite).length < 4 ? 3 : 0,
      pointHoverRadius: mini ? 0 : 5, pointHitRadius: 15, pointBackgroundColor: colors[color],
    })),
  };
  return <div className={mini ? 'mini-chart' : 'chart-box'}>
    <Line ref={chart} role="img" aria-label={accessibleLabel || lines.map(line => line.label).join(', ')}
      data={dataset} plugins={[marker]} options={{
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { intersect: false, mode: 'index' },
        onClick: onSelect ? (_event, elements) => { if (elements[0]) onSelect(labels[elements[0].index]); } : undefined,
        scales: {
          x: { display: !mini, grid: { display: false }, border: { color: colors.grid },
            ticks: { color: colors.muted, maxTicksLimit: 8, autoSkip: true, maxRotation: 0, font: { size: 13 } } },
          y: { display: !mini, min, max, border: { display: false, dash: [4, 4] }, grid: { color: colors.grid },
            ticks: { color: colors.muted, maxTicksLimit: 5, font: { size: 13 },
              callback: n => format ? format(n) : n + unit } },
        },
        plugins: {
          selectedQuarter: { index: mini ? null : selected, color: colors.muted + '90' },
          legend: { display: false },
          tooltip: { enabled: !mini, backgroundColor: colors.tooltip, titleColor: colors.text, bodyColor: colors.text,
            borderColor: colors.grid, borderWidth: 1, padding: 12,
            callbacks: { label: ctx => `${ctx.dataset.label}: ${format ? format(ctx.parsed.y) : ctx.parsed.y + unit}` } },
        },
      }} />
  </div>;
}
