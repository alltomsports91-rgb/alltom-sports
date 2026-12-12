export type UserRole = "fan" | "player" | "coach" | "org";

export interface Team {
  id: string;
  name: string;
  logo_url: string | null;
  sport: string;
}

export interface Profile {
  id: string;
  name: string;
  role: UserRole;
  avatar_url: string | null;
  bio: string | null;
  team_id: string | null;
  points_balance: number;
  lifetime_points: number;
  created_at: string;
  team?: Team | null;
}

export interface Post {
  id: string;
  author_id: string;
  body: string | null;
  media_url: string | null;
  media_type: "image" | "video" | "text";
  is_reel: boolean;
  is_announcement: boolean;
  is_pinned: boolean;
  created_at: string;
  author?: Profile;
  likes_count?: number;
  comments_count?: number;
  viewer_has_liked?: boolean;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author?: Profile;
}

export interface Match {
  id: string;
  home_team_id: string;
  away_team_id: string;
  starts_at: string;
  venue: string;
  status: "upcoming" | "completed";
  home_score: number | null;
  away_score: number | null;
  summary: string | null;
  team_stats: Record<string, { home: number; away: number }>;
  home_team?: Team;
  away_team?: Team;
}

export interface PlayerStat {
  id: string;
  match_id: string;
  player_name: string;
  team_id: string;
  goals: number;
  assists: number;
  rating: number;
  team?: Team;
}

export interface Training {
  id: string;
  team_id: string;
  title: string;
  starts_at: string;
  venue: string;
  coach_name: string;
  notes: string | null;
  exercises: string[];
  team?: Team;
}

export interface ChatRoom {
  id: string;
  name: string;
  type: "team" | "clan";
  team_id: string | null;
  description: string | null;
  is_public: boolean;
  created_by: string | null;
  created_at: string;
  team?: Team | null;
}

export interface Message {
  id: string;
  room_id: string;
  sender_id: string;
  body: string | null;
  image_url: string | null;
  is_pinned: boolean;
  created_at: string;
  sender?: Profile;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  images: string[];
  description: string | null;
  sizes: string[];
  stock: number;
}

export interface Coupon {
  id: string;
  name: string;
  discount_percent: number;
  points_cost: number;
}

export interface UserCoupon {
  id: string;
  user_id: string;
  coupon_id: string;
  code: string;
  used: boolean;
  created_at: string;
  coupon?: Coupon;
}

export interface PointsLedgerEntry {
  id: string;
  user_id: string;
  delta: number;
  reason: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  text: string;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface OrderItem {
  product_id: string;
  name: string;
  price: number;
  size: string;
  quantity: number;
  image?: string;
}

export interface Order {
  id: string;
  user_id: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  points_used: number;
  coupon_code: string | null;
  address: {
    name: string;
    phone: string;
    address: string;
  };
  status: string;
  created_at: string;
}
