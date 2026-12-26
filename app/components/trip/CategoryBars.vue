<script setup lang="ts">
import { categoryIcon } from '#shared/domain/categories'
import { formatMoney } from '#shared/domain/money'
import type { CategorySummary, TripSummary } from '#shared/domain/summary'

const props = defineProps<{ summary: TripSummary, homeCurrency: string }>()

const reimbursable = computed(() => props.summary.perCategory.filter(r => r.kind === 'reimbursable'))
const perDiem = computed(() => props.summary.perCategory.find(r => r.kind === 'per_diem')!)

function percent(row: CategorySummary) {
  if (row.allowance <= 0) return row.actual > 0 ? 100 : 0
  return Math.min(100, Math.round((row.actual / row.allowance) * 100))
}
</script>

<template>
  <div class="space-y-4">
    <!--
      On mobile the label and the figures each take their own line: a name like
      "Travel Procedure Expense" cannot share a 375px row with two yen amounts
      without truncating one of them into uselessness.
    -->
    <div
      v-for="row in reimbursable"
      :key="row.id"
      class="space-y-1.5"
    >
      <div class="flex items-start gap-2 text-sm sm:items-center">
        <UIcon
          :name="categoryIcon(row)"
          class="size-4 text-muted shrink-0 mt-0.5 sm:mt-0"
        />
        <div class="flex-1 min-w-0 sm:flex sm:items-center sm:gap-2">
          <span class="block break-words sm:flex-1 sm:min-w-0 sm:truncate">
            {{ row.name }}
          </span>
          <span class="figure text-muted text-xs block sm:inline whitespace-nowrap">
            {{ formatMoney(row.actual, homeCurrency) }} / {{ formatMoney(row.allowance, homeCurrency) }}
          </span>
        </div>
        <UBadge
          v-if="row.overBy > 0"
          :label="`+${formatMoney(row.overBy, homeCurrency)}`"
          color="error"
          variant="subtle"
          size="sm"
          class="shrink-0 figure"
        />
      </div>
      <UProgress
        :model-value="percent(row)"
        :color="row.overBy > 0 ? 'error' : 'primary'"
        size="sm"
      />
    </div>

    <USeparator />

    <div class="space-y-1.5">
      <div class="flex items-start gap-2 text-sm">
        <UIcon
          :name="categoryIcon(perDiem)"
          class="size-4 text-primary shrink-0 mt-0.5"
        />
        <div class="flex-1 min-w-0">
          <div class="sm:flex sm:items-center sm:gap-2">
            <span class="sm:flex-1">{{ perDiem.name }}</span>
            <span class="figure text-muted text-xs block sm:inline whitespace-nowrap">
              {{ formatMoney(perDiem.actual, homeCurrency) }} / {{ formatMoney(perDiem.allowance, homeCurrency) }}
            </span>
          </div>
          <span class="text-xs text-muted block">Personal — excluded from the return calculation</span>
        </div>
      </div>
      <UProgress
        :model-value="percent(perDiem)"
        :color="perDiem.overBy > 0 ? 'warning' : 'primary'"
        size="sm"
      />
    </div>
  </div>
</template>
