<template>
  <div class="tiptap-editor">
    <!-- 工具栏 -->
    <div class="editor-toolbar" v-if="editor">
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('bold') }"
        @click="editor.chain().focus().toggleBold().run()"
        :title="t('tiptap.bold')"
      >
        <span style="font-weight: 700">B</span>
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('italic') }"
        @click="editor.chain().focus().toggleItalic().run()"
        :title="t('tiptap.italic')"
      >
        <span style="font-style: italic">I</span>
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('strike') }"
        @click="editor.chain().focus().toggleStrike().run()"
        :title="t('tiptap.strike')"
      >
        <span style="text-decoration: line-through">S</span>
      </button>
      <span class="toolbar-divider" />
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('heading', { level: 1 }) }"
        @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
        :title="t('tiptap.h1')"
      >
        H1
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('heading', { level: 2 }) }"
        @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
        :title="t('tiptap.h2')"
      >
        H2
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('heading', { level: 3 }) }"
        @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
        :title="t('tiptap.h3')"
      >
        H3
      </button>
      <span class="toolbar-divider" />
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('bulletList') }"
        @click="editor.chain().focus().toggleBulletList().run()"
        :title="t('tiptap.bulletList')"
      >
        •
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('orderedList') }"
        @click="editor.chain().focus().toggleOrderedList().run()"
        :title="t('tiptap.orderedList')"
      >
        1.
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('blockquote') }"
        @click="editor.chain().focus().toggleBlockquote().run()"
        :title="t('tiptap.blockquote')"
      >
        ❝
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :class="{ active: editor.isActive('codeBlock') }"
        @click="editor.chain().focus().toggleCodeBlock().run()"
        :title="t('tiptap.codeBlock')"
      >
        &lt;/&gt;
      </button>
      <span class="toolbar-divider" />
      <button
        type="button"
        class="toolbar-btn"
        @click="editor.chain().focus().setHorizontalRule().run()"
        :title="t('tiptap.horizontalRule')"
      >
        ―
      </button>
      <button
        type="button"
        class="toolbar-btn"
        @click="editor.chain().focus().undo().run()"
        :disabled="!editor.can().undo()"
        :title="t('tiptap.undo')"
      >
        ↩
      </button>
      <button
        type="button"
        class="toolbar-btn"
        @click="editor.chain().focus().redo().run()"
        :disabled="!editor.can().redo()"
        :title="t('tiptap.redo')"
      >
        ↪
      </button>
    </div>
    <!-- 编辑区域 -->
    <EditorContent :editor="editor" class="editor-content" />
  </div>
</template>

<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  modelValue: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const editor = useEditor({
  content: props.modelValue,
  extensions: [StarterKit],
  editorProps: {
    attributes: {
      class: 'prose prose-sm max-w-none focus:outline-none min-h-[300px] px-4 py-3',
    },
  },
  onUpdate: ({ editor: ed }) => {
    emit('update:modelValue', ed.getHTML())
  },
})

// 同步外部 modelValue 变化（如编辑模式加载数据后）
watch(
  () => props.modelValue,
  (newVal) => {
    if (editor.value && editor.value.getHTML() !== newVal) {
      editor.value.commands.setContent(newVal, false)
    }
  },
)

onBeforeUnmount(() => {
  editor.value?.destroy()
})
</script>

<style scoped>
.tiptap-editor {
  border: 1px solid #d9d9d9;
  border-radius: 8px;
  overflow: hidden;
  transition: border-color 0.2s;
}

.tiptap-editor:hover {
  border-color: #4096ff;
}

.tiptap-editor:focus-within {
  border-color: #1677ff;
  box-shadow: 0 0 0 2px rgba(22, 119, 255, 0.15);
}

.editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 6px 8px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 28px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: #333;
  transition: all 0.15s;
}

.toolbar-btn:hover {
  background: #e6f4ff;
  border-color: #91caff;
}

.toolbar-btn.active {
  background: #1677ff;
  color: #fff;
  border-color: #1677ff;
}

.toolbar-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.toolbar-divider {
  width: 1px;
  height: 20px;
  margin: 4px 6px;
  background: #e0e0e0;
}

.editor-content :deep(.tiptap) {
  min-height: 300px;
  padding: 12px 16px;
  outline: none;
}

.editor-content :deep(.tiptap p) {
  margin: 0.5em 0;
}

.editor-content :deep(.tiptap h1),
.editor-content :deep(.tiptap h2),
.editor-content :deep(.tiptap h3) {
  margin-top: 1em;
  margin-bottom: 0.5em;
  font-weight: 600;
}

.editor-content :deep(.tiptap blockquote) {
  border-left: 3px solid #d9d9d9;
  padding-left: 1em;
  margin: 0.5em 0;
  color: #666;
}

.editor-content :deep(.tiptap pre) {
  background: #f5f5f5;
  border-radius: 4px;
  padding: 12px 16px;
  font-family: 'Fira Code', monospace;
  font-size: 13px;
  overflow-x: auto;
}

.editor-content :deep(.tiptap code) {
  background: #f0f0f0;
  border-radius: 3px;
  padding: 1px 4px;
  font-size: 0.9em;
}

.editor-content :deep(.tiptap ul),
.editor-content :deep(.tiptap ol) {
  padding-left: 1.5em;
  margin: 0.5em 0;
}

.editor-content :deep(.tiptap hr) {
  border: none;
  border-top: 1px solid #e0e0e0;
  margin: 1em 0;
}
</style>
