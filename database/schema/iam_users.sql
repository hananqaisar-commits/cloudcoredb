create table iam_users_address(
pk_user_id int PRIMARY KEY,
house_no int not NULL,
street_no int,-- optional 
floor_no  int, -- optional
city varchar(24) not null,
zip_code int, -- optional

foreign key fk_user pk_user_id references iam_users(pk_user_id)
)


