-- Demo data for local development only (CLAUDE.md rule 6).
-- Brand colours are the confirmed ones from docs/DESIGN.md. No real addresses or people.

insert into platform.schools (name, short_name, subdomain, brand_color, tint_color)
values
  ('Samdeb School',  'Samdeb',  'samdeb',  '#065F46', '#ECFDF5'),
  ('Echelon School', 'Echelon', 'echelon', '#0A3D8F', '#EAF1FC');
