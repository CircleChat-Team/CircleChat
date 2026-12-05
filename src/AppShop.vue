<script setup lang="ts">
/* ============================================================
 * 积分商店
 *
 * 商品由管理员配置：名称 / 价格 / 描述 / 卡片样式 / 效果类型 / 生效 CSS。
 * 购买会扣积分并自动使用；同一类型只能使用一个，可随时切换或取消。
 * ============================================================ */
import { computed, onMounted, reactive, ref, watchEffect } from 'vue';
import { get, post } from './core/api';
import { tr } from './core/i18n';
import LangMenu from './components/common/LangMenu.vue';
import ThemeToggle from './components/common/ThemeToggle.vue';
import type { ShopConfig, ShopProduct, UserEffectItem, UserEffects } from './types';

const shop = ref<ShopConfig | null>(null);
const balance = ref(0);
const items = ref<UserEffectItem[]>([]);
const equipped = ref<UserEffects>({});
const failed = ref('');
const loading = ref(true);
const busyId = ref('');

/** title / pin 的输入框内容（按商品 id） */
const texts = reactive<Record<string, string>>({});
/** 每个商品卡片上的操作提示 */
const msg = reactive<Record<string, string>>({});
const msgBad = reactive<Record<string, boolean>>({});

const owned = computed(() => {
  const map: Record<string, UserEffectItem> = {};
  for (const it of items.value) map[it.id] = it;
  return map;
});

function setMsg(id: string, text: string, bad = false): void {
  msg[id] = text;
  msgBad[id] = bad;
}

function isEquipped(id: string): boolean {
  const it = owned.value[id];
  return !!it && equipped.value[it.type]?.id === id;
}

/** 同步 title / pin 输入框；用户正在输入时不要覆盖 */
function syncTexts(): void {
  for (const it of items.value) {
    if (it.type !== 'title' && it.type !== 'pin') continue;
    if (!texts[it.id]) texts[it.id] = it.text || it.name;
  }
}

function applyState(j: Record<string, unknown>): void {
  if (typeof j.balance === 'number') balance.value = j.balance;
  if (Array.isArray(j.items)) items.value = j.items as UserEffectItem[];
  if (j.equipped) equipped.value = j.equipped as UserEffects;
  syncTexts();
}

function load(): void {
  loading.value = true;
  failed.value = '';
  get('/api/shop')
    .then((j) => {
      loading.value = false;
      if (!j.ok) {
        failed.value = String(j.error || 'shop.loadFailed');
        return;
      }
      shop.value = (j.shop as ShopConfig) || null;
      applyState(j);
    })
    .catch(() => {
      loading.value = false;
      failed.value = 'shop.loadFailed';
    });
}

function back(): void {
  location.href = '/chat.html';
}

function buy(p: ShopProduct): void {
  if (busyId.value) return;
  busyId.value = p.id;
  setMsg(p.id, '');
  post('/api/shop/buy', { productId: p.id })
    .then((j) => {
      busyId.value = '';
      if (!j.ok) {
        setMsg(p.id, tr(String(j.error || 'shop.buyFailed')), true);
        return;
      }
      applyState(j);
      setMsg(p.id, tr('shop.buyOk'));
    })
    .catch(() => {
      busyId.value = '';
      setMsg(p.id, tr('shop.buyFailed'), true);
    });
}

function equip(p: ShopProduct): void {
  if (busyId.value) return;
  const text = texts[p.id] || '';
  if ((p.type === 'title' || p.type === 'pin') && !text.trim()) {
    setMsg(p.id, tr('shop.badText'), true);
    return;
  }
  busyId.value = p.id;
  setMsg(p.id, '');
  post('/api/shop/equip', { productId: p.id, text })
    .then((j) => {
      busyId.value = '';
      if (!j.ok) {
        setMsg(p.id, tr(String(j.error || 'shop.equipFailed')), true);
        return;
      }
      applyState(j);
      setMsg(p.id, tr('shop.equipOk'));
    })
    .catch(() => {
      busyId.value = '';
      setMsg(p.id, tr('shop.equipFailed'), true);
    });
}

function unequip(p: ShopProduct): void {
  if (busyId.value) return;
  busyId.value = p.id;
  setMsg(p.id, '');
  post('/api/shop/unequip', { type: p.type })
    .then((j) => {
      busyId.value = '';
      if (!j.ok) {
        setMsg(p.id, tr(String(j.error || 'shop.unequipFailed')), true);
        return;
      }
      applyState(j);
      setMsg(p.id, tr('shop.unequipOk'));
    })
    .catch(() => {
      busyId.value = '';
      setMsg(p.id, tr('shop.unequipFailed'), true);
    });
}

