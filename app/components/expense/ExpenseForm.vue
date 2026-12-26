<script setup lang="ts">
import { categoryIcon, type Category } from '#shared/domain/categories'
import { formatMoney, toHome } from '#shared/domain/money'

interface ExistingExpense {
  id: string
  categoryId: string
  amount: number
  currency: string
  spentAt: string
  note: string | null
}

const props = defineProps<{
  tripId: string
  homeCurrency: string
  currencies: string[]
  categories: Category[]
  defaultCurrency: string
  startDate: string
  endDate: string
  expense?: ExistingExpense
}>()

const emit = defineEmits<{ saved: [] }>()

const open = defineModel<boolean>('open', { required: true })

const today = new Date().toISOString().slice(0, 10)

const amount = ref<number>(0)
const currency = ref(props.defaultCurrency)
const categoryId = ref<string | undefined>(undefined)
const spentAt = ref(today)
const note = ref('')
const manualRate = ref<number | undefined>(undefined)

const error = ref<string | null>(null)
const saving = ref(false)
// Set once a new expense is stored, so retrying after a failed receipt upload
// updates that expense instead of logging it twice.
const createdId = ref<string | undefined>(undefined)
const uploader = useTemplateRef<{ upload: (id: string) => Promise<void> }>('uploader')

// Reset to either the edited expense or a blank entry each time the modal opens.
watch(open, (isOpen) => {
  if (!isOpen) return
  error.value = null
  createdId.value = undefined
  manualRate.value = undefined
  if (props.expense) {
    amount.value = props.expense.amount
    currency.value = props.expense.currency
    categoryId.value = props.expense.categoryId
    spentAt.value = props.expense.spentAt
    note.value = props.expense.note ?? ''
  } else {
    amount.value = 0
    currency.value = props.defaultCurrency
    categoryId.value = undefined
    spentAt.value = today >= props.startDate && today <= props.endDate ? today : props.startDate
    note.value = ''
  }
}, { immediate: true })

const rate = ref<number | null>(1)
const rateUnavailable = ref(false)
const rateLoading = ref(false)

watchEffect(async () => {
  if (!open.value) return
  const from = currency.value
  const on = spentAt.value
  if (from === props.homeCurrency) {
    rate.value = 1
    rateUnavailable.value = false
    return
  }
  rateLoading.value = true
  try {
    const result = await $fetch('/api/fx/rate', { query: { from, to: props.homeCurrency, date: on } })
    rate.value = result.rate
    rateUnavailable.value = false
  } catch {
    rate.value = null
    rateUnavailable.value = true
  } finally {
    rateLoading.value = false
  }
})

const effectiveRate = computed(() => rate.value ?? manualRate.value ?? null)
const homeEquivalent = computed(() =>
  effectiveRate.value === null ? null : toHome(amount.value, effectiveRate.value, props.homeCurrency))

const outsideTripDates = computed(() => spentAt.value < props.startDate || spentAt.value > props.endDate)

const categoryItems = computed(() => props.categories.map(c => ({
  label: c.name,
  icon: categoryIcon(c),
  value: c.id
})))

async function save() {
  error.value = null
  if (!amount.value || amount.value <= 0) {
    error.value = 'Enter an amount greater than zero.'
    return
  }
  if (!categoryId.value) {
    error.value = 'Choose a category.'
    return
  }
  if (effectiveRate.value === null) {
    error.value = `No published rate for ${currency.value}. Enter one manually.`
    return
  }

  saving.value = true
  try {
    let expenseId = props.expense?.id ?? createdId.value
    if (expenseId) {
      await $fetch(`/api/expenses/${expenseId}`, {
        method: 'PATCH',
        body: {
          categoryId: categoryId.value,
          amount: amount.value,
          currency: currency.value,
          spentAt: spentAt.value,
          note: note.value.trim() || null,
          fxRate: manualRate.value
        }
      })
    } else {
      const created = await $fetch('/api/expenses', {
        method: 'POST',
        body: {
          tripId: props.tripId,
          categoryId: categoryId.value,
          amount: amount.value,
          currency: currency.value,
          spentAt: spentAt.value,
          note: note.value.trim() || undefined,
          fxRate: manualRate.value
        }
      })
      expenseId = created.id
      createdId.value = created.id
    }

    await uploader.value?.upload(expenseId!)
    open.value = false
    emit('saved')
  } catch (e) {
    const reason = (e as { data?: { statusMessage?: string } }).data?.statusMessage
    if (createdId.value) {
      error.value = `The expense is saved, but its receipts did not upload${reason ? `: ${reason}` : ''}. Save again to retry.`
      emit('saved')
    } else {
      error.value = reason ?? 'Could not save the expense.'
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="expense ? 'Edit expense' : 'Add expense'"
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

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Amount">
            <UInputNumber
              v-model="amount"
              :min="0"
              :step-snapping="false"
              class="w-full"
              @mousedown="selectOnClick"
            />
          </UFormField>

          <UFormField label="Currency">
            <USelectMenu
              v-model="currency"
              :items="currencies"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Category"
            class="col-span-2"
          >
            <USelectMenu
              v-model="categoryId"
              placeholder="Choose a category"
              :items="categoryItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Date"
            class="col-span-2"
            :help="outsideTripDates ? 'This date falls outside the trip dates.' : undefined"
          >
            <UInput
              v-model="spentAt"
              type="date"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="rateUnavailable"
            label="Exchange rate"
            class="col-span-2"
            :help="`${homeCurrency} per 1 ${currency} — no published rate for this currency or date`"
          >
            <UInputNumber
              v-model="manualRate"
              :min="0"
              :step="0.0001"
              :step-snapping="false"
              :format-options="{ maximumFractionDigits: 12 }"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Note"
            class="col-span-2"
          >
            <UInput
              v-model="note"
              placeholder="Optional"
              class="w-full"
            />
          </UFormField>
        </div>

        <p class="text-sm text-muted">
          <span v-if="rateLoading">Fetching rate…</span>
          <span v-else-if="homeEquivalent !== null">
            ≈ {{ formatMoney(homeEquivalent, homeCurrency) }}
            <span v-if="currency !== homeCurrency">at {{ effectiveRate }} {{ homeCurrency }} per {{ currency }}</span>
          </span>
          <span
            v-else
            class="text-warning"
          >Enter an exchange rate to see the {{ homeCurrency }} equivalent.</span>
        </p>

        <div>
          <p class="text-sm font-medium mb-2">
            Receipts
          </p>
          <ExpenseReceiptUploader
            ref="uploader"
            :expense-id="expense?.id"
          />
        </div>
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
          :label="expense ? 'Save changes' : 'Add expense'"
          :loading="saving"
          @click="save"
        />
      </div>
    </template>
  </UModal>
</template>
