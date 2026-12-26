<script setup lang="ts">
import { categoryNamesProblem, startingCategoryNames } from '#shared/domain/categories'
import { COUNTRIES, SELECTABLE_CURRENCIES, currencyForCountry } from '#shared/domain/currencies'
import { DEFAULT_HOME_CURRENCY, formatMoney, toHome } from '#shared/domain/money'
import type { BudgetDraft } from '~/utils/budgetDraft'

useSeoMeta({ title: 'New trip' })

const today = new Date().toISOString().slice(0, 10)

// Most people budget every trip in the same currency and categories, so start from the last one.
const { user } = useUserSession()
const { data: previous } = await useFetch('/api/trips', {
  query: { userId: user.value?.id },
  transform: trips => trips.slice(0, 1).map(t => ({
    homeCurrency: t.homeCurrency,
    settlementCurrency: t.settlementCurrency,
    categoryNames: t.categoryNames
  }))
})

const name = ref('')
const homeCurrency = ref(previous.value?.[0]?.homeCurrency ?? DEFAULT_HOME_CURRENCY)
const destinationCountry = ref('ID')
const defaultCurrency = ref(currencyForCountry('ID')!)
const settlementCurrency = ref(previous.value?.[0]?.settlementCurrency ?? 'IDR')
const startDate = ref(today)
const endDate = ref(today)
const extraCurrencies = ref<string[]>([])
const budget = ref<BudgetDraft>({
  categories: startingCategoryNames(previous.value?.[0]?.categoryNames).map(draftCategory),
  perDiem: 0
})

const advanceAmount = ref(0)
const advanceCurrency = ref(homeCurrency.value)
const advanceManualRate = ref<number | undefined>(undefined)

// Emergency cash handed over on top of the advance. Not a budget category:
// it funds nothing in particular and comes back if unused.
const additionalAmount = ref(0)

const error = ref<string | null>(null)
const submitting = ref(false)

watch(destinationCountry, (code) => {
  const currency = currencyForCountry(code)
  if (currency) defaultCurrency.value = currency
})

// A budget in another currency usually means the advance and the settlement are
// in it too; both can still be changed further down.
watch(homeCurrency, (currency) => {
  advanceCurrency.value = currency
  settlementCurrency.value = currency
})

const enabledCurrencies = computed(() =>
  [...new Set([homeCurrency.value, defaultCurrency.value, settlementCurrency.value, ...extraCurrencies.value])])

// Live home-currency equivalent of the advance, using the trip's start date.
const advanceRate = ref<number | null>(1)
const rateUnavailable = ref(false)
const rateLoading = ref(false)

watchEffect(async () => {
  const currency = advanceCurrency.value
  const home = homeCurrency.value
  const on = startDate.value
  if (currency === home) {
    advanceRate.value = 1
    rateUnavailable.value = false
    return
  }
  rateLoading.value = true
  try {
    const result = await $fetch('/api/fx/rate', { query: { from: currency, to: home, date: on } })
    advanceRate.value = result.rate
    rateUnavailable.value = false
  } catch {
    advanceRate.value = null
    rateUnavailable.value = true
  } finally {
    rateLoading.value = false
  }
})

const effectiveAdvanceRate = computed(() => advanceRate.value ?? advanceManualRate.value ?? null)
const advanceHome = computed(() =>
  effectiveAdvanceRate.value === null ? null : toHome(advanceAmount.value, effectiveAdvanceRate.value, homeCurrency.value))

const countryItems = COUNTRIES.map(c => ({ label: `${c.name} (${c.currency})`, value: c.code }))
const currencyItems = SELECTABLE_CURRENCIES

