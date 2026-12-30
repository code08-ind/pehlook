import type { GradientName } from './tokens';
import type { IconName } from './icons';

/** How each trust label and answer looks. See docs/08-UI-UX-Design.md section 12. */
export type Meaning = 'measured' | 'confirmed' | 'estimated' | 'unknown' | 'yes' | 'unsure' | 'no';

export const trustLook: Record<
  Meaning,
  { icon: IconName; tile: Extract<GradientName, 'tilePeri' | 'tilePink'> | 'white' }
> = {
  measured: { icon: 'ruler', tile: 'tilePeri' },
  confirmed: { icon: 'check', tile: 'tilePeri' },
  estimated: { icon: 'wave', tile: 'white' },
  unknown: { icon: 'dash', tile: 'white' },
  yes: { icon: 'check', tile: 'tilePeri' },
  unsure: { icon: 'question', tile: 'white' },
  no: { icon: 'close', tile: 'tilePink' },
};
