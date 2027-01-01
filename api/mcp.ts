// api/mcp.ts — موصل مخزوني لـ Claude
// الكتابة مقفلة إلا إذا كان MCP_ENABLE_WRITE=true
import { timingSafeEqual, createHash } from 'node:crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

class UserError extends Error {}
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

// ───────── المنتجات والفئات ─────────
const clean = (n: any) => {
  const v = Math.round((Number(n) || 0) * 10000) / 10000;
  return Math.abs(v) < 0.00001 ? 0 : v;
};
const groupKey = (p: any) => String(p.barcode || p.name || '').trim().toLowerCase();

async function allProducts(): Promise<any[]> {
  const snap = await userRef().collection('products').get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((p: any) => !p.isDraft);
}

// قراءة المنتجات المطلوبة فقط بمعرّفاتها
async function productsById(ids: unknown[]): Promise<Map<string, any>> {
  const valid = [...new Set(ids)].filter((id): id is string => typeof id === 'string' && !!id && !id.includes('/'));
  if (!valid.length) return new Map();
  const ref = userRef();
  const docs = await ref.firestore.getAll(...valid.map((id) => ref.collection('products').doc(id)));
  return new Map(
    docs.filter((d) => d.exists && !d.data()?.isDraft).map((d) => [d.id, { ...d.data(), id: d.id }]),
  );
}

// ذاكرة مؤقتة للبحث فقط. الكتابة تقرأ دائماً من القاعدة مباشرة
const CACHE_MS = 2 * 60 * 1000;
let productCache: { at: number; list: any[] } | null = null;
async function cachedProducts(): Promise<any[]> {
  if (!productCache || Date.now() - productCache.at > CACHE_MS) {
    productCache = { at: Date.now(), list: await allProducts() };
  }
  return productCache.list;
}

async function searchProducts({ query, queries, lowStock }: { query?: string; queries?: string[]; lowStock?: boolean }) {
  const products = await cachedProducts();
  const find = (text: unknown, limit: number) => {
    const q = String(text || '').trim().toLowerCase();
    let list = products.filter(
      (p) =>
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        p.barcode === q || p.barcode2 === q ||
        String(p.category || '').toLowerCase().includes(q),
    );
    if (lowStock) list = list.filter((p) => clean(p.quantity) <= (p.minQuantity ?? 0));
    return {
      matching: list.length,
      products: list.slice(0, limit).map((p) => ({
        productId: p.id, name: p.name, barcode: p.barcode, category: p.category,
        quantity: clean(p.quantity), minQuantity: p.minQuantity, piecesPerBox: p.piecesPerBox,
        purchasePrice: p.purchasePrice, boxPurchasePrice: p.boxPurchasePrice ?? null,
        sellingPrice: p.sellingPrice,
      })),
    };
  };
  const many = (Array.isArray(queries) ? queries : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 50);
  if (many.length) return { results: many.map((q) => ({ query: q, ...find(q, 10) })) };
  return find(query, 50);
}

// نفس قواعد صفحة "تحليل الفئات والسلع"
async function categoryAnalysis({ category, type }: { category?: string; type?: string }) {
  const groups: Record<string, any[]> = {};
  for (const p of await allProducts()) {
    if (!((p.quantity ?? 0) > 0)) continue;
    const cat = p.category?.trim() || 'أخرى';
    const qty = Math.max(0, p.quantity ?? 0);
    const cost = Math.max(0, p.purchasePrice ?? 0);
    const profit = Math.max(0, Math.max(0, p.sellingPrice ?? 0) - cost);
    (groups[cat] ||= []).push({
      name: p.name, qty, marginPct: cost > 0 ? (profit / cost) * 100 : 0,
      capital: qty * cost, expectedProfit: qty * profit,
    });
  }
  const items: any[] = [];
  const categories = Object.entries(groups).map(([name, list]) => {
    const sum = (k: string) => list.reduce((s, i) => s + i[k], 0);
    const avgMargin = sum('marginPct') / list.length;
    const avgCapital = sum('capital') / list.length;
    const avgProfit = sum('expectedProfit') / list.length;
    for (const i of list) {
      const basic = i.marginPct <= 8.5;
      let kind = 'سلعة متوازنة';
      if (i.marginPct >= avgMargin * 0.95 && (i.expectedProfit >= avgProfit || i.capital >= avgCapital)) kind = 'سلعة ذهبية';
      else if (i.marginPct >= Math.max(22, avgMargin * 1.3) && i.qty <= 8) kind = 'فرصة مدفونة';
      else if ((basic || i.marginPct < avgMargin * 0.75) && i.qty >= 15) kind = 'محرك سيولة';
      else if (i.marginPct < avgMargin * 0.6 && !basic && i.capital > avgCapital * 0.8) kind = 'تحتاج مراجعة';
      items.push({ ...i, category: name, type: kind });
    }
    const capital = sum('capital');
    const expected = sum('expectedProfit');
    return {
      name, items: list.length, pieces: round(sum('qty')), capital: round(capital),
      expectedProfit: round(expected), marginPct: round(avgMargin), // متوسط هوامش الأصناف، كما في التطبيق
    };
  }).sort((a, b) => b.capital - a.capital);

  const counts: Record<string, number> = {};
  for (const i of items) counts[i.type] = (counts[i.type] || 0) + 1;
  const selected = items
    .filter((i) => matches(i.category, category) && (!type || i.type === type))
    .sort((a, b) => b.expectedProfit - a.expectedProfit);
  return {
    currency: 'TND', categories, typeCounts: counts, matching: selected.length,
    items: selected.slice(0, 30).map((i) => ({ ...i, marginPct: round(i.marginPct), capital: round(i.capital), expectedProfit: round(i.expectedProfit) })),
  };
}