async function submit() {
  error.value = null
  if (!name.value.trim()) {
    error.value = 'Give the trip a name.'
    return
  }
  if (endDate.value < startDate.value) {
    error.value = 'The end date cannot be before the start date.'
    return
  }
  const namesProblem = categoryNamesProblem(budget.value.categories.map(c => c.name))
  if (namesProblem) {
    error.value = namesProblem
    return
  }
  if (advanceAmount.value > 0 && effectiveAdvanceRate.value === null) {
    error.value = `No exchange rate available for ${advanceCurrency.value}. Enter one manually.`
    return
  }

  submitting.value = true
  try {
    const { id } = await $fetch('/api/trips', {
      method: 'POST',
      body: {
        name: name.value.trim(),
        destinationCountry: destinationCountry.value,
        homeCurrency: homeCurrency.value,
        defaultCurrency: defaultCurrency.value,
        settlementCurrency: settlementCurrency.value,
        startDate: startDate.value,
        endDate: endDate.value,
        currencies: enabledCurrencies.value,
        budgets: budgetsBody(budget.value),
        temporaryPayment: {
          amount: advanceAmount.value,
          currency: advanceCurrency.value,
          fxRate: advanceManualRate.value
        },
        additionalPayment: additionalAmount.value > 0
          ? {
              amount: additionalAmount.value,
              currency: advanceCurrency.value,
              fxRate: advanceManualRate.value
            }
          : undefined
      }
    })
    await navigateTo(`/trips/${id}`)
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'Could not create the trip.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <UButton
        to="/trips"
        label="Trips"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="link"
        class="-ms-3"
      />
      <h1 class="text-2xl font-semibold tracking-tight">
        New trip
      </h1>
      <p class="text-muted text-sm">
        Set the budget your company allocated and the cash advance you received.
      </p>
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :description="error"
    />

    <UCard>
      <template #header>
        <h2 class="font-medium">
          Where and when
        </h2>
      </template>

      <div class="grid sm:grid-cols-2 gap-4">
        <UFormField
          label="Trip name"
          class="sm:col-span-2"
        >
          <UInput
            v-model="name"
            placeholder="Jakarta site visit"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Destination country"
          help="Sets the default currency for expenses"
        >
          <USelectMenu
            v-model="destinationCountry"
            :items="countryItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Default expense currency">
          <USelectMenu
            v-model="defaultCurrency"
            :items="currencyItems"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Start date">
          <UInput
            v-model="startDate"
            type="date"
            class="w-full"
          />
        </UFormField>

        <UFormField label="End date">
          <UInput
            v-model="endDate"
            type="date"
            class="w-full"
          />
        </UFormField>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-medium">
          Currencies you might spend in
        </h2>
      </template>

      <UFormField
        label="Additional currencies"
        :help="`Always available: ${enabledCurrencies.join(', ')}`"
      >
        <USelectMenu
          v-model="extraCurrencies"
          multiple
          :items="currencyItems"
          placeholder="Add a currency"
          class="w-full"
        />
      </UFormField>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-medium">
          Budget
        </h2>
        <p class="text-sm text-muted">
          What you can spend per category. Rename, remove or add categories to match your form.
        </p>
      </template>

      <div class="space-y-5">
        <UFormField
          label="Budget currency"
          help="Every total and the report use this currency. It cannot be changed later."
        >
          <USelectMenu
            v-model="homeCurrency"
            :items="currencyItems"
            class="w-full sm:w-60"
          />
        </UFormField>

        <TripBudgetForm
          v-model="budget"
          :home-currency="homeCurrency"
        />
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-medium">
          Temporary Payment
        </h2>
        <p class="text-sm text-muted">
          The cash advance handed to you. Anything left over goes back to the company.
        </p>
      </template>

      <div class="grid sm:grid-cols-2 gap-4">
        <UFormField label="Amount">
          <UInputNumber
            v-model="advanceAmount"
            :min="0"
            :step-snapping="false"
            class="w-full"
            @mousedown="selectOnClick"
          />
        </UFormField>

        <UFormField label="Currency">
          <USelectMenu
            v-model="advanceCurrency"
            :items="currencyItems"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="rateUnavailable"
          label="Exchange rate"
          :help="`${homeCurrency} per 1 ${advanceCurrency} — no published rate for this currency`"
          class="sm:col-span-2"
        >
          <UInputNumber
            v-model="advanceManualRate"
            :min="0"
            :step="0.0001"
            :step-snapping="false"
            :format-options="{ maximumFractionDigits: 12 }"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Additional payment"
          class="sm:col-span-2"
          help="Extra emergency cash, if you were given any on top of the advance"
        >
          <UInputNumber
            v-model="additionalAmount"
            :min="0"
            :step-snapping="false"
            class="w-full"
            @mousedown="selectOnClick"
          />
        </UFormField>

        <div class="sm:col-span-2 text-sm text-muted">
          <span v-if="rateLoading">Fetching rate…</span>
          <span v-else-if="advanceHome !== null">
            ≈ {{ formatMoney(advanceHome, homeCurrency) }}
            <span v-if="advanceCurrency !== homeCurrency">
              at {{ effectiveAdvanceRate }} {{ homeCurrency }} per {{ advanceCurrency }}
            </span>
          </span>
          <span
            v-else
            class="text-warning"
          >Enter an exchange rate to see the {{ homeCurrency }} equivalent.</span>
        </div>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-medium">
          Settlement
        </h2>
        <p class="text-sm text-muted">
          The currency you will actually transfer back to finance.
        </p>
      </template>

      <UFormField label="Settlement currency">
        <USelectMenu
          v-model="settlementCurrency"
          :items="currencyItems"
          class="w-full sm:w-60"
        />
      </UFormField>
    </UCard>

    <div class="flex justify-end gap-2">
      <UButton
        to="/trips"
        label="Cancel"
        color="neutral"
        variant="ghost"
      />
      <UButton
        label="Create trip"
        :loading="submitting"
        @click="submit"
      />
    </div>
  </div>
</template>
