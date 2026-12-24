<script setup lang="ts">
definePageMeta({ layout: 'empty' })

if (import.meta.client) {
  navigateTo('/words', { replace: true })
}

onMounted(() => {
  navigateTo('/words', { replace: true })
})
</script>

<template>
  <div class="w-screen h-screen bg-[var(--color-primary)]"></div>
</template>