// ───────── تاريخ صنف والدورات المؤرشفة ─────────
async function itemHistory({ name }: { name: string }) {
  if (!String(name || '').trim()) return { message: 'اذكر اسم الصنف' };
  const reports = (await inventoryReports(30)).reverse(); // الأقدم أولاً
  const history: Record<string, any[]> = {};
  reports.forEach((r, i) => {
    const days = i ? Math.round((time(r.date) - time(reports[i - 1].date)) / 86400000) : 0;
    for (const item of r.items || []) {
      if (!matches(item.productName, name)) continue;
      (history[item.productName] ||= []).push({
        date: day(r.date), days: days || null, sold: item.salesCalculated,
        soldPerDay: days > 0 ? round(item.salesCalculated / days) : null,
        profit: item.profit, counted: item.quantityAfter,
      });
    }
  });
  const names = Object.keys(history);
  return { matching: names.length, items: names.slice(0, 10).map((n) => ({ name: n, history: history[n] })) };
}

async function archivedCycles({ supplierName }: { supplierName?: string }) {
  const ref = userRef();
  const [suppliers, txs] = await Promise.all([
    ref.collection('suppliers').get(),
    ref.collection('supplierTransactions').get(),
  ]);
  const names = new Map(suppliers.docs.map((d) => [d.id, d.data().name]));
  const cycles: Record<string, any> = {};
  for (const d of txs.docs) {
    const t = d.data();
    if (t.archived !== true) continue;
    const supplier = names.get(t.supplierId) || 'مورد محذوف';
    if (!matches(supplier, supplierName)) continue;
    const c = (cycles[day(t.archivedAt) || 'غير معروف'] ||= { total: 0, from: t.date, to: t.date, suppliers: {} });
    c.total = round(c.total + (Number(t.amount) || 0));
    if (time(t.date) < time(c.from)) c.from = t.date;
    if (time(t.date) > time(c.to)) c.to = t.date;
    c.suppliers[supplier] = round((c.suppliers[supplier] || 0) + (Number(t.amount) || 0));
  }
  return {
    currency: 'TND',
    cycles: Object.entries(cycles).sort(([a], [b]) => b.localeCompare(a))
      .map(([archivedOn, c]) => ({ archivedOn, from: day(c.from), to: day(c.to), total: c.total, suppliers: c.suppliers })),
  };
}

// ───────── قائمة المشتريات ─────────
async function getShoppingList() {
  const snap = await userRef().collection('smart_list').get();
  return { items: snap.docs.map((d) => ({ text: d.data().text, type: d.data().type })) };
}

async function addToShoppingList({ items }: { items: string[] }) {
  const ref = userRef();
  const existing = new Set((await getShoppingList()).items.map((i) => String(i.text).trim().toLowerCase()));
  const fresh = [...new Set((items || []).map((s) => String(s).trim()).filter(Boolean))]
    .filter((s) => !existing.has(s.toLowerCase())).slice(0, 50);
  await Promise.all(fresh.map((text) =>
    ref.collection('smart_list').add({ text, type: 'product', createdAt: FieldValue.serverTimestamp() })));
  return { added: fresh };
}

