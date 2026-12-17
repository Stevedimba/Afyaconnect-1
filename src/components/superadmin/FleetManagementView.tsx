import React, { useState, useEffect } from 'react';
import {
  Truck,
  Users,
  Building2,
  Plus,
  Search,
  DollarSign,
  Phone,
  MapPin,
  Key,
  X,
  Edit3,
  KeyRound,
  Check,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  FleetPartner,
  CourierProfile,
  DeliveryTask,
  CourierEarning,
  PharmacyTenant,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  checkProfileDuplicatesInSupabase,
  emitAppToast,
  phonesMatchKenyan,
  sanitizeFriendlyErrorMessage,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface FleetManagementViewProps {
  mode?: 'superadmin' | 'admin';
  pharmacyId?: string;
  pharmacyName?: string;
  pharmacies?: PharmacyTenant[];
}

export const FleetManagementView: React.FC<FleetManagementViewProps> = ({
  mode = 'superadmin',
  pharmacyId,
  pharmacyName,
  pharmacies: propPharmacies,
}) => {
  const isSuperAdmin = mode === 'superadmin';
  const [activeSubTab, setActiveSubTab] = useState<'fleets' | 'couriers' | 'dispatch' | 'settlement'>('fleets');
  const [fleets, setFleets] = useState<FleetPartner[]>([]);
  const [couriers, setCouriers] = useState<CourierProfile[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryTask[]>([]);
  const [earnings, setEarnings] = useState<CourierEarning[]>([]);
  const [allPharmacies, setAllPharmacies] = useState<PharmacyTenant[]>(propPharmacies || []);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [pharmacyFilter, setPharmacyFilter] = useState<string>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [showCreateFleetModal, setShowCreateFleetModal] = useState(false);
  const [showCreateCourierModal, setShowCreateCourierModal] = useState(false);
  const [editingFleet, setEditingFleet] = useState<FleetPartner | null>(null);
  const [editingCourier, setEditingCourier] = useState<CourierProfile | null>(null);
  const [assigningTarget, setAssigningTarget] = useState<{
    type: 'fleet' | 'courier';
    id: string;
    name: string;
    selectedIds: string[];
    primaryId?: string;
  } | null>(null);
  const [resetTarget, setResetTarget] = useState<{
    type: 'fleet' | 'courier';
    id: string;
    name: string;
    email: string;
  } | null>(null);
  const [resetCustomPassword, setResetCustomPassword] = useState('');
  const [resetRequireChange, setResetRequireChange] = useState(true);
  const [showCourierPassword, setShowCourierPassword] = useState(false);

  const fleetCreateForm = useCreateForm<
    'fleet_name' | 'business_registration' | 'contact_person' | 'phone' | 'email'
  >({ identifierLabel: 'Business Registration / ID' });

  const fleetEditFormState = useCreateForm<
    'fleet_name' | 'business_registration' | 'contact_person' | 'phone' | 'email'
  >({ identifierLabel: 'Business Registration / ID' });

  const courierCreateForm = useCreateForm<
    'full_name' | 'phone' | 'email' | 'password'
  >({ identifierLabel: 'Vehicle Plate' });

  const courierEditFormState = useCreateForm<
    'full_name' | 'phone' | 'email' | 'vehicle_registration'
  >({ identifierLabel: 'Vehicle Plate' });

  const assignFormState = useCreateForm<'form'>();
  const resetFormState = useCreateForm<'new_password'>();

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    emitAppToast(message, type);
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const [credentialsBanner, setCredentialsBanner] = useState<{
    title: string;
    email: string;
    phone?: string;
    provisional_password: string;
    must_change_password?: boolean;
  } | null>(null);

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
    assigned_pharmacy_ids: pharmacyId && !isSuperAdmin ? [pharmacyId] : ([] as string[]),
  });

  // Edit Fleet Form
  const [editFleetForm, setEditFleetForm] = useState({
    fleet_name: '',
    business_registration: '',
    contact_person: '',
    phone: '',
    email: '',
    operating_counties: '',
    commission_rate_pct: 15,
    notes: '',
    status: 'active' as 'active' | 'suspended' | 'inactive',
    assigned_pharmacy_ids: [] as string[],
  });

  // New Courier Form
  const [courierForm, setCourierForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    password: '',
    fleet_partner_id: '',
    vehicle_type: 'motorbike' as 'motorbike' | 'bicycle' | 'car' | 'other',
    vehicle_registration: '',
    operating_area: 'Nairobi Central & Westlands',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_rel: 'Next of Kin',
    assigned_pharmacy_ids: pharmacyId && !isSuperAdmin ? [pharmacyId] : ([] as string[]),
  });

  // Edit Courier Form
  const [editCourierForm, setEditCourierForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    fleet_partner_id: '',
    vehicle_type: 'motorbike' as 'motorbike' | 'bicycle' | 'car' | 'other',
    vehicle_registration: '',
    operating_area: '',
    status: 'active' as 'active' | 'suspended' | 'inactive',
    assigned_pharmacy_ids: [] as string[],
  });

  useEffect(() => {
    if (propPharmacies && propPharmacies.length > 0) {
      setAllPharmacies(propPharmacies);
    }
  }, [propPharmacies]);

  const loadData = async () => {
    try {
      const scopedPharmacyId = !isSuperAdmin ? pharmacyId : pharmacyFilter !== 'all' ? pharmacyFilter : undefined;
      const [fleetList, courierList, deliveryList, earningsRes, fetchedPharmacies] = await Promise.all([
        api.getFleetPartners(scopedPharmacyId).catch(() => []),
        api.getFleetCouriers(undefined, scopedPharmacyId).catch(() => []),
        api.getDeliveryTasks().catch(() => []),
        api.getCourierEarnings().catch(() => ({ success: false, earnings: [] })),
        isSuperAdmin && (!propPharmacies || propPharmacies.length === 0)
          ? api.getPharmacies().catch(() => [])
          : Promise.resolve(propPharmacies || []),
      ]);

      setFleets(fleetList || []);
      setCouriers(courierList || []);
      setDeliveries(
        !isSuperAdmin && pharmacyId
          ? (deliveryList || []).filter((d) => d.pharmacy_id === pharmacyId)
          : deliveryList || []
      );
      setEarnings(
        !isSuperAdmin && pharmacyId
          ? (earningsRes?.earnings || []).filter((e) => e.pharmacy_id === pharmacyId)
          : earningsRes?.earnings || []
      );
      if (isSuperAdmin && Array.isArray(fetchedPharmacies) && fetchedPharmacies.length > 0) {
        setAllPharmacies(fetchedPharmacies);
      }
    } catch (err) {
      console.error('Error loading fleet operations data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pharmacyId, pharmacyFilter, isSuperAdmin]);

  const toggleSelection = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

  const openCreateFleetModal = () => {
    fleetCreateForm.resetFormState();
    setShowCreateFleetModal(true);
  };

  const closeCreateFleetModal = () => {
    setShowCreateFleetModal(false);
    fleetCreateForm.resetFormState();
  };

  const handleCreateFleetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fleetCreateForm.isSubmitting) return;

    const cleanFleetName = fleetForm.fleet_name.trim();
    const cleanReg = fleetForm.business_registration.trim();
    const cleanContact = fleetForm.contact_person.trim();
    const cleanPhone = fleetForm.phone.trim();
    const cleanEmail = fleetForm.email.trim().toLowerCase();

    const valid = fleetCreateForm.validateFields([
      { field: 'fleet_name', value: cleanFleetName, required: true },
      { field: 'contact_person', value: cleanContact, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
    ]);
    if (!valid) return;

    await fleetCreateForm.runSubmit(async () => {
      const localPhoneDup = fleets.some((f) => phonesMatchKenyan(f.phone, cleanPhone));
      if (localPhoneDup) {
        const dupErr: any = new Error(FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        dupErr.field = 'phone';
        dupErr.code = 'DUPLICATE_PHONE';
        throw dupErr;
      }

      const localEmailDup = fleets.some(
        (f) => String(f.email || '').trim().toLowerCase() === cleanEmail
      );
      if (localEmailDup) {
        const dupErr: any = new Error(FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
        dupErr.field = 'email';
        dupErr.code = 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      if (cleanReg) {
        const localRegDup = fleets.some(
          (f) =>
            String(f.business_registration || '').trim().toLowerCase() ===
            cleanReg.toLowerCase()
        );
        if (localRegDup) {
          const dupErr: any = new Error(
            FRIENDLY_FORM_ERRORS.duplicateIdentifier('Business Registration / ID')
          );
          dupErr.field = 'business_registration';
          dupErr.code = 'DUPLICATE_IDENTIFIER';
          throw dupErr;
        }
      }

      const dup = await checkProfileDuplicatesInSupabase({
        phone: cleanPhone,
        email: cleanEmail,
        roleFilter: 'any',
      });
      if (dup.duplicateField) {
        const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        dupErr.field = dup.duplicateField;
        dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      const counties = fleetForm.operating_counties
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await api.createFleetPartner({
        fleet_name: cleanFleetName,
        business_registration: cleanReg,
        contact_person: cleanContact,
        phone: cleanPhone,
        email: cleanEmail,
        operating_counties: counties,
        commission_rate_pct: fleetForm.commission_rate_pct,
        notes: fleetForm.notes,
        assigned_pharmacy_ids:
          !isSuperAdmin && pharmacyId ? [pharmacyId] : fleetForm.assigned_pharmacy_ids,
      });

      const createdFleet = res.fleet_partner;
      if (createdFleet) {
        setFleets((prev) => [createdFleet, ...prev.filter((item) => item.id !== createdFleet.id)]);
      }

      setShowCreateFleetModal(false);
      fleetCreateForm.resetFormState();
      setFleetForm({
        fleet_name: '',
        business_registration: '',
        contact_person: '',
        phone: '',
        email: '',
        operating_counties: 'Nairobi County, Kiambu County',
        commission_rate_pct: 15,
        notes: '',
        assigned_pharmacy_ids: pharmacyId && !isSuperAdmin ? [pharmacyId] : [],
      });

      showToast(
        `Partner ${createdFleet?.fleet_name || cleanFleetName} created successfully`,
        'success'
      );
      await loadData();
    });
  };

  const openEditFleetModal = (fleet: FleetPartner) => {
    fleetEditFormState.resetFormState();
    setEditingFleet(fleet);
    setEditFleetForm({
      fleet_name: fleet.fleet_name,
      business_registration: fleet.business_registration || '',
      contact_person: fleet.contact_person,
      phone: fleet.phone,
      email: fleet.email,
      operating_counties: (fleet.operating_counties || []).join(', '),
      commission_rate_pct: fleet.commission_rate_pct ?? 15,
      notes: fleet.notes || '',
      status: fleet.status || 'active',
      assigned_pharmacy_ids: fleet.assigned_pharmacy_ids || [],
    });
  };

  const handleEditFleetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFleet || fleetEditFormState.isSubmitting) return;

    const cleanFleetName = editFleetForm.fleet_name.trim();
    const cleanContact = editFleetForm.contact_person.trim();
    const cleanPhone = editFleetForm.phone.trim();
    const cleanEmail = editFleetForm.email.trim().toLowerCase();

    const valid = fleetEditFormState.validateFields([
      { field: 'fleet_name', value: cleanFleetName, required: true },
      { field: 'contact_person', value: cleanContact, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
    ]);
    if (!valid) return;

    await fleetEditFormState.runSubmit(async () => {
      const counties = editFleetForm.operating_counties
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const payload: Partial<FleetPartner> = {
        fleet_name: cleanFleetName,
        business_registration: editFleetForm.business_registration.trim(),
        contact_person: cleanContact,
        phone: cleanPhone,
        email: cleanEmail,
        operating_counties: counties,
        commission_rate_pct: editFleetForm.commission_rate_pct,
        notes: editFleetForm.notes,
        status: editFleetForm.status,
      };
      if (isSuperAdmin) {
        payload.assigned_pharmacy_ids = editFleetForm.assigned_pharmacy_ids;
      }
      await api.updateFleetPartner(editingFleet.id, payload);
      setEditingFleet(null);
      fleetEditFormState.resetFormState();
      showToast(`Partner ${cleanFleetName} updated successfully`, 'success');
      await loadData();
    });
  };

  const openCreateCourierModal = () => {
    courierCreateForm.resetFormState();
    setShowCourierPassword(false);
    setShowCreateCourierModal(true);
  };

  const closeCreateCourierModal = () => {
    setShowCreateCourierModal(false);
    courierCreateForm.resetFormState();
    setShowCourierPassword(false);
  };

  const handleCreateCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (courierCreateForm.isSubmitting) return;

    const fullName = courierForm.full_name.trim();
    const rawPhone = courierForm.phone.trim();
    const cleanEmail = courierForm.email.trim().toLowerCase();
    const rawPassword = courierForm.password.trim();

    const valid = courierCreateForm.validateFields([
      { field: 'full_name', value: fullName, required: true },
      { field: 'phone', value: rawPhone, required: true, type: 'phone' },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
      { field: 'password', value: rawPassword, required: true, type: 'password', minLength: 6 },
    ]);
    if (!valid) return;

    await courierCreateForm.runSubmit(async () => {
      const localPhoneDup = couriers.some((c) => phonesMatchKenyan(c.phone, rawPhone));
      if (localPhoneDup) {
        const dupErr: any = new Error(FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        dupErr.field = 'phone';
        dupErr.code = 'DUPLICATE_PHONE';
        throw dupErr;
      }

      const localEmailDup = couriers.some(
        (c) => String(c.email || '').trim().toLowerCase() === cleanEmail
      );
      if (localEmailDup) {
        const dupErr: any = new Error(FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
        dupErr.field = 'email';
        dupErr.code = 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      const dup = await checkProfileDuplicatesInSupabase({
        phone: rawPhone,
        email: cleanEmail,
        roleFilter: 'courier',
      });
      if (dup.duplicateField) {
        const dupErr: any = new Error(dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        dupErr.field = dup.duplicateField;
        dupErr.code = dup.duplicateField === 'phone' ? 'DUPLICATE_PHONE' : 'DUPLICATE_EMAIL';
        throw dupErr;
      }

      const res = await api.createFleetCourier({
        full_name: fullName,
        phone: rawPhone,
        email: cleanEmail,
        password: rawPassword,
        fleet_partner_id: courierForm.fleet_partner_id || (fleets[0]?.id || 'independent'),
        vehicle_type: courierForm.vehicle_type,
        vehicle_registration: courierForm.vehicle_registration.trim(),
        operating_area: courierForm.operating_area.trim(),
        emergency_contact: {
          name: courierForm.emergency_contact_name || 'Next of Kin',
          phone: courierForm.emergency_contact_phone || rawPhone,
          relationship: courierForm.emergency_contact_rel || 'Next of Kin',
        },
        assigned_pharmacy_ids:
          !isSuperAdmin && pharmacyId ? [pharmacyId] : courierForm.assigned_pharmacy_ids,
      });

      const createdCourier = res.courier;
      if (createdCourier) {
        setCouriers((prev) => {
          const exists = prev.some(
            (item) =>
              item.id === createdCourier.id ||
              item.email?.toLowerCase() === createdCourier.email?.toLowerCase()
          );
          return exists ? prev : [createdCourier, ...prev];
        });
      }

      setCredentialsBanner({
        title: `New Courier Credentials — ${res.courier.full_name}`,
        email: res.provisional_credentials.email,
        phone: res.provisional_credentials.phone,
        provisional_password: res.provisional_credentials.provisional_password,
        must_change_password: res.provisional_credentials.must_change_password,
      });

      setShowCreateCourierModal(false);
      courierCreateForm.resetFormState();
      setCourierForm({
        full_name: '',
        phone: '',
        email: '',
        password: '',
        fleet_partner_id: '',
        vehicle_type: 'motorbike',
        vehicle_registration: '',
        operating_area: 'Nairobi Central & Westlands',
        emergency_contact_name: '',
        emergency_contact_phone: '',
        emergency_contact_rel: 'Next of Kin',
        assigned_pharmacy_ids: pharmacyId && !isSuperAdmin ? [pharmacyId] : [],
      });

      showToast(
        `Courier ${createdCourier?.full_name || fullName} created successfully`,
        'success'
      );
      await loadData();
    });
  };

  const openEditCourierModal = (c: CourierProfile) => {
    courierEditFormState.resetFormState();
    setEditingCourier(c);
    setEditCourierForm({
      full_name: c.full_name,
      phone: c.phone,
      email: c.email,
      fleet_partner_id: c.fleet_partner_id || 'independent',
      vehicle_type: c.vehicle_type || 'motorbike',
      vehicle_registration: c.vehicle_registration || '',
      operating_area: c.operating_area || '',
      status: c.status || 'active',
      assigned_pharmacy_ids: c.assigned_pharmacy_ids || [],
    });
  };

  const handleEditCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourier || courierEditFormState.isSubmitting) return;

    const cleanName = editCourierForm.full_name.trim();
    const cleanPhone = editCourierForm.phone.trim();
    const cleanEmail = editCourierForm.email.trim().toLowerCase();

    const valid = courierEditFormState.validateFields([
      { field: 'full_name', value: cleanName, required: true },
      { field: 'phone', value: cleanPhone, required: true, type: 'phone' },
      { field: 'email', value: cleanEmail, required: true, type: 'email' },
    ]);
    if (!valid) return;

    await courierEditFormState.runSubmit(async () => {
      const payload: Partial<CourierProfile> = {
        full_name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        fleet_partner_id: editCourierForm.fleet_partner_id,
        vehicle_type: editCourierForm.vehicle_type,
        vehicle_registration: editCourierForm.vehicle_registration.trim(),
        operating_area: editCourierForm.operating_area.trim(),
        status: editCourierForm.status,
      };
      if (isSuperAdmin) {
        payload.assigned_pharmacy_ids = editCourierForm.assigned_pharmacy_ids;
      }
      await api.updateFleetCourier(editingCourier.id, payload);
      setEditingCourier(null);
      courierEditFormState.resetFormState();
      showToast(`Courier ${cleanName} updated successfully`, 'success');
      await loadData();
    });
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningTarget || assignFormState.isSubmitting) return;
    await assignFormState.runSubmit(async () => {
      if (assigningTarget.type === 'fleet') {
        const res = await api.assignFleetPartnerPharmacies(
          assigningTarget.id,
          assigningTarget.selectedIds
        );
        showToast(res.message || 'Pharmacy assignment updated successfully', 'success');
      } else {
        const res = await api.assignFleetCourierPharmacies(assigningTarget.id, {
          assigned_pharmacy_ids: assigningTarget.selectedIds,
          primary_pharmacy_id: assigningTarget.primaryId || assigningTarget.selectedIds[0],
        });
        showToast(res.message || 'Pharmacy assignment updated successfully', 'success');
      }
      setAssigningTarget(null);
      assignFormState.resetFormState();
      await loadData();
    });
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetFormState.isSubmitting) return;

    const cleanPwd = resetCustomPassword.trim();
    if (cleanPwd.length > 0) {
      const valid = resetFormState.validateFields([
        { field: 'new_password', value: cleanPwd, type: 'password', minLength: 6 },
      ]);
      if (!valid) return;
    }

    await resetFormState.runSubmit(async () => {
      const payload = {
        new_password: cleanPwd || undefined,
        require_change: resetRequireChange,
      };
      const res =
        resetTarget.type === 'fleet'
          ? await api.resetFleetPartnerPassword(resetTarget.id, payload)
          : await api.resetFleetCourierPassword(resetTarget.id, payload);

      setCredentialsBanner({
        title: `Password Reset — ${resetTarget.name} (${resetTarget.type === 'fleet' ? 'Fleet Partner' : 'Courier Rider'})`,
        email: res.credentials.email,
        phone: res.credentials.phone,
        provisional_password: res.credentials.provisional_password,
        must_change_password: res.credentials.must_change_password,
      });
      showToast(`Password reset for ${resetTarget.name}`, 'success');
      setResetTarget(null);
      setResetCustomPassword('');
      setResetRequireChange(true);
      resetFormState.resetFormState();
      await loadData();
    });
  };

  const handleToggleCourierStatus = async (courier: CourierProfile) => {
    try {
      const nextStatus = courier.status === 'active' ? 'suspended' : 'active';
      await api.updateFleetCourierStatus(courier.id, nextStatus);
      showToast(`Courier status updated to ${nextStatus.toUpperCase()}`, 'success');
      await loadData();
    } catch (e: any) {
      showToast(sanitizeFriendlyErrorMessage(e?.message), 'error');
    }
  };

  const handleToggleFleetStatus = async (fleet: FleetPartner) => {
    try {
      const nextStatus = fleet.status === 'active' ? 'suspended' : 'active';
      await api.updateFleetPartnerStatus(fleet.id, nextStatus);
      showToast(`Fleet status updated to ${nextStatus.toUpperCase()}`, 'success');
      await loadData();
    } catch (e: any) {
      showToast(sanitizeFriendlyErrorMessage(e?.message), 'error');
    }
  };

  const handleGenerateDispatchOtp = async (taskId: string) => {
    try {
      const res = await api.generateDeliveryPickupOtp(taskId);
      showToast(res.message || 'Dispatch OTP generated', 'success');
      await loadData();
    } catch (e: any) {
      showToast(sanitizeFriendlyErrorMessage(e?.message), 'error');
    }
  };

  // Filtered Couriers
  const filteredCouriers = couriers.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.courier_id_code.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.fleet_partner_name.toLowerCase().includes(q)
    );
  });

  const renderPharmacyBadges = (assignedPharmacies?: FleetPartner['assigned_pharmacies'], assignedIds?: string[]) => {
    if (assignedPharmacies && assignedPharmacies.length > 0) {
      return (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {assignedPharmacies.map((ph) => (
            <span
              key={ph.id}
              className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold"
            >
              {ph.name}
            </span>
          ))}
        </div>
      );
    }
    if (assignedIds && assignedIds.length > 0) {
      return (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {assignedIds.map((pid) => {
            const ph = allPharmacies.find((p) => p.id === pid);
            return (
              <span
                key={pid}
                className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold"
              >
                {ph?.name || pid}
              </span>
            );
          })}
        </div>
      );
    }
    return (
      <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-medium">
        All Pharmacies (Global Network)
      </span>
    );
  };

  const renderPharmacyChecklist = (selectedIds: string[], onToggle: (id: string) => void) => (
    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2 max-h-44 overflow-y-auto">
      <p className="text-[11px] text-slate-500">
        Leave unchecked for global access across all pharmacies, or select specific pharmacies:
      </p>
      {allPharmacies.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">No pharmacy tenants loaded.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {allPharmacies.map((ph) => {
            const checked = selectedIds.includes(ph.id);
            return (
              <label
                key={ph.id}
                className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold' : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(ph.id)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span className="truncate">{ph.name}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );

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
                {isSuperAdmin
                  ? 'Centralized governance over Fleet Courier Partners, Rider accounts, pharmacy assignments, password resets, and OTP dispatch.'
                  : `Facility fleet logistics for ${pharmacyName || 'your pharmacy'}: create, edit, and reset credentials for fleet partners & assigned couriers.`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && allPharmacies.length > 0 && (
            <select
              value={pharmacyFilter}
              onChange={(e) => setPharmacyFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="all">Filter: All Pharmacies</option>
              {allPharmacies.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={openCreateFleetModal}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Fleet Partner</span>
          </button>
          <button
            type="button"
            onClick={openCreateCourierModal}
            className="px-3.5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Register Courier Account</span>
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

      {/* Credentials Popup Banner (Creation & Password Reset) */}
      {credentialsBanner && (
        <div className="p-4 bg-orange-50 border-2 border-orange-300 rounded-2xl space-y-2 text-xs text-slate-800">
          <div className="flex items-center justify-between">
            <span className="font-bold text-orange-950 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-orange-600" />
              <span>{credentialsBanner.title}</span>
            </span>
            <button
              onClick={() => setCredentialsBanner(null)}
              className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Dismiss ✕
            </button>
          </div>
          <p className="text-slate-600">
            Share these Courier Portal credentials securely with the account holder:
          </p>
          <div className="p-3 bg-white rounded-xl border border-orange-200 font-mono text-xs space-y-1">
            <p><strong>Username / Email:</strong> {credentialsBanner.email}</p>
            {credentialsBanner.phone && <p><strong>Mobile Phone:</strong> {credentialsBanner.phone}</p>}
            <p>
              <strong>Temporary / Reset Password:</strong>{' '}
              <span className="bg-orange-100 px-2 py-0.5 rounded text-orange-950 font-bold">
                {credentialsBanner.provisional_password}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 font-sans pt-1">
              {credentialsBanner.must_change_password
                ? 'Password change will be enforced on next Courier Portal login.'
                : 'Account can sign in immediately with this password.'}
            </p>
          </div>
        </div>
      )}

      {/* Subtab Navigation Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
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
          <span>Courier Accounts ({couriers.length})</span>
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
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading fleet courier partners...</div>
          ) : fleets.length === 0 ? (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No Fleet Courier Partners found for this view. Click "Create Fleet Partner" to register one.
            </div>
          ) : (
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
                        <span>{fleet.phone} · {fleet.email}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>{fleet.operating_counties.join(', ')}</span>
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Assigned Pharmacies
                      </span>
                      {renderPharmacyBadges(fleet.assigned_pharmacies, fleet.assigned_pharmacy_ids)}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="text-slate-400 text-[11px]">Commission:</span>
                        <strong className="text-slate-900 ml-1">{fleet.commission_rate_pct}%</strong>
                      </div>
                      {fleet.password_reset_at && (
                        <span className="text-[10px] text-slate-400">
                          Pwd Reset: {new Date(fleet.password_reset_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditFleetModal(fleet)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setResetTarget({
                            type: 'fleet',
                            id: fleet.id,
                            name: fleet.fleet_name,
                            email: fleet.email,
                          })
                        }
                        className="px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset Password</span>
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setAssigningTarget({
                              type: 'fleet',
                              id: fleet.id,
                              name: fleet.fleet_name,
                              selectedIds: fleet.assigned_pharmacy_ids || [],
                            })
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer inline-flex items-center gap-1"
                        >
                          <Building2 className="w-3 h-3" />
                          <span>Assign Pharmacies</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleFleetStatus(fleet)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer ml-auto"
                      >
                        {fleet.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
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
                placeholder="Search couriers by name, ID, email, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono">{filteredCouriers.length} Rider Accounts</span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Courier ID</th>
                    <th className="py-3 px-4 font-semibold">Full Name &amp; Contact</th>
                    <th className="py-3 px-4 font-semibold">Fleet Partner</th>
                    <th className="py-3 px-4 font-semibold">Assigned Pharmacies</th>
                    <th className="py-3 px-4 font-semibold">Vehicle</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCouriers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.courier_id_code}</td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{c.full_name}</span>
                        <span className="text-slate-500 text-[11px] block">{c.phone}</span>
                        <span className="text-slate-400 text-[10px] font-mono">{c.email}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{c.fleet_partner_name}</td>
                      <td className="py-3 px-4">
                        {renderPharmacyBadges(c.assigned_pharmacies, c.assigned_pharmacy_ids)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="capitalize">{c.vehicle_type}</span>
                        {c.vehicle_registration && (
                          <span className="block font-mono text-[10px] text-slate-500">{c.vehicle_registration}</span>
                        )}
                      </td>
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
                      <td className="py-3 px-4 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCourierModal(c)}
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setResetTarget({
                                type: 'courier',
                                id: c.id,
                                name: c.full_name,
                                email: c.email,
                              })
                            }
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 cursor-pointer inline-flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Pwd</span>
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setAssigningTarget({
                                  type: 'courier',
                                  id: c.id,
                                  name: c.full_name,
                                  selectedIds: c.assigned_pharmacy_ids || [],
                                  primaryId: c.primary_pharmacy_id,
                                })
                              }
                              className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Building2 className="w-3 h-3" />
                              <span>Assign</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleCourierStatus(c)}
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                          >
                            {c.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCouriers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No individual courier accounts match your current filter.
                      </td>
                    </tr>
                  )}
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
              <h3 className="font-bold text-slate-900 text-xs">Synchronized Delivery Operations &amp; OTP Verification</h3>
              <p className="text-[11px] text-slate-500">
                Real-time view of pharmacy origin, order references, rider dispatch OTPs, and customer POD OTPs
              </p>
            </div>
            <span className="text-xs text-slate-600 font-mono">{deliveries.length} Total Orders</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Task / Order Ref</th>
                  <th className="py-3 px-4 font-semibold">Dispensary</th>
                  <th className="py-3 px-4 font-semibold">Recipient</th>
                  <th className="py-3 px-4 font-semibold">Courier Assigned</th>
                  <th className="py-3 px-4 font-semibold">Rider Dispatch OTP</th>
                  <th className="py-3 px-4 font-semibold">Customer POD OTP</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.slice(0, 25).map((del) => (
                  <tr key={del.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-slate-900 block">{del.task_code || '#AC-ORDER'}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {del.order_number || del.ticket_number || ''}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-800 block">{del.pharmacy_name || 'AfyaConnect'}</span>
                      <span className="text-[10px] text-slate-400">{del.pharmacy_code || del.pharmacy_phone || ''}</span>
                    </td>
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
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                          {del.pickup_code || '----'}
                        </span>
                        {del.status !== 'delivered' && (
                          <button
                            type="button"
                            onClick={() => handleGenerateDispatchOtp(del.id)}
                            className="text-[10px] font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            {del.pickup_code ? 'Regen' : 'Generate'}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                      {del.delivery_otp || 'Pending'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          del.status === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : del.status === 'out_for_delivery'
                              ? 'bg-orange-100 text-orange-800'
                              : del.status === 'accepted' || del.status === 'assigned'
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
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Create Fleet Courier Partner</h3>
              <button
                type="button"
                onClick={closeCreateFleetModal}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={fleetCreateForm.fieldErrors.form} />

            <form ref={fleetCreateForm.formRef} onSubmit={handleCreateFleetSubmit} noValidate className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Fleet Company Name *</label>
                <input
                  name="fleet_name"
                  type="text"
                  value={fleetForm.fleet_name}
                  onChange={(e) => {
                    setFleetForm({ ...fleetForm, fleet_name: e.target.value });
                    fleetCreateForm.clearFieldError('fleet_name');
                  }}
                  placeholder="e.g. SwiftLogistics Kenya Ltd"
                  className={getInputErrorClass(
                    fleetCreateForm.fieldErrors.fleet_name,
                    'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={fleetCreateForm.fieldErrors.fleet_name} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Business Reg / ID</label>
                  <input
                    name="business_registration"
                    type="text"
                    value={fleetForm.business_registration}
                    onChange={(e) => {
                      setFleetForm({ ...fleetForm, business_registration: e.target.value });
                      fleetCreateForm.clearFieldError('business_registration');
                    }}
                    placeholder="e.g. CPR/2026/894120"
                    className={getInputErrorClass(
                      fleetCreateForm.fieldErrors.business_registration,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetCreateForm.fieldErrors.business_registration} />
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
                  name="contact_person"
                  type="text"
                  value={fleetForm.contact_person}
                  onChange={(e) => {
                    setFleetForm({ ...fleetForm, contact_person: e.target.value });
                    fleetCreateForm.clearFieldError('contact_person');
                  }}
                  placeholder="e.g. John Kamau (Fleet Manager)"
                  className={getInputErrorClass(
                    fleetCreateForm.fieldErrors.contact_person,
                    'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={fleetCreateForm.fieldErrors.contact_person} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Business Phone *</label>
                  <input
                    name="phone"
                    type="tel"
                    value={fleetForm.phone}
                    onChange={(e) => {
                      setFleetForm({ ...fleetForm, phone: e.target.value });
                      fleetCreateForm.clearFieldError('phone');
                    }}
                    placeholder="0712 345 678"
                    className={getInputErrorClass(
                      fleetCreateForm.fieldErrors.phone,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetCreateForm.fieldErrors.phone} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Email *</label>
                  <input
                    name="email"
                    type="email"
                    value={fleetForm.email}
                    onChange={(e) => {
                      setFleetForm({ ...fleetForm, email: e.target.value });
                      fleetCreateForm.clearFieldError('email');
                    }}
                    placeholder="dispatch@fleet.co.ke"
                    className={getInputErrorClass(
                      fleetCreateForm.fieldErrors.email,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetCreateForm.fieldErrors.email} />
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

              {isSuperAdmin && (
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Assign to Specific Pharmacies</label>
                  {renderPharmacyChecklist(fleetForm.assigned_pharmacy_ids, (id) =>
                    setFleetForm({ ...fleetForm, assigned_pharmacy_ids: toggleSelection(fleetForm.assigned_pharmacy_ids, id) })
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3">
                <button
                  type="button"
                  onClick={closeCreateFleetModal}
                  disabled={fleetCreateForm.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={fleetCreateForm.isSubmitting}
                  isSlow={fleetCreateForm.isSlow}
                  label="Save Fleet Partner"
                  loadingLabel="Saving..."
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT FLEET PARTNER */}
      {editingFleet && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Edit Fleet Partner — {editingFleet.fleet_name}</h3>
              <button
                type="button"
                onClick={() => {
                  setEditingFleet(null);
                  fleetEditFormState.resetFormState();
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={fleetEditFormState.fieldErrors.form} />

            <form ref={fleetEditFormState.formRef} onSubmit={handleEditFleetSubmit} noValidate className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Fleet Company Name *</label>
                <input
                  name="fleet_name"
                  type="text"
                  value={editFleetForm.fleet_name}
                  onChange={(e) => {
                    setEditFleetForm({ ...editFleetForm, fleet_name: e.target.value });
                    fleetEditFormState.clearFieldError('fleet_name');
                  }}
                  className={getInputErrorClass(
                    fleetEditFormState.fieldErrors.fleet_name,
                    'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={fleetEditFormState.fieldErrors.fleet_name} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Business Reg / ID</label>
                  <input
                    name="business_registration"
                    type="text"
                    value={editFleetForm.business_registration}
                    onChange={(e) => {
                      setEditFleetForm({ ...editFleetForm, business_registration: e.target.value });
                      fleetEditFormState.clearFieldError('business_registration');
                    }}
                    className={getInputErrorClass(
                      fleetEditFormState.fieldErrors.business_registration,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetEditFormState.fieldErrors.business_registration} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Commission %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editFleetForm.commission_rate_pct}
                    onChange={(e) => setEditFleetForm({ ...editFleetForm, commission_rate_pct: Number(e.target.value) })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Contact Person *</label>
                  <input
                    name="contact_person"
                    type="text"
                    value={editFleetForm.contact_person}
                    onChange={(e) => {
                      setEditFleetForm({ ...editFleetForm, contact_person: e.target.value });
                      fleetEditFormState.clearFieldError('contact_person');
                    }}
                    className={getInputErrorClass(
                      fleetEditFormState.fieldErrors.contact_person,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetEditFormState.fieldErrors.contact_person} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Account Status</label>
                  <select
                    value={editFleetForm.status}
                    onChange={(e) => setEditFleetForm({ ...editFleetForm, status: e.target.value as any })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Phone *</label>
                  <input
                    name="phone"
                    type="tel"
                    value={editFleetForm.phone}
                    onChange={(e) => {
                      setEditFleetForm({ ...editFleetForm, phone: e.target.value });
                      fleetEditFormState.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(
                      fleetEditFormState.fieldErrors.phone,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetEditFormState.fieldErrors.phone} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Email *</label>
                  <input
                    name="email"
                    type="email"
                    value={editFleetForm.email}
                    onChange={(e) => {
                      setEditFleetForm({ ...editFleetForm, email: e.target.value });
                      fleetEditFormState.clearFieldError('email');
                    }}
                    className={getInputErrorClass(
                      fleetEditFormState.fieldErrors.email,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={fleetEditFormState.fieldErrors.email} />
                </div>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Operating Counties</label>
                <input
                  type="text"
                  value={editFleetForm.operating_counties}
                  onChange={(e) => setEditFleetForm({ ...editFleetForm, operating_counties: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              {isSuperAdmin && (
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Assigned Pharmacies</label>
                  {renderPharmacyChecklist(editFleetForm.assigned_pharmacy_ids, (id) =>
                    setEditFleetForm({
                      ...editFleetForm,
                      assigned_pharmacy_ids: toggleSelection(editFleetForm.assigned_pharmacy_ids, id),
                    })
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingFleet(null);
                    fleetEditFormState.resetFormState();
                  }}
                  disabled={fleetEditFormState.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={fleetEditFormState.isSubmitting}
                  isSlow={fleetEditFormState.isSlow}
                  label="Save Changes"
                  loadingLabel="Saving..."
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTER COURIER PROFILE */}
      {showCreateCourierModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Register Individual Courier Account</h3>
              <button
                type="button"
                onClick={closeCreateCourierModal}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={courierCreateForm.fieldErrors.form} />

            <form ref={courierCreateForm.formRef} onSubmit={handleCreateCourierSubmit} noValidate className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Full Name *</label>
                <input
                  name="full_name"
                  type="text"
                  value={courierForm.full_name}
                  onChange={(e) => {
                    setCourierForm({ ...courierForm, full_name: e.target.value });
                    courierCreateForm.clearFieldError('full_name');
                  }}
                  placeholder="e.g. Dennis Ochieng"
                  className={getInputErrorClass(
                    courierCreateForm.fieldErrors.full_name,
                    'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={courierCreateForm.fieldErrors.full_name} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Mobile Phone *</label>
                  <input
                    name="phone"
                    type="tel"
                    value={courierForm.phone}
                    onChange={(e) => {
                      setCourierForm({ ...courierForm, phone: e.target.value });
                      courierCreateForm.clearFieldError('phone');
                    }}
                    placeholder="0712 345 678 or +254712345678"
                    className={getInputErrorClass(
                      courierCreateForm.fieldErrors.phone,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={courierCreateForm.fieldErrors.phone} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Email (Login Username) *</label>
                  <input
                    name="email"
                    type="email"
                    value={courierForm.email}
                    onChange={(e) => {
                      setCourierForm({ ...courierForm, email: e.target.value });
                      courierCreateForm.clearFieldError('email');
                    }}
                    placeholder="courier@fleet.co.ke"
                    className={getInputErrorClass(
                      courierCreateForm.fieldErrors.email,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={courierCreateForm.fieldErrors.email} />
                </div>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Password *</label>
                <div className="relative">
                  <input
                    name="password"
                    type={showCourierPassword ? 'text' : 'password'}
                    value={courierForm.password}
                    onChange={(e) => {
                      setCourierForm({ ...courierForm, password: e.target.value });
                      courierCreateForm.clearFieldError('password');
                    }}
                    placeholder="Minimum 6 characters"
                    className={getInputErrorClass(
                      courierCreateForm.fieldErrors.password,
                      'w-full p-2.5 pr-10 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCourierPassword((prev) => !prev)}
                    aria-label={showCourierPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showCourierPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FormFieldError message={courierCreateForm.fieldErrors.password} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Fleet Partner</label>
                  <select
                    value={courierForm.fleet_partner_id}
                    onChange={(e) => setCourierForm({ ...courierForm, fleet_partner_id: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="">Independent / Default Fleet</option>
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
                    placeholder="e.g. KAA 123A"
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

              {isSuperAdmin && (
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Assign to Specific Pharmacies</label>
                  {renderPharmacyChecklist(courierForm.assigned_pharmacy_ids, (id) =>
                    setCourierForm({ ...courierForm, assigned_pharmacy_ids: toggleSelection(courierForm.assigned_pharmacy_ids, id) })
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3">
                <button
                  type="button"
                  onClick={closeCreateCourierModal}
                  disabled={courierCreateForm.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={courierCreateForm.isSubmitting}
                  isSlow={courierCreateForm.isSlow}
                  label="Create Courier Account"
                  loadingLabel="Creating..."
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT COURIER PROFILE */}
      {editingCourier && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl my-8 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">
                Edit Courier Account — {editingCourier.full_name} ({editingCourier.courier_id_code})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingCourier(null);
                  courierEditFormState.resetFormState();
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={courierEditFormState.fieldErrors.form} />

            <form ref={courierEditFormState.formRef} onSubmit={handleEditCourierSubmit} noValidate className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Full Name *</label>
                  <input
                    name="full_name"
                    type="text"
                    value={editCourierForm.full_name}
                    onChange={(e) => {
                      setEditCourierForm({ ...editCourierForm, full_name: e.target.value });
                      courierEditFormState.clearFieldError('full_name');
                    }}
                    className={getInputErrorClass(
                      courierEditFormState.fieldErrors.full_name,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={courierEditFormState.fieldErrors.full_name} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Account Status</label>
                  <select
                    value={editCourierForm.status}
                    onChange={(e) => setEditCourierForm({ ...editCourierForm, status: e.target.value as any })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Mobile Phone *</label>
                  <input
                    name="phone"
                    type="tel"
                    value={editCourierForm.phone}
                    onChange={(e) => {
                      setEditCourierForm({ ...editCourierForm, phone: e.target.value });
                      courierEditFormState.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(
                      courierEditFormState.fieldErrors.phone,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={courierEditFormState.fieldErrors.phone} />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Login Email *</label>
                  <input
                    name="email"
                    type="email"
                    value={editCourierForm.email}
                    onChange={(e) => {
                      setEditCourierForm({ ...editCourierForm, email: e.target.value });
                      courierEditFormState.clearFieldError('email');
                    }}
                    className={getInputErrorClass(
                      courierEditFormState.fieldErrors.email,
                      'w-full p-2.5 border rounded-xl text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={courierEditFormState.fieldErrors.email} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Fleet Partner</label>
                  <select
                    value={editCourierForm.fleet_partner_id}
                    onChange={(e) => setEditCourierForm({ ...editCourierForm, fleet_partner_id: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  >
                    <option value="independent">Independent Courier</option>
                    {fleets.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.fleet_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Vehicle Type</label>
                  <select
                    value={editCourierForm.vehicle_type}
                    onChange={(e) => setEditCourierForm({ ...editCourierForm, vehicle_type: e.target.value as any })}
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
                    name="vehicle_registration"
                    type="text"
                    value={editCourierForm.vehicle_registration}
                    onChange={(e) => {
                      setEditCourierForm({ ...editCourierForm, vehicle_registration: e.target.value });
                      courierEditFormState.clearFieldError('vehicle_registration');
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900 uppercase"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Operating Area</label>
                  <input
                    type="text"
                    value={editCourierForm.operating_area}
                    onChange={(e) => setEditCourierForm({ ...editCourierForm, operating_area: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>
              </div>

              {isSuperAdmin && (
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Assigned Pharmacies</label>
                  {renderPharmacyChecklist(editCourierForm.assigned_pharmacy_ids, (id) =>
                    setEditCourierForm({
                      ...editCourierForm,
                      assigned_pharmacy_ids: toggleSelection(editCourierForm.assigned_pharmacy_ids, id),
                    })
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourier(null);
                    courierEditFormState.resetFormState();
                  }}
                  disabled={courierEditFormState.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={courierEditFormState.isSubmitting}
                  isSlow={courierEditFormState.isSlow}
                  label="Update Courier Account"
                  loadingLabel="Saving..."
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN / REASSIGN PHARMACIES */}
      {assigningTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">
                Assign / Reassign Pharmacies — {assigningTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAssigningTarget(null);
                  assignFormState.resetFormState();
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={assignFormState.fieldErrors.form} />

            <form ref={assignFormState.formRef} onSubmit={handleAssignSubmit} noValidate className="space-y-4 text-xs">
              <p className="text-slate-600">
                Select which pharmacies this {assigningTarget.type === 'fleet' ? 'Fleet Courier Partner' : 'Individual Courier'} is assigned to serve. Leave all unchecked to allow global dispatch across all facilities.
              </p>

              {renderPharmacyChecklist(assigningTarget.selectedIds, (id) =>
                setAssigningTarget({
                  ...assigningTarget,
                  selectedIds: toggleSelection(assigningTarget.selectedIds, id),
                })
              )}

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAssigningTarget({ ...assigningTarget, selectedIds: [] })}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Clear All (Set Global Availability)
                </button>
                <span className="text-xs font-semibold text-blue-700">
                  {assigningTarget.selectedIds.length} Selected
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssigningTarget(null);
                    assignFormState.resetFormState();
                  }}
                  disabled={assignFormState.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={assignFormState.isSubmitting}
                  isSlow={assignFormState.isSlow}
                  label="Save Pharmacy Assignment"
                  loadingLabel="Saving..."
                  icon={<Check className="w-4 h-4" />}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PASSWORD RESET FOR FLEET OR COURIER */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 space-y-4 shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>Reset Password — {resetTarget.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  resetFormState.resetFormState();
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormBannerError message={resetFormState.fieldErrors.form} />

            <form ref={resetFormState.formRef} onSubmit={handleResetPasswordSubmit} noValidate className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Account Login Email</span>
                <strong className="font-mono text-slate-900">{resetTarget.email}</strong>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">
                  New Password (optional — leave blank to auto-generate)
                </label>
                <input
                  name="new_password"
                  type="text"
                  value={resetCustomPassword}
                  onChange={(e) => {
                    setResetCustomPassword(e.target.value);
                    resetFormState.clearFieldError('new_password');
                  }}
                  placeholder="Minimum 6 characters or leave blank"
                  className={getInputErrorClass(
                    resetFormState.fieldErrors.new_password,
                    'w-full p-2.5 border rounded-xl text-slate-900 font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={resetFormState.fieldErrors.new_password} />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetRequireChange}
                  onChange={(e) => setResetRequireChange(e.target.checked)}
                  className="rounded border-amber-300"
                />
                <span>Require password change on next Courier Portal sign-in</span>
              </label>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    resetFormState.resetFormState();
                  }}
                  disabled={resetFormState.isSubmitting}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={resetFormState.isSubmitting}
                  isSlow={resetFormState.isSlow}
                  label="Confirm Password Reset"
                  loadingLabel="Saving..."
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shadow-md"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
