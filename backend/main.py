from backend.api.v1.route import router
from backend.api.v1.infra_route import infra_router
from backend.api.v1.billing_route import billing_router
from backend.api.v1.resource_route import resource_router
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mysql.connector import Error as MySQLError
from psycopg import Error as PostgresError

app = FastAPI(
    title="CloudCoreDB API",
    version="1.0.0"
)

DATABASE_ERROR_MESSAGES = {
    "PERMISSION_DENIED": (403, "You do not have permission to perform this action."),
    "PROJECT NOT FOUND": (404, "Project was not found."),
    "VM NOT FOUND": (404, "Virtual machine was not found."),
    "NOT_FOUND": (404, "The requested record was not found."),
    "FLAVOR NOT FOUND": (404, "The selected compute size is unavailable."),
    "IMAGE NOT FOUND": (404, "The selected operating system image is unavailable."),
    "PROJECT QUOTA EXCEEDED": (409, "The project has reached its resource quota."),
    "QUOTA_EXCEEDED": (409, "The project has reached its resource quota."),
    "NO_CAPACITY": (409, "There is not enough available server capacity."),
    "NO SERVER CAPACITY IN THIS REGION": (409, "There is not enough capacity in the selected region."),
    "INVOICE_EXISTS": (409, "An invoice already exists for this billing period."),
    "NO_USAGE": (409, "There is no unbilled usage for this period."),
    "PRICE_NOT_FOUND": (409, "Pricing or tax data is missing for this resource."),
    "COUPON_NOT_FOUND": (404, "Coupon code was not found."),
    "COUPON_INACTIVE": (409, "This coupon is inactive."),
    "COUPON_EXPIRED": (409, "This coupon has expired."),
    "COUPON_ALREADY_USED": (409, "You have already redeemed this coupon."),
    "COUPON_LIMIT_REACHED": (409, "This coupon has reached its redemption limit."),
    "PROJECT_COUPON_PENDING": (409, "This project already has a coupon waiting for its next invoice."),
    "PROJECT_NAME_REQUIRED": (400, "Enter a project name."),
    "USER_HAS_PROJECTS": (409, "This user still owns projects. Transfer or remove those projects before deleting the account."),
}


@app.exception_handler(PostgresError)
async def postgres_error_handler(request, exc: PostgresError):
    if exc.sqlstate == "23505":
        return JSONResponse(status_code=409, content={"detail": "A record with those details already exists."})
    if exc.sqlstate == "P0001":
        message = exc.diag.message_primary.upper()
        status, detail = DATABASE_ERROR_MESSAGES.get(message, (400, "The database rejected the request."))
    elif exc.sqlstate in ("23503", "23514", "23502"):
        status, detail = 400, "Invalid resource or field value."
    else:
        status, detail = 503, "The database is temporarily unavailable."
    return JSONResponse(status_code=status, content={"detail": detail})


@app.exception_handler(MySQLError)
async def database_error_handler(request, exc: MySQLError):
    message = str(getattr(exc, "msg", "")).strip()
    normalized = message.upper()
    if getattr(exc, "errno", None) == 1062:
        status_code, detail = 409, "A record with those details already exists."
    elif normalized in DATABASE_ERROR_MESSAGES:
        status_code, detail = DATABASE_ERROR_MESSAGES[normalized]
    elif getattr(exc, "sqlstate", None) == "45000":
        status_code, detail = 400, "The database rejected the request. Check the submitted values and current resource state."
    else:
        status_code, detail = 503, "The database is temporarily unavailable."
    return JSONResponse(status_code=status_code, content={"detail": detail})

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:8765",
        "http://localhost:8765"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
app.include_router(router)
app.include_router(infra_router)
app.include_router(billing_router)
app.include_router(resource_router)
