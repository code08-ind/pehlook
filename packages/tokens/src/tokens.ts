/** Values from docs/08-UI-UX-Design.md, sections 3 to 8. Change the document first. */

export const color = {
  lilac: {
    stone: '#E4E5E0',
    stoneRaised: '#EFEFEB',
    white: '#FFFFFF',
    day: '#F8F8F6',
    main: '#BBB3CA',
    light: '#D2CADF',
    tab: '#E0DCE6',
    ink: '#131313',
    onInk: '#FFFFFF',
    quiet: '#565752',
    quietOnCard: '#3F374D',
    label: '#625B6C',
    chipBorder: '#C8C9C4',
    divider: '#C1B9CC',
    dash: '#D6D4D0',
  },
  rose: { main: '#CB9CA5', inner: '#D7B4B9', row: '#DBC8CA' },
  mint: { main: '#9ECCC8', row: '#C2D6CF' },
  glass: {
    panel: '#F8F8FA',
    panelWarm: '#FAF7F8',
    row: '#F7F4FA',
    white: '#FFFFFF',
    bubble: '#FDFDFD',
    track: '#E0E0E0',
    rail: '#EEEDF0',
    ink: '#000000',
    inkEdge: '#313131',
    onInk: '#FFFFFF',
    quiet: '#979799',
    time: '#939393',
  },
  track: { peri: '#F6F7FF', pink: '#FFF6F9' },
  chart: { peri: '#C2C1FF', coral: '#FFB2B8', pink: '#FEB3CF' },
  status: { alert: '#F85757', dot: '#DC493A', live: '#2ABD1A' },
} as const;

type Stop = readonly [color: string, percent: number];
export interface Gradient {
  readonly angle: 90 | 135 | 180;
  readonly stops: readonly Stop[];
}

const diagonal = (from: string, to: string): Gradient => ({
  angle: 135,
  stops: [
    [from, 0],
    [to, 100],
  ],
});
const across = (from: string, to: string): Gradient => ({ ...diagonal(from, to), angle: 90 });
const down = (from: string, to: string): Gradient => ({ ...diagonal(from, to), angle: 180 });

export const gradient = {
  app: {
    angle: 180,
    stops: [
      ['#ECE8F9', 0],
      ['#EFECF4', 45],
      ['#F2EFE5', 100],
    ],
  },
  chat: {
    angle: 180,
    stops: [
      ['#EFEAF8', 0],
      ['#EEE4E8', 50],
      ['#F8E8E6', 100],
    ],
  },
  web: {
    angle: 135,
    stops: [
      ['#ECEAF8', 0],
      ['#EFEDEC', 60],
      ['#F3EEE7', 100],
    ],
  },
  brand: {
    angle: 180,
    stops: [
      ['#E5E5FC', 0],
      ['#FFEDF3', 50],
      ['#F2EFE5', 100],
    ],
  },
  pink: diagonal('#FFEDF3', '#FFC0D5'),
  peri: diagonal('#E5E5FC', '#D3D6FE'),
  coral: diagonal('#FEDFE3', '#FFCFD1'),
  orchid: diagonal('#FFEAFA', '#FEC2F4'),
  barPeri: across('#D6D9FE', '#C1C3FF'),
  barPink: across('#FFCCDD', '#FEB6CE'),
  tilePeri: diagonal('#DFE2FE', '#DBDBFB'),
  tilePink: diagonal('#FEE3E3', '#FFCED3'),
  sub: down('#F6F2FF', '#FFEEED'),
  callout: down('#FFEDF3', '#FFC0D5'),
  promo: down('#050505', '#303030'),
} as const satisfies Record<string, Gradient>;
export type GradientName = keyof typeof gradient;

/** How strongly black or white shows over what is behind it. */
export const frost = { cameraTop: 0.16, cameraControl: 0.33, chip: 0.6, bar: 0.4 } as const;

export const font = { main: 'Urbanist', fallback: 'Poppins' } as const;

/** [size, line height] */
export const type = {
  lilac: {
    display: [48, 50],
    number: [40, 44],
    figure: [32, 38],
    title: [28, 34],
    heading: [20, 26],
    row: [16, 20],
    body: [14, 20],
    label: [12, 16],
    caption: [12, 16],
  },
  glass: {
    display: [34, 40],
    number: [40, 44],
    figure: [40, 44],
    title: [25, 30],
    heading: [23, 28],
    row: [20, 26],
    body: [15, 18],
    label: [14, 18],
    caption: [12, 16],
  },
  web: {
    display: [46, 54],
    number: [40, 44],
    title: [28, 34],
    'card-title': [26, 32],
    heading: [28, 34],
    row: [16, 22],
    body: [16, 22],
    label: [14, 18],
    caption: [12, 16],
  },
} as const;
export type Theme = 'lilac' | 'glass';
export type TextStyleName = keyof (typeof type)['glass'];

/** Hindi marks need 20% more line height. */
export const HINDI_LINE_HEIGHT = 1.2;

export const space = {
  tight: 4,
  button: 8,
  row: 12,
  margin: 16,
  bottom: 24,
  webMargin: 30,
  webCard: 11,
} as const;

export const radius = {
  lilac: { button: 999, card: 32, inner: 28, row: 999, chip: 999, tile: 999, sheet: 32 },
  glass: { button: 20, card: 28, inner: 24, row: 28, chip: 14, tile: 16, bubble: 18, black: 14 },
  web: { button: 20, card: 24, inner: 20, chip: 14, frame: 32 },
} as const;

export const size = {
  button: 56,
  webButton: 60,
  row: 67,
  tile: 48,
  small: 40,
  selectedRow: 62,
  icon: 24,
  iconLine: 1.5,
} as const;

export const motion = {
  press: 120,
  screen: 220,
  loading: 900,
  pressScale: 0.97,
  disabledOpacity: 0.4,
} as const;
