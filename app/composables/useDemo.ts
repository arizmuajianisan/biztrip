/** Starts a demo account and opens its sample trip. */
export function useDemo() {
  const { fetch: refreshSession } = useUserSession()
  const starting = ref(false)
  const error = ref<string | null>(null)

  async function start() {
    error.value = null
    starting.value = true
    try {
      const { tripId } = await $fetch('/api/auth/demo', { method: 'POST' })
      await refreshSession()
      await navigateTo(`/trips/${tripId}`)
    } catch (e) {
      error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
        ?? 'Could not start the demo. Try again.'
    } finally {
      starting.value = false
    }
  }

  return { starting, error, start }
}
