-- FanZone Seed Data (Teams, Matches, Player Stats, Trainings, Coupons, Products)
-- Run `node scripts/seed.mjs` to create the 10 demo Auth users + full social/chat/QR seed data,
-- or run this SQL in Supabase SQL Editor for catalog & sports data.

-- 1. Teams (4 teams)
insert into public.teams (id, name, logo_url, sport) values
  ('11111111-1111-1111-1111-111111111101', 'Apex Strikers', '/images/team-strikers.svg', 'Football'),
  ('11111111-1111-1111-1111-111111111102', 'Metro Thunder', '/images/team-thunder.svg', 'Football'),
  ('11111111-1111-1111-1111-111111111103', 'Harbor Wolves', '/images/team-wolves.svg', 'Football'),
  ('11111111-1111-1111-1111-111111111104', 'Solar United', '/images/team-solar.svg', 'Football')
on conflict (id) do update set logo_url = excluded.logo_url;

-- 2. Matches (3 completed + 3 upcoming with realistic afternoon/evening kickoff times)
insert into public.matches (id, home_team_id, away_team_id, starts_at, venue, status, home_score, away_score, summary, team_stats) values
  (
    '22222222-2222-2222-2222-222222222201',
    '11111111-1111-1111-1111-111111111101',
    '11111111-1111-1111-1111-111111111102',
    date_trunc('day', now()) - interval '10 days' + interval '18 hours',
    'Apex Arena',
    'completed',
    3,
    1,
    'Apex Strikers controlled the tempo under the floodlights at Apex Arena to claim a deserved 3-1 victory over Metro Thunder. Marcus Silva opened the scoring inside fifteen minutes before Devon Cole briefly pulled the visitors level before halftime. Leo Vance restored the lead after the break from a sweeping counter, and Silva sealed all three points with a composed finish late on.',
    '{"possession": {"home": 58, "away": 42}, "shots": {"home": 16, "away": 9}, "shots_on_target": {"home": 8, "away": 3}, "passes": {"home": 482, "away": 345}, "corners": {"home": 7, "away": 4}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    '11111111-1111-1111-1111-111111111103',
    '11111111-1111-1111-1111-111111111101',
    date_trunc('day', now()) - interval '6 days' + interval '15 hours 30 minutes',
    'Harbor Stadium',
    'completed',
    2,
    2,
    'Harbor Wolves and Apex Strikers shared the points in a thrilling 2-2 draw packed with late drama at Harbor Stadium. Noah Brooks and Samir Patel fired the hosts ahead twice in front of a roaring home crowd, even after defender Ivan Kolar saw red midway through the second half. Apex Strikers pushed relentlessly against ten men and salvaged a point through Leo Vance''s curled 88th-minute strike.',
    '{"possession": {"home": 47, "away": 53}, "shots": {"home": 11, "away": 15}, "shots_on_target": {"home": 5, "away": 7}, "passes": {"home": 384, "away": 446}, "corners": {"home": 5, "away": 6}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    '11111111-1111-1111-1111-111111111104',
    '11111111-1111-1111-1111-111111111102',
    date_trunc('day', now()) - interval '2 days' + interval '19 hours 30 minutes',
    'Solar Dome',
    'completed',
    1,
    2,
    'Metro Thunder came from behind at Solar Dome to secure an impressive 2-1 away triumph over Solar United. Elena Morales converted a confident first-half penalty to put the hosts ahead, but Thunder''s pace on the break proved decisive after the interval. Devon Cole struck twice from razor-sharp Kai Takahashi through-balls to turn the contest completely around.',
    '{"possession": {"home": 54, "away": 46}, "shots": {"home": 11, "away": 13}, "shots_on_target": {"home": 4, "away": 7}, "passes": {"home": 440, "away": 376}, "corners": {"home": 6, "away": 5}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222204',
    '11111111-1111-1111-1111-111111111101',
    '11111111-1111-1111-1111-111111111104',
    date_trunc('day', now()) + interval '2 days' + interval '18 hours',
    'Apex Arena',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222205',
    '11111111-1111-1111-1111-111111111103',
    '11111111-1111-1111-1111-111111111101',
    date_trunc('day', now()) + interval '5 days' + interval '19 hours 45 minutes',
    'Harbor Stadium',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222206',
    '11111111-1111-1111-1111-111111111102',
    '11111111-1111-1111-1111-111111111104',
    date_trunc('day', now()) + interval '8 days' + interval '16 hours 30 minutes',
    'Thunder Park',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  )
on conflict (id) do update set
  starts_at = excluded.starts_at,
  summary = excluded.summary,
  team_stats = excluded.team_stats;

