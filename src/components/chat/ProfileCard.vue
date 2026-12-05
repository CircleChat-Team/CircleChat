<script setup lang="ts">
import { computed } from 'vue';
import { chatState, switchRoomToDm, closeProfile, avatarFor, avatarColor, statusText } from '../../core/chat';
import { tr } from '../../core/i18n';
import { fmtDate } from '../../core/format';

const p = computed(() => chatState.profile);
const fx = computed(() => p.value?.effects || {});
function initial(n: string): string {
  return (n || '?').slice(0, 1);
}
function sendMsg(): void {
  if (p.value) {
    switchRoomToDm(p.value.name);
    closeProfile();
  }
}
</script>

<template>
  <div
    v-if="chatState.profileOpen && p"
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
    @click.self="closeProfile"
  >
    <div class="relative w-80 max-w-full rounded-2xl bg-panel p-5 text-ink shadow-xl">
      <div class="flex flex-col items-center rounded-xl p-3" :style="fx.theme ? fx.theme.effect : ''">
        <div class="h-20 w-20 overflow-hidden rounded-full">
          <img v-if="avatarFor(p.name)" :src="avatarFor(p.name)!" :alt="p.name" class="h-full w-full object-cover" />
          <div
            v-else
            class="flex h-full w-full items-center justify-center text-3xl font-semibold text-white"
            :style="{ background: avatarColor(p.name) }"
          >{{ initial(p.name) }}</div>
        </div>
        <div class="mt-3 text-lg font-semibold">{{ p.name }}</div>
        <div v-if="fx.title || fx.badge" class="mt-1 flex flex-wrap items-center justify-center gap-1">
          <span
            v-if="fx.title"
            class="inline-flex max-w-[180px] items-center truncate rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4"
            :class="fx.title.effect ? '' : 'bg-primary/12 text-primary'"
            :style="fx.title.effect"
          >{{ fx.title.text || fx.title.name }}</span>
          <span
            v-if="fx.badge"
            class="inline-flex max-w-[180px] items-center truncate rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4"
            :class="fx.badge.effect ? '' : 'bg-primary/12 text-primary'"
            :style="fx.badge.effect"
          >{{ fx.badge.name }}</span>
        </div>
        <div class="text-xs text-muted">{{ p.role === 'admin' ? tr('common.admin') : tr('common.user') }}</div>
        <div
          v-if="fx.pin"
          class="mt-3 w-full rounded-lg px-2.5 py-2 text-center text-xs leading-relaxed"
          :style="fx.pin.effect || ''"
        >
          <span class="text-[10px] opacity-70">{{ tr('profile.pinned') }}</span>
          <div class="mt-0.5">{{ fx.pin.text || fx.pin.name }}</div>
        </div>
      </div>
      <div class="mt-4 space-y-2 text-sm">
        <div class="flex justify-between">
          <span class="text-muted">{{ tr('chat.profile.status') }}</span>
          <b>{{ statusText(p.name) }}</b>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">{{ tr('chat.profile.joinedAt') }}</span>
          <b>{{ fmtDate(p.created) }}</b>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">{{ tr('chat.profile.msgsLabel') }}</span>
          <b>{{ p.msgs ?? '—' }}</b>
        </div>
      </div>
      <button
        type="button"
        class="mt-5 w-full rounded-lg bg-primary py-2 text-sm font-medium text-white transition-colors hover:bg-primary-dark"
        @click="sendMsg"
      >{{ tr('chat.profile.message') }}</button>
      <button
        type="button"
        class="absolute right-3 top-3 text-2xl leading-none text-muted"
        :title="tr('common.close')"
        @click="closeProfile"
      >×</button>
    </div>
  </div>
</template>
