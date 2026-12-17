from fastapi import APIRouter, Depends
from backend.core.security import get_current_user, require_admin

from backend.api.v1.billing_schema import (
    addPaymentMethod,
    applyCoupon,
    createCoupon,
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
def dashboard(current_user=Depends(get_current_user)):
    return billing_dashboard(current_user["user_id"], current_user["is_admin"])


@billing_router.post("/pricing")
def price(data: updatePrice, current_user=Depends(require_admin)):
    update_price(data.model_copy(update={"admin_id": current_user["user_id"]}))
    return {"message": "Price updated successfully"}


@billing_router.post("/coupons")
def coupon(data: createCoupon, current_user=Depends(require_admin)):
    create_billing_coupon(data.model_copy(update={"admin_id": current_user["user_id"]}))
    return {"message": "Coupon created successfully"}


@billing_router.post("/projects/{project_id}/coupons")
def project_coupon(project_id: int, data: applyCoupon, current_user=Depends(get_current_user)):
    apply_billing_coupon(current_user["user_id"], project_id, data.code)
    return {"message": "Coupon applied successfully"}


@billing_router.post("/payment-methods", status_code=201)
def payment_method(data: addPaymentMethod, current_user=Depends(get_current_user)):
    save_payment_method(data.model_copy(update={"user_id": current_user["user_id"]}))
    return {"message": "Payment method saved successfully"}


@billing_router.put("/payment-methods/{method_id}/default")
def default_payment_method(method_id: int, current_user=Depends(get_current_user)):
    choose_default_payment_method(current_user["user_id"], method_id)
    return {"message": "Default payment method updated"}


@billing_router.post("/invoices")
def invoice(data: generateInvoice, current_user=Depends(require_admin)):
    invoice_id = generate_project_invoice(data.project_id, data.period_start)
    return {"invoice_id": invoice_id, "message": "Invoice generated successfully"}


@billing_router.post("/invoices/monthly")
def monthly_invoices(data: generateMonthlyInvoices, current_user=Depends(require_admin)):
    generate_invoices_for_month(data.period_start)
    return {"message": "Monthly invoices generated successfully"}


@billing_router.post("/invoices/{invoice_id}/pay")
def payment(invoice_id: int, data: payInvoice, current_user=Depends(get_current_user)):
    make_invoice_payment(current_user["user_id"], invoice_id, data.method_id)
    return {"message": "Invoice payment completed"}
