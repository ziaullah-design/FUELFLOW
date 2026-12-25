import { useCallback, useEffect, useState } from 'react';
import {
  disableDemoMode,
  enableDemoMode,
  isDemoMode,
  restoreSession,
  setAccessToken,
  setSessionExpiredHandler,
} from '../api/client';
import {
  authApi,
  creditApi,
  expensesApi,
  inventoryApi,
  nozzlesApi,
  reportsApi,
  salesApi,
  shiftsApi,
  stationApi,
  suppliersApi,
} from '../api/fuelflowApi';
import type {
  AuthUser,
  CreditTxApi,
  CustomerApi,
  DeliveryApi,
  ExpenseApi,
  FuelProductApi,
  NozzleApi,
  ReportsSummaryApi,
  SaleRecordApi,
  ShiftApi,
  StationInfo,
  SupplierApi,
  TankApi,
} from '../api/types';

export function useFuelFlowApiStore() {
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [station, setStation] = useState<StationInfo | null>(null);
  const [products, setProducts] = useState<FuelProductApi[]>([]);
  const [tanks, setTanks] = useState<TankApi[]>([]);
  const [nozzles, setNozzles] = useState<NozzleApi[]>([]);
  const [shifts, setShifts] = useState<ShiftApi[]>([]);
  const [sales, setSales] = useState<SaleRecordApi[]>([]);
  const [expenses, setExpenses] = useState<ExpenseApi[]>([]);
  const [customers, setCustomers] = useState<CustomerApi[]>([]);
  const [creditTxs, setCreditTxs] = useState<CreditTxApi[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierApi[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryApi[]>([]);
  const [summary, setSummary] = useState<ReportsSummaryApi | null>(null);

  const clearState = useCallback(() => {
    setStation(null);
    setProducts([]);
    setTanks([]);
    setNozzles([]);
    setShifts([]);
    setSales([]);
    setExpenses([]);
    setCustomers([]);
    setCreditTxs([]);
    setSuppliers([]);
    setDeliveries([]);
    setSummary(null);
  }, []);

  const loadStationData = useCallback(async (user: AuthUser) => {
    setLoadingData(true);
    setDataError(null);
    const perms = new Set(user.permissions);

    try {
      const results = await Promise.allSettled([
        perms.has('dashboard:view') ? stationApi.getProfile() : Promise.resolve(null),
        perms.has('inventory:view') ? inventoryApi.listProducts() : Promise.resolve([]),
        perms.has('inventory:view') ? inventoryApi.listTanks() : Promise.resolve([]),
        perms.has('nozzle:view') ? nozzlesApi.list() : Promise.resolve([]),
        perms.has('shift:view') ? shiftsApi.list() : Promise.resolve([]),
        perms.has('sales:view') ? salesApi.list() : Promise.resolve([]),
        perms.has('expense:view') ? expensesApi.list() : Promise.resolve([]),
        perms.has('credit:view') ? creditApi.listCustomers() : Promise.resolve([]),
        perms.has('credit:view') ? creditApi.listTransactions() : Promise.resolve([]),
        perms.has('supplier:view') ? suppliersApi.list() : Promise.resolve([]),
        perms.has('inventory:view') ? inventoryApi.listDeliveries() : Promise.resolve([]),
        perms.has('reports:view') ? reportsApi.summary() : Promise.resolve(null),
      ]);

      const val = <T,>(idx: number, fallback: T): T =>
        results[idx].status === 'fulfilled' ? (results[idx].value as T) : fallback;

      setStation(val(0, null));
      setProducts(val(1, []));
      setTanks(val(2, []));
      setNozzles(val(3, []));
      setShifts(val(4, []));
      setSales(val(5, []));
      setExpenses(val(6, []));
      setCustomers(val(7, []));
      setCreditTxs(val(8, []));
      setSuppliers(val(9, []));
      setDeliveries(val(10, []));
      setSummary(val(11, null));

      const firstError = results.find((r) => r.status === 'rejected');
      if (firstError && firstError.status === 'rejected') {
        const msg =
          firstError.reason instanceof Error
            ? firstError.reason.message
            : 'Some station data failed to load.';
        setDataError(msg);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null);
      setCurrentUser(null);
      clearState();
      setSessionNotice('Your session expired. Please sign in again.');
    });

    let active = true;
    (async () => {
      try {
        const restored = await restoreSession();
        if (restored && active) {
          const user = await authApi.me();
          if (active) {
            setCurrentUser(user);
            await loadStationData(user);
          }
        }
      } catch {
        setAccessToken(null);
        if (active) setCurrentUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    })();

    return () => {
      active = false;
      setSessionExpiredHandler(null);
    };
  }, [clearState, loadStationData]);

  const login = async (username: string, password: string) => {
    setSessionNotice(null);
    disableDemoMode();
    const res = await authApi.login(username, password);
    setAccessToken(res.accessToken);
    setCurrentUser(res.user);
    await loadStationData(res.user);
  };

  const enterDemoMode = async (empty = false) => {
    setSessionNotice(null);
    enableDemoMode();
    const res = await authApi.login(empty ? 'demo.empty' : 'demo.admin', 'demo');
    setAccessToken(res.accessToken);
    setCurrentUser(res.user);
    await loadStationData(res.user);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      disableDemoMode();
      setAccessToken(null);
      setCurrentUser(null);
      clearState();
    }
  };

  const refreshAll = async () => {
    if (currentUser) {
      const freshUser = await authApi.me();
      setCurrentUser(freshUser);
      await loadStationData(freshUser);
    }
  };

  return {
    authChecking,
    currentUser,
    sessionNotice,
    isDemo: isDemoMode(),
    loadingData,
    dataError,
    station,
    products,
    tanks,
    nozzles,
    shifts,
    sales,
    expenses,
    customers,
    creditTxs,
    suppliers,
    deliveries,
    summary,
    login,
    enterDemoMode,
    logout,
    refreshAll,
  };
}
