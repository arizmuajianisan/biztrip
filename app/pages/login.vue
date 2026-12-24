<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import type { GoogleRefusal } from '#shared/domain/googleSignIn'
import { safeRedirect } from '#shared/domain/redirect'

definePageMeta({ layout: 'blank' })
useSeoMeta({ title: 'Sign in' })

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password')
})

type Schema = z.output<typeof schema>

const state = reactive<Partial<Schema>>({ email: undefined, password: undefined })
const loading = ref(false)

const route = useRoute()
const redirect = computed(() => safeRedirect(route.query.redirect))

const GOOGLE_ERRORS: Record<GoogleRefusal | 'google_cancelled' | 'google_failed', string> = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in did not work. Try again.',
  google_unverified: 'Verify your email address with Google first, then try again.',
  google_deactivated: 'This account is deactivated. Contact the administrator.',
  google_link_refused: 'This email already has an account that can\'t be linked to this Google account. Sign in with your password.',
  google_no_account: 'There is no account for this email. Ask an administrator to add you.'
}
const error = ref<string | null>(GOOGLE_ERRORS[route.query.error as keyof typeof GOOGLE_ERRORS] ?? null)

const startingDemo = ref(false)

async function startDemo() {
  error.value = null
  startingDemo.value = true
  try {
    const { tripId } = await $fetch('/api/auth/demo', { method: 'POST' })
    await refreshSession()
    await navigateTo(`/trips/${tripId}`)
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'Could not start the demo. Try again.'
  } finally {
    startingDemo.value = false
  }
}

const { data: options } = await useFetch('/api/auth/options')
const { fetch: refreshSession } = useUserSession()

async function onSubmit(event: FormSubmitEvent<Schema>) {
  error.value = null
  loading.value = true
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: event.data })
    await refreshSession()
    await navigateTo(redirect.value)
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'Could not sign in. Please try again.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UCard class="w-full max-w-sm">
    <template #header>
      <h1>
        <AppLogo />
      </h1>
      <p class="text-sm text-muted mt-2">
        Sign in to track your business trip expenses.
      </p>
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :description="error"
      class="mb-4"
    />

    <div
      v-if="options?.signup"
      class="space-y-2 mb-4"
    >
      <UButton
        label="Try the demo"
        icon="i-lucide-play"
        block
        :loading="startingDemo"
        @click="startDemo"
      />
      <p class="text-sm text-muted">
        Opens a sample trip. No sign-up needed.
      </p>
    </div>

    <div
      v-if="options?.google"
      class="space-y-4 mb-4"
    >
      <UButton
        :to="`/api/auth/google?redirect=${encodeURIComponent(redirect)}`"
        external
        label="Continue with Google"
        icon="i-simple-icons-google"
        color="neutral"
        variant="outline"
        block
      />
      <p
        v-if="options.signup"
        class="text-sm text-muted"
      >
        New here? Continuing with Google creates your account.
      </p>
      <USeparator label="or" />
    </div>

    <UForm
      :schema="schema"
      :state="state"
      class="space-y-4"
      @submit="onSubmit"
    >
      <UFormField
        label="Email"
        name="email"
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="email"
          placeholder="you@company.com"
          class="w-full"
        />
      </UFormField>

      <UFormField
        label="Password"
        name="password"
      >
        <UInput
          v-model="state.password"
          type="password"
          autocomplete="current-password"
          class="w-full"
        />
      </UFormField>

      <UButton
        type="submit"
        label="Sign in"
        :color="options?.signup ? 'neutral' : 'primary'"
        :variant="options?.signup ? 'subtle' : 'solid'"
        block
        :loading="loading"
      />
    </UForm>

    <template #footer>
      <ULink
        to="/privacy"
        class="text-sm text-muted underline"
      >Privacy</ULink>
    </template>
  </UCard>
</template>
