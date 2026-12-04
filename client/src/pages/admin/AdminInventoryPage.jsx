import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  History,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  adjustInventoryStock,
  createInventoryLocation,
  createStockReservation,
  expireStockReservations,
  getInventoryLevels,
  getInventoryLocations,
  getInventoryMovements,
  getInventoryReport,
  releaseStockReservation,
  transferInventoryStock,
  updateInventoryLocation,
} from '../../services/inventoryService.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError, formatDateTime } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const TABS = [
  { id: 'levels', label: 'Stock Levels', icon: PackageCheck },
  { id: 'movements', label: 'Movement Ledger', icon: History },
  { id: 'locations', label: 'Locations & Warehouses', icon: MapPin },
  { id: 'reservations', label: 'Stock Reservations', icon: Clock },
];

const MOVEMENT_TYPE_BADGE = {
  initial_seed: 'neutral',
  receipt: 'success',
  return_restock: 'success',
  transfer_in: 'brand',
  transfer_out: 'warning',
  adjustment: 'brand',
  count_reconciliation: 'brand',
  reservation: 'warning',
  reservation_release: 'neutral',
  fulfillment_deduction: 'neutral',
  damage: 'danger',
  damage_recovery: 'success',
};

export default function AdminInventoryPage() {
  const toast = useToast();
  const { formatMoney } = useSettings();

  const [activeTab, setActiveTab] = useState('levels');
  const [locations, setLocations] = useState([]);
  const [report, setReport] = useState(null);
  const [levels, setLevels] = useState([]);
  const [levelsMeta, setLevelsMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [movements, setMovements] = useState([]);
  const [movementsMeta, setMovementsMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [locationFilter, setLocationFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 300);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const [levelsPage, setLevelsPage] = useState(1);
  const [movementsPage, setMovementsPage] = useState(1);

  // Modals
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    mode: 'delta',
    quantity: '0',
    reorderPoint: '5',
    reason: '',
  });
  const [savingAdjust, setSavingAdjust] = useState(false);

  const [transferTarget, setTransferTarget] = useState(null);
  const [transferForm, setTransferForm] = useState({
    fromLocationId: '',
    toLocationId: '',
    quantity: '1',
    reason: '',
  });
  const [savingTransfer, setSavingTransfer] = useState(false);

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [newLocation, setNewLocation] = useState({
    code: '',
    name: '',
    type: 'warehouse',
    isDefault: false,
  });
  const [savingLocation, setSavingLocation] = useState(false);

  const [reservationTarget, setReservationTarget] = useState(null);
  const [reservationForm, setReservationForm] = useState({
    quantity: '1',
    expiresInMinutes: '30',
    notes: '',
  });
  const [savingReservation, setSavingReservation] = useState(false);

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [locs, rep, lvls, movs] = await Promise.all([
        getInventoryLocations(),
        getInventoryReport(),
        getInventoryLevels({
          locationId: locationFilter || undefined,
          search: debouncedSearch || undefined,
          lowStockOnly: lowStockOnly ? 'true' : undefined,
          page: levelsPage,
          limit: 20,
        }),
        getInventoryMovements({
          locationId: locationFilter || undefined,
          movementType: movementTypeFilter,
          search: debouncedSearch || undefined,
          page: movementsPage,
          limit: 25,
        }),
      ]);
      setLocations(locs);
      setReport(rep);
      setLevels(lvls.levels);
      setLevelsMeta(lvls.meta);
      setMovements(movs.movements);
      setMovementsMeta(movs.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load inventory operations data.'));
    } finally {
      setLoading(false);
    }
  }, [locationFilter, debouncedSearch, lowStockOnly, levelsPage, movementTypeFilter, movementsPage]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  const handleOpenAdjust = (row, defaultMode = 'delta') => {
    setAdjustTarget(row);
    setAdjustForm({
      mode: defaultMode,
      quantity: defaultMode === 'count' ? String(row.onHandQuantity) : '0',
      reorderPoint: String(row.reorderPoint ?? 5),
      reason: '',
    });
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSavingAdjust(true);
    try {
      await adjustInventoryStock({
        locationId: adjustTarget.locationId,
        productId: adjustTarget.productId,
        variantId: adjustTarget.variantId || null,
        mode: adjustForm.mode,
        quantity: parseInt(adjustForm.quantity, 10),
        reorderPoint: parseInt(adjustForm.reorderPoint, 10),
        reason: adjustForm.reason.trim(),
      });
      toast.success('Stock adjusted and recorded in audit ledger.');
      setAdjustTarget(null);
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Stock adjustment failed.'));
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleOpenTransfer = (row) => {
    const otherLoc = locations.find((l) => l.id !== row.locationId && l.isActive);
    setTransferTarget(row);
    setTransferForm({
      fromLocationId: String(row.locationId),
      toLocationId: otherLoc ? String(otherLoc.id) : '',
      quantity: '1',
      reason: '',
    });
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!transferTarget) return;
    setSavingTransfer(true);
    try {
      const res = await transferInventoryStock({
        fromLocationId: Number(transferForm.fromLocationId),
        toLocationId: Number(transferForm.toLocationId),
        productId: transferTarget.productId,
        variantId: transferTarget.variantId || null,
        quantity: parseInt(transferForm.quantity, 10),
        reason: transferForm.reason.trim() || undefined,
      });
      toast.success(res.message);
      setTransferTarget(null);
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Transfer failed.'));
    } finally {
      setSavingTransfer(false);
    }
  };

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    setSavingLocation(true);
    try {
      await createInventoryLocation({
        code: newLocation.code.trim().toUpperCase(),
        name: newLocation.name.trim(),
        type: newLocation.type,
        isDefault: newLocation.isDefault,
      });
      toast.success('Warehouse / Store location added.');
      setLocationModalOpen(false);
      setNewLocation({ code: '', name: '', type: 'warehouse', isDefault: false });
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not add location.'));
    } finally {
      setSavingLocation(false);
    }
  };

  const handleToggleLocationActive = async (loc) => {
    try {
      await updateInventoryLocation(loc.id, { isActive: !loc.isActive });
      toast.success(`Location "${loc.name}" ${loc.isActive ? 'deactivated' : 'activated'}.`);
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update location.'));
    }
  };

  const handleCreateReservation = async (e) => {
    e.preventDefault();
    if (!reservationTarget) return;
    setSavingReservation(true);
    try {
      await createStockReservation({
        locationId: reservationTarget.locationId,
        productId: reservationTarget.productId,
        variantId: reservationTarget.variantId || null,
        quantity: parseInt(reservationForm.quantity, 10),
        expiresInMinutes: parseInt(reservationForm.expiresInMinutes, 10) || 30,
        notes: reservationForm.notes.trim() || undefined,
      });
      toast.success('Timed stock reservation hold placed.');
      setReservationTarget(null);
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not place stock reservation.'));
    } finally {
      setSavingReservation(false);
    }
  };

  const handleReleaseReservation = async (id) => {
    try {
      await releaseStockReservation(id);
      toast.success('Reservation released back to available stock.');
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to release reservation.'));
    }
  };

  const handleExpireSweep = async () => {
    try {
      const res = await expireStockReservations();
      toast.info(res.message);
      loadCoreData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to run expiration sweep.'));
    }
  };

  const summary = report?.summary;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Inventory Operations &amp; Ledger
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Track on-hand, reserved, unavailable, and incoming warehouse stock with an immutable audit trail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExpireSweep}>
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Release Expired Holds
          </Button>
          <Button variant="outline" size="sm" onClick={loadCoreData}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setLocationModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Location
          </Button>
        </div>
      </div>

      {/* Valuation & Stock Health Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">On-Hand</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-slate-900">
              {summary.totalOnHandUnits}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Available</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-700">
              {summary.totalAvailableUnits}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Reserved</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-amber-700">
              {summary.totalReservedUnits}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Incoming (PO)</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-brand-700">
              {summary.totalIncomingUnits}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Damaged / Hold</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-red-600">
              {summary.totalUnavailableUnits}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cost Valuation</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-slate-900">
              {formatMoney(summary.totalCostValue)}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-stone-200">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filters Row (for Levels & Movements tabs) */}
      {(activeTab === 'levels' || activeTab === 'movements') && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Input
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setLevelsPage(1);
              setMovementsPage(1);
            }}
            placeholder="Search SKU, product name, reason..."
            leftIcon={<Search className="h-4 w-4" />}
            inputClassName="h-9 text-xs"
          />

          <Select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setLevelsPage(1);
              setMovementsPage(1);
            }}
            selectClassName="h-9 text-xs"
          >
            <option value="">All Locations</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name} ({loc.code})
              </option>
            ))}
          </Select>

          {activeTab === 'levels' ? (
            <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => {
                  setLowStockOnly(e.target.checked);
                  setLevelsPage(1);
                }}
                className="h-4 w-4 rounded border-stone-300 text-brand-600"
              />
              Low-stock / out-of-stock rows only
            </label>
          ) : (
            <Select
              value={movementTypeFilter}
              onChange={(e) => {
                setMovementTypeFilter(e.target.value);
                setMovementsPage(1);
              }}
              selectClassName="h-9 text-xs"
            >
              <option value="all">All Movement Types</option>
              <option value="receipt">Supplier Receipt</option>
              <option value="adjustment">Manual Adjustment</option>
              <option value="count_reconciliation">Count Reconciliation</option>
              <option value="transfer_in">Transfer In</option>
              <option value="transfer_out">Transfer Out</option>
              <option value="reservation">Stock Reservation</option>
              <option value="reservation_release">Reservation Release</option>
              <option value="fulfillment_deduction">Fulfillment Deduction</option>
              <option value="return_restock">Return Restock</option>
              <option value="damage">Damaged / Quarantined</option>
              <option value="damage_recovery">Damage Recovered</option>
              <option value="initial_seed">Initial Seed</option>
            </Select>
          )}
        </div>
      )}

      {/* Main Tab Body */}
      {loading ? (
        <LoadingSpinner label="Loading inventory data..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCoreData} />
      ) : activeTab === 'levels' ? (
        levels.length === 0 ? (
          <EmptyState title="No inventory rows match your filters" />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Item &amp; SKU</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">On-Hand</th>
                    <th className="px-4 py-3 text-right">Reserved</th>
                    <th className="px-4 py-3 text-right">Damaged</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Incoming</th>
                    <th className="px-4 py-3 text-right">Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-slate-700">
                  {levels.map((row) => (
                    <tr key={row.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{row.productName}</p>
                        {row.variantTitle && (
                          <p className="text-[11px] font-medium text-brand-700">{row.variantTitle}</p>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">SKU: {row.sku}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-800">{row.locationName}</span>
                        <span className="block font-mono text-[10px] text-slate-400">
                          {row.locationCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {row.onHandQuantity}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                        {row.reservedQuantity}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-red-600">
                        {row.unavailableQuantity}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.availableQuantity === 0 ? (
                          <Badge variant="danger">0</Badge>
                        ) : row.isLowStock ? (
                          <Badge variant="warning">{row.availableQuantity} Low</Badge>
                        ) : (
                          <span className="font-bold text-emerald-700">{row.availableQuantity}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-brand-700">
                        {row.incomingQuantity > 0 ? `+${row.incomingQuantity}` : '0'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenAdjust(row, 'delta')}
                          >
                            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                            Adjust
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenTransfer(row)}
                            disabled={row.availableQuantity <= 0 || locations.filter((l) => l.isActive).length < 2}
                          >
                            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                            Transfer
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setReservationTarget(row);
                              setReservationForm({ quantity: '1', expiresInMinutes: '30', notes: '' });
                            }}
                            disabled={row.availableQuantity <= 0}
                          >
                            Hold
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 pb-4">
              <Pagination
                page={levelsMeta.page}
                totalPages={levelsMeta.totalPages}
                total={levelsMeta.total}
                itemLabel="SKU locations"
                onPageChange={setLevelsPage}
                className="mt-0"
              />
            </div>
          </div>
        )
      ) : activeTab === 'movements' ? (
        movements.length === 0 ? (
          <EmptyState title="No inventory movements recorded yet" />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Item &amp; SKU</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">On-Hand Change</th>
                    <th className="px-4 py-3">Reason &amp; Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-slate-700">
                  {movements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {formatDateTime(mov.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={MOVEMENT_TYPE_BADGE[mov.movementType] || 'neutral'}>
                          {mov.movementType.replaceAll('_', ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{mov.productName}</p>
                        <span className="font-mono text-[11px] text-slate-400">{mov.sku}</span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">{mov.locationName}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span
                          className={`font-bold ${
                            mov.quantityDelta > 0
                              ? 'text-emerald-700'
                              : mov.quantityDelta < 0
                                ? 'text-red-600'
                                : 'text-slate-500'
                          }`}
                        >
                          {mov.quantityDelta > 0 ? `+${mov.quantityDelta}` : mov.quantityDelta}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {mov.previousOnHand} &rarr; {mov.resultingOnHand} on hand
                          {mov.reservedDelta !== 0 && ` (res ${mov.reservedDelta > 0 ? `+${mov.reservedDelta}` : mov.reservedDelta})`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-xs text-slate-700">{mov.reason || '—'}</p>
                        <span className="text-[10px] text-slate-400">
                          {mov.actorName ? `By ${mov.actorName}` : 'System'}
                          {mov.referenceId ? ` · Ref #${mov.referenceId}` : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 pb-4">
              <Pagination
                page={movementsMeta.page}
                totalPages={movementsMeta.totalPages}
                total={movementsMeta.total}
                itemLabel="ledger events"
                onPageChange={setMovementsPage}
                className="mt-0"
              />
            </div>
          </div>
        )
      ) : activeTab === 'locations' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => (
            <div
              key={loc.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-400">{loc.code}</span>
                    <h3 className="font-display text-base font-bold text-slate-900">{loc.name}</h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {loc.isDefault && <Badge variant="brand">Default</Badge>}
                    <Badge variant={loc.isActive ? 'success' : 'neutral'}>
                      {loc.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
                <p className="mt-2 text-xs capitalize text-slate-500">Type: {loc.type.replace('_', ' ')}</p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-stone-50 p-3 text-center text-xs">
                  <div>
                    <span className="block text-slate-400">SKUs</span>
                    <strong className="font-display text-slate-900">{loc.skuCount ?? 0}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">On-Hand</span>
                    <strong className="font-display text-slate-900">{loc.onHandTotal ?? 0}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Available</span>
                    <strong className="font-display text-emerald-700">{loc.availableTotal ?? 0}</strong>
                  </div>
                </div>
              </div>

              {!loc.isDefault && (
                <div className="mt-4 border-t border-stone-100 pt-3 text-right">
                  <Button size="sm" variant="outline" onClick={() => handleToggleLocationActive(loc)}>
                    {loc.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
          {!report?.activeReservations?.length ? (
            <EmptyState
              title="No active stock reservations"
              description="Order holds and manual timed reservations appear here until fulfilled or released."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Item &amp; SKU</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3">Type / Expiry</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {report.activeReservations.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{r.productName}</p>
                        <span className="font-mono text-[11px] text-slate-400">{r.sku}</span>
                      </td>
                      <td className="px-4 py-3">{r.locationName}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{r.quantity}</td>
                      <td className="px-4 py-3">
                        {r.orderId ? (
                          <Badge variant="brand">Order #{r.orderId}</Badge>
                        ) : (
                          <span className="text-amber-700">
                            Expires {r.expiresAt ? formatDateTime(r.expiresAt) : 'Manually'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{r.notes || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {!r.orderId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleReleaseReservation(r.id)}
                          >
                            Release Hold
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Adjust / Reconcile / Damage Modal */}
      {adjustTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Adjust warehouse inventory"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Inventory Adjustment &amp; Count
                </h3>
                <p className="text-xs text-slate-500">
                  {adjustTarget.productName} ({adjustTarget.sku}) · {adjustTarget.locationName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-3.5">
              <Select
                label="Operation Mode"
                value={adjustForm.mode}
                onChange={(e) => setAdjustForm({ ...adjustForm, mode: e.target.value })}
              >
                <option value="delta">Adjust On-Hand Stock (+/- Delta)</option>
                <option value="count">Physical Stock Count Reconciliation (Exact Total)</option>
                <option value="receipt">Direct Stock Receipt (+ Units)</option>
                <option value="damage">Quarantine Damaged / Unavailable Units</option>
                <option value="recover">Recover Units from Unavailable Back to Sellable</option>
              </Select>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={adjustForm.mode === 'count' ? 'Counted Physical Total' : 'Quantity'}
                  type="number"
                  required
                  value={adjustForm.quantity}
                  onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                />
                <Input
                  label="Low-Stock Reorder Point"
                  type="number"
                  min="0"
                  value={adjustForm.reorderPoint}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reorderPoint: e.target.value })}
                />
              </div>

              <Input
                label="Audit Reason (Required) *"
                required
                value={adjustForm.reason}
                onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                placeholder="e.g. Q4 cycle count variance, crushed box inspection..."
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setAdjustTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingAdjust}>
                  Commit Ledger Entry
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Stock Modal */}
      {transferTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Transfer stock between locations"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Transfer Inventory Between Locations
                </h3>
                <p className="text-xs text-slate-500">
                  {transferTarget.productName} · Max {transferTarget.availableQuantity} available
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-3.5">
              <Select
                label="Destination Location *"
                required
                value={transferForm.toLocationId}
                onChange={(e) => setTransferForm({ ...transferForm, toLocationId: e.target.value })}
              >
                {locations
                  .filter((l) => l.isActive && l.id !== transferTarget.locationId)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
              </Select>

              <Input
                label="Units to Transfer *"
                type="number"
                min="1"
                max={transferTarget.availableQuantity}
                required
                value={transferForm.quantity}
                onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
              />

              <Input
                label="Transfer Note"
                value={transferForm.reason}
                onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                placeholder="Showroom replenishment"
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setTransferTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingTransfer}>
                  Transfer Stock
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Timed Reservation Modal */}
      {reservationTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reserve stock hold"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Place Timed Reservation Hold</h3>
            <p className="mt-1 text-xs text-slate-500">
              {reservationTarget.productName} · {reservationTarget.availableQuantity} available
            </p>
            <form onSubmit={handleCreateReservation} className="mt-4 space-y-3">
              <Input
                label="Reserve Quantity *"
                type="number"
                min="1"
                max={reservationTarget.availableQuantity}
                required
                value={reservationForm.quantity}
                onChange={(e) =>
                  setReservationForm({ ...reservationForm, quantity: e.target.value })
                }
              />
              <Input
                label="Expiration (minutes) *"
                type="number"
                min="1"
                required
                value={reservationForm.expiresInMinutes}
                onChange={(e) =>
                  setReservationForm({ ...reservationForm, expiresInMinutes: e.target.value })
                }
              />
              <Input
                label="Notes"
                value={reservationForm.notes}
                onChange={(e) => setReservationForm({ ...reservationForm, notes: e.target.value })}
                placeholder="VIP phone hold or event allocation"
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setReservationTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingReservation}>
                  Reserve Units
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Location Modal */}
      {locationModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create inventory location"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">
              Add Warehouse or Store Location
            </h3>
            <form onSubmit={handleCreateLocation} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Location Code *"
                  required
                  value={newLocation.code}
                  onChange={(e) => setNewLocation({ ...newLocation, code: e.target.value })}
                  placeholder="WH-EAST"
                  inputClassName="font-mono uppercase"
                />
                <Select
                  label="Facility Type"
                  value={newLocation.type}
                  onChange={(e) => setNewLocation({ ...newLocation, type: e.target.value })}
                >
                  <option value="warehouse">Warehouse</option>
                  <option value="store">Retail Store</option>
                  <option value="fulfillment_hub">Fulfillment Hub</option>
                </Select>
              </div>
              <Input
                label="Facility Name *"
                required
                value={newLocation.name}
                onChange={(e) => setNewLocation({ ...newLocation, name: e.target.value })}
                placeholder="East Coast Regional Hub"
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setLocationModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingLocation}>
                  Create Location
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
