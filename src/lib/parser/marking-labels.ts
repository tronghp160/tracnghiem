// Vietnamese labels for the way answers are marked (shown in the import summary and review screen).
import type { MarkFeature, MarkingFeature } from './types';

const HIGHLIGHT_VI: Record<string, string> = {
  yellow: 'vàng',
  green: 'xanh lá',
  cyan: 'xanh ngọc',
  magenta: 'hồng',
  blue: 'xanh dương',
  red: 'đỏ',
  darkBlue: 'xanh dương đậm',
  darkCyan: 'xanh ngọc đậm',
  darkGreen: 'xanh lá đậm',
  darkMagenta: 'tím',
  darkRed: 'đỏ đậm',
  darkYellow: 'vàng đậm',
  darkGray: 'xám đậm',
  lightGray: 'xám nhạt',
  black: 'đen',
  white: 'trắng',
};

export function highlightNameVi(name: string): string {
  return HIGHLIGHT_VI[name] ?? name;
}

/** Nearest colour name (Vietnamese) for an RRGGBB hex string. */
export function describeHexColor(hex: string): string {
  if (hex.startsWith('theme:')) return 'theo giao diện (theme)';
  const m = /^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.08) return l < 0.2 ? 'đen' : l > 0.85 ? 'trắng' : 'xám';
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (s < 0.2) return 'xám';
  if (h < 15 || h >= 345) return 'đỏ';
  if (h < 45) return l < 0.35 ? 'nâu' : 'cam';
  if (h < 70) return 'vàng';
  if (h < 170) return 'xanh lá';
  if (h < 200) return 'xanh ngọc';
  if (h < 260) return 'xanh dương';
  if (h < 300) return 'tím';
  return 'hồng';
}

/** Short label of a marking method: "tô nền (highlight) màu vàng". */
export function markingLabel(feature: MarkingFeature, value?: string): string {
  switch (feature) {
    case 'highlight':
      return value ? `tô nền (highlight) màu ${highlightNameVi(value)}` : 'tô nền (highlight)';
    case 'shading':
      return value ? `tô nền (shading) màu ${describeHexColor(value)}` : 'tô nền (shading)';
    case 'paraShading':
      return 'tô nền cả đoạn';
    case 'cellShading':
      return 'tô nền ô trong bảng';
    case 'color':
      return value ? `chữ màu ${describeHexColor(value)}` : 'chữ màu';
    case 'bold':
      return 'in đậm';
    case 'underline':
      return 'gạch chân';
    case 'italic':
      return 'in nghiêng';
    case 'symbol':
      return 'ký hiệu đánh dấu (* hoặc ✓)';
    case 'answerLine':
      return 'dòng "Đáp án: …" dưới mỗi câu';
    case 'answerKey':
      return 'bảng đáp án';
    case 'mixed':
      return 'kết hợp nhiều cách đánh dấu';
    default:
      return 'không xác định';
  }
}

/** Why a given option was chosen, e.g. "C được tô nền vàng". */
export function featureReason(key: string, features: MarkFeature[], values: Partial<Record<MarkFeature, string>>): string {
  const parts = features.map((f) => {
    switch (f) {
      case 'highlight':
        return `được tô nền ${values.highlight ? highlightNameVi(values.highlight) : ''}`.trim();
      case 'shading':
        return `được tô nền ${values.shading ? describeHexColor(values.shading) : ''}`.trim();
      case 'paraShading':
        return 'có đoạn văn được tô nền';
      case 'cellShading':
        return 'có ô bảng được tô nền';
      case 'color':
        return `có chữ màu ${values.color ? describeHexColor(values.color) : 'khác thường'}`;
      case 'bold':
        return 'được in đậm';
      case 'underline':
        return 'được gạch chân';
      case 'italic':
        return 'được in nghiêng';
      case 'symbol':
        return 'có ký hiệu đánh dấu';
    }
  });
  return `${key} ${parts.join(', ')}`;
}
