<template>
  <div class="tiptap-editor">
    <!-- 工具栏 -->
    <div class="editor-toolbar" v-if="editor">
      <!-- 撤销/重做 -->
      <div class="toolbar-group">
        <button
          type="button"
          class="toolbar-btn"
          @click="editor.chain().focus().undo().run()"
          :disabled="!editor.can().undo()"
          :title="t('tiptap.undo') + ' (Ctrl+Z)'"
        >
          ↩
        </button>
        <button
          type="button"
          class="toolbar-btn"
          @click="editor.chain().focus().redo().run()"
          :disabled="!editor.can().redo()"
          :title="t('tiptap.redo') + ' (Ctrl+Shift+Z)'"
        >
          ↪
        </button>
      </div>

      <span class="toolbar-divider" />

      <!-- 块级格式 -->
      <div class="toolbar-group">
        <select class="toolbar-select" @change="onBlockChange($event)" :value="currentBlockLevel">
          <option value="p">{{ t('tiptap.paragraph') }}</option>
          <option value="1">{{ t('tiptap.h1') }}</option>
          <option value="2">{{ t('tiptap.h2') }}</option>
          <option value="3">{{ t('tiptap.h3') }}</option>
          <option value="4">{{ t('tiptap.h4') }}</option>
        </select>
      </div>

      <span class="toolbar-divider" />

      <!-- 行内格式 -->
      <div class="toolbar-group">
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('bold') }"
          @click="editor.chain().focus().toggleBold().run()"
          :title="t('tiptap.bold') + ' (Ctrl+B)'"
        >
          <b>B</b>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('italic') }"
          @click="editor.chain().focus().toggleItalic().run()"
          :title="t('tiptap.italic') + ' (Ctrl+I)'"
        >
          <i>I</i>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('underline') }"
          @click="editor.chain().focus().toggleUnderline().run()"
          :title="t('tiptap.underline') + ' (Ctrl+U)'"
        >
          <u>U</u>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('strike') }"
          @click="editor.chain().focus().toggleStrike().run()"
          :title="t('tiptap.strike')"
        >
          <s>S</s>
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('highlight') }"
          @click="editor.chain().focus().toggleHighlight().run()"
          :title="t('tiptap.highlight')"
        >
          🖍
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('code') }"
          @click="editor.chain().focus().toggleCode().run()"
          :title="t('tiptap.inlineCode')"
        >
          <code>&lt;&gt;</code>
        </button>
      </div>

      <span class="toolbar-divider" />

      <!-- 对齐 -->
      <div class="toolbar-group">
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive({ textAlign: 'left' }) }"
          @click="editor.chain().focus().setTextAlign('left').run()"
          :title="t('tiptap.alignLeft')"
        >
          ≡←
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive({ textAlign: 'center' }) }"
          @click="editor.chain().focus().setTextAlign('center').run()"
          :title="t('tiptap.alignCenter')"
        >
          ≡↔
        </button>
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive({ textAlign: 'right' }) }"
          @click="editor.chain().focus().setTextAlign('right').run()"
          :title="t('tiptap.alignRight')"
        >
          →≡
        </button>
      </div>

      <span class="toolbar-divider" />

      <!-- 列表 & 引用 -->
      <div class="toolbar-group">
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
          :class="{ active: editor.isActive('taskList') }"
          @click="editor.chain().focus().toggleTaskList().run()"
          :title="t('tiptap.taskList')"
        >
          ☑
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
      </div>

      <span class="toolbar-divider" />

      <!-- 代码块 -->
      <div class="toolbar-group">
        <button
          type="button"
          class="toolbar-btn"
          :class="{ active: editor.isActive('codeBlock') }"
          @click="editor.chain().focus().toggleCodeBlock().run()"
          :title="t('tiptap.codeBlock')"
        >
          &lt;/&gt;
        </button>
      </div>

      <span class="toolbar-divider" />

      <!-- 插入 -->
      <div class="toolbar-group">
        <button type="button" class="toolbar-btn" @click="insertLink" :title="t('tiptap.insertLink')">🔗</button>
        <button type="button" class="toolbar-btn" @click="insertImage" :title="t('tiptap.insertImage')">🖼</button>
        <button type="button" class="toolbar-btn" @click="insertTable" :title="t('tiptap.insertTable')">⊞</button>
        <button
          type="button"
          class="toolbar-btn"
          @click="editor.chain().focus().setHorizontalRule().run()"
          :title="t('tiptap.horizontalRule')"
        >
          ―
        </button>
      </div>

      <!-- 字数统计 (右对齐) -->
      <span class="toolbar-spacer" />
      <span class="word-count" v-if="characterCount !== null"> {{ characterCount }} {{ t('tiptap.characters') }} </span>
    </div>

    <!-- 表格工具条 (选中表格时显示) -->
    <div class="table-toolbar" v-if="editor && isTableActive">
      <button
        class="toolbar-btn"
        @click="editor.chain().focus().addColumnBefore().run()"
        :title="t('tiptap.addColumnBefore')"
      >
        ↤列
      </button>
      <button
        class="toolbar-btn"
        @click="editor.chain().focus().addColumnAfter().run()"
        :title="t('tiptap.addColumnAfter')"
      >
        列↦
      </button>
      <button
        class="toolbar-btn"
        @click="editor.chain().focus().deleteColumn().run()"
        :title="t('tiptap.deleteColumn')"
      >
        ✕列
      </button>
      <span class="toolbar-divider" />
      <button
        class="toolbar-btn"
        @click="editor.chain().focus().addRowBefore().run()"
        :title="t('tiptap.addRowBefore')"
      >
        ↤行
      </button>
      <button class="toolbar-btn" @click="editor.chain().focus().addRowAfter().run()" :title="t('tiptap.addRowAfter')">
        行↦
      </button>
      <button class="toolbar-btn" @click="editor.chain().focus().deleteRow().run()" :title="t('tiptap.deleteRow')">
        ✕行
      </button>
      <span class="toolbar-divider" />
      <button
        class="toolbar-btn danger"
        @click="editor.chain().focus().deleteTable().run()"
        :title="t('tiptap.deleteTable')"
      >
        ✕⊞
      </button>
    </div>

    <!-- 编辑区域 -->
    <EditorContent :editor="editor" class="editor-content" />
  </div>
