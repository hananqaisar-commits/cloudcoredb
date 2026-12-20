create table pricing (
    id int generated always as identity primary key, item_type text not null,
    flavor_id int references flavors, volume_type text, region_id int references regions,
    purchase_type text, price_per_hour numeric(12,6) not null check(price_per_hour>0),
    valid_from_date date not null default current_date, valid_to_date date
);
create unique index current_price on pricing(item_type,flavor_id,volume_type,region_id,purchase_type)
    nulls not distinct where valid_to_date is null;
create table tax_rates (region_id int primary key references regions, percent numeric not null);
create table coupons (
    id int generated always as identity primary key, code text unique not null,
    discount_percent int not null check(discount_percent between 1 and 100),
    expires_date date not null, max_uses int not null check(max_uses>0),
    is_active boolean default true, created_at timestamptz default now()
);
create table invoices (
    id int generated always as identity primary key, project_id int not null references projects,
    period_start_date date, period_end_date date, subtotal_amount numeric(12,2),
    discount_amount numeric(12,2), tax_amount numeric(12,2), total_amount numeric(12,2),
    status text not null default 'unpaid', issued_at timestamptz default now(),
    due_date date default current_date+15, paid_at timestamptz, unique(project_id,period_start_date)
);
create table coupon_redemptions (
    id int generated always as identity primary key, coupon_id int not null references coupons,
    user_id int not null references iam_users, project_id int not null references projects,
    invoice_id int unique references invoices, unique(coupon_id,user_id)
);
create unique index pending_discount on coupon_redemptions(project_id) where invoice_id is null;
create table usage_log (
    vm_id int references vms, project_id int not null references projects, hour_start_at timestamp,
    price numeric(12,6) not null, tax_percent numeric not null, invoice_id int references invoices,
    primary key(vm_id,hour_start_at)
);
create table invoice_items (
    invoice_id int references invoices, vm_id int references vms, quantity int, unit_price numeric,
    gross_amount numeric, discount_amount numeric, tax_amount numeric, line_amount numeric
);
create table payment_methods (
    id int generated always as identity primary key, user_id int not null references iam_users on delete cascade,
    method_type text not null, last_four text not null, is_default boolean default false,
    created_at timestamptz default now()
);
create unique index default_method on payment_methods(user_id) where is_default;
create table payments (
    id int generated always as identity primary key, invoice_id int references invoices,
    payment_method_id int references payment_methods, amount numeric not null,
    status text not null, created_at timestamptz default now()
);

insert into pricing(item_type,flavor_id,region_id,purchase_type,price_per_hour)
select 'vm',f.id,r.id,t.kind,f.cpu*t.rate*case r.name when 'Islamabad' then 1.10 when 'Karachi' then 1.05 else 1 end
from flavors f cross join regions r cross join (values ('on_demand',0.05),('spot',0.02)) t(kind,rate);
insert into pricing(item_type,volume_type,region_id,price_per_hour)
select 'volume',t.kind,r.id,t.rate from regions r cross join (values ('ssd',0.0002),('hdd',0.0001)) t(kind,rate);
insert into tax_rates select id,case name when 'Lahore' then 16 when 'Karachi' then 13 else 15 end from regions;
insert into coupons(code,discount_percent,expires_date,max_uses) values
('WELCOME10',10,'2027-12-31',100),('EXPIRED5',5,'2026-01-01',100),('ONCE50',50,'2027-12-31',1),
('ADMIN0',25,'2027-12-31',100),('ADMIN1',50,'2027-12-31',100),('ADMIN3',100,'2027-12-31',100);

create function set_price(uid int,kind text,fid int,volume text,rid int,purchase text,rate numeric)
returns void language plpgsql as $body$
begin
    if not is_admin(uid) then raise exception 'PERMISSION_DENIED'; end if;
    if kind='vm' then
        volume := null;
        purchase := coalesce(purchase,'on_demand');
        if fid is null or purchase not in ('spot','on_demand') then raise exception 'INVALID_PRICE'; end if;
    else
        fid := null;
        purchase := null;
        if volume is null or volume not in ('ssd','hdd') then raise exception 'INVALID_PRICE'; end if;
    end if;
    update pricing set valid_to_date=current_date where item_type=kind and region_id=rid
        and flavor_id is not distinct from fid and volume_type is not distinct from volume
        and purchase_type is not distinct from purchase and valid_to_date is null;
    insert into pricing(item_type,flavor_id,volume_type,region_id,purchase_type,price_per_hour)
    values(kind,fid,volume,rid,purchase,rate);
end
$body$;

create function create_coupon(uid int,code_in text,percent_in int,expiry date,uses int)
returns void language plpgsql as $body$
begin
    if not is_admin(uid) then raise exception 'PERMISSION_DENIED'; end if;
    if expiry<current_date or trim(code_in)='' then raise exception 'INVALID_COUPON'; end if;
    insert into coupons(code,discount_percent,expires_date,max_uses)
    values(upper(trim(code_in)),percent_in,expiry,uses);
end
$body$;

