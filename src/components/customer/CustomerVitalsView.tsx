import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Activity,
  Plus,
  TrendingUp,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Trash2,
} from 'lucide-react';
import { VitalSign, CustomerProfile, UserSession } from '../../types';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CustomerVitalsViewProps {
  customer: CustomerProfile | null;
  currentUser: UserSession;
  onNavigate: (tabId: string) => void;
}

export const CustomerVitalsView: React.FC<CustomerVitalsViewProps> = ({
  customer,
  currentUser,
  onNavigate,
}) => {
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [showLogModal, setShowLogModal] = useState(false);
  const [systolic, setSystolic] = useState<number>(120);
  const [diastolic, setDiastolic] = useState<number>(80);
  const [pulse, setPulse] = useState<number>(72);
  const [bloodGlucose, setBloodGlucose] = useState<number>(105);
  const [glucoseType, setGlucoseType] = useState<'fasting' | 'random' | 'post_prandial'>('fasting');
  const [weight, setWeight] = useState<number>(70);
  const [height, setHeight] = useState<number>(175);
  const [notes, setNotes] = useState('Home self-check reading');
  const vitalForm = useCreateForm<'systolic' | 'diastolic' | 'pulse' | 'bloodGlucose'>();

  useEffect(() => {
    loadVitals();
  }, [currentUser.id]);

  const loadVitals = async () => {
    try {
      const data = await api.getCustomerVitals(currentUser.id);
      setVitals(data);
    } catch (err) {
      console.error('Failed to load vitals:', err);
    }
  };

  const calculateBmi = (w: number, hCm: number) => {
    if (!w || !hCm) return 0;
    const hM = hCm / 100;
    return Number((w / (hM * hM)).toFixed(1));
  };

  const getBmiCategory = (bmi: number) => {
    if (bmi < 18.5) return { label: 'Underweight', color: 'text-amber-600 bg-amber-50' };
    if (bmi < 25) return { label: 'Normal Weight', color: 'text-emerald-700 bg-emerald-50' };
    if (bmi < 30) return { label: 'Overweight', color: 'text-amber-700 bg-amber-50' };
    return { label: 'Obese', color: 'text-rose-700 bg-rose-50' };
  };

  const getBpCategory = (sys: number, dia: number) => {
    if (sys > 140 || dia > 90) return { label: 'High (Stage 2 Hypertension)', alert: true, color: 'text-rose-700 bg-rose-50' };
    if (sys >= 130 || dia >= 80) return { label: 'Pre-hypertension (Stage 1)', alert: false, color: 'text-amber-700 bg-amber-50' };
    if (sys < 90 || dia < 60) return { label: 'Low Blood Pressure', alert: true, color: 'text-blue-700 bg-blue-50' };
    return { label: 'Optimal / Normal', alert: false, color: 'text-emerald-700 bg-emerald-50' };
  };

  const handleSaveVital = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = vitalForm.validateFields([
      {
        field: 'systolic',
        value: systolic > 0 ? String(systolic) : '',
        required: true,
        custom: (v) => (Number(v) < 40 || Number(v) > 300 ? 'Enter a valid systolic reading (40–300)' : null),
      },
      {
        field: 'diastolic',
        value: diastolic > 0 ? String(diastolic) : '',
        required: true,
        custom: (v) => (Number(v) < 20 || Number(v) > 200 ? 'Enter a valid diastolic reading (20–200)' : null),
      },
      {
        field: 'pulse',
        value: pulse > 0 ? String(pulse) : '',
        required: true,
        custom: (v) => (Number(v) < 20 || Number(v) > 250 ? 'Enter a valid pulse reading (20–250)' : null),
      },
      {
        field: 'bloodGlucose',
        value: bloodGlucose > 0 ? String(bloodGlucose) : '',
        required: true,
        custom: (v) => (Number(v) < 10 || Number(v) > 1000 ? 'Enter a valid glucose reading' : null),
      },
    ]);
    if (!valid) return;

    await vitalForm.runSubmit(async () => {
      const newVital = await api.logCustomerVital({
        customer_id: currentUser.id,
        recorded_at: new Date().toISOString(),
        systolic_bp: systolic,
        diastolic_bp: diastolic,
        pulse_bpm: pulse,
        blood_glucose_mg_dl: bloodGlucose,
        glucose_type: glucoseType,
        weight_kg: weight,
        notes,
      });

      setVitals((prev) => [newVital, ...prev]);
      setShowLogModal(false);
      vitalForm.resetFormState();
      emitAppToast('Health vitals reading recorded successfully', 'success');
    });
  };

  const latest = vitals[0];
  const currentBmi = latest ? calculateBmi(latest.weight_kg || weight, height) : calculateBmi(weight, height);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600" />
            Vitals &amp; Biometrics Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track blood pressure, blood glucose, pulse, weight, and calculate your Body Mass Index (BMI).
          </p>
        </div>

        <button
          onClick={() => {
            vitalForm.resetFormState();
            setShowLogModal(true);
          }}
          className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Record New Vitals</span>
        </button>
      </div>

      {/* Snapshot Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Blood Pressure */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Blood Pressure</span>
          <div className="text-2xl font-extrabold text-slate-900">
            {latest ? `${latest.systolic_bp}/${latest.diastolic_bp}` : '120/80'}
            <span className="text-xs text-slate-400 font-normal ml-1">mmHg</span>
          </div>
          {latest && latest.systolic_bp && latest.diastolic_bp && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${getBpCategory(latest.systolic_bp, latest.diastolic_bp).color}`}>
              {getBpCategory(latest.systolic_bp, latest.diastolic_bp).label}
            </span>
          )}
        </div>

        {/* Pulse */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Heart Rate (Pulse)</span>
          <div className="text-2xl font-extrabold text-slate-900">
            {latest?.pulse_bpm || 72}
            <span className="text-xs text-slate-400 font-normal ml-1">bpm</span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-block bg-emerald-50 text-emerald-700">
            Resting Normal
          </span>
        </div>

        {/* Blood Glucose */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Blood Glucose</span>
          <div className="text-2xl font-extrabold text-slate-900">
            {latest?.blood_glucose_mg_dl || 105}
            <span className="text-xs text-slate-400 font-normal ml-1">mg/dL</span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-block bg-blue-50 text-blue-700">
            Fasting Normal
          </span>
        </div>

        {/* BMI */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Body Mass Index (BMI)</span>
          <div className="text-2xl font-extrabold text-slate-900">
            {currentBmi}
            <span className="text-xs text-slate-400 font-normal ml-1">kg/m²</span>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${getBmiCategory(currentBmi).color}`}>
            {getBmiCategory(currentBmi).label}
          </span>
        </div>
      </div>

      {/* Visual Trend Bars (Recent Readings) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          Recent Blood Pressure Readings (Systolic / Diastolic)
        </h3>

        <div className="pt-2 space-y-3">
          {vitals.slice(0, 5).map((v) => {
            const dateStr = new Date(v.recorded_at).toLocaleDateString();
            const sys = v.systolic_bp || 120;
            const dia = v.diastolic_bp || 80;
            const sysPct = Math.min(100, Math.max(10, ((sys - 60) / 140) * 100));

            return (
              <div key={v.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">{dateStr}</span>
                  <span className="font-mono font-bold text-slate-900">
                    {sys}/{dia} mmHg (Pulse: {v.pulse_bpm || 72} bpm)
                  </span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    style={{ width: `${sysPct}%` }}
                    className={`h-full rounded-full transition-all ${
                      sys > 135 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl animate-in fade-in rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              Record Health Vitals
            </h3>

            <form ref={vitalForm.formRef} noValidate onSubmit={handleSaveVital} className="space-y-3.5">
              <FormBannerError message={vitalForm.fieldErrors.form} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Systolic BP (Upper)</label>
                  <input
                    name="systolic"
                    type="number"
                    value={systolic}
                    onChange={(e) => {
                      setSystolic(Number(e.target.value));
                      vitalForm.clearFieldError('systolic');
                    }}
                    className={getInputErrorClass(vitalForm.fieldErrors.systolic)}
                  />
                  <FormFieldError message={vitalForm.fieldErrors.systolic} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Diastolic BP (Lower)</label>
                  <input
                    name="diastolic"
                    type="number"
                    value={diastolic}
                    onChange={(e) => {
                      setDiastolic(Number(e.target.value));
                      vitalForm.clearFieldError('diastolic');
                    }}
                    className={getInputErrorClass(vitalForm.fieldErrors.diastolic)}
                  />
                  <FormFieldError message={vitalForm.fieldErrors.diastolic} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pulse (bpm)</label>
                  <input
                    name="pulse"
                    type="number"
                    value={pulse}
                    onChange={(e) => {
                      setPulse(Number(e.target.value));
                      vitalForm.clearFieldError('pulse');
                    }}
                    className={getInputErrorClass(vitalForm.fieldErrors.pulse)}
                  />
                  <FormFieldError message={vitalForm.fieldErrors.pulse} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Glucose (mg/dL)</label>
                  <input
                    name="bloodGlucose"
                    type="number"
                    value={bloodGlucose}
                    onChange={(e) => {
                      setBloodGlucose(Number(e.target.value));
                      vitalForm.clearFieldError('bloodGlucose');
                    }}
                    className={getInputErrorClass(vitalForm.fieldErrors.bloodGlucose)}
                  />
                  <FormFieldError message={vitalForm.fieldErrors.bloodGlucose} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    value={weight}
                    onChange={(e) => setWeight(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Height (cm)</label>
                  <input
                    type="number"
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Taken after 15 min rest, morning fasting"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    vitalForm.resetFormState();
                    setShowLogModal(false);
                  }}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <div className="flex-1 [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={vitalForm.isSubmitting}
                    isSlow={vitalForm.isSlow}
                    label="Save Reading"
                    loadingLabel="Saving..."
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
