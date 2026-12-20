DROP PROCEDURE IF EXISTS sp_count_servers;

DELIMITER //
create procedure sp_count_servers () begin
select
    count(id) as total_servers
from
    servers;

END //
DELIMITER ;
