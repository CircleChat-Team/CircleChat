<script setup lang="ts">
/* ============================================================
 * 管理面板 - 钱包：每日签到额度
 * 只影响之后的签到；历史记录保留当时发放的额度。
 * ============================================================ */
import { inject, onMounted, ref } from 'vue';
import { get, post } from '../../core/api';
import { tr } from '../../core/i18n';

type ToastFn = (msg: string, ms?: number) => void;
const toast = inject<ToastFn>('toast', () => {});

const reward = ref(10);
const failed = ref('');
const busy = ref(false);

function load(): void {
  get('/api/admin/wallet')
    .then((j) => {
      if (!j.ok) {
        failed.value = String(j.error || 'common.loadFailed');
        return;
      }
      failed.value = '';
      reward.value = Number(j.reward) || 0;
    })
    .catch(() => {
      failed.value = 'common.loadFailed';
    });
}

onMounted(load);

function save(): void {
  const n = Number(reward.value);
  if (!Number.isInteger(n) || n < 0 || n > 100000) {
    toast(tr('admin.wallet.badReward'));
    return;
  }
  busy.value = true;
  post('/api/admin/wallet', { reward: n })
    .then((j) => {
      busy.value = false;
      if (!j.ok) {
        toast(tr(j.error || 'common.opFailed'));
        return;
      }
      reward.value = Number(j.reward) || 0;
      toast(tr('admin.wallet.saved'));
    })
    .catch(() => {
      busy.value = false;
      toast(tr('common.opFailed'));
    });
}
</script>

<template>
  <section class="rounded-card border border-line bg-panel p-4">
    <h2 class="text-[13px] font-semibold text-muted">{{ tr('admin.wallet.title') }}</h2>
    <p class="mt-1.5 text-xs leading-relaxed text-muted">{{ tr('admin.wallet.hint') }}</p>

    <p v-if="failed" class="py-3 text-center text-xs text-muted">{{ tr(failed) }}</p>

    <div v-else class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
      <label class="flex max-w-60 flex-1 flex-col gap-1">
        <span class="text-[11px] text-muted">{{ tr('admin.wallet.reward') }}</span>
        <input
          v-model.number="reward"
          type="number"
          min="0"
          max="100000"
          class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
        >
      </label>
      <button type="button" class="btn-mini shrink-0" :disabled="busy" @click="save">
        {{ tr('common.save') }}
      </button>
    </div>
  </section>
</template>