-- 3. Player Stats (6+ players per completed match)
delete from public.player_stats where match_id in (
  '22222222-2222-2222-2222-222222222201',
  '22222222-2222-2222-2222-222222222202',
  '22222222-2222-2222-2222-222222222203'
);

insert into public.player_stats (match_id, player_name, team_id, goals, assists, rating) values
  -- Match 1
  ('22222222-2222-2222-2222-222222222201', 'Marcus Silva', '11111111-1111-1111-1111-111111111101', 2, 0, 9.1),
  ('22222222-2222-2222-2222-222222222201', 'Leo Vance', '11111111-1111-1111-1111-111111111101', 1, 1, 8.6),
  ('22222222-2222-2222-2222-222222222201', 'Tariq Reed', '11111111-1111-1111-1111-111111111101', 0, 2, 8.2),
  ('22222222-2222-2222-2222-222222222201', 'Jonas Becker', '11111111-1111-1111-1111-111111111101', 0, 0, 7.6),
  ('22222222-2222-2222-2222-222222222201', 'Devon Cole', '11111111-1111-1111-1111-111111111102', 1, 0, 7.8),
  ('22222222-2222-2222-2222-222222222201', 'Kai Takahashi', '11111111-1111-1111-1111-111111111102', 0, 1, 7.3),
  ('22222222-2222-2222-2222-222222222201', 'Mateo Cruz', '11111111-1111-1111-1111-111111111102', 0, 0, 6.9),
  -- Match 2
  ('22222222-2222-2222-2222-222222222202', 'Noah Brooks', '11111111-1111-1111-1111-111111111103', 1, 1, 8.5),
  ('22222222-2222-2222-2222-222222222202', 'Samir Patel', '11111111-1111-1111-1111-111111111103', 1, 0, 7.9),
  ('22222222-2222-2222-2222-222222222202', 'Hugo Lindqvist', '11111111-1111-1111-1111-111111111103', 0, 1, 7.4),
  ('22222222-2222-2222-2222-222222222202', 'Marcus Silva', '11111111-1111-1111-1111-111111111101', 1, 0, 8.3),
  ('22222222-2222-2222-2222-222222222202', 'Leo Vance', '11111111-1111-1111-1111-111111111101', 1, 1, 8.8),
  ('22222222-2222-2222-2222-222222222202', 'Tariq Reed', '11111111-1111-1111-1111-111111111101', 0, 1, 7.7),
  -- Match 3
  ('22222222-2222-2222-2222-222222222203', 'Devon Cole', '11111111-1111-1111-1111-111111111102', 2, 0, 9.0),
  ('22222222-2222-2222-2222-222222222203', 'Kai Takahashi', '11111111-1111-1111-1111-111111111102', 0, 2, 8.4),
  ('22222222-2222-2222-2222-222222222203', 'Mateo Cruz', '11111111-1111-1111-1111-111111111102', 0, 0, 7.5),
  ('22222222-2222-2222-2222-222222222203', 'Elena Morales', '11111111-1111-1111-1111-111111111104', 1, 0, 8.1),
  ('22222222-2222-2222-2222-222222222203', 'Rohan Verma', '11111111-1111-1111-1111-111111111104', 0, 1, 7.6),
  ('22222222-2222-2222-2222-222222222203', 'Lucas Grant', '11111111-1111-1111-1111-111111111104', 0, 0, 7.1);

-- 4. Trainings (4 sessions with exercises)
insert into public.trainings (id, team_id, title, starts_at, venue, coach_name, notes, exercises) values
  (
    '33333333-3333-3333-3333-333333333301',
    '11111111-1111-1111-1111-111111111101',
    'High-Press & Finishing Drill',
    now() + interval '1 day',
    'Apex Training Pitch B',
    'Coach Alex Rivera',
    'Bring turf boots and hydration packs. Focus on quick transitions.',
    '["15 min Dynamic Warmup & Mobility", "20 min Rondo 6v2 High-Tempo Passing", "25 min Wing Overlapping & 1-Touch Finishing", "20 min 8v8 Half-Pitch Pressing Scrimmage", "10 min Cool-down & Stretch"]'::jsonb
  ),
  (
    '33333333-3333-3333-3333-333333333302',
    '11111111-1111-1111-1111-111111111102',
    'Set-Piece & Defensive Shape',
    now() + interval '2 days',
    'Thunder Park Field 1',
    'Coach Alex Rivera',
    'Video review 20 mins before pitch session.',
    '["12 min Ladder Agility & Sprint Starts", "20 min Back-Four Compactness Drill", "25 min Corner & Free-Kick Routines", "15 min Penalty Shootout Pressure Test"]'::jsonb
  ),
  (
    '33333333-3333-3333-3333-333333333303',
    '11111111-1111-1111-1111-111111111103',
    'Speed & Conditioning Circuit',
    now() + interval '3 days',
    'Harbor Athletics Track',
    'Coach Maya Lin',
    'Heart-rate monitors required for all midfielders.',
    '["10 min Jog & Dynamic Stretch", "6x 40m Repeated Sprint Intervals", "20 min Box-to-Box Passing Combinations", "15 min Core & Injury Prevention Circuit"]'::jsonb
  ),
  (
    '33333333-3333-3333-3333-333333333304',
    '11111111-1111-1111-1111-111111111104',
    'Open Fan-Day Tactical Session',
    now() + interval '4 days',
    'Solar Dome',
    'Coach Alex Rivera',
    'Open stands for FanZone members! Post-session autograph signing.',
    '["15 min Fan Warmup Showcase", "20 min Possession Triangles", "25 min Small-Sided Tournament", "15 min Crossbar Challenge with Fans"]'::jsonb
  )
