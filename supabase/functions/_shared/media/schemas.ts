import { z } from 'zod';

export const MAX_BYTES = 15 * 1024 * 1024;

/** `POST /media`. Generated pictures are made here, never uploaded. */
export const newPhoto = z.strictObject({
  kind: z.enum(['person', 'space', 'product', 'reality', 'document']),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  byteSize: z.int().min(1).max(MAX_BYTES),
});
export type NewPhoto = z.infer<typeof newPhoto>;

export interface Photo {
  id: string;
  kind: string;
  status: string;
  widthPx: number | null;
  heightPx: number | null;
  /** Only for a photo that is ready. */
  view: { url: string; expiresAt: string } | null;
}

/** The largest picture we make, which can be larger than a photo that was sent. */
export const MAX_PICTURE_BYTES = 30 * 1024 * 1024;
