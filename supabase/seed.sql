-- Local development curation only. Never seed user profiles or private stories.
-- Repeating this seed preserves existing curation and does not duplicate slugs.
insert into public.prompts (slug, category, prompt_text, display_order)
values
  ('childhood-home', 'Childhood', 'What did your childhood home feel like?', 10),
  ('family-tradition', 'Traditions', 'What family tradition would you like future generations to remember?', 20),
  ('first-job', 'Career', 'What do you remember about your first job?', 30),
  ('lasting-friendship', 'Friendship', 'Tell a story about a friend who changed your life.', 40),
  ('lesson-learned', 'Life lessons', 'What is a lesson you learned that you would like to pass on?', 50),
  ('ordinary-joy', 'Favorite things', 'What small, ordinary thing has brought you joy over the years?', 60)
on conflict (slug) do nothing;
