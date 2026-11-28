<script setup lang="ts">
/* ============================================================
 * SMTP 邮件配置（整站级，存 app_config）
 *
 * - 密码只保存在服务端，接口只回报 hasPass；留空表示不修改。
 * - 保存后可用下方「发送测试邮件」验证配置，测试邮件使用已保存的配置。
 * ============================================================ */
import { computed, inject, onMounted, ref } from 'vue';
import { get, post } from '../../core/api';
import { langState, tr } from '../../core/i18n';

type ToastFn = (msg: string, ms?: number) => void;
const toast = inject<ToastFn>('toast', () => {});

interface SmtpResp {
  host?: string;
  port?: number;
  secure?: string;
  user?: string;
  hasPass?: boolean;
  from?: string;
  fromName?: string;
  configured?: boolean;
}

const host = ref('');
const port = ref(587);
const secure = ref<'starttls' | 'ssl' | 'none'>('starttls');
const user = ref('');
const pass = ref('');
const hasPass = ref(false);
const from = ref('');
const fromName = ref('CircleChat');
const configured = ref(false);
const loaded = ref(false);
const failed = ref('');
const busy = ref(false);

const testTo = ref('');
const testBusy = ref(false);

const canTest = computed(() => loaded.value && configured.value && !testBusy.value);

function apply(s: SmtpResp): void {
  host.value = s.host || '';
  port.value = Number(s.port) || 587;
  secure.value = s.secure === 'ssl' || s.secure === 'none' ? s.secure : 'starttls';
  user.value = s.user || '';
  hasPass.value = !!s.hasPass;
  from.value = s.from || '';
  fromName.value = s.fromName || 'CircleChat';
  configured.value = !!s.configured;
  pass.value = '';
}

function load(): void {
  get('/api/admin/smtp')
    .then((j) => {
      if (!j.ok) {
        failed.value = String(j.error || 'common.loadFailed');
        return;
      }
      failed.value = '';
      apply((j.smtp || {}) as SmtpResp);
      loaded.value = true;
    })
    .catch(() => {
      failed.value = 'common.loadFailed';
    });
}

onMounted(load);

function save(): void {
  busy.value = true;
  post('/api/admin/smtp', {
    host: host.value.trim(),
    port: Number(port.value),
    secure: secure.value,
    user: user.value.trim(),
    pass: pass.value,
    from: from.value.trim(),
    fromName: fromName.value.trim()
  })
    .then((j) => {
      busy.value = false;
      if (!j.ok) {
        toast(tr(j.error || 'common.opFailed'));
        return;
      }
      toast(tr('admin.smtp.saved'));
      load();
    })
    .catch(() => {
      busy.value = false;
      toast(tr('common.opFailed'));
    });
}

function clearAll(): void {
  busy.value = true;
  post('/api/admin/smtp', { clear: true })
    .then((j) => {
      busy.value = false;
      if (!j.ok) {
        toast(tr(j.error || 'common.opFailed'));
        return;
      }
      toast(tr('admin.smtp.cleared'));
      load();
    })
    .catch(() => {
      busy.value = false;
      toast(tr('common.opFailed'));
    });
}

function sendTest(): void {
  const to = testTo.value.trim();
  if (!to) return;
  testBusy.value = true;
  post('/api/admin/smtp/test', { to, lang: langState.lang })
    .then((j) => {
      testBusy.value = false;
      if (!j.ok) {
        toast(tr(j.error || 'admin.smtp.testFail'));
        return;
      }
      toast(tr('admin.smtp.testOk'));
    })
    .catch(() => {
      testBusy.value = false;
      toast(tr('common.opFailed'));
    });
}
</script>

<template>
  <section class="rounded-card border border-line bg-panel p-4">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-[13px] font-semibold text-muted">{{ tr('admin.smtp.title') }}</h2>
        <p class="mt-1.5 text-xs leading-relaxed text-muted">{{ tr('admin.smtp.tip') }}</p>
      </div>
      <span
        class="shrink-0 text-[10px]"
        :class="configured ? 'text-success' : 'text-muted'"
      >{{ loaded ? (configured ? tr('admin.smtp.statusConfigured') : tr('admin.smtp.statusUnconfigured')) : '…' }}</span>
    </div>

    <p v-if="failed" class="py-3 text-center text-xs text-muted">{{ tr(failed) }}</p>

    <div v-else class="mt-3 flex flex-col gap-3">
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.host') }}</span>
          <input
            v-model="host"
            type="text"
            maxlength="253"
            spellcheck="false"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
            placeholder="smtp.example.com"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.port') }}</span>
          <input
            v-model.number="port"
            type="number"
            min="1"
            max="65535"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
            placeholder="587"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.encryption') }}</span>
          <select
            v-model="secure"
            class="h-9 rounded-lg border border-line bg-fill px-2 text-xs outline-none focus:border-primary"
          >
            <option value="starttls">{{ tr('admin.smtp.secure.starttls') }}</option>
            <option value="ssl">{{ tr('admin.smtp.secure.ssl') }}</option>
            <option value="none">{{ tr('admin.smtp.secure.none') }}</option>
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.user') }}</span>
          <input
            v-model="user"
            type="text"
            maxlength="128"
            spellcheck="false"
            autocomplete="off"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
            placeholder="user@example.com"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.pass') }}</span>
          <input
            v-model="pass"
            type="password"
            maxlength="256"
            spellcheck="false"
            autocomplete="new-password"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
            :placeholder="hasPass ? tr('admin.smtp.passSet') : '••••••••••••'"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.from') }}</span>
          <input
            v-model="from"
            type="email"
            maxlength="254"
            spellcheck="false"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 font-mono text-xs outline-none focus:border-primary"
            placeholder="noreply@example.com"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted">{{ tr('admin.smtp.fromName') }}</span>
          <input
            v-model="fromName"
            type="text"
            maxlength="64"
            class="h-9 rounded-lg border border-line bg-fill px-2.5 text-xs outline-none focus:border-primary"
            placeholder="CircleChat"
          >
        </label>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-mini" :disabled="busy" @click="save">{{ tr('common.save') }}</button>
        <button type="button" class="btn-mini btn-danger" :disabled="busy" @click="clearAll">{{ tr('admin.smtp.clear') }}</button>
        <span class="text-[11px] text-muted">{{ tr('admin.smtp.passwordTip') }}</span>
      </div>
    </div>
  </section>

  <section class="rounded-card border border-line bg-panel p-4">
    <h2 class="text-[13px] font-semibold text-muted">{{ tr('admin.smtp.testTitle') }}</h2>
    <p class="mt-1.5 text-xs leading-relaxed text-muted">{{ tr('admin.smtp.testHint') }}</p>

    <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
      <input
        v-model="testTo"
        type="email"
        maxlength="254"
        class="h-9 flex-1 rounded-lg border border-line bg-fill px-2.5 text-xs outline-none focus:border-primary"
        :placeholder="tr('admin.smtp.testTo')"
      >
      <button type="button" class="btn-mini shrink-0" :disabled="!canTest" @click="sendTest">
        {{ tr('admin.smtp.testSend') }}
      </button>
    </div>

    <p v-if="loaded && !configured" class="mt-2 text-[11px] text-muted">{{ tr('admin.smtp.notConfigured') }}</p>
  </section>
</template>
