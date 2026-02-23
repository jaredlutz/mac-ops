import { z } from 'zod';

export const killProcessBodySchema = z.object({
  pid: z.union([z.number(), z.string()]).transform((v, _ctx) => (typeof v === 'string' ? parseInt(v, 10) : v)).refine(n => Number.isInteger(n) && n > 0, 'Invalid PID')
});

export const fixRenderersBodySchema = z.object({
  threshold: z.number().min(1).max(500).optional()
}).transform((d, _ctx) => ({ ...d, threshold: d.threshold ?? 50 }));

export const fixVisualsBodySchema = z.object({
  reduce: z.boolean().optional()
}).transform((d, _ctx) => ({ reduce: d.reduce !== false }));

export const fixDiskBodySchema = z.object({
  includeRisky: z.boolean().optional()
}).transform((d, _ctx) => ({ includeRisky: d.includeRisky === true }));

export const fixSpotlightBodySchema = z.object({
  state: z.enum(['on', 'off']),
  path: z.string().min(1, 'path is required')
});

export const actionRunBodySchema = z.object({
  action: z.string().min(1, 'action is required'),
  parameters: z.record(z.string(), z.unknown()).optional(),
  dryRun: z.boolean().optional()
}).transform((d, _ctx) => ({ ...d, parameters: d.parameters ?? {}, dryRun: d.dryRun ?? false }));

export type KillProcessBody = z.infer<typeof killProcessBodySchema>;
export type FixRenderersBody = z.infer<typeof fixRenderersBodySchema>;
export type FixVisualsBody = z.infer<typeof fixVisualsBodySchema>;
export type FixDiskBody = z.infer<typeof fixDiskBodySchema>;
export type FixSpotlightBody = z.infer<typeof fixSpotlightBodySchema>;
export type ActionRunBody = z.infer<typeof actionRunBodySchema>;
