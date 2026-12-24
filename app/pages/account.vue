<script setup lang="ts">
useSeoMeta({ title: 'Account' })

const { user, clear } = useUserSession()
const { data: account } = await useFetch('/api/account')

const deleteOpen = ref(false)
const confirmation = ref('')
const deleting = ref(false)
const error = ref<string | null>(null)

const confirmed = computed(() => confirmation.value.trim().toLowerCase() === user.value?.email)

const signInMethods = computed(() => [
  account.value?.google && 'Google',
  account.value?.password && 'Email and password',
  user.value?.demoExpiresAt && 'Demo'
].filter(Boolean).join(', '))

watch(deleteOpen, () => {
  confirmation.value = ''
  error.value = null
})

async function deleteAccount() {
  error.value = null
  deleting.value = true
  try {
    await $fetch('/api/account', { method: 'DELETE' })
    await clear()
    await navigateTo('/login')
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'Could not delete the account. Try again.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-xl sm:text-2xl font-semibold tracking-tight">
      Account
    </h1>

    <UCard>
      <dl class="space-y-3 text-sm">
        <div>
          <dt class="text-muted">
            Name
          </dt>
          <dd>{{ user?.displayName }}</dd>
        </div>
        <div v-if="!user?.demoExpiresAt">
          <dt class="text-muted">
            Email
          </dt>
          <dd class="break-all">
            {{ user?.email }}
          </dd>
        </div>
        <div>
          <dt class="text-muted">
            Sign-in method
          </dt>
          <dd>{{ signInMethods }}</dd>
        </div>
      </dl>
    </UCard>

    <UCard v-if="account?.canDelete">
      <div class="space-y-3">
        <div>
          <h2 class="font-medium">
            Delete account
          </h2>
          <p class="text-sm text-muted">
            Removes your account with every trip, expense and receipt in it. This cannot be undone.
          </p>
        </div>
        <UButton
          label="Delete account"
          color="error"
          variant="subtle"
          @click="deleteOpen = true"
        />
      </div>
    </UCard>

    <p class="text-sm">
      <ULink
        to="/privacy"
        class="text-muted underline"
      >Privacy</ULink>
    </p>

    <UModal
      v-model:open="deleteOpen"
      title="Delete your account?"
      description="Every trip, expense and receipt is deleted too. This cannot be undone."
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="error"
            color="error"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :description="error"
          />
          <UFormField :label="`Type ${user?.email} to confirm`">
            <UInput
              v-model="confirmation"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            @click="deleteOpen = false"
          />
          <UButton
            label="Delete account"
            color="error"
            :disabled="!confirmed"
            :loading="deleting"
            @click="deleteAccount"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
