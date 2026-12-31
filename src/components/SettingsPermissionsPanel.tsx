import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, History, RotateCcw, UserPlus, Trash2, Users, Lock, Smartphone, Copy, Check, Power } from 'lucide-react';
import { DEFAULT_ROLE_PERMISSIONS, type AuditLogEntry, type ExtendedUserRole, type PhoneSubscription, type RolePermissionMatrix, type RolePermissionsMap, type SubscriptionChannel, type TicketSenderRole } from '../types/pms';
import { deletePhoneSubscription, subscribeToPhoneSubscriptions, togglePhoneSubscriptionActive,
  updatePhoneSubscriptionRole, upsertPhoneSubscription } from '../services/phoneSubscriptionService';
export interface StaffRoleAssignment { email: string; name: string; role: ExtendedUserRole; addedAt?: string; }
interface Props { permissions: RolePermissionsMap; currentUserRole: ExtendedUserRole; canManage: boolean; auditLogs: AuditLogEntry[]; onSavePermissions: (next: RolePermissionsMap) => Promise<void>; staffAssignments?: StaffRoleAssignment[]; ownerEmail?: string; onSaveStaffAssignments?: (nextList: StaffRoleAssignment[]) => Promise<void>; }
const ROLE_LABELS: Partial<Record<ExtendedUserRole, { name: string; desc: string }>> = {
  MANAGER: { name: 'MANAGER (Yönetici)', desc: 'Tam yetki, Ayarlar ve tüm departman profilleri' },
  RECEPTION: { name: 'RECEPTION (Resepsiyon)', desc: 'Ön büro, rezervasyon, check-in/out ve folyolar' },
  HOUSEKEEPING: { name: 'HOUSEKEEPING (Kat Hizmetleri)', desc: 'Yalnızca Housekeeping ve Talep/Not ekranları' },
  TECHNICIAN: { name: 'TECHNICIAN (Teknik Servis)', desc: 'Bakım ve arıza takibi' },
  REZERVASYON: { name: 'REZERVASYON (Rezervasyon)', desc: 'Tüm modüller, fiyat kampanyaları ve kanal yöneticisi' }
};
const COLS: { key: keyof RolePermissionMatrix; label: string }[] = [
  { key: 'canUnlockRooms', label: 'Oda Kilitle / Aç' },
  { key: 'canEditFolioPrices', label: 'Fiyat & Folyo' },
  { key: 'canApplyCompOrDiscount', label: 'İndirim / Comp' },
  { key: 'canVoidFolioPost', label: 'Folyo Void' },
  { key: 'canRunEndOfDay', label: 'End of Day' },
  { key: 'canManageRatesAndSettings', label: 'Ayar Yönetimi' }
];
export default function SettingsPermissionsPanel({ permissions, currentUserRole, canManage, auditLogs, onSavePermissions, staffAssignments = [], ownerEmail = '', onSaveStaffAssignments }: Props) {
  const [draft, setDraft] = useState<RolePermissionsMap>(permissions);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<ExtendedUserRole>('RECEPTION');
  const [busyStaff, setBusyStaff] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [modFilter, setModFilter] = useState('ALL');
  const [phoneSubs, setPhoneSubs] = useState<PhoneSubscription[]>([]);
  const [subPhone, setSubPhone] = useState('');
  const [subName, setSubName] = useState('');
  const [subRole, setSubRole] = useState<TicketSenderRole>('TECHNICIAN');
  const [subChannels, setSubChannels] = useState<SubscriptionChannel[]>(['TECH']);
  const [subBusy, setSubBusy] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  useEffect(() => {
    const unsub = subscribeToPhoneSubscriptions(setPhoneSubs);
    return () => unsub();
  }, []);
  useEffect(() => { setDraft(permissions); }, [permissions]);
  const modules = useMemo(() => Array.from(new Set(auditLogs.map((l) => l.module).filter(Boolean))).sort(), [auditLogs]);
  const logs = useMemo(() => { const q = logSearch.trim().toLowerCase(); return auditLogs.filter((e) => (modFilter === 'ALL' || e.module === modFilter) && (!q || (e.action + ' ' + e.module + ' ' + e.targetId + ' ' + e.details + ' ' + e.performedBy).toLowerCase().includes(q))); }, [auditLogs, logSearch, modFilter]);
  const addStaff = async (e: React.FormEvent) => { e.preventDefault(); if (!canManage || busyStaff || !onSaveStaffAssignments) return; const em = newEmail.trim().toLowerCase(); if (!em.includes('@')) return; setBusyStaff(true); try { const rest = staffAssignments.filter((m) => m.email.toLowerCase() !== em); await onSaveStaffAssignments([...rest, { email: em, name: newName.trim() || em.split('@')[0], role: em === ownerEmail.toLowerCase() ? 'MANAGER' : newRole, addedAt: new Date().toISOString().slice(0, 10) }]); setNewEmail(''); setNewName(''); setNewRole('RECEPTION'); } finally { setBusyStaff(false); } };
  const changeRole = async (em: string, r: ExtendedUserRole) => { if (!canManage || busyStaff || !onSaveStaffAssignments || em.toLowerCase() === ownerEmail.toLowerCase()) return; setBusyStaff(true); try { await onSaveStaffAssignments(staffAssignments.map((m) => (m.email.toLowerCase() === em.toLowerCase() ? { ...m, role: r } : m))); } finally { setBusyStaff(false); } };
  const removeStaff = async (em: string) => { if (!canManage || busyStaff || !onSaveStaffAssignments || em.toLowerCase() === ownerEmail.toLowerCase()) return; setBusyStaff(true); try { await onSaveStaffAssignments(staffAssignments.filter((m) => m.email.toLowerCase() !== em.toLowerCase())); } finally { setBusyStaff(false); } };
  const toggleChannel = (ch: SubscriptionChannel) => {
    setSubChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((c) => c !== ch) : prev) : [...prev, ch]
    );
  };
  const handleAddPhoneSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || subBusy) return;
    setSubBusy(true);
    setSubError(null);
    try {
      await upsertPhoneSubscription({
        phone: subPhone,
        name: subName,
        role: subRole,
        channels: subChannels,
        createdBy: ownerEmail || currentUserRole,
      });
      setSubPhone('');
      setSubName('');
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Abonelik kaydedilemedi.');
    } finally {
      setSubBusy(false);
    }
  };
  const handleCopyApkLink = () => {
    const url = `${window.location.origin}/?apk=1`;
    void navigator.clipboard?.writeText(url);
    setCopiedApkLink(true);
    setTimeout(() => setCopiedApkLink(false), 2000);
  };
  return (<div className='flex flex-col gap-5'>
    <div className='bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3'><div className='flex items-center gap-3'><Users className='w-5 h-5 text-emerald-700' /><div><h2 className='text-xs font-extrabold text-slate-900 uppercase'>Personel &amp; Yetki Yönetimi (Google E-posta Listesi)</h2><p className='text-[11px] text-slate-500'>Aktif Rol: {ROLE_LABELS[currentUserRole]?.name || currentUserRole}</p></div></div><span className='px-2.5 py-1 rounded bg-slate-100 font-mono text-[11px] font-bold'>{staffAssignments.length} Personel</span></div>
      {canManage && (<form onSubmit={addStaff} className='grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end bg-slate-50 p-3 rounded-lg border border-slate-200'><div className='md:col-span-4'><label className='text-[11px] font-bold text-slate-700 block mb-1'>Google E-posta *</label><input type='email' required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder='personel@gmail.com' className='w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded' /></div><div className='md:col-span-3'><label className='text-[11px] font-bold text-slate-700 block mb-1'>Personel Adı</label><input type='text' value={newName} onChange={(e) => setNewName(e.target.value)} placeholder='Ayşe - Kat Görevlisi' className='w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded' /></div><div className='md:col-span-3'><label className='text-[11px] font-bold text-slate-700 block mb-1'>Rol</label><select value={newRole} onChange={(e) => setNewRole(e.target.value as ExtendedUserRole)} className='w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded'><option value='MANAGER'>MANAGER (Yönetici)</option><option value='RECEPTION'>RECEPTION (Resepsiyon)</option><option value='HOUSEKEEPING'>HOUSEKEEPING (Kat Hizmetleri)</option><option value='TECHNICIAN'>TECHNICIAN</option><option value='REZERVASYON'>REZERVASYON</option></select></div><div className='md:col-span-2'><button type='submit' disabled={busyStaff} className='w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-extrabold cursor-pointer'><UserPlus className='w-3.5 h-3.5' /><span>Ekle</span></button></div></form>)}
      <div className='overflow-x-auto border border-slate-200 rounded-md'><table className='w-full text-left border-collapse text-xs'><thead><tr className='bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600'><th className='py-2 px-3'>E-posta</th><th className='py-2 px-3'>Ad</th><th className='py-2 px-3'>Rol</th><th className='py-2 px-3'>Kapsam</th><th className='py-2 px-3 text-right'>İşlem</th></tr></thead><tbody className='divide-y divide-slate-100 bg-white'>{staffAssignments.map((m) => { const isOwner = Boolean(ownerEmail) && m.email.toLowerCase() === ownerEmail.toLowerCase(); const r: ExtendedUserRole = isOwner ? 'MANAGER' : m.role; return (<tr key={m.email}><td className='py-2 px-3 font-mono font-bold'>{m.email}</td><td className='py-2 px-3'>{m.name || '-'}</td><td className='py-2 px-3'>{isOwner || !canManage ? <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-950 text-[11px] font-extrabold'>{isOwner && <Lock className='w-3 h-3' />}{ROLE_LABELS[r]?.name || r}</span> : <select value={r} onChange={(e) => void changeRole(m.email, e.target.value as ExtendedUserRole)} className='px-2 py-1 rounded border border-slate-300 text-xs font-bold'><option value='MANAGER'>MANAGER</option><option value='RECEPTION'>RECEPTION</option><option value='HOUSEKEEPING'>HOUSEKEEPING</option><option value='TECHNICIAN'>TECHNICIAN</option><option value='REZERVASYON'>REZERVASYON</option></select>}</td><td className='py-2 px-3 text-[11px] text-slate-500'>{ROLE_LABELS[r]?.desc}</td><td className='py-2 px-3 text-right'>{isOwner ? <span className='text-[10px] text-slate-400'>Ana Yönetici</span> : canManage ? <button type='button' onClick={() => void removeStaff(m.email)} className='inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer'><Trash2 className='w-3 h-3' />Sil</button> : null}</td></tr>); })}</tbody></table></div>
    </div>
    <div className='bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-amber-200 p-5 shadow-xs flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3'>
        <div className='flex items-center gap-3'>
          <Smartphone className='w-5 h-5 text-amber-600' />
          <div>
            <h2 className='text-xs font-extrabold text-slate-900 uppercase'>APK &amp; Anlık Mesajlaşma — Telefon Numarası Abonelikleri</h2>
            <p className='text-[11px] text-slate-500'>Buraya kaydedilen telefon numaraları Google yetkilendirmesi olmadan APK / mobil ekrandan giriş yapıp anlık arıza ve görev mesajlarını alabilir.</p>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <button type='button' onClick={handleCopyApkLink} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer'>
            {copiedApkLink ? <Check className='w-3.5 h-3.5 text-emerald-400' /> : <Copy className='w-3.5 h-3.5' />}
            <span>{copiedApkLink ? 'Giriş Linki Kopyalandı' : 'APK Giriş Linki Kopyala'}</span>
          </button>
          <span className='px-2.5 py-1 rounded bg-amber-100 text-amber-900 font-mono text-[11px] font-bold'>{phoneSubs.filter((s) => s.active).length} Aktif Abone</span>
        </div>
      </div>
      {subError && <div className='p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold'>{subError}</div>}
      {canManage && (
        <form onSubmit={handleAddPhoneSubscription} className='grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end bg-amber-50/60 p-3 rounded-lg border border-amber-200'>
          <div className='md:col-span-3'>
            <label className='text-[11px] font-bold text-slate-700 block mb-1'>Telefon Numarası *</label>
            <input type='tel' required value={subPhone} onChange={(e) => setSubPhone(e.target.value)} placeholder='0555 123 45 67' className='w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded' />
          </div>
          <div className='md:col-span-3'>
            <label className='text-[11px] font-bold text-slate-700 block mb-1'>Personel Adı *</label>
            <input type='text' required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder='Mehmet - Teknik Servis' className='w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded' />
          </div>
          <div className='md:col-span-2'>
            <label className='text-[11px] font-bold text-slate-700 block mb-1'>Rol</label>
            <select value={subRole} onChange={(e) => setSubRole(e.target.value as TicketSenderRole)} className='w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded'>
              <option value='TECHNICIAN'>Teknik Servis</option>
              <option value='HOUSEKEEPING'>Housekeeping</option>
              <option value='RECEPTION'>Resepsiyon</option>
              <option value='MANAGER'>Yönetici</option>
            </select>
          </div>
          <div className='md:col-span-2'>
            <label className='text-[11px] font-bold text-slate-700 block mb-1'>Mesaj Kanalları</label>
            <div className='flex items-center gap-1.5'>
              <button type='button' onClick={() => toggleChannel('TECH')} className={`flex-1 py-1.5 px-2 rounded text-[11px] font-bold border cursor-pointer ${subChannels.includes('TECH') ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-white text-slate-600 border-slate-300'}`}>Teknik</button>
              <button type='button' onClick={() => toggleChannel('HK')} className={`flex-1 py-1.5 px-2 rounded text-[11px] font-bold border cursor-pointer ${subChannels.includes('HK') ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'}`}>HK</button>
            </div>
          </div>
          <div className='md:col-span-2'>
            <button type='submit' disabled={subBusy} className='w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer'>
              <UserPlus className='w-3.5 h-3.5' />
              <span>{subBusy ? 'Kaydediliyor...' : 'Abonelik Oluştur'}</span>
            </button>
          </div>
        </form>
      )}
      <div className='overflow-x-auto border border-slate-200 rounded-md'>
        <table className='w-full text-left border-collapse text-xs'>
          <thead>
            <tr className='bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600'>
              <th className='py-2 px-3'>Telefon</th>
              <th className='py-2 px-3'>Personel</th>
              <th className='py-2 px-3'>Rol</th>
              <th className='py-2 px-3'>Kanallar</th>
              <th className='py-2 px-3'>Durum</th>
              <th className='py-2 px-3 text-right'>İşlem</th>
            </tr>
          </thead>
          <tbody className='divide-y divide-slate-100 bg-white'>
            {phoneSubs.length === 0 ? (
              <tr><td colSpan={6} className='py-4 px-3 text-center text-slate-400'>Henüz telefon aboneliği oluşturulmadı.</td></tr>
            ) : (
              phoneSubs.map((s) => (
                <tr key={s.id}>
                  <td className='py-2 px-3 font-mono font-bold text-slate-900'>{s.phone}</td>
                  <td className='py-2 px-3 font-semibold'>{s.name}</td>
                  <td className='py-2 px-3'>
                    {canManage ? (
                      <select
                        value={s.role}
                        onChange={(e) =>
                          void updatePhoneSubscriptionRole(
                            s.normalizedPhone,
                            e.target.value as PhoneSubscription["role"]
                          )
                        }
                        className='px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-800 cursor-pointer'
                      >
                        <option value='RECEPTION'>Resepsiyon</option>
                        <option value='HOUSEKEEPING'>Housekeeping</option>
                        <option value='TECHNICIAN'>Teknik Servis</option>
                        <option value='MANAGER'>Yönetici</option>
                      </select>
                    ) : (
                      <span className='px-2 py-0.5 rounded bg-slate-100 text-[11px] font-bold'>{s.role}</span>
                    )}
                  </td>
                  <td className='py-2 px-3'>
                    <div className='flex items-center gap-1'>
                      {s.channels.includes('TECH') && <span className='px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold'>Teknik</span>}
                      {s.channels.includes('HK') && <span className='px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-extrabold'>Housekeeping</span>}
                    </div>
                  </td>
                  <td className='py-2 px-3'>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {s.active ? 'Aktif Abone' : 'Pasif'}
                    </span>
                  </td>
                  <td className='py-2 px-3 text-right'>
                    {canManage && (
                      <div className='inline-flex items-center gap-1.5'>
                        <button type='button' onClick={() => void togglePhoneSubscriptionActive(s.normalizedPhone, !s.active)} className='inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer'>
                          <Power className='w-3 h-3' />
                          <span>{s.active ? 'Pasife Al' : 'Aktifleştir'}</span>
                        </button>
                        <button type='button' onClick={() => void deletePhoneSubscription(s.normalizedPhone)} className='inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer'>
                          <Trash2 className='w-3 h-3' />
                          <span>Sil</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
    <div className='bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-4'><div className='flex items-center justify-between border-b border-slate-200 pb-3'><div className='flex items-center gap-2'><ShieldCheck className='w-5 h-5 text-sky-700' /><h2 className='text-xs font-extrabold text-slate-900 uppercase'>Rol Bazlı Yetki Matrisi</h2></div>{canManage && (<div className='flex items-center gap-2'><button type='button' onClick={() => setDraft(DEFAULT_ROLE_PERMISSIONS)} className='px-3 py-1.5 rounded border border-slate-300 text-xs font-bold cursor-pointer'><RotateCcw className='w-3.5 h-3.5 inline mr-1' />Sıfırla</button><button type='button' disabled={isSaving} onClick={async () => { setIsSaving(true); try { await onSavePermissions(draft); setSavedNotice(true); } finally { setIsSaving(false); } }} className='px-4 py-1.5 rounded bg-sky-600 text-white text-xs font-extrabold cursor-pointer'>{savedNotice ? 'Kaydedildi' : 'Yetkileri Kaydet'}</button></div>)}</div><div className='overflow-x-auto'><table className='w-full text-left border-collapse text-xs'><thead><tr className='bg-slate-50 border-b text-[11px] font-bold text-slate-600'><th className='py-2 px-3'>Rol</th>{COLS.map((c) => <th key={c.key} className='py-2 px-2 text-center'>{c.label}</th>)}</tr></thead><tbody className='divide-y divide-slate-100'>{(Object.keys(ROLE_LABELS) as ExtendedUserRole[]).map((rk) => { const rp = draft[rk] || DEFAULT_ROLE_PERMISSIONS[rk]; return (<tr key={rk}><td className='py-2 px-3 font-extrabold'>{ROLE_LABELS[rk]?.name || rk}</td>{COLS.map((c) => <td key={c.key} className='py-2 px-2 text-center'><input type='checkbox' checked={Boolean(rp[c.key])} disabled={!canManage || rk === 'MANAGER'} onChange={() => setDraft((p) => ({ ...p, [rk]: { ...p[rk], [c.key]: !p[rk][c.key] } }))} className='w-4 h-4 rounded text-sky-600 cursor-pointer disabled:cursor-not-allowed' /></td>)}</tr>); })}</tbody></table></div></div>
    <div className='bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-3'><div className='flex items-center justify-between border-b pb-3'><div className='flex items-center gap-2'><History className='w-5 h-5 text-indigo-700' /><h2 className='text-xs font-extrabold uppercase'>Sistem Denetim İzi ({logs.length})</h2></div><div className='flex items-center gap-2'><select value={modFilter} onChange={(e) => setModFilter(e.target.value)} className='px-2 py-1 rounded border text-xs'><option value='ALL'>Tüm Modüller</option>{modules.map((m) => <option key={m} value={m}>{m}</option>)}</select><input type='text' value={logSearch} onChange={(e) => setLogSearch(e.target.value)} placeholder='Ara...' className='px-2.5 py-1 w-44 text-xs border rounded' /></div></div><div className='overflow-x-auto max-h-72 overflow-y-auto border rounded'><table className='w-full text-left border-collapse text-xs'><thead className='sticky top-0 bg-slate-100 border-b text-[11px] font-bold'><tr><th className='py-2 px-3'>Zaman</th><th className='py-2 px-3'>Modül</th><th className='py-2 px-3'>İşlem</th><th className='py-2 px-3'>Detay</th><th className='py-2 px-3'>Personel</th></tr></thead><tbody className='divide-y divide-slate-100 bg-white'>{logs.slice(0, 120).map((l) => <tr key={l.id}><td className='py-2 px-3 font-mono text-[11px]'>{l.timestamp}</td><td className='py-2 px-3 font-bold'>{l.module}</td><td className='py-2 px-3 font-extrabold text-sky-800'>{l.action}</td><td className='py-2 px-3'>{l.details}</td><td className='py-2 px-3'>{l.performedBy}</td></tr>)}</tbody></table></div></div>
  </div>);
}
