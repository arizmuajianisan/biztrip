<script setup lang="ts">
definePageMeta({ layout: 'blank' })
useSeoMeta({ title: 'Privacy' })
</script>

<template>
  <article class="w-full max-w-2xl py-10 space-y-6">
    <NuxtLink
      to="/"
      aria-label="BizTrip home"
      class="inline-block"
    >
      <AppLogo />
    </NuxtLink>

    <div>
      <h1 class="text-2xl font-semibold tracking-tight">
        Privacy
      </h1>
      <p class="text-sm text-muted">
        Last updated 25 December 2026
      </p>
    </div>

    <section class="space-y-2">
      <h2 class="font-medium">
        What BizTrip stores
      </h2>
      <p>
        Your name and email address, and the trips, budgets, expenses, notes and receipts you add.
        If you sign in with Google, BizTrip also stores your Google account ID so it can recognise you next time.
        It does not get your Google password, and it cannot read your Gmail, Drive or contacts.
        The demo needs none of your details, stops working after 24 hours, and is then removed.
      </p>
    </section>

    <section class="space-y-2">
      <h2 class="font-medium">
        How it is used
      </h2>
      <p>
        Only to run the app for you. Your data is not sold, used for advertising or used to train AI models.
        One cookie keeps you signed in, and short-lived ones are used while you sign in with Google.
      </p>
    </section>

    <section class="space-y-2">
      <h2 class="font-medium">
        Who can see it
      </h2>
      <p>
        Other users cannot see your trips. The administrator who runs this site can, for support and maintenance.
        Data is hosted by Neon (database) and Cloudflare (website and receipt files).
        Exchange rates come from Frankfurter, which receives only currency codes and dates.
      </p>
    </section>

    <section class="space-y-2">
      <h2 class="font-medium">
        Deleting your data
      </h2>
      <p>
        You can delete a receipt, an expense or a whole trip at any time.
        If you signed up yourself, deleting your account from the Account page removes everything in it from the app.
        Copies in the hosting providers' backups expire on their own schedule.
        If a company gave you your account, ask its administrator.
      </p>
    </section>

    <section class="space-y-2">
      <h2 class="font-medium">
        Questions
      </h2>
      <p>
        BizTrip is run by Ariz Muajianisan. Get in touch through
        <ULink
          to="https://github.com/arizmuajianisan"
          target="_blank"
          class="text-primary underline"
        >GitHub</ULink>. Please don't post personal details in a public issue.
      </p>
    </section>
  </article>
</template>
