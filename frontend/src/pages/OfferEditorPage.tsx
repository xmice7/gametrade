import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Trash2, X, Zap } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import {
  CURRENCY_META,
  convertInputToUsdCents,
  convertUsdCentsToInputValue,
} from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { Category, Game, LotDetail } from "../lib/types";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Не вдалося прочитати зображення"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Непідтримуваний формат зображення"));
      img.onload = () => {
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function OfferEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currency, t } = usePreferences();

  const initialGame = searchParams.get("game") || "valorant";
  const initialCategory = searchParams.get("category") || "";

  const [gameSlug, setGameSlug] = useState(initialGame);
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [postPaymentMessage, setPostPaymentMessage] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [autoDelivery, setAutoDelivery] = useState(false);
  const [itemsText, setItemsText] = useState("");
  const [stockQuantity, setStockQuantity] = useState(1);
  const [priceInput, setPriceInput] = useState("199");
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: games = [] } = useQuery({
    queryKey: ["games"],
    queryFn: () => apiFetch<Game[]>("/catalog/games"),
  });

  const { data: existingLot, isLoading: lotLoading } = useQuery({
    queryKey: ["lot-edit", id],
    queryFn: () => apiFetch<LotDetail>(`/lots/${id}`),
    enabled: isEdit,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories", gameSlug],
    queryFn: () =>
      apiFetch<Category[]>(
        gameSlug ? `/catalog/categories?game_slug=${encodeURIComponent(gameSlug)}` : "/catalog/categories"
      ),
    enabled: Boolean(gameSlug),
  });

  useEffect(() => {
    if (!existingLot) return;
    setGameSlug(existingLot.game_slug);
    setCategorySlug(existingLot.category_slug || "");
    setTitle(existingLot.title);
    setDescription(existingLot.description === existingLot.title ? "" : existingLot.description);
    setPostPaymentMessage(existingLot.post_payment_message || "");
    setImageUrl(existingLot.image_url || null);
    setAutoDelivery(existingLot.auto_delivery);
    setItemsText((existingLot.delivery_items || []).join("\n"));
    setStockQuantity(existingLot.stock_quantity ?? 1);
    setPriceInput(String(convertUsdCentsToInputValue(existingLot.price_cents, currency)));
    setIsActive(existingLot.is_active);
  }, [existingLot, currency]);

  useEffect(() => {
    if (!isEdit && categories.length > 0 && !categorySlug) {
      setCategorySlug(categories[0].slug);
    }
  }, [categories, categorySlug, isEdit]);

  const parsedItems = itemsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const saveMutation = useMutation({
    mutationFn: () => {
      const numPrice = Number(priceInput);
      const priceCents = convertInputToUsdCents(numPrice, currency);
      if (priceCents < 10) {
        throw new Error(t("Вкажіть коректну ціну за 1 шт.", "Please enter a valid unit price"));
      }
      if (autoDelivery && parsedItems.length === 0) {
        throw new Error(
          t(
            "Додайте хоча б один товар у список для автоматичної видачі",
            "Add at least one item line for auto-delivery"
          )
        );
      }

      if (isEdit) {
        return apiFetch<LotDetail>(`/lots/${id}`, {
          method: "PATCH",
          body: JSON.stringify({
            category_slug: categorySlug || null,
            title,
            description,
            post_payment_message: postPaymentMessage || null,
            image_url: imageUrl || "",
            auto_delivery: autoDelivery,
            delivery_items: autoDelivery ? parsedItems : [],
            stock_quantity: autoDelivery ? parsedItems.length : Number(stockQuantity),
            price_cents: priceCents,
            is_active: isActive,
          }),
        });
      }

      return apiFetch<LotDetail>("/lots", {
        method: "POST",
        body: JSON.stringify({
          game_slug: gameSlug,
          category_slug: categorySlug || null,
          title,
          description,
          post_payment_message: postPaymentMessage || null,
          image_url: imageUrl,
          auto_delivery: autoDelivery,
          delivery_items: autoDelivery ? parsedItems : [],
          stock_quantity: autoDelivery ? parsedItems.length : Number(stockQuantity),
          price_cents: priceCents,
          is_active: isActive,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-lots"] });
      queryClient.invalidateQueries({ queryKey: ["services"] });
      navigate("/sales");
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Помилка збереження"),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/lots/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-lots"] });
      queryClient.invalidateQueries({ queryKey: ["services"] });
      navigate("/sales");
    },
  });

  const onFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setImageUrl(dataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Помилка зображення");
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    saveMutation.mutate();
  };

  if (isEdit && lotLoading) return <LoadingSpinner />;

  return (
    <AnimatedPage className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn-ghost -ml-2 text-xs text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("Назад", "Back")}
        </button>

        {isEdit && (
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
            className="btn-danger min-h-[36px] px-4 py-1.5 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("Видалити пропозицію", "Delete offer")}
          </button>
        )}
      </div>

      <form onSubmit={onSubmit} className="card-gamer space-y-5 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            {isEdit
              ? t("Редагування пропозиції", "Edit offer")
              : t("Додавання пропозиції", "Add new offer")}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Розмістіть акаунт, ігрову валюту, поінти, скіни або послугу в загальному каталозі GameTrade",
              "List an account, in-game currency, points, skins, or service on GameTrade"
            )}
          </p>
        </div>

        {formError && <ErrorBanner message={formError} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("Гра", "Game")}
            </label>
            <select
              value={gameSlug}
              disabled={isEdit}
              onChange={(e) => {
                setGameSlug(e.target.value);
                setCategorySlug("");
              }}
              className="input-field"
            >
              {games.map((g) => (
                <option key={g.id} value={g.slug}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("Розділ (Категорія)", "Category")}
            </label>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="input-field"
            >
              {categories.length === 0 ? (
                <option value="">{t("Загальний розділ", "General")}</option>
              ) : (
                categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t("Короткий опис", "Short title")}
          </label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(
              "Наприклад: 1000 Valorant Points (EU/TR) або Акаунт Immortal 2 + скіни",
              "E.g. 1000 Valorant Points (EU) or Immortal 2 Account"
            )}
            className="input-field"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {t("Відображається прямо в каталозі пропозицій", "Shown directly in the catalog list")}
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t("Детальний опис", "Detailed description")}
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              "Сервер, регіон, спосіб передачі, скріни чи умови...",
              "Server, region, delivery method, terms..."
            )}
            className="input-field"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {t("Можна не заповнювати", "Optional")}
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t("Повідомлення покупцю після оплати", "Message to buyer after payment")}
          </label>
          <textarea
            rows={3}
            value={postPaymentMessage}
            onChange={(e) => setPostPaymentMessage(e.target.value)}
            placeholder={t(
              "Інструкція з активації або запрошення в чат після оплати...",
              "Activation instructions or next steps sent after checkout..."
            )}
            className="input-field"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {t(
              "Можна не заповнювати. Буде автоматично надіслано в чат кожному покупцю",
              "Optional. Sent automatically in order chat to every buyer"
            )}
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t("Зображення", "Cover image")}
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/60 text-amber-400 transition hover:border-amber-400/60 hover:bg-black/80">
              <Camera className="h-6 w-6" />
              <span className="mt-1 text-[10px] text-slate-400">{t("Фото", "Photo")}</span>
              <input type="file" accept="image/*" onChange={onFilePick} className="hidden" />
            </label>

            {imageUrl && (
              <div className="relative h-20 w-36 overflow-hidden rounded-xl border border-white/15">
                <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  aria-label="Прибрати фото"
                  className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/80 text-white hover:bg-rose-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 border-t border-white/10 pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-white">
            <input
              type="checkbox"
              checked={autoDelivery}
              onChange={(e) => setAutoDelivery(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-black text-amber-500"
            />
            <Zap className="h-4 w-4 text-amber-400" />
            <span>{t("Автоматична видача", "Auto-delivery")}</span>
          </label>

          {autoDelivery ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t("Товари", "Items to auto-deliver")}
                </label>
                <span className="font-mono text-xs font-semibold text-amber-400">
                  {parsedItems.length} {t("шт. у наявності", "in stock")}
                </span>
              </div>
              <textarea
                rows={5}
                value={itemsText}
                onChange={(e) => setItemsText(e.target.value)}
                placeholder={"Товар 1 (наприклад: VP-CODE-1111-AAAA)\nТовар 2\nТовар 3"}
                className="input-field font-mono text-xs"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {t(
                  "Один рядок - один товар. Видаються зверху донизу, видані автоматично видаляються. Використовуйте \\n для перенесення всередині товару.",
                  "One line per item. Delivered top-to-bottom and removed automatically."
                )}
              </p>
            </div>
          ) : (
            <div className="max-w-[200px]">
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t("Наявність", "Stock quantity")}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(Number(e.target.value))}
                  className="input-field pr-12 font-mono"
                />
                <span className="pointer-events-none absolute right-3.5 top-2.5 text-xs text-slate-400">
                  {t("шт.", "pcs")}
                </span>
              </div>
            </div>
          )}

          <div className="max-w-[240px]">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("Ціна за 1 шт.", "Price per item")}
            </label>
            <div className="relative">
              <input
                type="number"
                step={currency === "UAH" ? "1" : "0.01"}
                min={currency === "UAH" ? "5" : "0.10"}
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="input-field pr-12 font-mono"
              />
              <span className="pointer-events-none absolute right-3.5 top-2.5 font-mono text-sm font-bold text-amber-400">
                {CURRENCY_META[currency].symbol}
              </span>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-black text-amber-500"
            />
            <span>{t("Активне (відображати в каталозі)", "Active (visible in catalog)")}</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="btn-primary w-full py-3.5 text-base"
        >
          {saveMutation.isPending ? t("Збереження...", "Saving...") : t("Зберегти", "Save")}
        </button>
      </form>
    </AnimatedPage>
  );
}
