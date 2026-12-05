<script setup lang="ts">
/* ============================================================
 * 积分商店（展示页）
 *
 * 商店名称、标题 CSS 与预设商品都由管理员配置；商品 CSS 是内联声明，
 * 直接作用在对应卡片上。目前只展示，不执行购买/扣款。
 * ============================================================ */
import { onMounted, ref, watchEffect } from 'vue';
import { get } from './core/api';
import { tr } from './core/i18n';
import LangMenu from './components/common/LangMenu.vue';
import ThemeToggle from './components/common/ThemeToggle.vue';
import type { ShopConfig } from './types';

const shop = ref<ShopConfig | null>(null);
const balance = ref(0);
const failed = ref('');
const loading = ref(true);

function back(): void {
  location.href = '/chat.html';
}

watchEffect(() => {
  document.title = (shop.value?.name || tr('shop.title')) + ' · CircleChat';
});

onMounted(() => {
  get('/api/shop')
    .then((j) => {
      loading.value = false;
      if (!j.ok) {
        failed.value = String(j.error || 'shop.loadFailed');
        return;
      }
      shop.value = (j.shop as ShopConfig) || null;
    })
    .catch(() => {
      loading.value = false;
      failed.value = 'shop.loadFailed';
    });

  get('/api/wallet')
    .then((j) => {
      if (j.ok) balance.value = Number(j.balance) || 0;
    })
    .catch(() => {
      /* 余额显示失败不影响商品展示 */
    });
});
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
              <h3 class="text-base font-semibold">{{ p.name }}</h3>
              <p v-if="p.desc" class="mt-1 text-xs opacity-80">{{ p.desc }}</p>
              <div class="mt-3 flex items-center justify-between gap-2">
                <span class="text-sm font-semibold">{{ tr('shop.price', { price: p.price }) }}</span>
                <button type="button" class="rounded-lg bg-black/15 px-2.5 py-1 text-xs opacity-70" disabled>
                  {{ tr('shop.buy') }}
                </button>
              </div>
            </article>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
