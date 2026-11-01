import React from 'react';
import {
  HelpCircle,
  PhoneCall,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Mail,
  ChevronDown,
} from 'lucide-react';

export const CustomerHelpView: React.FC = () => {
  const faqs = [
    {
      q: 'How does the prescription quotation process work?',
      a: 'When you upload a doctor’s prescription slip or photo, a licensed clinical pharmacist at your selected pharmacy reviews the dosage, checks live stock, and prepares an itemized price quotation in KES. You receive a notification to review and approve the quote before any payment is made.',
    },
    {
      q: 'How do I pay with M-Pesa?',
      a: 'AfyaConnect integrates directly with SasaPay and Safaricom M-Pesa. When you click "Pay via M-Pesa", an STK push prompt is sent to your mobile phone. You simply enter your M-Pesa PIN on your phone to complete the transaction.',
    },
    {
      q: 'Are the doctors and pharmacists verified?',
      a: 'Yes. All healthcare professionals listed on AfyaConnect are verified against the Kenya Medical Practitioners and Dentists Council (KMPDC) and Pharmacy and Poisons Board (PPB) registries.',
    },
    {
      q: 'Who has access to my health records?',
      a: 'Under the Kenya Data Protection Act, 2019, your health records belong solely to you. No clinician or pharmacy can view your full medical records unless you explicitly grant time-bound consent via the "Share Records Securely" feature in My Health Records.',
    },
    {
      q: 'Can I order medicine for a family member or child?',
      a: 'Yes! Go to "My Profile" > "Family & Dependants" to add children, spouses, or elderly parents. When uploading a prescription or ordering, select their profile.',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-emerald-600" />
          Help, Support &amp; Emergency Health Contacts
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Patient guides, frequently asked questions, emergency ambulance lines in Kenya, and your legal privacy rights.
        </p>
      </div>

      {/* Emergency Hotlines Box */}
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-rose-950 font-bold text-sm">
          <AlertTriangle className="w-5 h-5 text-rose-600" />
          <span>Kenya 24/7 Emergency Health Hotlines</span>
        </div>
        <p className="text-xs text-rose-800">
          If you or someone near you is experiencing a life-threatening medical emergency, call emergency services immediately:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <div className="p-3 bg-white rounded-xl border border-rose-200 shadow-xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase">National Police &amp; Ambulance</span>
            <div className="text-base font-extrabold text-rose-700 font-mono mt-0.5">999 / 112 / 911</div>
            <p className="text-[11px] text-slate-500">Toll-free emergency line</p>
          </div>

          <div className="p-3 bg-white rounded-xl border border-rose-200 shadow-xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Kenya Red Cross E-Plus</span>
            <div className="text-base font-extrabold text-rose-700 font-mono mt-0.5">+254 700 395 395</div>
            <p className="text-[11px] text-slate-500">Ambulance evacuation</p>
          </div>

          <div className="p-3 bg-white rounded-xl border border-rose-200 shadow-xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Kenyatta Hospital Poison Centre</span>
            <div className="text-base font-extrabold text-rose-700 font-mono mt-0.5">+254 734 500 500</div>
            <p className="text-[11px] text-slate-500">Toxicology &amp; overdose emergency</p>
          </div>
        </div>
      </div>

      {/* FAQs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h3 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
          Frequently Asked Questions
        </h3>

        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <div key={idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <h4 className="font-bold text-xs text-slate-900">{faq.q}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Patient Data Rights Notice */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>Kenya Data Protection Act, 2019 (ODPC) Notice</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          AfyaConnect operates under strict compliance with the Office of the Data Protection Commissioner (ODPC) and the Pharmacy and Poisons Board (PPB). Your medical information is encrypted at rest using AES-256 and transmitted over TLS 1.3. You have the statutory right to view, correct, download, and revoke access to your health records at any time.
        </p>
        <div className="pt-2 text-[11px] text-slate-400">
          Support Contact: <span className="text-emerald-300">support@afyaconnect.co.ke</span> • Nairobi, Kenya
        </div>
      </div>
    </div>
  );
};
