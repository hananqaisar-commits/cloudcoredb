from backend.api.v1.route import router
from backend.api.v1.infra_route import infra_router
from backend.api.v1.billing_route import billing_router
from backend.api.v1.resource_route import resource_router
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="CloudCoreDB API",
    version="1.0.0"
)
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
