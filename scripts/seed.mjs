import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local or environment.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEAM_IDS = {
  strikers: "11111111-1111-1111-1111-111111111101",
  thunder: "11111111-1111-1111-1111-111111111102",
  wolves: "11111111-1111-1111-1111-111111111103",
  solar: "11111111-1111-1111-1111-111111111104",
};

const DEMO_USERS = [
  {
    email: "fan@demo.com",
    password: "demo1234",
    name: "Jordan Hayes",
    role: "fan",
    team_id: TEAM_IDS.strikers,
    points_balance: 150,
    lifetime_points: 150,
    bio: "Day-one Apex Strikers supporter. Never miss a home kickoff!",
    avatar_url: "https://picsum.photos/seed/user-fan-demo/200/200",
  },
  {
    email: "coach@demo.com",
    password: "demo1234",
    name: "Coach Alex Rivera",
    role: "coach",
    team_id: TEAM_IDS.strikers,
    points_balance: 320,
    lifetime_points: 540,
    bio: "Head Coach @ Apex Strikers. Building tactical discipline and community spirit.",
    avatar_url: "https://picsum.photos/seed/user-coach-demo/200/200",
  },
  {
    email: "marcus@demo.com",
    password: "demo1234",
    name: "Marcus Silva",
    role: "player",
    team_id: TEAM_IDS.strikers,
    points_balance: 210,
    lifetime_points: 310,
    bio: "#9 Striker for Apex Strikers. Chasing the Golden Boot.",
    avatar_url: "https://picsum.photos/seed/user-marcus/200/200",
  },
  {
    email: "leo@demo.com",
    password: "demo1234",
    name: "Leo Vance",
    role: "player",
    team_id: TEAM_IDS.strikers,
    points_balance: 180,
    lifetime_points: 240,
    bio: "Attacking Midfielder. Love matchday atmosphere!",
    avatar_url: "https://picsum.photos/seed/user-leo/200/200",
  },
  {
    email: "devon@demo.com",
    password: "demo1234",
    name: "Devon Cole",
    role: "player",
    team_id: TEAM_IDS.thunder,
    points_balance: 140,
    lifetime_points: 190,
    bio: "Metro Thunder winger. Speed & precision.",
    avatar_url: "https://picsum.photos/seed/user-devon/200/200",
  },
  {
    email: "noah@demo.com",
    password: "demo1234",
    name: "Noah Brooks",
    role: "player",
    team_id: TEAM_IDS.wolves,
    points_balance: 95,
    lifetime_points: 95,
    bio: "Harbor Wolves captain. Defend the pack.",
    avatar_url: "https://picsum.photos/seed/user-noah/200/200",
  },
  {
    email: "priya@demo.com",
    password: "demo1234",
    name: "Priya Nair",
    role: "fan",
    team_id: TEAM_IDS.strikers,
    points_balance: 260,
    lifetime_points: 520,
    bio: "Ultras North Stand drummer & jersey collector.",
    avatar_url: "https://picsum.photos/seed/user-priya/200/200",
  },
  {
    email: "sam@demo.com",
    password: "demo1234",
    name: "Samira Chen",
    role: "fan",
    team_id: TEAM_IDS.thunder,
    points_balance: 85,
    lifetime_points: 85,
    bio: "Away-day traveler and stadium photographer.",
    avatar_url: "https://picsum.photos/seed/user-samira/200/200",
  },
  {
    email: "kai@demo.com",
    password: "demo1234",
    name: "Kai Takahashi",
    role: "player",
    team_id: TEAM_IDS.thunder,
    points_balance: 130,
    lifetime_points: 200,
    bio: "Box-to-box #8. See you at Thunder Park.",
    avatar_url: "https://picsum.photos/seed/user-kai/200/200",
  },
  {
    email: "elena@demo.com",
    password: "demo1234",
    name: "Elena Morales",
    role: "fan",
    team_id: TEAM_IDS.solar,
    points_balance: 110,
    lifetime_points: 160,
    bio: "Solar United superfan. Weekend match analyst.",
    avatar_url: "https://picsum.photos/seed/user-elena/200/200",
  },
];

