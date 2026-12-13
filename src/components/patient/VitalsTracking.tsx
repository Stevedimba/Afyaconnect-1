import React, { useState, useMemo } from 'react';
import {
  Activity,
  HeartPulse,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Info,
  Calendar,
  Filter,
  Download,
  Share2,
  Home,
  Stethoscope,
  Sparkles,
  RefreshCw,
  Droplets,
  Heart,
  Scale,
  Wind,
  PhoneCall,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { VitalSign, PatientRecord } from '../../types';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface VitalsTrackingProps {
  patient: PatientRecord;
  vitals: VitalSign[];
  onRefresh: () => void;
}

export const VitalsTracking: React.FC<VitalsTrackingProps> = ({
  patient,
  vitals,
  onRefresh,
}) => {
  // Form State
  const [showLogForm, setShowLogForm] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const vitalFormHook = useCreateForm<
    'systolic' | 'diastolic' | 'bloodGlucose' | 'pulse' | 'spo2' | 'weight'
  >();

  // Form Inputs
  const [systolic, setSystolic] = useState<number>(128);
  const [diastolic, setDiastolic] = useState<number>(82);
  const [pulse, setPulse] = useState<number>(72);
  const [bloodGlucose, setBloodGlucose] = useState<number>(110);
  const [glucoseUnit, setGlucoseUnit] = useState<'mg_dl' | 'mmol_l'>('mg_dl');
  const [glucoseType, setGlucoseType] = useState<'fasting' | 'random' | 'post-prandial'>('fasting');
  const [spo2, setSpo2] = useState<number | ''>(98);
  const [weight, setWeight] = useState<number | ''>(81.5);
  const [notes, setNotes] = useState<string>('Home morning measurement. Rested 5 mins before cuff inflation.');
  const [arm, setArm] = useState<'left' | 'right'>('left');
  const [bodyPosition, setBodyPosition] = useState<'sitting' | 'lying' | 'standing'>('sitting');

  // Chart & Table Filter State
  const [activeMetricTab, setActiveMetricTab] = useState<'all' | 'bp' | 'glucose' | 'pulse'>('all');
  const [timeRange, setTimeRange] = useState<'7' | '14' | 'all'>('14');
  const [tableFilter, setTableFilter] = useState<'all' | 'patient' | 'clinician' | 'flagged'>('all');
  const [hoveredPoint, setHoveredPoint] = useState<VitalSign | null>(null);

  // Sort vitals chronologically for analysis and chart (oldest to newest for charts)
  const chronologicalVitals = useMemo(() => {
    return [...vitals].sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    );
  }, [vitals]);

  // Display vitals newest first for table
  const newestFirstVitals = useMemo(() => {
    return [...vitals].sort(
      (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
    );
  }, [vitals]);

  // Filtered vitals based on time range
  const chartVitals = useMemo(() => {
    if (timeRange === '7') return chronologicalVitals.slice(-7);
    if (timeRange === '14') return chronologicalVitals.slice(-14);
    return chronologicalVitals;
  }, [chronologicalVitals, timeRange]);

  // Latest Vital Sign
  const latestVital = newestFirstVitals[0] || null;

  // Compute Averages & Trends
  const stats = useMemo(() => {
    if (vitals.length === 0) {
      return {
        avgSys: 120,
        avgDia: 80,
        avgGlucose: 100,
        avgPulse: 72,
        bpTrend: 'stable',
        glucoseTrend: 'stable',
        totalReadings: 0,
        selfLoggedCount: 0,
      };
    }

    const sysList = vitals.filter((v) => v.systolic_bp).map((v) => v.systolic_bp!);
    const diaList = vitals.filter((v) => v.diastolic_bp).map((v) => v.diastolic_bp!);
    const bgList = vitals.filter((v) => v.blood_glucose_mg_dl).map((v) => v.blood_glucose_mg_dl!);
    const pulseList = vitals.filter((v) => v.pulse_bpm).map((v) => v.pulse_bpm!);

    const avgSys = sysList.length ? Math.round(sysList.reduce((a, b) => a + b, 0) / sysList.length) : 120;
    const avgDia = diaList.length ? Math.round(diaList.reduce((a, b) => a + b, 0) / diaList.length) : 80;
    const avgGlucose = bgList.length ? Math.round(bgList.reduce((a, b) => a + b, 0) / bgList.length) : 100;
    const avgPulse = pulseList.length ? Math.round(pulseList.reduce((a, b) => a + b, 0) / pulseList.length) : 72;

    // Trend calculation (last reading vs average)
    let bpTrend: 'up' | 'down' | 'stable' = 'stable';
    if (latestVital?.systolic_bp) {
      if (latestVital.systolic_bp > avgSys + 4) bpTrend = 'up';
      else if (latestVital.systolic_bp < avgSys - 4) bpTrend = 'down';
    }

    let glucoseTrend: 'up' | 'down' | 'stable' = 'stable';
    if (latestVital?.blood_glucose_mg_dl) {
      if (latestVital.blood_glucose_mg_dl > avgGlucose + 10) glucoseTrend = 'up';
      else if (latestVital.blood_glucose_mg_dl < avgGlucose - 10) glucoseTrend = 'down';
    }

    const selfLoggedCount = vitals.filter((v) => v.entered_by === 'patient').length;

    return {
      avgSys,
      avgDia,
      avgGlucose,
      avgPulse,
      bpTrend,
      glucoseTrend,
      totalReadings: vitals.length,
      selfLoggedCount,
    };
  }, [vitals, latestVital]);

  // Live Clinical Classification Helpers
  const getBpClassification = (sys: number, dia: number) => {
    if (sys >= 180 || dia >= 120) {
      return {
        label: 'Hypertensive Crisis',
        badgeClass: 'bg-red-900 text-white animate-pulse',
        description: 'Urgent: Values exceed 180/120 mmHg. Contact emergency care or pharmacy.',
        level: 'critical',
      };
    }
    if (sys >= 140 || dia >= 90) {
      return {
        label: 'Stage 2 Hypertension',
        badgeClass: 'bg-red-100 text-red-800 border-red-300',
        description: 'Above targeted range. Continue prescribed medication as directed.',
        level: 'high',
      };
    }
    if ((sys >= 130 && sys <= 139) || (dia >= 80 && dia <= 89)) {
      return {
        label: 'Stage 1 Hypertension',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
        description: 'Slightly elevated chronic target. Monitored for treatment adjustment.',
        level: 'elevated',
      };
    }
    if (sys >= 120 && sys <= 129 && dia < 80) {
      return {
        label: 'Elevated BP',
        badgeClass: 'bg-yellow-100 text-yellow-800 border-yellow-300',
        description: 'Systolic between 120-129 mmHg. Maintain low-sodium lifestyle.',
        level: 'mild',
      };
    }
    return {
      label: 'Optimal / Normal',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      description: 'Within healthy guideline target (< 120/80 mmHg).',
      level: 'normal',
    };
  };

  const getGlucoseClassification = (bg: number, type: 'fasting' | 'random' | 'post-prandial') => {
    if (bg < 70) {
      return {
        label: 'Hypoglycemia Alert (< 70)',
        badgeClass: 'bg-red-600 text-white animate-pulse',
        description: 'Low blood sugar! Consume 15g fast-acting carbohydrate (juice/honey) immediately.',
      };
    }
    if (type === 'fasting') {
      if (bg <= 100) return { label: 'Normal Fasting', badgeClass: 'bg-emerald-100 text-emerald-800', description: '70-100 mg/dL optimal target' };
      if (bg <= 125) return { label: 'Elevated Fasting', badgeClass: 'bg-amber-100 text-amber-800', description: '101-125 mg/dL slightly above target' };
      return { label: 'High Fasting', badgeClass: 'bg-red-100 text-red-800', description: '≥ 126 mg/dL above fasting threshold' };
    } else {
      if (bg <= 140) return { label: 'Normal Post-Meal', badgeClass: 'bg-emerald-100 text-emerald-800', description: '< 140 mg/dL target' };
      if (bg <= 199) return { label: 'Elevated Post-Meal', badgeClass: 'bg-amber-100 text-amber-800', description: '140-199 mg/dL post-meal' };
      return { label: 'Critical Post-Meal', badgeClass: 'bg-red-100 text-red-800', description: '≥ 200 mg/dL critical threshold' };
    }
  };

  const getPulseClassification = (hr: number) => {
    if (hr < 60) return { label: 'Bradycardia (<60)', badgeClass: 'bg-blue-100 text-blue-800' };
    if (hr > 100) return { label: 'Tachycardia (>100)', badgeClass: 'bg-amber-100 text-amber-800' };
    return { label: 'Normal Resting (60-100)', badgeClass: 'bg-emerald-100 text-emerald-800' };
  };

  const currentBpFeedback = getBpClassification(systolic, diastolic);
  const currentGlucoseFeedback = getGlucoseClassification(bloodGlucose, glucoseType);
  const currentPulseFeedback = getPulseClassification(pulse);

  // Quick Preset Handlers
  const applyPreset = (preset: 'morning' | 'evening' | 'post_meal' | 'unwell') => {
    if (preset === 'morning') {
      setSystolic(126);
      setDiastolic(80);
      setPulse(68);
      setBloodGlucose(105);
      setGlucoseType('fasting');
      setNotes('Morning routine before breakfast. Sitting in quiet room for 5 mins.');
    } else if (preset === 'evening') {
      setSystolic(132);
      setDiastolic(84);
      setPulse(74);
      setBloodGlucose(122);
      setGlucoseType('random');
      setNotes('Evening check after dinner and taking evening medication.');
    } else if (preset === 'post_meal') {
      setSystolic(128);
      setDiastolic(82);
      setPulse(78);
      setBloodGlucose(138);
      setGlucoseType('post-prandial');
      setNotes('2 hours post-lunch blood sugar & pressure check.');
    } else if (preset === 'unwell') {
      setSystolic(148);
      setDiastolic(94);
      setPulse(88);
      setBloodGlucose(145);
      setGlucoseType('random');
      setNotes('Experiencing mild headache and fatigue. Checking vitals.');
    }
  };

  // Submit Handler
  const handleSaveVital = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);

    const ok = vitalFormHook.validateFields([
      {
        field: 'systolic',
        value: systolic,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 70 || Number(val) > 260
            ? 'Systolic BP must be between 70 and 260 mmHg'
            : null,
      },
      {
        field: 'diastolic',
        value: diastolic,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 40 || Number(val) > 160
            ? 'Diastolic BP must be between 40 and 160 mmHg'
            : null,
      },
      {
        field: 'bloodGlucose',
        value: bloodGlucose,
        required: true,
        custom: (val) => {
          const n = Number(val);
          const minVal = glucoseUnit === 'mmol_l' ? 2 : 30;
          const maxVal = glucoseUnit === 'mmol_l' ? 35 : 600;
          return !Number.isFinite(n) || n < minVal || n > maxVal
            ? `Glucose must be between ${minVal} and ${maxVal} ${glucoseUnit === 'mmol_l' ? 'mmol/L' : 'mg/dL'}`
            : null;
        },
      },
      {
        field: 'pulse',
        value: pulse,
        required: true,
        custom: (val) =>
          !Number.isFinite(Number(val)) || Number(val) < 35 || Number(val) > 220
            ? 'Pulse rate must be between 35 and 220 bpm'
            : null,
      },
      {
        field: 'spo2',
        value: spo2,
        custom: (val) => {
          if (val === '' || val === undefined || val === null) return null;
          const n = Number(val);
          return !Number.isFinite(n) || n < 70 || n > 100
            ? 'SpO2 must be between 70% and 100%'
            : null;
        },
      },
      {
        field: 'weight',
        value: weight,
        custom: (val) => {
          if (val === '' || val === undefined || val === null) return null;
          const n = Number(val);
          return !Number.isFinite(n) || n < 30 || n > 250
            ? 'Weight must be between 30 and 250 kg'
            : null;
        },
      },
    ]);
    if (!ok) return;

    // Convert glucose if entered in mmol/L: 1 mmol/L = 18 mg/dL
    const finalBg = glucoseUnit === 'mmol_l' ? Math.round(bloodGlucose * 18) : bloodGlucose;

    const payload = {
      systolic_bp: Number(systolic),
      diastolic_bp: Number(diastolic),
      pulse_bpm: Number(pulse),
      blood_glucose_mg_dl: finalBg,
      glucose_type: glucoseType,
      spo2_percent: spo2 !== '' ? Number(spo2) : undefined,
      weight_kg: weight !== '' ? Number(weight) : undefined,
      notes: `${notes.trim()} [Arm: ${arm.toUpperCase()}, Posture: ${bodyPosition}]`,
    };

    await vitalFormHook.runSubmit(async () => {
      await api.addVital(patient.id, payload);
      const msg = 'Measurement recorded successfully! Your clinical pharmacist has been updated.';
      setSuccessMessage(msg);
      setShowLogForm(false);
      vitalFormHook.resetFormState();
      emitAppToast(msg, 'success');
      onRefresh();
      setTimeout(() => setSuccessMessage(null), 5000);
    });
  };

  // Filtered Table Data
  const displayedTableVitals = useMemo(() => {
    return newestFirstVitals.filter((v) => {
      if (tableFilter === 'patient') return v.entered_by === 'patient';
      if (tableFilter === 'clinician') return v.entered_by !== 'patient';
      if (tableFilter === 'flagged') return v.status === 'elevated' || v.status === 'critical';
      return true;
    });
  }, [newestFirstVitals, tableFilter]);

  // Export CSV
  const handleExportCSV = () => {
    const headers = [
      'Date',
      'Time',
      'Recorded By',
      'Systolic (mmHg)',
      'Diastolic (mmHg)',
      'Pulse (bpm)',
      'Glucose (mg/dL)',
      'Glucose Context',
      'SpO2 (%)',
      'Weight (kg)',
      'Clinical Status',
      'Notes',
    ];

    const rows = newestFirstVitals.map((v) => [
      new Date(v.recorded_at).toLocaleDateString(),
      new Date(v.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      v.entered_by === 'patient' ? 'Self-Logged' : v.entered_by_name || 'Care Team',
      v.systolic_bp || '',
      v.diastolic_bp || '',
      v.pulse_bpm || '',
      v.blood_glucose_mg_dl || '',
      v.glucose_type || '',
      v.spo2_percent || '',
      v.weight_kg || '',
      v.status,
      `"${(v.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${patient.name.replace(/\s+/g, '_')}_Chronic_Vitals_Log.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg">
                <HeartPulse className="w-5 h-5" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Chronic Care Vitals Tracking
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-emerald-100 text-emerald-800">
                Live Clinical Sync
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Log daily blood pressure, blood glucose, and heart rate for chronic care management. Measurements are monitored by your clinical pharmacist,{' '}
              <strong className="text-slate-800">{patient.assigned_pharmacist_name || 'your assigned clinical pharmacist'}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              onClick={() => setShowLogForm(!showLogForm)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {showLogForm ? 'Hide Form' : 'Log New Reading'}
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {successMessage && (
          <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* QUICK LOG FORM ACCORDION / DRAWER */}
      {showLogForm && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-md p-6 space-y-6 animate-in slide-in-from-top-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                Record Home Vitals Measurement
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Automatically stamped as <span className="font-mono text-blue-700 font-semibold">Self-Logged (Patient)</span> under Kenya Data Protection Act protocols.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">Quick fill:</span>
              <button
                type="button"
                onClick={() => applyPreset('morning')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] text-slate-700"
              >
                🌅 Morning Fasting
              </button>
              <button
                type="button"
                onClick={() => applyPreset('evening')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] text-slate-700"
              >
                💊 Evening Rx
              </button>
              <button
                type="button"
                onClick={() => applyPreset('post_meal')}
                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] text-slate-700"
              >
                🍽️ Post-Meal
              </button>
            </div>
          </div>

          <form ref={vitalFormHook.formRef} onSubmit={handleSaveVital} noValidate className="space-y-6">
            <FormBannerError message={vitalFormHook.fieldErrors.form} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Card 1: Blood Pressure */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Heart className="w-4 h-4 text-red-500" />
                    Blood Pressure
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">mmHg</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Systolic <span className="text-slate-400">(Top)</span>
                    </label>
                    <input
                      name="systolic"
                      type="number"
                      min={70}
                      max={260}
                      value={systolic}
                      onChange={(e) => {
                        setSystolic(Number(e.target.value));
                        vitalFormHook.clearFieldError('systolic');
                      }}
                      className={getInputErrorClass(
                        vitalFormHook.fieldErrors.systolic,
                        'w-full px-3 py-2 border rounded-lg text-sm font-bold font-mono text-slate-900 focus:outline-none',
                        'border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500'
                      )}
                    />
                    <FormFieldError message={vitalFormHook.fieldErrors.systolic} />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Diastolic <span className="text-slate-400">(Bottom)</span>
                    </label>
                    <input
                      name="diastolic"
                      type="number"
                      min={40}
                      max={160}
                      value={diastolic}
                      onChange={(e) => {
                        setDiastolic(Number(e.target.value));
                        vitalFormHook.clearFieldError('diastolic');
                      }}
                      className={getInputErrorClass(
                        vitalFormHook.fieldErrors.diastolic,
                        'w-full px-3 py-2 border rounded-lg text-sm font-bold font-mono text-slate-900 focus:outline-none',
                        'border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500'
                      )}
                    />
                    <FormFieldError message={vitalFormHook.fieldErrors.diastolic} />
                  </div>
                </div>

                {/* Live Classification Badge */}
                <div className="pt-1">
                  <div className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center justify-between ${currentBpFeedback.badgeClass}`}>
                    <span>{currentBpFeedback.label}</span>
                    <span className="font-mono text-[10px]">{systolic}/{diastolic}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 italic leading-tight">
                    {currentBpFeedback.description}
                  </p>
                </div>
              </div>

              {/* Card 2: Blood Glucose */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Droplets className="w-4 h-4 text-amber-500" />
                    Blood Glucose
                  </div>
                  <div className="flex items-center gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setGlucoseUnit('mg_dl')}
                      className={`px-1.5 py-0.5 rounded font-mono ${glucoseUnit === 'mg_dl' ? 'bg-slate-900 text-white font-bold' : 'text-slate-500'}`}
                    >
                      mg/dL
                    </button>
                    <button
                      type="button"
                      onClick={() => setGlucoseUnit('mmol_l')}
                      className={`px-1.5 py-0.5 rounded font-mono ${glucoseUnit === 'mmol_l' ? 'bg-slate-900 text-white font-bold' : 'text-slate-500'}`}
                    >
                      mmol/L
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Reading Value
                    </label>
                    <input
                      name="bloodGlucose"
                      type="number"
                      step={glucoseUnit === 'mmol_l' ? '0.1' : '1'}
                      min={glucoseUnit === 'mmol_l' ? 2 : 30}
                      max={glucoseUnit === 'mmol_l' ? 35 : 600}
                      value={bloodGlucose}
                      onChange={(e) => {
                        setBloodGlucose(Number(e.target.value));
                        vitalFormHook.clearFieldError('bloodGlucose');
                      }}
                      className={getInputErrorClass(
                        vitalFormHook.fieldErrors.bloodGlucose,
                        'w-full px-3 py-2 border rounded-lg text-sm font-bold font-mono text-slate-900 focus:outline-none',
                        'border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500'
                      )}
                    />
                    <FormFieldError message={vitalFormHook.fieldErrors.bloodGlucose} />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Context</label>
                    <select
                      value={glucoseType}
                      onChange={(e) => setGlucoseType(e.target.value as any)}
                      className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                    >
                      <option value="fasting">Fasting</option>
                      <option value="random">Random</option>
                      <option value="post-prandial">2h Post-Meal</option>
                    </select>
                  </div>
                </div>

                {/* Live Classification Badge */}
                <div className="pt-1">
                  <div className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center justify-between ${currentGlucoseFeedback.badgeClass}`}>
                    <span>{currentGlucoseFeedback.label}</span>
                    <span className="font-mono text-[10px]">
                      {bloodGlucose} {glucoseUnit === 'mmol_l' ? 'mmol/L' : 'mg/dL'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 italic leading-tight">
                    {currentGlucoseFeedback.description}
                  </p>
                </div>
              </div>

              {/* Card 3: Heart Rate & Lifestyle */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Activity className="w-4 h-4 text-blue-500" />
                    Heart Rate / Pulse
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">bpm</span>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Pulse (Beats/Min)</label>
                  <input
                    name="pulse"
                    type="number"
                    min={35}
                    max={220}
                    value={pulse}
                    onChange={(e) => {
                      setPulse(Number(e.target.value));
                      vitalFormHook.clearFieldError('pulse');
                    }}
                    className={getInputErrorClass(
                      vitalFormHook.fieldErrors.pulse,
                      'w-full px-3 py-2 border rounded-lg text-sm font-bold font-mono text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500'
                    )}
                  />
                  <FormFieldError message={vitalFormHook.fieldErrors.pulse} />
                </div>

                <div className="pt-1">
                  <div className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center justify-between ${currentPulseFeedback.badgeClass}`}>
                    <span>{currentPulseFeedback.label}</span>
                    <span className="font-mono text-[10px]">{pulse} bpm</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2">
                    <span>Target: 60-100 bpm</span>
                    <span>Regular rhythm</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Markers: SpO2, Weight, Arm, Posture & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs pt-1 border-t border-slate-100">
              <div>
                <label className="block text-slate-600 mb-1 flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-sky-500" />
                  Oxygen SpO2 (%) <span className="text-slate-400 text-[10px]">Optional</span>
                </label>
                <input
                  name="spo2"
                  type="number"
                  min={70}
                  max={100}
                  placeholder="98"
                  value={spo2}
                  onChange={(e) => {
                    setSpo2(e.target.value === '' ? '' : Number(e.target.value));
                    vitalFormHook.clearFieldError('spo2');
                  }}
                  className={getInputErrorClass(
                    vitalFormHook.fieldErrors.spo2,
                    'w-full px-3 py-1.5 border rounded-md font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={vitalFormHook.fieldErrors.spo2} />
              </div>

              <div>
                <label className="block text-slate-600 mb-1 flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-indigo-500" />
                  Weight (kg) <span className="text-slate-400 text-[10px]">Optional</span>
                </label>
                <input
                  name="weight"
                  type="number"
                  step="0.1"
                  min={30}
                  max={250}
                  placeholder="81.5"
                  value={weight}
                  onChange={(e) => {
                    setWeight(e.target.value === '' ? '' : Number(e.target.value));
                    vitalFormHook.clearFieldError('weight');
                  }}
                  className={getInputErrorClass(
                    vitalFormHook.fieldErrors.weight,
                    'w-full px-3 py-1.5 border rounded-md font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={vitalFormHook.fieldErrors.weight} />
              </div>

              <div>
                <label className="block text-slate-600 mb-1">Measurement Arm</label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="arm"
                      checked={arm === 'left'}
                      onChange={() => setArm('left')}
                    />
                    <span>Left Arm</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="arm"
                      checked={arm === 'right'}
                      onChange={() => setArm('right')}
                    />
                    <span>Right Arm</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1">Body Posture</label>
                <select
                  value={bodyPosition}
                  onChange={(e) => setBodyPosition(e.target.value as any)}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                >
                  <option value="sitting">Sitting (Standard)</option>
                  <option value="lying">Lying Down (Supine)</option>
                  <option value="standing">Standing (Orthostatic)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">
                Contextual Notes & Symptoms <span className="text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Took morning Losartan 50mg at 7:00 AM. Feeling calm."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Encrypted & scoped under AfyaCare Multi-Tenancy Privacy Rules</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowLogForm(false);
                    vitalFormHook.resetFormState();
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={vitalFormHook.isSubmitting}
                  isSlow={vitalFormHook.isSlow}
                  label="Save & Share with Care Team"
                  loadingLabel="Saving..."
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  className="px-5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                />
              </div>
            </div>
          </form>
        </div>
      )}

      {/* METRIC KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Latest Blood Pressure */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 flex items-center gap-1.5 font-medium">
              <Heart className="w-3.5 h-3.5 text-red-500" />
              Blood Pressure
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Target &lt;130/80
            </span>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-slate-900 tracking-tight">
                {latestVital?.systolic_bp && latestVital?.diastolic_bp
                  ? `${latestVital.systolic_bp}/${latestVital.diastolic_bp}`
                  : '130/84'}
              </span>
              <span className="text-xs text-slate-500 font-mono">mmHg</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
              <span>Avg: {stats.avgSys}/{stats.avgDia} mmHg</span>
              <span className="text-slate-300">·</span>
              {stats.bpTrend === 'up' && (
                <span className="flex items-center text-amber-700 font-medium">
                  <TrendingUp className="w-3 h-3 mr-0.5" /> +4 mmHg
                </span>
              )}
              {stats.bpTrend === 'down' && (
                <span className="flex items-center text-emerald-700 font-medium">
                  <TrendingDown className="w-3 h-3 mr-0.5" /> -3 mmHg
                </span>
              )}
              {stats.bpTrend === 'stable' && (
                <span className="flex items-center text-slate-500">
                  <Minus className="w-3 h-3 mr-0.5" /> Stable
                </span>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-emerald-50 text-emerald-800">
              {latestVital?.systolic_bp && latestVital.systolic_bp < 130 ? 'Controlled' : 'Stage 1 Target'}
            </span>
            <span className="text-[10px] text-slate-400">
              {latestVital?.recorded_at ? new Date(latestVital.recorded_at).toLocaleDateString() : 'Today'}
            </span>
          </div>
        </div>

        {/* Card 2: Blood Glucose */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 flex items-center gap-1.5 font-medium">
              <Droplets className="w-3.5 h-3.5 text-amber-500" />
              Blood Glucose
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Target 70-130
            </span>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-slate-900 tracking-tight">
                {latestVital?.blood_glucose_mg_dl || 118}
              </span>
              <span className="text-xs text-slate-500 font-mono">mg/dL</span>
              <span className="text-[11px] text-slate-400 ml-1">
                ({((latestVital?.blood_glucose_mg_dl || 118) / 18).toFixed(1)} mmol/L)
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
              <span>Avg: {stats.avgGlucose} mg/dL</span>
              <span className="text-slate-300">·</span>
              <span className="capitalize">{latestVital?.glucose_type || 'fasting'}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-emerald-50 text-emerald-800">
              {(latestVital?.blood_glucose_mg_dl || 118) <= 130 ? 'In Target Zone' : 'Mildly Elevated'}
            </span>
            <span className="text-[10px] text-slate-400">
              {latestVital?.recorded_at ? new Date(latestVital.recorded_at).toLocaleDateString() : 'Today'}
            </span>
          </div>
        </div>

        {/* Card 3: Heart Rate */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 flex items-center gap-1.5 font-medium">
              <Activity className="w-3.5 h-3.5 text-blue-500" />
              Heart Rate / Pulse
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Normal 60-100
            </span>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-slate-900 tracking-tight">
                {latestVital?.pulse_bpm || 72}
              </span>
              <span className="text-xs text-slate-500 font-mono">bpm</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
              <span>Avg: {stats.avgPulse} bpm</span>
              <span className="text-slate-300">·</span>
              <span>Resting rhythm</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-emerald-50 text-emerald-800">
              Optimal Rhythm
            </span>
            <span className="text-[10px] text-slate-400">
              {latestVital?.recorded_at ? new Date(latestVital.recorded_at).toLocaleDateString() : 'Today'}
            </span>
          </div>
        </div>

        {/* Card 4: Monitoring Stats & Care Team Sync */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 flex items-center gap-1.5 font-medium">
              <Home className="w-3.5 h-3.5 text-emerald-600" />
              Care Team Sync
            </span>
            <span className="text-[10px] text-emerald-700 font-medium">
              Active Sync
            </span>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-slate-900 tracking-tight">
                {stats.totalReadings}
              </span>
              <span className="text-xs text-slate-500">total readings</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.selfLoggedCount} logged by you at home
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
            <span className="text-slate-500">Assigned Pharmacist:</span>
            <span className="font-semibold text-slate-800">
              {patient.assigned_pharmacist_name?.split(',')[0] || 'Unassigned'}
            </span>
          </div>
        </div>
      </div>

      {/* INTERACTIVE VISUAL TREND CHARTS */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Chronic Condition Trend Visualizer
            </h2>
          </div>

          {/* Metric Selector Pills & Time Range */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => setActiveMetricTab('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeMetricTab === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Overview
              </button>
              <button
                onClick={() => setActiveMetricTab('bp')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeMetricTab === 'bp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                BP
              </button>
              <button
                onClick={() => setActiveMetricTab('glucose')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeMetricTab === 'glucose' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Glucose
              </button>
              <button
                onClick={() => setActiveMetricTab('pulse')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeMetricTab === 'pulse' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pulse
              </button>
            </div>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-mono shrink-0">
              <button
                onClick={() => setTimeRange('7')}
                className={`px-2 py-1 rounded-md cursor-pointer ${timeRange === '7' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-500'}`}
              >
                7d
              </button>
              <button
                onClick={() => setTimeRange('14')}
                className={`px-2 py-1 rounded-md cursor-pointer ${timeRange === '14' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-500'}`}
              >
                14d
              </button>
              <button
                onClick={() => setTimeRange('all')}
                className={`px-2 py-1 rounded-md cursor-pointer ${timeRange === 'all' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-500'}`}
              >
                All
              </button>
            </div>
          </div>
        </div>

        {/* SVG Interactive Chart Canvas */}
        <div className="relative pt-2">
          {chartVitals.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              No measurements recorded yet. Click &quot;Log New Reading&quot; to begin your health journal.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Legend & Target Threshold Information */}
              <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 px-2">
                <div className="flex items-center gap-4">
                  {(activeMetricTab === 'all' || activeMetricTab === 'bp') && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full bg-slate-900" />
                        <span>Systolic BP</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full bg-sky-500" />
                        <span>Diastolic BP</span>
                      </div>
                    </>
                  )}
                  {(activeMetricTab === 'all' || activeMetricTab === 'glucose') && (
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-amber-500" />
                      <span>Glucose (mg/dL)</span>
                    </div>
                  )}
                  {(activeMetricTab === 'all' || activeMetricTab === 'pulse') && (
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-rose-500" />
                      <span>Pulse (bpm)</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Target Zone: BP &lt; 130/80 mmHg · Glucose 70-130 mg/dL</span>
                </div>
              </div>

              {/* Responsive SVG Chart with coordinate mapping */}
              <div className="h-64 w-full relative bg-slate-50/60 rounded-xl p-4 border border-slate-100 overflow-hidden">
                {(() => {
                  const width = 800;
                  const height = 220;
                  const padding = 35;
                  const dataPoints = chartVitals;
                  const numPoints = dataPoints.length;

                  // Scales: Y from 40 to 200
                  const minY = 40;
                  const maxY = 200;
                  const getY = (val: number) => {
                    const clamped = Math.max(minY, Math.min(maxY, val));
                    return height - padding - ((clamped - minY) / (maxY - minY)) * (height - padding * 2);
                  };
                  const getX = (idx: number) => {
                    if (numPoints <= 1) return width / 2;
                    return padding + (idx / (numPoints - 1)) * (width - padding * 2);
                  };

                  // Target zone bands
                  const bpTargetTop = getY(130);
                  const bpTargetBottom = getY(80);
                  const glucoseTargetTop = getY(130);
                  const glucoseTargetBottom = getY(70);

                  // Generate SVG paths
                  const sysPoints = dataPoints.map((v, i) => `${getX(i)},${getY(v.systolic_bp || 120)}`).join(' ');
                  const diaPoints = dataPoints.map((v, i) => `${getX(i)},${getY(v.diastolic_bp || 80)}`).join(' ');
                  const bgPoints = dataPoints.map((v, i) => `${getX(i)},${getY(v.blood_glucose_mg_dl || 100)}`).join(' ');
                  const pulsePoints = dataPoints.map((v, i) => `${getX(i)},${getY(v.pulse_bpm || 72)}`).join(' ');

                  return (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="w-full h-full overflow-visible"
                      preserveAspectRatio="none"
                    >
                      {/* Grid lines */}
                      {[60, 80, 100, 120, 140, 160, 180].map((val) => {
                        const y = getY(val);
                        return (
                          <g key={val}>
                            <line
                              x1={padding}
                              y1={y}
                              x2={width - padding}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={padding - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="text-[9px] fill-slate-400 font-mono"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {/* Healthy Target Shaded Band */}
                      <rect
                        x={padding}
                        y={bpTargetTop}
                        width={width - padding * 2}
                        height={bpTargetBottom - bpTargetTop}
                        fill="#10b981"
                        fillOpacity="0.06"
                      />

                      {/* Systolic BP Line */}
                      {(activeMetricTab === 'all' || activeMetricTab === 'bp') && (
                        <>
                          <polyline
                            fill="none"
                            stroke="#0f172a"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={sysPoints}
                          />
                          {/* Diastolic BP Line */}
                          <polyline
                            fill="none"
                            stroke="#0ea5e9"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={diaPoints}
                          />
                        </>
                      )}

                      {/* Glucose Line */}
                      {(activeMetricTab === 'all' || activeMetricTab === 'glucose') && (
                        <polyline
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2.5"
                          strokeDasharray={activeMetricTab === 'all' ? '4 2' : 'none'}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={bgPoints}
                        />
                      )}

                      {/* Pulse Line */}
                      {(activeMetricTab === 'all' || activeMetricTab === 'pulse') && (
                        <polyline
                          fill="none"
                          stroke="#f43f5e"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={pulsePoints}
                        />
                      )}

                      {/* Data Point Circles with Hover State */}
                      {dataPoints.map((v, i) => {
                        const cx = getX(i);
                        const cySys = getY(v.systolic_bp || 120);
                        const cyDia = getY(v.diastolic_bp || 80);
                        const cyBg = getY(v.blood_glucose_mg_dl || 100);
                        const cyPulse = getY(v.pulse_bpm || 72);

                        const isHovered = hoveredPoint?.id === v.id;

                        return (
                          <g
                            key={v.id}
                            className="cursor-pointer group"
                            onMouseEnter={() => setHoveredPoint(v)}
                            onMouseLeave={() => setHoveredPoint(null)}
                            onClick={() => setHoveredPoint(v)}
                          >
                            {/* Hover vertical line */}
                            {isHovered && (
                              <line
                                x1={cx}
                                y1={padding}
                                x2={cx}
                                y2={height - padding}
                                stroke="#94a3b8"
                                strokeDasharray="2 2"
                              />
                            )}

                            {/* Systolic dot */}
                            {(activeMetricTab === 'all' || activeMetricTab === 'bp') && (
                              <>
                                <circle
                                  cx={cx}
                                  cy={cySys}
                                  r={isHovered ? 6 : 4}
                                  fill="#0f172a"
                                  stroke="#ffffff"
                                  strokeWidth="2"
                                />
                                <circle
                                  cx={cx}
                                  cy={cyDia}
                                  r={isHovered ? 5 : 3.5}
                                  fill="#0ea5e9"
                                  stroke="#ffffff"
                                  strokeWidth="1.5"
                                />
                              </>
                            )}

                            {/* Glucose dot */}
                            {(activeMetricTab === 'all' || activeMetricTab === 'glucose') && (
                              <circle
                                cx={cx}
                                cy={cyBg}
                                r={isHovered ? 6 : 4}
                                fill="#f59e0b"
                                stroke="#ffffff"
                                strokeWidth="2"
                              />
                            )}

                            {/* Pulse dot */}
                            {(activeMetricTab === 'all' || activeMetricTab === 'pulse') && (
                              <circle
                                cx={cx}
                                cy={cyPulse}
                                r={isHovered ? 5 : 3.5}
                                fill="#f43f5e"
                                stroke="#ffffff"
                                strokeWidth="1.5"
                              />
                            )}

                            {/* Date Label on X Axis */}
                            <text
                              x={cx}
                              y={height - padding + 16}
                              textAnchor="middle"
                              className={`text-[9px] font-mono ${
                                isHovered ? 'fill-slate-900 font-bold' : 'fill-slate-400'
                              }`}
                            >
                              {new Date(v.recorded_at).toLocaleDateString([], {
                                month: 'numeric',
                                day: 'numeric',
                              })}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}

                {/* Point Details Tooltip */}
                {hoveredPoint && (
                  <div className="absolute top-3 right-3 bg-slate-900 text-white rounded-lg shadow-xl p-3 text-xs z-20 space-y-1 font-mono max-w-xs animate-in fade-in">
                    <div className="flex items-center justify-between text-slate-300 text-[10px] border-b border-slate-700 pb-1">
                      <span>{new Date(hoveredPoint.recorded_at).toLocaleDateString()} at {new Date(hoveredPoint.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="uppercase text-emerald-400 font-bold">{hoveredPoint.status}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 pt-1 text-[11px]">
                      <div>BP: <strong className="text-white">{hoveredPoint.systolic_bp}/{hoveredPoint.diastolic_bp}</strong> mmHg</div>
                      <div>Glucose: <strong className="text-amber-300">{hoveredPoint.blood_glucose_mg_dl}</strong> mg/dL</div>
                      <div>Pulse: <strong className="text-rose-300">{hoveredPoint.pulse_bpm}</strong> bpm</div>
                      <div>SpO2: <strong className="text-sky-300">{hoveredPoint.spo2_percent || 98}%</strong></div>
                    </div>
                    <div className="text-[10px] text-slate-400 pt-1 font-sans">
                      Source: {hoveredPoint.entered_by === 'patient' ? 'Self-Logged at Home' : hoveredPoint.entered_by_name}
                    </div>
                    {hoveredPoint.notes && (
                      <p className="text-[10px] text-slate-300 font-sans italic border-t border-slate-800 pt-1">
                        &quot;{hoveredPoint.notes}&quot;
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CHRONIC TARGET GUIDANCE & CLINICAL TIPS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Hypertension Tips */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-red-500" />
            <h3 className="text-xs font-bold text-slate-900">Hypertension Target Rules</h3>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Aim for <strong>&lt; 130/80 mmHg</strong>. Rest in a chair with back supported and feet flat on the floor for 5 minutes before placing the cuff at heart level. Avoid caffeine or smoking for 30 minutes prior.
          </p>
          <div className="text-[10px] text-red-700 bg-red-50 p-2 rounded border border-red-100 font-medium">
            Red Flag: If reading exceeds 180 systolic or 120 diastolic, contact your pharmacist or physician immediately.
          </div>
        </div>

        {/* Diabetes Glucose Rules */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2">
            <Droplets className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold text-slate-900">Glucose Target Range</h3>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Fasting goal: <strong>70 – 130 mg/dL</strong> (3.9 – 7.2 mmol/L). 2-hours post-meal: <strong>&lt; 180 mg/dL</strong> (&lt; 10.0 mmol/L). Record readings before medication.
          </p>
          <div className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-100 font-medium">
            Hypoglycemia warning: If reading falls below 70 mg/dL, take 3 glucose sweets or half a cup of juice, then re-check in 15 mins.
          </div>
        </div>

        {/* Medication & Adherence Integration */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-900">Clinical Pharmacist Review</h3>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Your home measurements are reviewed during your monthly prescription renewal cycle to calibrate dosage and monitor drug safety (e.g. renal & electrolyte monitoring).
          </p>
          <div className="text-[10px] text-emerald-800 bg-emerald-50 p-2 rounded border border-emerald-100 font-medium flex items-center justify-between">
            <span>Next refill review: <strong>5 days</strong></span>
            <span className="font-mono">PDC: {patient.adherence_rate}%</span>
          </div>
        </div>
      </div>

      {/* FILTERABLE VITALS HISTORY TABLE */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Vitals Journal & Historical Measurements
            </h2>
            <span className="text-xs text-slate-400 font-mono">
              ({displayedTableVitals.length} records)
            </span>
          </div>

          {/* Table Filters */}
          <div className="flex items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
              <button
                onClick={() => setTableFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  tableFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setTableFilter('patient')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  tableFilter === 'patient' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Self-Logged
              </button>
              <button
                onClick={() => setTableFilter('clinician')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  tableFilter === 'clinician' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Clinic Verified
              </button>
              <button
                onClick={() => setTableFilter('flagged')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  tableFilter === 'flagged' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Flagged / Elevated
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Origin / Source</th>
                <th className="px-4 py-3">Blood Pressure</th>
                <th className="px-4 py-3">Blood Glucose</th>
                <th className="px-4 py-3">Pulse Rate</th>
                <th className="px-4 py-3">SpO2 / Wt</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes & Observation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {displayedTableVitals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400 font-sans">
                    No matching vital logs found for this filter.
                  </td>
                </tr>
              ) : (
                displayedTableVitals.map((v) => {
                  const bpClass = getBpClassification(v.systolic_bp || 120, v.diastolic_bp || 80);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {new Date(v.recorded_at).toLocaleDateString([], {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(v.recorded_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap font-sans">
                        {v.entered_by === 'patient' ? (
                          <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-[10px] font-medium border border-blue-100">
                            <Home className="w-3 h-3 text-blue-500" />
                            Home Self-Log
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[10px] font-medium">
                            <Stethoscope className="w-3 h-3 text-slate-500" />
                            {v.entered_by_name || 'Care Team'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {v.systolic_bp && v.diastolic_bp ? `${v.systolic_bp}/${v.diastolic_bp}` : '—'}
                          <span className="text-[10px] font-normal text-slate-400 ml-1">mmHg</span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-sans">
                          {bpClass.label}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {v.blood_glucose_mg_dl ? `${v.blood_glucose_mg_dl}` : '—'}
                          <span className="text-[10px] font-normal text-slate-400 ml-1">mg/dL</span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-sans capitalize">
                          {v.glucose_type || 'fasting'} {v.blood_glucose_mg_dl ? `(${(v.blood_glucose_mg_dl / 18).toFixed(1)} mmol/L)` : ''}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-slate-900">
                          {v.pulse_bpm ? `${v.pulse_bpm}` : '—'}
                        </span>
                        <span className="text-[10px] font-normal text-slate-400 ml-1">bpm</span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 text-[11px]">
                        <div>{v.spo2_percent ? `${v.spo2_percent}% SpO2` : '—'}</div>
                        <div className="text-[10px] text-slate-400">{v.weight_kg ? `${v.weight_kg} kg` : ''}</div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            v.status === 'normal'
                              ? 'bg-emerald-100 text-emerald-800'
                              : v.status === 'elevated'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800 animate-pulse'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>

                      <td className="px-4 py-3 font-sans text-slate-600 max-w-xs truncate text-[11px]">
                        {v.notes ? v.notes : <span className="text-slate-400 italic">None recorded</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
