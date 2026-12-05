// 商店页入口；HTML 壳在 public/shop.html。
// 用 bootProfilePage 先确认登录态（未登录会跳登录页），再挂载页面。
import { createApp } from 'vue';
import AppShop from './AppShop.vue';
import { bootProfilePage } from './core/chat';
import { initTheme } from './core/theme';
import { i18n } from './i18n';
import './styles/tailwind.css';
import './styles/buttons.css';

initTheme();

bootProfilePage().then((ok) => {
  if (!ok) return;
  createApp(AppShop).use(i18n).mount('#app');
});
