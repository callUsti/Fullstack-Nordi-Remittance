/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { useLogout } from "../client-usecase/useauth-client-usecase";
import { useAuth } from "@store/auth.store";
import { useClientProfile } from "../client-usecase/useprofile-client-usecase";
import { useClientUnreadCount } from "../client-usecase/usenotification-client-usecase";
import {
  LayoutDashboard,
  Wallet,
  Repeat,
  Users,
  Send,
  CreditCard,
  Briefcase,
  LineChart,
  PiggyBank,
  Receipt,
  HelpCircle,
  Shield,
  LogOut,
  ChevronDown,
  Bell,
  Gift,
  Globe,
  Zap,
  QrCode,
  Smartphone,
  Settings,
  MessageSquare,
  Heart,
  AlertTriangle,
  BanknoteIcon,
  X,
} from "lucide-react";

const menuItems = [
  {
    title: "Dashboard",
    icon: <LayoutDashboard size={20} />,
    route: "/customer/dashboard",
  },
  {
    title: "My Accounts",
    icon: <Wallet size={20} />,
    route: "/customer/accounts",
    children: [
      { title: "All Accounts", route: "/customer/accounts" },
      { title: "Savings Account", route: "/customer/accounts/savings" },
      { title: "Current Account", route: "/customer/accounts/current" },
      { title: "Fixed Deposits", route: "/customer/accounts/fixed-deposits" },
      { title: "Account Statements", route: "/customer/accounts/statements" },
      { title: "Account Limits", route: "/customer/accounts/limits" },
      { title: "Applications", route: "/customer/accounts/applications" },
    ],
  },
  {
    title: "Transactions",
    icon: <Repeat size={20} />,
    route: "/customer/transactions",
    children: [
      { title: "Recent Activity", route: "/customer/transactions/recent" },
      { title: "Scheduled Transfers", route: "/customer/transactions/scheduled" },
      { title: "Transaction History", route: "/customer/transactions/history" },
      { title: "Download Statement", route: "/customer/transactions/download" },
    ],
  },
  {
    title: "Send Money",
    icon: <Send size={20} />,
    route: "/customer/send",
    children: [
      { title: "Domestic Transfer", route: "/customer/send/domestic" },
      { title: "International Wire", route: "/customer/send/international" },
      { title: "Quick Transfer", route: "/customer/send/quick" },
      { title: "Instant Payment", route: "/customer/send/instant" },
    ],
  },
  {
    title: "Beneficiaries",
    icon: <Users size={20} />,
    route: "/customer/beneficiaries",
    children: [
      { title: "All Beneficiaries", route: "/customer/beneficiaries/all" },
      { title: "Add New", route: "/customer/beneficiaries/add" },
      { title: "Manage Categories", route: "/customer/beneficiaries/categories" },
      { title: "Recent Recipients", route: "/customer/beneficiaries/recent" },
    ],
  },
  {
    title: "Cards",
    icon: <CreditCard size={20} />,
    route: "/customer/cards",
    children: [
      { title: "My Cards", route: "/customer/cards/overview" },
      { title: "Card Transactions", route: "/customer/cards/transactions" },
      { title: "Apply for New Card", route: "/customer/cards/apply" },
      { title: "Card Security", route: "/customer/cards/security" },
      { title: "Virtual Cards", route: "/customer/cards/virtual" },
    ],
  },
  {
    title: "Loans & Credit",
    icon: <Briefcase size={20} />,
    route: "/customer/loans",
    children: [
      { title: "My Loans", route: "/customer/loans/overview" },
      { title: "Apply for Loan", route: "/customer/loans/apply" },
      { title: "Loan Calculator", route: "/customer/loans/calculator" },
      { title: "Credit Score", route: "/customer/loans/credit-score" },
    ],
  },
  {
    title: "Investments",
    icon: <LineChart size={20} />,
    route: "/customer/investments",
    children: [
      { title: "Portfolio Overview", route: "/customer/investments/overview" },
      { title: "Mutual Funds", route: "/customer/investments/mutual-funds" },
      { title: "Stocks & ETFs", route: "/customer/investments/stocks" },
      { title: "Fixed Income", route: "/customer/investments/fixed-income" },
      { title: "Market Insights", route: "/customer/investments/insights" },
    ],
  },
  {
    title: "Savings Goals",
    icon: <PiggyBank size={20} />,
    route: "/customer/savings",
    children: [
      { title: "My Goals", route: "/customer/savings/goals" },
      { title: "Create New Goal", route: "/customer/savings/create" },
      { title: "Auto-Save Rules", route: "/customer/savings/auto-save" },
      { title: "Savings Analytics", route: "/customer/savings/analytics" },
    ],
  },
  {
    title: "Bill Payments",
    icon: <Receipt size={20} />,
    route: "/customer/bills",
    children: [
      { title: "Pay Bills", route: "/customer/bills/pay" },
      { title: "Scheduled Payments", route: "/customer/bills/scheduled" },
      { title: "Utilities & Services", route: "/customer/bills/utilities" },
      { title: "Autopay Setup", route: "/customer/bills/autopay" },
    ],
  },
  {
    title: "Foreign Exchange",
    icon: <Globe size={20} />,
    route: "/customer/forex",
    children: [
      { title: "Currency Exchange", route: "/customer/forex/exchange" },
      { title: "Live Rates", route: "/customer/forex/rates" },
      { title: "Currency Alerts", route: "/customer/forex/alerts" },
      { title: "Exchange History", route: "/customer/forex/history" },
    ],
  },
  {
    title: "Mobile Banking",
    icon: <Smartphone size={20} />,
    route: "/customer/mobile",
    children: [
      { title: "Mobile App", route: "/customer/mobile/app" },
      { title: "Device Management", route: "/customer/mobile/devices" },
      { title: "QR Payments", route: "/customer/mobile/qr" },
      { title: "Push Notifications", route: "/customer/mobile/notifications" },
    ],
  },
  {
    title: "Rewards & Offers",
    icon: <Gift size={20} />,
    route: "/customer/rewards",
    children: [
      { title: "My Rewards", route: "/customer/rewards/overview" },
      { title: "Redeem Points", route: "/customer/rewards/redeem" },
      { title: "Special Offers", route: "/customer/rewards/offers" },
      { title: "Partner Discounts", route: "/customer/rewards/partners" },
    ],
  },
  {
    title: "Support",
    icon: <HelpCircle size={20} />,
    route: "/customer/support",
    children: [
      { title: "Contact Us", route: "/customer/support/contact" },
      { title: "Live Chat", route: "/customer/support/chat" },
      { title: "Messages", route: "/customer/messages" },
      { title: "FAQs", route: "/customer/support/faqs" },
      { title: "Schedule Appointment", route: "/customer/support/appointment" },
    ],
  },
  {
    title: "Security Center",
    icon: <Shield size={20} />,
    route: "/customer/security",
    children: [
      { title: "Security Settings", route: "/customer/security/settings" },
      { title: "Two-Factor Auth", route: "/customer/security/2fa" },
      { title: "Biometric Access", route: "/customer/security/biometric" },
      { title: "Activity Logs", route: "/customer/security/logs" },
      { title: "Security Alerts", route: "/customer/security/alerts" },
    ],
  },
  {
    title: "Profile & Preferences",
    icon: <Settings size={20} />,
    route: "/customer/profile",
    children: [
      { title: "Personal Information", route: "/customer/profile/personal" },
      { title: "Communication Preferences", route: "/customer/profile/communication" },
      { title: "Language & Region", route: "/customer/profile/language" },
      { title: "Document Center", route: "/customer/profile/documents" },
    ],
  },
  {
    title: "Logout",
    icon: <LogOut size={20} />,
    route: "/customer/logout",
  },
];

