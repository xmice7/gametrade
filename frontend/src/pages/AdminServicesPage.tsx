import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminLayout } from "../components/AdminLayout";
import { ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";
import { apiFetch } from "../lib/api";
import { formatUsd, PRICING_MODEL_LABELS } from "../lib/format";
import type { Category, Game, ServiceDetail } from "../lib/types";

interface AdminServiceRow {
  id: string;
  slug: string;
  title: string;
  game_id: string;
  game_name: string;
  category_name: string | null;
  pricing_model: string;
  currency: string;
  base_eta_hours: number;
  requires_credentials: boolean;
  is_active: boolean;
}

interface AdminPromoRow {
  id: string;
  code: string;
  discount_percent: string | null;
  discount_flat_cents: number | null;
  min_order_cents: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
}

export function AdminServicesPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"services" | "games" | "categories" | "promos">("services");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newGame, setNewGame] = useState({ slug: "", name: "", description: "" });
  const [newCat, setNewCat] = useState({ game_id: "", slug: "", name: "", sort_order: 10 });
  const [newSrv, setNewSrv] = useState({
    game_id: "",
    category_id: "",
    slug: "",
    title: "",
    short_description: "",
    description: "",
    pricing_model: "fixed_package",
    base_eta_hours: 24,
    requires_credentials: true,
  });
  const [newPromo, setNewPromo] = useState({
    code: "",
    discount_percent: "10",
    discount_flat_cents: "",
    min_order_cents: "1000",
    max_uses: "100",
  });
  const [ruleAmounts, setRuleAmounts] = useState<Record<string, string>>({});

  const { data: games } = useQuery({
    queryKey: ["admin", "games"],
    queryFn: () => apiFetch<Game[]>("/admin/games"),
  });

  const { data: categories } = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => apiFetch<Category[]>("/admin/categories"),
  });

  const { data: services, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "services"],
    queryFn: () => apiFetch<AdminServiceRow[]>("/admin/services"),
  });

  const { data: promos } = useQuery({
    queryKey: ["admin", "promos"],
    queryFn: () => apiFetch<AdminPromoRow[]>("/admin/promo-codes"),
  });

  const { data: serviceDetail, refetch: refetchDetail } = useQuery({
    queryKey: ["catalog", "service", selectedSlug],
    queryFn: () => apiFetch<ServiceDetail>(`/catalog/services/${selectedSlug}`),
    enabled: Boolean(selectedSlug),
  });

  const toggleServiceMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiFetch(`/admin/services/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => {
      setNotice("Статус послуги оновлено.");
      qc.invalidateQueries({ queryKey: ["admin", "services"] });
      qc.invalidateQueries({ queryKey: ["catalog"] });
    },
  });

  const createServiceMutation = useMutation({
    mutationFn: () =>
      apiFetch("/admin/services", {
        method: "POST",
        body: JSON.stringify({
          ...newSrv,
          category_id: newSrv.category_id || null,
          currency: "USD",
        }),
      }),
    onSuccess: () => {
      setNotice("Нову послугу додано до каталогу.");
      setNewSrv({
        game_id: "",
        category_id: "",
        slug: "",
        title: "",
        short_description: "",
        description: "",
        pricing_model: "fixed_package",
        base_eta_hours: 24,
        requires_credentials: true,
      });
      qc.invalidateQueries({ queryKey: ["admin", "services"] });
    },
  });

  const updateRuleMutation = useMutation({
    mutationFn: ({ ruleId, amountCents }: { ruleId: string; amountCents: number }) =>
      apiFetch(`/admin/pricing-rules/${ruleId}`, {
        method: "PATCH",
        body: JSON.stringify({ amount_cents: amountCents }),
      }),
    onSuccess: () => {
      setNotice("Цінове правило оновлено.");
      refetchDetail();
    },
  });

  const createGameMutation = useMutation({
    mutationFn: () =>
      apiFetch("/admin/games", {
        method: "POST",
        body: JSON.stringify({ ...newGame, is_active: true }),
      }),
    onSuccess: () => {
      setNotice("Гру додано.");
      setNewGame({ slug: "", name: "", description: "" });
      qc.invalidateQueries({ queryKey: ["admin", "games"] });
    },
  });

  const toggleGameMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiFetch(`/admin/games/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "games"] }),
  });

  const createCatMutation = useMutation({
    mutationFn: () =>
      apiFetch("/admin/categories", {
        method: "POST",
        body: JSON.stringify({ ...newCat, sort_order: Number(newCat.sort_order) || 0 }),
      }),
    onSuccess: () => {
      setNotice("Категорію створено.");
      setNewCat({ game_id: "", slug: "", name: "", sort_order: 10 });
      qc.invalidateQueries({ queryKey: ["admin", "categories"] });
    },
  });

  const createPromoMutation = useMutation({
    mutationFn: () =>
      apiFetch("/admin/promo-codes", {
        method: "POST",
        body: JSON.stringify({
          code: newPromo.code.trim().toUpperCase(),
          discount_percent: newPromo.discount_percent ? Number(newPromo.discount_percent) : null,
          discount_flat_cents: newPromo.discount_flat_cents
            ? Number(newPromo.discount_flat_cents)
            : null,
          min_order_cents: Number(newPromo.min_order_cents) || 0,
          max_uses: newPromo.max_uses ? Number(newPromo.max_uses) : null,
          is_active: true,
        }),
      }),
    onSuccess: () => {
      setNotice("Промокод створено.");
      setNewPromo({
        code: "",
        discount_percent: "10",
        discount_flat_cents: "",
        min_order_cents: "1000",
        max_uses: "100",
      });
      qc.invalidateQueries({ queryKey: ["admin", "promos"] });
    },
  });

  const togglePromoMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiFetch(`/admin/promo-codes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "promos"] }),
  });

  const filteredCatsForSrv = categories?.filter((c) => c.game_id === newSrv.game_id) ?? [];

  return (
    <AdminLayout
      title="Каталог послуг, ігор та промокодів"
      subtitle="Редагування послуг, правил ціноутворення (у центах USD), категорій і знижок."
    >
      <div className="card-panel flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["services", "Послуги та ціни"],
              ["games", "Ігри"],
              ["categories", "Категорії"],
              ["promos", "Промокоди"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === key
                  ? "bg-amber-500 text-slate-950"
                  : "border border-white/10 bg-elevated text-slate-300 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {notice && <span className="text-xs font-medium text-emerald-300">{notice}</span>}
      </div>

      {isLoading && <LoadingSpinner label="Завантаження каталогу..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {tab === "services" && services && (
        <div className="space-y-6">
          {serviceDetail && (
            <div className="card-panel border-amber-500/40 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Правила ціноутворення: {serviceDetail.title}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Модель: {PRICING_MODEL_LABELS[serviceDetail.pricing_model] ?? serviceDetail.pricing_model}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSlug(null)}
                  className="btn-secondary min-h-[34px] py-1 text-xs"
                >
                  Закрити редактор
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Тип правила</th>
                      <th className="py-2 pr-3">Код опції / значення</th>
                      <th className="py-2 pr-3">Діапазон / юніт</th>
                      <th className="py-2 pr-3">Сума (центи USD)</th>
                      <th className="py-2">Дія</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {serviceDetail.pricing_rules.map((r) => {
                      const val = ruleAmounts[r.id] ?? (r.amount_cents !== null ? String(r.amount_cents) : "");
                      return (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-mono text-slate-200">{r.rule_type}</td>
                          <td className="py-2.5 pr-3 text-slate-300">{r.option_value_code ?? "—"}</td>
                          <td className="py-2.5 pr-3 font-mono text-slate-400">
                            {r.range_from ?? "—"}..{r.range_to ?? "—"} / {r.unit_size}
                          </td>
                          <td className="py-2.5 pr-3">
                            {r.amount_cents !== null ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  value={val}
                                  onChange={(e) =>
                                    setRuleAmounts((p) => ({ ...p, [r.id]: e.target.value }))
                                  }
                                  className="input-field w-28 py-1 font-mono text-xs"
                                />
                                <span className="font-mono text-amber-300">
                                  ({formatUsd(Number(val) || 0)})
                                </span>
                              </div>
                            ) : (
                              <span className="font-mono text-cyan-300">
                                {r.percent_value ? `${r.percent_value}%` : "—"}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5">
                            {r.amount_cents !== null && (
                              <button
                                type="button"
                                disabled={updateRuleMutation.isPending}
                                onClick={() =>
                                  updateRuleMutation.mutate({
                                    ruleId: r.id,
                                    amountCents: Number(val) || 0,
                                  })
                                }
                                className="btn-primary min-h-[32px] py-1 text-xs"
                              >
                                Зберегти
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card-panel overflow-x-auto p-4">
            <h2 className="mb-3 text-base font-bold text-white">
              Усі послуги ({services.length})
            </h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Назва</th>
                  <th className="py-2.5 pr-3">Гра / Категорія</th>
                  <th className="py-2.5 pr-3">Модель ціни</th>
                  <th className="py-2.5 pr-3">Статус</th>
                  <th className="py-2.5">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {services.map((s) => (
                  <tr key={s.id} className="transition hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white">{s.title}</div>
                      <div className="font-mono text-xs text-slate-400">{s.slug}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-300">
                      {s.game_name}
                      {s.category_name ? ` · ${s.category_name}` : ""}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-300">
                      {PRICING_MODEL_LABELS[s.pricing_model] ?? s.pricing_model}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-lg px-2.5 py-0.5 text-xs font-semibold ${
                          s.is_active
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-600/20 text-slate-400"
                        }`}
                      >
                        {s.is_active ? "Активна" : "Прихована"}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSlug(s.slug)}
                          className="btn-secondary min-h-[34px] py-1 text-xs"
                        >
                          Ціни
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleServiceMutation.mutate({
                              id: s.id,
                              is_active: !s.is_active,
                            })
                          }
                          className="btn-secondary min-h-[34px] py-1 text-xs"
                        >
                          {s.is_active ? "Вимкнути" : "Увімкнути"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createServiceMutation.mutate();
            }}
            className="card-panel space-y-4 p-5"
          >
            <h2 className="text-base font-bold text-white">Додати нову послугу</h2>
            {createServiceMutation.isError && (
              <ErrorBanner message={(createServiceMutation.error as Error).message} />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <select
                required
                value={newSrv.game_id}
                onChange={(e) =>
                  setNewSrv((p) => ({ ...p, game_id: e.target.value, category_id: "" }))
                }
                className="input-field text-sm"
              >
                <option value="">Оберіть гру *</option>
                {games?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={newSrv.category_id}
                onChange={(e) => setNewSrv((p) => ({ ...p, category_id: e.target.value }))}
                className="input-field text-sm"
              >
                <option value="">Категорія (необов'язково)</option>
                {filteredCatsForSrv.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Slug (напр. wot-custom-boost)"
                value={newSrv.slug}
                onChange={(e) => setNewSrv((p) => ({ ...p, slug: e.target.value }))}
                className="input-field text-sm"
              />
              <input
                required
                placeholder="Назва послуги"
                value={newSrv.title}
                onChange={(e) => setNewSrv((p) => ({ ...p, title: e.target.value }))}
                className="input-field text-sm"
              />
              <select
                value={newSrv.pricing_model}
                onChange={(e) => setNewSrv((p) => ({ ...p, pricing_model: e.target.value }))}
                className="input-field text-sm"
              >
                {Object.entries(PRICING_MODEL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                placeholder="Базовий час (год)"
                value={newSrv.base_eta_hours}
                onChange={(e) =>
                  setNewSrv((p) => ({ ...p, base_eta_hours: Number(e.target.value) || 24 }))
                }
                className="input-field text-sm"
              />
            </div>
            <input
              required
              placeholder="Короткий опис для картки каталогу"
              value={newSrv.short_description}
              onChange={(e) => setNewSrv((p) => ({ ...p, short_description: e.target.value }))}
              className="input-field text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Повний опис послуги та умов виконання"
              value={newSrv.description}
              onChange={(e) => setNewSrv((p) => ({ ...p, description: e.target.value }))}
              className="input-field text-sm"
            />
            <button
              type="submit"
              disabled={createServiceMutation.isPending}
              className="btn-primary text-sm"
            >
              Створити послугу
            </button>
          </form>
        </div>
      )}

      {tab === "games" && games && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createGameMutation.mutate();
            }}
            className="card-panel grid gap-3 p-5 sm:grid-cols-4"
          >
            <input
              required
              placeholder="slug (напр. stalker-2)"
              value={newGame.slug}
              onChange={(e) => setNewGame((p) => ({ ...p, slug: e.target.value }))}
              className="input-field text-sm"
            />
            <input
              required
              placeholder="Назва гри"
              value={newGame.name}
              onChange={(e) => setNewGame((p) => ({ ...p, name: e.target.value }))}
              className="input-field text-sm"
            />
            <input
              placeholder="Опис"
              value={newGame.description}
              onChange={(e) => setNewGame((p) => ({ ...p, description: e.target.value }))}
              className="input-field text-sm"
            />
            <button type="submit" disabled={createGameMutation.isPending} className="btn-primary">
              Додати гру
            </button>
          </form>

          <div className="card-panel overflow-x-auto p-4">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Гра</th>
                  <th className="py-2 pr-3">Slug</th>
                  <th className="py-2 pr-3">Статус</th>
                  <th className="py-2">Дія</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {games.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2.5 pr-3 font-semibold text-white">{g.name}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-400">{g.slug}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      {g.is_active ? "Активна" : "Вимкнена"}
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          toggleGameMutation.mutate({ id: g.id, is_active: !g.is_active })
                        }
                        className="btn-secondary min-h-[34px] py-1 text-xs"
                      >
                        {g.is_active ? "Вимкнути" : "Увімкнути"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "categories" && categories && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCatMutation.mutate();
            }}
            className="card-panel grid gap-3 p-5 sm:grid-cols-4"
          >
            <select
              required
              value={newCat.game_id}
              onChange={(e) => setNewCat((p) => ({ ...p, game_id: e.target.value }))}
              className="input-field text-sm"
            >
              <option value="">Оберіть гру *</option>
              {games?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="slug категорії"
              value={newCat.slug}
              onChange={(e) => setNewCat((p) => ({ ...p, slug: e.target.value }))}
              className="input-field text-sm"
            />
            <input
              required
              placeholder="Назва категорії"
              value={newCat.name}
              onChange={(e) => setNewCat((p) => ({ ...p, name: e.target.value }))}
              className="input-field text-sm"
            />
            <button type="submit" disabled={createCatMutation.isPending} className="btn-primary">
              Створити категорію
            </button>
          </form>

          <div className="card-panel overflow-x-auto p-4">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Назва</th>
                  <th className="py-2 pr-3">Slug</th>
                  <th className="py-2">Порядок</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-medium text-white">{c.name}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-400">{c.slug}</td>
                    <td className="py-2 font-mono text-xs text-slate-400">{c.sort_order}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "promos" && promos && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPromoMutation.mutate();
            }}
            className="card-panel grid gap-3 p-5 sm:grid-cols-5"
          >
            <input
              required
              placeholder="КОД (напр. SPRING15)"
              value={newPromo.code}
              onChange={(e) => setNewPromo((p) => ({ ...p, code: e.target.value }))}
              className="input-field text-sm uppercase"
            />
            <input
              placeholder="Знижка % (напр. 15)"
              value={newPromo.discount_percent}
              onChange={(e) => setNewPromo((p) => ({ ...p, discount_percent: e.target.value }))}
              className="input-field text-sm"
            />
            <input
              placeholder="Або фікс. центи"
              value={newPromo.discount_flat_cents}
              onChange={(e) =>
                setNewPromo((p) => ({ ...p, discount_flat_cents: e.target.value }))
              }
              className="input-field text-sm"
            />
            <input
              placeholder="Мін. сума (центи)"
              value={newPromo.min_order_cents}
              onChange={(e) => setNewPromo((p) => ({ ...p, min_order_cents: e.target.value }))}
              className="input-field text-sm"
            />
            <button type="submit" disabled={createPromoMutation.isPending} className="btn-primary">
              Додати промокод
            </button>
          </form>

          <div className="card-panel overflow-x-auto p-4">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Код</th>
                  <th className="py-2 pr-3">Знижка</th>
                  <th className="py-2 pr-3">Мін. замовлення</th>
                  <th className="py-2 pr-3">Використано</th>
                  <th className="py-2">Статус</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {promos.map((pr) => (
                  <tr key={pr.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-400">{pr.code}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-200">
                      {pr.discount_percent ? `${pr.discount_percent}%` : formatUsd(pr.discount_flat_cents)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {formatUsd(pr.min_order_cents)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-400">
                      {pr.used_count} / {pr.max_uses ?? "∞"}
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          togglePromoMutation.mutate({ id: pr.id, is_active: !pr.is_active })
                        }
                        className="btn-secondary min-h-[34px] py-1 text-xs"
                      >
                        {pr.is_active ? "Активний (вимкнути)" : "Неактивний (увімкнути)"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
