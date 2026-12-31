import { readFileSync } from 'node:fs';
import { expect, test } from '../../helpers';

/**
 * UI/UX section 16.1: reference screens are rebuilt with their own words (src/design/References.tsx).
 * This finds the ink of the same item in the picture and in the app, and compares where each starts.
 */
const PASS = 2; // units
const SCALE = 512 / 375; // The phone frames in the pictures are 512 pixels wide.

type Item = [name: string, x: number, y: number, width: number, height: number];
type Point = [name: string, x: number, y: number];
const COLOUR = 3; // of 255, in each channel
interface Reference {
  picture: string;
  /** Top left corner of the phone in the picture, in pixels. */
  corner: [number, number];
  items: Item[];
  /** Places with one flat colour. */
  colours?: Point[];
  /** White words on a picture, instead of ink. */
  light?: boolean;
  /** Differences the design rules ask for: the reason, and how far across and down that puts the item. */
  allowed: Record<string, [reason: string, across: number, down: number]>;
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
    allowed: { 'row title': ['Gaps between cards and rows are 12 (7.3), not 9', 0, 0] },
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
    colours: [
      ['header', 187, 50],
      ['chosen day', 238, 146],
      ['page', 30, 400],
      ['event', 200, 262],
      ['event panel', 200, 485],
      ['quiet card', 170, 622],
    ],
    allowed: {
      'first day': ['The days keep equal side margins (7.3) instead of running off the edge', 8, 0],
    },
  },
  'r1-detail': {
    picture: 'ref-1-lilac-mobile',
    corner: [744, 131],
    items: [
      ['label', 28, 146, 70, 20],
      ['title line 1', 28, 182, 152, 52],
      ['tab', 40, 320, 64, 18],
      ['chosen row', 84, 397, 130, 20],
      ['value', 296, 409, 42, 18],
      ['row 2', 84, 469, 172, 20],
      ['figure', 192, 690, 92, 42],
      ['sheet text', 192, 756, 116, 14],
    ],
    colours: [
      ['header', 120, 130],
      ['chosen tab', 145, 328],
      ['panel', 187, 452],
      ['row', 350, 417],
      ['row circle', 28, 417],
      ['sheet', 180, 800],
    ],
    allowed: {},
  },
  'r2-call': {
    picture: 'ref-2-glass-mobile',
    corner: [744, 131],
    light: true,
    items: [
      ['name', 104, 38, 168, 26],
      ['small line', 132, 66, 110, 18],
    ],
    allowed: {
      'small line': [
        'Labels are 14 on every Glass screen. This one is about 13.4 in the picture',
        -2,
        -1.5,
      ],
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
    allowed: {
      'row 4': ['Sub-rows have equal gaps of 8 (7.3), so the open row is taller', 0, 14.5],
    },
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
      name: ['Bubbles line up (7.3). The first one is set in further in the picture', -6, 0],
      'message 1': ['As above', -5, -1.5],
      'message 2': ['Side margins are 16 (7.3), not 18', -2, -2],
      chip: ['As above', -2, -1.5],
    },
  },
};

for (const [screen, reference] of Object.entries(references)) {
  const { picture, corner, items, colours = [], light = false, allowed } = reference;
  test.describe(screen, () => {
    test.use({ deviceScaleFactor: SCALE });

    test('matches the picture', async ({ page }) => {
      await page.goto(`/design/${screen}`);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByText(/Anna|June|Ethan|Room|Lecture|Isabella/).first()).toBeVisible();
      const file = new URL(`../../../docs/design-references/${picture}.webp`, import.meta.url);
      const theirs = `data:image/webp;base64,${readFileSync(file).toString('base64')}`;
      const ours = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;

      const { starts, shades } = await page.evaluate(
        async ({ theirs, ours, corner, items, colours, light, scale }) => {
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
            const shade = Array.from(
              { length: across * down },
              (_, i) =>
                (light ? -1 : 1) *
                (0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!),
            );
            // Ink is darker than half way between the background and the darkest point.
            const background = [...shade].sort((a, b) => b - a)[Math.floor(shade.length / 5)]!;
            const limit = (background + shade.reduce((a, b) => Math.min(a, b))) / 2;
            const ink = shade.flatMap((value, i) => (value < limit ? [i] : []));
            return [
              (left + Math.min(...ink.map((i) => i % across))) / scale,
              (top + Math.min(...ink.map((i) => Math.floor(i / across)))) / scale,
            ] as const;
          };
          const [a, b] = [await draw(theirs, corner), await draw(ours, [0, 0])];
          // The middle value of a small square, so picture compression matters less.
          const colour = (context: CanvasRenderingContext2D, x: number, y: number) => {
            const { data } = context.getImageData(
              Math.round(x * scale) - 2,
              Math.round(y * scale) - 2,
              5,
              5,
            );
            return [0, 1, 2].map((channel) => {
              const values = Array.from({ length: 25 }, (_, i) => data[i * 4 + channel]!);
              return values.sort((m, n) => m - n)[12]!;
            });
          };
          const shades = colours.map(([name, x, y]) => ({
            name,
            a: colour(a, x, y),
            b: colour(b, x, y),
          }));
          const starts = items.map((item) => ({
            name: item[0],
            a: start(a, item, 0),
            b: start(b, item, 3),
          }));
          return { starts, shades };
        },
        { theirs, ours, corner, items, colours, light, scale: SCALE },
      );

      const off = starts
        .map(({ name, a, b }) => {
          const [, across, down] = allowed[name] ?? ['', 0, 0];
          return { name, left: b[0] - a[0] - across, top: b[1] - a[1] - down };
        })
        .filter(({ left, top }) => Math.max(Math.abs(left), Math.abs(top)) > PASS)
        .map(({ name, left, top }) => `${name}: ${left.toFixed(1)} across, ${top.toFixed(1)} down`);
      const wrong = shades
        .filter(({ a, b }) => a.some((value, i) => Math.abs(value - (b[i] ?? 0)) > COLOUR))
        .map(({ name, a, b }) => `${name}: ${b.join()} instead of ${a.join()}`);
      expect([...off, ...wrong]).toEqual([]);
    });
  });
}
