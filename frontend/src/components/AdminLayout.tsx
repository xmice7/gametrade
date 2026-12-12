import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CreditCard,
  Layers,
  LayoutDashboard,
  ShieldAlert,
  ShoppingBag,
  Users,
} from "lucide-react";

const ADMIN_NAV = [
  { to: "/admin", end: true, label: "Огляд системи", icon: LayoutDashboard },
  { to: "/admin/users", label: "Користувачі (RBAC)", icon: Users },
  { to: "/admin/services", label: "Послуги, ігри та промо", icon: Layers },
  { to: "/admin/orders", label: "Замовлення та бустери", icon: ShoppingBag },
  { to: "/admin/payments", label: "Платежі й відгуки", icon: CreditCard },
  { to: "/admin/reports", label: "Аналітика та аудит", icon: BarChart3 },
];

export function AdminLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Консоль адміністратора
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside className="card-panel h-fit p-2.5">
          <nav aria-label="Навігація адмінпанелі" className="grid gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? "border border-amber-500/30 bg-amber-500/15 text-amber-300 shadow-sm"
                        : "border border-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <section className="min-w-0 space-y-6">{children}</section>
      </div>
    </div>
  );
}
