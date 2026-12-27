// ============================================================================
// CONTENTS - Responsive quick action cards for hero section
// ============================================================================

import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@utils/cn';
import { useBreakpoint, useIsMobile } from '@hooks/index';
import { useBranding } from '@hooks/queries/useBranding';
import Images from '@constants/images';

// ========================
// CONTENT DATA
// ========================
interface ContentItem {
  title: string;
  description: string;
  icon: string;
}

const contentData: ContentItem[] = [
  {
    title: 'Open Accounts',
    description: 'Easily create and manage multiple accounts tailored to your needs.',
    icon: Images.openAccounts
  },
  {
    title: 'Nordea Cards',
    description: 'Access your funds effortlessly with our secure bank cards.',
    icon: Images.ownerCard
  },
  {
    title: 'Quick Loans',
    description: 'Get fast, flexible loan options with minimal hassle.',
    icon: Images.quickLoans
  },
  {
    title: 'Money Transfer',
    description: 'Send money globally with confidence and competitive rates.',
    icon: Images.transferMoney
  },
];

// ========================
// CONTENT CARD COMPONENT
// ========================
interface ContentCardProps {
  item: ContentItem;
  index: number;
}

const ContentCard: React.FC<ContentCardProps> = ({ item, index }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
      whileHover={{ y: -5, scale: 1.02 }}
      className={cn(
        "flex flex-col items-center",
        "p-2.5 sm:p-4 md:p-6",
        "bg-gradient-to-br from-lime-500/90 to-lime-600/90",
        "backdrop-blur-sm rounded-xl sm:rounded-2xl",
        "border border-lime-400/30 shadow-lg",
        "hover:shadow-xl dark:hover:shadow-neutral-900/50 transition-all duration-300",
        "cursor-pointer group"
      )}
    >
      {/* Icon */}
      <div className={cn(
        "p-2 sm:p-3 md:p-4 rounded-full",
        "bg-white/20 backdrop-blur-sm",
        "mb-2.5 sm:mb-4",
        "group-hover:bg-white/30 transition-colors"
      )}>
        <img 
          src={item.icon} 
          alt={item.title} 
          className="w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 object-contain" 
        />
      </div>
      
      {/* Title */}
      <h3 className="text-xs sm:text-base md:text-lg font-medium sm:font-semibold text-white mb-0.5 sm:mb-1 md:mb-2 text-center leading-tight">
        {item.title}
      </h3>
      
      {/* Description - Hidden on very small screens */}
      <p className="text-xs sm:text-sm text-white/80 text-center leading-relaxed hidden sm:block">
        {item.description}
      </p>
    </motion.div>
  );
};

// ========================
// MAIN COMPONENT
// ========================
const Contents: React.FC = () => {
  const { branding } = useBranding();
  const isMobile = useIsMobile();
  const { isSmUp, isMdUp, isLgUp } = useBreakpoint();
  const items = React.useMemo(
    () =>
      contentData.map((item) =>
        item.title === 'Nordea Cards'
          ? { ...item, title: `${branding.brandName} Cards` }
          : item,
      ),
    [branding.brandName],
  );

  return (
    <section className="w-full">
      <div className={cn(
        "grid gap-2 sm:gap-4 md:gap-6",
        "grid-cols-2 sm:grid-cols-2 md:grid-cols-4"
      )}>
        {items.map((item, idx) => (
          <ContentCard key={idx} item={item} index={idx} />
        ))}
      </div>
    </section>
  );
};

export default Contents;