watchEffect(() => {
  document.title = (shop.value?.name || tr('shop.title')) + ' · CircleChat';
});

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-bg text-ink">
    <header class="sticky top-0 z-5 flex h-14 items-center gap-2 border-b border-line bg-panel/80 px-4 backdrop-blur-xl">
      <button
        type="button"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-fill hover:text-ink"
        :title="tr('shop.back')"
        :aria-label="tr('shop.back')"
        @click="back"
      >
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
        </svg>
      </button>
      <span class="min-w-0 truncate text-base font-semibold">{{ shop?.name || tr('shop.title') }}</span>

      <div class="ml-auto flex shrink-0 items-center gap-2">
        <LangMenu />
        <ThemeToggle />
      </div>
    </header>

    <main class="mx-auto w-full max-w-190 px-4 py-5 pb-10 lg:max-w-280 xl:max-w-350">
      <p v-if="loading" class="py-10 text-center text-sm text-muted">…</p>
      <p v-else-if="failed" class="py-10 text-center text-sm text-muted">{{ tr(failed) }}</p>

      <template v-else-if="shop">
        <section class="rounded-card border border-line p-6" :style="shop.style">
          <h1 class="text-xl font-semibold">{{ shop.name }}</h1>
          <div class="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span>{{ tr('shop.balance', { balance }) }}</span>
            <a href="/profile.html?tab=wallet" class="underline underline-offset-2">{{ tr('wallet.title') }}</a>
          </div>
        </section>

        <p class="mt-3 text-xs text-muted">{{ tr('shop.soon') }}</p>

        <section class="mt-4">
          <h2 class="text-xs font-semibold text-muted">
            {{ tr('shop.items') }}
            <span class="font-normal">· {{ shop.products.length }}</span>
          </h2>

          <p v-if="!shop.products.length" class="py-6 text-center text-sm text-muted">{{ tr('shop.empty') }}</p>

          <div v-else class="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <article
              v-for="p in shop.products"
              :key="p.id"
              class="rounded-card border border-line p-4 shadow-sm"
              :style="p.css"
            >
              <div class="flex items-start justify-between gap-2">
                <h3 class="text-base font-semibold">{{ p.name }}</h3>
                <span class="shrink-0 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-medium">
                  {{ tr('shop.type.' + p.type) }}
                </span>
              </div>
              <p v-if="p.desc" class="mt-1 text-xs opacity-80">{{ p.desc }}</p>

              <div class="mt-2 rounded-lg border border-black/10 bg-white/25 p-2">
                <div class="text-[10px] opacity-70">{{ tr('shop.effectPreview') }}</div>
                <div class="mt-1 flex items-center gap-2">
                  <span
                    v-if="p.type === 'badge' || p.type === 'title'"
                    class="inline-flex max-w-[180px] items-center truncate rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4"
                    :style="p.effect"
                  >{{ p.name }}</span>
                  <span
                    v-else-if="p.type === 'theme'"
                    class="inline-block h-7 w-7 rounded-full bg-fill"
                    :style="p.effect"
                  ></span>
                  <span v-else class="rounded-md px-2 py-1 text-[11px]" :style="p.effect">{{ p.name }}</span>
                </div>
              </div>

              <div class="mt-3 flex items-center justify-between gap-2">
                <span class="text-sm font-semibold">{{ tr('shop.price', { price: p.price }) }}</span>
                <span v-if="owned[p.id]" class="text-[11px] opacity-75">
                  {{ isEquipped(p.id) ? tr('shop.equipped') : tr('shop.owned') }}
                </span>
              </div>

              <label v-if="owned[p.id] && (p.type === 'title' || p.type === 'pin')" class="mt-2 flex flex-col gap-1">
                <span class="text-[10px] opacity-70">
                  {{ tr(p.type === 'title' ? 'shop.titlePlaceholder' : 'shop.pinPlaceholder') }}
                </span>
                <input
                  v-model="texts[p.id]"
                  type="text"
                  :maxlength="p.type === 'title' ? 30 : 80"
                  class="h-8 rounded-lg border border-black/15 bg-white/60 px-2 text-xs text-ink outline-none focus:border-primary"
                  :placeholder="tr(p.type === 'title' ? 'shop.titlePlaceholder' : 'shop.pinPlaceholder')"
                >
              </label>

              <div class="mt-2 flex flex-wrap items-center gap-2">
                <button
                  v-if="!owned[p.id]"
                  type="button"
                  class="rounded-lg bg-black/15 px-2.5 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="!!busyId || balance < p.price"
                  @click="buy(p)"
                >
                  {{ tr('shop.buy') }}
                </button>
                <template v-else>
                  <button
                    v-if="!isEquipped(p.id)"
                    type="button"
                    class="rounded-lg bg-black/15 px-2.5 py-1 text-xs font-medium disabled:opacity-50"
                    :disabled="!!busyId"
                    @click="equip(p)"
                  >
                    {{ tr('shop.equip') }}
                  </button>
                  <button
                    v-else
                    type="button"
                    class="rounded-lg bg-black/10 px-2.5 py-1 text-xs font-medium disabled:opacity-50"
                    :disabled="!!busyId"
                    @click="unequip(p)"
                  >
                    {{ tr('shop.unequip') }}
                  </button>
                </template>
                <span v-if="!owned[p.id] && balance < p.price" class="text-[10px] opacity-70">{{ tr('shop.notEnough') }}</span>
              </div>

              <p v-if="msg[p.id]" class="mt-2 text-[11px]" :class="msgBad[p.id] ? 'text-danger' : 'text-success'">
                {{ msg[p.id] }}
              </p>
            </article>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
