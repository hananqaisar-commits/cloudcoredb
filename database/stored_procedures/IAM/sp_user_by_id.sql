DELIMITER / /
create procedure sp_get_user_id (IN p_user_id INT) begin
select
    pk_user_id
from
    iam_users
where
    pk_user_id = p_user_id;

end / / DELIMITER;