</template>

<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import CharacterCount from '@tiptap/extension-character-count'
import { watch, onBeforeUnmount, computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    modelValue: string
    maxCharacters?: number
  }>(),
  {
    maxCharacters: 0, // 0 = unlimited
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const editor = useEditor({
  content: props.modelValue,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
    }),
    Underline,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    Link.configure({
      openOnClick: false,
      HTMLAttributes: {
        rel: 'noopener noreferrer',
        target: '_blank',
      },
    }),
    Image.configure({
      HTMLAttributes: {
        class: 'editor-image',
      },
    }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    CharacterCount.configure({
      limit: props.maxCharacters || undefined,
    }),
  ],
  editorProps: {
    attributes: {
      class: 'prose prose-sm max-w-none focus:outline-none min-h-[300px] px-4 py-3',
    },
  },
  onUpdate: ({ editor: ed }) => {
    emit('update:modelValue', ed.getHTML())
  },
})

// 字数统计
const characterCount = computed(() => {
  return editor.value?.storage.characterCount?.characters?.() ?? null
})

// 当前块级格式
const currentBlockLevel = computed(() => {
  if (!editor.value) return 'p'
  for (let lv = 4; lv >= 1; lv--) {
    if (editor.value.isActive('heading', { level: lv })) return String(lv)
  }
  return 'p'
})

// 表格是否激活
const isTableActive = computed(() => {
  return editor.value?.isActive('table') ?? false
})

// 块级格式切换
function onBlockChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value
  if (!editor.value) return
  if (val === 'p') {
    editor.value.chain().focus().setParagraph().run()
  } else {
    editor.value
      .chain()
      .focus()
      .toggleHeading({ level: Number(val) as 1 | 2 | 3 | 4 })
      .run()
  }
}

