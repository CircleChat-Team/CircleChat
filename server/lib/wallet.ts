/* ============================================================
 * 用户钱包 + 每日签到
 *
 * - 余额存在 users.balance（整数积分），由 auth 负责读/改。
 * - 签到记录存 checkins(username, day, amount, ts)，username + day 唯一：
 *   同一天重复请求由数据库唯一索引兜底，不依赖前端按钮状态。
 * - 每日额度存 app_config 的 checkin.reward，管理员可改；历史记录保留当时额度。
 * - 「一天」按服务器本地时区计算；部署时可用 TZ 环境变量固定时区。
 * ============================================================ */
import { DatabaseSync } from 'node:sqlite';
import { get as cfgGet, set as cfgSet } from './appconfig';
import { DB_FILE } from './auth';

const DEFAULT_REWARD = 10;
export const MAX_REWARD = 100000;
export const MAX_BALANCE = 1000000000;

let db: DatabaseSync | null = null;

function open(): DatabaseSync {
  if (db) return db;
  db = new DatabaseSync(DB_FILE);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
  } catch {
    /* 旧 SQLite 不支持时忽略 */
  }
  return db;
}

/** 本地日期键 YYYY-MM-DD（签到按服务器时区跨天） */
export function dayKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

/** 当前每日签到额度（管理面板可配） */
export function dailyReward(): number {
  const n = parseInt(cfgGet('checkin.reward'), 10);
  return Number.isInteger(n) && n >= 0 && n <= MAX_REWARD ? n : DEFAULT_REWARD;
}

export function saveDailyReward(n: number): number {
  const v = Math.max(0, Math.min(MAX_REWARD, Math.floor(Number(n) || 0)));
  cfgSet('checkin.reward', String(v));
  return v;
}

export function checkedToday(name: string): boolean {
  if (!name) return false;
  const r = open().prepare('SELECT 1 AS x FROM checkins WHERE username = ? AND day = ?')
    .get(String(name), dayKey());
  return !!r;
}

export interface CheckinRow {
  day: string;
  amount: number;
  ts: number;
}

/** 最近的签到记录（默认 30 条，最多 90 条） */
export function history(name: string, limit: number = 30): CheckinRow[] {
  if (!name) return [];
  const n = Math.min(Math.max(Math.floor(Number(limit) || 30), 1), 90);
  const rows = open()
    .prepare('SELECT day, amount, ts FROM checkins WHERE username = ? ORDER BY ts DESC LIMIT ?')
    .all(String(name), n) as unknown as CheckinRow[];
  return rows.map((r) => ({
    day: String(r.day || ''),
    amount: Number(r.amount) || 0,
    ts: Number(r.ts) || 0
  }));
}

export type CheckinResult =
  | { ok: true; balance: number; amount: number; day: string }
  | { ok: false; error: 'already' | 'not_found' };

/**
 * 签到：插入记录 + 加余额在同一个事务里完成。
 * 先 BEGIN IMMEDIATE 拿写锁，避免两个并发请求都读到「今天还没签到」。
 */
export function checkIn(name: string): CheckinResult {
  const username = String(name || '');
  if (!username) return { ok: false, error: 'not_found' };

  const d = open();
  const day = dayKey();
  const amount = dailyReward();
  const now = Date.now();
  d.exec('BEGIN IMMEDIATE');
  try {
    const user = d.prepare('SELECT COALESCE(balance, 0) AS balance FROM users WHERE name = ?')
      .get(username) as { balance: number } | undefined;
    if (!user) {
      d.exec('ROLLBACK');
      return { ok: false, error: 'not_found' };
    }
    if (d.prepare('SELECT 1 AS x FROM checkins WHERE username = ? AND day = ?').get(username, day)) {
      d.exec('ROLLBACK');
      return { ok: false, error: 'already' };
    }
    d.prepare('INSERT INTO checkins (username, day, amount, ts) VALUES (?, ?, ?, ?)')
      .run(username, day, amount, now);
    const balance = Math.min(MAX_BALANCE, Number(user.balance) + amount);
    d.prepare('UPDATE users SET balance = ?, updated = ? WHERE name = ?')
      .run(balance, now, username);
    d.exec('COMMIT');
    return { ok: true, balance, amount, day };
  } catch (e) {
    try {
      d.exec('ROLLBACK');
    } catch {
      /* 已经回滚 / 事务未开始时忽略 */
    }
    throw e;
  }
}
