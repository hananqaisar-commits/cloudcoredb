from fastapi import APIRouter

from backend.api.v1.billing_schema import (
    addPaymentMethod,
    applyCoupon,
    createCoupon,
    defaultPaymentMethod,
    generateInvoice,
    generateMonthlyInvoices,
    payInvoice,
    updatePrice
)
from backend.services.billing_services import (
    apply_billing_coupon,
    billing_dashboard,
    choose_default_payment_method,
    create_billing_coupon,
    generate_invoices_for_month,
    generate_project_invoice,
    make_invoice_payment,
    save_payment_method,
    update_price
)


billing_router = APIRouter(
    prefix="/api/v1/billing",
    tags=["Billing"]
)


@billing_router.get("/dashboard")
def dashboard(user_id: int):
    return billing_dashboard(user_id)


@billing_router.post("/pricing")
def price(data: updatePrice):
    update_price(data)
    return {"message": "Price updated successfully"}


@billing_router.post("/coupons")
def coupon(data: createCoupon):
    create_billing_coupon(data)
    return {"message": "Coupon created successfully"}


@billing_router.post("/projects/{project_id}/coupons")
def project_coupon(project_id: int, data: applyCoupon):
    apply_billing_coupon(data.user_id, project_id, data.code)
    return {"message": "Coupon applied successfully"}


@billing_router.post("/payment-methods", status_code=201)
def payment_method(data: addPaymentMethod):
    save_payment_method(data)
    return {"message": "Payment method saved successfully"}


@billing_router.put("/payment-methods/{method_id}/default")
def default_payment_method(method_id: int, data: defaultPaymentMethod):
    choose_default_payment_method(data.user_id, method_id)
    return {"message": "Default payment method updated"}


@billing_router.post("/invoices")
def invoice(data: generateInvoice):
    invoice_id = generate_project_invoice(data.project_id, data.period_start)
    return {"invoice_id": invoice_id, "message": "Invoice generated successfully"}


@billing_router.post("/invoices/monthly")
def monthly_invoices(data: generateMonthlyInvoices):
    generate_invoices_for_month(data.period_start)
    return {"message": "Monthly invoices generated successfully"}


@billing_router.post("/invoices/{invoice_id}/pay")
def payment(invoice_id: int, data: payInvoice):
    make_invoice_payment(data.user_id, invoice_id, data.method_id)
    return {"message": "Invoice payment completed"}
