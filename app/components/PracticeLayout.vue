<script setup lang="ts">
import { useSettingStore } from '@/core/stores/setting'

const settingStore = useSettingStore()
defineProps<{
  panelLeft?: string
}>()
</script>

<template>
  <div
    class="practice-layout flex w-full h-screen overflow-hidden relative"
    :class="[!settingStore.showToolbar && 'footer-hide', settingStore.showPanel && 'panel-open']"
  >
    <div class="practice-main flex-1 min-w-0 h-full relative flex flex-col items-center">
      <div class="wrap w-full flex-1 overflow-y-auto flex justify-center" id="PracticeArea">
        <slot name="practice"></slot>
      </div>
      <div class="footer-wrap">
        <slot name="footer"></slot>
      </div>
    </div>

    <div
      class="panel-wrap"
      :class="{ 'has-panel': settingStore.showPanel }"
      @click.self="settingStore.showPanel = false"
    >
      <slot name="panel"></slot>
    </div>
  </div>
</template>

<style scoped lang="scss">
.practice-main {
  transition: all var(--anim-time);
}

.wrap {
  transition: all var(--anim-time);
  padding-bottom: 8.5rem;
  box-sizing: border-box;

  &::-webkit-scrollbar {
    width: 5px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    transition: background 0.2s ease;
  }

  &:hover::-webkit-scrollbar-thumb {
    background: var(--color-scrollbar);
  }
}

.footer-hide {
  .wrap {
    padding-bottom: 2rem;
  }
  .footer-wrap {
    transform: translateY(120%);
    opacity: 0;
    pointer-events: none;
  }
}

.footer-wrap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(env(safe-area-inset-bottom, 0px));
  display: flex;
  justify-content: center;
  padding: 1.4rem 1rem 0.4rem;
  background: linear-gradient(to top, var(--color-primary) 72%, transparent);
  transition: all var(--anim-time);
  z-index: 20;
  pointer-events: none;

  > :deep(*) {
    pointer-events: auto;
    max-width: 100%;
  }
}

/* 桌面端 (>=1024px)：真正并排停靠在右侧，不遮挡、不模糊主练习区 */
.panel-wrap {
  flex-shrink: 0;
  width: 0;
  height: calc(100vh - 1.6rem);
  margin: 0.8rem 0;
  overflow: hidden;
  transition: width 0.25s ease, margin 0.25s ease;
  z-index: 30;

  &.has-panel {
    width: clamp(17.5rem, 23vw, 22rem);
    margin: 0.8rem 0.8rem 0.8rem 0;
  }

  :deep(.panel) {
    width: 100%;
    height: 100%;
  }
}

/* 平板及移动端 (<1024px)：右侧抽屉/弹窗 */
@media (max-width: 1023px) {
  .panel-wrap {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100vw !important;
    height: 100vh;
    margin: 0 !important;
    z-index: 1000;
    display: flex;
    align-items: stretch;
    justify-content: flex-end;
    padding: 0.8rem;
    box-sizing: border-box;
    pointer-events: none;

    &.has-panel {
      background: rgba(0, 0, 0, 0.35);
      pointer-events: auto;
    }

    :deep(.panel) {
      width: min(22rem, 88vw);
      height: 100%;
    }
  }
}

@media (max-width: 768px) {
  .wrap {
    padding: 0 0.75rem 7.5rem;
  }

  .panel-wrap {
    align-items: center;
    justify-content: center;
    padding: 1rem;

    :deep(.panel) {
      width: 90vw;
      max-width: 400px;
      height: auto;
      max-height: 88vh;
    }
  }
}

@media (max-width: 480px) {
  .wrap {
    padding: 0 0.5rem 7rem;
  }

  .panel-wrap {
    padding: 0.5rem;
  }
}
</style>
