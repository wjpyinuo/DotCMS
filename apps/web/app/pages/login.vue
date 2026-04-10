<template>
  <div class="min-h-[60vh] flex items-center justify-center py-12">
    <div class="w-full max-w-md bg-white rounded-xl shadow-lg p-8">
      <h1 class="text-2xl font-bold text-center text-gray-900 mb-8">会员登录</h1>

      <a-form :model="form" layout="vertical" @finish="handleLogin">
        <a-form-item name="username" :rules="[{ required: true, message: '请输入用户名' }]">
          <a-input v-model:value="form.username" placeholder="用户名" size="large">
            <template #prefix><Icon name="heroicons:user" class="text-gray-400" /></template>
          </a-input>
        </a-form-item>
        <a-form-item name="password" :rules="[{ required: true, message: '请输入密码' }]">
          <a-input-password v-model:value="form.password" placeholder="密码" size="large">
            <template #prefix><Icon name="heroicons:lock-closed" class="text-gray-400" /></template>
          </a-input-password>
        </a-form-item>
        <a-form-item>
          <a-button type="primary" html-type="submit" size="large" block :loading="loading">
            登录
          </a-button>
        </a-form-item>
      </a-form>

      <div class="text-center text-sm text-gray-500">
        还没有账号？
        <NuxtLink to="/register" class="text-blue-600 hover:text-blue-700">立即注册</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'login', layout: 'default' })

const config = useRuntimeConfig()
const router = useRouter()
const loading = ref(false)
const form = reactive({ username: '', password: '' })

async function handleLogin() {
  loading.value = true
  try {
    const res = await $fetch<unknown>(`${config.public.apiBase}/api/auth/login`, {
      method: 'POST',
      body: form,
    })
    const data = res.data || res
    localStorage.setItem('token', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    router.push('/member')
  } catch (err: unknown) {
    console.error('登录失败:', err)
  } finally { loading.value = false }
}

useSeoMeta({ title: '会员登录' })
</script>
