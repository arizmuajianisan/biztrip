<script setup lang="ts">
import { formatMoney, roundMoney } from '#shared/domain/money'
import type { TripSummary } from '#shared/domain/summary'

const props = defineProps<{
  summary: TripSummary
  homeCurrency: string
  advanceAmount: number
  advanceCurrency: string
  advanceRate: number
  settlementCurrency: string
  settlement: { currency: string, rate: number, rateDate: string, amount: number } | null
}>()

// When the rate API is unreachable the figure is still computable by hand.
const manualRate = ref<number | undefined>(undefined)

const effective = computed(() => {
  if (props.settlement) return props.settlement
  if (manualRate.value === undefined || manualRate.value <= 0) return null
  return {
    currency: props.settlementCurrency,
    rate: manualRate.value,
    rateDate: 'manual',
    amount: roundMoney(props.summary.returnToCompany * manualRate.value, props.settlementCurrency)
  }
})

const owed = computed(() => props.summary.companyOwesEmployee > 0)
</script>

<template>
  <section class="space-y-3">
    <h3 class="font-medium border-b border-default pb-1">
      Settlement
    </h3>

    <!-- Every line of the derivation is shown, so finance can check the arithmetic. -->
    <dl class="text-sm space-y-1.5">
      <div class="flex justify-between gap-4">
        <dt>Temporary Payment (cash advance)</dt>
        <dd class="figure text-right">
          {{ formatMoney(summary.advanceBase, homeCurrency) }}
          <span
            v-if="advanceCurrency !== homeCurrency"
            class="text-muted block text-xs"
          >
            {{ formatMoney(advanceAmount, advanceCurrency) }} at {{ advanceRate }} {{ homeCurrency }} per {{ advanceCurrency }}
          </span>
        </dd>
      </div>

      <div
        v-if="summary.advanceAdditional"
        class="flex justify-between gap-4"
      >
        <dt>
          Additional payment
          <span class="text-muted text-xs block">Emergency cash, on top of the advance</span>
        </dt>
        <dd class="figure">
          + {{ formatMoney(summary.advanceAdditional, homeCurrency) }}
        </dd>
      </div>

      <div
        v-if="summary.advanceAdditional"
        class="flex justify-between gap-4 border-t border-default/60 pt-1.5"
      >
        <dt>Total cash held</dt>
        <dd class="figure">
          {{ formatMoney(summary.advanceHome, homeCurrency) }}
        </dd>
      </div>

      <div class="flex justify-between gap-4">
        <dt>Total reimbursable expenses</dt>
        <dd class="figure">
          − {{ formatMoney(summary.reimbursableActual, homeCurrency) }}
        </dd>
      </div>

      <div class="flex justify-between gap-4">
        <dt>
          Per Diem allowance
          <span class="text-muted text-xs block">Retained in full, not reimbursed</span>
        </dt>
        <dd class="figure">
          − {{ formatMoney(summary.perDiemKept, homeCurrency) }}
        </dd>
      </div>

      <div class="flex justify-between gap-4 border-t border-default pt-1.5 font-medium text-base">
        <dt>{{ owed ? 'Company owes you' : 'Return to company' }}</dt>
        <dd
          class="figure"
          :class="owed ? 'text-warning' : ''"
        >
          {{ formatMoney(owed ? summary.companyOwesEmployee : summary.returnToCompany, homeCurrency) }}
        </dd>
      </div>
    </dl>

    <!-- Nothing to convert when the budget is already in the settlement currency. -->
    <div
      v-if="settlementCurrency !== homeCurrency"
      class="bg-elevated/60 rounded-md p-3 space-y-2"
    >
      <div
        v-if="effective"
        class="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4 text-sm"
      >
        <div>
          <p class="font-medium">
            {{ owed ? 'Company owes you' : 'Amount to transfer' }} in {{ effective.currency }}
          </p>
          <p class="text-xs text-muted">
            At {{ effective.rate }} {{ effective.currency }} per {{ homeCurrency }}
            <span v-if="effective.rateDate !== 'manual'">· rate of {{ effective.rateDate }}</span>
            <span v-else>· rate entered manually</span>
          </p>
        </div>
        <p class="figure font-semibold text-lg whitespace-nowrap sm:text-right">
          {{ formatMoney(Math.abs(effective.amount), effective.currency) }}
        </p>
      </div>

      <div
        v-else
        class="space-y-2"
      >
        <p class="text-sm text-warning">
          No published {{ homeCurrency }} → {{ settlementCurrency }} rate available. Enter one to convert.
        </p>
        <UFormField
          :label="`${settlementCurrency} per 1 ${homeCurrency}`"
          class="no-print"
        >
          <UInputNumber
            v-model="manualRate"
            :min="0"
            :step="0.0001"
            :step-snapping="false"
            :format-options="{ maximumFractionDigits: 12 }"
            class="w-full sm:w-60"
          />
        </UFormField>
      </div>
    </div>
  </section>
</template>