on conflict (id) do nothing;

-- 5. Coupons (3)
insert into public.coupons (id, name, discount_percent, points_cost) values
  ('44444444-4444-4444-4444-444444444401', '10% FanZone Merch Off', 10, 50),
  ('44444444-4444-4444-4444-444444444402', '20% Matchday Special', 20, 120),
  ('44444444-4444-4444-4444-444444444403', '30% VIP Supporter', 30, 250)
on conflict (id) do nothing;

-- 6. Products (10 across Jerseys, Caps, Accessories)
insert into public.products (id, name, category, price, images, description, sizes, stock) values
  ('55555555-5555-5555-5555-555555555501', 'Apex Strikers Home Jersey 26', 'Jerseys', 1499, '["/images/prod-jersey-home.jpg"]'::jsonb, 'Breathable matchday jersey with moisture-wicking mesh panels and woven crest.', '["S", "M", "L", "XL"]'::jsonb, 35),
  ('55555555-5555-5555-5555-555555555502', 'Metro Thunder Away Jersey', 'Jerseys', 1399, '["/images/prod-jersey-away.jpg"]'::jsonb, 'Electric midnight away kit built for stadium nights and street wear.', '["S", "M", "L", "XL"]'::jsonb, 28),
  ('55555555-5555-5555-5555-555555555503', 'Harbor Wolves Training Top', 'Jerseys', 1199, '["/images/prod-jersey-away.jpg"]'::jsonb, 'Lightweight quarter-zip training jersey worn by the first team.', '["S", "M", "L", "XL"]'::jsonb, 20),
  ('55555555-5555-5555-5555-555555555504', 'Solar United Third Kit', 'Jerseys', 1599, '["/images/prod-jersey-home.jpg"]'::jsonb, 'Limited edition supporter jersey with metallic crest detail.', '["M", "L", "XL"]'::jsonb, 15),
  ('55555555-5555-5555-5555-555555555505', 'FanZone Snapback Cap', 'Caps', 599, '["/images/prod-cap.jpg"]'::jsonb, 'Structured 6-panel snapback with 3D embroidered FanZone bolt.', '["One Size"]'::jsonb, 50),
  ('55555555-5555-5555-5555-555555555506', 'Apex Strikers Dad Hat', 'Caps', 549, '["/images/prod-cap.jpg"]'::jsonb, 'Washed cotton curved-brim cap with adjustable strap.', '["One Size"]'::jsonb, 42),
  ('55555555-5555-5555-5555-555555555507', 'Sideline Knit Beanie', 'Caps', 499, '["/images/prod-cap.jpg"]'::jsonb, 'Warm ribbed knit beanie for chilly evening kickoffs.', '["One Size"]'::jsonb, 30),
  ('55555555-5555-5555-5555-555555555508', 'Matchday Ultras Scarf', 'Accessories', 699, '["/images/prod-accessories.jpg"]'::jsonb, 'Double-sided jacquard stadium scarf with fringed ends.', '["One Size"]'::jsonb, 45),
  ('55555555-5555-5555-5555-555555555509', 'Insulated Club Bottle 750ml', 'Accessories', 449, '["/images/prod-accessories.jpg"]'::jsonb, 'Matte stainless steel bottle keeping drinks cold for 24 hours.', '["750ml"]'::jsonb, 60),
  ('55555555-5555-5555-5555-555555555510', 'Gym Sack & Cleat Bag', 'Accessories', 799, '["/images/prod-accessories.jpg"]'::jsonb, 'Water-resistant drawstring stadium bag with zip pocket.', '["One Size"]'::jsonb, 25)
on conflict (id) do update set images = excluded.images;
