import type { AppEnv } from '../env'

/**
 * THE ONE PLACE that names models (all calls go through OpenRouter, from the server only).
 *
 * Architect and worker: an expensive model only DIRECTS (a short blueprint, a short piece of advice), a cheap one WRITES.
 *  - architect  analyses the idea, sets the design identity and the file plan. Short output, never code.
 *               Also gives a short piece of advice once two repairs have failed.
 *  - builder    writes the FIRST full multi-file project (the strongest coding model; the quality of the app is decided here).
 *  - worker     small edits (search and replace patches) and repairs: cheap and fast.
 *  - chat       talks before and during a project (greetings, clarifying questions). Never the architect.
 *
 * Prices per million tokens (checked on OpenRouter): architect $2 in / $10 out, worker $0.26 in / $1.03 out.
 * The older Sonnet 3.5 / 3.7 ids no longer exist there, and the Gemini 2.5 models expire on 2026-12-01.
 * Change a default here, or set the plain (non-secret) Cloudflare variables MODEL_ARCHITECT, MODEL_WORKER,
 * MODEL_CHAT to switch without a code change. A wrong id shows up as a clear "model rejected" error on the
 * build receipt and the build is refunded.
 */
export const DEFAULT_MODELS = {
  architect: 'anthropic/claude-sonnet-5.5',
  /** Writes the FIRST full project: the quality of the whole app is decided here, so it is the strongest coding model. */
  builder: 'anthropic/claude-sonnet-5.5',
  worker: 'deepseek/deepseek-chat',
  chat: 'deepseek/deepseek-chat',
} as const

export type ModelRole = keyof typeof DEFAULT_MODELS
export type Models = Record<ModelRole, string>

const MODEL_ID = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i

export function resolveModel(role: ModelRole, env: AppEnv): string {
  const override = { architect: env.MODEL_ARCHITECT, builder: env.MODEL_BUILDER, worker: env.MODEL_WORKER, chat: env.MODEL_CHAT }[role]?.trim()
  return override && MODEL_ID.test(override) ? override : DEFAULT_MODELS[role]
}

export function resolveModels(env: AppEnv): Models {
  return { architect: resolveModel('architect', env), builder: resolveModel('builder', env), worker: resolveModel('worker', env), chat: resolveModel('chat', env) }
}
