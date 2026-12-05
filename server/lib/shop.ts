/* ============================================================
 * 积分商店配置
 *
 * 目前只做「展示」：商店名称、标题样式、预设商品（名称 / 价格 / 描述 / 卡片 CSS）。
 * 商品本身不执行购买/扣款；后续接入购买时再复用 wallet 的余额能力。
 *
 * 配置存 app_config：
 *   shop.name / shop.style / shop.products(JSON)
 * 未配置或数据损坏时回退到 DEFAULTS，保证商店页永远能打开。
 * ============================================================ */
import { get, set } from './appconfig';

export interface ShopProduct {
  id: string;
  name: string;
  /** 整数积分 */
  price: number;
  desc: string;
  /** 内联 CSS 声明（如 background:...;color:...） */
  css: string;
}

export interface ShopConfig {
  name: string;
  /** 商店标题/横幅的内联 CSS 声明 */
  style: string;
  products: ShopProduct[];
}

const DEFAULTS: ShopConfig = {
  name: '积分商店',
  style: 'background:linear-gradient(135deg,#07c160,#0a8f4a);color:#fff;',
  products: [
    {
      id: 'badge',
      name: '专属徽章',
      price: 100,
      desc: '个人资料页展示限定徽章',
      css: 'background:linear-gradient(135deg,#f6d365,#fda085);color:#5a3a00;'
    },
    {
      id: 'theme',
      name: '主题皮肤',
      price: 300,
      desc: '解锁一套限定主题配色',
      css: 'background:linear-gradient(135deg,#a18cd1,#fbc2eb);color:#3b2350;'
    },
    {
      id: 'title',
      name: '自定义头衔',
      price: 500,
      desc: '在聊天中展示自定义头衔',
      css: 'background:linear-gradient(135deg,#84fab0,#8fd3f4);color:#0b3a4a;'
    },
    {
      id: 'pin',
      name: '置顶留言',
      price: 800,
      desc: '在群内置顶一条留言',
      css: 'background:linear-gradient(135deg,#fccb90,#d57eeb);color:#3d1b4a;'
    }
  ]
};

export const MAX_PRODUCTS = 12;
export const MAX_PRICE = 1000000000;
export const MAX_CSS = 4096;
export const MAX_NAME = 40;
export const MAX_DESC = 120;

/** 深拷贝默认配置，避免调用方改到常量 */
export function defaults(): ShopConfig {
  return JSON.parse(JSON.stringify(DEFAULTS)) as ShopConfig;
}

/**
 * 校验并规范化商品数组；非法返回 null。
 * 目前后台只编辑预设商品，但仍允许 1..MAX_PRODUCTS 个，id 必须唯一。
 */
export function sanitizeProducts(input: unknown): ShopProduct[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_PRODUCTS) return null;
  const out: ShopProduct[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Record<string, unknown>;
    const id = String(p.id || '').trim();
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id) || seen.has(id)) return null;
    seen.add(id);
    const name = String(p.name || '').trim().slice(0, MAX_NAME);
    if (!name) return null;
    const price = Number(p.price);
    if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE) return null;
    const desc = String(p.desc || '').trim().slice(0, MAX_DESC);
    const css = String(p.css || '').slice(0, MAX_CSS);
    out.push({ id, name, price, desc, css });
  }
  return out;
}

/** 读取商店配置；任何异常都回退默认值 */
export function readShop(): ShopConfig {
  const d = defaults();
  const name = get('shop.name').trim().slice(0, MAX_NAME);
  const style = get('shop.style').slice(0, MAX_CSS);
  let products = d.products;
  const raw = get('shop.products');
  if (raw) {
    try {
      const parsed = sanitizeProducts(JSON.parse(raw));
      if (parsed) products = parsed;
    } catch {
      /* 数据损坏，使用默认 */
    }
  }
  return {
    name: name || d.name,
    style: style || d.style,
    products
  };
}

export function saveShop(c: ShopConfig): void {
  set('shop.name', String(c.name || '').trim().slice(0, MAX_NAME));
  set('shop.style', String(c.style || '').slice(0, MAX_CSS));
  set('shop.products', JSON.stringify(c.products));
}

/** 清空配置，下次读取回到默认预设 */
export function resetShop(): void {
  set('shop.name', '');
  set('shop.style', '');
  set('shop.products', '');
}
