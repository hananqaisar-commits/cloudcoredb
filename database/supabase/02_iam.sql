create function is_admin(uid int) returns boolean language sql stable
return exists(select 1 from iam_user_roles where fk_userid=uid and fk_roleid=2);

create function sp_create_user(firstname text, middle text, lastname text, username text,
                               hashed text, years int, address text)
returns boolean language plpgsql as $body$
declare uid int;
begin
    insert into iam_users(first_name,middle_name,last_name,user_name,password_hashed,age,email)
    values(firstname,middle,lastname,username,hashed,years,lower(address)) returning pk_user_id into uid;
    insert into iam_user_roles(fk_userid,fk_roleid) values(uid,1);
    return true;
end
$body$;

create function sp_get_user_email(address text)
returns table(id int, username text, hashed text) language sql stable
begin atomic
    select pk_user_id,user_name,password_hashed from iam_users where lower(email)=lower(address);
end;

create function sp_get_user_id(uid int) returns table(id int) language sql stable
begin atomic
    select pk_user_id from iam_users where pk_user_id=uid;
end;

create function sp_get_user_role(uid int)
returns table(id int, username text, role_name text, assigned timestamptz) language sql stable
begin atomic
    select u.pk_user_id,u.user_name,r.role_name,ur.created_at from iam_users u
    join iam_user_roles ur on ur.fk_userid=u.pk_user_id
    join iam_roles r on r.pk_roleid=ur.fk_roleid where u.pk_user_id=uid;
end;

create function sp_get_all_users()
returns table(id int, firstname text, middle text, lastname text, username text,
              address text, created timestamptz, role_id int, role_name text) language sql stable
begin atomic
    select u.pk_user_id,u.first_name,u.middle_name,u.last_name,u.user_name,u.email,u.created_at,
           r.pk_roleid,r.role_name from iam_users u
    left join iam_user_roles ur on ur.fk_userid=u.pk_user_id
    left join iam_roles r on r.pk_roleid=ur.fk_roleid order by u.pk_user_id desc,r.pk_roleid;
end;

create function sp_get_all_roles() returns setof iam_roles language sql stable
begin atomic
    select * from iam_roles order by pk_roleid;
end;

create function sp_assign_role_to_user(uid int,rid int) returns void language sql
begin atomic
    insert into iam_user_roles(fk_userid,fk_roleid) values(uid,rid) on conflict do nothing;
end;

create function sp_remove_role_from_user(uid int,rid int) returns void language sql
begin atomic
    delete from iam_user_roles where fk_userid=uid and fk_roleid=rid;
end;

create function sp_update_user(uid int,firstname text,middle text,lastname text) returns void language sql
begin atomic
    update iam_users set first_name=coalesce(firstname,first_name),middle_name=coalesce(middle,middle_name),
           last_name=coalesce(lastname,last_name) where pk_user_id=uid;
end;

create function sp_update_user_password_by_id(uid int,hashed text) returns void language sql
begin atomic
    update iam_users set password_hashed=hashed where pk_user_id=uid;
    delete from iam_sessions where fk_user_id=uid;
end;

create function sp_update_user_password_by_email(address text,hashed text) returns void language sql
begin atomic
    select sp_update_user_password_by_id(pk_user_id,hashed) from iam_users where lower(email)=lower(address);
end;

create function sp_delete_user(uid int) returns void language plpgsql as $body$
begin
    if exists(select 1 from projects where user_id=uid) then raise exception 'USER_HAS_PROJECTS'; end if;
    delete from iam_users where pk_user_id=uid;
    if not found then raise exception 'NOT_FOUND'; end if;
end
$body$;

create function sp_create_session(uid int,hashed text,expiry timestamp) returns void language sql
begin atomic
    insert into iam_sessions(fk_user_id,token_hash,expires_at) values(uid,hashed,expiry);
end;

create function sp_get_session_user(hashed text)
returns table(user_id int,user_name text,is_admin boolean) language sql stable
begin atomic
    select u.pk_user_id,u.user_name,is_admin(u.pk_user_id) from iam_sessions s
    join iam_users u on u.pk_user_id=s.fk_user_id
    where s.token_hash=hashed and s.expires_at > now() at time zone 'UTC';
end;

create function sp_delete_session(hashed text) returns void language sql
begin atomic
    delete from iam_sessions where token_hash=hashed;
end;