async function ensureUser(u) {
  const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const existing = listData?.users?.find((x) => x.email === u.email);
  let userId;

  if (existing) {
    userId = existing.id;
  } else {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: {
        name: u.name,
        role: u.role,
        team_id: u.team_id,
        avatar_url: u.avatar_url,
      },
    });
    if (error) throw error;
    userId = created.user.id;
  }

  await supabase
    .from("profiles")
    .upsert({
      id: userId,
      name: u.name,
      role: u.role,
      team_id: u.team_id,
      bio: u.bio,
      avatar_url: u.avatar_url,
      points_balance: u.points_balance,
      lifetime_points: u.lifetime_points,
    });

  return { ...u, id: userId };
}

async function seedCatalogAndMatches() {
  const { error: teamsErr } = await supabase.from("teams").upsert([
    { id: TEAM_IDS.strikers, name: "Apex Strikers", logo_url: "https://picsum.photos/seed/team-strikers/200/200", sport: "Football" },
    { id: TEAM_IDS.thunder, name: "Metro Thunder", logo_url: "https://picsum.photos/seed/team-thunder/200/200", sport: "Football" },
    { id: TEAM_IDS.wolves, name: "Harbor Wolves", logo_url: "https://picsum.photos/seed/team-wolves/200/200", sport: "Football" },
    { id: TEAM_IDS.solar, name: "Solar United", logo_url: "https://picsum.photos/seed/team-solar/200/200", sport: "Football" },
  ]);
  if (teamsErr) throw teamsErr;

  const { count: matchCount } = await supabase.from("matches").select("*", { count: "exact", head: true });
  if (!matchCount) {
    const now = Date.now();
    const day = 86400000;
    const matches = [
      {
        id: "22222222-2222-2222-2222-222222222201",
        home_team_id: TEAM_IDS.strikers,
        away_team_id: TEAM_IDS.thunder,
        starts_at: new Date(now - 10 * day).toISOString(),
        venue: "Apex Arena",
        status: "completed",
        home_score: 3,
        away_score: 1,
        summary: "Apex Strikers dominated possession and scored twice in the second half to seal a statement home victory over Metro Thunder.",
        team_stats: { possession: { home: 58, away: 42 }, shots: { home: 16, away: 9 }, shots_on_target: { home: 8, away: 3 }, passes: { home: 482, away: 345 }, corners: { home: 7, away: 4 } },
      },
      {
        id: "22222222-2222-2222-2222-222222222202",
        home_team_id: TEAM_IDS.wolves,
        away_team_id: TEAM_IDS.strikers,
        starts_at: new Date(now - 6 * day).toISOString(),
        venue: "Harbor Stadium",
        status: "completed",
        home_score: 2,
        away_score: 2,
        summary: "A thrilling end-to-end battle at Harbor Stadium ended level after Strikers equalized in the 88th minute.",
        team_stats: { possession: { home: 49, away: 51 }, shots: { home: 12, away: 14 }, shots_on_target: { home: 5, away: 6 }, passes: { home: 398, away: 412 }, corners: { home: 5, away: 6 } },
      },
      {
        id: "22222222-2222-2222-2222-222222222203",
        home_team_id: TEAM_IDS.solar,
        away_team_id: TEAM_IDS.thunder,
        starts_at: new Date(now - 2 * day).toISOString(),
        venue: "Solar Dome",
        status: "completed",
        home_score: 1,
        away_score: 2,
        summary: "Metro Thunder bounced back with clinical counter-attacking play to claim three points away at Solar Dome.",
        team_stats: { possession: { home: 54, away: 46 }, shots: { home: 11, away: 13 }, shots_on_target: { home: 4, away: 7 }, passes: { home: 440, away: 376 }, corners: { home: 6, away: 5 } },
      },
      {
        id: "22222222-2222-2222-2222-222222222204",
        home_team_id: TEAM_IDS.strikers,
        away_team_id: TEAM_IDS.solar,
        starts_at: new Date(now + 2 * day).toISOString(),
        venue: "Apex Arena",
        status: "upcoming",
        home_score: null,
        away_score: null,
        summary: null,
        team_stats: {},
      },
      {
        id: "22222222-2222-2222-2222-222222222205",
        home_team_id: TEAM_IDS.thunder,
        away_team_id: TEAM_IDS.wolves,
        starts_at: new Date(now + 5 * day).toISOString(),
        venue: "Thunder Park",
        status: "upcoming",
        home_score: null,
        away_score: null,
        summary: null,
        team_stats: {},
      },
      {
        id: "22222222-2222-2222-2222-222222222206",
        home_team_id: TEAM_IDS.wolves,
        away_team_id: TEAM_IDS.solar,
        starts_at: new Date(now + 9 * day).toISOString(),
        venue: "Harbor Stadium",
        status: "upcoming",
        home_score: null,
        away_score: null,
        summary: null,
        team_stats: {},
      },
    ];
    const { error: mErr } = await supabase.from("matches").upsert(matches);
    if (mErr) throw mErr;

    const { error: psErr } = await supabase.from("player_stats").insert([
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Marcus Silva", team_id: TEAM_IDS.strikers, goals: 2, assists: 0, rating: 9.1 },
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Leo Vance", team_id: TEAM_IDS.strikers, goals: 1, assists: 1, rating: 8.6 },
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Tariq Reed", team_id: TEAM_IDS.strikers, goals: 0, assists: 2, rating: 8.2 },
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Jonas Becker", team_id: TEAM_IDS.strikers, goals: 0, assists: 0, rating: 7.6 },
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Devon Cole", team_id: TEAM_IDS.thunder, goals: 1, assists: 0, rating: 7.8 },
      { match_id: "22222222-2222-2222-2222-222222222201", player_name: "Kai Takahashi", team_id: TEAM_IDS.thunder, goals: 0, assists: 1, rating: 7.3 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Noah Brooks", team_id: TEAM_IDS.wolves, goals: 1, assists: 1, rating: 8.5 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Samir Patel", team_id: TEAM_IDS.wolves, goals: 1, assists: 0, rating: 7.9 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Hugo Lindqvist", team_id: TEAM_IDS.wolves, goals: 0, assists: 1, rating: 7.4 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Marcus Silva", team_id: TEAM_IDS.strikers, goals: 1, assists: 0, rating: 8.3 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Leo Vance", team_id: TEAM_IDS.strikers, goals: 1, assists: 1, rating: 8.8 },
      { match_id: "22222222-2222-2222-2222-222222222202", player_name: "Tariq Reed", team_id: TEAM_IDS.strikers, goals: 0, assists: 1, rating: 7.7 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Devon Cole", team_id: TEAM_IDS.thunder, goals: 2, assists: 0, rating: 9.0 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Kai Takahashi", team_id: TEAM_IDS.thunder, goals: 0, assists: 2, rating: 8.4 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Mateo Cruz", team_id: TEAM_IDS.thunder, goals: 0, assists: 0, rating: 7.5 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Elena Morales", team_id: TEAM_IDS.solar, goals: 1, assists: 0, rating: 8.1 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Rohan Verma", team_id: TEAM_IDS.solar, goals: 0, assists: 1, rating: 7.6 },
      { match_id: "22222222-2222-2222-2222-222222222203", player_name: "Lucas Grant", team_id: TEAM_IDS.solar, goals: 0, assists: 0, rating: 7.1 },
    ]);
    if (psErr) throw psErr;
  }

  const { count: trainingCount } = await supabase.from("trainings").select("*", { count: "exact", head: true });
  if (!trainingCount) {
    const now = Date.now();
    const day = 86400000;
    await supabase.from("trainings").insert([
      {
        team_id: TEAM_IDS.strikers,
        title: "High-Press & Finishing Drill",
        starts_at: new Date(now + day).toISOString(),
        venue: "Apex Training Pitch B",
        coach_name: "Coach Alex Rivera",
        notes: "Bring turf boots and hydration packs. Focus on quick transitions.",
        exercises: ["15 min Dynamic Warmup & Mobility", "20 min Rondo 6v2 High-Tempo Passing", "25 min Wing Overlapping & 1-Touch Finishing", "20 min 8v8 Half-Pitch Pressing Scrimmage", "10 min Cool-down & Stretch"],
      },
      {
        team_id: TEAM_IDS.thunder,
        title: "Set-Piece & Defensive Shape",
        starts_at: new Date(now + 2 * day).toISOString(),
        venue: "Thunder Park Field 1",
        coach_name: "Coach Alex Rivera",
        notes: "Video review 20 mins before pitch session.",
        exercises: ["12 min Ladder Agility & Sprint Starts", "20 min Back-Four Compactness Drill", "25 min Corner & Free-Kick Routines", "15 min Penalty Shootout Pressure Test"],
      },
      {
        team_id: TEAM_IDS.wolves,
        title: "Speed & Conditioning Circuit",
        starts_at: new Date(now + 3 * day).toISOString(),
        venue: "Harbor Athletics Track",
        coach_name: "Coach Maya Lin",
        notes: "Heart-rate monitors required for all midfielders.",
        exercises: ["10 min Jog & Dynamic Stretch", "6x 40m Repeated Sprint Intervals", "20 min Box-to-Box Passing Combinations", "15 min Core & Injury Prevention Circuit"],
      },
      {
        team_id: TEAM_IDS.solar,
        title: "Open Fan-Day Tactical Session",
        starts_at: new Date(now + 4 * day).toISOString(),
        venue: "Solar Dome",
        coach_name: "Coach Alex Rivera",
        notes: "Open stands for FanZone members! Post-session autograph signing.",
        exercises: ["15 min Fan Warmup Showcase", "20 min Possession Triangles", "25 min Small-Sided Tournament", "15 min Crossbar Challenge with Fans"],
      },
    ]);
  }

  await supabase.from("coupons").upsert([
    { id: "44444444-4444-4444-4444-444444444401", name: "10% FanZone Merch Off", discount_percent: 10, points_cost: 50 },
    { id: "44444444-4444-4444-4444-444444444402", name: "20% Matchday Special", discount_percent: 20, points_cost: 120 },
    { id: "44444444-4444-4444-4444-444444444403", name: "30% VIP Supporter", discount_percent: 30, points_cost: 250 },
  ]);

  await supabase.from("products").upsert([
    { id: "55555555-5555-5555-5555-555555555501", name: "Apex Strikers Home Jersey 26", category: "Jerseys", price: 1499, images: ["https://picsum.photos/seed/jersey1/600/600", "https://picsum.photos/seed/jersey1b/600/600"], description: "Breathable matchday jersey with moisture-wicking mesh panels and woven crest.", sizes: ["S", "M", "L", "XL"], stock: 35 },
    { id: "55555555-5555-5555-5555-555555555502", name: "Metro Thunder Away Jersey", category: "Jerseys", price: 1399, images: ["https://picsum.photos/seed/jersey2/600/600"], description: "Electric midnight away kit built for stadium nights and street wear.", sizes: ["S", "M", "L", "XL"], stock: 28 },
    { id: "55555555-5555-5555-5555-555555555503", name: "Harbor Wolves Training Top", category: "Jerseys", price: 1199, images: ["https://picsum.photos/seed/jersey3/600/600"], description: "Lightweight quarter-zip training jersey worn by the first team.", sizes: ["S", "M", "L", "XL"], stock: 20 },
    { id: "55555555-5555-5555-5555-555555555504", name: "Solar United Third Kit", category: "Jerseys", price: 1599, images: ["https://picsum.photos/seed/jersey4/600/600"], description: "Limited edition supporter jersey with metallic crest detail.", sizes: ["M", "L", "XL"], stock: 15 },
    { id: "55555555-5555-5555-5555-555555555505", name: "FanZone Snapback Cap", category: "Caps", price: 599, images: ["https://picsum.photos/seed/cap1/600/600"], description: "Structured 6-panel snapback with 3D embroidered FanZone bolt.", sizes: ["One Size"], stock: 50 },
    { id: "55555555-5555-5555-5555-555555555506", name: "Apex Strikers Dad Hat", category: "Caps", price: 549, images: ["https://picsum.photos/seed/cap2/600/600"], description: "Washed cotton curved-brim cap with adjustable strap.", sizes: ["One Size"], stock: 42 },
    { id: "55555555-5555-5555-5555-555555555507", name: "Sideline Knit Beanie", category: "Caps", price: 499, images: ["https://picsum.photos/seed/cap3/600/600"], description: "Warm ribbed knit beanie for chilly evening kickoffs.", sizes: ["One Size"], stock: 30 },
    { id: "55555555-5555-5555-5555-555555555508", name: "Matchday Ultras Scarf", category: "Accessories", price: 699, images: ["https://picsum.photos/seed/acc1/600/600"], description: "Double-sided jacquard stadium scarf with fringed ends.", sizes: ["One Size"], stock: 45 },
    { id: "55555555-5555-5555-5555-555555555509", name: "Insulated Club Bottle 750ml", category: "Accessories", price: 449, images: ["https://picsum.photos/seed/acc2/600/600"], description: "Matte stainless steel bottle keeping drinks cold for 24 hours.", sizes: ["750ml"], stock: 60 },
    { id: "55555555-5555-5555-5555-555555555510", name: "Gym Sack & Cleat Bag", category: "Accessories", price: 799, images: ["https://picsum.photos/seed/acc3/600/600"], description: "Water-resistant drawstring stadium bag with zip pocket.", sizes: ["One Size"], stock: 25 },
  ]);
}

async function main() {
  console.log("Seeding FanZone catalog & matches...");
  await seedCatalogAndMatches();

  console.log("Creating/updating 10 demo users...");
  const users = [];
  for (const u of DEMO_USERS) {
    users.push(await ensureUser(u));
  }
  const [fan, coach, marcus, leo, devon, noah, priya, sam, kai, elena] = users;

  // Seed initial points ledger for fan@demo.com if empty
  const { count: ledgerCount } = await supabase
    .from("points_ledger")
    .select("*", { count: "exact", head: true })
    .eq("user_id", fan.id);
  if (!ledgerCount) {
    await supabase.from("points_ledger").insert([
      { user_id: fan.id, delta: 100, reason: "Welcome FanZone Member Bonus" },
      { user_id: fan.id, delta: 50, reason: "Opening Night Stadium Check-in" },
    ]);
  }

  // Seed follows
  const { count: followCount } = await supabase.from("follows").select("*", { count: "exact", head: true });
  if (!followCount) {
    await supabase.from("follows").insert([
      { follower_id: fan.id, following_id: coach.id },
      { follower_id: fan.id, following_id: marcus.id },
      { follower_id: fan.id, following_id: leo.id },
      { follower_id: fan.id, following_id: priya.id },
      { follower_id: priya.id, following_id: fan.id },
      { follower_id: marcus.id, following_id: fan.id },
      { follower_id: leo.id, following_id: marcus.id },
      { follower_id: devon.id, following_id: kai.id },
      { follower_id: sam.id, following_id: devon.id },
      { follower_id: elena.id, following_id: coach.id },
    ]);
  }

  // Seed 15 posts + 5 reels
  const { count: postCount } = await supabase.from("posts").select("*", { count: "exact", head: true });
  if (!postCount) {
    const now = Date.now();
    const hr = 3600000;
    const postRows = [
      { author_id: coach.id, body: "MATCHDAY CALLOUT: Gates open at 5:30 PM at Apex Arena! Scan the stadium gate QR codes for +50 FanZone points before kickoff.", media_type: "image", media_url: "https://picsum.photos/seed/stadium-announce/800/500", is_announcement: true, is_pinned: true, is_reel: false, created_at: new Date(now - 2 * hr).toISOString() },
      { author_id: coach.id, body: "Open training this Sunday! Fans can watch the final 30-minute scrimmage from the East Stand and join the crossbar challenge.", media_type: "text", media_url: null, is_announcement: true, is_pinned: false, is_reel: false, created_at: new Date(now - 8 * hr).toISOString() },
      { author_id: marcus.id, body: "Two goals under the floodlights! Massive love to the North Stand for singing all 90 minutes.", media_type: "image", media_url: "https://picsum.photos/seed/post-celebration/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 4 * hr).toISOString() },
      { author_id: priya.id, body: "Just picked up the new Apex Strikers 26 Home Jersey with my FanZone points discount. Cleanest crest yet!", media_type: "image", media_url: "https://picsum.photos/seed/post-jersey/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 5 * hr).toISOString() },
      { author_id: fan.id, body: "Who else is heading to Apex Arena early for the pre-match fan zone? Drop your score predictions below!", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 6 * hr).toISOString() },
      { author_id: leo.id, body: "Recovery session done. Legs feel sharp for this weekend's clash against Solar United.", media_type: "image", media_url: "https://picsum.photos/seed/post-training/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 10 * hr).toISOString() },
      { author_id: devon.id, body: "Back-to-back away wins for Metro Thunder! Team chemistry is peaking at the right time.", media_type: "image", media_url: "https://picsum.photos/seed/post-thunder/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 12 * hr).toISOString() },
      { author_id: noah.id, body: "Tough 2-2 draw with Strikers, proud of how the Wolves battled until the final whistle.", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 15 * hr).toISOString() },
      { author_id: sam.id, body: "Golden hour over Thunder Park before kickoff. Nothing beats stadium sunsets.", media_type: "image", media_url: "https://picsum.photos/seed/post-sunset/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 18 * hr).toISOString() },
      { author_id: kai.id, body: "Two assists in Solar Dome! Always scanning for Devon's diagonal runs.", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 20 * hr).toISOString() },
      { author_id: elena.id, body: "Solar United fans: meet at Gate C 45 minutes before kickoff for the tifo setup!", media_type: "image", media_url: "https://picsum.photos/seed/post-tifo/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 22 * hr).toISOString() },
      { author_id: coach.id, body: "Club Merch Update: Limited edition Matchday Ultras Scarves are back in stock in the FanZone Store.", media_type: "text", media_url: null, is_announcement: true, is_pinned: false, is_reel: false, created_at: new Date(now - 26 * hr).toISOString() },
      { author_id: priya.id, body: "Pre-match drum rehearsal sounding loud! Bring your voices on Saturday.", media_type: "image", media_url: "https://picsum.photos/seed/post-drums/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 30 * hr).toISOString() },
      { author_id: marcus.id, body: "Top-bins free-kick practice after training today. Putting in the extra reps.", media_type: "image", media_url: "https://picsum.photos/seed/post-freekick/800/600", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 34 * hr).toISOString() },
      { author_id: fan.id, body: "Just hit Silver tier on FanZone! Time to save up for the 30% VIP Supporter coupon.", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 40 * hr).toISOString() },
      // 5 Reels
      { author_id: marcus.id, body: "Behind-the-scenes tunnel walkout before the 3-1 derby win!", media_type: "video", media_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4", is_announcement: false, is_pinned: false, is_reel: true, created_at: new Date(now - 3 * hr).toISOString() },
      { author_id: leo.id, body: "One-touch passing rondo at full speed — Coach Alex pushing the tempo.", media_type: "video", media_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4", is_announcement: false, is_pinned: false, is_reel: true, created_at: new Date(now - 7 * hr).toISOString() },
      { author_id: priya.id, body: "North Stand roar when the equalizer hit the net!", media_type: "video", media_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4", is_announcement: false, is_pinned: false, is_reel: true, created_at: new Date(now - 11 * hr).toISOString() },
      { author_id: devon.id, body: "Sprint mechanics & finishing drill at Thunder Park.", media_type: "video", media_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4", is_announcement: false, is_pinned: false, is_reel: true, created_at: new Date(now - 16 * hr).toISOString() },
      { author_id: noah.id, body: "Matchday locker room hype before kickoff!", media_type: "video", media_url: "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4", is_announcement: false, is_pinned: false, is_reel: true, created_at: new Date(now - 24 * hr).toISOString() },
    ];
    const { data: insertedPosts } = await supabase.from("posts").insert(postRows).select();

    if (insertedPosts && insertedPosts.length > 0) {
      const sampleLikes = [];
      const sampleComments = [];
      for (let i = 0; i < Math.min(8, insertedPosts.length); i++) {
        sampleLikes.push({ user_id: fan.id, post_id: insertedPosts[i].id });
        sampleLikes.push({ user_id: priya.id, post_id: insertedPosts[i].id });
        sampleLikes.push({ user_id: marcus.id, post_id: insertedPosts[i].id });
      }
      sampleComments.push(
        { post_id: insertedPosts[0].id, user_id: fan.id, body: "Can't wait! We'll be at Gate A at 5:30 sharp!" },
        { post_id: insertedPosts[0].id, user_id: priya.id, body: "Drums are packed and ready Coach!" },
        { post_id: insertedPosts[2].id, user_id: leo.id, body: "Clinical brace bro! What a night." },
        { post_id: insertedPosts[2].id, user_id: fan.id, body: "That second goal blew the roof off Apex Arena!" },
        { post_id: insertedPosts[15].id, user_id: fan.id, body: "Goosebumps watching this walkout!" }
      );
      await supabase.from("likes").upsert(sampleLikes);
      await supabase.from("comments").insert(sampleComments);
    }
  }

  // Seed 4 chat rooms (2 team, 2 clan) with 12+ messages each
  const { count: roomCount } = await supabase.from("chat_rooms").select("*", { count: "exact", head: true });
  if (!roomCount) {
    const { data: rooms } = await supabase
      .from("chat_rooms")
      .insert([
        { name: "Apex Strikers Locker", type: "team", team_id: TEAM_IDS.strikers, description: "Official Apex Strikers supporters & squad lounge.", is_public: true, created_by: coach.id },
        { name: "Metro Thunder Squad", type: "team", team_id: TEAM_IDS.thunder, description: "Official Metro Thunder tactical & fan updates.", is_public: true, created_by: coach.id },
        { name: "North Stand Ultras", type: "clan", team_id: TEAM_IDS.strikers, description: "Chants, tifos, and matchday meetups for the North Stand.", is_public: true, created_by: priya.id },
        { name: "Tactics & Fantasy Lab", type: "clan", team_id: null, description: "Break down formations, xG, and top performers every week.", is_public: true, created_by: fan.id },
      ])
      .select();

    if (rooms && rooms.length === 4) {
      const memberships = [];
      for (const r of rooms.slice(0, 3)) {
        for (const u of [fan, coach, marcus, leo, priya]) {
          memberships.push({ room_id: r.id, user_id: u.id });
        }
      }
      // Leave room 4 unjoined by fan@demo.com so "Discover" section shows a room to join!
      memberships.push({ room_id: rooms[3].id, user_id: coach.id });
      memberships.push({ room_id: rooms[3].id, user_id: elena.id });
      memberships.push({ room_id: rooms[3].id, user_id: sam.id });
      await supabase.from("room_members").upsert(memberships);

      const now = Date.now();
      const min = 60000;
      const messages = [];
      const roomScripts = [
        [
          { u: coach, b: "Welcome to the Apex Strikers official locker room! Keep it positive and loud.", p: true },
          { u: fan, b: "Fired up for Saturday's match vs Solar United!" },
          { u: marcus, b: "Training was intense today. Feeling sharp in front of goal." },
          { u: priya, b: "We are bringing 400 flags to Section 104!" },
          { u: leo, b: "We hear you guys from the pitch every single minute." },
          { u: fan, b: "Any word on whether the stadium QR booth opens at 5:30?" },
          { u: coach, b: "Yes! Both North and East concourses will have QR stands open at 5:30 PM." },
          { u: priya, b: "Awesome, grabbing my 50 points early before grabbing food." },
          { u: marcus, b: "Who's wearing the new 26 Home Jersey this weekend?" },
          { u: fan, b: "Ordered mine in the FanZone store, looks super clean." },
          { u: leo, b: "See everyone under the floodlights!" },
          { u: coach, b: "Squad announcement drops tomorrow at noon right here and on the Wall." },
        ],
        [
          { u: devon, b: "Metro Thunder away crew — thank you for making Solar Dome sound like home!", p: true },
          { u: kai, b: "That counter-attack goal for 2-1 was pure teamwork." },
          { u: sam, b: "Got amazing photos of the celebrations from behind the goal." },
          { u: devon, b: "Send them over so I can repost on the Wall!" },
          { u: sam, b: "Already uploaded to the feed!" },
          { u: kai, b: "Focus shifts to Harbor Wolves at Thunder Park now." },
          { u: coach, b: "Set-piece session locked in for Thursday morning." },
          { u: devon, b: "Can't wait to play back in front of our home crowd." },
          { u: sam, b: "Thunder Park tickets are nearly sold out!" },
          { u: kai, b: "Let's keep the winning streak rolling." },
          { u: devon, b: "Drop your pre-game playlist tracks below!" },
          { u: sam, b: "All hype beats from minute one." },
        ],
        [
          { u: priya, b: "Ultras Meetup: 5:00 PM outside Gate B before marching in together!", p: true },
          { u: fan, b: "Count me in! Bringing two friends who just joined FanZone." },
          { u: priya, b: "Make sure they scan the gate QR so they get their starter bonus." },
          { u: leo, b: "Love seeing this clan grow every week." },
          { u: fan, b: "Are we doing the 12th-minute scarf wave again?" },
          { u: priya, b: "100%! Scarves up at minute 12." },
          { u: marcus, b: "We always look up at the North Stand at minute 12." },
          { u: fan, b: "Do we have a new chant for Leo and Marcus?" },
          { u: priya, b: "Posted the lyrics in our group notes—super easy chorus." },
          { u: fan, b: "Let's test it during warmups!" },
          { u: priya, b: "Meet by the giant Apex crest statue." },
          { u: leo, b: "See you all Saturday!" },
        ],
        [
          { u: elena, b: "Weekly Matchday Tactical Breakdown — share your player ratings!", p: true },
          { u: sam, b: "Marcus Silva's 9.1 rating vs Thunder was completely deserved." },
          { u: coach, b: "Our pressing triggers in the middle third created 6 high turnovers." },
          { u: elena, b: "Solar United need to tighten up against quick wingers." },
          { u: sam, b: "Kai Takahashi's passing vision has been underrated all season." },
          { u: coach, b: "Agreed — two assists from deep half-spaces." },
          { u: elena, b: "Who is your pick for Top Performer next weekend?" },
          { u: sam, b: "Backing Devon Cole to score again at Thunder Park." },
          { u: elena, b: "I think Leo Vance grabs a goal and an assist at Apex Arena." },
          { u: coach, b: "Check the Schedule tab after full-time for updated player stats." },
          { u: sam, b: "Love the new match stats breakdown view." },
          { u: elena, b: "Join this clan if you love numbers and formations!" },
        ],
      ];

      rooms.forEach((room, rIdx) => {
        roomScripts[rIdx].forEach((m, mIdx) => {
          messages.push({
            room_id: room.id,
            sender_id: m.u.id,
            body: m.b,
            is_pinned: Boolean(m.p),
            created_at: new Date(now - (120 - mIdx * 8) * min).toISOString(),
          });
        });
      });

      await supabase.from("messages").insert(messages);
    }
  }

  // Seed 3 sample QR codes (active 50 pts, expired, used up)
  const { count: qrCount } = await supabase.from("qr_codes").select("*", { count: "exact", head: true });
  if (!qrCount) {
    const now = Date.now();
    const day = 86400000;
    const { data: qrRows, error: qrErr } = await supabase
      .from("qr_codes")
      .insert([
        {
          token: "FANZONE50",
          points: 50,
          match_id: "22222222-2222-2222-2222-222222222204",
          expires_at: new Date(now + 30 * day).toISOString(),
          max_uses: 500,
          created_by: coach.id,
        },
        {
          token: "EXPIRED20",
          points: 20,
          match_id: "22222222-2222-2222-2222-222222222201",
          expires_at: new Date(now - 2 * day).toISOString(),
          max_uses: 100,
          created_by: coach.id,
        },
        {
          token: "MAXED10",
          points: 10,
          match_id: "22222222-2222-2222-2222-222222222202",
          expires_at: new Date(now + 10 * day).toISOString(),
          max_uses: 1,
          created_by: coach.id,
        },
      ])
      .select();
    if (qrErr) throw qrErr;

    const maxedQr = qrRows?.find((q) => q.token === "MAXED10");
    if (maxedQr) {
      await supabase.from("qr_scans").insert({ user_id: priya.id, qr_id: maxedQr.id });
    }
  }

  console.log("Seed complete!");
  console.log("Demo Fan:   fan@demo.com / demo1234");
  console.log("Demo Coach: coach@demo.com / demo1234");
  console.log("Active QR Token: FANZONE50 (50 pts)");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
