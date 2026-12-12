export type RoleCode = "guest" | "customer" | "booster" | "administrator";

export type OrderStatus =
  | "awaiting_payment"
  | "paid"
  | "assigned"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "refunded";

export interface UserPublic {
  id: string;
  email: string;
  username: string;
  role: RoleCode;
  badge?: string | null;
  avatar_url?: string | null;
  is_email_verified: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: UserPublic;
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface Category {
  id: string;
  game_id: string;
  slug: string;
  name: string;
  sort_order: number;
}

export interface ServiceOption {
  id: string;
  code: string;
  label: string;
  option_type: "number_range" | "range_pair" | "choice" | "checkbox" | "multi_select";
  group_name: string | null;
  is_required: boolean;
  min_value: number | null;
  max_value: number | null;
  step_value: number | null;
  choices_json: Array<{ code: string; label?: string; price_cents?: number }> | null;
  disabled_by_package: boolean;
  min_base_amount_cents: number | null;
  min_quantity: number | null;
  sort_order: number;
}

export interface ServicePricingRule {
  id: string;
  option_id: string | null;
  rule_type: string;
  option_value_code: string | null;
  range_from: number | null;
  range_to: number | null;
  unit_size: number;
  amount_cents: number | null;
  percent_value: string | null;
  eta_multiplier: string | null;
  priority: number;
}

export interface ServiceOptionRule {
  id: string;
  source_option_id: string;
  target_option_id: string;
  relation_type: "excludes" | "requires" | "disables_when_value";
  condition_json: { values?: string[] } | null;
}

export interface ServiceSummary {
  id: string;
  game_id: string;
  game_slug: string;
  game_name: string;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  slug: string;
  title: string;
  short_description: string;
  pricing_model: string;
  currency: string;
  base_eta_hours: number;
  requires_credentials: boolean;
  seller_id?: string | null;
  seller_username?: string | null;
  seller_badge?: string | null;
  seller_avatar_url?: string | null;
  image_url?: string | null;
  auto_delivery?: boolean;
  stock_quantity?: number | null;
  min_price_cents: number | null;
  avg_rating: number;
  reviews_count: number;
}

export interface LotDetail {
  id: string;
  slug: string;
  game_slug: string;
  game_name: string;
  category_slug: string | null;
  category_name: string | null;
  title: string;
  description: string;
  post_payment_message: string | null;
  image_url: string | null;
  auto_delivery: boolean;
  delivery_items: string[];
  stock_quantity: number | null;
  price_cents: number;
  is_active: boolean;
  orders_count: number;
  created_at: string;
}

export interface FinanceTransaction {
  id: string;
  order_number: string;
  title: string;
  direction: "sale" | "purchase";
  status: string;
  gross_cents: number;
  net_cents: number;
  counterparty: string | null;
  created_at: string;
}

export interface FinancesSummary {
  available_earnings_cents: number;
  escrow_earnings_cents: number;
  total_spent_cents: number;
  completed_sales_count: number;
  active_lots_count: number;
  transactions: FinanceTransaction[];
}

export interface ServiceDetail extends ServiceSummary {
  description: string;
  created_at: string;
  options: ServiceOption[];
  pricing_rules: ServicePricingRule[];
  option_rules: ServiceOptionRule[];
}

export interface PaginatedServices {
  items: ServiceSummary[];
  total: number;
  page: number;
  page_size: number;
}

export interface PriceLineItem {
  code: string;
  label: string;
  rule_type: string;
  amount_cents: number;
}

export interface PriceBreakdown {
  service_id: string;
  service_slug: string;
  service_title: string;
  pricing_model: string;
  currency: string;
  base_price_cents: number;
  quality_delta_cents: number;
  modifiers_total_cents: number;
  discount_cents: number;
  promo_discount_cents: number;
  total_price_cents: number;
  estimated_hours: number;
  promo_code_applied: string | null;
  items: PriceLineItem[];
  normalized_config: Record<string, unknown>;
}

export interface OrderSnapshot {
  service_title: string;
  pricing_model: string;
  selected_options_json: Record<string, unknown>;
  price_breakdown_json: PriceBreakdown;
  base_price_cents: number;
  modifiers_total_cents: number;
  discount_cents: number;
  total_price_cents: number;
  estimated_hours: number;
}

export interface OrderStatusHistory {
  id: string;
  from_status: string | null;
  to_status: string;
  changed_by_user_id: string | null;
  changed_by_username: string | null;
  comment: string | null;
  created_at: string;
}

export interface OrderSummary {
  id: string;
  order_number: string;
  service_id: string;
  service_slug: string | null;
  service_title: string;
  customer_id: string;
  customer_username: string | null;
  booster_id: string | null;
  booster_username: string | null;
  status: OrderStatus;
  total_price_cents: number;
  booster_commission_percent: number;
  booster_earnings_cents: number;
  currency: string;
  progress_percent: number;
  expires_at: string;
  paid_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface OrderDetail extends OrderSummary {
  customer_comment: string | null;
  credentials: {
    game_login?: string;
    game_password?: string;
    server_region?: string;
    notes?: string | null;
  } | null;
  has_credentials_stored: boolean;
  has_review: boolean;
  snapshot: OrderSnapshot | null;
  status_history: OrderStatusHistory[];
}

export interface CheckoutResponse {
  payment_id: string;
  order_id: string;
  provider: string;
  status: string;
  amount_cents: number;
  currency: string;
  checkout_url: string | null;
  provider_session_id: string | null;
  instructions: string | null;
}

export interface Payment {
  id: string;
  order_id: string;
  provider: string;
  provider_session_id: string | null;
  checkout_url: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Refund {
  id: string;
  payment_id: string;
  order_id: string;
  initiated_by_user_id: string;
  provider_refund_id: string | null;
  amount_cents: number;
  currency: string;
  reason: string;
  status: string;
  created_at: string;
}

export interface OrderMessage {
  id: string;
  order_id: string;
  sender_id: string;
  sender_username: string;
  sender_role: string;
  sender_badge?: string | null;
  body: string;
  is_system: boolean;
  created_at: string;
}

export interface MessageThread {
  order_id: string;
  order_number: string;
  service_title: string;
  status: OrderStatus;
  last_message: string | null;
  last_message_at: string;
  counterparty_username?: string | null;
  total_price_cents?: number;
  is_buyer?: boolean;
  has_review?: boolean;
}

export interface AppNotification {
  id: string;
  order_id: string | null;
  event_type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  order_id: string;
  service_id: string;
  customer_id: string;
  customer_username: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  actor_username: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values_json: Record<string, unknown> | null;
  new_values_json: Record<string, unknown> | null;
  ip_address: string | null;
  request_id: string | null;
  created_at: string;
}

export interface ReportSummary {
  gross_revenue_cents: number;
  refunded_cents: number;
  net_revenue_cents: number;
  total_orders: number;
  orders_by_status: Record<string, number>;
  top_services: Array<{
    service_id: string;
    title: string;
    orders_count: number;
    revenue_cents: number;
  }>;
  avg_completion_hours: number;
  active_users: number;
}
