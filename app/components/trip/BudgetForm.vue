<script setup lang="ts">
import { MAX_CATEGORY_NAME_LENGTH, PER_DIEM_NAME, categoryIcon } from '#shared/domain/categories'
import { MAX_CATEGORIES_PER_TRIP } from '#shared/domain/limits'
import { decimalsFor, formatMoney, roundMoney } from '#shared/domain/money'
import type { BudgetDraft } from '~/utils/budgetDraft'

const props = defineProps<{ homeCurrency: string }>()

const model = defineModel<BudgetDraft>({ required: true })

// The +/- buttons only; any exact amount can still be typed.
const step = computed(() => decimalsFor(props.homeCurrency) === 0 ? 1000 : 10)
const formatOptions = computed(() => ({
  style: 'currency' as const,
  currency: props.homeCurrency,
  maximumFractionDigits: decimalsFor(props.homeCurrency)
}))

const isFull = computed(() => model.value.categories.length >= MAX_CATEGORIES_PER_TRIP)
const addedKey = ref<number | null>(null)

function addCategory() {
  const row = draftCategory()
  addedKey.value = row.key
  model.value.categories.push(row)
}

function removeCategory(key: number) {
  model.value.categories = model.value.categories.filter(c => c.key !== key)
}

const reimbursableTotal = computed(() =>
  roundMoney(model.value.categories.reduce((sum, c) => sum + c.amount, 0), props.homeCurrency))
const perDiemTotal = computed(() => roundMoney(model.value.perDiem, props.homeCurrency))
const grandTotal = computed(() => roundMoney(reimbursableTotal.value + perDiemTotal.value, props.homeCurrency))
</script>

<template>
  <div class="space-y-3">
    <!-- On a phone the amount drops to its own line, or longer names would be cut off. -->
    <div
      v-for="row in model.categories"
      :key="row.key"
      class="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3"
    >
      <UIcon
        :name="categoryIcon({ kind: 'reimbursable', name: row.name })"
        class="size-4 text-muted shrink-0"
      />
      <UInput
        v-model="row.name"
        :maxlength="MAX_CATEGORY_NAME_LENGTH"
        :autofocus="row.key === addedKey"
        aria-label="Category name"
        placeholder="Category name"
        class="flex-1 min-w-0"
      />
      <UInputNumber
        :model-value="row.amount"
        :min="0"
        :step="step"
        :step-snapping="false"
        :format-options="formatOptions"
        :aria-label="`Budget for ${row.name || 'this category'}`"
        class="order-1 ml-6 w-full sm:order-none sm:ml-0 sm:w-44 sm:shrink-0"
        @update:model-value="row.amount = $event ?? 0"
        @mousedown="selectOnClick"
      />
      <UButton
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Remove category"
        class="shrink-0"
        :disabled="row.inUse"
        @click="removeCategory(row.key)"
      />
    </div>

    <div class="flex items-center justify-between gap-3">
      <UButton
        label="Add category"
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="sm"
        :disabled="isFull"
        @click="addCategory"
      />
      <span class="text-xs text-muted figure">{{ model.categories.length }} of {{ MAX_CATEGORIES_PER_TRIP }}</span>
    </div>
    <!-- Spelled out because tooltips do not open on a phone. -->
    <p
      v-if="model.categories.some(c => c.inUse)"
      class="text-xs text-muted"
    >
      Categories with expenses can't be removed.
    </p>

    <USeparator />

    <div class="flex items-center gap-2 sm:gap-3">
      <UIcon
        :name="categoryIcon({ kind: 'per_diem', name: PER_DIEM_NAME })"
        class="size-4 text-primary shrink-0"
      />
      <div class="flex-1 min-w-0">
        <div class="text-sm">
          {{ PER_DIEM_NAME }}
        </div>
        <div class="text-xs text-muted">
          Your personal budget — not returned to the company
        </div>
      </div>
      <UInputNumber
        :model-value="model.perDiem"
        :min="0"
        :step="step"
        :step-snapping="false"
        :format-options="formatOptions"
        aria-label="Budget for Per Diem"
        class="w-32 sm:w-44 sm:mr-10 shrink-0"
        @update:model-value="model.perDiem = $event ?? 0"
        @mousedown="selectOnClick"
      />
    </div>

    <USeparator />

    <dl class="text-sm space-y-1">
      <div class="flex justify-between text-muted">
        <dt>Reimbursable total</dt>
        <dd class="figure">
          {{ formatMoney(reimbursableTotal, homeCurrency) }}
        </dd>
      </div>
      <div class="flex justify-between text-muted">
        <dt>Per Diem</dt>
        <dd class="figure">
          {{ formatMoney(perDiemTotal, homeCurrency) }}
        </dd>
      </div>
      <div class="flex justify-between font-medium">
        <dt>Grand total</dt>
        <dd class="figure">
          {{ formatMoney(grandTotal, homeCurrency) }}
        </dd>
      </div>
    </dl>
  </div>
</template>
