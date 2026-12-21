import {
  AlertTriangle,
  Ban,
  Boxes,
  Building2,
  CalendarCheck,
  ClipboardList,
  Clock,
  FlaskConical,
  Gift,
  GraduationCap,
  Handshake,
  MessageSquare,
  PackageSearch,
  Receipt,
  ShieldCheck,
  Smile,
  Star,
  Store,
  Target,
  Truck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import type { MenuIconName } from '../data/menus';

interface MenuIconProps {
  name: MenuIconName;
  className?: string;
}

export function MenuIcon({ name, className = 'w-6 h-6' }: MenuIconProps) {
  switch (name) {
    case 'receipt':
      return <Receipt className={className} />;
    case 'clipboard':
      return <ClipboardList className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'truck':
      return <Truck className={className} />;
    case 'handshake':
      return <Handshake className={className} />;
    case 'ban':
      return <Ban className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'smile':
      return <Smile className={className} />;
    case 'message':
      return <MessageSquare className={className} />;
    case 'building':
      return <Building2 className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'alert':
      return <AlertTriangle className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'calendar':
      return <CalendarCheck className={className} />;
    case 'package':
      return <PackageSearch className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'boxes':
      return <Boxes className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
  }
}
