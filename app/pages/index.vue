<script setup lang="ts">
definePageMeta({ layout: false })

const { data: options } = await useFetch('/api/auth/options')

const url = useRequestURL()
const headline = 'Finish the trip with your expense report already done'
const description = 'BizTrip tracks business trip expenses in any currency, keeps the receipts, and works out what you return to your company.'

useSeoMeta({
  title: 'BizTrip',
  description,
  ogTitle: `BizTrip: ${headline}`,
  ogDescription: description,
  ogType: 'website',
  ogUrl: `${url.origin}/`,
  ogImage: `${url.origin}/icon-512.png`,
  twitterCard: 'summary',
  // The rest of the site stays out of search engines, as does a private copy.
  robots: () => options.value?.signup ? 'index, follow' : 'noindex, nofollow'
})

const stages = [
  {
    title: 'Before you leave',
    text: 'Enter the budget your company gave you for flights, hotel, transport and the rest, plus the cash advance you received.'
  },
  {
    title: 'While you travel',
    text: 'Add each expense as you pay, in the currency you paid with, and take a photo of the receipt. You always see what is left in each category.'
  },
  {
    title: 'When you get back',
    text: 'Open the report, print it or save it as a PDF, and send it to finance. The settlement is already worked out.'
  }
]

const details = [
  {
    title: 'Exchange rates that stay put',
    text: 'Each expense keeps the rate from the day you paid, so your totals don\'t change later. If no rate is published for a currency, you can enter one yourself.'
  },
  {
    title: 'Per diem kept separate',
    text: 'Your daily allowance is yours to keep, spent or not. BizTrip tracks it, but never counts it as money to return.'
  },
  {
    title: 'Receipts next to their expenses',
    text: 'Photos are attached to the expense they belong to and printed at the end of the report, so finance doesn\'t have to ask.'
  },
  {
    title: 'A copy for finance, a copy for you',
    text: 'The company report hides what you spent your per diem on. Turn it on when you want the full picture for yourself.'
  }
]
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <div class="bg-green-900 text-white">
      <header class="max-w-5xl w-full mx-auto h-16 flex items-center justify-between inset-x-safe">
        <AppLogo wordmark-class="text-white" />
        <UButton
          to="/login"
          label="Sign in"
          color="neutral"
          variant="ghost"
          class="text-white hover:bg-white/10 active:bg-white/15 focus-visible:ring-white"
        />
      </header>
    </div>

    <main class="flex-1">
      <!-- The green stops partway down the receipt, so the paper hangs over the edge. -->
      <section class="hero">
        <div class="max-w-5xl mx-auto inset-x-safe pt-10 sm:pt-16 grid gap-12 lg:grid-cols-[1fr_26rem] lg:gap-16 items-start">
          <div class="space-y-6 lg:pt-10">
            <h1 class="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-balance text-white">
              {{ headline }}
            </h1>
            <p class="text-lg text-green-100 max-w-[34rem] text-pretty">
              Log what you spend as you go, in any currency. BizTrip keeps the receipts and works out
              exactly what goes back to your company.
            </p>
            <LandingActions
              :options="options"
              on-dark
            />
          </div>
          <LandingReceipt class="mx-auto lg:mx-0" />
        </div>
      </section>

      <section class="max-w-5xl mx-auto inset-x-safe pt-20 sm:pt-24">
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-balance text-highlighted">
          Three moments, instead of one long evening with a pile of receipts
        </h2>
        <ol class="mt-10 grid gap-8 sm:grid-cols-3 sm:gap-10">
          <li
            v-for="stage in stages"
            :key="stage.title"
            class="space-y-2 border-t-2 border-primary pt-4"
          >
            <h3 class="font-semibold text-lg text-highlighted">
              {{ stage.title }}
            </h3>
            <p class="text-pretty">
              {{ stage.text }}
            </p>
          </li>
        </ol>
      </section>

      <section class="max-w-5xl mx-auto inset-x-safe pt-20 sm:pt-24 grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div class="space-y-3">
          <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-balance text-highlighted">
            The parts that usually go wrong
          </h2>
          <p class="text-pretty text-muted">
            BizTrip was made after reporting trips from memory: missed expenses, mistyped amounts
            and receipts nobody photographed.
          </p>
        </div>
        <dl class="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          <div
            v-for="detail in details"
            :key="detail.title"
            class="space-y-1.5"
          >
            <dt class="font-semibold text-highlighted">
              {{ detail.title }}
            </dt>
            <dd class="text-pretty">
              {{ detail.text }}
            </dd>
          </div>
        </dl>
      </section>

      <section class="max-w-5xl mx-auto inset-x-safe py-20 sm:py-24">
        <div class="border-t border-default pt-12 space-y-6">
          <div class="space-y-2">
            <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-balance text-highlighted">
              Have a look around before your next trip
            </h2>
            <p class="max-w-[38rem] text-pretty">
              Other users can't see your trips, and you can delete your account and everything in it at any time.
              <ULink
                to="/privacy"
                class="underline text-highlighted"
              >Read what BizTrip stores</ULink>.
            </p>
          </div>
          <LandingActions :options="options" />
        </div>
      </section>
    </main>

    <footer class="border-t border-default">
      <div class="max-w-5xl mx-auto inset-x-safe py-6 pb-safe flex flex-wrap items-center justify-between gap-4 text-sm text-muted">
        <nav class="flex gap-5">
          <ULink
            to="/privacy"
            class="underline"
          >Privacy</ULink>
          <ULink
            to="https://github.com/arizmuajianisan/biztrip"
            target="_blank"
            class="underline"
          >Source code</ULink>
        </nav>
        <UColorModeButton />
      </div>
    </footer>
  </div>
</template>

<style scoped>
.hero {
  background: linear-gradient(var(--color-green-900) calc(100% - 9rem), transparent 0);
}
</style>