create function apply_coupon(uid int,pid int,code_in text) returns void language plpgsql as $body$
declare c coupons;
begin
    perform 1 from projects where id=pid and user_id=uid for update;
    if not found then raise exception 'PERMISSION_DENIED'; end if;
    select * into c from coupons where code=upper(trim(code_in)) for update;
    if not found then raise exception 'COUPON_NOT_FOUND'; end if;
    if not c.is_active then raise exception 'COUPON_INACTIVE'; end if;
    if c.expires_date<current_date then raise exception 'COUPON_EXPIRED'; end if;
    if exists(select 1 from coupon_redemptions where user_id=uid and coupon_id=c.id) then
        raise exception 'COUPON_ALREADY_USED';
    end if;
    if (select count(*) from coupon_redemptions where coupon_id=c.id)>=c.max_uses then
        raise exception 'COUPON_LIMIT_REACHED';
    end if;
    if exists(select 1 from coupon_redemptions where project_id=pid and invoice_id is null) then
        raise exception 'PROJECT_COUPON_PENDING';
    end if;
    insert into coupon_redemptions(coupon_id,user_id,project_id) values(c.id,uid,pid);
end
$body$;

create function record_usage_for_hour(hour_in timestamp,vid int) returns void language sql
begin atomic
    insert into usage_log(vm_id,project_id,hour_start_at,price,tax_percent)
    select v.id,v.project_id,date_trunc('hour',hour_in),p.price_per_hour,t.percent
    from vm_details v join pricing p on p.flavor_id=v.flavor_id and p.region_id=v.region_id
    join tax_rates t on t.region_id=v.region_id
    where v.status='running' and (vid is null or v.id=vid) and p.purchase_type='on_demand'
      and p.valid_to_date is null and p.valid_from_date<=hour_in::date
    on conflict do nothing;
end;

create function generate_invoice(pid int,period_in date,vid int) returns int language plpgsql as $body$
declare
    month_start date := date_trunc('month',period_in)::date;
    month_end date := (month_start+interval '1 month')::date;
    iid int; discount int;
begin
    perform 1 from projects where id=pid for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if vid is null and exists(select 1 from invoices where project_id=pid and period_start_date=month_start)
        then raise exception 'INVOICE_EXISTS'; end if;
    select c.discount_percent into discount from coupon_redemptions d join coupons c on c.id=d.coupon_id
        where d.project_id=pid and d.invoice_id is null;
    insert into invoices(project_id,period_start_date,period_end_date)
    values(pid,case when vid is null then month_start end,case when vid is null then month_end-1 else current_date end)
    returning id into iid;
    update usage_log set invoice_id=iid where project_id=pid and invoice_id is null
        and hour_start_at>=month_start and hour_start_at<month_end and (vid is null or vm_id=vid);
    if not found then raise exception 'NO_USAGE'; end if;

    with items as (
        select vm_id,count(*) as qty,price,tax_percent,round(sum(price),2) as gross
        from usage_log where invoice_id=iid group by vm_id,price,tax_percent
    ), discounted as (
        select *,round(gross*coalesce(discount,0)/100,2) as saving from items
    ), taxed as (
        select *,round((gross-saving)*tax_percent/100,2) as tax from discounted
    )
    insert into invoice_items(invoice_id,vm_id,quantity,unit_price,gross_amount,discount_amount,tax_amount,line_amount)
    select iid,vm_id,qty,price,gross,saving,tax,gross-saving+tax from taxed;

    update invoices set subtotal_amount=t.gross,discount_amount=t.saving,tax_amount=t.tax,total_amount=t.total,
        status=case when t.total=0 then 'paid' else 'unpaid' end,
        paid_at=case when t.total=0 then now() end
    from (select sum(gross_amount) gross,sum(discount_amount) saving,sum(tax_amount) tax,sum(line_amount) total
          from invoice_items where invoice_id=iid) t where id=iid;
    update coupon_redemptions set invoice_id=iid where project_id=pid and invoice_id is null;
    return iid;
end
$body$;

create function generate_monthly_invoices(period_in date) returns void language plpgsql as $body$
declare pid int;
begin
    for pid in select distinct project_id from usage_log where invoice_id is null
        and date_trunc('month',hour_start_at)=date_trunc('month',period_in)
        and not exists(select 1 from invoices i where i.project_id=usage_log.project_id
            and i.period_start_date=date_trunc('month',period_in)::date)
    loop
        perform generate_invoice(pid,period_in,null);
    end loop;
end
$body$;

create function set_default_payment_method(uid int,mid int) returns void language plpgsql as $body$
begin
    perform 1 from iam_users where pk_user_id=uid for update;
    update payment_methods set is_default=false where user_id=uid and is_default;
    update payment_methods set is_default=true where id=mid and user_id=uid;
    if not found then raise exception 'NOT_FOUND'; end if;
end
$body$;

create function add_payment_method(uid int,kind text,digits text,make_default boolean)
returns void language plpgsql as $body$
declare mid int;
begin
    perform 1 from iam_users where pk_user_id=uid for update;
    insert into payment_methods(user_id,method_type,last_four) values(uid,kind,digits) returning id into mid;
    if make_default or not exists(select 1 from payment_methods where user_id=uid and is_default)
        then perform set_default_payment_method(uid,mid); end if;
end
$body$;

create function pay_invoice(uid int,iid int,mid int) returns void language plpgsql as $body$
declare bill invoices; digits text;
begin
    select i.* into bill from invoices i join projects p on p.id=i.project_id
    where i.id=iid and p.user_id=uid for update of i;
    if not found then raise exception 'PERMISSION_DENIED'; end if;
    if bill.status='paid' then raise exception 'ALREADY_PAID'; end if;
    select last_four into digits from payment_methods where id=mid and user_id=uid;
    if not found then raise exception 'PAYMENT_METHOD_INVALID'; end if;
    insert into payments(invoice_id,payment_method_id,amount,status)
    values(iid,mid,bill.total_amount,case when digits='0000' then 'failed' else 'success' end);
    if digits<>'0000' then update invoices set status='paid',paid_at=now() where id=iid; end if;
end
$body$;
