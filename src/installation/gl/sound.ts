/**
 * A graphics card answers some sums with no number at all, and whatever is averaged with
 * that is lost as well: one such pixel in the glow or in a mirror's smaller copies is a
 * black screen. So nothing is spread without passing through here. No comparison holds
 * for such a value, which is how it is caught.
 */
export const SOUND = /* glsl */ `
  vec3 sound(vec3 c){ return mix(vec3(0.0), min(c, vec3(512.0)), greaterThanEqual(c, vec3(0.0))); }
`;

const READ = 'vec4 texel = texture2D( tDiffuse, vUv );';

/** The bright pass of the bloom, taking in only what is a number. */
export function guarded(brightPass: string): string {
  if (!brightPass.includes(READ)) throw new Error('the bright pass reads its picture differently');
  return brightPass
    .replace('void main()', `${SOUND}\nvoid main()`)
    .replace(READ, `${READ}\ntexel = vec4(sound(texel.rgb), clamp(texel.a, 0.0, 1.0));`);
}
