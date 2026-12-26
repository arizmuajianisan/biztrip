import { can } from '#shared/domain/rbac'

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn, user } = useUserSession()

  if (to.path === '/privacy') return

  // The landing page and sign-in are for visitors; everyone else starts at their trips.
  if (to.path === '/' || to.path === '/login') {
    return loggedIn.value ? navigateTo('/trips') : undefined
  }

  if (!loggedIn.value) {
    return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`)
  }

  const role = user.value!.role

  // Admin and superadmin both reach trip data now, so every signed-in role
  // lands on the trip list; only /admin is gated.
  if (to.path.startsWith('/admin') && !can(role, 'manage_users')) {
    return navigateTo('/trips')
  }
})
