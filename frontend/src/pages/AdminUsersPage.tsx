import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminLayout } from "../components/AdminLayout";
import { ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";
import { apiFetch } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { RoleCode, UserPublic } from "../lib/types";

const ROLE_OPTIONS: Array<{ value: RoleCode; label: string }> = [
  { value: "customer", label: "Замовник (customer)" },
  { value: "booster", label: "Виконавець (booster)" },
  { value: "administrator", label: "Адміністратор (administrator)" },
  { value: "guest", label: "Гість (guest)" },
];

export function AdminUsersPage() {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: users, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "users", roleFilter],
    queryFn: () =>
      apiFetch<UserPublic[]>(`/admin/users${roleFilter ? `?role_code=${roleFilter}` : ""}`),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { role_code?: RoleCode; is_active?: boolean; is_email_verified?: boolean };
    }) =>
      apiFetch<UserPublic>(`/admin/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated) => {
      setFeedback(`Оновлено обліковий запис ${updated.username}.`);
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["admin", "boosters"] });
    },
  });

  return (
    <AdminLayout
      title="Керування користувачами"
      subtitle="Зміна ролей доступу (RBAC), підтвердження пошти та блокування акаунтів."
    >
      <div className="card-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Фільтр за роллю:</span>
          {[
            { val: "", label: "Усі" },
            { val: "customer", label: "Замовники" },
            { val: "booster", label: "Виконавці" },
            { val: "administrator", label: "Адміністратори" },
          ].map((item) => (
            <button
              key={item.val}
              type="button"
              onClick={() => setRoleFilter(item.val)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                roleFilter === item.val
                  ? "bg-amber-500 text-slate-950"
                  : "border border-white/10 bg-elevated text-slate-300 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {feedback && <span className="text-xs font-medium text-emerald-300">{feedback}</span>}
      </div>

      {updateMutation.isError && (
        <ErrorBanner message={(updateMutation.error as Error).message} />
      )}
      {isLoading && <LoadingSpinner label="Завантаження користувачів..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {users && (
        <div className="card-panel overflow-x-auto p-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2.5 pr-4">Користувач</th>
                <th className="py-2.5 pr-4">Роль</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Статус</th>
                <th className="py-2.5 pr-4">Реєстрація</th>
                <th className="py-2.5">Дії</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="transition hover:bg-white/[0.02]">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-white">{u.username}</div>
                    <div className="font-mono text-xs text-slate-400">{u.email}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={u.role}
                      disabled={updateMutation.isPending}
                      onChange={(e) =>
                        updateMutation.mutate({
                          id: u.id,
                          payload: { role_code: e.target.value as RoleCode },
                        })
                      }
                      className="input-field py-1.5 text-xs"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <button
                      type="button"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          id: u.id,
                          payload: { is_email_verified: !u.is_email_verified },
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        u.is_email_verified
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : "border-amber-500/40 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {u.is_email_verified ? "Підтверджено" : "Очікує"}
                    </button>
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-semibold ${
                        u.is_active
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {u.is_active ? "Активний" : "Заблокований"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-400">
                    {formatDateTime(u.created_at)}
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          id: u.id,
                          payload: { is_active: !u.is_active },
                        })
                      }
                      className="btn-secondary min-h-[34px] py-1 text-xs"
                    >
                      {u.is_active ? "Деактивувати" : "Активувати"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
