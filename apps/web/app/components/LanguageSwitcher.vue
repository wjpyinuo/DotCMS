<template>
  <div class="fixed bottom-6 right-6 z-50">
    <select
      :value="locale"
      @change="switchLocale(($event.target as HTMLSelectElement).value)"
      class="px-3 py-2 rounded-lg border border-gray-200 bg-white shadow-md text-sm cursor-pointer"
    >
      <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">
        {{ loc.name }}
      </option>
    </select>
  </div>
</template>

<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()

const availableLocales = computed(() =>
  (locales.value as Array<{ code: string; name: string }>)
)

function switchLocale(code: string) {
  setLocale(code as string)
}
</script>
