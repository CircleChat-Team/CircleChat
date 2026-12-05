/* ============================================================
 * 积分商店
 *
 * - 配置存 app_config：shop.name / shop.style / shop.products(JSON)
 * - 商品字段：id / name / price / desc / css（卡片样式）/ type（效果类型）/ effect（生效 CSS）
 * - 购买记录存 user_items：购买时把商品快照写进去，后台改价/删商品不影响已购效果
 * - 扣款 + 写入 + 自动使用在同一个 BEGIN IMMEDIATE 事务里完成
 * - 同一用户同一 type 只保留一个 equipped=1，由部分唯一索引兜底
 *
 * type：
 *   badge  徽章     —— 昵称旁展示商品名
 *   title  头衔     —— 昵称旁展示自定义文本
 *   theme  主题     —— 头像 / 资料卡应用 effect
 *   pin    置顶留言 —— 资料卡展示自定义文本
 * ============================================================ */
import { DatabaseSync } from 'node:sqlite';
import { get, set } from './appconfig';
import { DB_FILE } from './auth';

export const PRODUCT_TYPES = ['badge', 'title', 'theme', 'pin'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export interface ShopProduct {
  id: string;
  name: string;
  /** 整数积分 */
  price: number;
  desc: string;
  /** 商品卡片的展示样式（内联 CSS 声明） */
  css: string;
  /** 购买后生效的效果类型 */
  type: ProductType;
  /** 生效样式（内联 CSS 声明）：徽章 / 头衔 / 头像框 / 置顶留言 */
  effect: string;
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
      desc: '在聊天和资料卡展示限定徽章',
      css: 'background:linear-gradient(135deg,#f6d365,#fda085);color:#5a3a00;',
      type: 'badge',
      effect: 'background:linear-gradient(135deg,#f6d365,#fda085);color:#5a3a00;'
    },
    {
      id: 'theme',
      name: '主题皮肤',
      price: 300,
      desc: '给头像和资料卡套上限定主题光效',
      css: 'background:linear-gradient(135deg,#a18cd1,#fbc2eb);color:#3b2350;',
      type: 'theme',
      effect: 'box-shadow:0 0 0 2px #a18cd1,0 0 14px rgba(161,140,209,.65);'
    },
    {
      id: 'title',
      name: '自定义头衔',
      price: 500,
      desc: '在聊天中展示自定义头衔',
      css: 'background:linear-gradient(135deg,#84fab0,#8fd3f4);color:#0b3a4a;',
      type: 'title',
      effect: 'background:linear-gradient(135deg,#84fab0,#8fd3f4);color:#0b3a4a;'
    },
    {
      id: 'pin',
      name: '置顶留言',
      price: 800,
      desc: '在个人主页置顶一条留言',
      css: 'background:linear-gradient(135deg,#fccb90,#d57eeb);color:#3d1b4a;',
      type: 'pin',
      effect: 'background:linear-gradient(135deg,#fccb90,#d57eeb);color:#3d1b4a;'
    }
  ]
};

export const MAX_PRODUCTS = 12;
export const MAX_PRICE = 1000000000;
export const MAX_CSS = 4096;
export const MAX_NAME = 40;
export const MAX_DESC = 120;
export const MAX_TITLE_TEXT = 30;
export const MAX_PIN_TEXT = 80;

/** 深拷贝默认配置，避免调用方改到常量 */
export function defaults(): ShopConfig {
  return JSON.parse(JSON.stringify(DEFAULTS)) as ShopConfig;
}

export function isProductType(v: unknown): v is ProductType {
  return (PRODUCT_TYPES as readonly string[]).indexOf(String(v || '')) !== -1;
}

