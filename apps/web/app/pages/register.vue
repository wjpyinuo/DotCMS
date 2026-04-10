<template>
  <div class="min-h-[60vh] flex items-center justify-center py-12">
    <div class="w-full max-w-md bg-white rounded-xl shadow-lg p-8">
      <h1 class="text-2xl font-bold text-center text-gray-900 mb-8">会员注册</h1>

      <a-form :model="form" layout="vertical" @finish="handleRegister">
        <a-form-item name="username" :rules="[{ required: true, min: 3, message: '用户名至少3个字符' }]">
          <a-input v-model:value="form.username" placeholder="用户名" size="large" />
        </a-form-item>
        <a-form-item name="nickname" :rules="[{ required: true, message: '请输入昵称' }]">
          <a-input v-model:value="form.nickname" placeholder="昵称" size="large" />
        </a-form-item>
        <a-form-item name="password" :rules="[{ required: true, min: 8, message: '密码至少8个字符' }]">
          <a-input-password v-model:value="form.password" placeholder="密码" size="large" />
        </a-form-item>
        <a-form-item name="confirm" :rules="[{ required: true, validator: checkPassword }]">
          <a-input-password v-model:value="form.confirm" placeholder="确认密码" size="large" />
        </a-form-item>
        <a-form-item name="email">
          <a-input v-model:value="form.email" placeholder="邮箱（选填）" size="large" />
        </a-form-item>
        <a-form-item>
          <a-button type="primary" html-type="submit" size="large" block :loading="loading">
            注册
          </a-button>
        </a-form-item>
      </a-form>

      <div class="text-center text-sm text-gray-500">
        已有账号？
        <NuxtLink to="/login" class="text-blue-600 hover:text-blue-700">立即登录</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'register', layout: 'default' })

const config = useRuntimeConfig()
const router = useRouter()
const loading = ref(false)
const form = reactive({ username: '', nickname: '', password: '', confirm: '', email: '' })

function checkPassword(_rule: Record<string, unknown>, value: string) {
  if (value !== form.password) return Promise.reject('两次密码不一致')
  return Promise.resolve()
}

async function handleRegister() {
  loading.value = true
  try {
    const res = await $fetch<unknown>(`${config.public.apiBase}/api/auth/register`, {
      method: 'POST',
      body: {
        username: form.username,
        nickname: form.nickname,
        password: form.password,
        email: form.email || undefined,
      },
    })
    const data = res.data || res
    localStorage.setItem('token', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    router.push('/member')
  } catch (err: unknown) {
    console.error('注册失败:', err)
  } finally { loading.value = false }
}

useSeoMeta({ title: '会员注册' })
</script>
