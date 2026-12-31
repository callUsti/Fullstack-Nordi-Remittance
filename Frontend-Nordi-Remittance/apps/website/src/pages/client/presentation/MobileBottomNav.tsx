import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { LayoutDashboard, Wallet, Send, CreditCard, Menu } from "lucide-react";

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (prefix: string) =>
    location.pathname === prefix || location.pathname.startsWith(`${prefix}/`);

  const navItems = [
    {
      label: "Home",
      icon: LayoutDashboard,
      route: "/customer/dashboard",
      active: isActive("/customer/dashboard"),
    },
    {
      label: "Accounts",
      icon: Wallet,
      route: "/customer/accounts",
      active: isActive("/customer/accounts"),
    },
    {
      label: "Send",
      icon: Send,
      route: "/customer/send/domestic",
      active: isActive("/customer/send"),
      primary: true,
    },
    {
      label: "Cards",
      icon: CreditCard,
      route: "/customer/cards/overview",
      active: isActive("/customer/cards"),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200/70 bg-white/95 backdrop-blur-xl dark:border-gray-800/80 dark:bg-gray-900/95 lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex h-[58px] max-w-lg items-center justify-around px-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.primary) {
            return (
              <motion.button
                key={item.label}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => navigate(item.route)}
                className="-mt-3.5 flex h-11 min-w-[52px] flex-col items-center justify-center rounded-2xl bg-blue-600 px-3 text-white shadow-md shadow-blue-600/25 ring-2 ring-white dark:ring-gray-900"
              >
                <Icon size={17} strokeWidth={2.2} />
                <span className="mt-0.5 text-[9.5px] font-semibold leading-none tracking-tight">{item.label}</span>
              </motion.button>
            );
          }

          return (
            <motion.button
              key={item.label}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate(item.route)}
              className={`relative flex min-h-[42px] min-w-[52px] flex-col items-center justify-center rounded-xl px-2 py-1 transition-colors ${
                item.active
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {item.active && (
                <span className="absolute top-0.5 h-0.5 w-5 rounded-full bg-blue-600 dark:bg-blue-400" />
              )}
              <Icon size={18} strokeWidth={item.active ? 2.3 : 1.85} />
              <span className={`mt-0.5 text-[10px] leading-none ${item.active ? "font-semibold" : "font-medium"}`}>
                {item.label}
              </span>
            </motion.button>
          );
        })}

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={onOpenMenu}
          className="flex min-h-[42px] min-w-[52px] flex-col items-center justify-center rounded-xl px-2 py-1 text-gray-500 transition-colors hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <Menu size={18} strokeWidth={1.85} />
          <span className="mt-0.5 text-[10px] font-medium leading-none">More</span>
        </motion.button>
      </div>
    </nav>
  );
};

export default MobileBottomNav;

