<script setup lang="ts">
import type { Article } from '@/core/types'
import { onUnmounted, ref, watch } from 'vue'
import { get } from 'idb-keyval'
import { Audio, BaseButton } from '@/base'
import { ENV, LOCAL_FILE_KEY } from '@/core/config/env.ts'
import { useSettingStore } from '@/core/stores/setting'

const settingStore = useSettingStore()
let ttsSpeaking = $ref(false)

function stopTts() {
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.cancel()
  }
  ttsSpeaking = false
}

function toggleTtsRead() {
  if (typeof speechSynthesis === 'undefined') return
  if (ttsSpeaking) {
    stopTts()
    return
  }
  const fullText = [props.article?.title, props.article?.text].filter(Boolean).join('. ')
  if (!fullText.trim()) return
  speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(fullText)
  utter.lang = 'en-US'
  utter.rate = settingStore.articleSoundSpeed || 1
  utter.volume = (settingStore.articleSoundVolume ?? 100) / 100
  const voices = speechSynthesis.getVoices()
  const enVoice =
    voices.find(v => v.lang === 'en-US' && (v.name.includes('Natural') || v.name.includes('Emma') || v.name.includes('Google'))) ||
    voices.find(v => v.lang?.startsWith('en'))
  if (enVoice) utter.voice = enVoice
  utter.onend = () => {
    ttsSpeaking = false
    emit('ended')
  }
  utter.onerror = () => {
    ttsSpeaking = false
  }
  ttsSpeaking = true
  speechSynthesis.speak(utter)
}

watch(
  () => props.article?.id,
  () => {
    stopTts()
  }
)

onUnmounted(() => {
  stopTts()
})

const props = defineProps<{
  article: Article
}>()

const emit = defineEmits<{
  (e: 'ended'): []
  (e: 'update-volume', volume: number): void
  (e: 'update-speed', volume: number): void
}>()

let file = $ref(null)
let instance = $ref<{ audioRef: HTMLAudioElement }>({ audioRef: null })
const pendingUpdates = ref({})

const handleVolumeUpdate = (volume: number) => {
  emit('update-volume', volume)
}

const handleSpeedUpdate = (speed: number) => {
  emit('update-speed', speed)
}

const setAudioRefValue = (key: string, value: any) => {
  if (instance?.audioRef) {
    switch (key) {
      case 'currentTime':
        instance.audioRef.currentTime = value
        break
      case 'volume':
        instance.audioRef.volume = value
        break
      case 'playbackRate':
        instance.audioRef.playbackRate = value
        break
      default:
        break
    }
  } else {
    // 如果audioRef还未初始化，先存起来，等初始化后再设置 => watch监听instance变化
    pendingUpdates.value[key] = value
  }
}

watch(
  () => props.article.audioFileId,
  async () => {
    if (!props.article.audioSrc && props.article.audioFileId) {
      let list = await get(LOCAL_FILE_KEY)
      if (list) {
        let rItem = list.find(file => file.id === props.article.audioFileId)
        if (rItem) {
          file = URL.createObjectURL(rItem.file)
        }
      }
    } else {
      file = null
    }
  },
  { immediate: true }
)

// 监听instance变化，设置之前pending的值
watch(
  () => instance,
  newVal => {
    Object.entries(pendingUpdates.value).forEach(([key, value]) => {
      setAudioRefValue(key, value)
    })
    pendingUpdates.value = {}
  },
  { immediate: true }
)

//转发一遍，这里Proxy的默认值不能为{}，可能是vue做了什么
defineExpose(
  new Proxy(
    {
      currentTime: 0,
      played: false,
      src: '',
      volume: 0,
      playbackRate: 1,
      play: () => void 0,
      pause: () => void 0,
    },
    {
      get(target, key) {
        if (key === 'currentTime') return instance?.audioRef?.currentTime
        if (key === 'played') return instance?.audioRef?.played
        if (key === 'src') return instance?.audioRef?.src
        if (key === 'volume') return instance?.audioRef?.volume
        if (key === 'playbackRate') return instance?.audioRef?.playbackRate
        if (key === 'play') instance?.audioRef?.play()
        if (key === 'pause') instance?.audioRef?.pause()
        return target[key]
      },
      set(_, key, value) {
        setAudioRefValue(key as string, value)
        return true
      },
    }
  )
)
</script>

<template>
  <Audio
    v-bind="$attrs"
    ref="instance"
    v-if="props.article.audioSrc"
    :src="ENV.RESOURCE_URL + props.article.audioSrc"
    @ended="emit('ended')"
    @update-volume="handleVolumeUpdate"
    @update-speed="handleSpeedUpdate"
  />
  <Audio
    v-bind="$attrs"
    ref="instance"
    v-else-if="file"
    :src="file"
    @ended="emit('ended')"
    @update-volume="handleVolumeUpdate"
    @update-speed="handleSpeedUpdate"
  />
  <div v-else class="flex items-center gap-2">
    <BaseButton size="small" type="info" @click="toggleTtsRead">
      <div class="flex items-center gap-1.5">
        <IconFluentPause20Regular v-if="ttsSpeaking" />
        <IconClarityVolumeUpLine v-else />
        <span>{{ ttsSpeaking ? '停止朗读' : '朗读全文' }}</span>
      </div>
    </BaseButton>
  </div>
</template>