// ───────── إضافة كمية (شراء) ─────────
async function addStock({ items, supplierName, withInvoice, tax, taxAsExpense, date, confirmationCode }: any) {
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new UserError('من 1 إلى 50 صنفاً');
  if (new Set(items.map((i) => i.productId)).size !== items.length) throw new UserError('صنف مكرر في الطلب');
  const ref = userRef();

  let supplier: { id: string; name: string } | null = null;
  if (supplierName) {
    const snap = await ref.collection('suppliers').get();
    const all = snap.docs.map((d) => ({ id: d.id, name: String(d.data().name || '') }));
    const exact = all.filter((s) => s.name.trim().toLowerCase() === String(supplierName).trim().toLowerCase());
    const found = exact.length ? exact : all.filter((s) => matches(s.name, supplierName));
    if (found.length !== 1) throw new UserError(`حدد المورد بدقة: ${found.map((s) => s.name).join('، ') || 'لا يوجد'}`);
    supplier = found[0];
  }

  const byId = await productsById(items.map((i: any) => i.productId));
  const lines = items.map((i: any) => {
    const p = byId.get(i.productId);
    if (!p) throw new UserError('منتج غير موجود. ابحث عنه أولاً.');
    const boxes = Number(i.boxes) || 0;
    const pieces = Number(i.pieces) || 0;
    const perBox = p.piecesPerBox || 1;
    const qty = clean(boxes * perBox + pieces);
    if (boxes < 0 || pieces < 0 || qty <= 0) throw new UserError(`كمية غير صالحة: ${p.name}`);
    const price = round(i.piecePrice ?? p.purchasePrice);
    if (!(price > 0)) throw new UserError(`سعر الشراء مطلوب: ${p.name}`);
    const boxPrice = i.piecePrice !== undefined ? round(price * perBox) : round(p.boxPurchasePrice || price * perBox);
    const previous = Number(p.purchasePrice || p.costPrice || 0);
    return {
      p, boxes, pieces, perBox, qty, price, boxPrice, previous,
      amount: round(boxes * boxPrice + pieces * price),
      impact: previous > 0 && price - previous >= 0.01 ? round(qty * (price - previous)) : 0,
    };
  });
  const total = round(lines.reduce((s, l) => s + l.amount, 0));

  // الأداءة تتزاد على مبلغ المورد فقط (لا تغيّر سعر الشراء)، وتسجل مصروفاً كما في التطبيق
  const extraTax = round(tax ?? 0);
  if (!(extraTax >= 0)) throw new UserError('قيمة الأداءة غير صالحة');
  if (extraTax > 0 && !supplier) throw new UserError('حدد المورد لتسجيل الأداءة');
  const asExpense = extraTax > 0 && taxAsExpense !== false;
  const finalAmount = round(total + extraTax);

  // تاريخ يوم زيارة سابق (YYYY-MM-DD)، وإلا اليوم
  const today = day(new Date())!;
  const purchaseDay = date ? String(date) : today;
  const chosen = new Date(`${purchaseDay}T12:00:00+01:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDay) || day(chosen) !== purchaseDay || purchaseDay > today) {
    throw new UserError('تاريخ غير صالح أو في المستقبل');
  }

  // الرمز يتغير إذا تغيرت الطلبية أو المخزون، فلا تتكرر العملية
  const code = createHash('sha256')
    .update(JSON.stringify([supplier?.id, !!withInvoice, extraTax, asExpense, purchaseDay, lines.map((l) => [l.p.id, l.boxes, l.pieces, l.price, l.boxPrice, l.p.quantity])]))
    .digest('hex').slice(0, 16);
  const preview = {
    date: purchaseDay, supplier: supplier?.name || null, withInvoice: !!withInvoice, total, tax: extraTax, finalAmount, taxRecordedAsExpense: asExpense,
    lines: lines.map((l) => ({
      name: l.p.name, boxes: l.boxes, pieces: l.pieces, addedPieces: l.qty,
      piecePrice: l.price, previousPrice: l.previous, boxPurchasePrice: l.boxPrice,
      storedBoxPurchasePrice: l.p.boxPurchasePrice ?? null, amount: l.amount,
      stockBefore: clean(l.p.quantity), stockAfter: clean((l.p.quantity || 0) + l.qty),
    })),
  };
  if (confirmationCode !== code) {
    return { saved: false, preview, confirmationCode: code, next: 'اعرض المعاينة على صاحب المحل. لا تنفذ إلا بعد موافقته الصريحة.' };
  }

  const db = ref.firestore;
  const batch = db.batch();
  const now = purchaseDay === today ? Timestamp.now() : Timestamp.fromDate(chosen);
  lines.forEach((l, n) => {
    batch.create(ref.collection('purchases').doc(`mcp_${code}_${n}`), {
      productId: l.p.id, productName: l.p.name, barcode: l.p.barcode || l.p.barcode2 || '',
      qtyAdded: l.qty, amount: l.amount, price: l.price, previousPrice: l.previous > 0 ? l.previous : null,
      priceHikeImpact: l.impact, boxPrice: l.boxPrice, numBoxes: l.boxes, extraPieces: l.pieces,
      piecesPerBox: l.perBox, supplierId: supplier?.id || null, supplierName: supplier?.name || null,
      sessionId: null, withInvoice: supplier ? !!withInvoice : null, date: now,
    });
    batch.update(ref.collection('products').doc(l.p.id), {
      quantity: FieldValue.increment(l.qty),
      posQuantity: clean(clean(l.p.posQuantity ?? l.p.quantity) + l.qty),
      purchasePrice: l.price, boxPurchasePrice: l.boxPrice,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  const impact = round(lines.reduce((s, l) => s + l.impact, 0));
  if (impact > 0) {
    batch.set(ref.collection('active_stats').doc('price_hike_since_last_jard'),
      { currentAmount: FieldValue.increment(impact), lastUpdated: FieldValue.serverTimestamp() }, { merge: true });
  }
  if (supplier) {
    batch.create(ref.collection('supplierTransactions').doc(`mcp_${code}`), {
      supplierId: supplier.id, amount: finalAmount, date: now, note: 'إضافة عبر Claude',
      withInvoice: !!withInvoice, archived: false,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
  }
  if (supplier && asExpense) {
    batch.create(ref.collection('expenses').doc(`mcp_${code}`), {
      description: `TVA (${supplier.name})`, amount: extraTax, category: 'ضرائب ورسوم',
      date: now, audited: false,
    });
  }
  await batch.commit();
  productCache = null;
  return { saved: true, recordId: `mcp_${code}`, ...preview };
}

// ───────── نسخة جديدة من منتج بسعر جديد ─────────
async function duplicateProduct({ productId, boxPurchasePrice, sellingPrice, confirmationCode }: any) {
  const source = (await productsById([productId])).get(productId);
  if (!source) throw new UserError('منتج غير موجود. ابحث عنه أولاً.');
  const perBox = source.piecesPerBox || 1;
  const boxPrice = round(boxPurchasePrice);
  const price = round(boxPrice / perBox);
  if (!(price > 0)) throw new UserError('سعر شراء الكرتونة مطلوب');
  const selling = sellingPrice === undefined ? source.sellingPrice : round(sellingPrice);
  if (sellingPrice !== undefined && !(selling > 0)) throw new UserError('سعر البيع غير صالح');

  const copies = (await allProducts()).filter((p) => groupKey(p) === groupKey(source));
  // إذا وجدت نسخة بنفس السعرين فلا حاجة لنسخة أخرى
  const same = copies.find(
    (p) => (p.piecesPerBox || 1) === perBox && round(p.boxPurchasePrice) === boxPrice && p.sellingPrice === selling,
  );
  if (same) {
    // إصلاح نسخة سابقة أنشئت عبر الربط دون صورتها
    if (same.id.startsWith('mcp_copy_')) {
      const images = userRef().collection('productImages');
      const [own, src] = await Promise.all([images.doc(same.id).get(), images.doc(source.id).get()]);
      if (!own.exists && src.exists) {
        await images.doc(same.id).set(src.data()!);
        return { saved: false, existingProductId: same.id, note: 'توجد نسخة بنفس السعرين، وأضيفت لها صورة الأصل.' };
      }
    }
    return { saved: false, existingProductId: same.id, note: 'توجد نسخة بنفس السعرين. استعملها.' };
  }

  // الرمز يتغير إذا تغيرت الأسعار أو النسخ، فلا تتكرر العملية
  const code = createHash('sha256')
    .update(JSON.stringify([source.id, boxPrice, price, selling, perBox, copies.map((p) => p.id).sort()]))
    .digest('hex').slice(0, 16);
  const preview = {
    name: source.name, piecesPerBox: perBox, newStock: 0,
    original: {
      boxPurchasePrice: source.boxPurchasePrice ?? null,
      purchasePrice: source.purchasePrice, sellingPrice: source.sellingPrice,
    },
    copy: { boxPurchasePrice: boxPrice, purchasePrice: price, sellingPrice: selling },
  };
  if (confirmationCode !== code) {
    return { saved: false, preview, confirmationCode: code, next: 'اعرض المعاينة على صاحب المحل. لا تنفذ إلا بعد موافقته الصريحة.' };
  }

  const { id: _id, ...data } = source;
  const doc = userRef().collection('products').doc(`mcp_copy_${code}`);
  // الصورة محفوظة في مستند منفصل بمعرّف المنتج، فتنسخ للمعرّف الجديد
  const image = await userRef().collection('productImages').doc(source.id).get();
  const batch = doc.firestore.batch();
  if (image.exists) batch.set(userRef().collection('productImages').doc(doc.id), image.data()!);
  batch.create(doc, {
    ...data,
    hasLocalImage: image.exists,
    hasCloudImage: image.exists,
    purchasePrice: price,
    boxPurchasePrice: boxPrice,
    ...(data.costPrice !== undefined && { costPrice: price }),
    ...(selling !== undefined && { sellingPrice: selling }),
    quantity: 0,
    posQuantity: 0,
    createdAt: typeof data.createdAt === 'string' ? new Date().toISOString() : Timestamp.now(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  productCache = null;
  return { saved: true, productId: doc.id, ...preview };
}

// ───────── مسودة الجرد (لا تغير المخزون) ─────────
const draftRef = () => userRef().collection('mcp_draft').doc('inventory');

async function saveCounts({ counts }: { counts: { productId: string; counted: number }[] }) {
  const byId = await productsById((counts || []).map((c) => c.productId));
  const data: Record<string, number> = {};
  const saved = (counts || []).map((c) => {
    const p = byId.get(c.productId);
    const n = Number(c.counted);
    if (!p || !Number.isFinite(n) || n < 0) throw new UserError('منتج أو عدد غير صالح');
    data[groupKey(p)] = clean(n);
    return { name: p.name, counted: clean(n) };
  });
  await draftRef().set({ counts: data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { saved, note: 'في المسودة فقط. استوردها من صفحة الجرد ثم احفظ الجرد بنفسك.' };
}

async function getDraft() {
  return { counts: (await draftRef().get()).data()?.counts || {} };
}

// ───────── قراءة كل أقسام التطبيق (قراءة فقط) ─────────
// لا تعرض كلمات السر والمفاتيح ولا الصور
const SECRET = /pass|pin|secret|token|apikey|api_key|private|credential|hash|salt|code_?lock|lock_?code/i;
const sanitize = (v: any): any => {
  if (v === null || v === undefined) return v;
  if (typeof v.toDate === 'function') return toDate(v)?.toISOString() ?? null;
  if (Array.isArray(v)) return v.map(sanitize);
  if (typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v).filter(([k]) => !SECRET.test(k)).map(([k, x]) => [k, sanitize(x)]),
    );
  }
  if (typeof v === 'string' && (v.startsWith('data:') || v.length > 2000)) return '[محتوى محذوف]';
  return v;
};

async function listSections() {
  const cols = await userRef().listCollections();
  const sections = await Promise.all(cols.map(async (c) => {
    const [count, sample] = await Promise.all([c.count().get(), c.limit(1).get()]);
    return {
      collection: c.id,
      documents: count.data().count,
      fields: Object.keys(sanitize(sample.docs[0]?.data() || {})),
    };
  }));
  return { sections };
}

async function readSection({ collection, search, offset = 0, limit = 50 }: any) {
  const name = String(collection || '');
  const cols = await userRef().listCollections();
  const col = cols.find((c) => c.id === name);
  if (!col || name === 'productImages') throw new UserError('قسم غير متاح. استعمل list_sections.');
  const q = String(search || '').trim().toLowerCase();
  let docs: any[] = (await col.get()).docs.map((d) => ({ ...sanitize(d.data()), id: d.id }));
  if (q) docs = docs.filter((d) => JSON.stringify(d).toLowerCase().includes(q));
  docs.sort((a, b) => time(b.date ?? b.createdAt) - time(a.date ?? a.createdAt)); // الأحدث أولاً
  const from = Math.max(Number(offset) || 0, 0);
  const size = Math.min(Math.max(Number(limit) || 50, 1), 100);
  // حد لحجم الرد: التقارير مثلاً كبيرة
  const documents: any[] = [];
  let chars = 0;
  for (const d of docs.slice(from, from + size)) {
    chars += JSON.stringify(d).length;
    if (documents.length && chars > 60000) break;
    documents.push(d);
  }
  const next = from + documents.length;
  return { matching: docs.length, offset: from, nextOffset: next < docs.length ? next : null, documents };
}

// دفعات المخزون ومورد كل دفعة
// تقدير: الكمية المتوفرة تنسب لآخر مشتريات نفس المنتج (الأقدم يباع أولاً)
async function stockBatches({ name, supplierName }: { name?: string; supplierName?: string }) {
  const [products, purchasesSnap] = await Promise.all([
    allProducts(),
    userRef().collection('purchases').get(),
  ]);
  const bought: Record<string, any[]> = {};
  for (const d of purchasesSnap.docs) {
    const x = d.data();
    (bought[x.productId] ||= []).push(x);
  }
  for (const list of Object.values(bought)) list.sort((a, b) => time(b.date) - time(a.date));

  const batches: any[] = [];
  for (const p of products) {
    let left = clean(p.quantity);
    if (left <= 0) continue;
    const perBox = p.piecesPerBox || 1;
    const add = (pieces: number, x?: any) => batches.push({
      key: groupKey(p), name: p.name, barcode: p.barcode || p.barcode2 || '',
      supplier: x?.supplierName || 'غير معروف', date: day(x?.date), pieces: clean(pieces), piecesPerBox: perBox,
      piecePrice: Number(x?.price ?? p.purchasePrice) || 0,
      boxPrice: round(x?.boxPrice ?? p.boxPurchasePrice ?? (p.purchasePrice || 0) * perBox),
      sellingPrice: Number(p.sellingPrice) || 0,
    });
    for (const x of bought[p.id] || []) {
      const take = Math.min(left, Number(x.qtyAdded) || 0);
      if (take <= 0) continue;
      add(take, x);
      left = clean(left - take);
      if (left <= 0) break;
    }
    if (left > 0) add(left);
  }

  // تفاصيل الدفعات عند تحديد صنف أو مورد
  if (name || supplierName) {
    const found = batches
      .filter((b) => matches(b.supplier, supplierName) && (matches(b.name, name) || b.barcode === name))
      .sort((a, b) => a.name.localeCompare(b.name) || a.piecePrice - b.piecePrice);
    return { currency: 'TND', estimated: true, matching: found.length, batches: found.slice(0, 100).map(({ key, ...b }) => b) };
  }

  // ملخص كل مورد
  const suppliers: Record<string, any> = {};
  for (const b of batches) {
    const s = (suppliers[b.supplier] ||= { supplier: b.supplier, products: new Set(), pieces: 0, capital: 0, expectedProfit: 0 });
    s.products.add(b.key);
    s.pieces += b.pieces;
    s.capital += b.pieces * b.piecePrice;
    s.expectedProfit += b.pieces * Math.max(0, b.sellingPrice - b.piecePrice);
  }
  return {
    currency: 'TND', estimated: true,
    suppliers: Object.values(suppliers)
      .map((s) => ({
        supplier: s.supplier, products: s.products.size, pieces: round(s.pieces),
        capital: round(s.capital), expectedProfit: round(s.expectedProfit),
        marginPct: s.capital > 0 ? round((s.expectedProfit / s.capital) * 100) : 0,
      }))
      .sort((a, b) => b.expectedProfit - a.expectedProfit),
  };
}

// ───────── تسجيلات إضافية (معاينة ثم رمز تأكيد) ─────────
async function confirmed(state: any, confirmationCode: string | undefined, preview: any, apply: (batch: any, id: string) => void) {
  const code = createHash('sha256').update(JSON.stringify(state)).digest('hex').slice(0, 16);
  if (confirmationCode !== code) {
    return { saved: false, preview, confirmationCode: code, next: 'اعرض المعاينة على صاحب المحل. لا تنفذ إلا بعد موافقته الصريحة.' };
  }
  const batch = userRef().firestore.batch();
  apply(batch, `mcp_${code}`);
  await batch.commit();
  productCache = null;
  return { saved: true, recordId: `mcp_${code}`, ...preview };
}

const text = (v: any) => String(v ?? '').trim();
const positive = (v: any, label: string) => {
  const n = round(v);
  if (!(n > 0)) throw new UserError(`${label} غير صالح`);
  return n;
};
const allDocs = async (name: string): Promise<any[]> =>
  (await userRef().collection(name).get()).docs.map((d) => ({ ...d.data(), id: d.id }));
const oneProduct = async (id: string) => {
  const p = (await productsById([id])).get(id);
  if (!p) throw new UserError('منتج غير موجود. ابحث عنه أولاً.');
  return p;
};

async function addExpense({ description, amount, category, personal, confirmationCode }: any) {
  const value = positive(amount, 'المبلغ');
  const desc = text(description);
  if (!desc) throw new UserError('وصف المصروف مطلوب');
  const cat = text(category) || 'عام';
  const name = personal ? 'personal_expenses' : 'expenses';
  const today = day(new Date());
  // عدد المصاريف المطابقة اليوم يدخل في الرمز حتى لا تتكرر العملية عند الإعادة
  const same = (await allDocs(name)).filter((e) => e.description === desc && e.amount === value && day(e.date) === today).length;
  const preview = { description: desc, amount: value, category: personal ? 'شخصي' : cat, sameAlreadyRecordedToday: same };
  return confirmed([name, desc, value, cat, today, same], confirmationCode, preview, (batch, id) => {
    const now = Timestamp.now();
    batch.create(userRef().collection(name).doc(id), personal
      ? { description: desc, amount: value, date: now, createdAt: now, archived: false }
      : { description: desc, amount: value, category: cat, date: now, audited: false });
  });
}

async function recordDebt({ customerName, amount, kind, type, note, newCustomer, confirmationCode }: any) {
  const value = positive(amount, 'المبلغ');
  const name = text(customerName);
  if (!name) throw new UserError('اسم الحريف مطلوب');
  if (kind !== 'debt' && kind !== 'payment') throw new UserError('حدد: دين أم خلاص');
  const side = type === 'payable' ? 'payable' : 'receivable';
  const debts = (await allDocs('debts')).filter((d) => (d.type || 'receivable') === side);
  const exact = debts.filter((d) => text(d.customerName).toLowerCase() === name.toLowerCase());
  const found = exact.length ? exact : debts.filter((d) => matches(d.customerName, name));
  if (newCustomer && (exact.length || kind !== 'debt')) throw new UserError('الاسم موجود، أو لا يمكن بدء حريف جديد بخلاص');
  if (!newCustomer && found.length !== 1) {
    throw new UserError(`حدد الاسم بدقة: ${found.map((d) => d.customerName).join('، ') || 'غير موجود (newCustomer لحريف جديد)'}`);
  }
  const debt = newCustomer ? null : found[0];
  const before = round(debt?.totalAmount || 0);
  if (kind === 'payment' && value > before) throw new UserError(`الخلاص أكبر من الدين (${before})`);
  const after = round(kind === 'debt' ? before + value : before - value);
  const preview = { customer: debt?.customerName || name, type: side, kind, amount: value, before, after, newCustomer: !debt };
  return confirmed(['debt', debt?.id, name, side, kind, value, before, (debt?.history || []).length], confirmationCode, preview, (batch, id) => {
    const entry = { amount: value, date: new Date().toISOString(), note: text(note) };
    batch.set(userRef().collection('debts').doc(debt?.id || id), {
      ...(debt ? {} : { customerName: name, phone: '', type: side, payments: [] }),
      totalAmount: after, status: after <= 0 ? 'paid' : 'unpaid',
      history: [...(debt?.history || []), { type: kind, ...entry }],
      ...(kind === 'payment' ? { payments: [...(debt?.payments || []), entry] } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
}

async function recordDamage({ productId, pieces, reason, confirmationCode }: any) {
  const p = await oneProduct(productId);
  const qty = clean(Number(pieces) || 0);
  const stock = clean(p.quantity);
  if (!(qty > 0) || qty > stock) throw new UserError(`كمية غير صالحة (المخزون ${stock})`);
  const cost = Number(p.purchasePrice || p.costPrice || 0);
  const preview = { name: p.name, pieces: qty, loss: round(cost * qty), stockBefore: stock, stockAfter: clean(stock - qty) };
  return confirmed(['damage', p.id, qty, stock], confirmationCode, preview, (batch, id) => {
    batch.update(userRef().collection('products').doc(p.id), {
      quantity: preview.stockAfter, posQuantity: preview.stockAfter, updatedAt: FieldValue.serverTimestamp(),
    });
    batch.create(userRef().collection('damage_logs').doc(id), {
      productId: p.id, productName: p.name, barcode: p.barcode || p.barcode2 || '', quantity: qty,
      unitCost: cost, totalLoss: preview.loss, date: Timestamp.now(), audited: false, reason: text(reason),
    });
  });
}

async function addSupplier({ name, phone, typeOfGoods, visitDays, confirmationCode }: any) {
  const n = text(name);
  if (!n) throw new UserError('اسم المورد مطلوب');
  if ((await allDocs('suppliers')).some((x) => text(x.name).toLowerCase() === n.toLowerCase())) throw new UserError('المورد موجود');
  const days = (Array.isArray(visitDays) ? visitDays : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const preview = { name: n, phone: text(phone), typeOfGoods: text(typeOfGoods), visitDays: days };
  return confirmed(['supplier', preview], confirmationCode, preview, (batch, id) => {
    batch.create(userRef().collection('suppliers').doc(id), { ...preview, transactionCount: 0, updatedAt: FieldValue.serverTimestamp() });
  });
}

async function addProduct({ name, category, piecesPerBox, boxPurchasePrice, sellingPrice, barcode, confirmationCode }: any) {
  const n = text(name);
  const cat = text(category);
  if (!n || !cat) throw new UserError('اسم المنتج والفئة مطلوبان');
  const perBox = Number(piecesPerBox) || 1;
  const boxPrice = positive(boxPurchasePrice, 'سعر شراء الكرتونة');
  const price = round(boxPrice / perBox);
  const selling = positive(sellingPrice, 'سعر البيع');
  if (selling <= price) throw new UserError('يجب أن يكون سعر البيع أكبر من سعر الشراء');
  const code = text(barcode);
  const dup = (await allProducts()).find((p) =>
    text(p.name).toLowerCase() === n.toLowerCase() || (code && (p.barcode === code || p.barcode2 === code)));
  if (dup) throw new UserError(`المنتج موجود: ${dup.name}. استعمل duplicate_product لسعر جديد.`);
  const preview = { name: n, category: cat, piecesPerBox: perBox, boxPurchasePrice: boxPrice, purchasePrice: price, sellingPrice: selling, barcode: code, stock: 0 };
  return confirmed(['product', preview], confirmationCode, preview, (batch, id) => {
    batch.create(userRef().collection('products').doc(id), {
      name: n, category: cat, piecesPerBox: perBox, boxPurchasePrice: boxPrice, purchasePrice: price,
      sellingPrice: selling, barcode: code, quantity: 0, posQuantity: 0, minQuantity: 0,
      hasLocalImage: false, hasCloudImage: false,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

async function setSellingPrice({ productId, sellingPrice, confirmationCode }: any) {
  const p = await oneProduct(productId);
  const selling = positive(sellingPrice, 'سعر البيع');
  if (selling <= Number(p.purchasePrice || 0)) throw new UserError('يجب أن يكون سعر البيع أكبر من سعر الشراء');
  const preview = { name: p.name, purchasePrice: p.purchasePrice, stock: p.quantity, from: p.sellingPrice, to: selling };
  return confirmed(['price', p.id, p.sellingPrice, selling], confirmationCode, preview, (batch) => {
    batch.update(userRef().collection('products').doc(p.id), { sellingPrice: selling, updatedAt: FieldValue.serverTimestamp() });
  });
}

// إلغاء ما سُجل عبر Claude فقط: شراء أو مصروف أو تالف
async function undoRecord({ recordId, confirmationCode }: any) {
  const id = text(recordId);
  if (!/^mcp_[0-9a-f]{16}$/.test(id)) throw new UserError('يمكن إلغاء ما سجله Claude فقط');
  const ref = userRef();
  const lastReport = Math.max(0, ...(await allDocs('reports')).map((r) => time(r.date)));
  const locked = () => new UserError('دخلت العملية في جرد. صححها من التطبيق.');

  const purchases = (await allDocs('purchases')).filter((x) => x.id.startsWith(`${id}_`));
  if (purchases.length) {
    if (purchases.some((x) => time(x.date) <= lastReport)) throw locked();
    const byId = await productsById(purchases.map((x) => x.productId));
    for (const x of purchases) {
      if (clean(byId.get(x.productId)?.quantity) < x.qtyAdded) throw new UserError(`المخزون أقل من الكمية: ${x.productName}`);
    }
    const preview = { undo: 'شراء', lines: purchases.map((x) => ({ name: x.productName, removedPieces: x.qtyAdded, amount: x.amount })) };
    return confirmed(['undo', id], confirmationCode, preview, (batch) => {
      let impact = 0;
      for (const x of purchases) {
        const p = byId.get(x.productId)!;
        // سعر الشراء يرجع فقط إذا لم يتغير بعد هذه العملية
        const restore = x.previousPrice && round(p.purchasePrice) === x.price && x.previousPrice !== x.price;
        batch.update(ref.collection('products').doc(x.productId), {
          quantity: FieldValue.increment(-x.qtyAdded),
          posQuantity: clean(clean(p.posQuantity ?? p.quantity) - x.qtyAdded),
          ...(restore ? { purchasePrice: x.previousPrice, boxPurchasePrice: round(x.previousPrice * (p.piecesPerBox || 1)) } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        });
        batch.delete(ref.collection('purchases').doc(x.id));
        impact += x.priceHikeImpact || 0;
      }
      if (impact > 0) {
        batch.set(ref.collection('active_stats').doc('price_hike_since_last_jard'),
          { currentAmount: FieldValue.increment(-round(impact)) }, { merge: true });
      }
      batch.delete(ref.collection('supplierTransactions').doc(id));
      batch.delete(ref.collection('expenses').doc(id));
    });
  }

  for (const name of ['expenses', 'personal_expenses', 'damage_logs']) {
    const x = (await allDocs(name)).find((d) => d.id === id);
    if (!x) continue;
    if (x.audited || x.archived || time(x.date) <= lastReport) throw locked();
    const p = name === 'damage_logs' ? await oneProduct(x.productId) : null;
    const preview = { undo: name, description: x.description || x.productName, amount: x.amount ?? x.totalLoss };
    return confirmed(['undo', id], confirmationCode, preview, (batch) => {
      if (p) {
        batch.update(ref.collection('products').doc(p.id), {
          quantity: FieldValue.increment(x.quantity),
          posQuantity: clean(clean(p.posQuantity ?? p.quantity) + x.quantity),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      batch.delete(ref.collection(name).doc(id));
    });
  }
  throw new UserError('العملية غير موجودة أو لا يمكن إلغاؤها هنا');
}

const num = { type: 'number' };
const bool = { type: 'boolean' };

const readOnly = { readOnlyHint: true };
const write = { readOnlyHint: false };
const str = { type: 'string' };
const obj = (properties: object, required: string[] = []) => ({ type: 'object', properties, required });
const TOOLS = [
  { name: 'list_sections', description: 'كل أقسام البيانات في التطبيق: اسم القسم وعدد السجلات وأسماء الحقول. ابدأ بها قبل read_section.',
    inputSchema: { type: 'object', properties: {} }, annotations: readOnly, run: listSections },
  { name: 'read_section', description: 'قراءة سجلات أي قسم (الأحدث أولاً) مع بحث نصي وتقسيم إلى صفحات عبر nextOffset.',
    inputSchema: obj({ collection: str, search: str, offset: { type: 'integer' }, limit: { type: 'integer' } }, ['collection']), annotations: readOnly, run: readSection },
  { name: 'get_stock_batches', description: 'دفعات المخزون الحالي حسب المورد (تقدير من سجل المشتريات). بلا معطيات: رأس المال والربح لكل مورد. مع name أو supplierName: تفاصيل الدفعات وأسعارها.',
    inputSchema: obj({ name: str, supplierName: str }), annotations: readOnly, run: stockBatches },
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
  { name: 'search_products', description: 'المخزون الحالي والأسعار. ابحث بالاسم أو الباركود أو الفئة، أو lowStock للنواقص. يعرض 50 على الأكثر. عند البحث عن عدة أصناف (فاتورة مثلاً) مرّرها كلها في queries دفعة واحدة (10 نتائج لكل صنف).',
    inputSchema: obj({ query: str, queries: { type: 'array', items: str }, lowStock: { type: 'boolean' } }), annotations: readOnly, run: searchProducts },
  { name: 'get_category_analysis', description: 'تحليل الفئات والسلع للمخزون الحالي: رأس المال والربح المتوقع وتصنيف السلع.',
    inputSchema: obj({ category: str, type: { type: 'string', enum: ['سلعة ذهبية', 'فرصة مدفونة', 'محرك سيولة', 'تحتاج مراجعة', 'سلعة متوازنة'] } }), annotations: readOnly, run: categoryAnalysis },
  { name: 'get_item_history', description: 'مبيعات صنف في كل الجرود. قارن soldPerDay لأن طول الدورات مختلف.',
    inputSchema: obj({ name: str }, ['name']), annotations: readOnly, run: itemHistory },
  { name: 'get_archived_supplier_cycles', description: 'دورات الموردين المؤرشفة ومشتريات كل مورد فيها.',
    inputSchema: obj({ supplierName: str }), annotations: readOnly, run: archivedCycles },
  { name: 'get_shopping_list', description: 'قائمة المشتريات.', inputSchema: obj({}), annotations: readOnly, run: getShoppingList },
  { name: 'get_inventory_draft', description: 'أعداد مسودة الجرد التي لم تُستورد بعد.', inputSchema: obj({}), annotations: readOnly, run: getDraft },
  { name: 'add_to_shopping_list', description: 'إضافة أصناف إلى قائمة المشتريات بعد طلب صاحب المحل.',
    inputSchema: obj({ items: { type: 'array', items: str } }, ['items']), annotations: write, run: addToShoppingList },
  { name: 'add_expense', description: 'تسجيل مصروف للمحل، أو شخصي (personal). معاينة ثم رمز تأكيد.',
    inputSchema: obj({ description: str, amount: num, category: { type: 'string', enum: ['عام', 'فواتير', 'كراء', 'سلع', 'أخرى'] }, personal: bool, confirmationCode: str }, ['description', 'amount']), annotations: write, run: addExpense },
  { name: 'record_debt', description: 'دين جديد (debt) أو خلاص (payment). type: receivable دين لنا، payable دين علينا. معاينة ثم رمز.',
    inputSchema: obj({ customerName: str, amount: num, kind: { type: 'string', enum: ['debt', 'payment'] }, type: { type: 'string', enum: ['receivable', 'payable'] }, note: str, newCustomer: bool, confirmationCode: str }, ['customerName', 'amount', 'kind']), annotations: write, run: recordDebt },
  { name: 'record_damage', description: 'تسجيل تالف بالقطع وخصمه من المخزون. معاينة ثم رمز.',
    inputSchema: obj({ productId: str, pieces: num, reason: str, confirmationCode: str }, ['productId', 'pieces']), annotations: write, run: recordDamage },
  { name: 'add_supplier', description: 'مورد جديد. visitDays من 0 (الأحد) إلى 6. معاينة ثم رمز.',
    inputSchema: obj({ name: str, phone: str, typeOfGoods: str, visitDays: { type: 'array', items: { type: 'integer' } }, confirmationCode: str }, ['name']), annotations: write, run: addSupplier },
  { name: 'add_product', description: 'منتج جديد بمخزون 0 (الكمية تضاف بعدها بـ add_stock). لا تخمن الأسعار. معاينة ثم رمز.',
    inputSchema: obj({ name: str, category: str, piecesPerBox: num, boxPurchasePrice: num, sellingPrice: num, barcode: str, confirmationCode: str }, ['name', 'category', 'boxPurchasePrice', 'sellingPrice']), annotations: write, run: addProduct },
  { name: 'set_selling_price', description: 'تغيير سعر بيع نسخة منتج، فقط إذا طلب صاحب المحل ذلك صراحة. معاينة ثم رمز.',
    inputSchema: obj({ productId: str, sellingPrice: num, confirmationCode: str }, ['productId', 'sellingPrice']), annotations: write, run: setSellingPrice },
  { name: 'undo_record', description: 'إلغاء شراء أو مصروف أو تالف سجله Claude (recordId). معاينة ثم رمز.',
    inputSchema: obj({ recordId: str, confirmationCode: str }, ['recordId']), annotations: write, run: undoRecord },
  { name: 'add_stock', description: 'تسجيل شراء: إضافة كمية لمنتجات موجودة. استدعها أولاً بدون confirmationCode للمعاينة، ثم بالرمز بعد موافقة صاحب المحل. اسأله عن المورد والسعر والفاتورة ولا تخمن.',
    inputSchema: obj({ items: { type: 'array', items: obj({ productId: str, boxes: { type: 'number' }, pieces: { type: 'number' }, piecePrice: { type: 'number' } }, ['productId']) },
      supplierName: str, withInvoice: { type: 'boolean' },
      tax: { type: 'number', description: 'أداءة أو ضريبة الفاتورة بالدينار' }, taxAsExpense: { type: 'boolean', description: 'تسجيل الأداءة مصروفاً (افتراضياً نعم)' },
      date: { type: 'string', description: 'تاريخ الزيارة YYYY-MM-DD، اتركه فارغاً لليوم' },
      confirmationCode: str }, ['items']), annotations: write, run: addStock },
  { name: 'duplicate_product', description: 'إنشاء نسخة جديدة من منتج بسعر شراء كرتونة جديد (وسعر بيع اختياري)، بمخزون 0، دون تعديل الأصل. استدعها أولاً بدون confirmationCode للمعاينة، ثم بالرمز بعد موافقة صاحب المحل.',
    inputSchema: obj({ productId: str, boxPurchasePrice: { type: 'number' }, sellingPrice: { type: 'number' }, confirmationCode: str }, ['productId', 'boxPurchasePrice']), annotations: write, run: duplicateProduct },
  { name: 'save_inventory_counts', description: 'تسجيل العدد الفعلي (بالقطع، مجموع الصنف) في مسودة الجرد. لا يغير المخزون.',
    inputSchema: obj({ counts: { type: 'array', items: obj({ productId: str, counted: { type: 'number' } }, ['productId', 'counted']) } }, ['counts']), annotations: write, run: saveCounts },
];
const enabledTools = () =>
  TOOLS.filter((t) => t.annotations.readOnlyHint || process.env.MCP_ENABLE_WRITE === 'true');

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
      serverInfo: { name: 'makhzouni', version: '2.5.0' },
    });
  }
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({ tools: enabledTools().map(({ run, ...tool }) => tool) });
  if (method === 'tools/call') {
    const tool = enabledTools().find((t) => t.name === params?.name);
    if (!tool) return fail(-32602, 'أداة غير معروفة');
    try {
      const data = await tool.run((params.arguments || {}) as any);
      return reply({ content: [{ type: 'text', text: JSON.stringify(data) }] });
    } catch (error) {
      console.error(error);
      return reply({ isError: true, content: [{ type: 'text', text: error instanceof UserError ? error.message : 'تعذر تنفيذ الطلب. راجع سجلات Vercel.' }] });
    }
  }
  return fail(-32601, 'Method not found');
}
