import React, { useState, useEffect } from 'react';
import {
  Truck,
  Users,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  DollarSign,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  ChevronRight,
  RotateCcw,
  Key,
  Lock,
  X,
  FileText,
  TrendingUp,
} from 'lucide-react';
import {
  FleetPartner,
  CourierProfile,
  DeliveryTask,
  CourierEarning,
} from '../../types';
import { api } from '../../services/api';

export const FleetManagementView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'fleets' | 'couriers' | 'dispatch' | 'settlement'>('fleets');
  const [fleets, setFleets] = useState<FleetPartner[]>([]);
  const [couriers, setCouriers] = useState<CourierProfile[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryTask[]>([]);
  const [earnings, setEarnings] = useState<CourierEarning[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [showCreateFleetModal, setShowCreateFleetModal] = useState(false);
  const [showCreateCourierModal, setShowCreateCourierModal] = useState(false);
  const [createdCourierCreds, setCreatedCourierCreds] = useState<any>(null);

  // New Fleet Form
  const [fleetForm, setFleetForm] = useState({
    fleet_name: '',
    business_registration: '',
    contact_person: '',
    phone: '',
    email: '',
    operating_counties: 'Nairobi County, Kiambu County',
    commission_rate_pct: 15,
    notes: '',
  });

  // New Courier Form
  const [courierForm, setCourierForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    fleet_partner_id: '',
    vehicle_type: 'motorbike' as 'motorbike' | 'bicycle' | 'car' | 'other',
    vehicle_registration: '',
    operating_area: 'Nairobi Central & Westlands',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_rel: 'Next of Kin',
  });

  const loadData = async () => {
    try {
      const [fleetList, courierList, deliveryList, earningsRes] = await Promise.all([
        api.getFleetPartners().catch(() => []),
        api.getFleetCouriers().catch(() => []),
        api.getDeliveryTasks().catch(() => []),
        api.getCourierEarnings().catch(() => ({ success: false, earnings: [] })),
      ]);

      setFleets(fleetList || []);
      setCouriers(courierList || []);
      setDeliveries(deliveryList || []);
      setEarnings(earningsRes?.earnings || []);
    } catch (err) {
      console.error('Error loading fleet operations data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateFleetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const counties = fleetForm.operating_counties.split(',').map((c) => c.trim()).filter(Boolean);
      const res = await api.createFleetPartner({
        ...fleetForm,
        operating_counties: counties,
      });
      setFeedback({ type: 'success', message: res.message || 'Fleet partner successfully registered!' });
      setShowCreateFleetModal(false);
      setFleetForm({
        fleet_name: '',
        business_registration: '',
        contact_person: '',
        phone: '',
        email: '',
        operating_counties: 'Nairobi County, Kiambu County',
        commission_rate_pct: 15,
        notes: '',
      });
      await loadData();
      setTimeout(() => setFeedback(null), 4000);
    } catch (e: any) {
      setFeedback({ type: 'error', message: e.message || 'Failed to create fleet partner' });
    }
  };

  const handleCreateCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createFleetCourier({
        full_name: courierForm.full_name,
        phone: courierForm.phone,
        email: courierForm.email,
        fleet_partner_id: courierForm.fleet_partner_id || (fleets[0]?.id || 'independent'),
        vehicle_type: courierForm.vehicle_type,
        vehicle_registration: courierForm.vehicle_registration,
        operating_area: courierForm.operating_area,
        emergency_contact: {
          name: courierForm.emergency_contact_name || 'Next of Kin',
          phone: courierForm.emergency_contact_phone || courierForm.phone,
          relationship: courierForm.emergency_contact_rel || 'Next of Kin',
        },
      });

      setCreatedCourierCreds(res.provisional_credentials);
      setFeedback({ type: 'success', message: res.message || 'Courier account successfully created!' });
      setShowCreateCourierModal(false);
      setCourierForm({
        full_name: '',
        phone: '',
        email: '',
        fleet_partner_id: '',
        vehicle_type: 'motorbike',
        vehicle_registration: '',
        operating_area: 'Nairobi Central & Westlands',
        emergency_contact_name: '',
        emergency_contact_phone: '',
        emergency_contact_rel: 'Next of Kin',
      });
      await loadData();
    } catch (e: any) {
      setFeedback({ type: 'error', message: e.message || 'Failed to register courier profile' });
    }
  };

  const handleToggleCourierStatus = async (courier: CourierProfile) => {
    try {
      const nextStatus = courier.status === 'active' ? 'suspended' : 'active';
      await api.updateFleetCourierStatus(courier.id, nextStatus);
      setFeedback({ type: 'success', message: `Courier status updated to ${nextStatus.toUpperCase()}` });
      await loadData();
      setTimeout(() => setFeedback(null), 3000);
    } catch (e: any) {
      setFeedback({ type: 'error', message: e.message || 'Failed to update courier status' });
    }
  };

  const handleToggleFleetStatus = async (fleet: FleetPartner) => {
    try {
      const nextStatus = fleet.status === 'active' ? 'suspended' : 'active';
      await api.updateFleetPartnerStatus(fleet.id, nextStatus);
      setFeedback({ type: 'success', message: `Fleet status updated to ${nextStatus.toUpperCase()}` });
      await loadData();
      setTimeout(() => setFeedback(null), 3000);
    } catch (e: any) {
      setFeedback({ type: 'error', message: e.message || 'Failed to update fleet status' });
    }
  };

  // Filtered Couriers
  const filteredCouriers = couriers.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.courier_id_code.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.fleet_partner_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center font-bold">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Fleet Logistics &amp; Courier Portal Management
              </h2>
              <p className="text-xs text-slate-500">
                Centralized SuperAdmin governance over Courier Fleet Partners, Rider accounts, OTP proof of delivery, and payout reconciliation.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateFleetModal(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>+ Create Fleet Partner</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateCourierModal(true)}
            className="px-3.5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>+ Register Courier Rider</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Provisional Credentials Popup Banner */}
      {createdCourierCreds && (
        <div className="p-4 bg-orange-50 border-2 border-orange-300 rounded-2xl space-y-2 text-xs text-slate-800">
          <div className="flex items-center justify-between">
            <span className="font-bold text-orange-950 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-orange-600" />
              <span>New Courier Provisional Credentials Generated</span>
            </span>
            <button
              onClick={() => setCreatedCourierCreds(null)}
              className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Dismiss ✕
            </button>
          </div>
          <p className="text-slate-600">
            Share these login credentials with the courier rider. A password change will be enforced on first login:
          </p>
          <div className="p-3 bg-white rounded-xl border border-orange-200 font-mono text-xs space-y-1">
            <p><strong>Username / Email:</strong> {createdCourierCreds.email}</p>
            <p><strong>Mobile Phone:</strong> {createdCourierCreds.phone}</p>
            <p><strong>Temporary Password:</strong> <span className="bg-orange-100 px-2 py-0.5 rounded text-orange-950 font-bold">{createdCourierCreds.provisional_password}</span></p>
            <p className="text-[11px] text-slate-500 font-sans pt-1">Rider Portal Login: Select "Option C: Courier &amp; Rider Portal" on AfyaConnect login page.</p>
          </div>
        </div>
      )}

      {/* Subtab Navigation Strip */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveSubTab('fleets')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'fleets'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Fleet Partners ({fleets.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('couriers')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'couriers'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Courier Profiles ({couriers.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('dispatch')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'dispatch'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Live Dispatch Operations ({deliveries.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('settlement')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'settlement'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Earnings &amp; Payout Reconciliation</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: FLEET PARTNERS DIRECTORY */}
      {/* ========================================================================= */}
      {activeSubTab === 'fleets' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {fleets.map((fleet) => (
              <div
                key={fleet.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">{fleet.fleet_name}</h3>
                      <span className="font-mono text-[10px] text-slate-400 block mt-0.5">{fleet.business_registration}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        fleet.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {fleet.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>Contact: <strong>{fleet.contact_person}</strong></span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{fleet.phone}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{fleet.operating_counties.join(', ')}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px]">Commission:</span>
                    <strong className="text-slate-900 ml-1">{fleet.commission_rate_pct}%</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFleetStatus(fleet)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
                  >
                    {fleet.status === 'active' ? 'Suspend Fleet' : 'Activate Fleet'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: COURIERS DIRECTORY */}
      {/* ========================================================================= */}
      {activeSubTab === 'couriers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200">
            <div className="relative w-full max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search couriers by name, ID, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono">{filteredCouriers.length} Riders Active</span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Courier ID</th>
                    <th className="py-3 px-4 font-semibold">Full Name</th>
                    <th className="py-3 px-4 font-semibold">Fleet Partner</th>
                    <th className="py-3 px-4 font-semibold">Vehicle</th>
                    <th className="py-3 px-4 font-semibold">Operating Area</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Rating</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCouriers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.courier_id_code}</td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{c.full_name}</span>
                        <span className="text-slate-400 text-[11px]">{c.phone}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{c.fleet_partner_name}</td>
                      <td className="py-3 px-4">
                        <span className="capitalize">{c.vehicle_type}</span>
                        {c.vehicle_registration && (
                          <span className="block font-mono text-[10px] text-slate-500">{c.vehicle_registration}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{c.operating_area}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.status === 'active'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {c.status.toUpperCase()}
                        </span>
                        {c.is_online && (
                          <span className="ml-1.5 inline-flex items-center gap-1 text-[10px] text-emerald-600 font-semibold">
                            ● Online
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-amber-600">
                        ⭐ {c.avg_rating || 5.0} ({c.ratings_count || 0})
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleCourierStatus(c)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                        >
                          {c.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: LIVE DISPATCH OPERATIONS */}
      {/* ========================================================================= */}
      {activeSubTab === 'dispatch' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs">Live Cross-Facility Delivery Orders</h3>
              <p className="text-[11px] text-slate-500">Track handover codes, customer OTP verification and courier assignments</p>
            </div>
            <span className="text-xs text-slate-600 font-mono">{deliveries.length} Total Orders</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-4 font-semibold">Dispensary</th>
                  <th className="py-3 px-4 font-semibold">Recipient</th>
                  <th className="py-3 px-4 font-semibold">Courier Assigned</th>
                  <th className="py-3 px-4 font-semibold">Handover Code</th>
                  <th className="py-3 px-4 font-semibold">Customer OTP</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.slice(0, 25).map((del) => (
                  <tr key={del.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{del.task_code || '#AC-ORDER'}</td>
                    <td className="py-3 px-4 text-slate-700">{del.pharmacy_name || 'AfyaConnect'}</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{del.recipient_name}</span>
                      <span className="text-slate-400 text-[11px] truncate max-w-[160px] block">{del.delivery_address}</span>
                    </td>
                    <td className="py-3 px-4">
                      {del.courier_name ? (
                        <span className="font-semibold text-slate-900">{del.courier_name}</span>
                      ) : (
                        <span className="text-amber-600 font-semibold">Unassigned / In Queue</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-cyan-800">
                      {del.pickup_code || '1048'}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                      {del.delivery_otp || '123456'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          del.status === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : del.status === 'out_for_delivery'
                            ? 'bg-orange-100 text-orange-800'
                            : del.status === 'accepted'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {del.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SETTLEMENT & RECONCILIATION */}
      {/* ========================================================================= */}
      {activeSubTab === 'settlement' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Total Customer Delivery Fees</span>
              <p className="text-2xl font-bold font-mono text-slate-900 mt-1">
                KES {deliveries.reduce((sum, d) => sum + (d.delivery_fee_kes || 150), 0).toLocaleString()}
              </p>
              <span className="text-[11px] text-slate-400">Total delivery logistics gross volume</span>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Total Courier Net Earnings</span>
              <p className="text-2xl font-bold font-mono text-emerald-700 mt-1">
                KES {earnings.reduce((sum, e) => sum + e.net_courier_earnings_kes, 0).toLocaleString()}
              </p>
              <span className="text-[11px] text-slate-400">Disbursed or payable to riders</span>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Total Fleet Partner Commissions</span>
              <p className="text-2xl font-bold font-mono text-blue-700 mt-1">
                KES {earnings.reduce((sum, e) => sum + e.fleet_commission_kes, 0).toLocaleString()}
              </p>
              <span className="text-[11px] text-slate-400">Fleet management commissions</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE FLEET PARTNER */}
      {showCreateFleetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Create Fleet Courier Partner</h3>
              <button onClick={() => setShowCreateFleetModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFleetSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Fleet Company Name *</label>
                <input
                  type="text"
                  required
                  value={fleetForm.fleet_name}
                  onChange={(e) => setFleetForm({ ...fleetForm, fleet_name: e.target.value })}
                  placeholder="e.g. SwiftLogistics Kenya Ltd"
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Business Reg / ID</label>
                  <input
                    type="text"
                    value={fleetForm.business_registration}
                    onChange={(e) => setFleetForm({ ...fleetForm, business_registration: e.target.value })}
                    placeholder="e.g. CPR/2026/894120"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Commission %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={fleetForm.commission_rate_pct}
                    onChange={(e) => setFleetForm({ ...fleetForm, commission_rate_pct: Number(e.target.value) })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Contact Person *</label>
                <input
                  type="text"
                  required
                  value={fleetForm.contact_person}
                  onChange={(e) => setFleetForm({ ...fleetForm, contact_person: e.target.value })}
                  placeholder="e.g. John Kamau (Fleet Manager)"
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Business Phone *</label>
                  <input
                    type="text"
                    required
                    value={fleetForm.phone}
                    onChange={(e) => setFleetForm({ ...fleetForm, phone: e.target.value })}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Email *</label>
                  <input
                    type="email"
                    required
                    value={fleetForm.email}
                    onChange={(e) => setFleetForm({ ...fleetForm, email: e.target.value })}
                    placeholder="dispatch@fleet.co.ke"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Operating Counties (Comma-separated)</label>
                <input
                  type="text"
                  value={fleetForm.operating_counties}
                  onChange={(e) => setFleetForm({ ...fleetForm, operating_counties: e.target.value })}
                  placeholder="Nairobi County, Kiambu County"
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateFleetModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md"
                >
                  Save Fleet Partner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTER COURIER PROFILE */}
      {showCreateCourierModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Register Individual Courier Account</h3>
              <button onClick={() => setShowCreateCourierModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCourierSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Full Name *</label>
                <input
                  type="text"
                  required
                  value={courierForm.full_name}
                  onChange={(e) => setCourierForm({ ...courierForm, full_name: e.target.value })}
                  placeholder="e.g. Dennis Ochieng"
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Mobile Phone *</label>
                  <input
                    type="text"
                    required
                    value={courierForm.phone}
                    onChange={(e) => setCourierForm({ ...courierForm, phone: e.target.value })}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Email (Login Username) *</label>
                  <input
                    type="email"
                    required
                    value={courierForm.email}
                    onChange={(e) => setCourierForm({ ...courierForm, email: e.target.value })}
                    placeholder="courier@fleet.co.ke"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Fleet Partner *</label>
                  <select
                    value={courierForm.fleet_partner_id}
                    onChange={(e) => setCourierForm({ ...courierForm, fleet_partner_id: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="">Select Fleet Partner</option>
                    {fleets.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.fleet_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Vehicle Type *</label>
                  <select
                    value={courierForm.vehicle_type}
                    onChange={(e) => setCourierForm({ ...courierForm, vehicle_type: e.target.value as any })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="motorbike">Motorbike (Boda)</option>
                    <option value="bicycle">Bicycle</option>
                    <option value="car">Car / Van</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Vehicle Registration</label>
                  <input
                    type="text"
                    value={courierForm.vehicle_registration}
                    onChange={(e) => setCourierForm({ ...courierForm, vehicle_registration: e.target.value })}
                    placeholder="e.g. KMDE 482B"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900 uppercase"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Operating Area</label>
                  <input
                    type="text"
                    value={courierForm.operating_area}
                    onChange={(e) => setCourierForm({ ...courierForm, operating_area: e.target.value })}
                    placeholder="e.g. Westlands, CBD"
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateCourierModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md"
                >
                  Create Courier Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
