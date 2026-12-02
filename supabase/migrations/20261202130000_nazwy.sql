-- Poprawki nazw z football-data (te same co w _shared/sources.ts: teamName, playerName), żeby nie czekać na wtorkowy sync piłkarzy.
update public.card_catalog set team_name = 'Brighton' where team_id = 397;
update public.card_catalog set team_name = 'Nottingham Forest' where team_id = 351;
update public.matches set home = 'Brighton' where home_team_id = 397;
update public.matches set away = 'Brighton' where away_team_id = 397;
update public.matches set home = 'Nottingham Forest' where home_team_id = 351;
update public.matches set away = 'Nottingham Forest' where away_team_id = 351;
update public.card_catalog c set name = v.name from (values
  (140194, 'Kiernan Dewsbury-Hall'), (244778, 'Estêvão'), (193627, 'Jens Hjertø-Dahl'), (138230, 'Igor Thiago'), (1299, 'John Victor')
) v(id, name) where c.player_id = v.id;
