import React, { useMemo, useState } from "react";
import { ShieldCheck, History, Search, Save, CheckCircle2, RotateCcw } from "lucide-react";
import {
  DEFAULT_ROLE_PERMISSIONS,
  type AuditLogEntry,
  type ExtendedUserRole,
  type RolePermissionMatrix,
  type RolePermissionsMap,
} from "../types/pms";

interface SettingsPermissionsPanelProps {
  permissions: RolePermissionsMap;
  currentUserRole: ExtendedUserRole;
  canManage: boolean;
  auditLogs: AuditLogEntry[];
  onSavePermissions: (next: RolePermissionsMap) => Promise<void>;
}

const ROLE_LABELS: Record<ExtendedUserRole, { name: string; desc: string }> = {
  MANAGER: { name: "Otel Müdürü", desc: "Tam yetkili yönetim" },
  RECEPTION: { name: "Resepsiyon", desc: "Ön büro & konaklama" },
  NIGHT_AUDITOR: { name: "Night Auditor", desc: "Gece denetimi & gün sonu" },
  HOUSEKEEPING: { name: "Housekeeping Şefi", desc: "Kat hizmetleri & denetim" },
  TECHNICIAN: { name: "Teknik Servis", desc: "Bakım & arıza takibi" },
};

const PERMISSION_COLUMNS: {
  key: keyof RolePermissionMatrix;
  label: string;
  hint: string;
}[] = [
  { key: "canUnlockRooms", label: "Oda Kilitle / Aç", hint: "Kilitli odalarda düzenleme yetkisi" },
  { key: "canEditFolioPrices", label: "Fiyat & Folyo Düzenle", hint: "Konaklama fiyatı değiştirme" },
  { key: "canApplyCompOrDiscount", label: "İndirim / Comp", hint: "Promosyon ve fiyat indirimi" },
  { key: "canVoidFolioPost", label: "Folyo POST Void", hint: "İşlenmiş harcamaları iptal etme" },
  { key: "canRunEndOfDay", label: "End of Day", hint: "Gün sonu kapama & rollback" },
  { key: "canOverrideBlacklist", label: "Blacklist Onayı", hint: "Kara liste misafir check-in izni" },
  { key: "canManageRatesAndSettings", label: "Ayar & Yetki Yönetimi", hint: "Sistem ayarlarını değiştirme" },
];

export default function SettingsPermissionsPanel({
  permissions,
  currentUserRole,
  canManage,
  auditLogs,
  onSavePermissions,
}: SettingsPermissionsPanelProps) {
  const [draft, setDraft] = useState<RolePermissionsMap>(permissions);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync draft when incoming Firestore permissions change
  React.useEffect(() => {
    setDraft(permissions);
  }, [permissions]);

  // Audit Log filtering
  const [logSearch, setLogSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");

  const uniqueModules = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.module) set.add(l.module);
    });
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLocaleLowerCase("tr-TR");
    return auditLogs.filter((entry) => {
      if (moduleFilter !== "ALL" && entry.module !== moduleFilter) return false;
      if (!q) return true;
      const hay = `${entry.action} ${entry.module} ${entry.targetId} ${entry.details} ${entry.performedBy} ${entry.performedByRole}`.toLocaleLowerCase(
        "tr-TR"
      );
      return hay.includes(q);
    });
  }, [auditLogs, logSearch, moduleFilter]);

  const togglePermission = (
    role: ExtendedUserRole,
    key: keyof RolePermissionMatrix
  ) => {
    if (!canManage) return;
    setDraft((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [key]: !prev[role][key],
      },
    }));
    setSavedNotice(false);
  };

  const handleSave = async () => {
    if (!canManage || isSaving) return;
    setIsSaving(true);
    try {
      await onSavePermissions(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!canManage) return;
    setDraft(DEFAULT_ROLE_PERMISSIONS);
    setSavedNotice(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. ROL BAZLI YETKİ MATRİSİ */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-sky-500/10 text-sky-700 border border-sky-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Rol Bazlı Yetki Matrisi (Role-Based Permissions)
              </h2>
              <p className="text-[11px] text-slate-500">
                Her personel rolü için kritik PMS işlemlerini (Oda Kilidi, Folyo Void, End of Day, Blacklist) yetkilendirin.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!canManage && (
              <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                Aktif Rol ({ROLE_LABELS[currentUserRole]?.name || currentUserRole}) Salt Okunur
              </span>
            )}
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Varsayılana Dön</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Kaydedildi</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? "Kaydediliyor..." : "Yetkileri Kaydet"}</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-2.5 px-3">Rol / Departman</th>
                {PERMISSION_COLUMNS.map((col) => (
                  <th key={col.key} className="py-2.5 px-2 text-center" title={col.hint}>
                    <div className="font-extrabold text-slate-800">{col.label}</div>
                    <div className="text-[10px] font-normal text-slate-400">{col.hint}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(Object.keys(ROLE_LABELS) as ExtendedUserRole[]).map((roleKey) => {
                const isActiveRole = roleKey === currentUserRole;
                const rowPerms = draft[roleKey] || DEFAULT_ROLE_PERMISSIONS[roleKey];
                return (
                  <tr
                    key={roleKey}
                    className={isActiveRole ? "bg-sky-50/50" : "hover:bg-slate-50/70"}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">
                          {ROLE_LABELS[roleKey].name}
                        </span>
                        {isActiveRole && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 border border-sky-300 text-sky-900 text-[10px] font-bold">
                            AKTİF
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {ROLE_LABELS[roleKey].desc}
                      </div>
                    </td>
                    {PERMISSION_COLUMNS.map((col) => {
                      const allowed = Boolean(rowPerms[col.key]);
                      return (
                        <td key={col.key} className="py-2.5 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={allowed}
                            disabled={!canManage}
                            aria-label={`${ROLE_LABELS[roleKey].name} - ${col.label}`}
                            onChange={() => togglePermission(roleKey, col.key)}
                            className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. SİSTEM DENETİM İZİ (AUDIT TRAIL) */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-700 border border-indigo-300">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Sistem Denetim İzi (Audit Trail) · {filteredLogs.length} Kayıt
              </h2>
              <p className="text-[11px] text-slate-500">
                Kim, ne zaman, hangi rezervasyon/oda/folyo üzerinde kritik işlem yaptı — gerçek zamanlı değiştirilemez denetim günlüğü
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Tüm Modüller</option>
              {uniqueModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="İşlem, oda, PNR veya kullanıcı ara..."
                className="pl-8 pr-3 py-1.5 w-64 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Henüz kayıtlı denetim izi bulunmuyor veya arama kriterine uygun kayıt yok.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <tr>
                  <th className="py-2 px-3">Zaman</th>
                  <th className="py-2 px-3">Modül</th>
                  <th className="py-2 px-3">İşlem</th>
                  <th className="py-2 px-3">Hedef</th>
                  <th className="py-2 px-3">Detay</th>
                  <th className="py-2 px-3">Personel / Rol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredLogs.slice(0, 150).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                      {log.timestamp}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-700 whitespace-nowrap">
                      {log.module}
                    </td>
                    <td className="py-2 px-3 font-extrabold text-sky-800 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {log.targetId || "—"}
                    </td>
                    <td className="py-2 px-3 text-slate-700 max-w-md">{log.details}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{log.performedBy}</span>{" "}
                      <span className="text-[10px] text-slate-500">({log.performedByRole})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
