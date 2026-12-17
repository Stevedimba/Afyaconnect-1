import React, { useState, useRef } from 'react';
import {
  Upload,
  Image as ImageIcon,
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Palette,
  Sparkles,
} from 'lucide-react';
import { PharmacyTenant } from '../../types';
import { api } from '../../services/api';

interface PharmacyLogoUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  pharmacy: PharmacyTenant | null;
  onLogoUpdated: (updatedPharmacy: PharmacyTenant) => void;
}

const PRESET_LOGOS = [
  {
    name: 'AfyaCare Emerald Cross',
    url: '/assets/images/afyacare_brand_mark_1790238513603.webp',
  },
  {
    name: 'Clinical Rx Crest',
    url: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=200&auto=format&fit=crop&q=80&fm=webp',
  },
  {
    name: 'Modern Med Pill',
    url: 'https://images.unsplash.com/photo-1576602976047-174e57a47881?w=200&auto=format&fit=crop&q=80&fm=webp',
  },
];

const PRESET_COLORS = [
  { name: 'Emerald', value: '#059669', bg: 'bg-emerald-600' },
  { name: 'Teal', value: '#0d9488', bg: 'bg-teal-600' },
  { name: 'Blue', value: '#2563eb', bg: 'bg-blue-600' },
  { name: 'Indigo', value: '#4f46e5', bg: 'bg-indigo-600' },
  { name: 'Slate', value: '#334155', bg: 'bg-slate-700' },
];

export const PharmacyLogoUploadModal: React.FC<PharmacyLogoUploadModalProps> = ({
  isOpen,
  onClose,
  pharmacy,
  onLogoUpdated,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>(pharmacy?.logo_url || '');
  const [selectedColor, setSelectedColor] = useState<string>(pharmacy?.brand_color || '#059669');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync state when pharmacy changes
  React.useEffect(() => {
    if (pharmacy) {
      setPreviewUrl(pharmacy.logo_url || '');
      setSelectedColor(pharmacy.brand_color || '#059669');
      setError(null);
      setSuccessMessage(null);
    }
  }, [pharmacy, isOpen]);

  if (!isOpen || !pharmacy) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, SVG, or WebP).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('File size must be under 2MB for optimal performance.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!previewUrl) {
      setError('Please select or upload a logo image first.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const updated = await api.updatePharmacyLogo(pharmacy.id, previewUrl, selectedColor);
      setSuccessMessage('Pharmacy logo and branding updated successfully!');
      onLogoUpdated(updated);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Failed to save pharmacy logo');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-100 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Pharmacy Brand & Logo Settings
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {pharmacy.name} ({pharmacy.pharmacy_code})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Logo Preview Card */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="relative group">
              <div
                className="w-20 h-20 rounded-xl overflow-hidden border-2 border-white shadow-md flex items-center justify-center bg-white"
                style={{ borderColor: selectedColor }}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={pharmacy.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Building2 className="w-10 h-10 text-slate-300" />
                )}
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 p-1.5 bg-slate-900 text-white rounded-full shadow hover:bg-slate-800 transition-transform active:scale-95 cursor-pointer"
                title="Upload image"
              >
                <Upload className="w-3 h-3" />
              </button>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1">
              <div className="text-xs font-semibold text-slate-900">
                Facility Brand Mark
              </div>
              <p className="text-[11px] text-slate-500">
                This logo will appear on the top navigation bar, patient prescription receipts, dispensing labels, and SMS communications.
              </p>
              <div className="pt-1 flex flex-wrap gap-2 justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3 text-slate-500" />
                  Choose File from Device
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl('')}
                    className="px-2 py-1 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                  >
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Preset Clinical Brand Marks */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Or Choose from Clinical Brand Presets</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {PRESET_LOGOS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => setPreviewUrl(preset.url)}
                  className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col items-center text-center gap-1.5 ${
                    previewUrl === preset.url
                      ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.name}
                    loading="lazy"
                    decoding="async"
                    className="w-10 h-10 rounded-md object-cover border border-slate-100"
                  />
                  <span className="text-[10px] font-medium text-slate-700 leading-tight">
                    {preset.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Accent Color Selection */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              <span>Pharmacy Primary Theme Accent</span>
            </div>
            <div className="flex items-center gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedColor(c.value)}
                  className={`w-7 h-7 rounded-full ${c.bg} transition-all cursor-pointer flex items-center justify-center text-white ${
                    selectedColor === c.value ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                  title={c.name}
                >
                  {selectedColor === c.value && <CheckCircle2 className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving Logo...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Pharmacy Branding
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
