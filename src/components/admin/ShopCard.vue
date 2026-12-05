<script setup lang="ts">
/* ============================================================
 * 管理面板 - 商店配置
 *
 * 目前只配置「展示」：商店名称、标题 CSS、预设商品（名称 / 价格 / 描述 / 卡片 CSS）。
 * 商品 CSS 使用内联声明，直接作用在该商品卡片上；不做选择器注入。
 * ============================================================ */
import { inject, onMounted, ref } from 'vue';
import { get, post } from '../../core/api';
import { tr } from '../../core/i18n';
import { confirm } from '../../core/dialog';
import type { ShopConfig, ShopProduct } from '../../types';

type ToastFn = (msg: string, ms?: number) => void;
const toast = inject<ToastFn>('toast', () => {});

const shop = ref<ShopConfig>({ name: '', style: '', products: [] });
const failed = ref('');
const busy = ref(false);
const loaded = ref(false);

function apply(s: ShopConfig): void {
  shop.value = {
    name: s.name || '',
    style: s.style || '',
    products: (s.products || []).map((p) => ({ ...p }))
  };
}

function load(): void {
  get('/api/admin/shop')
    .then((j) => {
      if (!j.ok) {
        failed.value = String(j.error || 'common.loadFailed');
        return;
      }
      failed.value = '';
      apply(j.shop as ShopConfig);
      loaded.value = true;
    })
    .catch(() => {
      failed.value = 'common.loadFailed';
    });
}

onMounted(load);

function save(): void {
  const name = shop.value.name.trim();
  if (!name) {
    toast(tr('admin.shop.badName'));
    return;
  }
  for (const p of shop.value.products) {
    const price = Number(p.price);
    if (!Number.isInteger(price) || price < 0 || price > 1000000000) {
      toast(tr('admin.shop.badPrice'));
      return;
    }
  }
  busy.value = true;
  post('/api/admin/shop', {
    name,
    style: shop.value.style,
    products: shop.value.products.map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      desc: p.desc,
      css: p.css,
      type: p.type,
      effect: p.effect
    }))
  })
    .then((j) => {
      busy.value = false;
      if (!j.ok) {
        toast(tr(j.error || 'common.opFailed'));
        return;
      }
      apply(j.shop as ShopConfig);
      toast(tr('admin.shop.saved'));
    })
    .catch(() => {
      busy.value = false;
      toast(tr('common.opFailed'));
    });
}

function reset(): void {
  confirm({
    title: tr('admin.shop.reset'),
    text: tr('admin.shop.resetConfirm'),
    okText: tr('admin.shop.reset')
  }).then((ok) => {
    if (!ok) return;
    busy.value = true;
    post('/api/admin/shop', { reset: true })
      .then((j) => {
        busy.value = false;
        if (!j.ok) {
          toast(tr(j.error || 'common.opFailed'));
          return;
        }
        apply(j.shop as ShopConfig);
        toast(tr('admin.shop.resetDone'));
      })
      .catch(() => {
        busy.value = false;
        toast(tr('common.opFailed'));
      });
  });
}

function previewStyle(p: ShopProduct): string {
  return p.css || '';
}
</script>