/** 兼容旧配置：没有 type 时按 id 推断，没有 effect 时退回 css */
function typeFor(input: unknown, id: string): ProductType {
  if (isProductType(input)) return input;
  const byId: Record<string, ProductType> = {
    badge: 'badge',
    theme: 'theme',
    title: 'title',
    pin: 'pin'
  };
  return byId[id] || 'badge';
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
    const effect = String(p.effect != null ? p.effect : css).slice(0, MAX_CSS);
    out.push({ id, name, price, desc, css, type: typeFor(p.type, id), effect });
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

// ---------- 购买记录 ----------

let db: DatabaseSync | null = null;

function open(): DatabaseSync {
  if (db) return db;
  db = new DatabaseSync(DB_FILE);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
  } catch {
    /* 旧 SQLite 不支持时忽略 */
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_items (
      username   TEXT NOT NULL,
      product_id TEXT NOT NULL,
      type       TEXT NOT NULL,
      name       TEXT NOT NULL,
      effect     TEXT NOT NULL DEFAULT '',
      text       TEXT NOT NULL DEFAULT '',
      price      INTEGER NOT NULL DEFAULT 0,
      ts         INTEGER NOT NULL,
      equipped   INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (username, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_items_user ON user_items(username, type);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_items_equipped
      ON user_items(username, type) WHERE equipped = 1;
  `);
  return db;
}

interface ItemRow {
  username?: string;
  product_id: string;
  type: string;
  name: string;
  effect: string;
  text: string;
  price: number;
  ts: number;
  equipped: number;
}

export interface UserItem {
  id: string;
  type: ProductType;
  name: string;
  effect: string;
  text: string;
  price: number;
  ts: number;
  equipped: boolean;
}

export type UserEffects = Partial<Record<ProductType, UserItem>>;

function rowToItem(r: ItemRow): UserItem {
  return {
    id: String(r.product_id || ''),
    type: isProductType(r.type) ? r.type : 'badge',
    name: String(r.name || ''),
    effect: String(r.effect || ''),
    text: String(r.text || ''),
    price: Number(r.price) || 0,
    ts: Number(r.ts) || 0,
    equipped: !!r.equipped
  };
}

const ITEM_COLUMNS = 'product_id, type, name, effect, text, price, ts, equipped';

/** 当前用户已购买的商品（按购买时间倒序） */
export function userItems(username: string): UserItem[] {
  if (!username) return [];
  const rows = open()
    .prepare(`SELECT ${ITEM_COLUMNS} FROM user_items WHERE username = ? ORDER BY ts DESC`)
    .all(String(username)) as unknown as ItemRow[];
  return rows.map(rowToItem);
}

/** 当前用户已使用的效果（每个 type 最多一个） */
export function equipped(username: string): UserEffects {
  if (!username) return {};
  const rows = open()
    .prepare(`SELECT ${ITEM_COLUMNS} FROM user_items WHERE username = ? AND equipped = 1`)
    .all(String(username)) as unknown as ItemRow[];
  const out: UserEffects = {};
  for (const r of rows) {
    const item = rowToItem(r);
    out[item.type] = item;
  }
  return out;
}

/** 所有用户已使用的效果（/api/users 一次查完，避免 N 次查询） */
export function equippedAll(): Record<string, UserEffects> {
  const rows = open()
    .prepare(`SELECT username, ${ITEM_COLUMNS} FROM user_items WHERE equipped = 1`)
    .all() as unknown as ItemRow[];
  const out: Record<string, UserEffects> = {};
  for (const r of rows) {
    const name = String(r.username || '');
    if (!name) continue;
    const item = rowToItem(r);
    if (!out[name]) out[name] = {};
    out[name][item.type] = item;
  }
  return out;
}

export type ShopError = 'bad_product' | 'user_not_found' | 'not_enough' | 'already' | 'not_owned' | 'bad_type';

export type BuyResult =
  | { ok: true; balance: number; item: UserItem; equipped: UserEffects }
  | { ok: false; error: ShopError };

/**
 * 购买商品：校验余额 → 扣款 → 记录拥有 → 自动使用，全部在一个事务里。
 * 同一商品不能重复购买；价格以购买时的商品配置为准（快照进 user_items）。
 */
export function buy(username: string, productId: string): BuyResult {
  const name = String(username || '');
  if (!name) return { ok: false, error: 'user_not_found' };
  const id = String(productId || '').trim();
  const product = readShop().products.find((p) => p.id === id);
  if (!product) return { ok: false, error: 'bad_product' };

  const d = open();
  const now = Date.now();
  d.exec('BEGIN IMMEDIATE');
  try {
    const u = d.prepare('SELECT COALESCE(balance, 0) AS balance FROM users WHERE name = ?')
      .get(name) as { balance: number } | undefined;
    if (!u) {
      d.exec('ROLLBACK');
      return { ok: false, error: 'user_not_found' };
    }
    if (d.prepare('SELECT 1 AS x FROM user_items WHERE username = ? AND product_id = ?').get(name, id)) {
      d.exec('ROLLBACK');
      return { ok: false, error: 'already' };
    }
    const balance = Number(u.balance) || 0;
    if (balance < product.price) {
      d.exec('ROLLBACK');
      return { ok: false, error: 'not_enough' };
    }

    const left = balance - product.price;
    d.prepare('UPDATE users SET balance = ?, updated = ? WHERE name = ?').run(left, now, name);
    // 自动使用：先把同类型旧效果卸下，再写入新商品
    d.prepare('UPDATE user_items SET equipped = 0 WHERE username = ? AND type = ?').run(name, product.type);
    const text = product.type === 'title' ? product.name.slice(0, MAX_TITLE_TEXT) : '';
    d.prepare(
      'INSERT INTO user_items (username, product_id, type, name, effect, text, price, ts, equipped) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    ).run(name, product.id, product.type, product.name, product.effect, text, product.price, now);
    d.exec('COMMIT');

    const item = userItems(name).find((x) => x.id === product.id);
    return {
      ok: true,
      balance: left,
      item: item || {
        id: product.id,
        type: product.type,
        name: product.name,
        effect: product.effect,
        text,
        price: product.price,
        ts: now,
        equipped: true
      },
      equipped: equipped(name)
    };
  } catch (e) {
    try {
      d.exec('ROLLBACK');
    } catch {
      /* 已经回滚 / 事务未开始时忽略 */
    }
    throw e;
  }
}

export type EquipResult =
  | { ok: true; item: UserItem; equipped: UserEffects }
  | { ok: false; error: ShopError };

/**
 * 使用已购买的商品。title / pin 可同时更新展示文本；
 * 文本为空时保留原文本，仍为空则回退商品名。
 */
export function equip(username: string, productId: string, textInput?: string): EquipResult {
  const name = String(username || '');
  if (!name) return { ok: false, error: 'user_not_found' };
  const id = String(productId || '').trim();
  const row = open()
    .prepare(`SELECT ${ITEM_COLUMNS} FROM user_items WHERE username = ? AND product_id = ?`)
    .get(name, id) as ItemRow | undefined;
  if (!row) return { ok: false, error: 'not_owned' };

  const item = rowToItem(row);
  let text = item.text;
  if (item.type === 'title' || item.type === 'pin') {
    const max = item.type === 'title' ? MAX_TITLE_TEXT : MAX_PIN_TEXT;
    const next = String(textInput == null ? '' : textInput).replace(/\s+/g, ' ').trim().slice(0, max);
    if (next) text = next;
    if (!text) text = item.name.slice(0, max);
  }

  const d = open();
  d.exec('BEGIN IMMEDIATE');
  try {
    d.prepare('UPDATE user_items SET equipped = 0 WHERE username = ? AND type = ?').run(name, item.type);
    d.prepare('UPDATE user_items SET equipped = 1, text = ? WHERE username = ? AND product_id = ?')
      .run(text, name, id);
    d.exec('COMMIT');
    const updated = userItems(name).find((x) => x.id === id);
    return {
      ok: true,
      item: updated || { ...item, text, equipped: true },
      equipped: equipped(name)
    };
  } catch (e) {
    try {
      d.exec('ROLLBACK');
    } catch {
      /* 忽略 */
    }
    throw e;
  }
}

export type UnequipResult =
  | { ok: true; equipped: UserEffects }
  | { ok: false; error: ShopError };

/** 取消使用某个类型的效果（商品仍保留在「已拥有」里） */
export function unequip(username: string, type: string): UnequipResult {
  const name = String(username || '');
  if (!name) return { ok: false, error: 'user_not_found' };
  if (!isProductType(type)) return { ok: false, error: 'bad_type' };
  open().prepare('UPDATE user_items SET equipped = 0 WHERE username = ? AND type = ?').run(name, type);
  return { ok: true, equipped: equipped(name) };
}
