import type { AppEnv } from '../env'

/**
 * THE ONE PLACE that names models (all calls go through OpenRouter, from the server only).
 * Change a default here, or set the plain (non-secret) Cloudflare variables MODEL_PLANNER,
 * MODEL_CODER, MODEL_FIXER to switch without a code change. A wrong id shows up as a clear
 * "model rejected" error on the build receipt and the build is refunded.
 */
export const DEFAULT_MODELS = {
  planner: 'google/gemini-2.5-flash',
  coder: 'google/gemini-2.5-pro',
  fixer: 'google/gemini-2.5-pro',
} as const

export type ModelRole = keyof typeof DEFAULT_MODELS

const MODEL_ID = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i

export function resolveModel(role: ModelRole, env: AppEnv): string {
  const override = { planner: env.MODEL_PLANNER, coder: env.MODEL_CODER, fixer: env.MODEL_FIXER }[role]?.trim()
  return override && MODEL_ID.test(override) ? override : DEFAULT_MODELS[role]
}
