-- FanZone Seed Data (Teams, Matches, Player Stats, Trainings, Coupons, Products)
-- Run `node scripts/seed.mjs` to create the 10 demo Auth users + full social/chat/QR seed data,
-- or run this SQL in Supabase SQL Editor for catalog & sports data.

-- 1. Teams (4 teams)
insert into public.teams (id, name, logo_url, sport) values
  ('11111111-1111-1111-1111-111111111101', 'Apex Strikers', 'https://picsum.photos/seed/team-strikers/200/200', 'Football'),
  ('11111111-1111-1111-1111-111111111102', 'Metro Thunder', 'https://picsum.photos/seed/team-thunder/200/200', 'Football'),
  ('11111111-1111-1111-1111-111111111103', 'Harbor Wolves', 'https://picsum.photos/seed/team-wolves/200/200', 'Football'),
  ('11111111-1111-1111-1111-111111111104', 'Solar United', 'https://picsum.photos/seed/team-solar/200/200', 'Football')
on conflict (id) do nothing;

-- 2. Matches (3 completed + 3 upcoming)
insert into public.matches (id, home_team_id, away_team_id, starts_at, venue, status, home_score, away_score, summary, team_stats) values
  (
    '22222222-2222-2222-2222-222222222201',
    '11111111-1111-1111-1111-111111111101',
    '11111111-1111-1111-1111-111111111102',
    now() - interval '10 days',
    'Apex Arena',
    'completed',
    3,
    1,
    'Apex Strikers dominated possession and scored twice in the second half to seal a statement home victory over Metro Thunder.',
    '{"possession": {"home": 58, "away": 42}, "shots": {"home": 16, "away": 9}, "shots_on_target": {"home": 8, "away": 3}, "passes": {"home": 482, "away": 345}, "corners": {"home": 7, "away": 4}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    '11111111-1111-1111-1111-111111111103',
    '11111111-1111-1111-1111-111111111101',
    now() - interval '6 days',
    'Harbor Stadium',
    'completed',
    2,
    2,
    'A thrilling end-to-end battle at Harbor Stadium ended level after Strikers equalized in the 88th minute.',
    '{"possession": {"home": 49, "away": 51}, "shots": {"home": 12, "away": 14}, "shots_on_target": {"home": 5, "away": 6}, "passes": {"home": 398, "away": 412}, "corners": {"home": 5, "away": 6}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    '11111111-1111-1111-1111-111111111104',
    '11111111-1111-1111-1111-111111111102',
    now() - interval '2 days',
    'Solar Dome',
    'completed',
    1,
    2,
    'Metro Thunder bounced back with clinical counter-attacking play to claim three points away at Solar Dome.',
    '{"possession": {"home": 54, "away": 46}, "shots": {"home": 11, "away": 13}, "shots_on_target": {"home": 4, "away": 7}, "passes": {"home": 440, "away": 376}, "corners": {"home": 6, "away": 5}}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222204',
    '11111111-1111-1111-1111-111111111101',
    '11111111-1111-1111-1111-111111111104',
    now() + interval '2 days',
    'Apex Arena',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222205',
    '11111111-1111-1111-1111-111111111102',
    '11111111-1111-1111-1111-111111111103',
    now() + interval '5 days',
    'Thunder Park',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222206',
    '11111111-1111-1111-1111-111111111103',
    '11111111-1111-1111-1111-111111111104',
    now() + interval '9 days',
    'Harbor Stadium',
    'upcoming',
    null,
    null,
    null,
    '{}'::jsonb
  )
on conflict (id) do nothing;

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
  ('55555555-5555-5555-5555-555555555501', 'Apex Strikers Home Jersey 26', 'Jerseys', 1499, '["https://picsum.photos/seed/jersey1/600/600", "https://picsum.photos/seed/jersey1b/600/600"]'::jsonb, 'Breathable matchday jersey with moisture-wicking mesh panels and woven crest.', '["S", "M", "L", "XL"]'::jsonb, 35),
  ('55555555-5555-5555-5555-555555555502', 'Metro Thunder Away Jersey', 'Jerseys', 1399, '["https://picsum.photos/seed/jersey2/600/600"]'::jsonb, 'Electric midnight away kit built for stadium nights and street wear.', '["S", "M", "L", "XL"]'::jsonb, 28),
  ('55555555-5555-5555-5555-555555555503', 'Harbor Wolves Training Top', 'Jerseys', 1199, '["https://picsum.photos/seed/jersey3/600/600"]'::jsonb, 'Lightweight quarter-zip training jersey worn by the first team.', '["S", "M", "L", "XL"]'::jsonb, 20),
  ('55555555-5555-5555-5555-555555555504', 'Solar United Third Kit', 'Jerseys', 1599, '["https://picsum.photos/seed/jersey4/600/600"]'::jsonb, 'Limited edition supporter jersey with metallic crest detail.', '["M", "L", "XL"]'::jsonb, 15),
  ('55555555-5555-5555-5555-555555555505', 'FanZone Snapback Cap', 'Caps', 599, '["https://picsum.photos/seed/cap1/600/600"]'::jsonb, 'Structured 6-panel snapback with 3D embroidered FanZone bolt.', '["One Size"]'::jsonb, 50),
  ('55555555-5555-5555-5555-555555555506', 'Apex Strikers Dad Hat', 'Caps', 549, '["https://picsum.photos/seed/cap2/600/600"]'::jsonb, 'Washed cotton curved-brim cap with adjustable strap.', '["One Size"]'::jsonb, 42),
  ('55555555-5555-5555-5555-555555555507', 'Sideline Knit Beanie', 'Caps', 499, '["https://picsum.photos/seed/cap3/600/600"]'::jsonb, 'Warm ribbed knit beanie for chilly evening kickoffs.', '["One Size"]'::jsonb, 30),
  ('55555555-5555-5555-5555-555555555508', 'Matchday Ultras Scarf', 'Accessories', 699, '["https://picsum.photos/seed/acc1/600/600"]'::jsonb, 'Double-sided jacquard stadium scarf with fringed ends.', '["One Size"]'::jsonb, 45),
  ('55555555-5555-5555-5555-555555555509', 'Insulated Club Bottle 750ml', 'Accessories', 449, '["https://picsum.photos/seed/acc2/600/600"]'::jsonb, 'Matte stainless steel bottle keeping drinks cold for 24 hours.', '["750ml"]'::jsonb, 60),
  ('55555555-5555-5555-5555-555555555510', 'Gym Sack & Cleat Bag', 'Accessories', 799, '["https://picsum.photos/seed/acc3/600/600"]'::jsonb, 'Water-resistant drawstring stadium bag with zip pocket.', '["One Size"]'::jsonb, 25)
on conflict (id) do nothing;
