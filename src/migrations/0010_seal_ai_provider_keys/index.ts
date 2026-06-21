/**
 * 0010_seal_ai_provider_keys — seal the plaintext AI provider keys at rest.
 *
 * Vendor API keys (Anthropic / OpenAI / …) lived as plaintext JSON in
 * data/config/ai-provider-manager.json — as sensitive as the broker creds
 * that migration 0009 sealed, but left in the clear. The store is now sealed
 * (AES-256-GCM envelope, machine-bound key at <userDataHome>/sealing.key —
 * see src/core/sealing.ts). The read/write path already handles both shapes;
 * this migration makes sealing EAGER at first boot after upgrade, so plaintext
 * keys don't linger on disk until the next credential change rewrites the file.
 *
 * Also tightens webhook.json (a bearer ingest token) to owner-only (0600).
 *
 * Idempotent: a sealed envelope (or a missing file) is a no-op. Non-object
 * content is left untouched for a human to look at — sealing unrecognized
 * bytes would just bury the problem.
 */

import { writeFile, chmod } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Migration } from '../types.js'
import { isSealedEnvelope, seal } from '@/core/sealing.js'

const AI_PROVIDER_FILE = 'ai-provider-manager.json'
const WEBHOOK_FILE = 'webhook.json'

export const migration: Migration = {
  id: '0010_seal_ai_provider_keys',
  appVersion: '0.51.0-beta.4',
  introducedAt: '2026-06-21',
  affects: [AI_PROVIDER_FILE, WEBHOOK_FILE],
  summary: 'Seal AI provider API keys at rest (AES-256-GCM + 0600) and tighten webhook.json to 0600',
  up: async (ctx) => {
    const raw = await ctx.readJson(AI_PROVIDER_FILE)
    if (raw !== undefined && !isSealedEnvelope(raw)) {
      // Object (the config shape) — seal it. Anything else (array, scalar) is
      // unrecognized; leave it for a human rather than burying the problem.
      if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        const path = resolve(ctx.configDir(), AI_PROVIDER_FILE)
        await writeFile(path, JSON.stringify(await seal(raw), null, 2) + '\n', { mode: 0o600 })
        await chmod(path, 0o600).catch(() => { /* noop — platform without chmod */ })
      }
    }

    // webhook.json stays plaintext (it's read as a normal config section) but
    // its bearer token shouldn't be world-readable. Tighten perms if present.
    const webhook = await ctx.readJson(WEBHOOK_FILE)
    if (webhook !== undefined) {
      await chmod(resolve(ctx.configDir(), WEBHOOK_FILE), 0o600).catch(() => { /* noop */ })
    }
  },
}
