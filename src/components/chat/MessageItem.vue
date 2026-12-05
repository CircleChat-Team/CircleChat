<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { ChatMessage, MergeData } from '../../types';
import {
  chatState,
  react,
  avatarFor,
  avatarColor,
  clock,
  asset,
  tr,
  canGroup,
  mentionsMe,
  fmtSize,
  effectsFor,
  getProfile,
  jumpToMessage,
  openContextMenu,
  openMergeView,
  openImageView,
  openFileView,
  toggleSelect
} from '../../core/chat';
import { QUICK_EMOJIS } from '../../core/emojis';
import { mediaKind } from '../../core/media';
import TextContent from './TextContent.vue';
import AudioPlayer from './AudioPlayer.vue';
import VideoPlayer from './VideoPlayer.vue';

const props = defineProps<{ msg: ChatMessage; prev?: ChatMessage }>();

const showPicker = ref(false);

const grouped = computed(() => canGroup(props.prev, props.msg));
const recalled = computed(() => !!props.msg.recalled);
const expired = computed(() => !!props.msg.file_expired);
const self = computed(() => props.msg.from === chatState.me);
const mentionMe = computed(() => props.msg.type === 'text' && mentionsMe(props.msg.content));
const isSelected = computed(() => props.msg.idx != null && chatState.selected.indexOf(props.msg.idx) !== -1);
// 音/视频渲染：消息类型优先，type='file' 时按扩展名兜底（兼容历史上传的 .mkv 等）
const kind = computed(() => mediaKind(props.msg.type, props.msg.name));
/** 发送者已装备的商品效果（徽章 / 头衔 / 主题 / 置顶） */
const fx = computed(() => effectsFor(props.msg.from));

/** 过期占位文案：图片 / 音频 / 视频 / 其它文件分别说清楚，别一律「文件已过期」 */
const expiredText = computed(() => {
  if (props.msg.type === 'image') return tr('chat.file.imageExpired');
  if (kind.value === 'audio') return tr('chat.file.audioExpired');
  if (kind.value === 'video') return tr('chat.file.videoExpired');
  return tr('chat.file.fileExpired');
});

const recallTip = computed(() => {
  const by = props.msg.recalled_by || '';
  const adminRecall = by && by !== props.msg.from;
  if (adminRecall) return tr('chat.recall.byAdmin', { admin: by, user: props.msg.from });
  return by === chatState.me ? tr('chat.recall.bySelf') : tr('chat.recall.byOther', { who: by || tr('common.other') });
});

// 窗口抖动提示行（自己发的和别人发的文案不同）
const shakeTip = computed(() =>
  tr(self.value ? 'chat.shake.lineSelf' : 'chat.shake.lineOther', { name: props.msg.from })
);

const quoteText = computed(() => {
  const r = props.msg.reply;
  if (!r) return '';
  return String(r.snippet || '').replace(/\s+/g, ' ').trim();
});

const mergeData = computed<MergeData | null>(() => {
  if (props.msg.type !== 'merge') return null;
  try {
    const o = JSON.parse(props.msg.content || '');
    if (o && Array.isArray(o.items)) return o as MergeData;
  } catch {
    /* 非法内容降级为标题 */
  }
  return null;
});
const mergeTitle = computed(() => (mergeData.value && mergeData.value.title) || tr('chat.merge.label'));
const mergeCount = computed(() => (mergeData.value ? mergeData.value.items.length : 0));
function openMerge(): void {
  if (props.msg.idx != null) openMergeView(props.msg.idx);
}
function openImage(src: string): void {
  openImageView(asset(src));
}

function initial(name: string): string {
  return (name || '?').slice(0, 1);
}
function fileExt(name?: string | null): string {
  const s = String(name || '');
  const i = s.lastIndexOf('.');
  const ext = i >= 0 ? s.slice(i + 1) : '';
  return (ext || '?').slice(0, 4).toUpperCase();
}

function toggleReact(emoji: string): void {
  if (props.msg.idx == null) return;
  react(props.msg.idx, emoji);
  showPicker.value = false;
}
import { useLongPress } from '../../core/longpress';

// 触屏设备：用点击（而非长按 / 右键）打开消息操作菜单
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

// 移动端长按打开菜单（更符合习惯，也避免轻点就弹出菜单）；点击仍然保留作为兜底
const rootEl = ref<HTMLElement | null>(null);
let longPressed = false;
useLongPress(rootEl, {
  onLongPress: (x, y) => {
    if (props.msg.idx == null) return;
    longPressed = true;
    openContextMenu(props.msg.idx, x, y);
  }
});

function onCtx(e: MouseEvent): void {
  // 桌面端右键打开；移动端不使用长按
  if (isTouch) return;
  if (props.msg.idx != null) openContextMenu(props.msg.idx, e.clientX, e.clientY);
}
function onMsgClick(e: MouseEvent): void {
  if (longPressed) {
    longPressed = false; // 长按已经弹过菜单，别再弹一次
    return;
  }
  if (!isTouch || chatState.selectMode) return;
  const t = e.target as HTMLElement | null;
  if (t && t.closest && t.closest('a, button, .msg-avatar, .msg-select-check, .code-block, .reactions, .quote, .react-picker')) return;
  if (props.msg.idx == null) return;
  // 阻止冒泡到 document，避免 ContextMenu 的全局点击监听把刚打开的菜单立即关掉
  e.stopPropagation();
  openContextMenu(props.msg.idx, e.clientX, e.clientY);
}
function openProfile(): void {
  getProfile(props.msg.from);
}
/** 跳到被引用的消息：逻辑统一在 chat.ts（带重试与高亮） */
function jumpTo(idx?: number): void {
  if (idx == null) return;
  jumpToMessage(idx);
}

