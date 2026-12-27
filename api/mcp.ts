// api/mcp.ts — موصل مخزوني لـ Claude (قراءة فقط)
import { timingSafeEqual, createHash } from 'node:crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const DATABASE_ID = 'ai-studio-05a1a33f-a2cc-41ae-9437-699cc771bde6';

function userRef() {
  const uid = process.env.MCP_USER_UID;
  if (!uid) throw new Error('MCP_USER_UID غير مضبوط');
  const app = getApps()[0] ?? initializeApp({
    credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}')),
  });
  return getFirestore(app, DATABASE_ID).collection('users').doc(uid);
}

function authorized(header: unknown): boolean {
  const token = process.env.MCP_TOKEN || '';
  if (token.length < 32) return false; // مفتاح قصير أو مفقود = الخدمة مغلقة
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(String(header || '')), hash(`Bearer ${token}`));
}

const toDate = (v: any): Date | null => {
  if (!v) return null;
  const d = typeof v.toDate === 'function' ? v.toDate() : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const day = (v: any) =>
  toDate(v)?.toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis' }) ?? null;
const time = (v: any) => toDate(v)?.getTime() ?? 0;
const round = (n: any) => Math.round((Number(n) || 0) * 1000) / 1000;
const matches = (name: any, q?: string) =>
  !q || String(name || '').toLowerCase().includes(q.trim().toLowerCase());

async function getSuppliers({ name }: { name?: string }) {
  const ref = userRef();
  const [suppliers, txs, settings] = await Promise.all([
    ref.collection('suppliers').get(),
    ref.collection('supplierTransactions').get(),
    ref.collection('settings').doc('config').get(),
  ]);
  const all = txs.docs.map((d) => d.data());

  // بداية الدورة الحالية: آخر تصفية أو آخر أرشفة
  const clearTime = all.reduce(
    (max, t) => (t.archived === true ? Math.max(max, time(t.archivedAt)) : max),
    time(settings.data()?.lastSuppliersClearDate),
  );
  const active = all.filter(
    (t) =>
      t.archived !== true &&
      (!clearTime || Math.max(time(t.date), time(t.createdAt), time(t.updatedAt)) >= clearTime),
  );

  const list = suppliers.docs
    .filter((d) => matches(d.data().name, name))
    .map((d) => {
      const mine = active.filter((t) => t.supplierId === d.id);
      return {
        name: d.data().name,
        purchasesThisCycle: round(mine.reduce((s, t) => s + (Number(t.amount) || 0), 0)),
        transactionCount: mine.length,
        // التفاصيل فقط عند السؤال عن مورد معين
        ...(name && {
          transactions: mine
            .sort((a, b) => time(b.date) - time(a.date))
            .map((t) => ({ date: day(t.date), amount: round(t.amount), note: t.note, withInvoice: t.withInvoice })),
        }),
      };
    })
    .sort((a, b) => b.purchasesThisCycle - a.purchasesThisCycle);

  return { currency: 'TND', cycleStart: clearTime ? day(clearTime) : null, suppliers: list };
}

async function inventoryReports(count: number) {
  const snap = await userRef().collection('reports').orderBy('date', 'desc').limit(30).get();
  return snap.docs.map((d) => d.data()).filter((r) => r.type === 'inventory').slice(0, count);
}

async function getReports({ count = 2 }: { count?: number }) {
  const reports = await inventoryReports(Math.min(Math.max(Number(count) || 2, 1), 12));
  return {
    currency: 'TND',
    note: 'netProfit = totalProfit - totalExpenses. قيمة التالف غير مطروحة منه.',
    reports: reports.map((r) => ({
      date: day(r.date),
      totalRevenue: r.totalRevenue,
      totalProfit: r.totalProfit,
      totalExpenses: r.totalExpenses,
      netProfit: r.netProfit,
      totalDamageLoss: r.totalDamageLoss,
      remainingStockValue: r.totalRemainingValue,
      surplusValueUnverified: r.surplusValueUnverified,
      itemCount: r.items?.length ?? 0,
    })),
  };
}

async function getReportItems({ name, view = 'top_sold' }: { name?: string; view?: string }) {
  const [report] = await inventoryReports(1);
  if (!report) return { message: 'لا يوجد تقرير جرد' };
  let items: any[] = (report.items || []).filter((i: any) => matches(i.productName, name));
  if (view === 'not_sold') {
    items = items
      .filter((i) => i.salesCalculated === 0 && i.quantityAfter > 0)
      .sort((a, b) => b.remainingValue - a.remainingValue);
  } else if (view === 'top_profit') {
    items.sort((a, b) => b.profit - a.profit);
  } else {
    items.sort((a, b) => b.salesCalculated - a.salesCalculated);
  }
  return {
    date: day(report.date),
    matching: items.length,
    items: items.slice(0, 30).map((i) => ({
      name: i.productName,
      before: i.quantityBefore,
      counted: i.quantityAfter,
      sold: i.salesCalculated,
      profit: i.profit,
      remainingValue: i.remainingValue,
    })),
  };
}

const readOnly = { readOnlyHint: true };
const TOOLS = [
  {
    name: 'get_suppliers',
    description: 'مشتريات الموردين في الدورة الحالية. مرّر name لرؤية عمليات مورد معين. هذه مشتريات وليست ديوناً.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } } },
    annotations: readOnly,
    run: getSuppliers,
  },
  {
    name: 'get_inventory_reports',
    description: 'ملخص آخر تقارير الجرد للمقارنة (الأحدث أولاً).',
    inputSchema: { type: 'object', properties: { count: { type: 'integer', minimum: 1, maximum: 12 } } },
    annotations: readOnly,
    run: getReports,
  },
  {
    name: 'get_report_items',
    description: 'أصناف آخر جرد: الأكثر مبيعاً أو الأكثر ربحاً أو الراكدة، أو البحث باسم صنف. يعرض 30 على الأكثر.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' }, view: { type: 'string', enum: ['top_sold', 'top_profit', 'not_sold'] } },
    },
    annotations: readOnly,
    run: getReportItems,
  },
];

export default async function handler(req: any, res: any) {
  if (!authorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method !== 'POST') return res.status(405).end();

  const { id, method, params } = req.body || {};
  if (id === undefined) return res.status(202).end(); // إشعارات بلا رد

  const reply = (result: unknown) => res.status(200).json({ jsonrpc: '2.0', id, result });
  const fail = (code: number, message: string) =>
    res.status(200).json({ jsonrpc: '2.0', id, error: { code, message } });

  if (method === 'initialize') {
    return reply({
      protocolVersion: params?.protocolVersion || '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'makhzouni', version: '1.0.0' },
    });
  }
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({ tools: TOOLS.map(({ run, ...tool }) => tool) });
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === params?.name);
    if (!tool) return fail(-32602, 'أداة غير معروفة');
    try {
      const data = await tool.run(params.arguments || {});
      return reply({ content: [{ type: 'text', text: JSON.stringify(data) }] });
    } catch (error) {
      console.error(error);
      return reply({ isError: true, content: [{ type: 'text', text: 'تعذر جلب البيانات. راجع سجلات Vercel.' }] });
    }
  }
  return fail(-32601, 'Method not found');
}
