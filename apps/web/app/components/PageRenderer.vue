<template>
  <div class="page-renderer">
    <template v-for="block in blocks" :key="block.id">
      <!-- 标题 -->
      <component
        :is="'h' + (block.data.level || 2)"
        v-if="block.type === 'heading'"
        :style="{ textAlign: block.data.align || 'left' }"
        class="font-bold my-4"
        :class="{ 'text-3xl': block.data.level === 1, 'text-2xl': block.data.level === 2, 'text-xl': block.data.level === 3 }"
      >
        {{ block.data.text }}
      </component>

      <!-- 段落 -->
      <p v-else-if="block.type === 'text'" class="my-4 leading-relaxed text-gray-700 whitespace-pre-wrap">
        {{ block.data.content }}
      </p>

      <!-- 图片 -->
      <figure v-else-if="block.type === 'image'" class="my-6">
        <img
          :src="block.data.src"
          :alt="block.data.alt || ''"
          :style="{ width: block.data.width || '100%' }"
          class="rounded-lg"
          loading="lazy"
        />
        <figcaption v-if="block.data.caption" class="text-sm text-gray-500 mt-2 text-center">
          {{ block.data.caption }}
        </figcaption>
      </figure>

      <!-- 主视觉 -->
      <section
        v-else-if="block.type === 'hero'"
        class="py-20 px-8 text-center"
        :style="{
          background: block.data.bgImage ? `url(${block.data.bgImage}) center/cover` : block.data.bgColor || '#3b82f6',
          color: block.data.textColor || '#fff',
        }"
      >
        <h2 class="text-4xl font-bold mb-4">{{ block.data.title }}</h2>
        <p v-if="block.data.subtitle" class="text-lg opacity-90 mb-6">{{ block.data.subtitle }}</p>
        <a
          v-if="block.data.ctaText"
          :href="block.data.ctaLink || '#'"
          class="inline-block px-6 py-3 bg-white text-gray-900 rounded-lg font-semibold hover:opacity-90 transition"
        >
          {{ block.data.ctaText }}
        </a>
      </section>

      <!-- 分栏 -->
      <div
        v-else-if="block.type === 'columns'"
        class="grid gap-6 my-6"
        :style="{ gridTemplateColumns: `repeat(${block.data.count || 2}, 1fr)` }"
      >
        <div v-for="(item, i) in block.data.items" :key="i" class="prose prose-sm">
          <p class="whitespace-pre-wrap">{{ item.content }}</p>
        </div>
      </div>

      <!-- 分隔线 -->
      <hr
        v-else-if="block.type === 'divider'"
        :style="{ borderStyle: block.data.style || 'solid', borderColor: block.data.color || '#e5e7eb' }"
        class="my-8"
      />

      <!-- 间距 -->
      <div
        v-else-if="block.type === 'spacer'"
        :style="{ height: block.data.height || '48px' }"
      />

      <!-- 自定义 HTML -->
      <div
        v-else-if="block.type === 'html'"
        :innerHTML="safeHtml(block.data.code)"
        class="my-4"
      />
    </template>
  </div>
</template>

<script>
import { useSafeHtml } from '~/composables/useSafeHtml' setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ content: string }>()

interface PageBlock {
  id: string
  type: string
  data: Record<string, unknown>
}

const blocks = computed<PageBlock[]>(() => {
  try {
    const parsed = JSON.parse(props.content)
    if (Array.isArray(parsed)) return parsed
  } catch { /* not JSON */ }
  // 回退：当作纯 HTML 内容
  return props.content ? [{ id: 'fallback', type: 'html', data: { code: props.content } }] : []
})
</script>
