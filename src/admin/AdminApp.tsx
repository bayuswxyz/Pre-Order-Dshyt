import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { MENU_ITEMS } from '../data/menu';
import { isSupabaseConfigured } from '../utils/supabaseOrders';
import { AdminAccountsView } from './components/AdminAccountsView';
import { AdminHeader } from './components/AdminHeader';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { CashflowView } from './components/CashflowView';
import { CashierQrModal } from './components/CashierQrModal';
import { ImportOrdersModal } from './components/ImportOrdersModal';
import { InvoiceGeneratorView } from './components/InvoiceGeneratorView';
import { OrderFormModal } from './components/OrderFormModal';
import { ProductBreakdownView } from './components/ProductBreakdownView';
import { SalesLogView } from './components/SalesLogView';
import { buildDemoCashflow, buildDemoOrders } from './data/demoData';
import {
  addAndRegisterAdminAccount,
  checkAdminSetupStatus,
  createSupabaseAdminOrder,
  createSupabaseCashflowEntry,
  deleteSupabaseAdminOrder,
  deleteSupabaseCashflowEntry,
  fetchAdminAccounts,
  fetchAllOrdersAndCashflow,
  getAdminSession,
  importSupabaseAdminOrders,
  isAuthTransitionInProgress,
  registerFirstAdminAccount,
  removeSupabaseAdminAccount,
  signInAdminWithPassword,
  signOutAdmin,
  subscribeAdminAuth,
  updateSupabaseAdminOrder,
  updateSupabaseOrderFinancials,
  updateSupabaseOrderStatus,
  updateSupabasePaymentStatus,
  verifyAndBootstrapAdminSession,
} from './services/supabaseAdmin';
import type {
  AdminAccount,
  AdminOrder,
  AdminOrderFormPayload,
  AdminOrderStatus,
  AdminPaymentStatus,
  AdminTab,
  CashflowEntry,
} from './types';
import {
  exportOrdersToCSV,
  exportWorkbookToXLSX,
} from './utils/adminExport';
import {
  calculateOrderFinancials,
  computeCashflowWithBalance,
  computeProductBreakdown,
  formatIDR,
  generateAdminOrderCode,
  parsePesananString,
  serializeParsedItemsToPesanan,
  syncOrderToCashflowList,
} from './utils/adminLedger';
import type { ParsedSpreadsheetRow } from './utils/spreadsheetImport';

interface AdminAppProps {
  onNavigateToStorefront: () => void;
}

