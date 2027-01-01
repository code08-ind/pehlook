/** The settings a worker needs, from the local Supabase on this computer. */
const { stdout } = await new Deno.Command('pnpm', {
  args: ['exec', 'supabase', 'status', '-o', 'env'],
}).output();
const found = new TextDecoder().decode(stdout);
const local = (name: string) => {
  const value = new RegExp(`^${name}="?([^"\n]+)`, 'm').exec(found)?.[1];
  if (!value) throw new Error(`${name} not found. Is the local Supabase running? pnpm db:start`);
  return value;
};
for (const [name, from] of [
  ['SUPABASE_URL', 'API_URL'],
  ['SUPABASE_SERVICE_ROLE_KEY', 'SERVICE_ROLE_KEY'],
  ['R2_ENDPOINT', 'STORAGE_S3_URL'],
  ['R2_ACCESS_KEY_ID', 'S3_PROTOCOL_ACCESS_KEY_ID'],
  ['R2_SECRET_ACCESS_KEY', 'S3_PROTOCOL_ACCESS_KEY_SECRET'],
] as const) {
  Deno.env.set(name, local(from));
}
Deno.env.set('R2_PHOTOS_BUCKET', 'photos');
Deno.env.set('R2_PREVIEWS_BUCKET', 'previews');
