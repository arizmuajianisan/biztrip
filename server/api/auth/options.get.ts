/** Tells the sign-in page what this deployment offers. */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  return {
    google: !!(config.oauth.google.clientId && config.oauth.google.clientSecret),
    signup: isSignupOpen(event)
  }
})
