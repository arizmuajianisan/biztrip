import type { H3Event } from 'h3'

/** Off unless a deployment opts in, so a company's copy never admits strangers. */
export function isSignupOpen(event: H3Event): boolean {
  // Environment values arrive as a string locally and as a boolean on Workers.
  return String(useRuntimeConfig(event).openSignup) === 'true'
}
