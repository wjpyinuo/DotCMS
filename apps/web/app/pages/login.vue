<template>
  <AuthCard :title="$t('auth.login_title')">
    <a-form :model="form" layout="vertical" @finish="handleLogin">
      <a-form-item name="username" :rules="[{ required: true, message: $t('auth.username_required') }]">
        <a-input v-model:value="form.username" :placeholder="$t('auth.username')" size="large">
          <template #prefix><Icon name="heroicons:user" class="text-gray-400" /></template>
        </a-input>
      </a-form-item>
      <a-form-item name="password" :rules="[{ required: true, message: $t('auth.password_required') }]">
        <a-input-password v-model:value="form.password" :placeholder="$t('auth.password')" size="large">
          <template #prefix><Icon name="heroicons:lock-closed" class="text-gray-400" /></template>
        </a-input-password>
      </a-form-item>
      <a-form-item>
        <a-button type="primary" html-type="submit" size="large" block :loading="loading">
          {{ $t('nav.login') }}
        </a-button>
      </a-form-item>
    </a-form>

    <template #footer>
      {{ $t('auth.no_account') }}
      <NuxtLink to="/register" class="text-blue-600 hover:text-blue-700">{{ $t('nav.register') }}</NuxtLink>
    </template>
  </AuthCard>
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
    console.error('Login failed:', err)
  } finally { loading.value = false }
}

useSeoMeta({ title: () => $t('auth.login_title') })
</script>
