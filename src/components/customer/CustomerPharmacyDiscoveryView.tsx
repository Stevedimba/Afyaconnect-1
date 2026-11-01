import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Search,
  Navigation,
  Clock,
  Truck,
  Phone,
  ShieldCheck,
  Star,
  ExternalLink,
  Pill,
  Upload,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { PharmacyTenant, CustomerProfile } from '../../types';
import { api } from '../../services/api';

interface CustomerPharmacyDiscoveryViewProps {
  customer: CustomerProfile | null;
  onSelectPharmacy: (pharmacy: PharmacyTenant) => void;
  onNavigate: (tabId: string) => void;
}

export const CustomerPharmacyDiscoveryView: React.FC<CustomerPharmacyDiscoveryViewProps> = ({
  customer,
  onSelectPharmacy,
  onNavigate,
}) => {
  const [pharmacies, setPharmacies] = useState<PharmacyTenant[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCounty, setSelectedCounty] = useState('All');
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [activePin, setActivePin] = useState<PharmacyTenant | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [preferredPhId, setPreferredPhId] = useState<string | undefined>(customer?.preferred_pharmacy_id);

  useEffect(() => {
    loadPharmacies();
  }, []);

  const loadPharmacies = async (lat?: number, lng?: number) => {
    try {
      const data = await api.getCustomerPharmacies(lat, lng);
      setPharmacies(data);
      if (data.length > 0 && !activePin) {
        setActivePin(data[0]);
      }
    } catch (err) {
      console.error('Failed to load customer pharmacies:', err);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        loadPharmacies(latitude, longitude);
        setLocationNotice(`Located: Lat ${latitude.toFixed(3)}, Lng ${longitude.toFixed(3)} - Distances updated.`);
        setTimeout(() => setLocationNotice(null), 4000);
      },
      () => {
        setIsLocating(false);
        setLocationNotice('Location access denied or unavailable. Showing all verified Kenya facilities.');
        setTimeout(() => setLocationNotice(null), 4000);
      }
    );
  };

  const handleSetPreferred = async (ph: PharmacyTenant) => {
    try {
      setPreferredPhId(ph.id);
      if (customer) {
        await api.updateCustomerProfile({
          preferred_pharmacy_id: ph.id,
        });
      }
    } catch (err) {
      console.error('Failed to set preferred pharmacy:', err);
    }
  };

  // Filter pharmacies
  const filtered = pharmacies.filter((p) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      (p.county && p.county.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q));
    const matchesCounty = selectedCounty === 'All' || p.county === selectedCounty;
    const matchesDelivery = !deliveryOnly || p.delivery_available;
    return matchesSearch && matchesCounty && matchesDelivery;
  });

  const counties = ['All', ...Array.from(new Set(pharmacies.map((p) => p.county || 'Nairobi')))];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600" />
            Find a Verified Pharmacy Near You
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Search licensed community pharmacies across Kenya, compare real-time stock, and order for doorstep delivery or pickup.
          </p>
        </div>

        <button
          onClick={handleUseMyLocation}
          disabled={isLocating}
          className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs self-start md:self-auto"
        >
          <Navigation className={`w-4 h-4 ${isLocating ? 'animate-spin' : ''}`} />
          <span>{isLocating ? 'Locating...' : 'Use My Current GPS Location'}</span>
        </button>
      </div>

      {locationNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{locationNotice}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search pharmacy name, town, road or estate..."
            className="w-full pl-10 pr-3.5 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">County:</label>
          <select
            value={selectedCounty}
            onChange={(e) => setSelectedCounty(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600 bg-white"
          >
            {counties.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer ml-auto">
          <input
            type="checkbox"
            checked={deliveryOnly}
            onChange={(e) => setDeliveryOnly(e.target.checked)}
            className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
          />
          <span>Doorstep Delivery Available</span>
        </label>
      </div>

      {/* Map & List Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Map Visualizer (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900 rounded-2xl border border-slate-800 p-5 text-white flex flex-col justify-between shadow-md min-h-[380px] relative overflow-hidden">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800 z-10">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold">Kenya Geolocation Network</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Live Pins: {filtered.length}</span>
          </div>

          {/* SVG Map Canvas with Interactive Kenya Coordinates */}
          <div className="relative my-4 flex-1 flex items-center justify-center">
            {/* Kenya Silhouette Vector Representation */}
            <svg
              viewBox="0 0 400 400"
              className="w-full h-64 text-slate-800/80 stroke-slate-700/60 fill-slate-800/40"
            >
              <polygon
                points="120,40 280,30 360,140 320,290 240,360 140,320 80,180 120,40"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <circle cx="200" cy="200" r="140" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.2" />
              <circle cx="200" cy="200" r="90" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.3" />
            </svg>

            {/* Dynamic Pins */}
            {filtered.map((ph, idx) => {
              // Map simulated coordinate positions inside canvas
              const xPos = 40 + ((idx * 55 + 50) % 280);
              const yPos = 50 + ((idx * 60 + 40) % 240);
              const isSelected = activePin?.id === ph.id;

              return (
                <div
                  key={ph.id}
                  style={{ left: `${xPos}px`, top: `${yPos}px` }}
                  onClick={() => setActivePin(ph)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all ${
                    isSelected ? 'scale-125 z-20' : 'hover:scale-110 z-10'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-full shadow-lg flex items-center justify-center ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 ring-4 ring-emerald-400/40'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] bg-slate-950/80 px-1.5 py-0.5 rounded font-bold text-white whitespace-nowrap block mt-1 shadow-xs">
                    {ph.name.slice(0, 14)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Active Pin Info Card */}
          {activePin && (
            <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 z-10 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300">{activePin.name}</span>
                <span className="text-[10px] bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded border border-emerald-800">
                  {activePin.distance_km ? `${activePin.distance_km} km away` : 'Nearby'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{activePin.address || 'Central Business District'}</p>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => {
                    onSelectPharmacy(activePin);
                    onNavigate('order-medicine');
                  }}
                  className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded text-center"
                >
                  Order Stock
                </button>
                <button
                  onClick={() => {
                    onSelectPharmacy(activePin);
                    onNavigate('prescriptions');
                  }}
                  className="flex-1 py-1.5 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded text-center"
                >
                  Upload Rx
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pharmacy Cards List (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {filtered.length === 0 ? (
            <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-slate-500 space-y-2">
              <p className="text-sm font-semibold text-slate-700">No pharmacies match your filters</p>
              <p className="text-xs">Try selecting &apos;All&apos; counties or clearing search keywords.</p>
            </div>
          ) : (
            filtered.map((ph) => {
              const isPreferred = preferredPhId === ph.id;

              return (
                <div
                  key={ph.id}
                  className={`bg-white rounded-xl border p-5 transition-all shadow-xs space-y-3.5 ${
                    isPreferred
                      ? 'border-emerald-500 ring-2 ring-emerald-500/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm">{ph.name}</h3>
                        <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          Verified PPB
                        </span>
                        {isPreferred && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                            <Star className="w-3 h-3 text-amber-600 fill-amber-600" />
                            Preferred Pharmacy
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>{ph.address || 'Nairobi City Centre'}, {ph.county || 'Nairobi'}</span>
                      </p>
                    </div>

                    <button
                      onClick={() => handleSetPreferred(ph)}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        isPreferred
                          ? 'bg-amber-50 text-amber-900 border-amber-300 font-bold'
                          : 'text-slate-600 hover:bg-slate-50 border-slate-200'
                      }`}
                    >
                      {isPreferred ? '★ Preferred' : '☆ Set as Preferred'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-2 border-y border-slate-100 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{ph.operating_hours || '8:00 AM - 9:00 PM'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-slate-400" />
                      <span>Delivery: KES {ph.delivery_fee || 150}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{ph.contact_phone || '+254 700 000 000'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => {
                        onSelectPharmacy(ph);
                        onNavigate('order-medicine');
                      }}
                      className="flex-1 min-w-[130px] py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Pill className="w-3.5 h-3.5" />
                      <span>Order Medicines</span>
                    </button>

                    <button
                      onClick={() => {
                        onSelectPharmacy(ph);
                        onNavigate('prescriptions');
                      }}
                      className="flex-1 min-w-[130px] py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Prescription</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
