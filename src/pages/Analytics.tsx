import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { collection, query, orderBy, limit, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAppContext } from '../AppContext';
import { safeParseDate, sanitizeProduct } from '../lib/utils';
import { InventoryAnalytics } from '../components/inventory/InventoryAnalytics';
import { Supplier, SupplierTransaction, Debt, Expense, PersonalExpense, PersonalExpenseCycle } from '../types';

export default function Analytics() {
  const { t } = useTranslation();
  const { settings, user } = useAppContext();
  const [products, setProducts] = useState<any[]>([]);
  const [inventoryReports, setInventoryReports] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [supplierTransactions, setSupplierTransactions] = useState<SupplierTransaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [personalExpenses, setPersonalExpenses] = useState<PersonalExpense[]>([]);
  const [personalExpenseCycles, setPersonalExpenseCycles] = useState<PersonalExpenseCycle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;

    let unsubProducts: any;
    let unsubReports: any;
    let unsubSuppliers: any;
    let unsubPurchases: any;
    let unsubSupplierTx: any;
    let unsubDebts: any;
    let unsubExpenses: any;
    let unsubPersonalExpenses: any;
    let unsubPersonalCycles: any;

    try {
      // Products Listener
      const productsPath = `users/${uid}/products`;
      unsubProducts = onSnapshot(collection(db, productsPath), (snap) => {
        setProducts(snap.docs.map(doc => sanitizeProduct({ id: doc.id, ...doc.data() })));
      });

      // Reports Listener
      const reportsPath = `users/${uid}/reports`;
      const reportsQuery = query(collection(db, reportsPath), where('type', '==', 'inventory'), orderBy('date', 'desc'), limit(15));
      unsubReports = onSnapshot(reportsQuery, (snap) => {
        setInventoryReports(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });

      // Suppliers Listener: for supplier names, goods category, etc.
      const suppliersPath = `users/${uid}/suppliers`;
      unsubSuppliers = onSnapshot(collection(db, suppliersPath), (snap) => {
        setSuppliers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
      });

      // Itemized Stock Purchases Listener: from warehouse intake & purchase logs
      const purchasesPath = `users/${uid}/purchases`;
      unsubPurchases = onSnapshot(collection(db, purchasesPath), (snap) => {
        setPurchases(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (err) => {
        console.warn("Purchases listener note:", err);
      });

      // Debts Listener: for customer credit analysis & market exposure
      const debtsPath = `users/${uid}/debts`;
      unsubDebts = onSnapshot(collection(db, debtsPath), (snap) => {
        setDebts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Debt)));
      });

      // Pending (un-audited) Store Expenses Listener
      const expensesPath = `users/${uid}/expenses`;
      const expensesQuery = query(
        collection(db, expensesPath),
        where('audited', '==', false),
        limit(200)
      );
      unsubExpenses = onSnapshot(expensesQuery, (snap) => {
        setExpenses(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense)));
      }, (err) => {
        console.warn("Expenses listener note:", err);
      });

      // Personal Expenses (Active + Archived) & Archived Cycles Listeners (used ONLY for growth-surplus insight in Evaluation)
      const personalPath = `users/${uid}/personal_expenses`;
      const personalQuery = query(collection(db, personalPath), orderBy('date', 'desc'), limit(400));
      unsubPersonalExpenses = onSnapshot(personalQuery, (snap) => {
        setPersonalExpenses(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as PersonalExpense)));
      }, (err) => {
        console.warn("Personal expenses listener note:", err);
      });

      const personalCyclesPath = `users/${uid}/personalExpenseCycles`;
      const personalCyclesQuery = query(collection(db, personalCyclesPath), orderBy('createdAt', 'desc'), limit(60));
      unsubPersonalCycles = onSnapshot(personalCyclesQuery, (snap) => {
        setPersonalExpenseCycles(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as PersonalExpenseCycle)));
      }, (err) => {
        console.warn("Personal cycles listener note:", err);
      });

      // Supplier Transactions Listener: identical source as Suppliers page
      const txPath = `users/${uid}/supplierTransactions`;
      unsubSupplierTx = onSnapshot(collection(db, txPath), (snap) => {
        const docs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierTransaction));
        docs.sort((a, b) => safeParseDate(b.date).getTime() - safeParseDate(a.date).getTime());
        setSupplierTransactions(docs);
        setLoading(false);
      });
    } catch(err) {
      console.error(err);
      setLoading(false);
    }

    return () => {
      if (unsubProducts) unsubProducts();
      if (unsubReports) unsubReports();
      if (unsubSuppliers) unsubSuppliers();
      if (unsubPurchases) unsubPurchases();
      if (unsubSupplierTx) unsubSupplierTx();
      if (unsubDebts) unsubDebts();
      if (unsubExpenses) unsubExpenses();
      if (unsubPersonalExpenses) unsubPersonalExpenses();
      if (unsubPersonalCycles) unsubPersonalCycles();
    };
  }, [user?.uid]);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="-mx-2.5 sm:mx-0 max-w-7xl mx-auto pt-1 pb-24">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
      >
        <InventoryAnalytics
          inventoryReports={inventoryReports}
          products={products}
          purchases={purchases}
          supplierTransactions={supplierTransactions}
          suppliers={suppliers}
          debts={debts}
          expenses={expenses}
          personalExpenses={personalExpenses}
          personalExpenseCycles={personalExpenseCycles}
          settings={settings}
        />
      </motion.div>
    </div>
  );
}
