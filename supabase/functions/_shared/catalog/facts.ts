import { z } from 'zod';

/** The standard names, from docs/05-Database-Design.md section 12. A number has a unit and a limit. */
const LENGTH = { unit: 'mm', max: 100_000, whole: true };
const NUMBERS: Record<string, { unit: string; max: number; whole?: boolean }> = {
  ...Object.fromEntries(
    [
      'width_mm',
      'height_mm',
      'depth_mm',
      'pattern_repeat_mm',
      'fabric_width_mm',
      'drop_mm',
      'inner_diameter_mm',
      'seat_height_mm',
      'seat_depth_mm',
      'open_depth_mm',
      'packed_width_mm',
      'base_diameter_mm',
      'air_gap_mm',
      'door_swing_mm',
      'width_with_mirrors_mm',
      'door_open_mm',
      'ground_clearance_mm',
      'boot_width_mm',
      'tile_width_mm',
    ].map((key) => [key, LENGTH]),
  ),
  weight_g: { unit: 'g', max: 10_000_000 },
  capacity_ml: { unit: 'ml', max: 10_000_000 },
  energy_kwh_year: { unit: 'kWh/year', max: 100_000 },
  coverage_m2_per_unit: { unit: 'm2', max: 10_000 },
};
const WORDS = ['material', 'stretch', 'purity', 'stone', 'induction_ready', 'plug_type'];

const words = z.string().trim().min(1).max(80);

/** Checks a value and adds its unit. */
function known(fact: { key: string; value: number | string | null }, ctx: z.RefinementCtx) {
  const number = Object.hasOwn(NUMBERS, fact.key) ? NUMBERS[fact.key] : undefined;
  const { value } = fact;
  const fine =
    value === null
      ? number || WORDS.includes(fact.key)
      : number
        ? typeof value === 'number' &&
          value > 0 &&
          value <= number.max &&
          (!number.whole || Number.isInteger(value))
        : WORDS.includes(fact.key) && typeof value === 'string';
  if (!fine) ctx.addIssue({ code: 'custom', message: 'Not a fact' });
  return { ...fact, unit: number?.unit ?? null };
}

const once = (facts: { key: string }[]) =>
  new Set(facts.map(({ key }) => key)).size === facts.length;

/** Where a person's own facts can come from. How far each is believed follows from it, in SQL. */
const source = z.enum(['user_tape', 'user_typed', 'phone_scan', 'ai']);

export const facts = z
  .array(
    z
      .strictObject({ key: z.string(), value: z.union([z.number(), words]), source })
      .transform(known),
  )
  .max(30)
  .refine(once);

/** `PATCH /products/{id}/facts`. A null value takes the fact away. */
export const factChanges = z.strictObject({
  facts: z
    .array(
      z
        .strictObject({ key: z.string(), value: z.union([z.number(), words, z.null()]), source })
        .transform(known),
    )
    .min(1)
    .max(30)
    .refine(once),
});

/** What AI read. A fact that makes no sense is left out, and the others are kept. */
const readFact = z
  .object({ key: z.string(), value: z.union([z.number(), words]) })
  .transform(known);
export const factsRead = z
  .array(z.unknown())
  .catch([])
  .transform((all) => {
    const good = new Map<string, z.infer<typeof readFact>>();
    for (const one of all.slice(0, 30)) {
      const { success, data } = readFact.safeParse(one);
      if (success && !good.has(data.key)) good.set(data.key, data);
    }
    return [...good.values()];
  });
