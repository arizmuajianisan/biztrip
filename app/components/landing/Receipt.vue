<script setup lang="ts">
import { buildDemoTrip } from '#shared/domain/demo'
import { formatMoney, toHome } from '#shared/domain/money'
import { computeSummary } from '#shared/domain/summary'

/*
 * The demo trip's settlement, worked out by the app's own code so these figures
 * always match what the demo opens with. The date only affects dates, which are
 * not shown.
 */
const trip = buildDemoTrip(new Date(0))
const lines = trip.expenses.map(e => ({ ...e, amountHome: toHome(e.amount, e.rate, trip.homeCurrency) }))
const summary = computeSummary({
  homeCurrency: trip.homeCurrency,
  budgets: trip.budgets,
  expenses: lines,
  advanceHome: trip.advance
})

const categories = new Map(trip.budgets.map(b => [b.id, b]))
const reimbursable = lines
  .map(e => ({ ...e, category: categories.get(e.categoryId)! }))
  .filter(e => e.category.kind === 'reimbursable')
const money = (value: number) => formatMoney(value, trip.homeCurrency)
</script>

<template>
  <!-- Paper stays white in dark mode, so its colours are fixed rather than themed. -->
  <div class="receipt-shadow w-full max-w-md">
    <div class="receipt bg-white text-slate-700 px-5 sm:px-8 pt-8 pb-12">
      <div class="pb-4 border-b border-dashed border-slate-300">
        <p class="text-lg font-semibold text-slate-900">
          {{ trip.name }}
        </p>
        <p class="text-sm">
          Sample trip, paid in yen and budgeted in dollars
        </p>
      </div>

      <dl class="py-4 space-y-3 border-b border-dashed border-slate-300">
        <div
          v-for="line in reimbursable"
          :key="line.note"
          class="flex items-baseline justify-between gap-4"
        >
          <dt class="min-w-0">
            <span class="block text-slate-900">{{ line.note }}</span>
            <span class="block text-sm">{{ line.category.name }}</span>
          </dt>
          <dd class="text-right shrink-0">
            <span class="figure block text-slate-900">{{ money(line.amountHome) }}</span>
            <span
              v-if="line.currency !== trip.homeCurrency"
              class="figure block text-sm"
            >{{ formatMoney(line.amount, line.currency) }}</span>
          </dd>
        </div>
      </dl>

      <dl class="pt-4 space-y-1.5">
        <div class="flex justify-between gap-4">
          <dt>Cash advance</dt>
          <dd class="figure whitespace-nowrap">
            {{ money(summary.advanceHome) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt>Spent for the company</dt>
          <dd class="figure whitespace-nowrap">
            − {{ money(summary.reimbursableActual) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt>Per diem you keep</dt>
          <dd class="figure whitespace-nowrap">
            − {{ money(summary.perDiemKept) }}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 pt-3 text-slate-900 font-semibold">
          <dt>Return to company</dt>
          <dd class="figure text-2xl text-green-700">
            {{ money(summary.returnToCompany) }}
          </dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<style scoped>
/* The torn bottom edge from the logo. */
.receipt {
  --tooth: 24px;
  mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / var(--tooth) 100%;
}

/* On the wrapper, because the mask would cut off the receipt's own shadow. */
.receipt-shadow {
  filter: drop-shadow(0 12px 24px rgb(5 46 22 / 0.28));
}

/* Feeds out once, line by line, like a till printer. */
@media (prefers-reduced-motion: no-preference) {
  .receipt {
    animation: print 1.1s steps(16) both;
  }
}

@keyframes print {
  from {
    clip-path: inset(0 0 100% 0);
  }

  to {
    clip-path: inset(0);
  }
}
</style>
