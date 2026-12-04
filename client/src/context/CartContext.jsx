import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartContext } from './contexts.js';
import useAuth from '../hooks/useAuth.js';
import useSettings from '../hooks/useSettings.js';
import useToast from '../hooks/useToast.js';
import {
  addCartItemRequest,
  clearCartRequest,
  getCartRequest,
  mergeCartRequest,
  removeCartItemRequest,
  updateCartItemRequest,
} from '../services/cartService.js';
import { extractApiError } from '../utils/formatters.js';

const GUEST_CART_KEY = 'koramarket_guest_cart';

function getGuestItemKey(productId, variantId = null) {
  return `${productId}::${variantId || 'base'}`;
}

function computeTotals(items, settings) {
  const itemCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const subtotal = Number(
    items
      .reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0)
      .toFixed(2)
  );
  const freeThreshold = Number(settings?.freeShippingThreshold ?? 100);
  const stdShippingFee = Number(settings?.standardShippingFee ?? 9.99);
  const taxRate = Number(settings?.taxRate ?? 0.08);
  const taxInclusive = Boolean(settings?.taxInclusive);

  const qualifiesFree = subtotal === 0 || (freeThreshold > 0 && subtotal >= freeThreshold);
  const shippingFee = qualifiesFree ? 0 : stdShippingFee;

  let taxAmount = 0;
  let totalAmount = 0;
  if (taxInclusive) {
    taxAmount = Number((subtotal - subtotal / (1 + taxRate)).toFixed(2));
    totalAmount = Number((subtotal + shippingFee).toFixed(2));
  } else {
    taxAmount = Number((subtotal * taxRate).toFixed(2));
    totalAmount = Number((subtotal + shippingFee + taxAmount).toFixed(2));
  }

  return { itemCount, subtotal, shippingFee, taxAmount, totalAmount };
}

