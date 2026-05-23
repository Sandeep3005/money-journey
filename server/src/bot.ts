/**
 * server/src/bot.ts — Money Journey Telegram Bot
 *
 * Conversational flow:
 *   hi / list        → numbered list of all SIP investments with ✓/☐ status
 *   done <n> [month] → mark investment at position n as done for that month
 *   undo <n> [month] → reverse a marking
 *   help             → command reference
 *
 * Security: only the Telegram user ID in TELEGRAM_USER_ID env var can interact.
 * Architecture: long polling — no public URL, no webhooks, works on any home network.
 * Integration: started from server/src/index.ts after DB migrations run.
 * DB access: direct better-sqlite3 (no HTTP) — same DB as the Express server.
 */
import { Telegraf } from 'telegraf';
import db from './db/index.js';
import { ORDERED_LIST_QUERY, currentMonth } from './routes/tracker.js';
import type { OrderedComponent } from './routes/tracker.js';

// ── Month parsing ─────────────────────────────────────────────────────────────

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

/**
 * Parses an optional month token from a bot message.
 * Returns 'YYYY-MM' string or an error object.
 *
 * Accepts: aug, AUG, -aug, -AUG, august, AUGUST, -august
 * Falls back to the message's own timestamp month when token is absent.
 */
function parseMonth(token: string | undefined, messageDate: Date): { month: string } | { error: string } {
  if (!token) {
    return { month: messageDate.toISOString().slice(0, 7) };
  }

  // Strip leading dash
  const clean = token.replace(/^-/, '').toLowerCase();
  const num = MONTH_MAP[clean];

  if (!num) {
    return { error: `Invalid month: "${token}"` };
  }

  // Use current year; if the resulting month is in the future, use previous year
  const now = new Date();
  let year = now.getFullYear();
  const candidateMonth = parseInt(num, 10);
  const currentMonthNum = now.getMonth() + 1; // 1-based

  if (candidateMonth > currentMonthNum) {
    year -= 1;
  }

  return { month: `${year}-${num}` };
}

// ── List builder ──────────────────────────────────────────────────────────────

interface ListItem extends OrderedComponent {
  position: number;
  done: boolean;
}

function buildList(month: string): ListItem[] {
  const components = db.prepare(ORDERED_LIST_QUERY).all() as OrderedComponent[];
  return components.map((c, i) => {
    const record = db.prepare(
      'SELECT 1 FROM sip_records WHERE component_id = ? AND month = ?'
    ).get(c.id, month);
    return { ...c, position: i + 1, done: !!record };
  });
}

function formatList(items: ListItem[], month: string): string {
  const label = monthLabel(month);
  const lines = items.map(item => {
    const status = item.done ? '✅' : '☐';
    const sip = `₹${item.monthly_sip.toLocaleString('en-IN')}`;
    return `${item.position}. ${status} ${item.instrument_name} — ${item.contributor_name} — ${sip} [${item.journey_name}]`;
  });

  const pendingCount = items.filter(i => !i.done).length;
  const summary = pendingCount === 0
    ? '🎉 All investments done for this month!'
    : `${pendingCount} pending`;

  return [
    `📋 *${label} — Investment Status*`,
    '',
    ...lines,
    '',
    summary,
    '',
    'Reply: `done <number> [month]` or `undo <number> [month]`',
    'e.g. `done 2`  or  `done 2 aug`  or  `done 2-aug`',
  ].join('\n');
}

function monthLabel(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1, 1);
  return date.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

// ── DB helpers ────────────────────────────────────────────────────────────────

