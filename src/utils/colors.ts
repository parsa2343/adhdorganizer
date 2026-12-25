export interface ClassColorPreset {
  name: string;
  hex: string;
}

// Curated low-stimulation, muted tones centered around calm blues and warm neutrals.
export const CALM_CLASS_COLORS: ClassColorPreset[] = [
  { name: 'Slate Blue', hex: '#6E9EC9' },
  { name: 'Steel Blue', hex: '#5A85B5' },
  { name: 'Ocean Mist', hex: '#5C98AD' },
  { name: 'Warm Ochre', hex: '#CFA25D' },
  { name: 'Terracotta', hex: '#C47D6A' },
  { name: 'Dusty Rose', hex: '#B5838D' },
  { name: 'Sandstone', hex: '#A89578' },
  { name: 'Cool Slate', hex: '#8190A3' },
];

export const WORK_COLOR = '#8592A1';

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(110, 158, 201, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
