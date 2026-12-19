alter table samples add column top_rank smallint check (top_rank in (1, 2));

update samples s set top_rank = ranked.rank
from (
  select id, row_number() over (partition by artist_id order by created_at, id) as rank from samples
) ranked
where s.id = ranked.id and ranked.rank <= 2;