export default function AdminApp({ onNavigateToStorefront }: AdminAppProps) {
  const supabaseReady = isSupabaseConfigured();

  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabaseReady);
  const [hasAnyAdmin, setHasAnyAdmin] = useState(true);
  const [rbacSchemaReady, setRbacSchemaReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('sales');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [cashflowEntries, setCashflowEntries] = useState<CashflowEntry[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [selectedInvoiceOrderId, setSelectedInvoiceOrderId] = useState('');

  const [isLoadingData, setIsLoadingData] = useState(false);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<AdminOrder | null>(null);
  const [cashierQrOrder, setCashierQrOrder] = useState<AdminOrder | null>(null);

  // Check Supabase auth session & first-admin registration status when configured
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1') &&
      new URLSearchParams(window.location.search).get('demo') === '1'
    ) {
      handleEnterDemoMode();
      setAuthChecked(true);
      return;
    }

    if (!supabaseReady) {
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const [setupStatus, currentSession] = await Promise.all([
          checkAdminSetupStatus(),
          getAdminSession(),
        ]);
        if (cancelled) return;
        setHasAnyAdmin(setupStatus.hasAnyAdmin);
        setRbacSchemaReady(setupStatus.rbacSchemaReady);

        if (currentSession) {
          if (
            typeof window !== 'undefined' &&
            window.location.hash.includes('access_token=')
          ) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}`
            );
          }
          const check = await verifyAndBootstrapAdminSession(currentSession.user);
          if (cancelled) return;
          setRbacSchemaReady(check.rbacSchemaReady);
          if (check.authorized) {
            setSession(currentSession);
            if (check.claimedOwner) {
              setHasAnyAdmin(true);
              setBannerSuccess(
                'Akun Anda berhasil didaftarkan sebagai Owner / Admin Pertama.'
              );
            }
          } else {
            await signOutAdmin();
            setSession(null);
            setBannerError(
              'Akun Anda belum masuk daftar admin resmi Kopi D’SHYT.'
            );
          }
        } else {
          setSession(null);
        }
      } catch (err) {
        if (!cancelled) {
          setBannerError(
            err instanceof Error ? err.message : 'Gagal memeriksa sesi admin.'
          );
        }
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();

    const unsubscribe = subscribeAdminAuth((nextSession) => {
      if (isAuthTransitionInProgress()) return;
      if (!nextSession) {
        setSession(null);
        return;
      }
      void (async () => {
        try {
          const check = await verifyAndBootstrapAdminSession(nextSession.user);
          if (cancelled) return;
          setRbacSchemaReady(check.rbacSchemaReady);
          if (check.authorized) {
            setSession(nextSession);
            if (check.claimedOwner) {
              setHasAnyAdmin(true);
            }
          } else {
            await signOutAdmin();
            setSession(null);
          }
        } catch {
          if (!cancelled) setSession(null);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [supabaseReady]);

  const loadLiveSupabaseData = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingData(true);
    setBannerError(null);
    try {
      const [data, accountsRes] = await Promise.all([
        fetchAllOrdersAndCashflow(),
        fetchAdminAccounts(),
      ]);
      setOrders(data.orders);
      setCashflowEntries(data.cashflow);
      setAdminAccounts(accountsRes.accounts);
      setRbacSchemaReady(accountsRes.rbacSchemaReady);
      setSelectedInvoiceOrderId((prev) =>
        data.orders.some((o) => o.id === prev) ? prev : data.orders[0]?.id || ''
      );
      if (data.missingCashflowTable || !accountsRes.rbacSchemaReady) {
        setBannerError(
          'Tabel arus kas atau daftar admin belum aktif di Supabase. Jalankan query SQL setup admin terbaru di Supabase SQL Editor agar semua fitur dan izin RLS aktif.'
        );
      } else if (!silent) {
        setBannerSuccess(
          `${data.orders.length} pesanan dimuat langsung dari database Supabase.`
        );
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal memuat data Supabase.'
      );
    } finally {
      if (!silent) setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (supabaseReady && session) {
      void loadLiveSupabaseData(true);
    }
  }, [supabaseReady, session, loadLiveSupabaseData]);

  function handleEnterDemoMode() {
    const initialOrders = buildDemoOrders();
    const initialCashflow = buildDemoCashflow(initialOrders);
    setOrders(initialOrders);
    setCashflowEntries(initialCashflow);
    setAdminAccounts([
      {
        email: 'owner@kopidshyt.id',
        fullName: 'Owner Demo',
        role: 'owner',
        addedBy: 'first-setup',
        createdAt: '2026-12-04T01:00:00.000Z',
      },
    ]);
    setSelectedInvoiceOrderId(initialOrders[0]?.id || '');
    setDemoMode(true);
    setBannerSuccess(
      'Mode Demo aktif. Tambahkan env Supabase untuk menyambungkan ke database live.'
    );
    setBannerError(null);
  }

  function handleResetDemo() {
    const initialOrders = buildDemoOrders();
    setOrders(initialOrders);
    setCashflowEntries(buildDemoCashflow(initialOrders));
    setSelectedInvoiceOrderId(initialOrders[0]?.id || '');
    setBannerSuccess('Data demo dikembalikan ke kondisi awal.');
    setBannerError(null);
  }

  async function handleLogin(email: string, password: string) {
    const res = await signInAdminWithPassword(email, password);
    setSession(res.session);
    setRbacSchemaReady(res.rbacSchemaReady);
    if (res.claimedOwner) {
      setHasAnyAdmin(true);
      setBannerSuccess(
        'Akun Anda berhasil didaftarkan sebagai Owner / Admin Pertama.'
      );
    }
    setDemoMode(false);
  }

  async function handleRegisterFirstAdmin(input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) {
    const res = await registerFirstAdminAccount(input);
    if (res.session) {
      setSession(res.session);
      setHasAnyAdmin(true);
      setRbacSchemaReady(true);
      setBannerSuccess(res.message);
    }
    return {
      needsEmailConfirmation: res.needsEmailConfirmation,
      message: res.message,
    };
  }

  async function handleLogout() {
    if (supabaseReady && session) {
      await signOutAdmin();
      setSession(null);
    }
    setDemoMode(false);
    setOrders([]);
    setCashflowEntries([]);
    setAdminAccounts([]);
    setBannerSuccess(null);
    setBannerError(null);
    if (supabaseReady) {
      try {
        const status = await checkAdminSetupStatus();
        setHasAnyAdmin(status.hasAnyAdmin);
        setRbacSchemaReady(status.rbacSchemaReady);
      } catch {
        // ignore
      }
    }
  }

  const productBreakdown = useMemo(
    () => computeProductBreakdown(orders, MENU_ITEMS, false),
    [orders]
  );

  const cashflowSummary = useMemo(
    () => computeCashflowWithBalance(cashflowEntries),
    [cashflowEntries]
  );

  async function handleSaveOrder(
    payload: AdminOrderFormPayload,
    options: { openInvoiceAfter: boolean; editingOrderId?: string }
  ) {
    setBannerError(null);
    let savedOrder: AdminOrder | null = null;

    if (!demoMode && supabaseReady) {
      if (options.editingOrderId) {
        const updated = await updateSupabaseAdminOrder(
          options.editingOrderId,
          payload
        );
        savedOrder = updated;
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
        setSelectedInvoiceOrderId(updated.id);
        setBannerSuccess(`Pesanan ${updated.kodeReferensi} berhasil diperbarui.`);
      } else {
        const created = await createSupabaseAdminOrder(payload, orders);
        savedOrder = created;
        setOrders((prev) => [created, ...prev]);
        setCashflowEntries((prev) => syncOrderToCashflowList(created, prev));
        setSelectedInvoiceOrderId(created.id);
        setBannerSuccess(`Pesanan baru ${created.kodeReferensi} berhasil dicatat.`);
      }
    } else {
      const { itemsSubtotal, totalAmount } = calculateOrderFinancials(
        payload.items,
        payload.shippingFee,
        payload.discount
      );
      const pesananStr = serializeParsedItemsToPesanan(payload.items);

      if (options.editingOrderId) {
        const existing = orders.find((o) => o.id === options.editingOrderId);
        if (!existing) return;
        const updated: AdminOrder = {
          ...existing,
          ...payload,
          pesanan: pesananStr,
          itemsSubtotal,
          totalNumeric: totalAmount,
          totalFormatted: formatIDR(totalAmount),
        };
        savedOrder = updated;
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
        setSelectedInvoiceOrderId(updated.id);
        setBannerSuccess(`Pesanan ${updated.kodeReferensi} diperbarui (Demo).`);
      } else {
        const created: AdminOrder = {
          id: `demo-ord-${Date.now()}`,
          createdAt: new Date().toISOString(),
          kodeReferensi: generateAdminOrderCode(orders),
          nama: payload.nama,
          whatsapp: payload.whatsapp,
          pesanan: pesananStr,
          items: payload.items,
          itemsSubtotal,
          shippingFee: payload.shippingFee,
          discount: payload.discount,
          totalNumeric: totalAmount,
          totalFormatted: formatIDR(totalAmount),
          pengiriman: payload.pengiriman,
          alamat: payload.alamat,
          catatan: payload.catatan,
          invoiceNote: payload.invoiceNote,
          metodePembayaran: payload.metodePembayaran,
          statusPembayaran: payload.statusPembayaran,
          statusPesanan: payload.statusPesanan,
          buktiPembayaran: '-',
        };
        savedOrder = created;
        setOrders((prev) => [created, ...prev]);
        setCashflowEntries((prev) => syncOrderToCashflowList(created, prev));
        setSelectedInvoiceOrderId(created.id);
        setBannerSuccess(`Pesanan baru ${created.kodeReferensi} ditambahkan (Demo).`);
      }
    }

    setIsOrderModalOpen(false);
    setEditingOrder(null);
    if (options.openInvoiceAfter) {
      setActiveTab('invoice');
    } else if (
      savedOrder &&
      savedOrder.statusPesanan === 'Siap / Diantar' &&
      savedOrder.metodePembayaran === 'QR' &&
      savedOrder.statusPembayaran !== 'Lunas' &&
      savedOrder.statusPembayaran !== 'Dibatalkan'
    ) {
      setCashierQrOrder(savedOrder);
    }
  }

  async function handleTogglePaymentStatus(order: AdminOrder) {
    setBannerError(null);
    const nextStatus: AdminPaymentStatus =
      order.statusPembayaran === 'Lunas'
        ? order.metodePembayaran === 'QR'
          ? 'Menunggu Konfirmasi'
          : 'Pending'
        : 'Lunas';

    try {
      if (!demoMode && supabaseReady) {
        const updated = await updateSupabasePaymentStatus(order, nextStatus);
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
      } else {
        const updated: AdminOrder = { ...order, statusPembayaran: nextStatus };
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
      }
      setBannerSuccess(
        `Status pembayaran ${order.kodeReferensi} diubah menjadi ${nextStatus}.`
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal mengubah status pembayaran.'
      );
    }
  }

  async function handleUpdateOrderStatus(
    order: AdminOrder,
    nextStatus: AdminOrderStatus
  ) {
    setBannerError(null);
    try {
      let updatedOrder: AdminOrder;
      if (!demoMode && supabaseReady) {
        updatedOrder = await updateSupabaseOrderStatus(order, nextStatus);
        setOrders((prev) =>
          prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updatedOrder, prev));
      } else {
        updatedOrder = { ...order, statusPesanan: nextStatus };
        setOrders((prev) =>
          prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updatedOrder, prev));
      }

      const shouldAutoShowQr =
        nextStatus === 'Siap / Diantar' &&
        updatedOrder.metodePembayaran === 'QR' &&
        updatedOrder.statusPembayaran !== 'Lunas' &&
        updatedOrder.statusPembayaran !== 'Dibatalkan';

      if (shouldAutoShowQr) {
        setCashierQrOrder(updatedOrder);
        setBannerSuccess(
          `Pesanan ${order.kodeReferensi} siap — tampilkan QRIS TemanQRIS ke customer.`
        );
      } else {
        setBannerSuccess(
          `Status pesanan ${order.kodeReferensi} diubah menjadi ${nextStatus}.`
        );
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal mengubah status pesanan.'
      );
    }
  }

  async function handleConfirmCashierQrPayment(targetOrder: AdminOrder) {
    const alreadyLunas = targetOrder.statusPembayaran === 'Lunas';
    let confirmedOrder: AdminOrder = {
      ...targetOrder,
      metodePembayaran: 'QR',
      statusPembayaran: 'Lunas',
    };

    if (!alreadyLunas && !demoMode && supabaseReady) {
      confirmedOrder = await updateSupabasePaymentStatus(targetOrder, 'Lunas');
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === confirmedOrder.id ? confirmedOrder : o))
    );
    setCashflowEntries((prev) => syncOrderToCashflowList(confirmedOrder, prev));
    setCashierQrOrder(confirmedOrder);
    setBannerSuccess(
      `Pembayaran QRIS ${confirmedOrder.kodeReferensi} lunas dan masuk ke Arus Kas.`
    );
  }

  async function handleMarkCompletedFromQr(targetOrder: AdminOrder) {
    let completedOrder: AdminOrder = {
      ...targetOrder,
      statusPembayaran: 'Lunas',
      statusPesanan: 'Selesai',
    };

    if (!demoMode && supabaseReady) {
      completedOrder = await updateSupabaseOrderStatus(targetOrder, 'Selesai');
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === completedOrder.id ? completedOrder : o))
    );
    setCashflowEntries((prev) => syncOrderToCashflowList(completedOrder, prev));
    setCashierQrOrder(null);
    setBannerSuccess(
      `Pesanan ${completedOrder.kodeReferensi} lunas & selesai.`
    );
  }

  async function handleSaveFinancials(
    order: AdminOrder,
    patch: { shippingFee: number; discount: number; invoiceNote: string }
  ) {
    setBannerError(null);
    try {
      if (!demoMode && supabaseReady) {
        const updated = await updateSupabaseOrderFinancials(order, patch);
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
      } else {
        const { itemsSubtotal, totalAmount } = calculateOrderFinancials(
          order.items,
          patch.shippingFee,
          patch.discount
        );
        const updated: AdminOrder = {
          ...order,
          shippingFee: patch.shippingFee,
          discount: patch.discount,
          invoiceNote: patch.invoiceNote,
          itemsSubtotal,
          totalNumeric: totalAmount,
          totalFormatted: formatIDR(totalAmount),
        };
        setOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
        setCashflowEntries((prev) => syncOrderToCashflowList(updated, prev));
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal menyimpan rincian nota.'
      );
    }
  }

  async function handleDeleteOrder(orderId: string) {
    setBannerError(null);
    try {
      if (!demoMode && supabaseReady) {
        await deleteSupabaseAdminOrder(orderId);
      }
      setOrders((prev) => {
        const next = prev.filter((o) => o.id !== orderId);
        if (selectedInvoiceOrderId === orderId) {
          setSelectedInvoiceOrderId(next[0]?.id || '');
        }
        return next;
      });
      setCashflowEntries((prev) =>
        prev.filter((entry) => entry.linkedOrderId !== orderId)
      );
      setBannerSuccess('Pesanan berhasil dihapus.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal menghapus pesanan.'
      );
    }
  }

  async function handleAddCashflowEntry(
    entryInput: Omit<CashflowEntry, 'id' | 'createdAt' | 'linkedOrderId'>
  ) {
    setBannerError(null);
    if (!demoMode && supabaseReady) {
      const created = await createSupabaseCashflowEntry(entryInput);
      setCashflowEntries((prev) => [created, ...prev]);
      setBannerSuccess('Catatan arus kas tersimpan ke Supabase.');
    } else {
      const created: CashflowEntry = {
        ...entryInput,
        id: `CF-DEMO-${Date.now()}`,
        createdAt: new Date().toISOString(),
        linkedOrderId: null,
      };
      setCashflowEntries((prev) => [created, ...prev]);
      setBannerSuccess('Catatan arus kas ditambahkan (Demo).');
    }
  }

  async function handleDeleteCashflowEntry(entryId: string) {
    setBannerError(null);
    try {
      if (!demoMode && supabaseReady) {
        await deleteSupabaseCashflowEntry(entryId);
      }
      setCashflowEntries((prev) => prev.filter((e) => e.id !== entryId));
      setBannerSuccess('Catatan arus kas dihapus.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gagal menghapus catatan arus kas.'
      );
    }
  }

  async function handleAddAdminAccount(input: {
    fullName: string;
    email: string;
    password: string;
    createAuthCredentials: boolean;
  }): Promise<string> {
    if (demoMode) {
      if (adminAccounts.some((a) => a.email === input.email)) {
        throw new Error('Email ini sudah terdaftar sebagai admin.');
      }
      const created: AdminAccount = {
        email: input.email,
        fullName: input.fullName,
        role: 'admin',
        addedBy: 'owner@kopidshyt.id',
        createdAt: new Date().toISOString(),
      };
      setAdminAccounts((prev) => [...prev, created]);
      return `Akun admin ${created.email} ditambahkan (Mode Demo).`;
    }

    const res = await addAndRegisterAdminAccount({
      ...input,
      addedByEmail: session?.user?.email || 'owner',
    });
    setAdminAccounts((prev) => [...prev, res.account]);
    return res.note;
  }

  async function handleRemoveAdminAccount(email: string): Promise<void> {
    if (!demoMode && supabaseReady) {
      await removeSupabaseAdminAccount(email);
    }
    setAdminAccounts((prev) => prev.filter((a) => a.email !== email));
    setBannerSuccess(`Akses admin untuk ${email} telah dicabut.`);
  }

  async function handleImportOrders(rows: ParsedSpreadsheetRow[]): Promise<void> {
    setBannerError(null);
    if (!demoMode && supabaseReady) {
      const { importedOrders, syncedCashflowCount } =
        await importSupabaseAdminOrders(rows);
      if (importedOrders.length === 0) {
        setBannerSuccess(
          'Tidak ada transaksi baru yang ditambahkan (semua kode referensi sudah ada di database).'
        );
        return;
      }
      setOrders((prev) => {
        const merged = [...importedOrders, ...prev];
        merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return merged;
      });
      setCashflowEntries((prev) => {
        let next = prev;
        for (const ord of importedOrders) {
          next = syncOrderToCashflowList(ord, next);
        }
        return next;
      });
      setSelectedInvoiceOrderId((prev) => prev || importedOrders[0]?.id || '');
      setBannerSuccess(
        `${importedOrders.length} transaksi dari spreadsheet berhasil diimport (${syncedCashflowCount} transaksi Lunas otomatis masuk ke Arus Kas).`
      );
      return;
    }

    const demoImported: AdminOrder[] = rows.map((row, idx) => {
      const items = parsePesananString(row.pesanan, MENU_ITEMS);
      const parsedSubtotal = items.reduce((sum, i) => sum + i.subtotal, 0);
      const itemsSubtotal =
        parsedSubtotal > 0
          ? parsedSubtotal
          : Math.max(0, row.totalNumeric - row.shippingFee + row.discount);
      return {
        id: `demo-imp-${Date.now()}-${idx}`,
        createdAt: row.createdAt,
        kodeReferensi: row.kodeReferensi,
        nama: row.nama,
        whatsapp: row.whatsapp,
        pesanan: row.pesanan,
        items,
        itemsSubtotal,
        shippingFee: row.shippingFee,
        discount: row.discount,
        totalNumeric: row.totalNumeric,
        totalFormatted: row.totalFormatted,
        pengiriman: row.pengiriman,
        alamat: row.alamat,
        catatan: row.catatan,
        invoiceNote: row.invoiceNote,
        metodePembayaran: row.metodePembayaran,
        statusPembayaran: row.statusPembayaran,
        statusPesanan: row.statusPesanan,
        buktiPembayaran: row.buktiPembayaran,
      };
    });

    setOrders((prev) => {
      const merged = [...demoImported, ...prev];
      merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return merged;
    });
    setCashflowEntries((prev) => {
      let next = prev;
      for (const ord of demoImported) {
        next = syncOrderToCashflowList(ord, next);
      }
      return next;
    });
    setSelectedInvoiceOrderId((prev) => prev || demoImported[0]?.id || '');
    setBannerSuccess(
      `${demoImported.length} transaksi spreadsheet ditambahkan (Mode Demo).`
    );
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#5E544E]">
        Memeriksa sesi admin...
      </div>
    );
  }

  const isAuthenticated = Boolean((supabaseReady && session) || demoMode);

  if (!isAuthenticated) {
    return (
      <AdminLoginScreen
        supabaseConfigured={supabaseReady}
        hasAnyAdmin={hasAnyAdmin}
        rbacSchemaReady={rbacSchemaReady}
        onLogin={handleLogin}
        onRegisterFirstAdmin={handleRegisterFirstAdmin}
        onEnterDemoMode={handleEnterDemoMode}
        onBackToStorefront={onNavigateToStorefront}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1614]">
      <AdminHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenNewOrder={() => {
          setEditingOrder(null);
          setIsOrderModalOpen(true);
        }}
        onBackToStorefront={onNavigateToStorefront}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Toolbar Status Strip */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#E7E2DA] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-xs">
            {demoMode ? (
              <Database
                className="h-4 w-4 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[#15803D]"
                aria-hidden="true"
              />
            )}
            <p className="text-[#5E544E]">
              {demoMode ? (
                <>
                  <span className="font-semibold text-[#B45309]">Mode Demo</span>
                  {' · '}Data simulasi lokal (env Supabase belum diisi)
                </>
              ) : (
                <>
                  <span className="font-semibold text-[#15803D]">
                    Terhubung Live Supabase
                  </span>
                  {session?.user?.email ? ` · ${session.user.email}` : ''}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateToStorefront}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Storefront</span>
            </button>

            {demoMode ? (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Demo</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isLoadingData}
                onClick={() => void loadLiveSupabaseData(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDD6CC] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1A1614] hover:bg-[#EFEAE2] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isLoadingData ? 'Memuat...' : 'Tarik Ulang'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{demoMode ? 'Tutup Demo' : 'Keluar'}</span>
            </button>
          </div>
        </div>

        {bannerError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="font-semibold underline underline-offset-2 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {bannerSuccess && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#15803D]"
          >
            <span>{bannerSuccess}</span>
            <button
              type="button"
              onClick={() => setBannerSuccess(null)}
              className="font-semibold underline underline-offset-2 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {activeTab === 'sales' && (
          <SalesLogView
            orders={orders}
            onTogglePaymentStatus={handleTogglePaymentStatus}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onEditOrder={(order) => {
              setEditingOrder(order);
              setIsOrderModalOpen(true);
            }}
            onOpenInvoice={(orderId) => {
              setSelectedInvoiceOrderId(orderId);
              setActiveTab('invoice');
            }}
            onDeleteOrder={handleDeleteOrder}
            onOpenNewOrder={() => {
              setEditingOrder(null);
              setIsOrderModalOpen(true);
            }}
            onOpenImport={() => setIsImportModalOpen(true)}
            onOpenCashierQr={(order) => setCashierQrOrder(order)}
            onExportCSV={exportOrdersToCSV}
            onExportXLSX={() =>
              exportWorkbookToXLSX(
                orders,
                productBreakdown,
                cashflowSummary.rows
              )
            }
          />
        )}

        {activeTab === 'products' && <ProductBreakdownView orders={orders} />}

        {activeTab === 'cashflow' && (
          <CashflowView
            entries={cashflowEntries}
            onAddEntry={handleAddCashflowEntry}
            onDeleteEntry={handleDeleteCashflowEntry}
          />
        )}

        {activeTab === 'invoice' && (
          <InvoiceGeneratorView
            orders={orders}
            selectedOrderId={selectedInvoiceOrderId}
            onSelectOrderId={setSelectedInvoiceOrderId}
            onSaveFinancials={handleSaveFinancials}
            onTogglePaymentStatus={handleTogglePaymentStatus}
            onUpdateOrderStatus={handleUpdateOrderStatus}
          />
        )}

        {activeTab === 'admins' && (
          <AdminAccountsView
            accounts={adminAccounts}
            currentUserEmail={
              demoMode ? 'owner@kopidshyt.id' : session?.user?.email || ''
            }
            rbacSchemaReady={rbacSchemaReady}
            demoMode={demoMode}
            onAddAdmin={handleAddAdminAccount}
            onRemoveAdmin={handleRemoveAdminAccount}
          />
        )}
      </main>

      <footer className="border-t border-[#E7E2DA] bg-white/70 py-5">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 px-4 text-xs text-[#6E635C] sm:flex-row sm:px-6 lg:px-8">
          <p>
            <span className="font-semibold text-[#1A1614]">Kopi D&apos;SHYT Admin</span>
            {' · '}Pre-Order &amp; Kas Operasional
          </p>
          <button
            type="button"
            onClick={onNavigateToStorefront}
            className="font-medium text-[#1A1614] underline underline-offset-4 hover:text-[#C2410C] cursor-pointer"
          >
            Buka Halaman Pre-Order Pelanggan
          </button>
        </div>
      </footer>

      <OrderFormModal
        isOpen={isOrderModalOpen}
        editingOrder={editingOrder}
        onClose={() => {
          setIsOrderModalOpen(false);
          setEditingOrder(null);
        }}
        onSave={handleSaveOrder}
      />

      <ImportOrdersModal
        isOpen={isImportModalOpen}
        existingOrders={orders}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportOrders}
      />

      <CashierQrModal
        order={cashierQrOrder}
        accessToken={session?.access_token}
        demoMode={demoMode}
        onClose={() => setCashierQrOrder(null)}
        onPaymentConfirmed={handleConfirmCashierQrPayment}
        onMarkCompletedAndClose={handleMarkCompletedFromQr}
        onOpenInvoice={(orderId) => {
          setSelectedInvoiceOrderId(orderId);
          setActiveTab('invoice');
        }}
      />
    </div>
  );
}
