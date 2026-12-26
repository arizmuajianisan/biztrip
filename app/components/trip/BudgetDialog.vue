<script setup lang="ts">
import { categoryNamesProblem } from '#shared/domain/categories'
import { formatMoney } from '#shared/domain/money'
import type { CategorySummary } from '#shared/domain/summary'
import type { BudgetDraft } from '~/utils/budgetDraft'

const props = defineProps<{
  tripId: string
  homeCurrency: string
  /** Current allowances, plus the actuals already spent against each. */
  perCategory: CategorySummary[]
}>()

const emit = defineEmits<{ saved: [] }>()

const open = defineModel<boolean>('open', { required: true })

const budget = ref<BudgetDraft>({ categories: [], perDiem: 0 })
const error = ref<string | null>(null)
const saving = ref(false)

function reset() {
  budget.value = {
    categories: props.perCategory.filter(r => r.kind === 'reimbursable').map(r => ({
      ...draftCategory(r.name),
      id: r.id,
      amount: r.allowance,
      inUse: r.expenseCount > 0
    })),
    perDiem: props.perCategory.find(r => r.kind === 'per_diem')?.allowance ?? 0
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return
  error.value = null
  reset()
}, { immediate: true })

/**
 * Cutting an allowance below what has already been spent is legal but pushes
 * the category over budget, so it is called out rather than silently applied.
 */
const nowOverspent = computed(() => props.perCategory
  .map((row) => {
    if (row.kind === 'per_diem') return { ...row, next: budget.value.perDiem }
    const draft = budget.value.categories.find(c => c.id === row.id)
    return { ...row, name: draft?.name.trim() || row.name, next: draft?.amount ?? 0 }
  })
  .filter(row => row.actual > row.next && row.actual <= row.allowance))

async function save() {
  error.value = categoryNamesProblem(budget.value.categories.map(c => c.name))
  if (error.value) return
  saving.value = true
  try {
    await $fetch(`/api/trips/${props.tripId}`, {
      method: 'PATCH',
      body: { budgets: budgetsBody(budget.value) }
    })
    open.value = false
    emit('saved')
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'Could not save the budgets.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Edit budgets"
    :description="`Your categories and what was allocated to each, in ${homeCurrency}.`"
    :ui="{ content: 'max-w-lg', body: 'max-h-[70vh] overflow-y-auto' }"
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

        <TripBudgetForm
          v-model="budget"
          :home-currency="homeCurrency"
        />

        <UAlert
          v-for="row in nowOverspent"
          :key="row.id"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :description="`This puts ${row.name} over budget — ${formatMoney(row.actual, homeCurrency)} is already spent against it.`"
        />
      </div>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />
        <UButton
          label="Save budgets"
          :loading="saving"
          @click="save"
        />
      </div>
    </template>
  </UModal>
</template>