<template>
  <section class="rounded-card border border-line bg-panel p-4">
    <h2 class="text-[13px] font-semibold text-muted">{{ tr('admin.shop.title') }}</h2>
    <p class="mt-1.5 text-xs leading-relaxed text-muted">{{ tr('admin.shop.hint') }}</p>

    <p v-if="failed" class="py-3 text-center text-xs text-muted">{{ tr(failed) }}</p>

    <div v-else-if="loaded" class="mt-3 flex flex-col gap-4">
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.shop.name') }}</span>
          <input
            v-model="shop.name"
            type="text"
            maxlength="40"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 text-xs outline-none focus:border-primary"
          >
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.shop.style') }}</span>
          <textarea
            v-model="shop.style"
            rows="2"
            maxlength="4096"
            spellcheck="false"
            class="rounded-lg border border-line bg-fill px-2.5 py-2 font-mono text-xs outline-none focus:border-primary"
            :placeholder="tr('admin.shop.stylePlaceholder')"
          ></textarea>
        </label>
      </div>

      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-semibold text-muted">
          {{ tr('admin.shop.products') }} · {{ tr('admin.shop.count', { n: shop.products.length }) }}
        </h3>
        <button type="button" class="btn-mini btn-ghost h-7! px-2! text-[11px]" :disabled="busy" @click="reset">
          {{ tr('admin.shop.reset') }}
        </button>
      </div>

      <div class="flex flex-col gap-3">
        <div
          v-for="(p) in shop.products"
          :key="p.id"
          class="rounded-xl border border-line bg-fill/60 p-3"
        >
          <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted">{{ tr('admin.shop.productName') }}</span>
              <input
                v-model="p.name"
                type="text"
                maxlength="40"
                class="h-9 rounded-lg border border-line bg-panel px-2.5 text-xs outline-none focus:border-primary"
              >
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted">{{ tr('admin.shop.price') }}</span>
              <input
                v-model.number="p.price"
                type="number"
                min="0"
                max="1000000000"
                class="h-9 rounded-lg border border-line bg-panel px-2.5 font-mono text-xs outline-none focus:border-primary"
              >
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted">{{ tr('admin.shop.desc') }}</span>
              <input
                v-model="p.desc"
                type="text"
                maxlength="120"
                class="h-9 rounded-lg border border-line bg-panel px-2.5 text-xs outline-none focus:border-primary"
              >
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted">{{ tr('admin.shop.type') }}</span>
              <select
                v-model="p.type"
                class="h-9 rounded-lg border border-line bg-panel px-2.5 text-xs outline-none focus:border-primary"
              >
                <option value="badge">{{ tr('shop.type.badge') }}</option>
                <option value="title">{{ tr('shop.type.title') }}</option>
                <option value="theme">{{ tr('shop.type.theme') }}</option>
                <option value="pin">{{ tr('shop.type.pin') }}</option>
              </select>
            </label>
          </div>

          <label class="mt-2 flex flex-col gap-1">
            <span class="text-[11px] text-muted">{{ tr('admin.shop.css') }}</span>
            <textarea
              v-model="p.css"
              rows="2"
              maxlength="4096"
              spellcheck="false"
              class="rounded-lg border border-line bg-panel px-2.5 py-2 font-mono text-xs outline-none focus:border-primary"
              :placeholder="tr('admin.shop.stylePlaceholder')"
            ></textarea>
          </label>

          <label class="mt-2 flex flex-col gap-1">
            <span class="text-[11px] text-muted">{{ tr('admin.shop.effect') }}</span>
            <textarea
              v-model="p.effect"
              rows="2"
              maxlength="4096"
              spellcheck="false"
              class="rounded-lg border border-line bg-panel px-2.5 py-2 font-mono text-xs outline-none focus:border-primary"
              :placeholder="tr('admin.shop.stylePlaceholder')"
            ></textarea>
          </label>

          <div class="mt-2 rounded-lg p-2.5 text-xs" :style="previewStyle(p)">
            <span class="font-semibold">{{ p.name || '…' }}</span>
            <span class="ml-2 opacity-80">{{ tr('shop.price', { price: Number(p.price) || 0 }) }}</span>
          </div>

          <div class="mt-1.5 flex items-center gap-2">
            <span class="text-[10px] text-muted">{{ tr('shop.effectPreview') }}</span>
            <span
              v-if="p.type === 'badge' || p.type === 'title'"
              class="inline-flex max-w-[180px] items-center truncate rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4"
              :style="p.effect"
            >{{ p.name || '…' }}</span>
            <span
              v-else-if="p.type === 'theme'"
              class="inline-block h-6 w-6 rounded-full bg-fill"
              :style="p.effect"
            ></span>
            <span v-else class="rounded-md px-2 py-1 text-[11px]" :style="p.effect">{{ p.name || '…' }}</span>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-mini" :disabled="busy" @click="save">{{ tr('admin.shop.save') }}</button>
      </div>
    </div>
  </section>
</template>
