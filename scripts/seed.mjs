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
  thunder_xi: "11111111-1111-1111-1111-111111111105",
  smashers: "11111111-1111-1111-1111-111111111106",
};

const ORG_IDS = {
  apex: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
  harbor: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
};

const DEMO_USERS = [
  // 4 Primary Demo Accounts (fan, player, coach, organizer)
  {
    email: "fan@demo.com",
    password: "demo1234",
    name: "Jordan Hayes",
    role: "fan",
    team_id: TEAM_IDS.strikers,
    position: null,
    shirt_number: null,
    points_balance: 155,
    lifetime_points: 155,
    money_balance: 500,
    bio: "Day-one Apex Strikers supporter. Never miss a home kickoff!",
    avatar_url: null,
  },
  {
    email: "player@demo.com",
    password: "demo1234",
    name: "Tariq Reed",
    role: "player",
    team_id: TEAM_IDS.strikers,
    position: "MID",
    shirt_number: 8,
    points_balance: 195,
    lifetime_points: 280,
    bio: "#8 Midfielder @ Apex Strikers. Always scanning for the killer pass.",
    avatar_url: null,
  },
  {
    email: "coach@demo.com",
    password: "demo1234",
    name: "Coach Alex Rivera",
    role: "coach",
    team_id: TEAM_IDS.strikers,
    position: null,
    shirt_number: null,
    points_balance: 320,
    lifetime_points: 540,
    bio: "Head Coach @ Apex Strikers. Building tactical discipline and community spirit.",
    avatar_url: null,
  },
  {
    email: "organizer@demo.com",
    password: "demo1234",
    name: "Morgan Blake",
    role: "organizer",
    team_id: null,
    position: null,
    shirt_number: null,
    points_balance: 400,
    lifetime_points: 610,
    bio: "League & Club Organizer. Running fixtures, stadium QR rewards & club store.",
    avatar_url: null,
  },

  // 10 Other Apex Strikers Squad Players (with positions & shirt numbers)
  { email: "marcus@demo.com", password: "demo1234", name: "Marcus Silva", role: "player", team_id: TEAM_IDS.strikers, position: "FWD", shirt_number: 9, points_balance: 210, lifetime_points: 310, bio: "#9 Striker for Apex Strikers.", avatar_url: null },
  { email: "leo@demo.com", password: "demo1234", name: "Leo Vance", role: "player", team_id: TEAM_IDS.strikers, position: "MID", shirt_number: 10, points_balance: 180, lifetime_points: 240, bio: "Attacking Midfielder #10.", avatar_url: null },
  { email: "adrian@demo.com", password: "demo1234", name: "Adrian Vega", role: "player", team_id: TEAM_IDS.strikers, position: "GK", shirt_number: 1, points_balance: 120, lifetime_points: 180, bio: "Apex Strikers shot-stopper.", avatar_url: null },
  { email: "jonas@demo.com", password: "demo1234", name: "Jonas Becker", role: "player", team_id: TEAM_IDS.strikers, position: "DEF", shirt_number: 4, points_balance: 105, lifetime_points: 145, bio: "Center-back & vice-captain.", avatar_url: null },
  { email: "liam@demo.com", password: "demo1234", name: "Liam O'Connor", role: "player", team_id: TEAM_IDS.strikers, position: "DEF", shirt_number: 5, points_balance: 90, lifetime_points: 130, bio: "Aerial presence at the back.", avatar_url: null },
  { email: "darius@demo.com", password: "demo1234", name: "Darius Wright", role: "player", team_id: TEAM_IDS.strikers, position: "DEF", shirt_number: 2, points_balance: 115, lifetime_points: 165, bio: "Right-back overlapping runner.", avatar_url: null },
  { email: "andre@demo.com", password: "demo1234", name: "Andre Santos", role: "player", team_id: TEAM_IDS.strikers, position: "DEF", shirt_number: 3, points_balance: 100, lifetime_points: 150, bio: "Left-back set-piece specialist.", avatar_url: null },
  { email: "henrik@demo.com", password: "demo1234", name: "Henrik Lind", role: "player", team_id: TEAM_IDS.strikers, position: "MID", shirt_number: 6, points_balance: 125, lifetime_points: 175, bio: "Deep-lying playmaker.", avatar_url: null },
  { email: "yusuf@demo.com", password: "demo1234", name: "Yusuf Hassan", role: "player", team_id: TEAM_IDS.strikers, position: "FWD", shirt_number: 7, points_balance: 135, lifetime_points: 195, bio: "Right winger with pace.", avatar_url: null },
  { email: "kenji@demo.com", password: "demo1234", name: "Kenji Sato", role: "player", team_id: TEAM_IDS.strikers, position: "FWD", shirt_number: 11, points_balance: 150, lifetime_points: 220, bio: "Inverted winger #11.", avatar_url: null },

  // 10 Rival Metro Thunder Squad Players
  { email: "devon@demo.com", password: "demo1234", name: "Devon Cole", role: "player", team_id: TEAM_IDS.thunder, position: "FWD", shirt_number: 7, points_balance: 140, lifetime_points: 190, bio: "Metro Thunder winger.", avatar_url: null },
  { email: "kai@demo.com", password: "demo1234", name: "Kai Takahashi", role: "player", team_id: TEAM_IDS.thunder, position: "MID", shirt_number: 8, points_balance: 130, lifetime_points: 200, bio: "Box-to-box #8.", avatar_url: null },
  { email: "victor@demo.com", password: "demo1234", name: "Victor Holm", role: "player", team_id: TEAM_IDS.thunder, position: "GK", shirt_number: 1, points_balance: 85, lifetime_points: 115, bio: "Thunder keeper #1.", avatar_url: null },
  { email: "cole@demo.com", password: "demo1234", name: "Cole Mercer", role: "player", team_id: TEAM_IDS.thunder, position: "DEF", shirt_number: 4, points_balance: 90, lifetime_points: 120, bio: "Thunder defender #4.", avatar_url: null },
  { email: "mateo@demo.com", password: "demo1234", name: "Mateo Cruz", role: "player", team_id: TEAM_IDS.thunder, position: "DEF", shirt_number: 5, points_balance: 95, lifetime_points: 125, bio: "Center half #5.", avatar_url: null },
  { email: "benji@demo.com", password: "demo1234", name: "Benji Vance", role: "player", team_id: TEAM_IDS.thunder, position: "DEF", shirt_number: 2, points_balance: 80, lifetime_points: 100, bio: "Fullback #2.", avatar_url: null },
  { email: "iker@demo.com", password: "demo1234", name: "Iker Solis", role: "player", team_id: TEAM_IDS.thunder, position: "DEF", shirt_number: 3, points_balance: 88, lifetime_points: 118, bio: "Left defender #3.", avatar_url: null },
  { email: "luca@demo.com", password: "demo1234", name: "Luca Rossi", role: "player", team_id: TEAM_IDS.thunder, position: "MID", shirt_number: 6, points_balance: 92, lifetime_points: 132, bio: "Holding midfielder #6.", avatar_url: null },
  { email: "toby@demo.com", password: "demo1234", name: "Toby Park", role: "player", team_id: TEAM_IDS.thunder, position: "MID", shirt_number: 10, points_balance: 110, lifetime_points: 160, bio: "Playmaker #10.", avatar_url: null },
  { email: "jalen@demo.com", password: "demo1234", name: "Jalen Ortiz", role: "player", team_id: TEAM_IDS.thunder, position: "FWD", shirt_number: 9, points_balance: 115, lifetime_points: 170, bio: "Thunder #9.", avatar_url: null },

  // Harbor Wolves Captain
  { email: "noah@demo.com", password: "demo1234", name: "Noah Brooks", role: "player", team_id: TEAM_IDS.wolves, position: "FWD", shirt_number: 9, points_balance: 95, lifetime_points: 95, bio: "Harbor Wolves captain.", avatar_url: null },

  // 7 Additional Fans (8 Fans Total including fan@demo.com)
  { email: "priya@demo.com", password: "demo1234", name: "Priya Nair", role: "fan", team_id: TEAM_IDS.strikers, position: null, shirt_number: null, points_balance: 260, lifetime_points: 520, bio: "Ultras North Stand drummer & jersey collector.", avatar_url: null },
  { email: "sam@demo.com", password: "demo1234", name: "Samira Chen", role: "fan", team_id: TEAM_IDS.thunder, position: null, shirt_number: null, points_balance: 85, lifetime_points: 85, bio: "Away-day traveler and stadium photographer.", avatar_url: null },
  { email: "elena@demo.com", password: "demo1234", name: "Elena Morales", role: "fan", team_id: TEAM_IDS.solar, position: null, shirt_number: null, points_balance: 110, lifetime_points: 160, bio: "Solar United superfan. Weekend match analyst.", avatar_url: null },
  { email: "nina@demo.com", password: "demo1234", name: "Nina Patel", role: "fan", team_id: TEAM_IDS.strikers, position: null, shirt_number: null, points_balance: 70, lifetime_points: 90, bio: "Season ticket holder in Section B.", avatar_url: null },
  { email: "owen@demo.com", password: "demo1234", name: "Owen Brooks", role: "fan", team_id: TEAM_IDS.strikers, position: null, shirt_number: null, points_balance: 130, lifetime_points: 180, bio: "Chant leader & podcast co-host.", avatar_url: null },
  { email: "zara@demo.com", password: "demo1234", name: "Zara Ali", role: "fan", team_id: TEAM_IDS.wolves, position: null, shirt_number: null, points_balance: 60, lifetime_points: 75, bio: "Harbor Wolves loyal supporter.", avatar_url: null },
  { email: "finn@demo.com", password: "demo1234", name: "Finn Murphy", role: "fan", team_id: TEAM_IDS.solar, position: null, shirt_number: null, points_balance: 95, lifetime_points: 140, bio: "Matchday collector & scarf trader.", avatar_url: null },
];

async function ensureUser(u, existingUsersMap, schemaCaps) {
  const existing = existingUsersMap.get(u.email);
  let userId;
  const dbRole = !schemaCaps.hasOrganizerRole && u.role === "organizer" ? "org" : u.role;

  if (existing) {
    userId = existing.id;
  } else {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: {
        name: u.name,
        role: dbRole,
        team_id: u.team_id,
        position: u.position,
        shirt_number: u.shirt_number,
        avatar_url: u.avatar_url,
      },
    });
    if (error) throw error;
    userId = created.user.id;
  }

  const profilePayload = {
    id: userId,
    name: u.name,
    role: dbRole,
    team_id: u.team_id,
    bio: u.bio,
    avatar_url: u.avatar_url,
    points_balance: u.points_balance,
    lifetime_points: u.lifetime_points,
  };
  if (schemaCaps.hasPositionCols) {
    profilePayload.position = u.position ?? null;
    profilePayload.shirt_number = u.shirt_number ?? null;
  }
  if (schemaCaps.hasMoneyWallet) {
    profilePayload.money_balance = u.money_balance ?? 0;
  }

  const { error: profErr } = await supabase.from("profiles").upsert(profilePayload);
  if (profErr) throw profErr;

  return { ...u, id: userId };
}

