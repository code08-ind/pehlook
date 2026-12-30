import { readFileSync } from 'node:fs';
import { expect, test } from '../../helpers';

/**
 * UI/UX section 16.1: four reference screens are rebuilt with their own words (src/design/References.tsx).
 * This finds the ink of the same item in the picture and in the app, and compares where each starts.
 */
const PASS = 2; // units
const SCALE = 512 / 375; // The phone frames in the pictures are 512 pixels wide.

type Item = [name: string, x: number, y: number, width: number, height: number];
interface Reference {
  picture: string;
  /** Top left corner of the phone in the picture, in pixels. */
  corner: [number, number];
  items: Item[];
  /** Differences the design rules ask for, with the reason. */
  allowed: Record<string, string>;
}

const references: Record<string, Reference> = {
  'r1-home': {
    picture: 'ref-1-lilac-mobile',
    corner: [150, 260],
    items: [
      ['greeting', 28, 146, 110, 20],
      ['title line 1', 28, 182, 290, 44],
      ['title line 2', 28, 232, 200, 54],
      ['chip', 72, 318, 80, 20],
      ['card title', 36, 390, 214, 30],
      ['card text', 36, 427, 260, 15],
      ['first label', 36, 498, 42, 14],
      ['first figure', 36, 517, 50, 34],
      ['second label', 112, 555, 44, 14],
      ['second figure', 112, 574, 44, 34],
      ['time', 36, 610, 50, 16],
      ['row title', 80, 666, 160, 20],
    ],
    allowed: { 'row title': 'Gaps between cards and rows are 12 (7.3), not 9' },
  },
  'r1-calendar': {
    picture: 'ref-1-lilac-mobile',
    corner: [1338, 194],
    items: [
      ['month', 14, 72, 134, 34],
      ['first day', 14, 150, 36, 16],
      ['event title', 100, 274, 120, 26],
      ['event text', 100, 305, 175, 14],
      ['first label', 100, 367, 46, 14],
      ['first figure', 100, 386, 62, 28],
      ['second label', 186, 417, 40, 16],
      ['second figure', 186, 435, 46, 28],
      ['time', 100, 464, 40, 16],
      ['hour', 14, 258, 28, 26],
      ['half', 44, 278, 24, 14],
    ],
    allowed: {
      'first day': 'The days keep equal side margins (7.3) instead of running off the edge',
    },
  },
  'r2-tasks': {
    picture: 'ref-2-glass-mobile',
    corner: [150, 260],
    items: [
      ['name', 82, 36, 110, 24],
      ['email', 82, 62, 110, 18],
      ['title', 14, 126, 222, 38],
      ['subtitle', 14, 168, 160, 20],
      ['row 1', 84, 228, 152, 28],
      ['row 2', 84, 306, 192, 28],
      ['row 3', 84, 384, 164, 28],
      ['sub-row', 92, 464, 160, 26],
      ['row 4', 84, 750, 190, 30],
    ],
    allowed: { 'row 4': 'Sub-rows have equal gaps of 8 (7.3), so the open row is taller' },
  },
  'r2-chat': {
    picture: 'ref-2-glass-mobile',
    corner: [1338, 194],
    items: [
      ['title', 120, 36, 136, 26],
      ['name', 84, 123, 62, 18],
      ['message 1', 84, 150, 221, 20],
      ['message 2', 78, 232, 250, 16],
      ['chip', 50, 702, 34, 18],
    ],
    allowed: {
      name: 'Bubbles line up (7.3). The first one is set in further in the picture',
      'message 1': 'As above',
      'message 2': 'Side margins are 16 (7.3), not 18',
      chip: 'As above',
    },
  },
};

for (const [screen, { picture, corner, items, allowed }] of Object.entries(references)) {
  test.describe(screen, () => {
    test.use({ deviceScaleFactor: SCALE });

    test('matches the picture', async ({ page }) => {
      await page.goto(`/design/${screen}`);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByText(/Anna|June|Ethan|Room/).first()).toBeVisible();
      const file = new URL(`../../../docs/design-references/${picture}.webp`, import.meta.url);
      const theirs = `data:image/webp;base64,${readFileSync(file).toString('base64')}`;
      const ours = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;

      const starts = await page.evaluate(
        async ({ theirs, ours, corner, items, scale }) => {
          const draw = async (source: string, [x, y]: [number, number]) => {
            const image = new Image();
            image.src = source;
            await image.decode();
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [512, 1108];
            const context = canvas.getContext('2d', { willReadFrequently: true })!;
            context.drawImage(image, -x, -y);
            return context;
          };
          const start = (
            context: CanvasRenderingContext2D,
            [, x, y, width, height]: (typeof items)[number],
            extra: number,
          ) => {
            const left = Math.round((x - extra) * scale);
            const top = Math.round((y - extra) * scale);
            const across = Math.round((width + 2 * extra) * scale);
            const down = Math.round((height + 2 * extra) * scale);
            const { data } = context.getImageData(left, top, across, down);
            const light = Array.from(
              { length: across * down },
              (_, i) => 0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!,
            );
            // Ink is darker than half way between the background and the darkest point.
            const background = [...light].sort((a, b) => b - a)[Math.floor(light.length / 5)]!;
            const limit = (background + light.reduce((a, b) => Math.min(a, b))) / 2;
            const ink = light.flatMap((value, i) => (value < limit ? [i] : []));
            return [
              (left + Math.min(...ink.map((i) => i % across))) / scale,
              (top + Math.min(...ink.map((i) => Math.floor(i / across)))) / scale,
            ] as const;
          };
          const [a, b] = [await draw(theirs, corner), await draw(ours, [0, 0])];
          return items.map((item) => ({
            name: item[0],
            a: start(a, item, 0),
            b: start(b, item, 3),
          }));
        },
        { theirs, ours, corner, items, scale: SCALE },
      );

      const off = starts
        .map(({ name, a, b }) => ({ name, left: b[0] - a[0], top: b[1] - a[1] }))
        .filter(({ left, top }) => Math.max(Math.abs(left), Math.abs(top)) > PASS)
        .filter(({ name }) => !(name in allowed))
        .map(({ name, left, top }) => `${name}: ${left.toFixed(1)} across, ${top.toFixed(1)} down`);
      expect(off).toEqual([]);
    });
  });
}
