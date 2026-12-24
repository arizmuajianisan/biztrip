<script setup lang="ts">
useHead({
  meta: [
    // viewport-fit=cover lets env(safe-area-inset-*) resolve on notched iPhones.
    { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
    { name: 'theme-color', content: '#0A5331' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
    { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    { rel: 'manifest', href: '/site.webmanifest' }
  ],
  htmlAttrs: {
    lang: 'en'
  }
})

const title = 'BizTrip'
const description = 'Track business trip expenses with receipts and produce a finance-ready settlement report.'

useSeoMeta({
  title,
  titleTemplate: chunk => chunk === title ? title : `${chunk} · ${title}`,
  description,
  robots: 'noindex, nofollow'
})
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
