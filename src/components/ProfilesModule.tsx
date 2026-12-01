import React, { useState, useEffect } from "react";
import { Plus, X, User, Building2, Search, Trash2, CheckCircle2, Cloud, Pencil } from "lucide-react";
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";

export type ProfileType = "GERCEK_KISI" | "ACENTA" | "SIRKET";

export interface ExtraField {
  id: string;
  key: string;
  value: string;
}

export interface ProfileRecord {
  id: string;
  profileCode: string;
  profileType: ProfileType;
  isim: string;
  soyIsim: string;
  tcKimlikNo: string;
  pasaportNo: string;
  acenta: string;
  vergiDairesi: string;
  vergiKimlikNo: string;
  gsmNo: string;
  email: string;
  website: string;
  extraFields: ExtraField[];
  createdAt: string;
  createdAtMs?: number;
}

const COLLECTION_NAME = "pms_profiles";
const LEGACY_STORAGE_KEY = "decamondo_pms_profiles_v1";

const generateNextCode = (profiles: ProfileRecord[]) => {
  const maxNum = profiles.reduce((max, p) => {
    const num = parseInt((p.profileCode || "").replace("PRF-", ""), 10);
    return !isNaN(num) && num > max ? num : max;
  }, 1000);
  return `PRF-${maxNum + 1}`;
};

