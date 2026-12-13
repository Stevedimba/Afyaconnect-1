import React, { useEffect, useState } from 'react';
import { Download, Plus, RefreshCw, Wallet } from 'lucide-react';
import { api } from '../../services/api';
import {
  FinancePaymentDestination,
  FinanceWallet,
  SettlementTransaction,
  WalletLedgerEntry,
  WithdrawalRequest,
} from '../../types';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const RiderWalletView: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [data, setData] = useState<{
    wallet: FinanceWallet;
    rider: any;
    settlements: SettlementTransaction[];
    ledger_entries: WalletLedgerEntry[];
    destinations: FinancePaymentDestination[];
    withdrawals: WithdrawalRequest[];
  } | null>(null);

  const [showDestForm, setShowDestForm] = useState(false);
  const [destForm, setDestForm] = useState({
    channel_type: 'mpesa_phone' as FinancePaymentDestination['channel_type'],
    account_name: '',
    account_number: '',
    bank_or_provider_name: 'Safaricom M-Pesa',
  });

  const [withdrawForm, setWithdrawForm] = useState({
    destination_id: '',
    requested_amount_kes: '',
  });

  const withdrawFormHook = useCreateForm<'destination_id' | 'requested_amount_kes'>();
  const destFormHook = useCreateForm<'account_name' | 'account_number'>();

  const loadWallet = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getRiderFinanceWallet();
      setData(res);
      const verified = (res.destinations || []).find((d: FinancePaymentDestination) => d.verification_status === 'verified');
      if (verified && !withdrawForm.destination_id) {
        setWithdrawForm((prev) => ({ ...prev, destination_id: verified.id }));
      }
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleAddDest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !destFormHook.validateFields([
        { field: 'account_name', value: destForm.account_name, required: true },
        {
          field: 'account_number',
          value: destForm.account_number,
          required: true,
          type: destForm.channel_type === 'mpesa_phone' ? 'phone' : undefined,
        },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await destFormHook.runSubmit(async () => {
      await api.createRiderPaymentDestination({
        ...destForm,
        account_name: destForm.account_name.trim(),
        account_number: destForm.account_number.trim(),
      });
      setShowDestForm(false);
      destFormHook.resetFormState();
      setDestForm({
        channel_type: 'mpesa_phone',
        account_name: '',
        account_number: '',
        bank_or_provider_name: 'Safaricom M-Pesa',
      });
      const msg = 'Payout destination added. Awaiting Finance verification before withdrawal.';
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setSuccessMsg(null), 4000);
      loadWallet();
    });
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const verifiedCount = (data?.destinations || []).filter((d) => d.verification_status === 'verified').length;
    if (
      !withdrawFormHook.validateFields([
        {
          field: 'destination_id',
          value: withdrawForm.destination_id,
          required: true,
          requiredMessage:
            verifiedCount === 0
              ? 'Add and verify a payout channel before requesting a withdrawal.'
              : FRIENDLY_FORM_ERRORS.REQUIRED,
        },
        {
          field: 'requested_amount_kes',
          value: withdrawForm.requested_amount_kes,
          required: true,
          custom: (v) => {
            const num = Number(v);
            if (!(num > 0)) return 'Enter a valid amount greater than 0.';
            if (data && num > data.wallet.withdrawable_balance_kes) {
              return `Amount exceeds withdrawable balance (${fmtKes(data.wallet.withdrawable_balance_kes)}).`;
            }
            return null;
          },
        },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await withdrawFormHook.runSubmit(async () => {
      const res = await api.submitRiderWithdrawal({
        destination_id: withdrawForm.destination_id,
        requested_amount_kes: Number(withdrawForm.requested_amount_kes),
      });
      setWithdrawForm((prev) => ({ ...prev, requested_amount_kes: '' }));
      withdrawFormHook.resetFormState();
      const msg = `Withdrawal ${res.withdrawal.withdrawal_ref} for ${fmtKes(res.withdrawal.requested_amount_kes)} reserved and submitted for approval.`;
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setSuccessMsg(null), 5000);
      loadWallet();
    });
  };

  const handleExportCsv = () => {
    if (!data) return;
    const header = 'Date,Ref,Bucket,Type,AmountKES,BalanceAfterKES,Narration';
    const rows = data.ledger_entries.map((e) =>
      [
        e.created_at,
        e.entry_ref,
        e.bucket,
        e.entry_type,
        e.amount_kes.toFixed(2),
        e.balance_after_kes.toFixed(2),
        `"${e.narration.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rider-wallet-${data.wallet.wallet_code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="p-8 bg-slate-950 rounded-2xl border border-slate-800 text-center text-xs text-slate-400">
        Loading Rider Earnings Wallet...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 bg-rose-950/40 rounded-2xl border border-rose-800 text-xs text-rose-200">
        {errorMsg || 'Rider wallet unavailable.'}
      </div>
    );
  }

  const { wallet, destinations, withdrawals, settlements, ledger_entries } = data;
  const verifiedDest = destinations.filter((d) => d.verification_status === 'verified');

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-base font-bold text-white">Rider Wallet &amp; Payouts</h2>
            <p className="text-[11px] text-slate-400 font-mono">
              Wallet {wallet.wallet_code} · Verified POD deliveries clear after 24-hour settlement hold
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadWallet}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Statement</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-200">{errorMsg}</div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-xl text-xs text-emerald-200">{successMsg}</div>
      )}

      {/* Wallet KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400">Total Balance</span>
          <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">{fmtKes(wallet.total_balance_kes)}</p>
        </div>
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400">Pending (24h Hold)</span>
          <p className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-1">
            {fmtKes(wallet.pending_settlement_kes)}
          </p>
        </div>
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400">Available to Withdraw</span>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
            {fmtKes(wallet.withdrawable_balance_kes)}
          </p>
        </div>
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400">Reserved Withdrawals</span>
          <p className="text-lg font-bold font-mono tabular-nums text-blue-400 mt-1">
            {fmtKes(wallet.reserved_withdrawal_kes)}
          </p>
        </div>
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800">
          <span className="text-[11px] text-slate-400">Disputed Hold</span>
          <p className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1">
            {fmtKes(wallet.disputed_amount_kes)}
          </p>
        </div>
      </div>

      {/* Withdrawal Form + Destinations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3 text-xs">
          <h3 className="font-bold text-white text-sm">Withdraw Earnings</h3>
          <form ref={withdrawFormHook.formRef} noValidate onSubmit={handleWithdraw} className="space-y-3">
            <FormBannerError message={withdrawFormHook.fieldErrors.form} />
            <div>
              <label className="block text-slate-400 mb-1">Approved Payout Destination</label>
              <select
                name="destination_id"
                value={withdrawForm.destination_id}
                onChange={(e) => {
                  setWithdrawForm({ ...withdrawForm, destination_id: e.target.value });
                  withdrawFormHook.clearFieldError('destination_id');
                }}
                className={getInputErrorClass(
                  withdrawFormHook.fieldErrors.destination_id,
                  'w-full px-3 py-2 border rounded-lg focus:outline-none',
                  'bg-slate-900 border-slate-700 text-white'
                )}
              >
                <option value="">Select verified M-Pesa / Bank...</option>
                {verifiedDest.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.bank_or_provider_name} · {d.account_number} ({d.account_name})
                  </option>
                ))}
              </select>
              <FormFieldError message={withdrawFormHook.fieldErrors.destination_id} />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Amount (KES) · Withdrawable {fmtKes(wallet.withdrawable_balance_kes)}
              </label>
              <input
                name="requested_amount_kes"
                type="number"
                step="0.01"
                min={1}
                value={withdrawForm.requested_amount_kes}
                onChange={(e) => {
                  setWithdrawForm({ ...withdrawForm, requested_amount_kes: e.target.value });
                  withdrawFormHook.clearFieldError('requested_amount_kes');
                }}
                placeholder="e.g. 500"
                className={getInputErrorClass(
                  withdrawFormHook.fieldErrors.requested_amount_kes,
                  'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                  'bg-slate-900 border-slate-700 text-white'
                )}
              />
              <FormFieldError message={withdrawFormHook.fieldErrors.requested_amount_kes} />
            </div>
            <div className="w-full [&>div]:items-stretch">
              <FormSubmitButton
                isSubmitting={withdrawFormHook.isSubmitting}
                isSlow={withdrawFormHook.isSlow}
                label="Submit Withdrawal Request"
                loadingLabel="Submitting..."
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg"
              />
            </div>
          </form>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-300">Payout Channels ({destinations.length})</span>
              <button
                type="button"
                onClick={() => {
                  destFormHook.resetFormState();
                  setShowDestForm(!showDestForm);
                }}
                className="text-orange-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add M-Pesa / Bank</span>
              </button>
            </div>
            {showDestForm && (
              <form ref={destFormHook.formRef} noValidate onSubmit={handleAddDest} className="space-y-2 p-3 bg-slate-900 rounded-lg border border-slate-800">
                <FormBannerError message={destFormHook.fieldErrors.form} />
                <div>
                  <input
                    name="account_name"
                    value={destForm.account_name}
                    onChange={(e) => {
                      setDestForm({ ...destForm, account_name: e.target.value });
                      destFormHook.clearFieldError('account_name');
                    }}
                    placeholder="Account Holder Full Name"
                    className={getInputErrorClass(
                      destFormHook.fieldErrors.account_name,
                      'w-full px-2.5 py-1.5 border rounded focus:outline-none',
                      'bg-slate-950 border-slate-700 text-white'
                    )}
                  />
                  <FormFieldError message={destFormHook.fieldErrors.account_name} />
                </div>
                <div>
                  <input
                    name="account_number"
                    value={destForm.account_number}
                    onChange={(e) => {
                      setDestForm({ ...destForm, account_number: e.target.value });
                      destFormHook.clearFieldError('account_number');
                    }}
                    placeholder="M-Pesa Phone (+2547...) or Account Number"
                    className={getInputErrorClass(
                      destFormHook.fieldErrors.account_number,
                      'w-full px-2.5 py-1.5 border rounded font-mono focus:outline-none',
                      'bg-slate-950 border-slate-700 text-white'
                    )}
                  />
                  <FormFieldError message={destFormHook.fieldErrors.account_number} />
                </div>
                <FormSubmitButton
                  isSubmitting={destFormHook.isSubmitting}
                  isSlow={destFormHook.isSlow}
                  label="Save Channel"
                  loadingLabel="Saving..."
                  className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded"
                />
              </form>
            )}
            <div className="divide-y divide-slate-800/80">
              {destinations.map((d) => (
                <div key={d.id} className="py-1.5 flex items-center justify-between">
                  <span className="text-slate-300 font-mono">
                    {d.bank_or_provider_name} · {d.account_number}
                  </span>
                  <span
                    className={`uppercase font-bold text-[10px] ${
                      d.verification_status === 'verified' ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {d.verification_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Withdrawal Requests */}
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3 text-xs">
          <h3 className="font-bold text-white text-sm">Withdrawal History ({withdrawals.length})</h3>
          {withdrawals.length === 0 ? (
            <p className="text-slate-500 py-6 text-center">No withdrawal requests submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {withdrawals.map((w) => (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-bold text-white">{w.withdrawal_ref}</p>
                    <p className="text-[11px] text-slate-400">{w.destination_summary}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-bold text-emerald-400">{fmtKes(w.net_payout_kes)}</p>
                    <span className="text-[10px] uppercase text-slate-400">{w.status.replace(/_/g, ' ')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Settlements & Ledger Entries */}
      <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <span className="font-bold text-white">Delivery Settlement Windows &amp; Ledger Statement</span>
          <span className="font-mono text-slate-400">{settlements.length} Deliveries · {ledger_entries.length} Entries</span>
        </div>
        {ledger_entries.length === 0 ? (
          <div className="p-6 text-center text-slate-500">
            Complete and verify Proof-of-Delivery (POD) tasks to earn delivery payouts into your wallet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 px-4">Date</th>
                  <th className="py-2 px-4">Ref</th>
                  <th className="py-2 px-4">Bucket</th>
                  <th className="py-2 px-4">Narration</th>
                  <th className="py-2 px-4 text-right">Amount</th>
                  <th className="py-2 px-4 text-right">Bucket After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {ledger_entries.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(e.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-300">{e.entry_ref}</td>
                    <td className="py-2.5 px-4 text-slate-300">{e.bucket.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 px-4 text-slate-200">{e.narration}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                        e.entry_type === 'credit' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {e.entry_type === 'credit' ? '+' : '-'} {fmtKes(e.amount_kes)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                      {fmtKes(e.balance_after_kes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
