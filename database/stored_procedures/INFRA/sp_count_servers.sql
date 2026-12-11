DELIMITER / /
create procedure sp_count_servers () begin
select
    count(id) as total_servers
from
    servers;

end / / DELIMITER;