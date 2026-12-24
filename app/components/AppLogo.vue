<script setup lang="ts">
/**
 * The BizTrip mark: a suitcase whose bottom edge is a torn receipt. The same
 * drawing lives in `public/favicon.svg`; keep the two in step.
 */
withDefaults(defineProps<{
  /** Lets the wordmark drop away where space is tight. */
  wordmarkClass?: string
}>(), { wordmarkClass: '' })
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <svg
      viewBox="0 0 64 64"
      class="size-8 shrink-0"
      aria-hidden="true"
    >
      <rect
        width="64"
        height="64"
        rx="14"
        fill="#0A5331"
      />
      <path
        d="M25 19v-4.5a3.5 3.5 0 0 1 3.5-3.5h7a3.5 3.5 0 0 1 3.5 3.5V19"
        fill="none"
        stroke="#fff"
        stroke-width="4"
      />
      <path
        d="M15 18h34a4 4 0 0 1 4 4v31l-7-6-7 6-7-6-7 6-7-6-7 6V22a4 4 0 0 1 4-4z"
        fill="#fff"
      />
      <path
        d="M21.5 40c12 0 9-13 21-13"
        fill="none"
        stroke="#0A5331"
        stroke-width="4"
      />
      <circle
        cx="21.5"
        cy="40"
        r="4"
        fill="#0A5331"
      />
      <circle
        cx="42.5"
        cy="27"
        r="5"
        fill="#00A155"
      />
    </svg>
    <span
      class="font-semibold text-lg tracking-tight text-highlighted"
      :class="wordmarkClass"
    >BizTrip</span>
  </span>
</template>
