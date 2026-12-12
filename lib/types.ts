export type UserRole = "fan" | "player" | "coach" | "organizer";

export interface Organization {
  id: string;
  name: string;
  logo_url?: string | null;
  created_at?: string;
}

export interface Team {
  id: string;
  name: string;
  logo_url: string | null;
  sport: string;
  organization_id?: string | null;
  organization_name?: string | null;
  description?: string | null;
  created_by?: string | null;
  updated_at?: string | null;
  created_at?: string;
}

export type TeamMemberType = "player" | "coach" | "staff";
export type TeamDesignation = "captain" | "vice_captain";

export interface TeamListItem extends Team {
  player_count: number;
  coach_names: string[];
  my_member_type?: TeamMemberType | null;
  my_position?: string | null;
  my_jersey_number?: number | null;
  my_designation?: TeamDesignation | null;
  is_following?: boolean;
  can_manage?: boolean;
}

export interface TeamRosterMember {
  id: string;
  team_id: string;
  user_id: string | null;
  guest_name: string | null;
  full_name: string;
  avatar_url: string | null;
  user_role: UserRole | null;
  member_type: TeamMemberType;
  jersey_number: number | null;
  position: string;
  designation: TeamDesignation | null;
  is_guest: boolean;
  created_at?: string;
}

export interface Profile {
  id: string;
  name: string;
  role: UserRole;
  avatar_url: string | null;
  bio: string | null;
  team_id: string | null;
  position?: string | null;
  shirt_number?: number | null;
  points_balance: number;
  lifetime_points: number;
  money_balance?: number;
  earnings_balance?: number;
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
  match_id?: string | null;
  created_at: string;
  author?: Profile;
  likes_count?: number;
  comments_count?: number;
  viewer_has_liked?: boolean;
  viewer_has_saved?: boolean;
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
  referee?: string | null;
  attendance?: number | null;
  competition?: string | null;
  player_of_match_id?: string | null;
  pom_reason?: string | null;
  home_team?: Team;
  away_team?: Team;
  player_of_match?: Profile | null;
}

export interface PlayerStat {
  id: string;
  match_id: string;
  player_name: string;
  team_id: string;
  position?: string | null;
  minutes?: number | null;
  player_id?: string | null;
  goals: number;
  assists: number;
  rating: number;
  team?: Team;
  player?: Profile | null;
}

export type MatchEventType =
  | "goal"
  | "penalty"
  | "own_goal"
  | "assist"
  | "yellow"
  | "red"
  | "sub_in"
  | "sub_out";

export interface MatchEvent {
  id: string;
  match_id: string;
  minute: number;
  type: MatchEventType;
  team_id: string;
  player_name: string;
  player_id?: string | null;
  related_player_name?: string | null;
  note?: string | null;
  created_at: string;
}

export interface MatchTeamStats {
  match_id: string;
  team_id: string;
  possession: number;
  shots: number;
  shots_on_target: number;
  passes: number;
  pass_accuracy: number;
  corners: number;
  fouls: number;
  yellow_cards: number;
  red_cards: number;
  offsides: number;
}

export interface LineupPlayer {
  id: string;
  match_id: string;
  team_id: string;
  player_name: string;
  position: string;
  is_starter: boolean;
  shirt_number: number | null;
}

export interface MatchAvailability {
  match_id: string;
  player_id: string;
  status: "playing" | "not_playing";
  reason?: string | null;
  responded_at: string;
  player?: Profile;
}

export interface MatchRating {
  match_id: string;
  user_id: string;
  stars: number;
}

export interface MatchVote {
  match_id: string;
  user_id: string;
  player_name: string;
}

export interface MatchComment {
  id: string;
  match_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author?: Profile;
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

export type ChatRoomType =
  | "team"
  | "team_announce"
  | "dm"
  | "friend_dm"
  | "match"
  | "clan"
  | "official"
  | "coaches_desk";

export interface ChatRoom {
  id: string;
  name: string;
  type: ChatRoomType;
  team_id: string | null;
  match_id?: string | null;
  dm_key?: string | null;
  avatar_url?: string | null;
  description: string | null;
  is_public: boolean;
  opens_at?: string | null;
  closes_at?: string | null;
  created_by: string | null;
  created_at: string;
  team?: Team | null;
  match?: Match | null;
}

export interface RoomMember {
  room_id: string;
  user_id: string;
  member_role: "admin" | "member" | "read_only";
  joined_at: string;
  user?: Profile;
}

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
}

