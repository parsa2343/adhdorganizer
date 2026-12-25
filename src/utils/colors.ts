export interface ClassColorPreset {
  name: string;
  hex: string;
}

// Curated low-stimulation, muted tones that stay calm in both dark and light mode.
// Deliberately avoids neon/saturated hues and harsh reds/purples.
export const CALM_CLASS_COLORS: ClassColorPreset[] = [
  { name: 'Sage', hex: '#78A695' },
  { name: 'Slate Blue', hex: '#6F95B8' },
  { name: 'Warm Ochre', hex: '#C99B58' },
  { name: 'Terracotta', hex: '#C47D6A' },
  { name: 'Soft Olive', hex: '#8FA368' },
  { name: 'Calm Teal', hex: '#5D9CA0' },
  { name: 'Dusty Clay', hex: '#B8838B' },
  { name: 'Sandstone', hex: '#A89578' },
];

export const WORK_COLOR = '#8E9893';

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
    return `rgba(120, 166, 149, ${alpha})`;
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
