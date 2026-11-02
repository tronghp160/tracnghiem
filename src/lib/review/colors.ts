import type { CSSProperties } from 'react';
import type { RunFormat } from '@/lib/parser';

/** Word highlight names → CSS colours. */
const HIGHLIGHT_CSS: Record<string, string> = {
  yellow: '#ffff00',
  green: '#00ff00',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  blue: '#0000ff',
  red: '#ff0000',
  darkBlue: '#00008b',
  darkCyan: '#008b8b',
  darkGreen: '#006400',
  darkMagenta: '#8b008b',
  darkRed: '#8b0000',
  darkYellow: '#808000',
  darkGray: '#808080',
  lightGray: '#d3d3d3',
  black: '#000000',
  white: '#ffffff',
};

const HEX = /^[0-9a-f]{6}$/i;

export function highlightCss(name: string): string | undefined {
  return HIGHLIGHT_CSS[name];
}

/** Inline style that reproduces a run format the way Word shows it. Text is rendered by React (escaped). */
export function runStyle(fmt: RunFormat): CSSProperties {
  const style: CSSProperties = {};
  if (fmt.highlight) style.backgroundColor = highlightCss(fmt.highlight) ?? undefined;
  else if (fmt.shading && HEX.test(fmt.shading)) style.backgroundColor = `#${fmt.shading}`;
  if (fmt.color && HEX.test(fmt.color)) style.color = `#${fmt.color}`;
  if (fmt.bold) style.fontWeight = 700;
  if (fmt.italic) style.fontStyle = 'italic';
  if (fmt.underline) style.textDecoration = 'underline';
  return style;
}

export function blockBackground(shading?: string): string | undefined {
  return shading && HEX.test(shading) ? `#${shading}` : undefined;
}