// 右键菜单选择「回应」后，由全局状态触发本消息弹出表情选择器
watch(
  () => chatState.reactTargetIdx,
  (v) => {
    if (v != null && v === props.msg.idx) {
      showPicker.value = true;
      chatState.reactTargetIdx = null;
    }
  }
);
</script>

<template>
  <div v-if="recalled" class="sys-msg">{{ recallTip }}</div>
  <!-- 窗口抖动：跟撤回一样按系统提示行显示，不做成气泡 -->
  <div v-else-if="msg.type === 'shake'" class="sys-msg">{{ shakeTip }}</div>
  <div
    v-else
    ref="rootEl"
    class="msg"
    :class="[self ? 'self' : 'other', { grouped: grouped, 'mention-me': mentionMe }]"
    :data-idx="msg.idx"
    data-msg-row
    @contextmenu.prevent="onCtx"
    @click="onMsgClick"
  >
    <div class="msg-avatar" :style="fx.theme ? fx.theme.effect : ''" @click="!grouped && openProfile()">
      <img v-if="avatarFor(msg.from)" :src="avatarFor(msg.from)!" :alt="msg.from" />
      <span v-else class="avatar-letter" :style="{ background: avatarColor(msg.from) }">{{ initial(msg.from) }}</span>
    </div>

    <div v-if="chatState.selectMode" class="msg-select-check" :class="{ on: isSelected }" @click.stop="toggleSelect(msg.idx)">
      <span v-if="isSelected">✓</span>
    </div>

    <div class="msg-body">
      <div class="meta">
        <span class="meta-text inline-flex min-w-0 items-center gap-1">
          <span v-if="!self" class="cursor-pointer" @click.stop="openProfile">{{ msg.from }}</span>
          <span
            v-if="fx.title"
            class="inline-flex max-w-[140px] items-center truncate rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-4"
            :class="fx.title.effect ? '' : 'bg-primary/12 text-primary'"
            :style="fx.title.effect"
          >{{ fx.title.text || fx.title.name }}</span>
          <span
            v-if="fx.badge"
            class="inline-flex max-w-[140px] items-center truncate rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-4"
            :class="fx.badge.effect ? '' : 'bg-primary/12 text-primary'"
            :style="fx.badge.effect"
          >{{ fx.badge.name }}</span>
          <span>{{ (self ? '' : ' · ') + clock(msg.ts || msg.time) }}</span>
        </span>
      </div>

      <div v-if="msg.reply" class="quote" @click="jumpTo(msg.reply.idx)">
        <div class="quote-from">{{ msg.reply.from === chatState.me ? tr('common.you') : msg.reply.from }}</div>
        <div class="quote-text">{{ quoteText }}</div>
      </div>

      <div
        v-if="msg.type === 'image' && !expired"
        class="bubble image-bubble"
        @click.stop="openImage(msg.content)"
      >
        <img :src="asset(msg.content)" :alt="msg.name || tr('chat.image.alt')" loading="lazy" />
      </div>
      <VideoPlayer
        v-else-if="kind === 'video' && !expired"
        :src="asset(msg.content)"
        :name="msg.name"
        :size="msg.size"
      />
      <AudioPlayer
        v-else-if="kind === 'audio' && !expired"
        :src="asset(msg.content)"
        :name="msg.name || ''"
        :size="msg.size"
      />
      <div v-else-if="msg.type === 'text'" class="bubble">
        <TextContent :text="msg.content" md />
      </div>
      <!-- 文件卡片：点主体打开查看器（文本/Hex，超过 2MB 会在里面提示下载），
           右侧单独的按钮才是直接下载 —— 查看与否不影响原来的下载路径 -->
      <div v-else-if="msg.type === 'file' && !expired" class="file-card">
        <button
          type="button"
          class="file-main"
          :title="tr('chat.file.view')"
          @click.stop="openFileView(msg.content, msg.name, msg.size)"
        >
          <span class="file-badge">{{ fileExt(msg.name) }}</span>
          <span class="file-meta">
            <span class="file-name">{{ msg.name || tr('chat.file.defaultName') }}</span>
            <span class="file-size">{{ fmtSize(msg.size) }}</span>
          </span>
        </button>
        <a
          class="file-dl"
          :href="asset(msg.content)"
          :download="msg.name || ''"
          :title="tr('fileview.download')"
          :aria-label="tr('fileview.download')"
          @click.stop
        >
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15.5 7.5 11H10V4h4v7h2.5L12 15.5zM5 18h14v2H5v-2z" />
          </svg>
        </a>
      </div>
      <div v-else-if="msg.type === 'merge'" class="merge-card" @click.stop="openMerge">
        <div class="merge-label">{{ tr('chat.merge.label') }}</div>
        <div class="merge-title">{{ mergeTitle }}</div>
        <div class="merge-sub">{{ tr('chat.merge.summary', { n: mergeCount }) }}</div>
      </div>
      <div v-else class="expired">
        {{ expiredText }}
        <template v-if="msg.name"> · {{ msg.name }}</template>
      </div>

      <div v-if="msg.reactions && msg.reactions.length" class="reactions">
        <button
          v-for="(r, i) in msg.reactions"
          :key="i"
          type="button"
          class="reaction"
          :class="{ mine: r.users.indexOf(chatState.me) !== -1 }"
          @click="toggleReact(r.emoji)"
        >
          <span>{{ r.emoji }}</span><span class="reaction-count">{{ r.users.length }}</span>
        </button>
      </div>

      <div v-if="showPicker" class="react-picker">
        <button
          v-for="e in QUICK_EMOJIS"
          :key="e"
          type="button"
          class="react-emoji"
          @click="toggleReact(e)"
        >
          {{ e }}
        </button>
      </div>
    </div>
  </div>
</template>
