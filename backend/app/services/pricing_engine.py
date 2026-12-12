from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundError, ValidationDomainError
from app.models.catalog import (
    PromoCode,
    Service,
    ServiceOption,
    ServiceOptionRule,
    ServicePricingRule,
)
from app.schemas.pricing import PriceBreakdownOut, PriceCalculateRequest, PriceLineItem

BASE_RULE_TYPES = {
    "per_unit",
    "tiered_unit",
    "range_step",
    "item_price",
    "fixed_package",
    "time_rate",
}

def _round_cents(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def _is_truthy_selection(option: ServiceOption, raw_value: Any) -> bool:
    if raw_value is None:
        return False
    if option.option_type == "checkbox":
        return raw_value is True
    if option.option_type == "multi_select":
        return isinstance(raw_value, list) and len(raw_value) > 0
    if option.option_type == "number_range":
        return isinstance(raw_value, int) and not isinstance(raw_value, bool) and raw_value > 0
    if option.option_type == "range_pair":
        return isinstance(raw_value, dict) and "from" in raw_value and "to" in raw_value
    if option.option_type == "choice":
        return isinstance(raw_value, str) and len(raw_value) > 0
    return False

@dataclass
class ComputedPricing:
    breakdown: PriceBreakdownOut
    promo_code_obj: PromoCode | None

class PricingEngine:

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def calculate(self, req: PriceCalculateRequest) -> ComputedPricing:
        service = await self._load_service(req)
        return await self.calculate_for_service(service, req.configuration, req.promo_code)

    async def _load_service(self, req: PriceCalculateRequest) -> Service:
        if req.service_id is None and not req.service_slug:
            raise ValidationDomainError("Потрібно вказати service_id або service_slug")

        stmt = (
            select(Service)
            .options(
                selectinload(Service.options),
                selectinload(Service.pricing_rules),
                selectinload(Service.option_rules),
            )
            .where(Service.is_active.is_(True))
        )
        if req.service_id is not None:
            stmt = stmt.where(Service.id == req.service_id)
        else:
            stmt = stmt.where(Service.slug == req.service_slug)

        service = await self.db.scalar(stmt)
        if not service:
            raise NotFoundError("Послугу не знайдено або вона неактивна")
        return service

    async def calculate_for_service(
        self,
        service: Service,
        raw_config: dict[str, Any],
        promo_code_str: str | None = None,
    ) -> ComputedPricing:
        options = [o for o in service.options if o.is_active]
        options_by_code = {o.code: o for o in options}
        options_by_id = {o.id: o for o in options}
        rules = sorted((r for r in service.pricing_rules if r.is_active), key=lambda r: r.priority)

        for key in raw_config:
            if key not in options_by_code:
                raise ValidationDomainError(f"Невідома опція конфігурації: '{key}'")

        normalized: dict[str, Any] = {}
        for opt in options:
            if opt.code not in raw_config or raw_config[opt.code] is None:
                if opt.is_required:
                    raise ValidationDomainError(f"Обов'язкова опція '{opt.label}' не заповнена")
                continue

            val = raw_config[opt.code]
            normalized[opt.code] = self._validate_option_value(opt, val)

        disabled_codes = self._collect_disabled_options(
            service.option_rules, options_by_id, options_by_code, rules, normalized
        )
        for d_code in disabled_codes:
            if d_code in normalized and _is_truthy_selection(options_by_code[d_code], normalized[d_code]):
                raise ValidationDomainError(
                    f"Опція '{options_by_code[d_code].label}' недоступна при обраній конфігурації або пакеті"
                )
            normalized.pop(d_code, None)

        for opt_rule in service.option_rules:
            src = options_by_id.get(opt_rule.source_option_id)
            tgt = options_by_id.get(opt_rule.target_option_id)
            if not src or not tgt:
                continue
            src_active = _is_truthy_selection(src, normalized.get(src.code))
            tgt_active = _is_truthy_selection(tgt, normalized.get(tgt.code))

            if opt_rule.relation_type == "excludes" and src_active and tgt_active:
                raise ValidationDomainError(
                    f"Опції '{src.label}' та '{tgt.label}' є взаємовиключними"
                )
            if opt_rule.relation_type == "requires" and src_active and not tgt_active:
                raise ValidationDomainError(
                    f"Опція '{src.label}' вимагає вибору опції '{tgt.label}'"
                )

        base_price_cents, primary_quantity, base_items = self._compute_base_price(
            options_by_code, rules, normalized
        )
        if base_price_cents <= 0:
            raise ValidationDomainError("Потрібно обрати параметри послуги для розрахунку вартості")

        for code, val in normalized.items():
            opt = options_by_code[code]
            if not _is_truthy_selection(opt, val):
                continue
            if opt.min_base_amount_cents is not None and base_price_cents < opt.min_base_amount_cents:
                min_usd = Decimal(opt.min_base_amount_cents) / Decimal(100)
                raise ValidationDomainError(
                    f"Опція '{opt.label}' доступна лише при базовому замовленні від ${min_usd:.2f}"
                )
            if opt.min_quantity is not None and primary_quantity < opt.min_quantity:
                raise ValidationDomainError(
                    f"Опція '{opt.label}' доступна лише при обсязі від {opt.min_quantity}"
                )

        quality_delta_cents = 0
        unit_flat_addons_cents = 0
        percent_addons_cents = 0
        discount_cents = 0
        modifier_items: list[PriceLineItem] = []
        eta_multiplier = Decimal("1.0")

        for rule in rules:
            if rule.rule_type != "quality_multiplier":
                continue
            if self._rule_matches(rule, options_by_id, normalized):
                pct = rule.percent_value or Decimal("0")
                delta = _round_cents(Decimal(base_price_cents) * pct / Decimal(100))
                quality_delta_cents += delta
                if delta != 0:
                    opt_label = options_by_id[rule.option_id].label if rule.option_id else "Якість"
                    modifier_items.append(
                        PriceLineItem(
                            code=f"{options_by_id[rule.option_id].code if rule.option_id else 'quality'}:{rule.option_value_code or ''}",
                            label=f"{opt_label} (+{pct.normalize()}%)",
                            rule_type=rule.rule_type,
                            amount_cents=delta,
                        )
                    )
                if rule.eta_multiplier is not None:
                    eta_multiplier *= rule.eta_multiplier

        adjusted_base_cents = base_price_cents + quality_delta_cents

        for rule in rules:
            if rule.rule_type not in {"unit_addon", "flat_add"}:
                continue
            if not self._rule_matches(rule, options_by_id, normalized):
                continue
            opt = options_by_id.get(rule.option_id) if rule.option_id else None
            if rule.rule_type == "flat_add":
                amt = int(rule.amount_cents or 0)
            else:
                qty = int(normalized.get(opt.code, 0)) if opt else 0
                if qty <= 0:
                    continue
                amt = _round_cents(Decimal(qty) / Decimal(rule.unit_size) * Decimal(rule.amount_cents or 0))
            unit_flat_addons_cents += amt
            if amt != 0:
                modifier_items.append(
                    PriceLineItem(
                        code=opt.code if opt else "addon",
                        label=opt.label if opt else "Додаткова опція",
                        rule_type=rule.rule_type,
                        amount_cents=amt,
                    )
                )
            if rule.eta_multiplier is not None:
                eta_multiplier *= rule.eta_multiplier

        for rule in rules:
            if rule.rule_type != "percent_add":
                continue
            if not self._rule_matches(rule, options_by_id, normalized):
                continue
            pct = rule.percent_value or Decimal("0")
            amt = _round_cents(Decimal(adjusted_base_cents) * pct / Decimal(100))
            percent_addons_cents += amt
            opt = options_by_id.get(rule.option_id) if rule.option_id else None
            modifier_items.append(
                PriceLineItem(
                    code=opt.code if opt else "percent_add",
                    label=f"{opt.label if opt else 'Надбавка'} (+{pct.normalize()}%)",
                    rule_type=rule.rule_type,
                    amount_cents=amt,
                )
            )
            if rule.eta_multiplier is not None:
                eta_multiplier *= rule.eta_multiplier

        subtotal_before_discount = adjusted_base_cents + unit_flat_addons_cents + percent_addons_cents
        for rule in rules:
            if rule.rule_type not in {"discount_percent", "discount_flat"}:
                continue
            if not self._rule_matches(rule, options_by_id, normalized):
                continue
            opt = options_by_id.get(rule.option_id) if rule.option_id else None
            if rule.rule_type == "discount_flat":
                d_amt = int(rule.amount_cents or 0)
            else:
                pct = rule.percent_value or Decimal("0")
                d_amt = _round_cents(Decimal(subtotal_before_discount) * pct / Decimal(100))
            discount_cents += d_amt
            if d_amt > 0:
                modifier_items.append(
                    PriceLineItem(
                        code=opt.code if opt else "discount",
                        label=f"{opt.label if opt else 'Знижка'}",
                        rule_type=rule.rule_type,
                        amount_cents=-d_amt,
                    )
                )

        promo_obj: PromoCode | None = None
        promo_discount_cents = 0
        after_option_discount = max(0, subtotal_before_discount - discount_cents)
        if promo_code_str and promo_code_str.strip():
            promo_obj, promo_discount_cents = await self._apply_promo_code(
                promo_code_str.strip().upper(), after_option_discount
            )
            if promo_discount_cents > 0:
                modifier_items.append(
                    PriceLineItem(
                        code=f"promo:{promo_obj.code}",
                        label=f"Промокод {promo_obj.code}",
                        rule_type="promo_code",
                        amount_cents=-promo_discount_cents,
                    )
                )

        total_price_cents = max(0, after_option_discount - promo_discount_cents)
        modifiers_total_cents = unit_flat_addons_cents + percent_addons_cents
        estimated_hours = max(1, _round_cents(Decimal(service.base_eta_hours) * eta_multiplier))

        breakdown = PriceBreakdownOut(
            service_id=service.id,
            service_slug=service.slug,
            service_title=service.title,
            pricing_model=service.pricing_model,
            currency=service.currency,
            base_price_cents=base_price_cents,
            quality_delta_cents=quality_delta_cents,
            modifiers_total_cents=modifiers_total_cents,
            discount_cents=discount_cents,
            promo_discount_cents=promo_discount_cents,
            total_price_cents=total_price_cents,
            estimated_hours=estimated_hours,
            promo_code_applied=promo_obj.code if promo_obj else None,
            items=[*base_items, *modifier_items],
            normalized_config=normalized,
        )
        return ComputedPricing(breakdown=breakdown, promo_code_obj=promo_obj)

    def _validate_option_value(self, opt: ServiceOption, val: Any) -> Any:
        if opt.option_type == "number_range":
            if isinstance(val, bool) or not isinstance(val, int):
                raise ValidationDomainError(f"Поле '{opt.label}' має бути цілим числом")
            if opt.min_value is not None and val < opt.min_value:
                raise ValidationDomainError(f"Значення '{opt.label}' не може бути меншим за {opt.min_value}")
            if opt.max_value is not None and val > opt.max_value:
                raise ValidationDomainError(f"Значення '{opt.label}' не може перевищувати {opt.max_value}")
            if opt.step_value and opt.min_value is not None:
                if (val - opt.min_value) % opt.step_value != 0:
                    raise ValidationDomainError(
                        f"Значення '{opt.label}' має бути кратним кроку {opt.step_value}"
                    )
            return val

        if opt.option_type == "range_pair":
            if not isinstance(val, dict) or "from" not in val or "to" not in val:
                raise ValidationDomainError(f"Поле '{opt.label}' має містити 'from' та 'to'")
            start, end = val["from"], val["to"]
            if isinstance(start, bool) or isinstance(end, bool) or not isinstance(start, int) or not isinstance(end, int):
                raise ValidationDomainError(f"Діапазон '{opt.label}' має містити цілі числа")
            if start >= end:
                raise ValidationDomainError(f"Для '{opt.label}' початкове значення має бути меншим за цільове")
            if opt.min_value is not None and start < opt.min_value:
                raise ValidationDomainError(f"Початок '{opt.label}' менший за мінімум {opt.min_value}")
            if opt.max_value is not None and end > opt.max_value:
                raise ValidationDomainError(f"Кінець '{opt.label}' перевищує максимум {opt.max_value}")
            if opt.step_value:
                base = opt.min_value or 0
                if (start - base) % opt.step_value != 0 or (end - base) % opt.step_value != 0:
                    raise ValidationDomainError(f"Межі '{opt.label}' мають відповідати кроку {opt.step_value}")
            return {"from": start, "to": end}

        if opt.option_type == "choice":
            if not isinstance(val, str):
                raise ValidationDomainError(f"Поле '{opt.label}' має бути рядком вибору")
            allowed = self._allowed_choice_codes(opt)
            if allowed and val not in allowed:
                raise ValidationDomainError(f"Недопустимий варіант '{val}' для опції '{opt.label}'")
            return val

        if opt.option_type == "checkbox":
            if not isinstance(val, bool):
                raise ValidationDomainError(f"Поле '{opt.label}' має бути логічним значенням")
            return val

        if opt.option_type == "multi_select":
            if not isinstance(val, list) or not all(isinstance(x, str) for x in val):
                raise ValidationDomainError(f"Поле '{opt.label}' має бути списком обраних кодів")
            allowed = self._allowed_choice_codes(opt)
            deduped = list(dict.fromkeys(val))
            for item in deduped:
                if allowed and item not in allowed:
                    raise ValidationDomainError(f"Недопустимий елемент '{item}' у '{opt.label}'")
            return deduped

        raise ValidationDomainError(f"Непідтримуваний тип опції: {opt.option_type}")

    @staticmethod
    def _allowed_choice_codes(opt: ServiceOption) -> set[str]:
        if isinstance(opt.choices_json, list):
            return {str(item["code"]) for item in opt.choices_json if isinstance(item, dict) and "code" in item}
        return set()

    def _collect_disabled_options(
        self,
        option_rules: list[ServiceOptionRule],
        options_by_id: dict[Any, ServiceOption],
        options_by_code: dict[str, ServiceOption],
        pricing_rules: list[ServicePricingRule],
        normalized: dict[str, Any],
    ) -> set[str]:
        disabled: set[str] = set()
        for opt_rule in option_rules:
            if opt_rule.relation_type != "disables_when_value":
                continue
            src = options_by_id.get(opt_rule.source_option_id)
            tgt = options_by_id.get(opt_rule.target_option_id)
            if not src or not tgt:
                continue
            src_val = normalized.get(src.code)
            cond_vals = (opt_rule.condition_json or {}).get("values", [])
            if src_val in cond_vals:
                disabled.add(tgt.code)

        package_selected = any(
            r.rule_type == "fixed_package" and self._rule_matches(r, options_by_id, normalized)
            for r in pricing_rules
        )
        if package_selected:
            for code, opt in options_by_code.items():
                if opt.disabled_by_package:
                    disabled.add(code)

        return disabled

    @staticmethod
    def _rule_matches(
        rule: ServicePricingRule,
        options_by_id: dict[Any, ServiceOption],
        normalized: dict[str, Any],
    ) -> bool:
        if rule.option_id is None:
            return True
        opt = options_by_id.get(rule.option_id)
        if not opt:
            return False
        val = normalized.get(opt.code)
        if opt.option_type == "checkbox":
            return val is True
        if opt.option_type == "choice":
            return val == rule.option_value_code
        if opt.option_type == "multi_select":
            return isinstance(val, list) and rule.option_value_code in val
        if opt.option_type in {"number_range", "range_pair"}:
            return val is not None
        return False

    def _compute_base_price(
        self,
        options_by_code: dict[str, ServiceOption],
        rules: list[ServicePricingRule],
        normalized: dict[str, Any],
    ) -> tuple[int, int, list[PriceLineItem]]:
        base_cents = 0
        primary_qty = 0
        items: list[PriceLineItem] = []

        options_by_id = {o.id: o for o in options_by_code.values()}

        for rule in rules:
            if rule.rule_type == "fixed_package" and self._rule_matches(rule, options_by_id, normalized):
                amt = int(rule.amount_cents or 0)
                base_cents += amt
                primary_qty = max(primary_qty, 1)
                opt = options_by_id.get(rule.option_id) if rule.option_id else None
                items.append(
                    PriceLineItem(
                        code=f"{opt.code if opt else 'package'}:{rule.option_value_code or ''}",
                        label=f"Пакет ({rule.option_value_code or (opt.label if opt else 'Фіксований')})",
                        rule_type="fixed_package",
                        amount_cents=amt,
                    )
                )
                return base_cents, primary_qty, items

        for rule in rules:
            if rule.rule_type not in {"per_unit", "time_rate"}:
                continue
            opt = options_by_id.get(rule.option_id) if rule.option_id else None
            if not opt or opt.code not in normalized:
                continue
            qty = normalized[opt.code]
            if not isinstance(qty, int) or qty <= 0:
                continue
            amt = _round_cents(Decimal(qty) / Decimal(rule.unit_size) * Decimal(rule.amount_cents or 0))
            base_cents += amt
            primary_qty += qty
            items.append(
                PriceLineItem(
                    code=opt.code,
                    label=f"{opt.label} ({qty})",
                    rule_type=rule.rule_type,
                    amount_cents=amt,
                )
            )

        range_rules_by_opt: dict[Any, list[ServicePricingRule]] = {}
        for rule in rules:
            if rule.rule_type in {"range_step", "tiered_unit"} and rule.option_id is not None:
                range_rules_by_opt.setdefault(rule.option_id, []).append(rule)

        for opt_id, r_list in range_rules_by_opt.items():
            opt = options_by_id.get(opt_id)
            if not opt or opt.code not in normalized:
                continue
            pair = normalized[opt.code]
            start, end = pair["from"], pair["to"]
            range_amt = 0
            for rule in r_list:
                if rule.range_from is None or rule.range_to is None:
                    continue
                overlap_start = max(start, rule.range_from)
                overlap_end = min(end, rule.range_to)
                if overlap_start < overlap_end:
                    span = overlap_end - overlap_start
                    range_amt += _round_cents(
                        Decimal(span) / Decimal(rule.unit_size) * Decimal(rule.amount_cents or 0)
                    )
            base_cents += range_amt
            primary_qty += end - start
            items.append(
                PriceLineItem(
                    code=opt.code,
                    label=f"{opt.label}: {start} -> {end}",
                    rule_type=r_list[0].rule_type,
                    amount_cents=range_amt,
                )
            )

        for rule in rules:
            if rule.rule_type != "item_price" or rule.option_id is None:
                continue
            opt = options_by_id.get(rule.option_id)
            if not opt or opt.code not in normalized:
                continue
            selected = normalized[opt.code]
            if isinstance(selected, list) and rule.option_value_code in selected:
                amt = int(rule.amount_cents or 0)
                base_cents += amt
                primary_qty += 1
                items.append(
                    PriceLineItem(
                        code=f"{opt.code}:{rule.option_value_code}",
                        label=f"{opt.label}: {rule.option_value_code}",
                        rule_type="item_price",
                        amount_cents=amt,
                    )
                )

        return base_cents, primary_qty, items

    async def _apply_promo_code(self, code: str, current_total_cents: int) -> tuple[PromoCode, int]:
        promo = await self.db.scalar(select(PromoCode).where(PromoCode.code == code))
        now = datetime.now(timezone.utc)
        if not promo or not promo.is_active:
            raise ValidationDomainError("Промокод не знайдено або він неактивний")
        if promo.expires_at is not None and promo.expires_at <= now:
            raise ValidationDomainError("Термін дії промокоду минув")
        if promo.max_uses is not None and promo.used_count >= promo.max_uses:
            raise ValidationDomainError("Ліміт використань промокоду вичерпано")
        if current_total_cents < promo.min_order_cents:
            min_usd = Decimal(promo.min_order_cents) / Decimal(100)
            raise ValidationDomainError(
                f"Промокод '{promo.code}' діє для замовлень від ${min_usd:.2f}"
            )

        discount = 0
        if promo.discount_percent is not None:
            discount += _round_cents(Decimal(current_total_cents) * promo.discount_percent / Decimal(100))
        if promo.discount_flat_cents is not None:
            discount += int(promo.discount_flat_cents)
        discount = min(current_total_cents, max(0, discount))
        return promo, discount
