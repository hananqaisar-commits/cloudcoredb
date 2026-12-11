create table iam_users_address (
    pk_user_id int primary key,
    house_no varchar(30),
    street_no varchar(20),
    floor_no varchar(20),
    zipcode int ,
    city varchar(100)
);
alter table iam_users_address 
add constraint fk_iam_users_address
foreign key (pk_user_id)
references iam_users(pk_user_id)
on delete cascade
on update cascade