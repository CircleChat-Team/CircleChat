<script setup lang="ts">
/* ============================================================
 * 个人资料 - 钱包页签：余额 / 每日签到 / 最近签到记录 / 商店入口
 * 余额与签到都由服务端校验；按钮置灰只是体验优化，防重复仍靠唯一索引。
 * ============================================================ */
import { onMounted, ref } from 'vue';
import { get, post } from '../../../core/api';
import { tr } from '../../../core/i18n';
import type { WalletCheckinItem } from '../../../types';

const balance = ref(0);
const reward = ref(0);
const checked = ref(false);
const history = ref<WalletCheckinItem[]>([]);
const loading = ref(true);
const failed = ref('');
const busy = ref(false);
const msg = ref('');
const msgBad = ref(false);

function load(): void {
  loading.value = true;
  failed.value = '';
  get('/api/wallet')
    .then((j) => {
      loading.value = false;
      if (!j.ok) {
        failed.value = String(j.error || 'wallet.loadFailed');
        return;
      }
      balance.value = Number(j.balance) || 0;
      reward.value = Number(j.reward) || 0;
      checked.value = !!j.checkedToday;
      history.value = (j.history as WalletCheckinItem[]) || [];
    })
    .catch(() => {
      loading.value = false;
      failed.value = 'wallet.loadFailed';
    });
}

function checkin(): void {
  if (checked.value || busy.value) return;
  busy.value = true;
  msg.value = '';
  post('/api/checkin', {})
    .then((j) => {
      busy.value = false;
      if (!j.ok) {
        msgBad.value = true;
        msg.value = tr(j.error || 'wallet.checkinFailed');
        return;
      }
      balance.value = Number(j.balance) || 0;
      checked.value = true;
      msgBad.value = false;
      msg.value = tr('wallet.checkinOk', { amount: Number(j.amount) || 0 });
      // 本地把新记录插到最前面，避免整页重新加载
      history.value = [
        { day: String(j.day || ''), amount: Number(j.amount) || 0, ts: Date.now() },
        ...history.value
      ].slice(0, 30);
    })
    .catch(() => {
      busy.value = false;
      msgBad.value = true;
      msg.value = tr('wallet.checkinFailed');
    });
}

onMounted(load);
</script>

<template>
  <section>
    <div class="flex items-start justify-between gap-3">
      <div>
        <div class="text-xs text-muted">{{ tr('wallet.balance') }}</div>
        <div class="mt-1 text-3xl font-semibold tabular-nums">
          {{ balance }}
          <span class="text-sm font-normal text-muted">{{ tr('wallet.unit') }}</span>
        </div>
      </div>
      <a href="/shop.html" class="btn-mini shrink-0">{{ tr('wallet.shop') }}</a>
    </div>

    <div class="mt-4 rounded-xl border border-line bg-fill p-3">
      <div class="flex items-center justify-between gap-3">
        <div>
          <div class="text-sm font-medium">{{ tr('wallet.reward') }}</div>
          <div class="mt-0.5 text-xs text-muted">{{ tr('wallet.rewardAmount', { amount: reward }) }}</div>
        </div>
        <button
          type="button"
          class="btn-mini shrink-0"
          :disabled="checked || busy || loading"
          @click="checkin"
        >
          {{ checked ? tr('wallet.checked') : tr('wallet.checkin') }}
        </button>
      </div>
      <p v-if="msg" class="mt-2 text-xs" :class="msgBad ? 'text-danger' : 'text-success'">{{ msg }}</p>
    </div>

    <div class="mt-4">
      <div class="text-xs font-medium text-muted">{{ tr('wallet.history') }}</div>
      <p v-if="loading" class="mt-2 text-xs text-muted">…</p>
      <p v-else-if="failed" class="mt-2 text-xs text-danger">{{ tr(failed) }}</p>
      <p v-else-if="!history.length" class="mt-2 text-xs text-muted">{{ tr('wallet.empty') }}</p>
      <ul v-else class="mt-1 divide-y divide-line">
        <li
          v-for="(h, i) in history"
          :key="h.day + '-' + i"
          class="flex items-center justify-between py-2 text-[13px]"
        >
          <span class="text-muted">{{ h.day }}</span>
          <span class="font-medium text-success">+{{ h.amount }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
