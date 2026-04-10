<template>
  <a-menu :selected-keys="selectedKeys" theme="dark" mode="inline">
    <template v-for="menu in menus" :key="menu.key">
      <a-sub-menu v-if="menu.children" :key="menu.key">
        <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
        <template #title>{{ t(menu.label) }}</template>
        <a-menu-item v-for="child in menu.children" :key="child.path!" @click="$emit('navigate', child.path!)">
          {{ t(child.label) }}
        </a-menu-item>
      </a-sub-menu>
      <a-menu-item v-else :key="menu.path!" @click="$emit('navigate', menu.path!)">
        <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
        <span>{{ t(menu.label) }}</span>
      </a-menu-item>
    </template>
  </a-menu>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MenuItem } from '@/router/permissions'

const { t } = useI18n()

defineProps<{
  selectedKeys: string[]
  menus: MenuItem[]
  iconMap: Record<string, any>
}>()

defineEmits<{
  (e: 'navigate', path: string): void
}>()
</script>
