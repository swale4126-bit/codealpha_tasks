import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin, Plus, ShieldCheck, Star, Trash2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth.js';
import useToast from '../../hooks/useToast.js';
import {
  requestEmailVerificationRequest,
  updatePasswordRequest,
  updateProfileRequest,
  verifyEmailRequest,
} from '../../services/authService.js';
import {
  createAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
} from '../../services/addressService.js';
import { extractApiError } from '../../utils/formatters.js';
import AccountNav from '../../components/common/AccountNav.jsx';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input } from '../../components/common/FormField.jsx';
import { EmptyState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const EMPTY_ADDRESS = {
  label: 'Home',
  recipientName: '',
  phone: '',
  streetLine1: '',
  streetLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'United States',
  isDefault: false,
};

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'addresses' || tabParam === 'security' ? tabParam : 'profile';

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form state
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdError, setPwdError] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  // Address book state
  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addressForm, setAddressForm] = useState({
    ...EMPTY_ADDRESS,
    recipientName: user?.fullName || '',
    phone: user?.phone || '',
  });
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressToDelete, setAddressToDelete] = useState(null);
  const [deletingAddress, setDeletingAddress] = useState(false);

  // Email verification state
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [requestingVerify, setRequestingVerify] = useState(false);
  const [confirmingVerify, setConfirmingVerify] = useState(false);

  const handleRequestVerification = async () => {
    setRequestingVerify(true);
    try {
      const data = await requestEmailVerificationRequest();
      if (data?.verificationToken) {
        setVerifyTokenInput(data.verificationToken);
        toast.success('Verification token generated (autofilled for demo confirmation).');
      } else {
        toast.info('Verification request processed.');
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to request email verification.'));
    } finally {
      setRequestingVerify(false);
    }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    if (!verifyTokenInput.trim()) return;
    setConfirmingVerify(true);
    try {
      const updatedUser = await verifyEmailRequest(verifyTokenInput.trim());
      setUser(updatedUser);
      setVerifyTokenInput('');
      toast.success('Email address verified!');
    } catch (err) {
      toast.error(extractApiError(err, 'Verification failed.'));
    } finally {
      setConfirmingVerify(false);
    }
  };

  const loadAddresses = useCallback(async () => {
    setLoadingAddresses(true);
    try {
      const list = await getAddresses();
      setAddresses(list);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load shipping addresses.'));
    } finally {
      setLoadingAddresses(false);
    }
  }, [toast]);

  useEffect(() => {
    if (activeTab === 'addresses') {
      loadAddresses();
    }
  }, [activeTab, loadAddresses]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await updateProfileRequest(profileForm);
      setUser(updated);
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('New passwords do not match.');
      return;
    }
    setPwdError('');
    setSavingPwd(true);
    try {
      await updatePasswordRequest({
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      toast.success('Password updated successfully.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update password.'));
    } finally {
      setSavingPwd(false);
    }
  };

  const handleCreateAddress = async (e) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      await createAddress(addressForm);
      toast.success('Shipping address added.');
      setShowAddForm(false);
      setAddressForm({
        ...EMPTY_ADDRESS,
        recipientName: user?.fullName || '',
        phone: user?.phone || '',
      });
      await loadAddresses();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save address.'));
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await setDefaultAddress(id);
      toast.success('Default shipping address updated.');
      await loadAddresses();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDeleteAddressConfirm = async () => {
    if (!addressToDelete) return;
    setDeletingAddress(true);
    try {
      await deleteAddress(addressToDelete.id);
      toast.info('Shipping address removed.');
      setAddressToDelete(null);
      await loadAddresses();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setDeletingAddress(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Account' }]} />

      <div className="mt-4 border-b border-stone-200 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Account Settings
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Signed in as <span className="font-medium text-slate-800">{user?.email}</span>
            </p>
          </div>
          <Badge variant={user?.role === 'admin' ? 'brand' : 'neutral'}>
            {user?.role === 'admin' ? 'Administrator' : 'Customer Account'}
          </Badge>
        </div>

        <AccountNav />
      </div>

      {/* Tab Panels */}
      <div className="mt-6">
        {activeTab === 'profile' && (
          <form
            onSubmit={handleProfileSave}
            className="max-w-xl space-y-4 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-lg font-bold text-slate-900">Personal Information</h2>
            <Input
              label="Email Address"
              type="email"
              value={user?.email || ''}
              disabled
            />
            <Input
              id="prof-name"
              label="Full Name"
              type="text"
              required
              minLength={2}
              value={profileForm.fullName}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
            />
            <Input
              id="prof-phone"
              label="Phone Number"
              type="tel"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
            />
            <Button type="submit" loading={savingProfile}>
              Save Profile Changes
            </Button>
          </form>
        )}

        {activeTab === 'addresses' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Saved Shipping Addresses</h2>
              <Button size="sm" onClick={() => setShowAddForm((v) => !v)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {showAddForm ? 'Close Form' : 'Add Address'}
              </Button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleCreateAddress}
                className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
              >
                <h3 className="text-base font-bold text-slate-900">New Shipping Address</h3>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Input
                    label="Label"
                    value={addressForm.label}
                    onChange={(e) => setAddressForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="Home, Office..."
                  />
                  <Input
                    label="Recipient Name"
                    required
                    value={addressForm.recipientName}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, recipientName: e.target.value }))
                    }
                  />
                  <Input
                    label="Phone"
                    type="tel"
                    required
                    value={addressForm.phone}
                    onChange={(e) => setAddressForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                  <Input
                    label="Country"
                    required
                    value={addressForm.country}
                    onChange={(e) => setAddressForm((p) => ({ ...p, country: e.target.value }))}
                  />
                  <Input
                    label="Street Address Line 1"
                    required
                    className="sm:col-span-2"
                    value={addressForm.streetLine1}
                    onChange={(e) => setAddressForm((p) => ({ ...p, streetLine1: e.target.value }))}
                  />
                  <Input
                    label="Apt / Suite (optional)"
                    className="sm:col-span-2"
                    value={addressForm.streetLine2}
                    onChange={(e) => setAddressForm((p) => ({ ...p, streetLine2: e.target.value }))}
                  />
                  <Input
                    label="City"
                    required
                    value={addressForm.city}
                    onChange={(e) => setAddressForm((p) => ({ ...p, city: e.target.value }))}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="State"
                      required
                      value={addressForm.state}
                      onChange={(e) => setAddressForm((p) => ({ ...p, state: e.target.value }))}
                    />
                    <Input
                      label="Postal Code"
                      required
                      value={addressForm.postalCode}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, postalCode: e.target.value }))
                      }
                    />
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={addressForm.isDefault}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, isDefault: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  Set as default shipping address
                </label>
                <div className="flex gap-2">
                  <Button type="submit" loading={savingAddress}>
                    Save Address
                  </Button>
                  <Button variant="outline" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {loadingAddresses ? (
              <LoadingSpinner label="Loading saved addresses..." />
            ) : addresses.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="No saved shipping addresses"
                description="Add a shipping address now for faster checkout."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`rounded-2xl border bg-white p-5 ${
                      addr.isDefault ? 'border-brand-500 ring-1 ring-brand-500/20' : 'border-stone-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{addr.label}</span>
                        {addr.isDefault && <Badge variant="brand">Default</Badge>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddressToDelete(addr)}
                        aria-label={`Delete ${addr.label} address`}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-2 text-sm font-medium text-slate-800">{addr.recipientName}</p>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {addr.streetLine1}
                      {addr.streetLine2 ? `, ${addr.streetLine2}` : ''}
                    </p>
                    <p className="text-sm text-slate-600">
                      {addr.city}, {addr.state} {addr.postalCode}
                    </p>
                    <p className="text-xs text-slate-500">{addr.country}</p>
                    <p className="mt-1 text-xs text-slate-500">{addr.phone}</p>

                    {!addr.isDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSetDefault(addr.id)}
                        className="mt-4"
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        Set as Default
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'security' && (
          <div className="max-w-xl space-y-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">Email Verification</h2>
                </div>
                <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
                  {user?.emailVerified ? 'Verified' : 'Unverified'}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Primary email: <strong className="text-slate-700">{user?.email}</strong>
              </p>

              {!user?.emailVerified && (
                <div className="mt-4 space-y-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={requestingVerify}
                    onClick={handleRequestVerification}
                  >
                    Generate Verification Token
                  </Button>

                  <form onSubmit={handleVerifyEmail} className="flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-44">
                      <Input
                        label="Verification Token"
                        value={verifyTokenInput}
                        onChange={(e) => setVerifyTokenInput(e.target.value)}
                        placeholder="Paste token"
                        inputClassName="h-9 font-mono text-xs"
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      loading={confirmingVerify}
                      disabled={!verifyTokenInput.trim()}
                    >
                      Verify Email
                    </Button>
                  </form>
                </div>
              )}
            </div>

            <form
              onSubmit={handlePasswordSave}
              className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
            >
              <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
              <Input
                label="Current Password"
                type="password"
                required
                autoComplete="current-password"
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
              />
              <Input
                label="New Password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={pwdForm.newPassword}
                onChange={(e) => {
                  setPwdForm((p) => ({ ...p, newPassword: e.target.value }));
                  if (pwdError) setPwdError('');
                }}
                placeholder="Min 8 chars, uppercase, lowercase & number"
                hint="Include uppercase, lowercase, and a number."
              />
              <Input
                label="Confirm New Password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={pwdForm.confirmPassword}
                error={pwdError}
                onChange={(e) => {
                  setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }));
                  if (pwdError) setPwdError('');
                }}
              />
              <Button type="submit" loading={savingPwd}>
                Update Password
              </Button>
            </form>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(addressToDelete)}
        title="Delete Shipping Address?"
        description={
          addressToDelete
            ? `Remove "${addressToDelete.label}" (${addressToDelete.streetLine1}) from your saved addresses? Existing past orders keep their address snapshot.`
            : ''
        }
        confirmLabel="Remove Address"
        loading={deletingAddress}
        onConfirm={handleDeleteAddressConfirm}
        onCancel={() => setAddressToDelete(null)}
      />
    </div>
  );
}
