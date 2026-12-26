<script setup lang="ts">
defineProps<{ options?: { google: boolean, signup: boolean } | null, onDark?: boolean }>()

const { starting, error, start } = useDemo()
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-col sm:flex-row sm:flex-wrap gap-3">
      <template v-if="options?.signup">
        <UButton
          label="Try the demo"
          size="xl"
          :loading="starting"
          class="justify-center"
          :class="onDark && 'bg-white text-green-900 hover:bg-green-50 active:bg-green-100 disabled:bg-white aria-disabled:bg-white focus-visible:outline-white'"
          @click="start"
        />
        <UButton
          v-if="options.google"
          to="/api/auth/google"
          external
          label="Continue with Google"
          icon="i-simple-icons-google"
          size="xl"
          color="neutral"
          variant="outline"
          class="justify-center"
          :class="onDark && 'bg-transparent text-white ring-white/50 hover:bg-white/10 active:bg-white/15 focus-visible:ring-white'"
        />
      </template>
      <UButton
        v-else
        to="/login"
        label="Sign in"
        size="xl"
        class="justify-center"
        :class="onDark && 'bg-white text-green-900 hover:bg-green-50 active:bg-green-100 focus-visible:outline-white'"
      />
    </div>
    <p
      v-if="options?.signup"
      class="text-sm"
      :class="onDark ? 'text-green-100' : 'text-muted'"
    >
      The demo opens a sample trip. You don't need an account.
    </p>
    <UAlert
      v-if="error"
      color="error"
      variant="solid"
      icon="i-lucide-triangle-alert"
      :description="error"
    />
  </div>
</template>
