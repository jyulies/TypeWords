<script setup lang="ts">
import { APP_NAME, GITHUB } from '@/core/config/env.ts'
</script>

<template>
  <h1>{{ APP_NAME }}</h1>
  <div class="w-120 space-y-4">
    <p class="text-xl">
      {{ $t('about_thanks') }}
    </p>
    <p>
      {{ $t('github_address') }}<a :href="GITHUB" target="_blank">{{ GITHUB }}</a>
    </p>
  </div>
</template>

<style scoped lang="scss"></style>
