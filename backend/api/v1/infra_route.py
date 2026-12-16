from fastapi import APIRouter
from backend.api.v1.infra_schema import serverCapacity, serverStatus
from backend.services.infra_services import (
    list_availability_zones,
    list_racks,
    list_regions,
    list_servers,
    release_capacity,
    reserve_capacity,
    total_servers,
    update_server_status
)

infra_router=APIRouter(
    prefix="/api/v1/infra",
    tags=["Infrastructure"]
)

@infra_router.get("/regions")
def regions():
    return list_regions()

@infra_router.get("/regions/{region_id}/zones")
def availability_zones(region_id:int):
    return list_availability_zones(region_id)

@infra_router.get("/zones/{zone_id}/racks")
def racks(zone_id:int):
    return list_racks(zone_id)

@infra_router.get("/servers")
def servers(rack_id:int | None = None):
    return list_servers(rack_id)

@infra_router.get("/servers/count")
def server_count():
    return total_servers()

@infra_router.put("/servers/{server_id}/status")
def server_status(server_id:int, data:serverStatus):
    update_server_status(server_id, data.status)
    return {"message": "Server status updated"}

@infra_router.post("/servers/{server_id}/reserve")
def reserve_server(server_id:int, capacity:serverCapacity):
    reserve_capacity(server_id, capacity)
    return {"message": "Server capacity reserved"}

@infra_router.post("/servers/{server_id}/release")
def release_server(server_id:int, capacity:serverCapacity):
    release_capacity(server_id, capacity)
    return {"message": "Server capacity released"}
