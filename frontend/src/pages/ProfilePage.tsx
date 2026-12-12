import { ChangeEvent, FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Camera, Code2, Download, ShieldCheck, Trash2, Upload } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatDateTime, ROLE_LABELS } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import { AnimatedPage, ErrorBanner } from "../components/UiPrimitives";

function cropAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Не вдалося прочитати файл зображення"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Непідтримуваний формат зображення"));
      img.onload = () => {
        const size = 256;
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [username, setUsername] = useState(user?.username || "");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const updateMutation = useMutation({
    mutationFn: (payload: { username?: string; avatar_url?: string }) =>
      apiFetch("/users/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await refreshUser();
      setSavedMsg(t("Профіль оновлено", "Profile updated"));
    },
  });

  const exportMutation = useMutation({
    mutationFn: () => apiFetch<Record<string, unknown>>("/users/me/export"),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gametrade-personal-data-${user?.username || "user"}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch("/users/me", { method: "DELETE" }),
    onSuccess: async () => {
      await logout();
      navigate("/");
    },
  });

  const submitUpdate = (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    updateMutation.mutate({ username });
  };

  const onPickAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError(null);
    setSavedMsg(null);
    try {
      const avatarDataUrl = await cropAvatarToDataUrl(file);
      await updateMutation.mutateAsync({ avatar_url: avatarDataUrl });
      setSavedMsg(t("Аватар оновлено", "Avatar updated"));
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : t("Помилка завантаження", "Upload error"));
    }
  };

  const removeAvatar = async () => {
    setAvatarError(null);
    setSavedMsg(null);
    await updateMutation.mutateAsync({ avatar_url: "" });
    setSavedMsg(t("Аватар видалено", "Avatar removed"));
  };

  if (!user) return null;

  return (
    <AnimatedPage className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">
          {t("Профіль та персональні дані", "Profile & Personal Data")}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {t(
            "Керування аватаром, нікнеймом, експортом та видаленням даних (GDPR)",
            "Manage your avatar, nickname, data export, and account deletion"
          )}
        </p>
      </div>

      <div className="card-gamer space-y-6 p-6">

        <div className="flex flex-wrap items-center gap-5 border-b border-white/10 pb-6">
          <label className="group relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-amber-400/50 bg-gradient-to-br from-amber-400/20 to-orange-500/20 shadow-glow">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.username}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold uppercase text-amber-300">
                {user.username.slice(0, 2)}
              </div>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="h-6 w-6 text-amber-300" />
            </span>
            <input type="file" accept="image/*" onChange={onPickAvatar} className="hidden" />
          </label>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white">{user.username}</span>
                {user.badge === "Dev" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-300 ring-1 ring-indigo-400/35">
                    <Code2 className="h-3 w-3" />
                    Dev
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {t(
                  "Рекомендовано квадратне фото. Автоматично обрізається до 256×256 px.",
                  "Square image recommended. Automatically cropped to 256×256 px."
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="btn-primary min-h-[36px] cursor-pointer px-4 py-1.5 text-xs">
                <Upload className="h-3.5 w-3.5" />
                {updateMutation.isPending
                  ? t("Збереження...", "Saving...")
                  : t("Завантажити аватар", "Upload avatar")}
                <input type="file" accept="image/*" onChange={onPickAvatar} className="hidden" />
              </label>

              {user.avatar_url && (
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={removeAvatar}
                  className="btn-danger min-h-[36px] px-3.5 py-1.5 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("Видалити", "Remove")}
                </button>
              )}
            </div>
          </div>
        </div>

        {(avatarError || updateMutation.error) && (
          <ErrorBanner
            message={
              avatarError ||
              (updateMutation.error instanceof Error ? updateMutation.error.message : "Помилка")
            }
          />
        )}
        {savedMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {savedMsg}
          </div>
        )}

        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-canvas/70 p-3.5">
            <span className="text-xs text-slate-400">Email</span>
            <div className="mt-0.5 font-mono text-sm font-semibold text-white">{user.email}</div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-canvas/70 p-3.5">
            <span className="text-xs text-slate-400">{t("Статус", "Role")}</span>
            <div className="mt-0.5 font-semibold text-amber-400">
              {ROLE_LABELS[user.role] || user.role}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-canvas/70 p-3.5">
            <span className="text-xs text-slate-400">{t("Статус пошти", "Email status")}</span>
            <div className="mt-0.5 font-medium text-emerald-300">
              {user.is_email_verified
                ? t("Підтверджено", "Verified")
                : t("Очікує підтвердження", "Pending")}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-canvas/70 p-3.5">
            <span className="text-xs text-slate-400">{t("Дата реєстрації", "Joined")}</span>
            <div className="mt-0.5 font-medium text-slate-200">{formatDateTime(user.created_at)}</div>
          </div>
        </div>

        <form onSubmit={submitUpdate} className="space-y-3 border-t border-white/10 pt-5">
          <label className="block text-xs font-medium text-slate-300">{t("Нікнейм", "Nickname")}</label>
          <div className="flex gap-2">
            <input
              type="text"
              minLength={3}
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-field"
            />
            <button type="submit" disabled={updateMutation.isPending} className="btn-primary">
              {t("Зберегти", "Save")}
            </button>
          </div>
        </form>
      </div>

      <div className="card-gamer space-y-4 p-6">
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          {t("Приватність і дані (GDPR)", "Privacy & Data (GDPR)")}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
            className="btn-secondary"
          >
            <Download className="h-4 w-4" />
            {t("Завантажити мої дані (JSON)", "Download my data (JSON)")}
          </button>

          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="btn-danger">
              <Trash2 className="h-4 w-4" />
              {t("Видалити обліковий запис", "Delete account")}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
                className="btn-danger"
              >
                {t("Підтвердити видалення назавжди", "Confirm permanent deletion")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="btn-secondary"
              >
                {t("Скасувати", "Cancel")}
              </button>
            </div>
          )}
        </div>
      </div>
    </AnimatedPage>
  );
}