function logMessage(opts: {
  raw_text: string;
  status: 'processed' | 'failed';
  reason?: string;
  component_id?: number;
  month?: string;
  action?: 'mark' | 'undo';
}) {
  db.prepare(`
    INSERT INTO telegram_messages (raw_text, status, reason, component_id, month, action)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    opts.raw_text,
    opts.status,
    opts.reason ?? null,
    opts.component_id ?? null,
    opts.month ?? null,
    opts.action ?? null,
  );
}

// ── Bot startup ───────────────────────────────────────────────────────────────

export function startBot(): void {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const allowedUserId = process.env.TELEGRAM_USER_ID;

  if (!token || !allowedUserId) {
    console.log('[bot] TELEGRAM_BOT_TOKEN or TELEGRAM_USER_ID not set — bot disabled.');
    return;
  }

  const bot = new Telegraf(token);

  // ── Auth guard ──────────────────────────────────────────────────────────────
  bot.use((ctx, next) => {
    const senderId = ctx.from?.id?.toString();
    if (senderId !== allowedUserId) {
      // Silently ignore messages from unknown users
      return;
    }
    return next();
  });

  // ── /start & help ───────────────────────────────────────────────────────────
  const helpText = [
    '💰 *Money Journey Bot*',
    '',
    '*Commands:*',
    '• `hi` or `list` — show all investments with status',
    '• `done <n> [month]` — mark investment as done',
    '• `undo <n> [month]` — reverse a marking',
    '• `help` — this message',
    '',
    '*Month format (optional):*',
    '`aug`, `AUG`, `-aug`, `august` — all accepted',
    'No month = current month (from message timestamp)',
    '',
    '*Examples:*',
    '`done 3` — mark #3 done for current month',
    '`done 3 aug` — mark #3 done for August',
    '`undo 2` — unmark #2 for current month',
  ].join('\n');

  bot.command('start', ctx => ctx.replyWithMarkdown(helpText));

  // ── Message handler ─────────────────────────────────────────────────────────
  bot.on('text', ctx => {
    const raw = ctx.message.text.trim();
    const lower = raw.toLowerCase();
    const messageDate = new Date(ctx.message.date * 1000); // Telegram uses Unix seconds

    // hi / list
    if (lower === 'hi' || lower === 'list') {
      const month = currentMonth();
      const items = buildList(month);
      ctx.replyWithMarkdown(formatList(items, month));
      return;
    }

    // help
    if (lower === 'help') {
      ctx.replyWithMarkdown(helpText);
      return;
    }

    // done <n> [month] / undo <n> [month]
    const match = lower.match(/^(done|undo)\s+(\d+)(?:\s+(.+))?$/);
    if (match) {
      const action = match[1] as 'done' | 'undo';
      const position = parseInt(match[2], 10);
      const monthToken = match[3]?.trim();

      // Parse month
      const monthResult = parseMonth(monthToken, messageDate);
      if ('error' in monthResult) {
        logMessage({ raw_text: raw, status: 'failed', reason: monthResult.error });
        ctx.reply(`❌ ${monthResult.error}\n\nType help for usage.`);
        return;
      }
      const month = monthResult.month;

      // Get ordered list and find component at position
      const items = buildList(month);
      const item = items.find(i => i.position === position);

      if (!item) {
        const reason = `No investment at position ${position} (list has ${items.length} items)`;
        logMessage({ raw_text: raw, status: 'failed', reason });
        ctx.reply(`❌ ${reason}\n\nSend \`hi\` to see the list.`);
        return;
      }

      const dbAction = action === 'done' ? 'mark' : 'undo';

      if (action === 'done') {
        db.prepare(
          'INSERT OR IGNORE INTO sip_records (component_id, month) VALUES (?, ?)'
        ).run(item.id, month);
      } else {
        db.prepare(
          'DELETE FROM sip_records WHERE component_id = ? AND month = ?'
        ).run(item.id, month);
      }

      logMessage({
        raw_text: raw,
        status: 'processed',
        component_id: item.id,
        month,
        action: dbAction,
      });

      // Build reply
      const label = monthLabel(month);
      const verb = action === 'done' ? 'marked as done' : 'unmarked';
      const emoji = action === 'done' ? '✅' : '↩️';

      // Show updated list after action
      const updatedItems = buildList(month);
      const pendingItems = updatedItems.filter(i => !i.done);
      const pendingStr = pendingItems.length === 0
        ? '🎉 All done for this month!'
        : `Still pending: ${pendingItems.map(i => `#${i.position} ${i.instrument_name}`).join(', ')}`;

      ctx.reply(
        `${emoji} *${item.instrument_name}* (${item.contributor_name}) ${verb} for ${label}.\n\n${pendingStr}`,
        { parse_mode: 'Markdown' }
      );
      return;
    }

    // Unknown message
    const reason = 'Unrecognised command';
    logMessage({ raw_text: raw, status: 'failed', reason });
    ctx.reply(`❓ I didn't understand that.\n\nType \`help\` for commands.`);
  });

  // Start long polling
  bot.launch()
    .then(() => console.log('[bot] Telegram bot started (long polling)'))
    .catch(err => console.error('[bot] Failed to start:', err));

  // Graceful shutdown
  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
}