export default function ProfilesModule() {
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | ProfileType>("ALL");

  // Form alanlari
  const [profileCode, setProfileCode] = useState("");
  const [profileType, setProfileType] = useState<ProfileType>("GERCEK_KISI");
  const [isim, setIsim] = useState("");
  const [soyIsim, setSoyIsim] = useState("");
  const [tcKimlikNo, setTcKimlikNo] = useState("");
  const [pasaportNo, setPasaportNo] = useState("");
  const [acenta, setAcenta] = useState("");
  const [vergiDairesi, setVergiDairesi] = useState("");
  const [vergiKimlikNo, setVergiKimlikNo] = useState("");
  const [gsmNo, setGsmNo] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [extraFields, setExtraFields] = useState<ExtraField[]>([]);

  // Form ici ek bilgi kutulari
  const [newExtraKey, setNewExtraKey] = useState("");
  const [newExtraValue, setNewExtraValue] = useState("");

  // Kart uzerinden sonradan ek bilgi ekleme state'i
  const [cardExtraInputs, setCardExtraInputs] = useState<Record<string, { key: string; value: string }>>({});

  // Firestore gercek zamanli dinleyici + eski localStorage verilerini otomatik tasima
  useEffect(() => {
    const colRef = collection(db, COLLECTION_NAME);

    // Eski localStorage kayitlari varsa bir kerelik Firestore'a aktar
    try {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyItems: ProfileRecord[] = JSON.parse(legacyRaw);
        if (Array.isArray(legacyItems) && legacyItems.length > 0) {
          Promise.all(
            legacyItems.map((item) =>
              setDoc(doc(db, COLLECTION_NAME, item.id), {
                ...item,
                createdAtMs: item.createdAtMs || Date.now(),
              })
            )
          )
            .then(() => localStorage.removeItem(LEGACY_STORAGE_KEY))
            .catch((err) => console.error("LocalStorage migrasyon hatasi:", err));
        }
      }
    } catch {
      // yoksay
    }

    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const list: ProfileRecord[] = snapshot.docs.map((d) => ({
          ...(d.data() as ProfileRecord),
          id: d.id,
        }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setProfiles(list);
        setIsLoading(false);
      },
      (error) => {
        setIsLoading(false);
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      }
    );

    return () => unsubscribe();
  }, []);

  const openCreateModal = () => {
    setEditingProfileId(null);
    setProfileCode(generateNextCode(profiles));
    setProfileType("GERCEK_KISI");
    setIsim("");
    setSoyIsim("");
    setTcKimlikNo("");
    setPasaportNo("");
    setAcenta("");
    setVergiDairesi("");
    setVergiKimlikNo("");
    setGsmNo("");
    setEmail("");
    setWebsite("");
    setExtraFields([]);
    setNewExtraKey("");
    setNewExtraValue("");
    setIsModalOpen(true);
  };

  const openEditModal = (p: ProfileRecord) => {
    setEditingProfileId(p.id);
    setProfileCode(p.profileCode || "");
    setProfileType(p.profileType || "GERCEK_KISI");
    setIsim(p.isim || "");
    setSoyIsim(p.soyIsim || "");
    setTcKimlikNo(p.tcKimlikNo || "");
    setPasaportNo(p.pasaportNo || "");
    setAcenta(p.acenta || "");
    setVergiDairesi(p.vergiDairesi || "");
    setVergiKimlikNo(p.vergiKimlikNo || "");
    setGsmNo(p.gsmNo || "");
    setEmail(p.email || "");
    setWebsite(p.website || "");
    setExtraFields(p.extraFields || []);
    setNewExtraKey("");
    setNewExtraValue("");
    setIsModalOpen(true);
  };

  const handleAddFormExtraField = () => {
    if (!newExtraKey.trim() || !newExtraValue.trim()) return;
    setExtraFields((prev) => [
      ...prev,
      { id: crypto.randomUUID(), key: newExtraKey.trim(), value: newExtraValue.trim() },
    ]);
    setNewExtraKey("");
    setNewExtraValue("");
  };

  const handleRemoveFormExtraField = (id: string) => {
    setExtraFields((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const payload = {
      profileCode, profileType,
      isim: isim.trim(), soyIsim: soyIsim.trim(),
      tcKimlikNo: tcKimlikNo.trim(), pasaportNo: pasaportNo.trim(),
      acenta: acenta.trim(), vergiDairesi: vergiDairesi.trim(),
      vergiKimlikNo: vergiKimlikNo.trim(), gsmNo: gsmNo.trim(),
      email: email.trim(), website: website.trim(), extraFields,
    };
    try {
      if (editingProfileId) {
        await updateDoc(doc(db, COLLECTION_NAME, editingProfileId), payload);
      } else {
        const id = crypto.randomUUID();
        await setDoc(doc(db, COLLECTION_NAME, id), {
          id, ...payload,
          createdAt: new Date().toLocaleDateString("tr-TR"),
          createdAtMs: Date.now(),
        });
      }
      setIsModalOpen(false);
      setEditingProfileId(null);
    } catch (error) {
      handleFirestoreError(error, editingProfileId ? OperationType.UPDATE : OperationType.CREATE, COLLECTION_NAME);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProfile = async (id: string) => {
    if (!window.confirm("Bu profili Firestore veritabanından silmek istediğinize emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
    }
  };

  const handleAddCardExtraField = async (profile: ProfileRecord) => {
    const input = cardExtraInputs[profile.id];
    if (!input || !input.key.trim() || !input.value.trim()) return;

    const updatedExtraFields = [
      ...(profile.extraFields || []),
      { id: crypto.randomUUID(), key: input.key.trim(), value: input.value.trim() },
    ];

    try {
      await updateDoc(doc(db, COLLECTION_NAME, profile.id), {
        extraFields: updatedExtraFields,
      });
      setCardExtraInputs((prev) => ({ ...prev, [profile.id]: { key: "", value: "" } }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${profile.id}`);
    }
  };

  const handleRemoveCardExtraField = async (profile: ProfileRecord, fieldId: string) => {
    const updatedExtraFields = (profile.extraFields || []).filter((f) => f.id !== fieldId);
    try {
      await updateDoc(doc(db, COLLECTION_NAME, profile.id), {
        extraFields: updatedExtraFields,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${profile.id}`);
    }
  };

  const filteredProfiles = profiles.filter((p) => {
    if (filterType !== "ALL" && p.profileType !== filterType) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (p.profileCode || "").toLowerCase().includes(q) ||
      (p.isim || "").toLowerCase().includes(q) ||
      (p.soyIsim || "").toLowerCase().includes(q) ||
      (p.acenta || "").toLowerCase().includes(q) ||
      (p.tcKimlikNo || "").toLowerCase().includes(q) ||
      (p.vergiKimlikNo || "").toLowerCase().includes(q) ||
      (p.gsmNo || "").toLowerCase().includes(q)
    );
  });

  const typeLabel = (t: ProfileType) =>
    t === "GERCEK_KISI" ? "Gerçek Kişi" : t === "ACENTA" ? "Acenta" : "Şirket";

  return (
    <div className="p-4 md:p-6 space-y-5 text-slate-100">
      {/* Ust Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/80 border border-slate-700/80 rounded-xl p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-wide text-white">PROFILES</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full">
              <Cloud className="w-3 h-3" />
              Firestore Canlı
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Gerçek Kişi, Acenta ve Şirket profillerini oluşturun ve tüm cihazlarda senkronize yönetin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Kod, isim, acenta, TC/VKN..."
              className="pl-9 pr-3 py-2 text-sm bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as "ALL" | ProfileType)}
            className="px-3 py-2 text-sm bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Tüm Profiller ({profiles.length})</option>
            <option value="GERCEK_KISI">Gerçek Kişi</option>
            <option value="ACENTA">Acenta</option>
            <option value="SIRKET">Şirket</option>
          </select>

          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg shadow transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            PROFİL OLUŞTUR
          </button>
        </div>
      </div>

      {/* Profil Kartlari Listesi */}
      {isLoading ? (
        <div className="text-center py-16 bg-slate-900/50 border border-slate-800 rounded-xl text-slate-400">
          Firestore profilleri yükleniyor...
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-700 rounded-xl text-slate-400">
          Henüz kayıtlı profil bulunmuyor. Başlamak için sağ üstten{" "}
          <span className="text-emerald-400 font-semibold">PROFİL OLUŞTUR</span> butonuna basın.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredProfiles.map((p) => {
            const cardInput = cardExtraInputs[p.id] || { key: "", value: "" };
            return (
              <div
                key={p.id}
                className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 space-y-3 shadow-lg"
              >
                <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded">
                        {p.profileCode}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-medium bg-sky-500/20 text-sky-300 rounded">
                        {typeLabel(p.profileType)}
                      </span>
                      <span className="text-[11px] text-slate-500">{p.createdAt}</span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-1.5">
                      {[p.isim, p.soyIsim].filter(Boolean).join(" ") || p.acenta || "İsimsiz Profil"}
                      {p.acenta && (p.isim || p.soyIsim) && (
                        <span className="text-sm font-normal text-slate-400"> — {p.acenta}</span>
                      )}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(p)}
                      title="Profili Düzenle"
                      className="p-1.5 text-slate-400 hover:text-sky-400 hover:bg-sky-500/10 rounded-lg transition cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteProfile(p.id)}
                      title="Profili Sil"
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Standart Alanlar Ozeti */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  {p.tcKimlikNo && (
                    <div><span className="text-slate-400">TC Kimlik:</span> <span className="text-slate-200">{p.tcKimlikNo}</span></div>
                  )}
                  {p.pasaportNo && (
                    <div><span className="text-slate-400">Pasaport:</span> <span className="text-slate-200">{p.pasaportNo}</span></div>
                  )}
                  {p.acenta && (
                    <div><span className="text-slate-400">Acenta/Firma:</span> <span className="text-slate-200">{p.acenta}</span></div>
                  )}
                  {p.vergiDairesi && (
                    <div><span className="text-slate-400">Vergi Dairesi:</span> <span className="text-slate-200">{p.vergiDairesi}</span></div>
                  )}
                  {p.vergiKimlikNo && (
                    <div><span className="text-slate-400">VKN:</span> <span className="text-slate-200">{p.vergiKimlikNo}</span></div>
                  )}
                  {p.gsmNo && (
                    <div><span className="text-slate-400">GSM:</span> <span className="text-slate-200">{p.gsmNo}</span></div>
                  )}
                  {p.email && (
                    <div><span className="text-slate-400">E-Mail:</span> <span className="text-slate-200">{p.email}</span></div>
                  )}
                  {p.website && (
                    <div><span className="text-slate-400">Website:</span> <span className="text-sky-400">{p.website}</span></div>
                  )}
                </div>

                {/* Eklenen Ek Bilgiler */}
                {p.extraFields && p.extraFields.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                      Ek Bilgiler
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {p.extraFields.map((ef) => (
                        <div
                          key={ef.id}
                          className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-md text-xs"
                        >
                          <span className="font-semibold text-amber-300">{ef.key}:</span>
                          <span className="text-slate-200">{ef.value}</span>
                          <button
                            onClick={() => handleRemoveCardExtraField(p, ef.id)}
                            className="text-slate-400 hover:text-rose-400 ml-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Kart Icinden Sonradan Ek Bilgi Ekleme */}
                <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Bilgi Adı"
                    value={cardInput.key}
                    onChange={(e) =>
                      setCardExtraInputs((prev) => ({
                        ...prev,
                        [p.id]: { ...cardInput, key: e.target.value },
                      }))
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded text-white placeholder-slate-500"
                  />
                  <input
                    type="text"
                    placeholder="İlgili Bilgi"
                    value={cardInput.value}
                    onChange={(e) =>
                      setCardExtraInputs((prev) => ({
                        ...prev,
                        [p.id]: { ...cardInput, value: e.target.value },
                      }))
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded text-white placeholder-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCardExtraField(p)}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded whitespace-nowrap cursor-pointer"
                  >
                    EK BİLGİ GİR+
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PROFIL OLUSTURMA POP-UP FORMU (MODAL) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-800/80 border-b border-slate-700">
              <div className="flex items-center gap-3">
                <h3 className="text-lg font-bold text-white">{editingProfileId ? "PROFİLİ DÜZENLE" : "YENİ PROFİL OLUŞTUR"}</h3>
                <span className="px-2.5 py-1 text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-md">
                  KOD: {profileCode}
                </span>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              <div className="flex flex-wrap items-center gap-3 bg-slate-800/50 p-3 rounded-xl border border-slate-700/70">
                <span className="text-xs font-semibold text-slate-300 uppercase mr-2">Profil Türü:</span>
                {(["GERCEK_KISI", "ACENTA", "SIRKET"] as ProfileType[]).map((t) => (
                  <label
                    key={t}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition ${
                      profileType === t
                        ? "bg-emerald-600/25 border-emerald-500 text-emerald-300"
                        : "bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name="profileType"
                      value={t}
                      checked={profileType === t}
                      onChange={() => setProfileType(t)}
                      className="hidden"
                    />
                    {typeLabel(t)}
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3 bg-slate-800/40 p-4 rounded-xl border border-slate-700/70">
                  <div className="flex items-center gap-2 text-sky-300 font-bold text-sm border-b border-slate-700 pb-2">
                    <User className="w-4 h-4" />
                    GERÇEK KİŞİ BİLGİLERİ
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">İSİM</label>
                    <input
                      type="text"
                      value={isim}
                      onChange={(e) => setIsim(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">SOY İSİM</label>
                    <input
                      type="text"
                      value={soyIsim}
                      onChange={(e) => setSoyIsim(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">TC KİMLİK NUMARASI</label>
                    <input
                      type="text"
                      value={tcKimlikNo}
                      onChange={(e) => setTcKimlikNo(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">PASAPORT NUMARASI</label>
                    <input
                      type="text"
                      value={pasaportNo}
                      onChange={(e) => setPasaportNo(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">GSM NO</label>
                    <input
                      type="text"
                      value={gsmNo}
                      onChange={(e) => setGsmNo(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="space-y-3 bg-slate-800/40 p-4 rounded-xl border border-slate-700/70">
                  <div className="flex items-center gap-2 text-amber-300 font-bold text-sm border-b border-slate-700 pb-2">
                    <Building2 className="w-4 h-4" />
                    FİRMA / ACENTA BİLGİLERİ
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">ACENTA / FİRMA ADI</label>
                    <input
                      type="text"
                      value={acenta}
                      onChange={(e) => setAcenta(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">VERGİ DAİRESİ</label>
                    <input
                      type="text"
                      value={vergiDairesi}
                      onChange={(e) => setVergiDairesi(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">VERGİ KİMLİK NUMARASI</label>
                    <input
                      type="text"
                      value={vergiKimlikNo}
                      onChange={(e) => setVergiKimlikNo(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">E-MAIL</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">WEBSITE</label>
                    <input
                      type="text"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 space-y-3">
                <div className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                  EK BİLGİ EKLE (İsteğe Bağlı Özel Alanlar)
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newExtraKey}
                    onChange={(e) => setNewExtraKey(e.target.value)}
                    placeholder="Bilgi Adı (Örn: Yetkili Kişi, Oda Tercihi)"
                    className="flex-1 px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newExtraValue}
                    onChange={(e) => setNewExtraValue(e.target.value)}
                    placeholder="İlgili Bilgi"
                    className="flex-1 px-3 py-2 text-sm bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddFormExtraField}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold rounded-lg whitespace-nowrap cursor-pointer transition"
                  >
                    EK BİLGİ GİR+
                  </button>
                </div>

                {extraFields.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {extraFields.map((ef) => (
                      <div
                        key={ef.id}
                        className="flex items-center gap-2 bg-slate-900 border border-amber-500/40 px-3 py-1.5 rounded-lg text-xs"
                      >
                        <span className="font-bold text-amber-300">{ef.key}:</span>
                        <span className="text-white">{ef.value}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFormExtraField(ef.id)}
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold rounded-lg cursor-pointer"
                >
                  İPTAL
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isSaving ? "KAYDEDİLİYOR..." : editingProfileId ? "DEĞİŞİKLİKLERİ KAYDET" : "PROFİLİ KAYDET"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
