import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Save,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { calculateGuestAge, type RoomGuestProfile } from "../types/pms";

interface GuestFormItem {
  profile: RoomGuestProfile;
  isSaved: boolean;
  isDirty: boolean;
  isExpanded: boolean;
  error?: string;
}

export interface RoomGuestsModalProps {
  isOpen: boolean;
  reservation: {
    id: string;
    resCode: string;
    roomNumber: string | null;
    firstName: string;
    lastName: string;
    guests?: RoomGuestProfile[];
  } | null;
  readOnly?: boolean;
  onPersistGuests: (
    reservationId: string,
    nextGuests: RoomGuestProfile[]
  ) => Promise<boolean>;
  onClose: () => void;
}

function createEmptyGuestProfile(): RoomGuestProfile {
  return {
    id: `GST-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    familyName: "",
    birthday: "",
    gender: "",
    nationality: "",
    passportOrIdNumber: "",
  };
}

function sanitizeGuestProfile(p: RoomGuestProfile): RoomGuestProfile {
  return {
    id: p.id,
    name: p.name.trim(),
    familyName: p.familyName.trim(),
    birthday: p.birthday.trim(),
    gender: p.gender === "MALE" || p.gender === "FEMALE" ? p.gender : "",
    nationality: p.nationality.trim(),
    passportOrIdNumber: p.passportOrIdNumber.trim(),
  };
}

export default function RoomGuestsModal({
  isOpen,
  reservation,
  readOnly = false,
  onPersistGuests,
  onClose,
}: RoomGuestsModalProps) {
  const [items, setItems] = useState<GuestFormItem[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !reservation) {
      setItems([]);
      setSavingId(null);
      setDeletingId(null);
      return;
    }

    const existing = Array.isArray(reservation.guests) ? reservation.guests : [];
    if (existing.length === 0) {
      if (readOnly) {
        setItems([]);
      } else {
        setItems([
          {
            profile: createEmptyGuestProfile(),
            isSaved: false,
            isDirty: false,
            isExpanded: true,
          },
        ]);
      }
    } else {
      setItems(
        existing.map((g) => ({
          profile: {
            id: g.id || `GST-${Math.random().toString(36).slice(2, 8)}`,
            name: g.name || "",
            familyName: g.familyName || "",
            birthday: g.birthday || "",
            gender: g.gender === "MALE" || g.gender === "FEMALE" ? g.gender : "",
            nationality: g.nationality || "",
            passportOrIdNumber: g.passportOrIdNumber || "",
          },
          isSaved: true,
          isDirty: false,
          isExpanded: false,
        }))
      );
    }
    setSavingId(null);
    setDeletingId(null);
  }, [isOpen, reservation?.id, readOnly]);

  if (!isOpen || !reservation) return null;

  const savedCount = items.filter((it) => it.isSaved).length;

  const handleFieldChange = <K extends keyof RoomGuestProfile>(
    targetId: string,
    field: K,
    value: RoomGuestProfile[K]
  ) => {
    if (readOnly) return;
    setItems((prev) =>
      prev.map((it) =>
        it.profile.id === targetId
          ? {
              ...it,
              profile: { ...it.profile, [field]: value },
              isDirty: it.isSaved ? true : it.isDirty,
              error: undefined,
            }
          : it
      )
    );
  };

  const handleToggleExpand = (targetId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.profile.id === targetId
          ? { ...it, isExpanded: !it.isExpanded }
          : it
      )
    );
  };

  const handleAddGuestForm = () => {
    if (readOnly) return;
    setItems((prev) => [
      ...prev,
      {
        profile: createEmptyGuestProfile(),
        isSaved: false,
        isDirty: false,
        isExpanded: true,
      },
    ]);
  };

  const handleSaveSingleGuest = async (targetId: string) => {
    if (readOnly || savingId) return;
    const targetItem = items.find((it) => it.profile.id === targetId);
    if (!targetItem) return;

    const cleaned = sanitizeGuestProfile(targetItem.profile);
    if (!cleaned.name || !cleaned.familyName) {
      setItems((prev) =>
        prev.map((it) =>
          it.profile.id === targetId
            ? {
                ...it,
                isExpanded: true,
                error: "NAME ve FAMILY NAME alanları zorunludur.",
              }
            : it
        )
      );
      return;
    }

    const nextPersistedGuests: RoomGuestProfile[] = items
      .filter((it) => it.profile.id === targetId || it.isSaved)
      .map((it) =>
        it.profile.id === targetId ? cleaned : sanitizeGuestProfile(it.profile)
      );

    setSavingId(targetId);
    try {
      const ok = await onPersistGuests(reservation.id, nextPersistedGuests);
      if (ok) {
        setItems((prev) =>
          prev.map((it) =>
            it.profile.id === targetId
              ? {
                  ...it,
                  profile: cleaned,
                  isSaved: true,
                  isDirty: false,
                  isExpanded: true,
                  error: undefined,
                }
              : it
          )
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteGuest = async (targetId: string) => {
    if (readOnly || deletingId || savingId) return;
    const targetItem = items.find((it) => it.profile.id === targetId);
    if (!targetItem) return;

    if (!targetItem.isSaved) {
      setItems((prev) => {
        const remaining = prev.filter((it) => it.profile.id !== targetId);
        return remaining.length > 0
          ? remaining
          : [
              {
                profile: createEmptyGuestProfile(),
                isSaved: false,
                isDirty: false,
                isExpanded: true,
              },
            ];
      });
      return;
    }

    const nextPersistedGuests: RoomGuestProfile[] = items
      .filter((it) => it.profile.id !== targetId && it.isSaved)
      .map((it) => sanitizeGuestProfile(it.profile));

    setDeletingId(targetId);
    try {
      const ok = await onPersistGuests(reservation.id, nextPersistedGuests);
      if (ok) {
        setItems((prev) => {
          const remaining = prev.filter((it) => it.profile.id !== targetId);
          return remaining.length > 0
            ? remaining
            : [
                {
                  profile: createEmptyGuestProfile(),
                  isSaved: false,
                  isDirty: false,
                  isExpanded: true,
                },
              ];
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveAndClose = async () => {
    if (readOnly) {
      onClose();
      return;
    }
    if (savingAll || savingId || deletingId) return;

    let hasInvalid = false;
    const validatedItems = items.map((it) => {
      const cleaned = sanitizeGuestProfile(it.profile);
      const isTouchedNew =
        !it.isSaved &&
        Boolean(
          cleaned.name ||
            cleaned.familyName ||
            cleaned.birthday ||
            cleaned.gender ||
            cleaned.nationality ||
            cleaned.passportOrIdNumber
        );
      if ((it.isSaved || isTouchedNew) && (!cleaned.name || !cleaned.familyName)) {
        hasInvalid = true;
        return {
          ...it,
          isExpanded: true,
          error: "NAME ve FAMILY NAME alanları zorunludur.",
        };
      }
      return it;
    });

    if (hasInvalid) {
      setItems(validatedItems);
      return;
    }

    const toPersist = items
      .filter((it) => {
        const c = sanitizeGuestProfile(it.profile);
        return Boolean(c.name && c.familyName);
      })
      .map((it) => sanitizeGuestProfile(it.profile));

    const hasPendingChanges = items.some((it) => {
      const c = sanitizeGuestProfile(it.profile);
      return it.isDirty || (!it.isSaved && Boolean(c.name && c.familyName));
    });

    if (!hasPendingChanges) {
      onClose();
      return;
    }

    setSavingAll(true);
    try {
      const ok = await onPersistGuests(reservation.id, toPersist);
      if (ok) {
        onClose();
      }
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Oda ${reservation.roomNumber || "-"} Misafir Profilleri`}
      className="fixed inset-0 z-[92] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-black tracking-wide">
                  ODA {reservation.roomNumber || "—"} · GUESTS (MİSAFİR PROFİLLERİ)
                </h2>
                <span className="px-2 py-0.5 rounded bg-indigo-500/30 border border-indigo-400/40 text-indigo-100 font-mono text-[10px] font-extrabold">
                  {savedCount} Kayıtlı Misafir
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                {reservation.firstName} {reservation.lastName} · PNR: {reservation.resCode}
                {readOnly ? " · Salt Okunur" : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!readOnly && (
              <button
                type="button"
                onClick={handleAddGuestForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-[11px] tracking-wide cursor-pointer transition shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>ADD GUEST</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="text-slate-300 hover:text-white hover:bg-white/15 rounded-lg p-1.5 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 flex-1 overflow-y-auto bg-slate-50 flex flex-col gap-3 text-xs">
          {items.length === 0 ? (
            <div className="p-8 rounded-xl bg-white border border-slate-200 text-center text-slate-500 font-semibold">
              Bu konaklama için kayıtlı misafir profili bulunmuyor.
            </div>
          ) : (
            items.map((item, idx) => {
              const { profile, isSaved, isDirty, isExpanded, error } = item;
              const calculatedAge = calculateGuestAge(profile.birthday);
              const isSavingThis = savingId === profile.id;
              const isDeletingThis = deletingId === profile.id;

              const fullNameDisplay =
                [profile.name, profile.familyName].filter(Boolean).join(" ").trim() ||
                `${idx + 1}. Misafir (Yeni Profil)`;

              const summarySegments = [
                `#${idx + 1}`,
                fullNameDisplay,
                calculatedAge !== null ? `${calculatedAge} Yaş` : null,
                profile.gender || null,
                profile.nationality || null,
                profile.passportOrIdNumber
                  ? `ID/Pass: ${profile.passportOrIdNumber}`
                  : null,
              ].filter(Boolean);

              return (
                <div
                  key={profile.id}
                  className={`rounded-xl border transition-colors overflow-hidden shadow-2xs ${
                    isSaved && !isDirty
                      ? "bg-white border-emerald-300"
                      : "bg-white border-slate-300"
                  }`}
                >
                  {/* Summary Row / Accordion Header */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleToggleExpand(profile.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleToggleExpand(profile.id);
                      }
                    }}
                    className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none transition-colors ${
                      isExpanded
                        ? "bg-slate-100/90 border-b border-slate-200"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        {isSaved ? (
                          <div className="font-bold text-slate-900 text-xs truncate">
                            {summarySegments.join(" · ")}
                          </div>
                        ) : (
                          <div className="font-extrabold text-indigo-900 text-xs truncate">
                            #{idx + 1} · {idx + 1}. Misafir Profil Formu
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSaved && !isDirty && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Kaydedildi ✓</span>
                        </span>
                      )}
                      {isSaved && isDirty && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-[11px]">
                          <span>Güncellenmedi</span>
                        </span>
                      )}
                      {!readOnly && (
                        <button
                          type="button"
                          disabled={isDeletingThis || isSavingThis}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteGuest(profile.id);
                          }}
                          title="Misafir profilini kaldır"
                          aria-label={`${idx + 1}. Misafir profilini sil`}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 hover:text-rose-800 cursor-pointer disabled:opacity-50 transition"
                        >
                          {isDeletingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded 6-Field Form */}
                  {isExpanded && (
                    <div className="p-4 flex flex-col gap-3.5 bg-white">
                      {error && (
                        <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 font-bold text-[11px]">
                          {error}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* 1. NAME */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            NAME *
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={profile.name}
                            onChange={(e) =>
                              handleFieldChange(profile.id, "name", e.target.value)
                            }
                            placeholder="Adı"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                          />
                        </div>

                        {/* 2. FAMILY NAME */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            FAMILY NAME *
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={profile.familyName}
                            onChange={(e) =>
                              handleFieldChange(profile.id, "familyName", e.target.value)
                            }
                            placeholder="Soyadı"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                          />
                        </div>

                        {/* 3. BIRTHDAY + Auto Age */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            BIRTHDAY
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="date"
                              disabled={readOnly}
                              value={profile.birthday}
                              onChange={(e) =>
                                handleFieldChange(profile.id, "birthday", e.target.value)
                              }
                              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                            />
                            {calculatedAge !== null && (
                              <span className="px-2.5 py-2 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 font-mono font-extrabold text-[11px] whitespace-nowrap shrink-0">
                                Yaş: {calculatedAge}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 4. GENDER (MALE / FEMALE only) */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            GENDER
                          </label>
                          <select
                            disabled={readOnly}
                            value={profile.gender}
                            onChange={(e) =>
                              handleFieldChange(
                                profile.id,
                                "gender",
                                e.target.value as RoomGuestProfile["gender"]
                              )
                            }
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                          >
                            <option value="">Seçiniz</option>
                            <option value="MALE">MALE</option>
                            <option value="FEMALE">FEMALE</option>
                          </select>
                        </div>

                        {/* 5. NATIONALITY */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            NATIONALITY
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={profile.nationality}
                            onChange={(e) =>
                              handleFieldChange(
                                profile.id,
                                "nationality",
                                e.target.value
                              )
                            }
                            placeholder="Örn: TURKEY, GERMANY"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                          />
                        </div>

                        {/* 6. PASSPORT / ID NUMBER */}
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                            PASSPORT / ID NUMBER
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={profile.passportOrIdNumber}
                            onChange={(e) =>
                              handleFieldChange(
                                profile.id,
                                "passportOrIdNumber",
                                e.target.value
                              )
                            }
                            placeholder="Pasaport veya Kimlik Numarası"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-semibold text-slate-900 bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                          />
                        </div>
                      </div>

                      {/* Form Action Buttons: KAYDET & ADD GUEST */}
                      {!readOnly && (
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] text-slate-500 font-medium">
                            {isSaved && !isDirty
                              ? "Misafir profili odaya kaydedildi."
                              : "* NAME ve FAMILY NAME alanları zorunludur."}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingThis}
                              onClick={() => void handleSaveSingleGuest(profile.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-xs disabled:opacity-50 transition"
                            >
                              {isSavingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Save className="w-3.5 h-3.5" />
                              )}
                              <span>{isSavingThis ? "KAYDEDİLİYOR..." : "KAYDET"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={handleAddGuestForm}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-xs transition"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>ADD GUEST</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          {!readOnly ? (
            <button
              type="button"
              onClick={handleAddGuestForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-extrabold text-xs tracking-wide cursor-pointer transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>ADD GUEST</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                disabled={savingAll || Boolean(savingId)}
                onClick={() => void handleSaveAndClose()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase tracking-wider cursor-pointer transition disabled:opacity-50"
              >
                {savingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{savingAll ? "KAYDEDİLİYOR..." : "SAVE & CLOSE"}</span>
              </button>
            )}
            <button
              type="button"
              disabled={savingAll}
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs uppercase tracking-wider cursor-pointer transition disabled:opacity-50"
            >
              KAPAT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
