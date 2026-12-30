import { color, frost, gradient, radius, size, space, type, type Gradient } from './tokens';

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export function cssGradient({ angle, stops }: Gradient): string {
  return `linear-gradient(${angle}deg, ${stops.map(([c, at]) => `${c} ${at}%`).join(', ')})`;
}

/** Every token as a CSS variable, for the website. */
export function tokensCss(): string {
  const lines: string[] = [];
  const add = (name: string, value: string) => lines.push(`  --${name}: ${value};`);
  const addPixels = (name: string, value: number) => add(name, `${value}px`);

  for (const [group, values] of Object.entries(color)) {
    for (const [name, value] of Object.entries(values)) add(`${group}-${kebab(name)}`, value);
  }
  for (const [name, value] of Object.entries(gradient))
    add(`grad-${kebab(name)}`, cssGradient(value));
  for (const [name, value] of Object.entries(radius.web)) addPixels(`radius-${name}`, value);
  for (const [name, value] of Object.entries(space)) addPixels(`space-${kebab(name)}`, value);
  for (const [name, value] of Object.entries(size)) addPixels(`size-${kebab(name)}`, value);
  for (const [name, value] of Object.entries(frost)) add(`frost-${kebab(name)}`, `${value * 100}%`);
  for (const [name, [fontSize, line]] of Object.entries(type.web)) {
    add(`type-${name}`, `500 ${fontSize}px/${line}px var(--font)`);
  }
  return `/* Made from src/tokens.ts by build:css. Do not edit. */\n:root {\n${lines.join('\n')}\n}\n`;
}
