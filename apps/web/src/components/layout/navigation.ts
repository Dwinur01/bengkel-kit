import type { Role } from '@bengkelkit/shared';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  ClipboardCheck,
  History,
  Home,
  MapPin,
  Package,
  Repeat,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  roles: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: Home, roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'] },
  { label: 'Barang', to: '/barang', icon: Package, roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'] },
  { label: 'Barang Masuk', to: '/masuk', icon: ArrowDownToLine, roles: ['ADMIN', 'PETUGAS'] },
  {
    label: 'Barang Keluar',
    to: '/keluar',
    icon: ArrowUpFromLine,
    roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'],
  },
  { label: 'Peminjaman', to: '/peminjaman', icon: Repeat, roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'] },
  { label: 'Lokasi', to: '/lokasi', icon: MapPin, roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'] },
  { label: 'Riwayat', to: '/riwayat', icon: History, roles: ['ADMIN', 'PETUGAS', 'ANGGOTA'] },
  { label: 'Stock Opname', to: '/opname', icon: ClipboardCheck, roles: ['ADMIN', 'PETUGAS'] },
  { label: 'Laporan', to: '/laporan', icon: BarChart3, roles: ['ADMIN', 'PETUGAS'] },
  { label: 'Pengguna', to: '/pengguna', icon: Users, roles: ['ADMIN'] },
  { label: 'Pengaturan', to: '/pengaturan', icon: Settings, roles: ['ADMIN'] },
];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  PETUGAS: 'Petugas',
  ANGGOTA: 'Anggota',
};
