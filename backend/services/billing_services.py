from backend.repositories.billing_repositories import (
    add_payment_method,
    create_invoice,
    create_monthly_invoices,
    get_billing_dashboard,
    make_coupon,
    make_default_payment_method,
    pay_invoice,
    set_price,
    use_coupon
)


def billing_dashboard(user_id, is_admin=False):
    return get_billing_dashboard(user_id, is_admin)


def update_price(data):
    return set_price(data)


def create_billing_coupon(data):
    return make_coupon(data)


def apply_billing_coupon(user_id, project_id, code):
    return use_coupon(user_id, project_id, code)


def save_payment_method(data):
    return add_payment_method(data)


def choose_default_payment_method(user_id, method_id):
    return make_default_payment_method(user_id, method_id)


def generate_project_invoice(project_id, period_start):
    return create_invoice(project_id, period_start)


def generate_invoices_for_month(period_start):
    return create_monthly_invoices(period_start)


def make_invoice_payment(user_id, invoice_id, method_id):
    return pay_invoice(user_id, invoice_id, method_id)
