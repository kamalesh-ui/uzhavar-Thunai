export type UserRole = 'farmer' | 'buyer' | 'equipment_owner' | 'admin';
export type Language = 'ta' | 'en';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  preferred_language: Language;
  state: string;
  district: string | null;
  village: string | null;
  is_verified: boolean;
  is_blocked?: boolean;
  created_at: string;
  updated_at: string;
}

export function formatUserCode(role: string | undefined, userId: string | undefined): string {
  if (!userId) return '';
  const prefixMap: Record<string, string> = {
    buyer: 'UT-B',
    farmer: 'UT-F',
    equipment_owner: 'UT-E',
    admin: 'UT-A',
  };
  const prefix = prefixMap[role || ''] || 'UT-U';
  return `${prefix}-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export const TAMIL_NADU_DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
  'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram',
  'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
  'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
  'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi',
  'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupattur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur',
  'Vellore', 'Viluppuram', 'Virudhunagar',
];