const sidebarVariants = {
  expanded: { width: "280px", transition: { duration: 0.25, ease: "easeInOut" } },
  collapsed: { width: "80px", transition: { duration: 0.25, ease: "easeInOut" } },
};

const dropdownVariants = {
  hidden: { height: 0, opacity: 0 },
  visible: { height: "auto", opacity: 1, transition: { duration: 0.22, ease: "easeOut" } },
};

interface UserLeftContainerProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const UserLeftContainer: React.FC<UserLeftContainerProps> = ({ mobileOpen = false, onCloseMobile }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout: clearAuthState, user, userName } = useAuth();
  const { user: profileUser } = useClientProfile();
  const { count: unreadCount } = useClientUnreadCount();
  const logoutMutation = useLogout();
  const [openDropdowns, setOpenDropdowns] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const avatarUrl = profileUser.profilePicture || user?.avatar || null;
  const displayName = userName || `${profileUser.firstName || ""} ${profileUser.lastName || ""}`.trim() || "User";
  const initials = user
    ? `${user.firstName?.[0] || ""}${user.lastName?.[0] || ""}`.toUpperCase()
    : displayName
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U";
  const memberTier = profileUser.accountType
    ? `${(profileUser.accountType as string).charAt(0).toUpperCase()}${(profileUser.accountType as string).slice(1)} Account`
    : user?.kycStatus === "verified"
      ? "Verified Member"
      : "Member";

  const handleLogout = () => {
    onCloseMobile?.();
    logoutMutation.mutate(undefined, {
      onSettled: () => {
        clearAuthState();
        navigate("/login", { replace: true });
      },
    });
  };

  useEffect(() => {
    const currentParentRoute = menuItems.find(
      (item) => item.children && item.children.some((child) => location.pathname === child.route),
    );
    if (currentParentRoute && currentParentRoute.route) {
      setOpenDropdowns([currentParentRoute.route]);
    }
  }, [location.pathname]);

  const handleDropdown = (route: string) => {
    setOpenDropdowns((prev) => (prev.includes(route) ? prev.filter((r) => r !== route) : [...prev, route]));
  };

  const isActive = (route: string) =>
    location.pathname === route || (route !== "/" && location.pathname.startsWith(route));

  const goTo = (route: string) => {
    navigate(route);
    if (collapsed) setCollapsed(false);
    onCloseMobile?.();
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div
        className={`flex h-full flex-col transition-colors duration-200 ${
          isMobileDrawer
            ? "bg-white py-3.5 dark:bg-gray-900"
            : "bg-blue-50/70 py-5 dark:bg-gray-900"
        }`}
      >
        {/* Header: User Info + Mobile Close Button */}
        <div
          className={`flex items-center px-3.5 lg:px-4 ${isMobileDrawer ? "mb-3.5 border-b border-gray-100 pb-3 dark:border-gray-800" : "mb-5"} ${isCollapsed ? "justify-center" : "justify-between"}`}
        >
          <div className="flex min-w-0 items-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-xs font-semibold text-white shadow-sm lg:h-10 lg:w-10 lg:text-lg lg:shadow-md">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                    (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                  }}
                />
              ) : null}
              <span className={avatarUrl ? "hidden" : ""}>{initials}</span>
            </div>

            {!isCollapsed && (
              <div className="ml-2.5 min-w-0 lg:ml-3">
                <div className="max-w-[155px] truncate text-[12.5px] font-semibold leading-tight text-gray-900 dark:text-blue-200 lg:max-w-[165px] lg:text-sm lg:font-medium lg:text-blue-900">
                  {displayName}
                </div>
                <div className="text-[10.5px] font-medium text-blue-600/80 dark:text-blue-400 lg:text-xs lg:text-blue-500">
                  {memberTier}
                </div>
              </div>
            )}
          </div>

          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={onCloseMobile}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Quick Actions */}
        {!isCollapsed && (
          <div className={isMobileDrawer ? "mb-3 px-3.5" : "mb-5 px-4"}>
            <div className={`rounded-xl bg-gray-50 p-2 dark:bg-gray-800/80 ${isMobileDrawer ? "border border-gray-100 dark:border-gray-800" : "rounded-2xl bg-white p-3 shadow-sm dark:bg-gray-800"}`}>
              <div className="mb-2 flex items-center justify-between px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 lg:text-xs lg:font-medium lg:normal-case lg:tracking-normal lg:text-blue-900 lg:dark:text-blue-200">
                  Quick Actions
                </span>
                <Zap size={12} className="text-blue-500 dark:text-blue-400 lg:h-[14px] lg:w-[14px]" />
              </div>
              <div className="grid grid-cols-4 gap-1.5 lg:gap-2">
                {[
                  { label: "Send", icon: <Send size={14} className="lg:h-4 lg:w-4" />, route: "/customer/send/domestic", cls: "bg-blue-50 text-blue-600 dark:bg-gray-700 dark:text-blue-300" },
                  { label: "Scan", icon: <QrCode size={14} className="lg:h-4 lg:w-4" />, route: "/customer/mobile/qr", cls: "bg-blue-50 text-blue-600 dark:bg-gray-700 dark:text-blue-300" },
                  { label: "Pay", icon: <BanknoteIcon size={14} className="lg:h-4 lg:w-4" />, route: "/customer/bills/pay", cls: "bg-blue-50 text-blue-600 dark:bg-gray-700 dark:text-blue-300" },
                  { label: "Forex", icon: <Globe size={14} className="lg:h-4 lg:w-4" />, route: "/customer/forex/exchange", cls: "bg-blue-50 text-blue-600 dark:bg-gray-700 dark:text-blue-300" },
                ].map((act) => (
                  <motion.button
                    key={act.label}
                    type="button"
                    onClick={() => goTo(act.route)}
                    className={`flex min-h-[42px] cursor-pointer flex-col items-center justify-center rounded-lg p-1.5 transition hover:opacity-90 lg:min-h-[48px] lg:rounded-xl lg:p-2 ${act.cls}`}
                    whileTap={{ scale: 0.94 }}
                  >
                    {act.icon}
                    <span className="mt-1 text-[10px] font-semibold leading-none lg:text-[11px]">{act.label}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Notifications & Security Alerts */}
        {!isCollapsed && (
          <div className={isMobileDrawer ? "mb-2.5 grid grid-cols-2 gap-1.5 px-3.5" : "mb-4 flex flex-col gap-2 px-4"}>
            <motion.button
              type="button"
              onClick={() => goTo("/customer/notifications")}
              className={`flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left transition dark:bg-gray-800 ${
                isMobileDrawer
                  ? "min-h-[36px] border border-gray-100 bg-gray-50 dark:border-gray-800"
                  : "min-h-[42px] w-full bg-white px-3.5 shadow-sm hover:shadow"
              }`}
              whileTap={{ scale: 0.98 }}
            >
              <div className="flex min-w-0 items-center gap-1.5 lg:gap-2.5">
                <Bell size={13} className="shrink-0 text-blue-500 dark:text-blue-400 lg:h-4 lg:w-4" />
                <span className="truncate text-[11px] font-medium text-gray-800 dark:text-gray-200 lg:text-xs lg:font-semibold">Alerts</span>
              </div>
              {unreadCount > 0 && (
                <div className="ml-1 flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-blue-600 px-1 text-[9.5px] font-semibold text-white lg:h-5 lg:min-w-[20px] lg:text-xs lg:font-medium">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </div>
              )}
            </motion.button>

            <motion.button
              type="button"
              onClick={() => goTo("/customer/security/alerts")}
              className={`flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left transition dark:bg-gray-800 ${
                isMobileDrawer
                  ? "min-h-[36px] border border-gray-100 bg-gray-50 dark:border-gray-800"
                  : "min-h-[42px] w-full bg-white px-3.5 shadow-sm hover:shadow"
              }`}
              whileTap={{ scale: 0.98 }}
            >
              <div className="flex min-w-0 items-center gap-1.5 lg:gap-2.5">
                <AlertTriangle size={13} className="shrink-0 text-amber-500 dark:text-amber-400 lg:h-4 lg:w-4" />
                <span className="truncate text-[11px] font-medium text-gray-800 dark:text-gray-200 lg:text-xs lg:font-semibold">Security</span>
              </div>
            </motion.button>
          </div>
        )}

        {!isCollapsed && isMobileDrawer && (
          <div className="mb-1 px-4">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              Menu
            </span>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 lg:px-2.5" style={{ WebkitOverflowScrolling: "touch" }}>
          <ul className="m-0 list-none space-y-0.5 p-0 lg:space-y-1">
            {menuItems.map((item) => {
              const active = isActive(item.route);
              const hasChildren = !!item.children;
              const open = openDropdowns.includes(item.route);

              return (
                <li key={item.title}>
                  <motion.button
                    type="button"
                    onClick={() => {
                      if (item.title === "Logout") {
                        handleLogout();
                        return;
                      }
                      if (hasChildren) {
                        if (!isCollapsed) handleDropdown(item.route);
                        else goTo(item.route);
                      } else {
                        goTo(item.route);
                      }
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left transition lg:min-h-[44px] lg:gap-3 lg:px-3.5 lg:py-2.5 lg:text-sm ${
                      isMobileDrawer ? "min-h-[38px] py-1.5 text-[12px]" : "min-h-[44px] py-2.5 text-sm"
                    } ${
                      item.title === "Logout"
                        ? "font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                        : active
                          ? "bg-blue-50 font-semibold text-blue-700 dark:bg-gray-800 dark:text-blue-200 lg:bg-blue-50/70 lg:font-medium lg:text-blue-800"
                          : "font-medium text-gray-700 hover:bg-blue-50/60 hover:text-blue-700 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-blue-300"
                    }`}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span
                      className={`[&>svg]:h-[16px] [&>svg]:w-[16px] lg:[&>svg]:h-5 lg:[&>svg]:w-5 ${
                        item.title === "Logout"
                          ? "text-rose-500 dark:text-rose-400"
                          : active
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-blue-500/80 dark:text-blue-400"
                      }`}
                    >
                      {item.icon}
                    </span>

                    {!isCollapsed && <span className="flex-1 truncate">{item.title}</span>}

                    {hasChildren && !isCollapsed && (
                      <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
                        <ChevronDown size={14} className="text-gray-400 lg:h-4 lg:w-4 lg:text-blue-400" />
                      </motion.div>
                    )}
                  </motion.button>

                  {hasChildren && !isCollapsed && (
                    <AnimatePresence>
                      {open && (
                        <motion.ul
                          className="mb-1 mt-0.5 list-none overflow-hidden pl-8 lg:mt-1 lg:pl-9"
                          variants={dropdownVariants}
                          initial="hidden"
                          animate="visible"
                          exit="hidden"
                        >
                          {item.children.map((child) => {
                            const childActive = location.pathname === child.route;
                            return (
                              <li key={child.title} className="mb-0.5">
                                <button
                                  type="button"
                                  onClick={() => goTo(child.route)}
                                  className={`flex w-full cursor-pointer items-center rounded-lg px-2.5 text-left transition lg:min-h-[38px] lg:px-3 lg:py-1.5 lg:text-sm ${
                                    isMobileDrawer ? "min-h-[32px] py-1 text-[11.5px]" : "min-h-[38px] py-1.5 text-sm"
                                  } ${
                                    childActive
                                      ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 lg:bg-blue-100"
                                      : "font-normal text-gray-600 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-blue-300 lg:text-gray-700"
                                  }`}
                                >
                                  {child.title}
                                </button>
                              </li>
                            );
                          })}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Customer Support */}
        {!isCollapsed && (
          <div className={isMobileDrawer ? "mt-2 border-t border-gray-100 px-3.5 pt-2.5 dark:border-gray-800" : "mt-3 px-4"}>
            <motion.button
              type="button"
              onClick={() => goTo("/customer/support/chat")}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl bg-blue-50/70 p-2.5 text-left dark:bg-gray-800 lg:gap-3 lg:p-3 lg:dark:bg-gray-900"
              whileTap={{ scale: 0.98 }}
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white lg:h-9 lg:w-9">
                <MessageSquare size={13} className="lg:h-4 lg:w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-blue-900 dark:text-blue-200 lg:text-xs lg:font-medium">
                  Need assistance?
                </div>
                <div className="text-[10.5px] text-blue-700/80 dark:text-blue-400 lg:text-xs">
                  Chat with support
                </div>
              </div>
            </motion.button>
          </div>
        )}

        {/* Footer */}
        <div className="mt-1.5 px-4 py-1.5 text-center text-[10px] lg:mt-2 lg:py-2 lg:text-xs">
          {!isCollapsed ? (
            <div className="text-gray-400 dark:text-gray-500 lg:text-blue-400 lg:dark:text-blue-500">
              &copy; {new Date().getFullYear()} Nordi Digital Banking
            </div>
          ) : (
            <Heart size={16} className="mx-auto text-blue-400" />
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Docked Sidebar (lg+) */}
      <motion.aside
        variants={sidebarVariants}
        initial="expanded"
        animate={collapsed ? "collapsed" : "expanded"}
        className="relative hidden h-[100dvh] shrink-0 shadow-lg lg:flex lg:flex-col"
      >
        <button
          type="button"
          aria-label="Toggle sidebar"
          onClick={() => setCollapsed(!collapsed)}
          className="absolute -right-3 top-12 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg"
        >
          <motion.div animate={{ rotate: collapsed ? 180 : 0 }} transition={{ duration: 0.25 }}>
            <ChevronDown size={15} className="rotate-90" />
          </motion.div>
        </button>
        {renderSidebarBody(false)}
      </motion.aside>

      {/* Mobile & Tablet Slide-Over Drawer (< lg) */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/55 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 h-[100dvh] w-[78vw] max-w-[276px] border-r border-gray-100 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900"
              style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default UserLeftContainer;
