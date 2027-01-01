import { z } from 'zod';
import { logError } from '../http.ts';
import { factsRead } from './facts.ts';
import { GROUPS } from './schemas.ts';

/** Reads what is visible on a product photo. Phase 2 chooses the model and adds it here (P2-06). */
export interface VisionReader {
  read(photo: { bytes: Uint8Array; mimeType: string }, signal: AbortSignal): Promise<unknown>;
}

const words = (max: number) =>
  z
    .string()
    .trim()
    .transform((text) => text.slice(0, max) || null)
    .nullable()
    .catch(null);

/** Whatever a model says is only data: it must have this shape, and decides nothing by itself. */
const seen = z.object({
  name: words(120),
  brand: words(60),
  modelNumber: words(60),
  group: z.enum(GROUPS).catch('other'),
  facts: factsRead,
});
export type Seen = z.infer<typeof seen>;

/** The answers that tests use in place of a paid model. The kind of file chooses the answer. */
const recorded: VisionReader = {
  read({ mimeType }) {
    if (mimeType === 'image/webp') return Promise.reject(new Error('The model is away'));
    if (mimeType === 'image/png') return Promise.resolve({ name: null, group: 'other' });
    return Promise.resolve({
      name: 'Induction Pan 24 cm',
      brand: 'Recorded Kitchen',
      modelNumber: 'RK-24',
      group: 'kitchen',
      facts: [
        { key: 'base_diameter_mm', value: 180 },
        { key: 'weight_g', value: -5 },
        { key: 'is_safe', value: 'yes' },
      ],
    });
  },
};

function reader(): VisionReader | null {
  return Deno.env.get('VISION_READER') === 'recorded' ? recorded : null;
}

const TRIES = 2;
const TIME_LIMIT = 15_000;

/** Null if there is no model, or it is away, or it saw nothing. Then the person types instead. */
export async function look(
  photo: { bytes: Uint8Array; mimeType: string },
  eyes: VisionReader | null = reader(),
): Promise<Seen | null> {
  for (let tried = 0; eyes && tried < TRIES; tried++) {
    try {
      const { success, data } = seen.safeParse(
        await eyes.read(photo, AbortSignal.timeout(TIME_LIMIT)),
      );
      if (success) return data.name || data.brand || data.modelNumber ? data : null;
    } catch (error) {
      logError('vision', error);
    }
  }
  return null;
}