export type MessageKind = "text" | "image" | "system" | "poll";

export interface Message {
  id: string;
  room_id: string;
  sender_id: string | null;
  kind?: MessageKind;
  body: string | null;
  image_url: string | null;
  reply_to?: string | null;
  is_pinned: boolean;
  created_at: string;
  deleted_at?: string | null;
  sender?: Profile | null;
  reply_message?: {
    id: string;
    sender_id: string | null;
    body: string | null;
    kind?: MessageKind;
    deleted_at?: string | null;
    sender?: Pick<Profile, "id" | "name"> | null;
  } | null;
  reactions?: MessageReaction[];
}

export interface RoomRead {
  room_id: string;
  user_id: string;
  last_read_at: string;
}

export interface RoomMute {
  id?: string;
  room_id: string;
  user_id: string;
  muted_until: string;
  muted_by: string | null;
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

export interface MoneyLedgerEntry {
  id: string;
  user_id: string;
  delta: number;
  kind: "topup" | "purchase" | "refund" | "adjustment";
  reason: string;
  ref_type: string | null;
  ref_id: string | null;
  balance_after: number;
  created_at: string;
}

export interface WalletTopup {
  id: string;
  user_id: string;
  amount: number;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  status: "created" | "paid" | "failed" | "cancelled";
  created_at: string;
  updated_at: string;
}

export type AdKind = "offer" | "info";
export type AdStatus =
  | "draft"
  | "pending"
  | "approved"
  | "paused"
  | "closed"
  | "expired"
  | "rejected";
export type AdCancellationPolicy = "none" | "24h" | "2h";

export interface AdSlot {
  id: string;
  ad_id: string;
  starts_at: string;
  ends_at: string;
  seats_total: number;
  seats_booked: number;
  status: "open" | "closed" | "cancelled";
}

export interface AdItem {
  id: string;
  poster_id: string;
  kind: AdKind;
  title: string;
  description: string;
  category: string;
  sport: string | null;
  cover_url: string;
  images: string[];
  poster_name: string;
  contact_phone: string | null;
  contact_link: string | null;
  city: string;
  venue: string;
  maps_url: string | null;
  price_per_seat: number;
  per_person_limit: number;
  cancellation_policy: AdCancellationPolicy;
  registration_deadline: string | null;
  status: AdStatus;
  rejection_reason: string | null;
  is_featured: boolean;
  duration_days: number;
  starts_at: string | null;
  ends_at: string | null;
  report_count: number;
  created_at: string;
  updated_at: string;
  poster?: Pick<Profile, "id" | "name" | "avatar_url" | "role"> | null;
  slots?: AdSlot[];
}

export interface AdBooking {
  id: string;
  ad_id: string;
  slot_id: string;
  user_id: string;
  seats: number;
  amount: number;
  payment_status: "free" | "paid" | "pay_at_venue" | "refunded";
  status: "confirmed" | "cancelled";
  idempotency_key: string;
  created_at: string;
  cancelled_at: string | null;
}

export interface AdTicket {
  id: string;
  booking_id: string;
  ad_id: string;
  slot_id: string;
  user_id: string;
  ticket_code: string;
  status: "valid" | "used" | "cancelled" | "refunded";
  checked_in_at: string | null;
  checked_in_by: string | null;
}

export interface EarningsLedgerEntry {
  id: string;
  user_id: string;
  delta: number;
  kind: "booking" | "refund";
  ref_id: string | null;
  balance_after: number;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  text: string;
  type?: string | null;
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
  payment_method?: string | null;
  wallet_amount?: number | null;
  refunded_at?: string | null;
  address: {
    name: string;
    phone: string;
    address: string;
  };
  status: string;
  created_at: string;
}
