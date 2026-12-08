
create table iam_users_address_zipcode(
pk_user_id int not null,
zipcode varchar(32), -- optional
city varchar(32) not null
);
alter table iam_users_address_zipcode
add constraint  foreign key fk_iam_users_address_zipcode (pk_user_id) 
references iam_users_address(pk_user_id)