function loadGuestItems() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();

  const [cart, setCart] = useState(() => {
    const items = loadGuestItems();
    return { items, ...computeTotals(items, settings) };
  });
  const [loading, setLoading] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  // Recompute guest totals automatically when store settings load/update
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const items = loadGuestItems();
      setCart({ items, ...computeTotals(items, settings) });
    }
  }, [authLoading, isAuthenticated, settings]);

  // Fetch or merge cart on auth change
  const refreshCart = useCallback(async () => {
    if (authLoading) return;

    if (!isAuthenticated) {
      const items = loadGuestItems();
      setCart({ items, ...computeTotals(items, settings) });
      return;
    }

    setLoading(true);
    try {
      const guestItems = loadGuestItems();
      if (guestItems.length > 0) {
        const payload = guestItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId || null,
          quantity: i.quantity,
        }));
        const merged = await mergeCartRequest(payload);
        localStorage.removeItem(GUEST_CART_KEY);
        setCart(merged);
        toast.info('Your guest items have been added to your account cart.');
      } else {
        const serverCart = await getCartRequest();
        setCart(serverCart);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to sync shopping cart.'));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, authLoading, settings, toast]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = useCallback(
    async (product, quantity = 1, variant = null) => {
      const requestedQty = Math.max(1, Number(quantity) || 1);
      const variantId = variant?.id || null;
      const itemTitle = variant ? `${product.name} (${variant.title})` : product.name;
      const effectivePrice = Number(variant ? variant.price : product.price);
      const effectiveCompareAt =
        variant?.compareAtPrice !== undefined && variant?.compareAtPrice !== null
          ? Number(variant.compareAtPrice)
          : product.compareAtPrice
            ? Number(product.compareAtPrice)
            : null;
      const effectiveStock = Number(
        variant ? variant.stockQuantity : product.stockQuantity
      );
      const effectiveSku = variant?.sku || product.sku;
      const effectiveImage =
        variant?.imageUrl || product.primaryImage || product.images?.[0]?.imageUrl || null;

      if (isAuthenticated) {
        setLoading(true);
        try {
          const updated = await addCartItemRequest({
            productId: product.id,
            variantId,
            quantity: requestedQty,
          });
          setCart(updated);
          toast.success(`Added ${itemTitle} to cart.`);
          openDrawer();
        } catch (err) {
          toast.error(extractApiError(err, 'Could not add to cart.'));
        } finally {
          setLoading(false);
        }
        return;
      }

      if (!settings.allowGuestCart) {
        toast.info('Please sign in to add items to your cart.');
        return;
      }

      const currentItems = loadGuestItems();
      const targetKey = getGuestItemKey(product.id, variantId);
      const existingIdx = currentItems.findIndex(
        (i) => getGuestItemKey(i.productId, i.variantId || null) === targetKey
      );
      let updatedItems = [];

      if (existingIdx >= 0) {
        const nextQty = currentItems[existingIdx].quantity + requestedQty;
        if (effectiveStock >= 0 && nextQty > effectiveStock) {
          toast.error(`Only ${effectiveStock} available in stock.`);
          return;
        }
        updatedItems = [...currentItems];
        updatedItems[existingIdx] = {
          ...updatedItems[existingIdx],
          quantity: nextQty,
          lineTotal: Number((nextQty * effectivePrice).toFixed(2)),
        };
      } else {
        if (effectiveStock <= 0) {
          toast.error(`"${itemTitle}" is currently out of stock.`);
          return;
        }
        if (requestedQty > effectiveStock) {
          toast.error(`Only ${effectiveStock} available in stock.`);
          return;
        }
        updatedItems = [
          ...currentItems,
          {
            itemId: variantId ? `guest-${product.id}-${variantId}` : `guest-${product.id}`,
            productId: product.id,
            variantId,
            variantTitle: variant?.title || null,
            variantOptions: variant?.optionValues || null,
            name: product.name,
            slug: product.slug,
            sku: effectiveSku,
            price: effectivePrice,
            compareAtPrice: effectiveCompareAt,
            primaryImage: effectiveImage,
            stockQuantity: effectiveStock || 99,
            isAvailable: true,
            quantity: requestedQty,
            lineTotal: Number((requestedQty * effectivePrice).toFixed(2)),
          },
        ];
      }

      const nextCart = { items: updatedItems, ...computeTotals(updatedItems, settings) };
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(updatedItems));
      setCart(nextCart);
      toast.success(`Added ${itemTitle} to cart.`);
      openDrawer();
    },
    [isAuthenticated, settings, openDrawer, toast]
  );

  const updateQuantity = useCallback(
    async (item, newQuantity) => {
      const qty = Math.max(1, Number(newQuantity) || 1);

      if (isAuthenticated) {
        setLoading(true);
        try {
          const updated = await updateCartItemRequest(item.itemId, qty);
          setCart(updated);
        } catch (err) {
          toast.error(extractApiError(err, 'Could not update quantity.'));
        } finally {
          setLoading(false);
        }
        return;
      }

      const targetKey = getGuestItemKey(item.productId, item.variantId || null);
      const currentItems = loadGuestItems();
      const updatedItems = currentItems.map((i) => {
        if (getGuestItemKey(i.productId, i.variantId || null) === targetKey) {
          return {
            ...i,
            quantity: qty,
            lineTotal: Number((qty * i.price).toFixed(2)),
          };
        }
        return i;
      });

      const nextCart = { items: updatedItems, ...computeTotals(updatedItems, settings) };
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(updatedItems));
      setCart(nextCart);
    },
    [isAuthenticated, settings, toast]
  );

  const removeItem = useCallback(
    async (item) => {
      if (isAuthenticated) {
        setLoading(true);
        try {
          const updated = await removeCartItemRequest(item.itemId);
          setCart(updated);
          toast.info(`Removed ${item.name} from cart.`);
        } catch (err) {
          toast.error(extractApiError(err, 'Could not remove item.'));
        } finally {
          setLoading(false);
        }
        return;
      }

      const targetKey = getGuestItemKey(item.productId, item.variantId || null);
      const currentItems = loadGuestItems();
      const updatedItems = currentItems.filter(
        (i) => getGuestItemKey(i.productId, i.variantId || null) !== targetKey
      );
      const nextCart = { items: updatedItems, ...computeTotals(updatedItems, settings) };
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(updatedItems));
      setCart(nextCart);
      toast.info(`Removed ${item.name} from cart.`);
    },
    [isAuthenticated, settings, toast]
  );

  const clearCart = useCallback(async () => {
    if (isAuthenticated) {
      setLoading(true);
      try {
        const updated = await clearCartRequest();
        setCart(updated);
        toast.info('Cart cleared.');
      } catch (err) {
        toast.error(extractApiError(err, 'Could not clear cart.'));
      } finally {
        setLoading(false);
      }
      return;
    }

    localStorage.removeItem(GUEST_CART_KEY);
    setCart({ items: [], ...computeTotals([], settings) });
    toast.info('Cart cleared.');
  }, [isAuthenticated, settings, toast]);

  const value = useMemo(
    () => ({
      cart,
      loading,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      refreshCart,
    }),
    [
      cart,
      loading,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      refreshCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
