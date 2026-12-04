import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  Edit2,
  FileText,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createPurchaseOrder,
  createSupplier,
  getInventoryLocations,
  getPurchaseOrderById,
  getPurchaseOrders,
  getSuppliers,
  receivePurchaseOrderGoods,
  updatePurchaseOrderStatus,
  updateSupplier,
} from '../../services/inventoryService.js';
import { getAdminProductDetail, getAdminProducts } from '../../services/adminService.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError, formatDate } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const PO_STATUS_BADGE = {
  draft: 'neutral',
  ordered: 'brand',
  partially_received: 'warning',
  received: 'success',
  cancelled: 'danger',
};

export default function AdminPurchasingPage() {
  const toast = useToast();
  const { formatMoney } = useSettings();

  const [activeTab, setActiveTab] = useState('orders');
  const [suppliers, setSuppliers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [catalogOptions, setCatalogOptions] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 300);
  const [page, setPage] = useState(1);

  // Create PO Modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplierId: '',
    locationId: '',
    status: 'ordered',
    supplierReference: '',
    expectedDeliveryDate: '',
    notes: '',
    items: [{ productId: '', variantId: '', quantityOrdered: '10', unitCost: '25.00' }],
  });
  const [variantChoicesMap, setVariantChoicesMap] = useState({});
  const [savingPo, setSavingPo] = useState(false);

  // Receive PO Modal
  const [receivingPo, setReceivingPo] = useState(null);
  const [receiveLines, setReceiveLines] = useState([]);
  const [receiveNotes, setReceiveNotes] = useState('');
  const [submittingReceive, setSubmittingReceive] = useState(false);

  // Supplier Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState({
    code: '',
    name: '',
    contactName: '',
    email: '',
    phone: '',
    paymentTerms: 'Net 30',
    leadTimeDays: '7',
    notes: '',
  });
  const [savingSupplier, setSavingSupplier] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [supList, locList, poRes, prodRes] = await Promise.all([
        getSuppliers(),
        getInventoryLocations(),
        getPurchaseOrders({
          status: statusFilter,
          search: debouncedSearch || undefined,
          page,
          limit: 15,
        }),
        getAdminProducts({ status: 'active', limit: 100 }),
      ]);
      setSuppliers(supList);
      setLocations(locList);
      setPurchaseOrders(poRes.purchaseOrders);
      setMeta(poRes.meta);
      setCatalogOptions(prodRes.products || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load suppliers and purchase orders.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadVariantsForProduct = async (productId) => {
    if (!productId || variantChoicesMap[productId]) return;
    try {
      const detail = await getAdminProductDetail(productId);
      setVariantChoicesMap((prev) => ({
        ...prev,
        [productId]: (detail.variants || []).filter((v) => v.isActive),
      }));
    } catch {
      // Ignore lookup failures smoothly
    }
  };

  const handleOpenNewPo = () => {
    const firstProd = catalogOptions[0];
    if (firstProd?.hasVariants) {
      loadVariantsForProduct(firstProd.id);
    }
    setPoForm({
      supplierId: suppliers[0]?.id ? String(suppliers[0].id) : '',
      locationId: locations.find((l) => l.isDefault)?.id
        ? String(locations.find((l) => l.isDefault).id)
        : locations[0]?.id
          ? String(locations[0].id)
          : '',
      status: 'ordered',
      supplierReference: '',
      expectedDeliveryDate: '',
      notes: '',
      items: [
        {
          productId: firstProd ? String(firstProd.id) : '',
          variantId: '',
          quantityOrdered: '10',
          unitCost: firstProd?.costPrice ? String(firstProd.costPrice) : '25.00',
        },
      ],
    });
    setPoModalOpen(true);
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setSavingPo(true);
    try {
      const payload = {
        supplierId: Number(poForm.supplierId),
        locationId: Number(poForm.locationId),
        status: poForm.status,
        supplierReference: poForm.supplierReference.trim() || undefined,
        expectedDeliveryDate: poForm.expectedDeliveryDate || undefined,
        notes: poForm.notes.trim() || undefined,
        items: poForm.items.map((line) => ({
          productId: Number(line.productId),
          ...(line.variantId ? { variantId: Number(line.variantId) } : {}),
          quantityOrdered: parseInt(line.quantityOrdered, 10),
          unitCost: parseFloat(line.unitCost),
        })),
      };
      const created = await createPurchaseOrder(payload);
      toast.success(`Purchase Order ${created.poNumber} created.`);
      setPoModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create purchase order.'));
    } finally {
      setSavingPo(false);
    }
  };

  const handleOpenReceiveModal = async (po) => {
    try {
      const detail = await getPurchaseOrderById(po.id);
      setReceivingPo(detail);
      setReceiveLines(
        detail.items.map((item) => ({
          itemId: item.id,
          sku: item.sku,
          productName: item.productName,
          remainingQuantity: item.remainingQuantity,
          acceptedQuantity: String(item.remainingQuantity),
          damagedQuantity: '0',
          unitCost: String(item.unitCost),
        }))
      );
      setReceiveNotes('');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load PO line items.'));
    }
  };

  const handleReceiveSubmit = async (e) => {
    e.preventDefault();
    if (!receivingPo) return;

    const linesToReceive = receiveLines
      .map((l) => ({
        itemId: l.itemId,
        acceptedQuantity: Math.max(0, parseInt(l.acceptedQuantity, 10) || 0),
        damagedQuantity: Math.max(0, parseInt(l.damagedQuantity, 10) || 0),
        unitCost: parseFloat(l.unitCost),
      }))
      .filter((l) => l.acceptedQuantity + l.damagedQuantity > 0);

    if (linesToReceive.length === 0) {
      toast.error('Enter at least 1 accepted or damaged unit to receive.');
      return;
    }

    setSubmittingReceive(true);
    try {
      const updated = await receivePurchaseOrderGoods(receivingPo.id, {
        items: linesToReceive,
        notes: receiveNotes.trim() || undefined,
      });
      toast.success(`Goods received on ${updated.poNumber} (${updated.status}).`);
      setReceivingPo(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to record purchase order receiving.'));
    } finally {
      setSubmittingReceive(false);
    }
  };

  const handleStatusChange = async (po, nextStatus) => {
    try {
      await updatePurchaseOrderStatus(po.id, nextStatus);
      toast.success(`${po.poNumber} marked as ${nextStatus}.`);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Status update failed.'));
    }
  };

  const handleOpenSupplierModal = (sup = null) => {
    setEditingSupplier(sup);
    setSupplierForm(
      sup
        ? {
            code: sup.code || '',
            name: sup.name,
            contactName: sup.contactName || '',
            email: sup.email || '',
            phone: sup.phone || '',
            paymentTerms: sup.paymentTerms || '',
            leadTimeDays: String(sup.leadTimeDays ?? 7),
            notes: sup.notes || '',
          }
        : {
            code: '',
            name: '',
            contactName: '',
            email: '',
            phone: '',
            paymentTerms: 'Net 30',
            leadTimeDays: '7',
            notes: '',
          }
    );
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      const payload = {
        code: supplierForm.code.trim() || null,
        name: supplierForm.name.trim(),
        contactName: supplierForm.contactName.trim() || null,
        email: supplierForm.email.trim() || null,
        phone: supplierForm.phone.trim() || null,
        paymentTerms: supplierForm.paymentTerms.trim() || null,
        leadTimeDays: parseInt(supplierForm.leadTimeDays, 10) || 7,
        notes: supplierForm.notes.trim() || null,
      };
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, payload);
        toast.success(`Supplier "${payload.name}" updated.`);
      } else {
        await createSupplier(payload);
        toast.success(`Supplier "${payload.name}" created.`);
      }
      setSupplierModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save supplier.'));
    } finally {
      setSavingSupplier(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Suppliers &amp; Purchase Orders
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Create wholesale purchase orders, track expected incoming inventory, and receive goods into warehouses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleOpenSupplierModal(null)}>
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Add Supplier
          </Button>
          <Button size="sm" onClick={handleOpenNewPo}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Purchase Order
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-stone-200">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'orders'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Purchase Orders ({meta.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('suppliers')}
          className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'suppliers'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          Suppliers ({suppliers.length})
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading purchasing records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : activeTab === 'orders' ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search PO number, supplier, ref..."
              leftIcon={<Search className="h-4 w-4" />}
              inputClassName="h-9 text-xs"
            />
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              selectClassName="h-9 text-xs"
            >
              <option value="all">All PO Statuses</option>
              <option value="draft">Draft</option>
              <option value="ordered">Sent / Ordered</option>
              <option value="partially_received">Partially Received</option>
              <option value="received">Received &amp; Closed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>

          {purchaseOrders.length === 0 ? (
            <EmptyState
              title="No purchase orders found"
              description="Create a purchase order to replenish warehouse stock from a supplier."
              action={
                <Button size="sm" onClick={handleOpenNewPo}>
                  Create Purchase Order
                </Button>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">PO Number</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Destination</th>
                      <th className="px-4 py-3">Received</th>
                      <th className="px-4 py-3 text-right">Subtotal Cost</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-slate-700">
                    {purchaseOrders.map((po) => (
                      <tr key={po.id} className="hover:bg-stone-50/60">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-slate-900">{po.poNumber}</span>
                          {po.expectedDeliveryDate && (
                            <span className="block text-[10px] text-slate-400">
                              ETA {formatDate(po.expectedDeliveryDate)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{po.supplierName}</p>
                          {po.supplierReference && (
                            <span className="font-mono text-[10px] text-slate-400">
                              Ref: {po.supplierReference}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">{po.locationName}</td>
                        <td className="px-4 py-3 tabular-nums">
                          {po.totalUnitsReceived} / {po.totalUnitsOrdered} units
                        </td>
                        <td className="px-4 py-3 text-right font-display font-bold tabular-nums text-slate-900">
                          {formatMoney(po.subtotalCost)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={PO_STATUS_BADGE[po.status] || 'neutral'}>
                            {po.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {po.status === 'draft' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleStatusChange(po, 'ordered')}
                              >
                                <Send className="h-3 w-3" aria-hidden="true" />
                                Send PO
                              </Button>
                            )}
                            {(po.status === 'ordered' || po.status === 'partially_received') && (
                              <Button
                                size="sm"
                                onClick={() => handleOpenReceiveModal(po)}
                              >
                                <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                                Receive
                              </Button>
                            )}
                            {(po.status === 'draft' || po.status === 'ordered') && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleStatusChange(po, 'cancelled')}
                                className="text-red-600 hover:bg-red-50"
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-4">
                <Pagination
                  page={meta.page}
                  totalPages={meta.totalPages}
                  total={meta.total}
                  itemLabel="purchase orders"
                  onPageChange={setPage}
                  className="mt-0"
                />
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {suppliers.map((sup) => (
            <div
              key={sup.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {sup.code && (
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        {sup.code}
                      </span>
                    )}
                    <h3 className="font-display text-base font-bold text-slate-900">{sup.name}</h3>
                  </div>
                  <Badge variant={sup.isActive ? 'success' : 'neutral'}>
                    {sup.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  {sup.contactName && <p>Contact: {sup.contactName}</p>}
                  {sup.email && <p>{sup.email}</p>}
                  {sup.phone && <p>{sup.phone}</p>}
                  <p className="text-[11px] text-slate-500">
                    Terms: {sup.paymentTerms || 'Standard'} · Lead time: {sup.leadTimeDays} days ·{' '}
                    {sup.purchaseOrderCount || 0} PO(s)
                  </p>
                </div>
              </div>

              <div className="mt-4 flex justify-end border-t border-stone-100 pt-3">
                <Button size="sm" variant="outline" onClick={() => handleOpenSupplierModal(sup)}>
                  <Edit2 className="h-3 w-3" aria-hidden="true" />
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Purchase Order Modal */}
      {poModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create purchase order"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                New Supplier Purchase Order
              </h3>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePo} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Select
                  label="Supplier *"
                  required
                  value={poForm.supplierId}
                  onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                >
                  {suppliers
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
                <Select
                  label="Destination Warehouse *"
                  required
                  value={poForm.locationId}
                  onChange={(e) => setPoForm({ ...poForm, locationId: e.target.value })}
                >
                  {locations
                    .filter((l) => l.isActive)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.code})
                      </option>
                    ))}
                </Select>
                <Select
                  label="Initial Status"
                  value={poForm.status}
                  onChange={(e) => setPoForm({ ...poForm, status: e.target.value })}
                >
                  <option value="ordered">Send Immediately (Ordered)</option>
                  <option value="draft">Save as Draft</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Supplier Reference #"
                  value={poForm.supplierReference}
                  onChange={(e) => setPoForm({ ...poForm, supplierReference: e.target.value })}
                  placeholder="Optional invoice / quote ref"
                />
                <Input
                  label="Expected Delivery Date"
                  type="date"
                  value={poForm.expectedDeliveryDate}
                  onChange={(e) =>
                    setPoForm({ ...poForm, expectedDeliveryDate: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/75 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Order Line Items
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPoForm((prev) => ({
                        ...prev,
                        items: [
                          ...prev.items,
                          {
                            productId: catalogOptions[0] ? String(catalogOptions[0].id) : '',
                            variantId: '',
                            quantityOrdered: '10',
                            unitCost: '20.00',
                          },
                        ],
                      }))
                    }
                  >
                    <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Line
                  </Button>
                </div>

                {poForm.items.map((line, idx) => {
                  const chosenProd = catalogOptions.find((p) => String(p.id) === String(line.productId));
                  const prodVariants = variantChoicesMap[line.productId] || [];

                  return (
                    <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-stone-200 bg-white p-3 sm:grid-cols-12">
                      <Select
                        label="Product *"
                        className="sm:col-span-5"
                        value={line.productId}
                        onChange={(e) => {
                          const pid = e.target.value;
                          const prod = catalogOptions.find((p) => String(p.id) === pid);
                          if (prod?.hasVariants) {
                            loadVariantsForProduct(prod.id);
                          }
                          const next = [...poForm.items];
                          next[idx] = {
                            ...next[idx],
                            productId: pid,
                            variantId: '',
                            unitCost: prod?.costPrice ? String(prod.costPrice) : next[idx].unitCost,
                          };
                          setPoForm({ ...poForm, items: next });
                        }}
                      >
                        {catalogOptions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </Select>

                      <Select
                        label="Variant"
                        className="sm:col-span-3"
                        disabled={!chosenProd?.hasVariants}
                        value={line.variantId}
                        onChange={(e) => {
                          const next = [...poForm.items];
                          next[idx] = { ...next[idx], variantId: e.target.value };
                          setPoForm({ ...poForm, items: next });
                        }}
                      >
                        <option value="">
                          {chosenProd?.hasVariants ? 'Select variant...' : 'Single SKU'}
                        </option>
                        {prodVariants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.title} ({v.sku})
                          </option>
                        ))}
                      </Select>

                      <Input
                        label="Qty *"
                        type="number"
                        min="1"
                        className="sm:col-span-2"
                        value={line.quantityOrdered}
                        onChange={(e) => {
                          const next = [...poForm.items];
                          next[idx] = { ...next[idx], quantityOrdered: e.target.value };
                          setPoForm({ ...poForm, items: next });
                        }}
                      />

                      <div className="flex items-end gap-1 sm:col-span-2">
                        <Input
                          label="Unit Cost *"
                          type="number"
                          step="0.01"
                          min="0"
                          className="flex-1"
                          value={line.unitCost}
                          onChange={(e) => {
                            const next = [...poForm.items];
                            next[idx] = { ...next[idx], unitCost: e.target.value };
                            setPoForm({ ...poForm, items: next });
                          }}
                        />
                        {poForm.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPoForm({
                                ...poForm,
                                items: poForm.items.filter((_, i) => i !== idx),
                              })
                            }
                            className="mb-1 cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <Textarea
                label="Notes"
                rows={2}
                value={poForm.notes}
                onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
              />

              <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
                <Button variant="outline" size="sm" onClick={() => setPoModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingPo}>
                  Create Purchase Order
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Goods Modal */}
      {receivingPo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Receive purchase order goods"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Receive Goods — {receivingPo.poNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Receiving into <strong>{receivingPo.locationName}</strong> from {receivingPo.supplierName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivingPo(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleReceiveSubmit} className="mt-4 space-y-4">
              <div className="space-y-3">
                {receiveLines.map((line, idx) => (
                  <div
                    key={line.itemId}
                    className="rounded-xl border border-stone-200 bg-stone-50/75 p-3.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{line.productName}</p>
                        <span className="font-mono text-[11px] text-slate-400">
                          SKU: {line.sku}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-brand-700">
                        {line.remainingQuantity} unit(s) remaining
                      </span>
                    </div>

                    {line.remainingQuantity > 0 && (
                      <div className="mt-3 grid grid-cols-3 gap-2.5">
                        <Input
                          label="Accepted Qty"
                          type="number"
                          min="0"
                          max={line.remainingQuantity}
                          value={line.acceptedQuantity}
                          onChange={(e) => {
                            const next = [...receiveLines];
                            next[idx] = { ...next[idx], acceptedQuantity: e.target.value };
                            setReceiveLines(next);
                          }}
                          inputClassName="h-8 text-xs bg-white"
                        />
                        <Input
                          label="Damaged Qty"
                          type="number"
                          min="0"
                          max={line.remainingQuantity}
                          value={line.damagedQuantity}
                          onChange={(e) => {
                            const next = [...receiveLines];
                            next[idx] = { ...next[idx], damagedQuantity: e.target.value };
                            setReceiveLines(next);
                          }}
                          inputClassName="h-8 text-xs bg-white"
                        />
                        <Input
                          label="Unit Cost"
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.unitCost}
                          onChange={(e) => {
                            const next = [...receiveLines];
                            next[idx] = { ...next[idx], unitCost: e.target.value };
                            setReceiveLines(next);
                          }}
                          inputClassName="h-8 text-xs bg-white"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <Input
                label="Receiving / Inspection Note"
                value={receiveNotes}
                onChange={(e) => setReceiveNotes(e.target.value)}
                placeholder="Box seal intact, pallet verified by warehouse staff"
              />

              <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
                <Button variant="outline" size="sm" onClick={() => setReceivingPo(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={submittingReceive}>
                  Post Receipt to Inventory
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Add / Edit Modal */}
      {supplierModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">
              {editingSupplier ? 'Edit Supplier Profile' : 'Add Wholesale Supplier'}
            </h3>
            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Supplier Name *"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                />
                <Input
                  label="Code"
                  value={supplierForm.code}
                  onChange={(e) => setSupplierForm({ ...supplierForm, code: e.target.value })}
                  placeholder="SUP-TECH"
                  inputClassName="font-mono uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Contact Name"
                  value={supplierForm.contactName}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, contactName: e.target.value })
                  }
                />
                <Input
                  label="Phone"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                />
              </div>
              <Input
                label="Email"
                type="email"
                value={supplierForm.email}
                onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Payment Terms"
                  value={supplierForm.paymentTerms}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, paymentTerms: e.target.value })
                  }
                />
                <Input
                  label="Lead Time (days)"
                  type="number"
                  min="0"
                  value={supplierForm.leadTimeDays}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, leadTimeDays: e.target.value })
                  }
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setSupplierModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingSupplier}>
                  {editingSupplier ? 'Save Supplier' : 'Create Supplier'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
