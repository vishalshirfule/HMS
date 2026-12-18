// Shared Recharts styling: every colour and size comes from Astryx tokens so charts follow the theme and dark mode.
import {Text} from '@astryxdesign/core/Text';
import {inrShort} from '../../lib/util';

/** Categorical series colours, in the design system's fixed order (never cycled). */
export const SERIES = [
  'var(--color-data-categorical-blue)',
  'var(--color-data-categorical-orange)',
  'var(--color-data-categorical-purple)',
  'var(--color-data-categorical-green)',
  'var(--color-data-categorical-teal)',
];

export const axisTick = {fill: 'var(--color-text-secondary)', fontSize: 'var(--text-supporting-size)'};
export const gridStroke = 'var(--color-border)';
export const cursorFill = 'var(--color-background-muted)';

export const tooltipProps = {
  contentStyle: {
    background: 'var(--color-background-card)',
    border: 'var(--border-width) solid var(--color-border)',
    borderRadius: 'var(--radius-element)',
    boxShadow: 'var(--shadow-med)',
    fontSize: 'var(--text-supporting-size)',
    color: 'var(--color-text-primary)',
  },
  labelStyle: {color: 'var(--color-text-primary)', fontWeight: 'var(--font-weight-semibold)'},
  itemStyle: {color: 'var(--color-text-primary)'},
  cursor: {fill: cursorFill},
};

/** Compact rupee ticks: ₹0, ₹8k, ₹1.2 L. */
export const axisInr = (v: number) => (v >= 1e5 ? inrShort(v) : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);

/** Legend labels stay in text ink; the swatch beside them carries the series colour. */
export const legendText = (value: string) => (
  <Text type="supporting" color="secondary">
    {value}
  </Text>
);