function kickoffAt(daysOffset, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

async function seedCatalogAndMatches() {
  const { error: teamsErr } = await supabase.from("teams").upsert([
    { id: TEAM_IDS.strikers, name: "Apex Strikers", logo_url: "/images/team-strikers.svg", sport: "Football" },
    { id: TEAM_IDS.thunder, name: "Metro Thunder", logo_url: "/images/team-thunder.svg", sport: "Football" },
    { id: TEAM_IDS.wolves, name: "Harbor Wolves", logo_url: "/images/team-wolves.svg", sport: "Football" },
    { id: TEAM_IDS.solar, name: "Solar United", logo_url: "/images/team-solar.svg", sport: "Football" },
    { id: TEAM_IDS.thunder_xi, name: "Apex Thunder XI", logo_url: "/images/team-thunder.svg", sport: "Cricket" },
    { id: TEAM_IDS.smashers, name: "Apex Smashers", logo_url: "/images/team-strikers.svg", sport: "Badminton" },
  ]);
  if (teamsErr) throw teamsErr;

  const matches = [
    {
      id: "22222222-2222-2222-2222-222222222201",
      home_team_id: TEAM_IDS.strikers,
      away_team_id: TEAM_IDS.thunder,
      starts_at: kickoffAt(-10, 18, 0),
      venue: "Apex Arena",
      status: "completed",
      home_score: 3,
      away_score: 1,
      competition: "Premier Cup",
      referee: "C. Bennett",
      attendance: 4280,
      summary:
        "Apex Strikers controlled the tempo under the floodlights at Apex Arena to claim a deserved 3-1 victory over Metro Thunder. Marcus Silva opened the scoring inside fifteen minutes before Devon Cole briefly pulled the visitors level before halftime. Leo Vance restored the lead after the break from a sweeping counter, and Silva sealed all three points with a composed finish late on.",
      team_stats: { possession: { home: 58, away: 42 }, shots: { home: 16, away: 9 }, shots_on_target: { home: 8, away: 3 }, passes: { home: 482, away: 345 }, corners: { home: 7, away: 4 } },
    },
    {
      id: "22222222-2222-2222-2222-222222222202",
      home_team_id: TEAM_IDS.wolves,
      away_team_id: TEAM_IDS.strikers,
      starts_at: kickoffAt(-6, 15, 30),
      venue: "Harbor Stadium",
      status: "completed",
      home_score: 2,
      away_score: 2,
      competition: "Premier Cup",
      referee: "A. Morales",
      attendance: 3640,
      summary:
        "Harbor Wolves and Apex Strikers shared the points in a thrilling 2-2 draw packed with late drama at Harbor Stadium. Noah Brooks and Samir Patel fired the hosts ahead twice in front of a roaring home crowd, even after defender Ivan Kolar saw red midway through the second half. Apex Strikers pushed relentlessly against ten men and salvaged a point through Leo Vance's curled 88th-minute strike.",
      team_stats: { possession: { home: 47, away: 53 }, shots: { home: 11, away: 15 }, shots_on_target: { home: 5, away: 7 }, passes: { home: 384, away: 446 }, corners: { home: 5, away: 6 } },
    },
    {
      id: "22222222-2222-2222-2222-222222222203",
      home_team_id: TEAM_IDS.solar,
      away_team_id: TEAM_IDS.thunder,
      starts_at: kickoffAt(-2, 19, 30),
      venue: "Solar Dome",
      status: "completed",
      home_score: 1,
      away_score: 2,
      competition: "City Shield",
      referee: "R. Kerr",
      attendance: 3190,
      summary:
        "Metro Thunder came from behind at Solar Dome to secure an impressive 2-1 away triumph over Solar United. Elena Morales converted a confident first-half penalty to put the hosts ahead, but Thunder's pace on the break proved decisive after the interval. Devon Cole struck twice from razor-sharp Kai Takahashi through-balls to turn the contest completely around.",
      team_stats: { possession: { home: 54, away: 46 }, shots: { home: 11, away: 13 }, shots_on_target: { home: 4, away: 7 }, passes: { home: 440, away: 376 }, corners: { home: 6, away: 5 } },
    },
    {
      id: "22222222-2222-2222-2222-222222222204",
      home_team_id: TEAM_IDS.strikers,
      away_team_id: TEAM_IDS.solar,
      starts_at: kickoffAt(2, 18, 0),
      venue: "Apex Arena",
      status: "upcoming",
      home_score: null,
      away_score: null,
      competition: "Premier Cup",
      summary: null,
      team_stats: {},
    },
    {
      id: "22222222-2222-2222-2222-222222222205",
      home_team_id: TEAM_IDS.wolves,
      away_team_id: TEAM_IDS.strikers,
      starts_at: kickoffAt(5, 19, 45),
      venue: "Harbor Stadium",
      status: "upcoming",
      home_score: null,
      away_score: null,
      competition: "Premier Cup",
      summary: null,
      team_stats: {},
    },
    {
      id: "22222222-2222-2222-2222-222222222206",
      home_team_id: TEAM_IDS.thunder,
      away_team_id: TEAM_IDS.solar,
      starts_at: kickoffAt(8, 16, 30),
      venue: "Thunder Park",
      status: "upcoming",
      home_score: null,
      away_score: null,
      competition: "City Shield",
      summary: null,
      team_stats: {},
    },
  ];
  const { error: extCheckErr } = await supabase
    .from("matches")
    .select("attendance, competition, referee")
    .limit(1);
  const hasExtendedMatches = !extCheckErr;

  const matchPayload = hasExtendedMatches
    ? matches
    : matches.map((m) => ({
        id: m.id,
        home_team_id: m.home_team_id,
        away_team_id: m.away_team_id,
        starts_at: m.starts_at,
        venue: m.venue,
        status: m.status,
        home_score: m.home_score,
        away_score: m.away_score,
        summary: m.summary,
        team_stats: m.team_stats,
      }));

  const { error: mErr } = await supabase.from("matches").upsert(matchPayload);
  if (mErr) throw mErr;

  const { count: trainingCount } = await supabase.from("trainings").select("*", { count: "exact", head: true });
  if (!trainingCount) {
    await supabase.from("trainings").insert([
      {
        team_id: TEAM_IDS.strikers,
        title: "High-Press & Finishing Drill",
        starts_at: kickoffAt(1, 16, 30),
        venue: "Apex Training Pitch B",
        coach_name: "Coach Alex Rivera",
        notes: "Bring turf boots and hydration packs. Focus on quick transitions.",
        exercises: ["15 min Dynamic Warmup & Mobility", "20 min Rondo 6v2 High-Tempo Passing", "25 min Wing Overlapping & 1-Touch Finishing", "20 min 8v8 Half-Pitch Pressing Scrimmage", "10 min Cool-down & Stretch"],
      },
      {
        team_id: TEAM_IDS.thunder,
        title: "Set-Piece & Defensive Shape",
        starts_at: kickoffAt(2, 17, 0),
        venue: "Thunder Park Field 1",
        coach_name: "Coach Alex Rivera",
        notes: "Video review 20 mins before pitch session.",
        exercises: ["12 min Ladder Agility & Sprint Starts", "20 min Back-Four Compactness Drill", "25 min Corner & Free-Kick Routines", "15 min Penalty Shootout Pressure Test"],
      },
      {
        team_id: TEAM_IDS.wolves,
        title: "Speed & Conditioning Circuit",
        starts_at: kickoffAt(3, 10, 30),
        venue: "Harbor Athletics Track",
        coach_name: "Coach Maya Lin",
        notes: "Heart-rate monitors required for all midfielders.",
        exercises: ["10 min Jog & Dynamic Stretch", "6x 40m Repeated Sprint Intervals", "20 min Box-to-Box Passing Combinations", "15 min Core & Injury Prevention Circuit"],
      },
      {
        team_id: TEAM_IDS.solar,
        title: "Open Fan-Day Tactical Session",
        starts_at: kickoffAt(4, 15, 0),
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
    { id: "55555555-5555-5555-5555-555555555511", name: "Apex Strikers vs Solar United — Match Ticket", category: "Match Tickets", price: 299, images: ["/images/post-tifo.jpg"], description: "Official stadium entry pass for next home match at Apex Arena (Kickoff 6:00 PM).", sizes: ["General Stand", "North Ultras", "VIP Box"], stock: 120 },
    { id: "55555555-5555-5555-5555-555555555512", name: "Metro Thunder vs Harbor Wolves — Match Ticket", category: "Match Tickets", price: 249, images: ["/images/stadium-announce.jpg"], description: "Single-match stadium pass for the derby clash under floodlights.", sizes: ["General Stand", "East Terrace", "VIP Box"], stock: 95 },
    { id: "55555555-5555-5555-5555-555555555513", name: "Premier Cup 2026 — Tournament Pass", category: "Cup Passes", price: 799, images: ["/images/post-celebration.jpg"], description: "All-access pass for every Premier Cup group & knockout fixture this season.", sizes: ["Standard Pass", "VIP Hospitality"], stock: 40 },
    { id: "55555555-5555-5555-5555-555555555514", name: "Champions Knockout Cup — Finals Ticket", category: "Cup Passes", price: 449, images: ["/images/post-sunset.jpg"], description: "Reserved seat for the Champions Knockout Cup Finals evening double-header.", sizes: ["General Stand", "Club Tier", "VIP Box"], stock: 60 },
    { id: "55555555-5555-5555-5555-555555555501", name: "Apex Strikers Home Jersey 26", category: "Jerseys", price: 1499, images: ["/images/prod-jersey-home.jpg"], description: "Breathable matchday jersey with moisture-wicking mesh panels and woven crest.", sizes: ["S", "M", "L", "XL"], stock: 35 },
    { id: "55555555-5555-5555-5555-555555555502", name: "Metro Thunder Away Jersey", category: "Jerseys", price: 1399, images: ["/images/prod-jersey-away.jpg"], description: "Electric midnight away kit built for stadium nights and street wear.", sizes: ["S", "M", "L", "XL"], stock: 28 },
    { id: "55555555-5555-5555-5555-555555555503", name: "Harbor Wolves Training Top", category: "Jerseys", price: 1199, images: ["/images/prod-jersey-away.jpg"], description: "Lightweight quarter-zip training jersey worn by the first team.", sizes: ["S", "M", "L", "XL"], stock: 20 },
    { id: "55555555-5555-5555-5555-555555555504", name: "Solar United Third Kit", category: "Jerseys", price: 1599, images: ["/images/prod-jersey-home.jpg"], description: "Limited edition supporter jersey with metallic crest detail.", sizes: ["M", "L", "XL"], stock: 15 },
    { id: "55555555-5555-5555-5555-555555555505", name: "FanZone Snapback Cap", category: "Caps", price: 599, images: ["/images/prod-cap.jpg"], description: "Structured 6-panel snapback with 3D embroidered FanZone bolt.", sizes: ["One Size"], stock: 50 },
    { id: "55555555-5555-5555-5555-555555555506", name: "Apex Strikers Dad Hat", category: "Caps", price: 549, images: ["/images/prod-cap.jpg"], description: "Washed cotton curved-brim cap with adjustable strap.", sizes: ["One Size"], stock: 42 },
    { id: "55555555-5555-5555-5555-555555555507", name: "Sideline Knit Beanie", category: "Caps", price: 499, images: ["/images/prod-cap.jpg"], description: "Warm ribbed knit beanie for chilly evening kickoffs.", sizes: ["One Size"], stock: 30 },
    { id: "55555555-5555-5555-5555-555555555508", name: "Matchday Ultras Scarf", category: "Accessories", price: 699, images: ["/images/prod-accessories.jpg"], description: "Double-sided jacquard stadium scarf with fringed ends.", sizes: ["One Size"], stock: 45 },
    { id: "55555555-5555-5555-5555-555555555509", name: "Insulated Club Bottle 750ml", category: "Accessories", price: 449, images: ["/images/prod-accessories.jpg"], description: "Matte stainless steel bottle keeping drinks cold for 24 hours.", sizes: ["750ml"], stock: 60 },
    { id: "55555555-5555-5555-5555-555555555510", name: "Gym Sack & Cleat Bag", category: "Accessories", price: 799, images: ["/images/prod-accessories.jpg"], description: "Water-resistant drawstring stadium bag with zip pocket.", sizes: ["One Size"], stock: 25 },
  ]);
}

async function main() {
  console.log("Ensuring Supabase Storage buckets...");
  for (const b of ["posts", "avatars", "products", "chat", "teams", "ads"]) {
    await supabase.storage.createBucket(b, { public: true }).catch(() => null);
  }

  console.log("Seeding FanZone catalog & matches...");
  await seedCatalogAndMatches();

  console.log("Creating/updating 32 demo & squad accounts...");
  const [{ error: posColErr }, { error: orgRoleErr }] = await Promise.all([
    supabase.from("profiles").select("position, shirt_number").limit(1),
    supabase.from("profiles").select("id").eq("role", "organizer").limit(1),
  ]);
  // Probe whether 'organizer' is allowed in profiles_role_check by checking match_availability migration presence too
  const [
    { error: availTblErr },
    { error: moneyColErr },
    { error: moneyLedgerErr },
    { error: teamMembersErr },
    { error: adsErr },
  ] = await Promise.all([
    supabase.from("match_availability").select("player_id").limit(1),
    supabase.from("profiles").select("money_balance").limit(1),
    supabase.from("money_ledger").select("id").limit(1),
    supabase.from("team_members").select("id").limit(1),
    supabase.from("ads").select("id").limit(1),
  ]);

  const schemaCaps = {
    hasPositionCols: !posColErr,
    hasOrganizerRole: !orgRoleErr && !availTblErr,
    hasMoneyWallet: !moneyColErr && !moneyLedgerErr,
    hasTeamsTab: !teamMembersErr,
    hasAdsSystem: !adsErr,
  };

  const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const existingUsersMap = new Map();
  for (const au of listData?.users || []) {
    if (au.email) existingUsersMap.set(au.email, au);
  }

  const users = [];
  const userByEmail = new Map();
  for (const u of DEMO_USERS) {
    const ensured = await ensureUser(u, existingUsersMap, schemaCaps);
    users.push(ensured);
    userByEmail.set(ensured.email, ensured);
  }

  const fan = userByEmail.get("fan@demo.com");
  const coach = userByEmail.get("coach@demo.com");
  const organizer = userByEmail.get("organizer@demo.com");
  const marcus = userByEmail.get("marcus@demo.com");
  const leo = userByEmail.get("leo@demo.com");
  const devon = userByEmail.get("devon@demo.com");
  const noah = userByEmail.get("noah@demo.com");
  const priya = userByEmail.get("priya@demo.com");
  const sam = userByEmail.get("sam@demo.com");
  const kai = userByEmail.get("kai@demo.com");
  const elena = userByEmail.get("elena@demo.com");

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
      { author_id: coach.id, body: "MATCHDAY CALLOUT: Gates open at 5:30 PM at Apex Arena! Scan the stadium gate QR codes for +50 FanZone points before kickoff.", media_type: "image", media_url: "/images/stadium-announce.jpg", is_announcement: true, is_pinned: true, is_reel: false, created_at: new Date(now - 2 * hr).toISOString() },
      { author_id: coach.id, body: "Open training this Sunday! Fans can watch the final 30-minute scrimmage from the East Stand and join the crossbar challenge.", media_type: "text", media_url: null, is_announcement: true, is_pinned: false, is_reel: false, created_at: new Date(now - 8 * hr).toISOString() },
      { author_id: marcus.id, body: "Two goals under the floodlights! Massive love to the North Stand for singing all 90 minutes.", media_type: "image", media_url: "/images/post-celebration.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 4 * hr).toISOString() },
      { author_id: priya.id, body: "Just picked up the new Apex Strikers 26 Home Jersey with my FanZone points discount. Cleanest crest yet!", media_type: "image", media_url: "/images/post-jersey.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 5 * hr).toISOString() },
      { author_id: fan.id, body: "Who else is heading to Apex Arena early for the pre-match fan zone? Drop your score predictions below!", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 6 * hr).toISOString() },
      { author_id: leo.id, body: "Recovery session done. Legs feel sharp for this weekend's clash against Solar United.", media_type: "image", media_url: "/images/post-training.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 10 * hr).toISOString() },
      { author_id: devon.id, body: "Back-to-back away wins for Metro Thunder! Team chemistry is peaking at the right time.", media_type: "image", media_url: "/images/post-thunder.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 12 * hr).toISOString() },
      { author_id: noah.id, body: "Tough 2-2 draw with Strikers, proud of how the Wolves battled until the final whistle.", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 15 * hr).toISOString() },
      { author_id: sam.id, body: "Golden hour over Thunder Park before kickoff. Nothing beats stadium sunsets.", media_type: "image", media_url: "/images/post-sunset.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 18 * hr).toISOString() },
      { author_id: kai.id, body: "Two assists in Solar Dome! Always scanning for Devon's diagonal runs.", media_type: "text", media_url: null, is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 20 * hr).toISOString() },
      { author_id: elena.id, body: "Solar United fans: meet at Gate C 45 minutes before kickoff for the tifo setup!", media_type: "image", media_url: "/images/post-tifo.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 22 * hr).toISOString() },
      { author_id: organizer.id, body: "Club Merch Update: Limited edition Matchday Ultras Scarves are back in stock in the FanZone Store — use your QR points for up to 20% off!", media_type: "text", media_url: null, is_announcement: true, is_pinned: false, is_reel: false, created_at: new Date(now - 26 * hr).toISOString() },
      { author_id: priya.id, body: "Pre-match drum rehearsal sounding loud! Bring your voices on Saturday.", media_type: "image", media_url: "/images/post-drums.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 30 * hr).toISOString() },
      { author_id: marcus.id, body: "Top-bins free-kick practice after training today. Putting in the extra reps.", media_type: "image", media_url: "/images/post-freekick.jpg", is_announcement: false, is_pinned: false, is_reel: false, created_at: new Date(now - 34 * hr).toISOString() },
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

  // Check if new chat_system.sql tables exist; if not, keep legacy basic chat rooms seeded when empty
  const { error: chatSysErr } = await supabase.from("room_reads").select("room_id").limit(1);
  if (chatSysErr) {
    const { count: roomCount } = await supabase.from("chat_rooms").select("*", { count: "exact", head: true });
    if (!roomCount) {
      await supabase
        .from("chat_rooms")
        .insert([
          { name: "Apex Strikers Locker", type: "team", team_id: TEAM_IDS.strikers, description: "Official Apex Strikers squad lounge.", is_public: false, created_by: coach.id },
          { name: "Match Day Chants", type: "clan", team_id: TEAM_IDS.strikers, description: "Chants and matchday meetups.", is_public: true, created_by: priya.id },
        ]);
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
          created_by: organizer.id,
        },
        {
          token: "EXPIRED20",
          points: 20,
          match_id: "22222222-2222-2222-2222-222222222201",
          expires_at: new Date(now - 2 * day).toISOString(),
          max_uses: 100,
          created_by: organizer.id,
        },
        {
          token: "MAXED10",
          points: 10,
          match_id: "22222222-2222-2222-2222-222222222202",
          expires_at: new Date(now + 10 * day).toISOString(),
          max_uses: 1,
          created_by: organizer.id,
        },
      ])
      .select();
    if (qrErr) throw qrErr;

    const maxedQr = qrRows?.find((q) => q.token === "MAXED10");
    if (maxedQr) {
      await supabase.from("qr_scans").insert({ user_id: priya.id, qr_id: maxedQr.id });
    }
  }

  // Seed rich Match Stats, Events, Lineups, Fan Engagement & Upcoming Availability
  console.log("Seeding match stats, events, lineups, fan votes & availability...");
  await seedMatchDetailsAndAvailability(userByEmail, users, schemaCaps);

  console.log("Seed complete!");
  console.log("Demo Fan:       fan@demo.com / demo1234");
  console.log("Demo Player:    player@demo.com / demo1234");
  console.log("Demo Coach:     coach@demo.com / demo1234");
  console.log("Demo Organizer: organizer@demo.com / demo1234");
  console.log("Active QR Token: FANZONE50 (50 pts)");
}

async function seedMatchDetailsAndAvailability(userByEmail, users, schemaCaps) {
  const fan = userByEmail.get("fan@demo.com");
  const demoPlayer = userByEmail.get("player@demo.com");
  const coach = userByEmail.get("coach@demo.com");
  const organizer = userByEmail.get("organizer@demo.com");
  const marcus = userByEmail.get("marcus@demo.com");
  const leo = userByEmail.get("leo@demo.com");
  const devon = userByEmail.get("devon@demo.com");
  const noah = userByEmail.get("noah@demo.com");
  const priya = userByEmail.get("priya@demo.com");
  const sam = userByEmail.get("sam@demo.com");
  const kai = userByEmail.get("kai@demo.com");
  const elena = userByEmail.get("elena@demo.com");
  const adrian = userByEmail.get("adrian@demo.com");
  const jonas = userByEmail.get("jonas@demo.com");
  const liam = userByEmail.get("liam@demo.com");
  const darius = userByEmail.get("darius@demo.com");
  const andre = userByEmail.get("andre@demo.com");
  const henrik = userByEmail.get("henrik@demo.com");
  const yusuf = userByEmail.get("yusuf@demo.com");
  const kenji = userByEmail.get("kenji@demo.com");
  const victor = userByEmail.get("victor@demo.com");
  const cole = userByEmail.get("cole@demo.com");
  const mateo = userByEmail.get("mateo@demo.com");

  const M1 = "22222222-2222-2222-2222-222222222201";
  const M2 = "22222222-2222-2222-2222-222222222202";
  const M3 = "22222222-2222-2222-2222-222222222203";
  const M4 = "22222222-2222-2222-2222-222222222204";
  const M5 = "22222222-2222-2222-2222-222222222205";

  // Check migration exists
  const { error: checkErr } = await supabase.from("match_availability").select("player_id").limit(1);
  if (checkErr) {
    console.warn(
      `\n[Partial Seed] Demo users & fixtures seeded! To also populate match_events, team_stats, lineups & availability, run supabase/migrations/roles_availability.sql in Supabase SQL Editor and re-run \`npm run seed\`. (${checkErr.message})\n`
    );
    return;
  }

  // Ensure at least 1 announcement authored by Organizer exists on existing DBs
  const { count: orgAnnCount } = await supabase
    .from("posts")
    .select("*", { count: "exact", head: true })
    .eq("author_id", organizer.id)
    .eq("is_announcement", true);
  if (!orgAnnCount) {
    await supabase.from("posts").insert({
      author_id: organizer.id,
      body: "Club Merch Update: Limited edition Matchday Ultras Scarves are back in stock in the FanZone Store — use your QR points for up to 20% off!",
      media_type: "text",
      media_url: null,
      is_announcement: true,
      is_pinned: false,
      is_reel: false,
    });
  }

  // Set Player of the Match on completed matches
  await Promise.all([
    supabase
      .from("matches")
      .update({
        player_of_match_id: marcus.id,
        pom_reason: "Clinical brace and relentless pressing across all 90 minutes.",
      })
      .eq("id", M1),
    supabase
      .from("matches")
      .update({
        player_of_match_id: leo.id,
        pom_reason: "Controlled midfield tempo and curled home the 88th-minute equalizer.",
      })
      .eq("id", M2),
    supabase
      .from("matches")
      .update({
        player_of_match_id: devon.id,
        pom_reason: "Two razor-sharp strikes on the break to steal all three away points.",
      })
      .eq("id", M3),
  ]);

  // 10-stat Team Comparison rows
  await supabase.from("match_team_stats").upsert(
    [
      { match_id: M1, team_id: TEAM_IDS.strikers, possession: 58, shots: 16, shots_on_target: 8, passes: 482, pass_accuracy: 86, corners: 7, fouls: 9, yellow_cards: 1, red_cards: 0, offsides: 2 },
      { match_id: M1, team_id: TEAM_IDS.thunder, possession: 42, shots: 9, shots_on_target: 3, passes: 345, pass_accuracy: 79, corners: 4, fouls: 13, yellow_cards: 2, red_cards: 0, offsides: 1 },
      { match_id: M2, team_id: TEAM_IDS.wolves, possession: 47, shots: 11, shots_on_target: 5, passes: 384, pass_accuracy: 81, corners: 5, fouls: 14, yellow_cards: 1, red_cards: 1, offsides: 2 },
      { match_id: M2, team_id: TEAM_IDS.strikers, possession: 53, shots: 15, shots_on_target: 7, passes: 446, pass_accuracy: 85, corners: 6, fouls: 10, yellow_cards: 1, red_cards: 0, offsides: 3 },
      { match_id: M3, team_id: TEAM_IDS.solar, possession: 54, shots: 11, shots_on_target: 4, passes: 440, pass_accuracy: 83, corners: 6, fouls: 11, yellow_cards: 1, red_cards: 0, offsides: 1 },
      { match_id: M3, team_id: TEAM_IDS.thunder, possession: 46, shots: 13, shots_on_target: 7, passes: 376, pass_accuracy: 80, corners: 5, fouls: 10, yellow_cards: 1, red_cards: 0, offsides: 2 },
    ],
    { onConflict: "match_id,team_id" }
  );

  // Refresh events, player_stats, and lineups cleanly for M1, M2, M3
  const completedIds = [M1, M2, M3];
  await Promise.all([
    supabase.from("match_events").delete().in("match_id", completedIds),
    supabase.from("player_stats").delete().in("match_id", completedIds),
    supabase.from("lineups").delete().in("match_id", completedIds),
  ]);

  const events = [
    // M1: Apex Strikers 3 - 1 Metro Thunder
    { match_id: M1, minute: 14, type: "goal", team_id: TEAM_IDS.strikers, player_name: "Marcus Silva", player_id: marcus.id, related_player_name: "Tariq Reed", note: "Low drive into the bottom corner" },
    { match_id: M1, minute: 34, type: "yellow", team_id: TEAM_IDS.thunder, player_name: "Cole Mercer", player_id: null, related_player_name: null, note: "Late challenge on the wing" },
    { match_id: M1, minute: 41, type: "goal", team_id: TEAM_IDS.thunder, player_name: "Devon Cole", player_id: devon.id, related_player_name: "Kai Takahashi", note: "Header from six yards" },
    { match_id: M1, minute: 52, type: "yellow", team_id: TEAM_IDS.strikers, player_name: "Jonas Becker", player_id: null, related_player_name: null, note: "Tactical pull-back" },
    { match_id: M1, minute: 63, type: "goal", team_id: TEAM_IDS.strikers, player_name: "Leo Vance", player_id: leo.id, related_player_name: "Tariq Reed", note: "Sweeping counter-attack finish" },
    { match_id: M1, minute: 69, type: "sub_out", team_id: TEAM_IDS.thunder, player_name: "Luca Rossi", player_id: null, related_player_name: "Omar Diaz", note: null },
    { match_id: M1, minute: 69, type: "sub_in", team_id: TEAM_IDS.thunder, player_name: "Omar Diaz", player_id: null, related_player_name: "Luca Rossi", note: null },
    { match_id: M1, minute: 74, type: "sub_out", team_id: TEAM_IDS.strikers, player_name: "Henrik Lind", player_id: null, related_player_name: "Mateo Alvarez", note: null },
    { match_id: M1, minute: 74, type: "sub_in", team_id: TEAM_IDS.strikers, player_name: "Mateo Alvarez", player_id: null, related_player_name: "Henrik Lind", note: null },
    { match_id: M1, minute: 79, type: "yellow", team_id: TEAM_IDS.thunder, player_name: "Mateo Cruz", player_id: null, related_player_name: null, note: "Dissent" },
    { match_id: M1, minute: 82, type: "goal", team_id: TEAM_IDS.strikers, player_name: "Marcus Silva", player_id: marcus.id, related_player_name: "Leo Vance", note: "Composed finish under the keeper" },

    // M2: Harbor Wolves 2 - 2 Apex Strikers
    { match_id: M2, minute: 19, type: "goal", team_id: TEAM_IDS.wolves, player_name: "Noah Brooks", player_id: noah.id, related_player_name: "Hugo Lindqvist", note: "Glancing header off corner" },
    { match_id: M2, minute: 31, type: "yellow", team_id: TEAM_IDS.wolves, player_name: "Ivan Kolar", player_id: null, related_player_name: null, note: "Holding midfield challenge" },
    { match_id: M2, minute: 38, type: "goal", team_id: TEAM_IDS.strikers, player_name: "Marcus Silva", player_id: marcus.id, related_player_name: "Leo Vance", note: "First-time volley" },
    { match_id: M2, minute: 56, type: "goal", team_id: TEAM_IDS.wolves, player_name: "Samir Patel", player_id: null, related_player_name: "Noah Brooks", note: "Driven strike from 18 yards" },
    { match_id: M2, minute: 64, type: "red", team_id: TEAM_IDS.wolves, player_name: "Ivan Kolar", player_id: null, related_player_name: null, note: "Denied clear goalscoring opportunity" },
    { match_id: M2, minute: 71, type: "yellow", team_id: TEAM_IDS.strikers, player_name: "Jonas Becker", player_id: null, related_player_name: null, note: "High boot" },
    { match_id: M2, minute: 72, type: "sub_out", team_id: TEAM_IDS.strikers, player_name: "Henrik Lind", player_id: null, related_player_name: "Mateo Alvarez", note: null },
    { match_id: M2, minute: 72, type: "sub_in", team_id: TEAM_IDS.strikers, player_name: "Mateo Alvarez", player_id: null, related_player_name: "Henrik Lind", note: null },
    { match_id: M2, minute: 76, type: "sub_out", team_id: TEAM_IDS.wolves, player_name: "Samir Patel", player_id: null, related_player_name: "Theo Novak", note: null },
    { match_id: M2, minute: 76, type: "sub_in", team_id: TEAM_IDS.wolves, player_name: "Theo Novak", player_id: null, related_player_name: "Samir Patel", note: null },
    { match_id: M2, minute: 88, type: "goal", team_id: TEAM_IDS.strikers, player_name: "Leo Vance", player_id: leo.id, related_player_name: "Tariq Reed", note: "Curled into the top-right corner" },

    // M3: Solar United 1 - 2 Metro Thunder
    { match_id: M3, minute: 27, type: "penalty", team_id: TEAM_IDS.solar, player_name: "Elena Morales", player_id: elena.id, related_player_name: null, note: "Sent keeper the wrong way" },
    { match_id: M3, minute: 39, type: "yellow", team_id: TEAM_IDS.solar, player_name: "Lucas Grant", player_id: null, related_player_name: null, note: "Clipped winger" },
    { match_id: M3, minute: 54, type: "goal", team_id: TEAM_IDS.thunder, player_name: "Devon Cole", player_id: devon.id, related_player_name: "Kai Takahashi", note: "Clinical breakaway" },
    { match_id: M3, minute: 66, type: "sub_out", team_id: TEAM_IDS.solar, player_name: "Lucas Grant", player_id: null, related_player_name: "Nico Perez", note: null },
    { match_id: M3, minute: 66, type: "sub_in", team_id: TEAM_IDS.solar, player_name: "Nico Perez", player_id: null, related_player_name: "Lucas Grant", note: null },
    { match_id: M3, minute: 73, type: "yellow", team_id: TEAM_IDS.thunder, player_name: "Mateo Cruz", player_id: null, related_player_name: null, note: "Time wasting" },
    { match_id: M3, minute: 78, type: "sub_out", team_id: TEAM_IDS.thunder, player_name: "Toby Park", player_id: null, related_player_name: "Zane Sterling", note: null },
    { match_id: M3, minute: 78, type: "sub_in", team_id: TEAM_IDS.thunder, player_name: "Zane Sterling", player_id: null, related_player_name: "Toby Park", note: null },
    { match_id: M3, minute: 84, type: "goal", team_id: TEAM_IDS.thunder, player_name: "Devon Cole", player_id: devon.id, related_player_name: "Kai Takahashi", note: "Cool finish across goal" },
  ];
  const { error: evErr } = await supabase.from("match_events").insert(events);
  if (evErr) throw evErr;

  const squadStrikers = (matchId, minutesMap, statsMap) => [
    { name: "Adrian Vega", pos: "GK", num: 1, starter: true, pid: null },
    { name: "Jonas Becker", pos: "DEF", num: 4, starter: true, pid: null },
    { name: "Liam O'Connor", pos: "DEF", num: 5, starter: true, pid: null },
    { name: "Darius Wright", pos: "DEF", num: 2, starter: true, pid: null },
    { name: "Andre Santos", pos: "DEF", num: 3, starter: true, pid: null },
    { name: "Tariq Reed", pos: "MID", num: 8, starter: true, pid: null },
    { name: "Leo Vance", pos: "MID", num: 10, starter: true, pid: leo.id },
    { name: "Henrik Lind", pos: "MID", num: 6, starter: true, pid: null },
    { name: "Yusuf Hassan", pos: "FWD", num: 7, starter: true, pid: null },
    { name: "Marcus Silva", pos: "FWD", num: 9, starter: true, pid: marcus.id },
    { name: "Kenji Sato", pos: "FWD", num: 11, starter: true, pid: null },
    { name: "Mateo Alvarez", pos: "MID", num: 14, starter: false, pid: null },
  ].map((p) => ({
    match_id: matchId,
    team_id: TEAM_IDS.strikers,
    player_name: p.name,
    player_id: p.pid,
    position: p.pos,
    minutes: minutesMap[p.name] ?? 90,
    goals: statsMap[p.name]?.g ?? 0,
    assists: statsMap[p.name]?.a ?? 0,
    rating: statsMap[p.name]?.r ?? 7.1,
    shirt_number: p.num,
    starter: p.starter,
  }));

  const squadThunder = (matchId, minutesMap, statsMap) => [
    { name: "Victor Holm", pos: "GK", num: 1, starter: true, pid: null },
    { name: "Cole Mercer", pos: "DEF", num: 4, starter: true, pid: null },
    { name: "Mateo Cruz", pos: "DEF", num: 5, starter: true, pid: null },
    { name: "Benji Vance", pos: "DEF", num: 2, starter: true, pid: null },
    { name: "Iker Solis", pos: "DEF", num: 3, starter: true, pid: null },
    { name: "Kai Takahashi", pos: "MID", num: 8, starter: true, pid: kai.id },
    { name: "Luca Rossi", pos: "MID", num: 6, starter: true, pid: null },
    { name: "Toby Park", pos: "MID", num: 10, starter: true, pid: null },
    { name: "Devon Cole", pos: "FWD", num: 7, starter: true, pid: devon.id },
    { name: "Jalen Ortiz", pos: "FWD", num: 9, starter: true, pid: null },
    { name: "Soren Bell", pos: "FWD", num: 11, starter: true, pid: null },
    { name: "Omar Diaz", pos: "MID", num: 16, starter: false, pid: null },
  ].map((p) => ({
    match_id: matchId,
    team_id: TEAM_IDS.thunder,
    player_name: p.name,
    player_id: p.pid,
    position: p.pos,
    minutes: minutesMap[p.name] ?? 90,
    goals: statsMap[p.name]?.g ?? 0,
    assists: statsMap[p.name]?.a ?? 0,
    rating: statsMap[p.name]?.r ?? 6.8,
    shirt_number: p.num,
    starter: p.starter,
  }));

  const squadWolves = (matchId, minutesMap, statsMap) => [
    { name: "Emil Berg", pos: "GK", num: 1, starter: true, pid: null },
    { name: "Ivan Kolar", pos: "DEF", num: 4, starter: true, pid: null },
    { name: "Owen Clarke", pos: "DEF", num: 5, starter: true, pid: null },
    { name: "Caleb Shaw", pos: "DEF", num: 2, starter: true, pid: null },
    { name: "Niko Petrov", pos: "DEF", num: 3, starter: true, pid: null },
    { name: "Hugo Lindqvist", pos: "MID", num: 8, starter: true, pid: null },
    { name: "Samir Patel", pos: "MID", num: 10, starter: true, pid: null },
    { name: "Tarek Haddad", pos: "MID", num: 6, starter: true, pid: null },
    { name: "Noah Brooks", pos: "FWD", num: 9, starter: true, pid: noah.id },
    { name: "Rafael Costa", pos: "FWD", num: 7, starter: true, pid: null },
    { name: "Dylan Foley", pos: "FWD", num: 11, starter: true, pid: null },
    { name: "Theo Novak", pos: "MID", num: 15, starter: false, pid: null },
  ].map((p) => ({
    match_id: matchId,
    team_id: TEAM_IDS.wolves,
    player_name: p.name,
    player_id: p.pid,
    position: p.pos,
    minutes: minutesMap[p.name] ?? 90,
    goals: statsMap[p.name]?.g ?? 0,
    assists: statsMap[p.name]?.a ?? 0,
    rating: statsMap[p.name]?.r ?? 7.0,
    shirt_number: p.num,
    starter: p.starter,
  }));

  const squadSolar = (matchId, minutesMap, statsMap) => [
    { name: "Milo Foster", pos: "GK", num: 1, starter: true, pid: null },
    { name: "Lucas Grant", pos: "DEF", num: 4, starter: true, pid: null },
    { name: "Bruno Silva", pos: "DEF", num: 5, starter: true, pid: null },
    { name: "Zac Meyer", pos: "DEF", num: 2, starter: true, pid: null },
    { name: "Ayo Adeyemi", pos: "DEF", num: 3, starter: true, pid: null },
    { name: "Rohan Verma", pos: "MID", num: 8, starter: true, pid: null },
    { name: "Kieran Gallagher", pos: "MID", num: 6, starter: true, pid: null },
    { name: "Gael Navarro", pos: "MID", num: 10, starter: true, pid: null },
    { name: "Elena Morales", pos: "FWD", num: 9, starter: true, pid: elena.id },
    { name: "Tariq Al-Mansoor", pos: "FWD", num: 7, starter: true, pid: null },
    { name: "Luka Horvat", pos: "FWD", num: 11, starter: true, pid: null },
    { name: "Nico Perez", pos: "DEF", num: 12, starter: false, pid: null },
  ].map((p) => ({
    match_id: matchId,
    team_id: TEAM_IDS.solar,
    player_name: p.name,
    player_id: p.pid,
    position: p.pos,
    minutes: minutesMap[p.name] ?? 90,
    goals: statsMap[p.name]?.g ?? 0,
    assists: statsMap[p.name]?.a ?? 0,
    rating: statsMap[p.name]?.r ?? 6.9,
    shirt_number: p.num,
    starter: p.starter,
  }));

  const allPlayerTemplates = [
    ...squadStrikers(M1, { "Henrik Lind": 74, "Mateo Alvarez": 16 }, {
      "Marcus Silva": { g: 2, a: 0, r: 9.1 },
      "Leo Vance": { g: 1, a: 1, r: 8.6 },
      "Tariq Reed": { g: 0, a: 2, r: 8.2 },
      "Jonas Becker": { g: 0, a: 0, r: 7.6 },
      "Adrian Vega": { g: 0, a: 0, r: 7.5 },
      "Yusuf Hassan": { g: 0, a: 0, r: 7.4 },
      "Kenji Sato": { g: 0, a: 0, r: 7.3 },
      "Liam O'Connor": { g: 0, a: 0, r: 7.2 },
      "Andre Santos": { g: 0, a: 0, r: 7.1 },
      "Darius Wright": { g: 0, a: 0, r: 7.0 },
      "Henrik Lind": { g: 0, a: 0, r: 6.9 },
      "Mateo Alvarez": { g: 0, a: 0, r: 6.6 },
    }),
    ...squadThunder(M1, { "Luca Rossi": 69, "Omar Diaz": 21 }, {
      "Devon Cole": { g: 1, a: 0, r: 7.8 },
      "Kai Takahashi": { g: 0, a: 1, r: 7.3 },
      "Victor Holm": { g: 0, a: 0, r: 7.0 },
      "Jalen Ortiz": { g: 0, a: 0, r: 6.9 },
      "Toby Park": { g: 0, a: 0, r: 6.8 },
      "Cole Mercer": { g: 0, a: 0, r: 6.4 },
      "Mateo Cruz": { g: 0, a: 0, r: 6.2 },
      "Luca Rossi": { g: 0, a: 0, r: 6.3 },
      "Omar Diaz": { g: 0, a: 0, r: 6.5 },
    }),
    ...squadWolves(M2, { "Ivan Kolar": 64, "Samir Patel": 76, "Theo Novak": 14 }, {
      "Noah Brooks": { g: 1, a: 1, r: 8.5 },
      "Samir Patel": { g: 1, a: 0, r: 7.9 },
      "Hugo Lindqvist": { g: 0, a: 1, r: 7.5 },
      "Emil Berg": { g: 0, a: 0, r: 7.4 },
      "Owen Clarke": { g: 0, a: 0, r: 7.2 },
      "Ivan Kolar": { g: 0, a: 0, r: 5.6 },
      "Theo Novak": { g: 0, a: 0, r: 6.5 },
    }),
    ...squadStrikers(M2, { "Henrik Lind": 72, "Mateo Alvarez": 18 }, {
      "Leo Vance": { g: 1, a: 1, r: 8.8 },
      "Marcus Silva": { g: 1, a: 0, r: 8.3 },
      "Tariq Reed": { g: 0, a: 1, r: 7.8 },
      "Adrian Vega": { g: 0, a: 0, r: 7.3 },
      "Jonas Becker": { g: 0, a: 0, r: 7.1 },
      "Mateo Alvarez": { g: 0, a: 0, r: 6.8 },
    }),
    ...squadSolar(M3, { "Lucas Grant": 66, "Nico Perez": 24 }, {
      "Elena Morales": { g: 1, a: 0, r: 8.1 },
      "Rohan Verma": { g: 0, a: 0, r: 7.5 },
      "Gael Navarro": { g: 0, a: 0, r: 7.3 },
      "Milo Foster": { g: 0, a: 0, r: 7.2 },
      "Lucas Grant": { g: 0, a: 0, r: 6.4 },
      "Nico Perez": { g: 0, a: 0, r: 6.7 },
    }),
    ...squadThunder(M3, { "Toby Park": 78, "Zane Sterling": 12 }, {
      "Devon Cole": { g: 2, a: 0, r: 9.0 },
      "Kai Takahashi": { g: 0, a: 2, r: 8.4 },
      "Mateo Cruz": { g: 0, a: 0, r: 7.5 },
      "Victor Holm": { g: 0, a: 0, r: 7.6 },
      "Jalen Ortiz": { g: 0, a: 0, r: 7.2 },
      "Toby Park": { g: 0, a: 0, r: 7.0 },
    }),
  ];

  const playerStatsPayload = allPlayerTemplates.map((p) => ({
    match_id: p.match_id,
    team_id: p.team_id,
    player_name: p.player_name,
    player_id: p.player_id,
    position: p.position,
    minutes: p.minutes,
    goals: p.goals,
    assists: p.assists,
    rating: p.rating,
  }));
  const { error: psErr } = await supabase.from("player_stats").insert(playerStatsPayload);
  if (psErr) throw psErr;

  const lineupPayload = allPlayerTemplates
    .filter((p) => p.match_id === M1 || p.match_id === M2)
    .map((p) => ({
      match_id: p.match_id,
      team_id: p.team_id,
      player_name: p.player_name,
      position: p.position,
      is_starter: p.starter,
      shirt_number: p.shirt_number,
    }));
  const { error: lnErr } = await supabase.from("lineups").insert(lineupPayload);
  if (lnErr) throw lnErr;

  // Fan Ratings (10 per completed match)
  const sampleTen = users.slice(0, 10);
  const ratingsPayload = [
    ...sampleTen.map((u, idx) => ({ match_id: M1, user_id: u.id, stars: idx % 3 === 0 ? 4 : 5 })),
    ...sampleTen.map((u, idx) => ({ match_id: M2, user_id: u.id, stars: idx % 2 === 0 ? 5 : 4 })),
    ...sampleTen.map((u, idx) => ({ match_id: M3, user_id: u.id, stars: idx % 4 === 0 ? 3 : 4 })),
  ];
  await supabase.from("match_ratings").upsert(ratingsPayload, { onConflict: "match_id,user_id" });

  // Fan POTM Votes (10 per completed match)
  const votesPayload = [
    ...sampleTen.map((u, idx) => ({
      match_id: M1,
      user_id: u.id,
      player_name: idx < 6 ? "Marcus Silva" : idx < 9 ? "Leo Vance" : "Tariq Reed",
    })),
    ...sampleTen.map((u, idx) => ({
      match_id: M2,
      user_id: u.id,
      player_name: idx < 5 ? "Leo Vance" : idx < 8 ? "Noah Brooks" : "Marcus Silva",
    })),
    ...sampleTen.map((u, idx) => ({
      match_id: M3,
      user_id: u.id,
      player_name: idx < 6 ? "Devon Cole" : idx < 9 ? "Kai Takahashi" : "Elena Morales",
    })),
  ];
  await supabase.from("match_votes").upsert(votesPayload, { onConflict: "match_id,user_id" });

  // Match Comments
  const { count: mcCount } = await supabase
    .from("match_comments")
    .select("*", { count: "exact", head: true });
  if (!mcCount) {
    const now = Date.now();
    await supabase.from("match_comments").insert([
      { match_id: M1, user_id: priya.id, body: "North Stand atmosphere was electric all 90 minutes! Marcus & Leo link-up was unreal.", created_at: new Date(now - 3600000 * 6).toISOString() },
      { match_id: M1, user_id: fan.id, body: "Tariq Reed quietly dropped two assists from deep midfield. Huge performance.", created_at: new Date(now - 3600000 * 4).toISOString() },
      { match_id: M1, user_id: coach.id, body: "Proud of the second-half pressing shape. Recovery session tomorrow at 4:30 PM!", created_at: new Date(now - 3600000 * 2).toISOString() },
      { match_id: M2, user_id: noah.id, body: "Brutal to concede in the 88th down to 10 men, massive shift by our back line.", created_at: new Date(now - 3600000 * 5).toISOString() },
      { match_id: M2, user_id: leo.id, body: "Harbor Stadium is never an easy place to play. Glad the equalizer found the top corner!", created_at: new Date(now - 3600000 * 3).toISOString() },
      { match_id: M2, user_id: sam.id, body: "Best match of the season so far, non-stop end-to-end drama.", created_at: new Date(now - 3600000 * 1).toISOString() },
      { match_id: M3, user_id: devon.id, body: "Kai's vision unlocked Solar Dome twice in the second half. Big three points!", created_at: new Date(now - 3600000 * 4).toISOString() },
      { match_id: M3, user_id: elena.id, body: "Fair play to Thunder on the counter, we'll bounce back at Apex Arena.", created_at: new Date(now - 3600000 * 2).toISOString() },
      { match_id: M3, user_id: sam.id, body: "Away section sounded louder than the home stands after the 84th minute!", created_at: new Date(now - 3600000 * 1).toISOString() },
    ]);
  }

  // Tagged Fan Moments posts (2 per completed match)
  const { count: taggedCount } = await supabase
    .from("posts")
    .select("*", { count: "exact", head: true })
    .not("match_id", "is", null);

  if (!taggedCount) {
    const now = Date.now();
    await supabase.from("posts").insert([
      {
        author_id: marcus.id,
        body: "Still buzzing from that 3-1 win over Metro Thunder! Thank you Apex fans!",
        media_type: "image",
        media_url: "/images/post-celebration.jpg",
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M1,
        created_at: new Date(now - 3600000 * 20).toISOString(),
      },
      {
        author_id: priya.id,
        body: "Front row view for Marcus Silva's 82nd-minute dagger against Thunder!",
        media_type: "image",
        media_url: "/images/post-tifo.jpg",
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M1,
        created_at: new Date(now - 3600000 * 19).toISOString(),
      },
      {
        author_id: leo.id,
        body: "88th minute equalizer away at Harbor Stadium — never stop believing!",
        media_type: "image",
        media_url: "/images/post-freekick.jpg",
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M2,
        created_at: new Date(now - 3600000 * 14).toISOString(),
      },
      {
        author_id: noah.id,
        body: "Harbor Wolves left everything on the pitch for that 2-2 battle.",
        media_type: "text",
        media_url: null,
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M2,
        created_at: new Date(now - 3600000 * 13).toISOString(),
      },
      {
        author_id: devon.id,
        body: "Brace at Solar Dome! Metro Thunder travelling fans brought the noise.",
        media_type: "image",
        media_url: "/images/post-thunder.jpg",
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M3,
        created_at: new Date(now - 3600000 * 9).toISOString(),
      },
      {
        author_id: sam.id,
        body: "Sunset warmups before Solar vs Thunder — what a comeback victory!",
        media_type: "image",
        media_url: "/images/post-sunset.jpg",
        is_announcement: false,
        is_pinned: false,
        is_reel: false,
        match_id: M3,
        created_at: new Date(now - 3600000 * 8).toISOString(),
      },
    ]);
  }

  // Upcoming Match Availability (6 playing, 2 not playing, 3 no reply including demoPlayer on M4!)
  await supabase.from("match_availability").delete().in("match_id", [M4, M5]);
  const nowIso = new Date().toISOString();
  const availRows = [
    // M4: Apex Strikers vs Solar United (Strikers: 6 playing, 2 not_playing, 3 no reply including player@demo.com)
    { match_id: M4, player_id: marcus.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: leo.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: adrian.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: jonas.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: liam.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: darius.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M4, player_id: henrik.id, status: "not_playing", reason: "Injury", responded_at: nowIso },
    { match_id: M4, player_id: andre.id, status: "not_playing", reason: "Travel", responded_at: nowIso },
    // Left unanswered on M4: demoPlayer (player@demo.com), yusuf, kenji -> 3 no reply!

    // M5: Harbor Wolves vs Apex Strikers (6 playing, 2 not_playing, 3 no reply)
    { match_id: M5, player_id: demoPlayer.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: marcus.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: leo.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: adrian.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: jonas.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: kenji.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: M5, player_id: yusuf.id, status: "not_playing", reason: "Injury", responded_at: nowIso },
    { match_id: M5, player_id: liam.id, status: "not_playing", reason: "Personal", responded_at: nowIso },
    { match_id: M5, player_id: noah.id, status: "playing", reason: null, responded_at: nowIso },

    // M6 Metro Thunder sample availability for Organizer view
    { match_id: "22222222-2222-2222-2222-222222222206", player_id: devon.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: "22222222-2222-2222-2222-222222222206", player_id: kai.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: "22222222-2222-2222-2222-222222222206", player_id: victor.id, status: "playing", reason: null, responded_at: nowIso },
    { match_id: "22222222-2222-2222-2222-222222222206", player_id: cole.id, status: "not_playing", reason: "Travel", responded_at: nowIso },
    { match_id: "22222222-2222-2222-2222-222222222206", player_id: mateo.id, status: "playing", reason: null, responded_at: nowIso },
  ];

  const { error: avErr } = await supabase
    .from("match_availability")
    .upsert(availRows, { onConflict: "match_id,player_id" });
  if (avErr) throw avErr;

  await seedRoleBasedChatSystem(userByEmail, schemaCaps);
}

async function seedRoleBasedChatSystem(userByEmail, schemaCaps) {
  const { error: chatChk } = await supabase.from("room_reads").select("room_id").limit(1);
  if (chatChk) {
    console.warn(
      `\n[Partial Seed] Run supabase/migrations/chat_system.sql in Supabase SQL Editor and re-run \`npm run seed\` to populate the 7-room chat system. (${chatChk.message})\n`
    );
    return;
  }

  console.log("Seeding 7-room role-based chat system...");
  const fan = userByEmail.get("fan@demo.com");
  const demoPlayer = userByEmail.get("player@demo.com");
  const coach = userByEmail.get("coach@demo.com");
  const organizer = userByEmail.get("organizer@demo.com");
  const marcus = userByEmail.get("marcus@demo.com");
  const leo = userByEmail.get("leo@demo.com");
  const adrian = userByEmail.get("adrian@demo.com");
  const jonas = userByEmail.get("jonas@demo.com");
  const priya = userByEmail.get("priya@demo.com");
  const sam = userByEmail.get("sam@demo.com");
  const elena = userByEmail.get("elena@demo.com");
  const nina = userByEmail.get("nina@demo.com");
  const owen = userByEmail.get("owen@demo.com");
  const devon = userByEmail.get("devon@demo.com");
  const noah = userByEmail.get("noah@demo.com");
  const kai = userByEmail.get("kai@demo.com");

  const M1 = "22222222-2222-2222-2222-222222222201";
  const M4 = "22222222-2222-2222-2222-222222222204";
  const now = Date.now();
  const min = 60_000;
  const hr = 3_600_000;

  // Ensure singleton official & coaches_desk + team + team_announce + match rooms exist
  await supabase.rpc("ensure_singleton_chat_rooms");
  await supabase.rpc("ensure_team_chat_rooms", { p_team_id: TEAM_IDS.strikers });

  const [{ data: officialRoom }, { data: deskRoom }, { data: teamRoom }, { data: announceRoom }, { data: openMatchRoom }, { data: closedMatchRoom }] =
    await Promise.all([
      supabase.from("chat_rooms").select("id").eq("type", "official").limit(1).single(),
      supabase.from("chat_rooms").select("id").eq("type", "coaches_desk").limit(1).single(),
      supabase.from("chat_rooms").select("id").eq("type", "team").eq("team_id", TEAM_IDS.strikers).limit(1).single(),
      supabase.from("chat_rooms").select("id").eq("type", "team_announce").eq("team_id", TEAM_IDS.strikers).limit(1).single(),
      supabase.from("chat_rooms").select("id").eq("type", "match").eq("match_id", M4).limit(1).single(),
      supabase.from("chat_rooms").select("id").eq("type", "match").eq("match_id", M1).limit(1).single(),
    ]);

  // Make sure M4 match room is OPEN right now for demo, and M1 match room is CLOSED
  if (openMatchRoom) {
    await supabase
      .from("chat_rooms")
      .update({
        opens_at: new Date(now - 2 * hr).toISOString(),
        closes_at: new Date(now + 24 * hr).toISOString(),
      })
      .eq("id", openMatchRoom.id);
  }
  if (closedMatchRoom) {
    await supabase
      .from("chat_rooms")
      .update({
        opens_at: new Date(now - 11 * 24 * hr).toISOString(),
        closes_at: new Date(now - 9 * 24 * hr).toISOString(),
      })
      .eq("id", closedMatchRoom.id);
  }

  // Ensure DM between Coach and Demo Player
  let { data: existingDm } = await supabase
    .from("chat_rooms")
    .select("id")
    .eq("type", "dm")
    .eq("team_id", TEAM_IDS.strikers)
    .eq("created_by", coach.id)
    .limit(1)
    .maybeSingle();

  if (!existingDm) {
    const { data: createdDm } = await supabase
      .from("chat_rooms")
      .insert({
        name: `${demoPlayer.name} • Coach DM`,
        type: "dm",
        team_id: TEAM_IDS.strikers,
        description: `Private 1:1 thread between ${coach.name} and ${demoPlayer.name}`,
        is_public: false,
        created_by: coach.id,
      })
      .select("id")
      .single();
    existingDm = createdDm;
  }
  if (existingDm) {
    await supabase.from("room_members").upsert([
      { room_id: existingDm.id, user_id: coach.id, member_role: "member" },
      { room_id: existingDm.id, user_id: demoPlayer.id, member_role: "member" },
    ]);
  }

  // Ensure 3 Clans ("Match Day Chants", "Fitness Club", "Fantasy Tips")
  const clanDefs = [
    { name: "Match Day Chants", desc: "Chants, tifos, and stadium atmosphere meetups.", owner: priya.id, joinFan: true },
    { name: "Fitness Club", desc: "Recovery drills, conditioning splits, and match fitness.", owner: leo.id, joinFan: true },
    { name: "Fantasy Tips", desc: "Weekly captain picks, form guides, and stat trends.", owner: elena.id, joinFan: false },
  ];
  const clanRooms = [];
  for (const c of clanDefs) {
    let { data: found } = await supabase
      .from("chat_rooms")
      .select("id, name")
      .eq("type", "clan")
      .eq("name", c.name)
      .maybeSingle();
    if (!found) {
      const { data: created } = await supabase
        .from("chat_rooms")
        .insert({
          name: c.name,
          type: "clan",
          description: c.desc,
          is_public: true,
          created_by: c.owner,
        })
        .select("id, name")
        .single();
      found = created;
    }
    if (found) {
      clanRooms.push({ ...found, joinFan: c.joinFan, owner: c.owner });
      const members = [
        { room_id: found.id, user_id: c.owner, member_role: "admin" },
        { room_id: found.id, user_id: priya.id, member_role: c.owner === priya.id ? "admin" : "member" },
        { room_id: found.id, user_id: sam.id, member_role: "member" },
        { room_id: found.id, user_id: elena.id, member_role: c.owner === elena.id ? "admin" : "member" },
      ];
      if (c.joinFan) {
        members.push({ room_id: found.id, user_id: fan.id, member_role: "member" });
      }
      await supabase.from("room_members").upsert(members, { onConflict: "room_id,user_id" });
    }
  }

  // Seed fresh messages across all 7 room types (idempotent check via existing message count in officialRoom)
  const { count: offMsgCount } = officialRoom
    ? await supabase.from("messages").select("*", { count: "exact", head: true }).eq("room_id", officialRoom.id)
    : { count: 0 };

  if (!offMsgCount) {
    const batch = [];
    const pushMsg = (roomId, senderId, kind, body, minsAgo, pinned = false) => {
      if (!roomId) return;
      batch.push({
        room_id: roomId,
        sender_id: senderId,
        kind,
        body,
        is_pinned: pinned,
        created_at: new Date(now - minsAgo * min).toISOString(),
      });
    };

    // Official (2 organizer posts)
    pushMsg(officialRoom?.id, organizer.id, "text", "Welcome to Matchday Week! Gates open 90 mins early with +50 pt QR check-ins at North & East gates.", 480, true);
    pushMsg(officialRoom?.id, organizer.id, "text", "Club Store flash update: use up to 20% off with FanZone points on all new 26 Home Jerseys.", 140, false);

    // Coaches Desk (4 messages)
    pushMsg(deskRoom?.id, organizer.id, "text", "Coaches — kickoff for Strikers vs Solar is locked at 6:00 PM on Pitch 1.", 360);
    pushMsg(deskRoom?.id, coach.id, "text", "Copy that. Squad availability checks are live and we have 11 fit players.", 320);
    pushMsg(deskRoom?.id, organizer.id, "text", "Match Day Room opens 2 hours prior. Let me know if floodlight warmups need earlier slot.", 210);
    pushMsg(deskRoom?.id, coach.id, "text", "4:45 PM warmup slot is ideal. Thanks!", 180);

    // Team Room (12 messages + 1 pinned + 1 system message)
    pushMsg(teamRoom?.id, coach.id, "text", "Tactical focus this week: compact 4-3-3 press on Solar's deep pivot. Arrive 75 mins pre-kickoff.", 600, true);
    pushMsg(teamRoom?.id, marcus.id, "text", "Copy Coach! Feeling fresh after yesterday's finishing drills.", 540);
    pushMsg(teamRoom?.id, leo.id, "text", "Are we wearing the crimson home kit or white alternate?", 500);
    pushMsg(teamRoom?.id, coach.id, "text", "Crimson home kit with white socks.", 470);
    pushMsg(teamRoom?.id, adrian.id, "text", "Keepers hitting set-piece timing 15 mins before the main group.", 430);
    pushMsg(teamRoom?.id, jonas.id, "text", "Back four video clips are in our training notes—great spacing vs Thunder.", 390);
    pushMsg(teamRoom?.id, null, "system", "Henrik Lind can't make it to Apex Strikers vs Solar United. Reason: Injury", 300);
    pushMsg(teamRoom?.id, demoPlayer.id, "text", "Wishing Henrik a speedy recovery! Happy to cover extra box-to-box shifts.", 260);
    pushMsg(teamRoom?.id, marcus.id, "text", "We'll press high from the first whistle!", 220);
    pushMsg(teamRoom?.id, leo.id, "text", "Half-space runs looked sharp in the rondo today.", 160);
    pushMsg(teamRoom?.id, coach.id, "text", "Everyone confirm Playing / Not playing on Schedule before 6 PM tonight.", 95);
    pushMsg(teamRoom?.id, demoPlayer.id, "text", "On it right now Coach!", 45);

    // Team Announcements (3 coach posts)
    pushMsg(announceRoom?.id, coach.id, "text", "Squad Meeting: Video review Friday at 5:00 PM in Team Room B before Saturday's fixture.", 700, true);
    pushMsg(announceRoom?.id, coach.id, "text", "Open pitch warmup begins 45 minutes prior to kickoff—thanks to all fans coming early!", 420);
    pushMsg(announceRoom?.id, coach.id, "text", "Starting XI locks 60 minutes before kickoff. Check Schedule for matchday info.", 110);

    // Coach <-> Demo Player DM (5 messages)
    pushMsg(existingDm?.id, coach.id, "text", "Hey Tariq, great pair of assists in our last win.", 520);
    pushMsg(existingDm?.id, demoPlayer.id, "text", "Thanks Coach! Felt good finding Marcus between the lines.", 490);
    pushMsg(existingDm?.id, coach.id, "text", "We need that same tempo against Solar United's high line.", 310);
    pushMsg(existingDm?.id, demoPlayer.id, "text", "100% ready—working on first-time switches this week.", 280);
    pushMsg(existingDm?.id, coach.id, "text", "Remember to confirm your match availability on the Schedule tab!", 60);

    // Open Match Day Room M4 (15 fan + 2 player + 1 organizer = 18 messages)
    pushMsg(openMatchRoom?.id, organizer.id, "text", "Match Day Room is LIVE! Gates open early with +50 pt QR stands at North Gate.", 190, true);
    pushMsg(openMatchRoom?.id, fan.id, "text", "Who else is already outside Apex Arena?! Atmosphere is building fast!", 175);
    pushMsg(openMatchRoom?.id, priya.id, "text", "North Stand flags are going up right now!", 165);
    pushMsg(openMatchRoom?.id, nina.id, "text", "Grabbed two coffees and scanned FANZONE50—easy +50 points!", 150);
    pushMsg(openMatchRoom?.id, owen.id, "text", "Score prediction: Apex Strikers 3-1 Solar United!", 140);
    pushMsg(openMatchRoom?.id, elena.id, "text", "Solar United away section is packed too—expect a proper battle!", 130);
    pushMsg(openMatchRoom?.id, marcus.id, "text", "Just arrived at the stadium! Thank you all for turning out early!", 118);
    pushMsg(openMatchRoom?.id, fan.id, "text", "MARCUS!! Score two tonight!", 112);
    pushMsg(openMatchRoom?.id, sam.id, "text", "Camera gear is ready behind the south goal!", 104);
    pushMsg(openMatchRoom?.id, priya.id, "text", "Let's test the 12th-minute scarf wave when teams walk out.", 96);
    pushMsg(openMatchRoom?.id, nina.id, "text", "Anyone wearing the new crimson jersey?", 85);
    pushMsg(openMatchRoom?.id, owen.id, "text", "Got mine via points discount yesterday—fits great.", 78);
    pushMsg(openMatchRoom?.id, leo.id, "text", "Warmup pitch looks slick and fast tonight. Let's go!", 65);
    pushMsg(openMatchRoom?.id, fan.id, "text", "Big shoutout to the coaching staff for open training!", 54);
    pushMsg(openMatchRoom?.id, elena.id, "text", "Solar's counter-attack is dangerous—watch the flanks!", 42);
    pushMsg(openMatchRoom?.id, sam.id, "text", "15 minutes until team sheets drop!", 30);
    pushMsg(openMatchRoom?.id, priya.id, "text", "Drums are warmed up. North Stand let's make some noise!", 18);
    pushMsg(openMatchRoom?.id, fan.id, "text", "Kickoff countdown is on! 🔥", 8);

    // Closed Match Room M1
    pushMsg(closedMatchRoom?.id, null, "system", "Full time: Apex Strikers 3-1 Metro Thunder", 14400);
    pushMsg(closedMatchRoom?.id, fan.id, "text", "What a performance under the floodlights!", 14380);

    // 3 Clans (6-8 messages each)
    const clanScripts = [
      [
        { u: priya, b: "Match Day Chants sheet is pinned—bring your scarves to Gate B!", p: true },
        { u: fan, b: "Count me in! Bringing two friends." },
        { u: nina, b: "Drum cadence starts 10 minutes before kickoff." },
        { u: owen, b: "New chant for Leo Vance sounds awesome." },
        { u: sam, b: "Recording wide-angle shots of the North Stand tifo!" },
        { u: fan, b: "Let's make it loud all 90 minutes!" },
      ],
      [
        { u: leo, b: "Post-match recovery tip: 15 mins mobility + hydration within 30 mins.", p: true },
        { u: fan, b: "Joined the 5K stadium run challenge this Sunday!" },
        { u: marcus, b: "Core stability circuits make a huge difference in the 80th minute." },
        { u: owen, b: "Anyone doing interval sprints tomorrow morning?" },
        { u: nina, b: "Meet at Harbor Track at 8:00 AM!" },
        { u: leo, b: "Love the consistency in this group." },
      ],
      [
        { u: elena, b: "Fantasy Tips: Marcus Silva & Devon Cole are top captain picks this round!", p: true },
        { u: sam, b: "Don't sleep on Kai Takahashi for assists." },
        { u: devon, b: "Appreciate the backing! Ready to deliver." },
        { u: elena, b: "Clean sheet odds favor Strikers at home." },
        { u: sam, b: "Check the Players tab after full time to verify bonus ratings." },
        { u: elena, b: "Drop your starting differentials below!" },
      ],
    ];

    clanRooms.forEach((cr, idx) => {
      const script = clanScripts[idx] || [];
      script.forEach((m, mIdx) => {
        pushMsg(cr.id, m.u.id, "text", m.b, 200 - mIdx * 22, Boolean(m.p));
      });
    });

    const { data: insertedMsgs } = await supabase.from("messages").insert(batch).select("id, room_id, kind");

    // Add reactions to open Match Day Room messages
    if (insertedMsgs && openMatchRoom) {
      const matchMsgs = insertedMsgs.filter((m) => m.room_id === openMatchRoom.id && m.kind === "text");
      const reactions = [];
      if (matchMsgs[0]) {
        reactions.push({ message_id: matchMsgs[0].id, user_id: fan.id, emoji: "🔥" });
        reactions.push({ message_id: matchMsgs[0].id, user_id: priya.id, emoji: "👏" });
      }
      if (matchMsgs[6]) {
        reactions.push({ message_id: matchMsgs[6].id, user_id: fan.id, emoji: "❤️" });
        reactions.push({ message_id: matchMsgs[6].id, user_id: nina.id, emoji: "🔥" });
        reactions.push({ message_id: matchMsgs[6].id, user_id: owen.id, emoji: "👍" });
      }
      if (reactions.length > 0) {
        await supabase.from("message_reactions").upsert(reactions);
      }
    }
  }

  // Seed demo two-balance wallet activity for fan@demo.com (₹500.00 balance)
  if (schemaCaps.hasMoneyWallet && fan) {
    const seedTopupId = "88888888-8888-8888-8888-888888888801";
    const seedOrderId = "88888888-8888-8888-8888-888888888802";
    const now = Date.now();
    await supabase.from("wallet_topups").upsert(
      {
        id: seedTopupId,
        user_id: fan.id,
        amount: 750.0,
        razorpay_order_id: "order_demo_seed_001",
        razorpay_payment_id: "pay_demo_seed_001",
        status: "paid",
        created_at: new Date(now - 72 * 3600_000).toISOString(),
        updated_at: new Date(now - 72 * 3600_000).toISOString(),
      },
      { onConflict: "id" }
    );

    await supabase.from("money_ledger").upsert(
      [
        {
          id: "88888888-8888-8888-8888-888888888901",
          user_id: fan.id,
          delta: 750.0,
          kind: "topup",
          reason: "Wallet top-up (Test Mode)",
          ref_type: "wallet_topup",
          ref_id: seedTopupId,
          balance_after: 750.0,
          created_at: new Date(now - 72 * 3600_000).toISOString(),
        },
        {
          id: "88888888-8888-8888-8888-888888888902",
          user_id: fan.id,
          delta: -499.0,
          kind: "purchase",
          reason: "Store Order #88888888 (Sideline Knit Beanie)",
          ref_type: "order",
          ref_id: seedOrderId,
          balance_after: 251.0,
          created_at: new Date(now - 48 * 3600_000).toISOString(),
        },
        {
          id: "88888888-8888-8888-8888-888888888903",
          user_id: fan.id,
          delta: 249.0,
          kind: "refund",
          reason: "Refund for Order #88888888",
          ref_type: "order",
          ref_id: seedOrderId,
          balance_after: 500.0,
          created_at: new Date(now - 24 * 3600_000).toISOString(),
        },
      ],
      { onConflict: "id" }
    );
  }

  // Seed multi-sport organizations, teams, rosters (team_members), guest players & fan follows
  if (schemaCaps.hasTeamsTab && fan && coach) {
    const playerDemo = userByEmail.get("player@demo.com");
    const coachThunder = userByEmail.get("coachthunder@demo.com");
    const now = Date.now();
    const hoursAgo = (h) => new Date(now - h * 3600_000).toISOString();

    await supabase.from("organizations").upsert(
      [
        { id: ORG_IDS.apex, name: "Apex Sports Club" },
        { id: ORG_IDS.harbor, name: "Harbor Sports Association" },
      ],
      { onConflict: "id" }
    );

    // Update teams with sport, organization_id and staggered updated_at values
    await supabase.from("teams").upsert(
      [
        {
          id: TEAM_IDS.strikers,
          name: "Apex Strikers",
          logo_url: "/images/team-strikers.svg",
          sport: "football",
          organization_id: ORG_IDS.apex,
          description: "Flagship senior football squad competing in the Premier Cup.",
          created_by: coach.id,
          updated_at: hoursAgo(2),
        },
        {
          id: TEAM_IDS.thunder_xi,
          name: "Apex Thunder XI",
          logo_url: "/images/team-thunder.svg",
          sport: "cricket",
          organization_id: ORG_IDS.apex,
          description: "T20 and 50-over cricket XI representing Apex Sports Club.",
          created_by: coach.id,
          updated_at: hoursAgo(26),
        },
        {
          id: TEAM_IDS.smashers,
          name: "Apex Smashers",
          logo_url: "/images/team-strikers.svg",
          sport: "badminton",
          organization_id: ORG_IDS.apex,
          description: "Singles and doubles badminton squad training at Apex Arena.",
          created_by: coach.id,
          updated_at: hoursAgo(72),
        },
        {
          id: TEAM_IDS.wolves,
          name: "Harbor Wolves",
          logo_url: "/images/team-wolves.svg",
          sport: "football",
          organization_id: ORG_IDS.harbor,
          description: "Harbor Sports Association first-division football club.",
          created_by: organizer?.id || coach.id,
          updated_at: hoursAgo(120),
        },
        {
          id: TEAM_IDS.thunder,
          name: "Metro Thunder",
          logo_url: "/images/team-thunder.svg",
          sport: "football",
          organization_id: ORG_IDS.harbor,
          description: "Fast-paced attacking football team from Metro district.",
          created_by: coachThunder?.id || coach.id,
          updated_at: hoursAgo(240),
        },
        {
          id: TEAM_IDS.solar,
          name: "Solar United",
          logo_url: "/images/team-solar.svg",
          sport: "football",
          organization_id: ORG_IDS.apex,
          description: "Technical possession football club.",
          created_by: organizer?.id || coach.id,
          updated_at: hoursAgo(336),
        },
      ],
      { onConflict: "id" }
    );

    // Clear and re-seed team_members cleanly so re-running seed stays deterministic
    await supabase
      .from("team_members")
      .delete()
      .in("team_id", Object.values(TEAM_IDS));

    const rosterRows = [];
    const addGuest = (teamId, guestName, memberType, position, jerseyNumber, designation = null) => {
      rosterRows.push({
        team_id: teamId,
        user_id: null,
        guest_name: guestName,
        member_type: memberType,
        position,
        jersey_number: jerseyNumber,
        designation,
        added_by: coach.id,
      });
    };
    const addReg = (teamId, u, memberType, position, jerseyNumber, designation = null) => {
      if (!u) return;
      rosterRows.push({
        team_id: teamId,
        user_id: u.id,
        guest_name: null,
        member_type: memberType,
        position,
        jersey_number: jerseyNumber,
        designation,
        added_by: coach.id,
      });
    };

    // 1. Apex Strikers (Football: 16 players + Head coach + Assistant coach)
    addReg(TEAM_IDS.strikers, coach, "coach", "Head coach", null);
    addGuest(TEAM_IDS.strikers, "Elena Vance", "staff", "Assistant coach", null);
    const strikersRegUsers = [
      { email: "player@demo.com", pos: "Midfielder", num: 8, des: null },
      { email: "marcus@demo.com", pos: "Forward", num: 9, des: "captain" },
      { email: "leo@demo.com", pos: "Forward", num: 11, des: "vice_captain" },
      { email: "luca@demo.com", pos: "GK", num: 1, des: null },
      { email: "diego@demo.com", pos: "Defender", num: 4, des: null },
      { email: "samir@demo.com", pos: "Defender", num: 5, des: null },
      { email: "kai@demo.com", pos: "Midfielder", num: 6, des: null },
      { email: "theo@demo.com", pos: "Defender", num: 2, des: null },
      { email: "rafa@demo.com", pos: "Forward", num: 7, des: null },
      { email: "omar@demo.com", pos: "Midfielder", num: 14, des: null },
      { email: "mason@demo.com", pos: "Defender", num: 3, des: null },
    ];
    for (const s of strikersRegUsers) {
      addReg(TEAM_IDS.strikers, userByEmail.get(s.email), "player", s.pos, s.num, s.des);
    }
    addGuest(TEAM_IDS.strikers, "Nikhil Verma", "player", "Midfielder", 16);
    addGuest(TEAM_IDS.strikers, "Liam Gallagher", "player", "Defender", 19);
    addGuest(TEAM_IDS.strikers, "Aarav Mehta", "player", "Forward", 21);
    addGuest(TEAM_IDS.strikers, "Hugo Silva", "player", "GK", 23);
    addGuest(TEAM_IDS.strikers, "Ryan Costa", "player", "Defender", 27);

    // 2. Apex Thunder XI (Cricket: 13 players + coach; includes player@demo.com #18 All-rounder)
    addGuest(TEAM_IDS.thunder_xi, "Vikram Solanki", "coach", "Head coach", null);
    addReg(TEAM_IDS.thunder_xi, playerDemo, "player", "All-rounder", 18);
    addGuest(TEAM_IDS.thunder_xi, "Rohan Kulkarni", "player", "Batter", 7, "captain");
    addGuest(TEAM_IDS.thunder_xi, "Arjun Deshmukh", "player", "All-rounder", 45, "vice_captain");
    addGuest(TEAM_IDS.thunder_xi, "Kabir Malhotra", "player", "Wicketkeeper", 1);
    addGuest(TEAM_IDS.thunder_xi, "Siddharth Nair", "player", "Batter", 10);
    addGuest(TEAM_IDS.thunder_xi, "Ishaan Verma", "player", "Bowler", 93);
    addGuest(TEAM_IDS.thunder_xi, "Pranav Joshi", "player", "Bowler", 24);
    addGuest(TEAM_IDS.thunder_xi, "Devansh Patel", "player", "Batter", 33);
    addGuest(TEAM_IDS.thunder_xi, "Harshvardhan Rao", "player", "Bowler", 11);
    addGuest(TEAM_IDS.thunder_xi, "Yashwant Gill", "player", "All-rounder", 28);
    addGuest(TEAM_IDS.thunder_xi, "Nitin Chawla", "player", "Bowler", 55);
    addGuest(TEAM_IDS.thunder_xi, "Aditya Sen", "player", "Batter", 77);
    addGuest(TEAM_IDS.thunder_xi, "Manish Tiwari", "player", "Bowler", 99);

    // 3. Apex Smashers (Badminton: 6 players + coach@demo.com)
    addReg(TEAM_IDS.smashers, coach, "coach", "Coach", null);
    addGuest(TEAM_IDS.smashers, "Ananya Krishnan", "player", "Singles", 1, "captain");
    addGuest(TEAM_IDS.smashers, "Meera Nair", "player", "Doubles", 2, "vice_captain");
    addGuest(TEAM_IDS.smashers, "Karthik Subramanian", "player", "Singles", 3);
    addGuest(TEAM_IDS.smashers, "Riya Sharma", "player", "Doubles", 4);
    addGuest(TEAM_IDS.smashers, "Varun Menon", "player", "Doubles", 5);
    addGuest(TEAM_IDS.smashers, "Diya Bansal", "player", "Singles", 6);

    // 4. Harbor Wolves (Football: 14 players + coach, with 2+ guest players)
    addGuest(TEAM_IDS.wolves, "Coach Martin Diaz", "coach", "Head coach", null);
    addReg(TEAM_IDS.wolves, noah, "player", "Forward", 9, "captain");
    addGuest(TEAM_IDS.wolves, "Carlos Mendes", "player", "Midfielder", 10, "vice_captain");
    addGuest(TEAM_IDS.wolves, "Rohan Kapoor", "player", "GK", 1);
    const wolvesPos = ["Defender", "Defender", "Defender", "Midfielder", "Midfielder", "Forward", "Defender", "Midfielder", "Forward", "GK", "Defender"];
    wolvesPos.forEach((p, idx) => {
      addGuest(TEAM_IDS.wolves, `Wolf Squad Player ${idx + 2}`, "player", p, idx + 12);
    });

    // 5. Metro Thunder (Football: 12 players + coach)
    addReg(TEAM_IDS.thunder, coachThunder || coach, "coach", "Head coach", null);
    addReg(TEAM_IDS.thunder, devon, "player", "Midfielder", 10, "captain");
    addReg(TEAM_IDS.thunder, userByEmail.get("jalen@demo.com"), "player", "Forward", 9, "vice_captain");
    for (let i = 1; i <= 10; i++) {
      addGuest(
        TEAM_IDS.thunder,
        `Thunder Player ${i}`,
        "player",
        i === 1 ? "GK" : i <= 5 ? "Defender" : i <= 8 ? "Midfielder" : "Forward",
        i === 9 || i === 10 ? i + 20 : i
      );
    }

    await supabase.from("team_members").insert(rosterRows);

    // Fan follows Apex Strikers & Harbor Wolves
    await supabase.from("team_follows").upsert(
      [
        { user_id: fan.id, team_id: TEAM_IDS.strikers },
        { user_id: fan.id, team_id: TEAM_IDS.wolves },
      ],
      { onConflict: "user_id,team_id" }
    );
  }

  if (schemaCaps.hasAdsSystem && fan && coach && organizer) {
    await seedAdsAndTickets(userByEmail);
  }

  console.log("\nSeed complete!");
  console.log("Demo accounts (password: demo1234):");
  console.log("  Fan:       fan@demo.com");
  console.log("  Player:    player@demo.com");
  console.log("  Coach:     coach@demo.com");
  console.log("  Organizer: organizer@demo.com");
  if (schemaCaps.hasAdsSystem) {
    console.log("Test Ticket QR codes (for fan@demo.com):");
    console.log("  Valid upcoming ticket: FZT-DEMOVALID0001");
    console.log("  Past used ticket:      FZT-DEMOUSED00002");
  }
}

async function seedAdsAndTickets(userByEmail) {
  console.log("Seeding Ads, Bookable Offers & QR Tickets...");
  const fan = userByEmail.get("fan@demo.com");
  const playerDemo = userByEmail.get("player@demo.com");
  const coach = userByEmail.get("coach@demo.com");
  const organizer = userByEmail.get("organizer@demo.com");
  const priya = userByEmail.get("priya@demo.com") || fan;
  const sam = userByEmail.get("sam@demo.com") || fan;
  const leo = userByEmail.get("leo@demo.com") || playerDemo || fan;
  const marcus = userByEmail.get("marcus@demo.com") || playerDemo || fan;

  const AD_IDS = {
    openGym: "d1000000-0000-4000-8000-000000000001",
    skillsCamp: "d1000000-0000-4000-8000-000000000002",
    badmintonClinic: "d1000000-0000-4000-8000-000000000003",
    cricketNets: "d1000000-0000-4000-8000-000000000004",
    physioInfo: "d1000000-0000-4000-8000-000000000005",
    gearSwapInfo: "d1000000-0000-4000-8000-000000000006",
    pendingTurf: "d1000000-0000-4000-8000-000000000007",
    pendingGk: "d1000000-0000-4000-8000-000000000008",
    rejectedJersey: "d1000000-0000-4000-8000-000000000009",
    expiredFitness: "d1000000-0000-4000-8000-000000000010",
  };

  const SLOT_IDS = {
    openGym1: "e1000000-0000-4000-8000-000000000001",
    openGym2: "e1000000-0000-4000-8000-000000000002",
    skills1: "e1000000-0000-4000-8000-000000000003",
    skills2: "e1000000-0000-4000-8000-000000000004",
    skills3: "e1000000-0000-4000-8000-000000000005",
    badminton1: "e1000000-0000-4000-8000-000000000006",
    badminton2: "e1000000-0000-4000-8000-000000000007",
    cricket1: "e1000000-0000-4000-8000-000000000008",
    cricket2: "e1000000-0000-4000-8000-000000000009",
    pendingTurf1: "e1000000-0000-4000-8000-000000000010",
    pendingGk1: "e1000000-0000-4000-8000-000000000011",
    expired1: "e1000000-0000-4000-8000-000000000012",
  };

  const BOOKING_IDS = {
    validGym: "f1000000-0000-4000-8000-000000000001",
    usedPast: "f1000000-0000-4000-8000-000000000002",
  };

  const TICKET_IDS = {
    validGym: "f2000000-0000-4000-8000-000000000001",
    usedPast: "f2000000-0000-4000-8000-000000000002",
  };

  const now = Date.now();
  const slotIso = (daysOffset, hourStart, hourEnd) => {
    const start = new Date(now + daysOffset * 86400 * 1000);
    start.setHours(hourStart, 0, 0, 0);
    const end = new Date(start);
    end.setHours(hourEnd, 0, 0, 0);
    return { start: start.toISOString(), end: end.toISOString() };
  };

  const ends14 = new Date(now + 14 * 86400 * 1000).toISOString();
  const ends30 = new Date(now + 30 * 86400 * 1000).toISOString();
  const pastEnd = new Date(now - 2 * 86400 * 1000).toISOString();

  const adsRows = [
    {
      id: AD_IDS.openGym,
      poster_id: coach.id,
      kind: "offer",
      title: "Sunday Open Gym & Conditioning (Free)",
      description:
        "Free open access to the Apex Performance Gym every Sunday afternoon. Strength racks, agility ladders, and turf sprints open to community fans & athletes. Show your QR ticket at reception.",
      category: "Gym & fitness",
      sport: "football",
      cover_url: "/images/post-training.jpg",
      images: ["/images/post-training.jpg", "/images/stadium-announce.jpg"],
      poster_name: coach.name || "Coach Miller",
      contact_phone: "+91 98765 11001",
      contact_link: "https://wa.me/919876511001",
      city: "Bengaluru",
      venue: "Apex Performance Center, Indiranagar",
      maps_url: "https://maps.google.com/?q=Indiranagar+Bengaluru",
      price_per_seat: 0,
      per_person_limit: 4,
      cancellation_policy: "24h",
      status: "approved",
      is_featured: false,
      duration_days: 14,
      starts_at: new Date(now - 86400 * 1000).toISOString(),
      ends_at: ends14,
    },
    {
      id: AD_IDS.skillsCamp,
      poster_id: (playerDemo || coach).id,
      kind: "offer",
      title: "Pro Striker Football Skills Camp",
      description:
        "Small-group finishing, first-touch under pressure, and 1v1 attacking drills led by first-team forwards. Cleats and water bottle recommended.",
      category: "Training & coaching",
      sport: "football",
      cover_url: "/images/post-celebration.jpg",
      images: ["/images/post-celebration.jpg", "/images/post-training.jpg"],
      poster_name: (playerDemo || coach).name || "Liam Vance",
      contact_phone: "+91 98765 22002",
      city: "Bengaluru",
      venue: "Apex Strikers Training Ground, Pitch B",
      maps_url: "https://maps.google.com/?q=Koramangala+Bengaluru",
      price_per_seat: 300,
      per_person_limit: 3,
      cancellation_policy: "24h",
      status: "approved",
      is_featured: false,
      duration_days: 14,
      starts_at: new Date(now - 86400 * 1000).toISOString(),
      ends_at: ends14,
    },
    {
      id: AD_IDS.badmintonClinic,
      poster_id: priya.id,
      kind: "offer",
      title: "Badminton Doubles Footwork Clinic",
      description:
        "Fast-paced 90-minute court session covering net kills, rotation in doubles, and smash defense. Feather shuttles provided.",
      category: "Training & coaching",
      sport: "badminton",
      cover_url: "/images/post-sunset.jpg",
      images: ["/images/post-sunset.jpg"],
      poster_name: priya.name || "Priya Nair",
      contact_link: "https://wa.me/919876533003",
      city: "Bengaluru",
      venue: "ShuttleZone Indoor Arena, Court 2",
      price_per_seat: 150,
      per_person_limit: 2,
      cancellation_policy: "2h",
      status: "approved",
      is_featured: false,
      duration_days: 14,
      starts_at: new Date(now - 3600 * 1000).toISOString(),
      ends_at: ends14,
    },
    {
      id: AD_IDS.cricketNets,
      poster_id: organizer.id,
      kind: "offer",
      title: "Floodlit Cricket Net Practice + Bowling Machine",
      description:
        "Book a 90-minute evening net slot with automated bowling machines up to 140 km/h and turf strips. Helmets mandatory.",
      category: "Venue & facility",
      sport: "cricket",
      cover_url: "/images/stadium-announce.jpg",
      images: ["/images/stadium-announce.jpg", "/images/post-tifo.jpg"],
      poster_name: "Apex League Organizers",
      contact_phone: "+91 98765 44004",
      city: "Bengaluru",
      venue: "City Oval Cricket Pavilion, Nets 1-3",
      maps_url: "https://maps.google.com/?q=MG+Road+Bengaluru",
      price_per_seat: 200,
      per_person_limit: 4,
      cancellation_policy: "24h",
      status: "approved",
      is_featured: true,
      duration_days: 30,
      starts_at: new Date(now - 86400 * 1000).toISOString(),
      ends_at: ends30,
    },
    {
      id: AD_IDS.physioInfo,
      poster_id: sam.id,
      kind: "info",
      title: "Apex Sports Physio & Recovery Clinic",
      description:
        "Walk-in sports injury screening, taping, and ice-bath recovery open Mon-Sat for club fans and registered players. 15% fan discount on first assessment.",
      category: "Gym & fitness",
      sport: "football",
      cover_url: "/images/post-tifo.jpg",
      images: ["/images/post-tifo.jpg"],
      poster_name: "Apex Recovery Studio",
      contact_phone: "+91 98765 55005",
      contact_link: "https://wa.me/919876555005",
      city: "Bengaluru",
      venue: "12th Main Sports Complex, Block C",
      maps_url: "https://maps.google.com/?q=HSR+Layout+Bengaluru",
      price_per_seat: 0,
      per_person_limit: 1,
      cancellation_policy: "none",
      status: "approved",
      is_featured: false,
      duration_days: 30,
      starts_at: new Date(now - 86400 * 1000).toISOString(),
      ends_at: ends30,
    },
    {
      id: AD_IDS.gearSwapInfo,
      poster_id: leo.id,
      kind: "info",
      title: "Saturday Community Gear & Cleats Swap",
      description:
        "Bring gently used boots, shin guards, rackets, or jerseys to trade with academy youth players before kickoff.",
      category: "Equipment & gear",
      sport: "football",
      cover_url: "/images/prod-jersey-home.jpg",
      images: ["/images/prod-jersey-home.jpg"],
      poster_name: leo.name || "Leo",
      contact_link: "https://wa.me/919876566006",
      city: "Bengaluru",
      venue: "South Gate Fan Plaza",
      price_per_seat: 0,
      per_person_limit: 1,
      cancellation_policy: "none",
      status: "approved",
      is_featured: false,
      duration_days: 14,
      starts_at: new Date(now - 86400 * 1000).toISOString(),
      ends_at: ends14,
    },
    {
      id: AD_IDS.pendingTurf,
      poster_id: fan.id,
      kind: "offer",
      title: "Morning 5v5 Turf Pickup Match",
      description: "Friendly 5v5 under morning breeze, bibs and match ball included.",
      category: "Tournament & event",
      sport: "football",
      cover_url: "/images/post-celebration.jpg",
      images: ["/images/post-celebration.jpg"],
      poster_name: fan.name || "Demo Fan",
      city: "Bengaluru",
      venue: "Skyline Rooftop Turf",
      price_per_seat: 100,
      per_person_limit: 4,
      cancellation_policy: "2h",
      status: "pending",
      is_featured: false,
      duration_days: 7,
    },
    {
      id: AD_IDS.pendingGk,
      poster_id: marcus.id,
      kind: "offer",
      title: "Goalkeeper Shot-Stopping Masterclass",
      description: "Diving technique, positioning on corners, and distribution drills.",
      category: "Training & coaching",
      sport: "football",
      cover_url: "/images/post-training.jpg",
      images: ["/images/post-training.jpg"],
      poster_name: marcus.name || "Marcus Silva",
      city: "Bengaluru",
      venue: "Apex Training Pitch A",
      price_per_seat: 250,
      per_person_limit: 2,
      cancellation_policy: "24h",
      status: "pending",
      is_featured: false,
      duration_days: 14,
    },
    {
      id: AD_IDS.rejectedJersey,
      poster_id: priya.id,
      kind: "info",
      title: "Bulk Unofficial Matchwear Sale",
      description: "Selling bulk replica shirts outside stadium.",
      category: "Equipment & gear",
      sport: "football",
      cover_url: "/images/prod-jersey-home.jpg",
      images: ["/images/prod-jersey-home.jpg"],
      poster_name: priya.name || "Priya Nair",
      city: "Bengaluru",
      venue: "Gate 4",
      price_per_seat: 0,
      per_person_limit: 1,
      cancellation_policy: "none",
      status: "rejected",
      rejection_reason: "Commercial third-party reselling is not permitted without club verification.",
      is_featured: false,
      duration_days: 7,
    },
    {
      id: AD_IDS.expiredFitness,
      poster_id: coach.id,
      kind: "offer",
      title: "Pre-Season Yo-Yo Fitness Test",
      description: "Completed pre-season fitness testing block for academy & fans.",
      category: "Gym & fitness",
      sport: "football",
      cover_url: "/images/post-training.jpg",
      images: ["/images/post-training.jpg"],
      poster_name: coach.name || "Coach Miller",
      city: "Bengaluru",
      venue: "Apex Track",
      price_per_seat: 0,
      per_person_limit: 2,
      cancellation_policy: "none",
      status: "expired",
      is_featured: false,
      duration_days: 7,
      starts_at: new Date(now - 9 * 86400 * 1000).toISOString(),
      ends_at: pastEnd,
    },
  ];

  await supabase.from("ads").upsert(adsRows, { onConflict: "id" });

  const sGym1 = slotIso(2, 13, 17);
  const sGym2 = slotIso(9, 13, 17);
  const sCamp1 = slotIso(1, 17, 19);
  const sCamp2 = slotIso(3, 17, 19);
  const sCamp3 = slotIso(5, 17, 19);
  const sBad1 = slotIso(2, 9, 11);
  const sBad2 = slotIso(4, 18, 20);
  const sCric1 = slotIso(1, 19, 21);
  const sCric2 = slotIso(3, 19, 21);
  const sPend1 = slotIso(4, 7, 9);
  const sPend2 = slotIso(6, 16, 18);
  const sExp = slotIso(-3, 8, 10);

  const slotRows = [
    { id: SLOT_IDS.openGym1, ad_id: AD_IDS.openGym, starts_at: sGym1.start, ends_at: sGym1.end, seats_total: 20, seats_booked: 1, status: "open" },
    { id: SLOT_IDS.openGym2, ad_id: AD_IDS.openGym, starts_at: sGym2.start, ends_at: sGym2.end, seats_total: 20, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.skills1, ad_id: AD_IDS.skillsCamp, starts_at: sCamp1.start, ends_at: sCamp1.end, seats_total: 15, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.skills2, ad_id: AD_IDS.skillsCamp, starts_at: sCamp2.start, ends_at: sCamp2.end, seats_total: 15, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.skills3, ad_id: AD_IDS.skillsCamp, starts_at: sCamp3.start, ends_at: sCamp3.end, seats_total: 15, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.badminton1, ad_id: AD_IDS.badmintonClinic, starts_at: sBad1.start, ends_at: sBad1.end, seats_total: 12, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.badminton2, ad_id: AD_IDS.badmintonClinic, starts_at: sBad2.start, ends_at: sBad2.end, seats_total: 12, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.cricket1, ad_id: AD_IDS.cricketNets, starts_at: sCric1.start, ends_at: sCric1.end, seats_total: 10, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.cricket2, ad_id: AD_IDS.cricketNets, starts_at: sCric2.start, ends_at: sCric2.end, seats_total: 10, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.pendingTurf1, ad_id: AD_IDS.pendingTurf, starts_at: sPend1.start, ends_at: sPend1.end, seats_total: 10, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.pendingGk1, ad_id: AD_IDS.pendingGk, starts_at: sPend2.start, ends_at: sPend2.end, seats_total: 8, seats_booked: 0, status: "open" },
    { id: SLOT_IDS.expired1, ad_id: AD_IDS.expiredFitness, starts_at: sExp.start, ends_at: sExp.end, seats_total: 15, seats_booked: 1, status: "open" },
  ];

  await supabase.from("ad_slots").upsert(slotRows, { onConflict: "id" });

  // Bookings & QR tickets for fan@demo.com
  await supabase.from("ad_bookings").upsert(
    [
      {
        id: BOOKING_IDS.validGym,
        ad_id: AD_IDS.openGym,
        slot_id: SLOT_IDS.openGym1,
        user_id: fan.id,
        seats: 1,
        amount: 0,
        payment_status: "free",
        status: "confirmed",
        idempotency_key: "seed-valid-gym-fan",
      },
      {
        id: BOOKING_IDS.usedPast,
        ad_id: AD_IDS.expiredFitness,
        slot_id: SLOT_IDS.expired1,
        user_id: fan.id,
        seats: 1,
        amount: 0,
        payment_status: "free",
        status: "confirmed",
        idempotency_key: "seed-used-past-fan",
      },
    ],
    { onConflict: "id" }
  );

  await supabase.from("ad_tickets").upsert(
    [
      {
        id: TICKET_IDS.validGym,
        booking_id: BOOKING_IDS.validGym,
        ad_id: AD_IDS.openGym,
        slot_id: SLOT_IDS.openGym1,
        user_id: fan.id,
        ticket_code: "FZT-DEMOVALID0001",
        status: "valid",
      },
      {
        id: TICKET_IDS.usedPast,
        booking_id: BOOKING_IDS.usedPast,
        ad_id: AD_IDS.expiredFitness,
        slot_id: SLOT_IDS.expired1,
        user_id: fan.id,
        ticket_code: "FZT-DEMOUSED00002",
        status: "used",
        checked_in_at: new Date(now - 3 * 86400 * 1000).toISOString(),
        checked_in_by: coach.id,
      },
    ],
    { onConflict: "id" }
  );

  await supabase.from("ad_events").upsert(
    [
      { ad_id: AD_IDS.openGym, user_id: fan.id, kind: "impression", session_id: "seed-s1" },
      { ad_id: AD_IDS.openGym, user_id: fan.id, kind: "click", session_id: "seed-s1" },
      { ad_id: AD_IDS.skillsCamp, user_id: fan.id, kind: "impression", session_id: "seed-s1" },
      { ad_id: AD_IDS.cricketNets, user_id: priya.id, kind: "impression", session_id: "seed-s2" },
    ],
    { onConflict: "ad_id,user_id,kind,session_id" }
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
