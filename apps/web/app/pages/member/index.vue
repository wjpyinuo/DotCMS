<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">会员中心</h1>
    <div v-if="!user" class="text-center py-16">
      <p class="text-gray-500 mb-4">请先登录</p>
      <button class="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">去登录</button>
    </div>
    <div v-else class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div class="p-6 bg-white rounded-xl shadow-sm">
        <h3 class="font-semibold">个人资料</h3>
        <p class="text-sm text-gray-500">查看和修改信息</p>
      </div>
      <div class="p-6 bg-white rounded-xl shadow-sm">
        <h3 class="font-semibold">我的收藏</h3>
        <p class="text-sm text-gray-500">查看收藏文章</p>
      </div>
      <div class="p-6 bg-white rounded-xl shadow-sm">
        <h3 class="font-semibold">我的消息</h3>
        <p class="text-sm text-gray-500">查看系统通知</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'member-index' })

const user = useState('user', () => null)
useSeoMeta({ title: '会员中心' })
</script>