// 插入链接
function insertLink() {
  if (!editor.value) return
  const previousUrl = editor.value.getAttributes('link').href as string
  const url = window.prompt(t('tiptap.enterUrl'), previousUrl || 'https://')
  if (url === null) return // 取消
  if (url === '') {
    editor.value.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    editor.value.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }
}

// 插入图片
function insertImage() {
  if (!editor.value) return
  const url = window.prompt(t('tiptap.enterImageUrl'), 'https://')
  if (url) {
    editor.value.chain().focus().setImage({ src: url }).run()
  }
}

// 插入表格
function insertTable() {
  if (!editor.value) return
  editor.value.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
}

// 同步外部 modelValue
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
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
}

.toolbar-group {
  display: inline-flex;
  gap: 2px;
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

.toolbar-btn.danger {
  color: #ff4d4f;
}

.toolbar-btn.danger:hover {
  background: #fff2f0;
  border-color: #ffccc7;
}

.toolbar-select {
  height: 28px;
  padding: 0 8px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background: #fff;
  font-size: 12px;
  color: #333;
  cursor: pointer;
  outline: none;
}

.toolbar-select:hover {
  border-color: #4096ff;
}

.toolbar-divider {
  width: 1px;
  height: 20px;
  margin: 4px 6px;
  background: #e0e0e0;
}

.toolbar-spacer {
  flex: 1;
}

.word-count {
  font-size: 11px;
  color: #999;
  white-space: nowrap;
  padding-right: 4px;
}

.table-toolbar {
  display: flex;
  gap: 2px;
  padding: 4px 8px;
  background: #f6ffed;
  border-bottom: 1px solid #b7eb8f;
}

/* ─── 编辑区样式 ─── */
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
.editor-content :deep(.tiptap h3),
.editor-content :deep(.tiptap h4) {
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

.editor-content :deep(.tiptap pre code) {
  background: none;
  padding: 0;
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

.editor-content :deep(.tiptap a) {
  color: #1677ff;
  text-decoration: underline;
}

.editor-content :deep(.tiptap mark) {
  background: #ffe58f;
  padding: 0 2px;
  border-radius: 2px;
}

.editor-content :deep(.editor-image) {
  max-width: 100%;
  height: auto;
  border-radius: 4px;
  margin: 0.5em 0;
}

/* 任务列表 */
.editor-content :deep(.tiptap ul[data-type='taskList']) {
  list-style: none;
  padding-left: 0;
}

.editor-content :deep(.tiptap ul[data-type='taskList'] li) {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.editor-content :deep(.tiptap ul[data-type='taskList'] li > label) {
  flex-shrink: 0;
  margin-top: 2px;
}

.editor-content :deep(.tiptap ul[data-type='taskList'] li > div) {
  flex: 1;
}

.editor-content :deep(.tiptap ul[data-type='taskList'] li[data-checked='true'] > div) {
  text-decoration: line-through;
  color: #999;
}

/* 表格 */
.editor-content :deep(.tiptap table) {
  border-collapse: collapse;
  width: 100%;
  margin: 0.5em 0;
  table-layout: fixed;
  overflow: hidden;
}

.editor-content :deep(.tiptap th),
.editor-content :deep(.tiptap td) {
  border: 1px solid #d9d9d9;
  padding: 8px 12px;
  min-width: 80px;
  text-align: left;
  vertical-align: top;
  position: relative;
}

.editor-content :deep(.tiptap th) {
  background: #fafafa;
  font-weight: 600;
}

.editor-content :deep(.tiptap .selectedCell) {
  background: #e6f4ff;
}

.editor-content :deep(.tiptap .selectedCell::after) {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(22, 119, 255, 0.08);
  pointer-events: none;
}

/* 列宽调整手柄 */
.editor-content :deep(.tiptap .column-resize-handle) {
  position: absolute;
  right: -2px;
  top: 0;
  bottom: 0;
  width: 4px;
  background: #1677ff;
  cursor: col-resize;
  opacity: 0;
}

.editor-content :deep(.tiptap:hover .column-resize-handle) {
  opacity: 0.5;
}

/* 占位符 */
.editor-content :deep(.tiptap p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  color: #bbb;
  float: left;
  height: 0;
  pointer-events: none;
}
</style>
